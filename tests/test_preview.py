"""Exercise the preview with the real Lean server and unsaved editor buffers."""
import json
import os
import queue
import subprocess
import tempfile
import threading
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROXY = ROOT / "target/release" / ("lean-proxy.exe" if os.name == "nt" else "lean-proxy")


def receive(stream, messages):
    while True:
        headers = {}
        while (line := stream.readline()) not in (b"\r\n", b"\n"):
            if not line:
                return
            key, value = line.decode().split(":", 1)
            headers[key.lower()] = value.strip()
        messages.put(json.loads(stream.read(int(headers["content-length"]))))


class PreviewTest(unittest.TestCase):
    def test_standalone(self):
        self.check_preview(use_lake=False)

    def test_lake_dependency(self):
        self.check_preview(use_lake=True, automatically_build=False)

    def test_lake_builds_dependencies_on_open(self):
        self.check_preview(use_lake=True, automatically_build=True)

    def test_lake_missing_mathlib_cache(self):
        self.check_preview(use_lake=True, automatically_build=False, use_mathlib=True)

    def check_preview(self, use_lake, automatically_build=None, use_mathlib=False):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            (root / "lean-toolchain").write_bytes((ROOT / "lean-toolchain").read_bytes())
            source = root / "Draft.lean"
            source.write_text("-- saved version\n")
            preview = root / ".lake/InfoView.md"
            imported = "Mathlib" if use_mathlib else "Fixture"
            dependency = root
            if use_lake:
                if use_mathlib:
                    dependency = root / "vendor"
                    dependency.mkdir()
                    (dependency / "lakefile.toml").write_text('name = "mathlib"\n[[lean_lib]]\nname = "Mathlib"\n')
                    (root / "lakefile.toml").write_text('name = "preview"\n[[require]]\nname = "mathlib"\npath = "vendor"\n')
                    subprocess.run(["lake", "update"], cwd=root, check=True, capture_output=True)
                else:
                    (root / "lakefile.toml").write_text('name = "preview"\n[[lean_lib]]\nname = "Fixture"\n')
                (dependency / f"{imported}.lean").write_text("def six := 6\n")
            artifact = dependency / f".lake/build/lib/lean/{imported}.olean"
            command = ["lake", "serve", "--"] if use_lake else ["lean", "--server"]
            with subprocess.Popen(
                [PROXY, "--goals-file", preview, "--no-auto-open", "--", *command],
                cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            ) as server:
                messages = queue.Queue()
                reader = threading.Thread(target=receive, args=(server.stdout, messages), daemon=True)
                reader.start()

                def send(**message):
                    data = json.dumps({"jsonrpc": "2.0", **message}).encode()
                    server.stdin.write(f"Content-Length: {len(data)}\r\n\r\n".encode() + data)
                    server.stdin.flush()

                opened = False

                def wait_for(predicate):
                    nonlocal opened
                    deadline = time.monotonic() + 30
                    while time.monotonic() < deadline:
                        try:
                            msg = messages.get(timeout=0.1)
                        except queue.Empty:
                            msg = {}
                        if msg.get("method") == "window/showDocument":
                            self.assertEqual(msg["params"]["uri"], preview.as_uri())
                            self.assertTrue(msg["params"]["takeFocus"])
                            send(id=msg["id"], result={"success": True})
                            opened = True
                        if predicate(msg):
                            return msg
                    self.fail(preview.read_text() if preview.exists() else "no preview")

                doc = {"uri": source.as_uri()}
                body = "example (p : Prop) : p → p := by\n  intro hp\n  exact hp\n\n#eval 6 * 7\n"

                body += """
example (α : Type) [inst : Inhabited α] : α := by
  let witness : α := default
  exact witness

def checked : Nat := 17

example : ∀ (_ : Nat), True := by
  intro
  trivial
"""
                if use_lake:
                    body = f"import {imported}\n" + body.replace("6 * 7", "six * 7")
                offset = int(use_lake)
                eval_expr = "six * 7" if use_lake else "6 * 7"

                def edit(line, column, old, new):
                    return {
                        "range": {"start": {"line": line + offset, "character": column},
                                  "end": {"line": line + offset, "character": column + len(old)}},
                        "text": new,
                    }

                def cursor(line, character, request):
                    line += offset
                    send(id=request, method="textDocument/documentHighlight",
                         params={"textDocument": doc, "position": {"line": line, "character": character}})

                def toggle(name):
                    command = "Lean 4: Toggle " + name
                    self.assertIn(command, commands)
                    send(id=command, method="workspace/executeCommand", params={"command": command})
                    reply = wait_for(lambda m: m.get("id") == command)
                    self.assertIn("result", reply)

                def select(text):
                    lines = body.splitlines()
                    line = next(i for i, content in enumerate(lines) if text in content)
                    cursor(line - offset, lines[line].index(text), "select-" + text)

                def check_visibility(name, visible):
                    wait_for(lambda _: rendered(visible))
                    toggle(name)
                    wait_for(lambda _: rendered("Draft.lean:") and not rendered(visible))
                    toggle(name)
                    wait_for(lambda _: rendered(visible))

                def rendered(*pieces):
                    content = preview.read_text() if preview.exists() else ""
                    return all(piece in content for piece in pieces)

                try:
                    send(id=1, method="initialize", params={
                        "processId": None, "rootUri": root.as_uri(),
                        "capabilities": {"window": {"showDocument": {"support": True}}},
                        "initializationOptions": {"lean4mz": {"automaticallyBuildDependencies": automatically_build}},
                    })
                    init = wait_for(lambda m: m.get("id") == 1 and "result" in m)
                    commands = init["result"]["capabilities"]["executeCommandProvider"]["commands"]
                    self.assertIn("Lean 4: Toggle InfoView Updates", commands)
                    send(method="initialized", params={})
                    send(method="textDocument/didOpen", params={"textDocument": {
                        **doc, "languageId": "lean4", "version": 1, "text": body,
                    }})
                    if automatically_build is False:
                        failure = wait_for(lambda m: m.get("method") == "textDocument/publishDiagnostics"
                                           and any("Imports are out of date" in d["message"]
                                                   for d in m["params"]["diagnostics"]))
                        diagnostic = next(d["message"] for d in failure["params"]["diagnostics"]
                                          if "Imports are out of date" in d["message"])
                        if use_mathlib:
                            self.assertIn("lake exe cache get", diagnostic)
                            self.assertIn(str(root), diagnostic)
                            self.assertIn("Lean 4: Restart File", diagnostic)
                        else:
                            self.assertNotIn("lake exe cache get", diagnostic)
                        self.assertFalse(artifact.exists())
                        send(id="build-dependencies", method="workspace/executeCommand", params={
                            "command": "lean4mz.restartFile", "arguments": [doc["uri"]],
                        })
                        self.assertIn("result", wait_for(lambda m: m.get("id") == "build-dependencies"))
                    cursor(1, 2, 2)
                    wait_for(lambda m: m.get("id") == 2)
                    wait_for(lambda _: rendered("⊢ p → p", "\n42\n```"))
                    if use_lake:
                        self.assertTrue(artifact.exists())
                    self.assertFalse(opened, "Opening a Lean file should leave InfoView closed")
                    open_infoview = "Lean 4: Open InfoView"
                    self.assertIn(open_infoview, commands)
                    send(id="open-infoview", method="workspace/executeCommand",
                         params={"command": open_infoview})
                    open_reply = wait_for(lambda m: m.get("id") == "open-infoview")
                    self.assertIn("result", open_reply)
                    self.assertTrue(opened, "The command should ask Zed to open InfoView")
                    select("exact witness")
                    for name, visible in [("Type Assumptions", "α : Type"), ("Instance Assumptions", "inst : Inhabited α"),
                                          ("Let Values", "witness : α := ")]:
                        check_visibility(name, visible)
                    select("trivial")
                    check_visibility("Inaccessible Assumptions", "✝")
                    select("17")
                    check_visibility("Expected Type", "## Expected type")
                    check_visibility("All Messages", "## All messages")
                    select("#eval")
                    wait_for(lambda _: rendered("## Messages", "## All messages", "\n42\n```"))
                    toggle("All Messages")
                    wait_for(lambda _: rendered("## Messages", "\n42\n```") and not rendered("## All messages"))
                    toggle("All Messages")
                    cursor(2, 2, 3)
                    wait_for(lambda _: rendered("hp : p", "⊢ p", "\n42\n```"))
                    toggle("InfoView Updates")
                    wait_for(lambda _: rendered("**InfoView paused**", "hp : p"))
                    frozen = preview.read_text()
                    cursor(1, 2, "move-while-paused")
                    send(method="textDocument/didChange", params={
                        "textDocument": {**doc, "version": 2},
                        "contentChanges": [edit(2, 8, "hp", "missingName"),
                                           edit(4, 6, eval_expr, "100 + 23")],
                    })
                    wait_for(lambda m: m.get("method") == "textDocument/publishDiagnostics"
                             and any("missingName" in d["message"] for d in m["params"]["diagnostics"]))
                    self.assertEqual(preview.read_text(), frozen)
                    toggle("InfoView Updates")
                    wait_for(lambda _: rendered("⊢ p → p", "\n123\n```", "missingName", "Unknown identifier"))
                    self.assertNotIn("**InfoView paused**", preview.read_text())
                    self.assertEqual(source.read_text(), "-- saved version\n")
                    if use_lake:
                        # Restart the active file after modifying an imported module.
                        # The editor's buffer is newer than the file on disk.
                        send(method="textDocument/didChange", params={
                            "textDocument": {**doc, "version": 3},
                            "contentChanges": [{"text": f"import {imported}\n#eval six * 7\n"}],
                        })
                        cursor(1, 0, "restart-target")
                        wait_for(lambda _: rendered("\n42\n```"))
                        (dependency / f"{imported}.lean").write_text("def six := 8\n")
                        send(id="restart-action", method="textDocument/codeAction", params={
                            "textDocument": doc,
                            "range": {"start": {"line": 1, "character": 0},
                                      "end": {"line": 1, "character": 0}},
                            "context": {"diagnostics": []},
                        })
                        actions = wait_for(lambda m: m.get("id") == "restart-action")
                        restart = next((action for action in actions.get("result") or []
                                        if action.get("title") == "Lean 4: Restart File"), None)
                        self.assertIsNotNone(restart, actions)
                        self.assertEqual(restart["arguments"], [doc["uri"]])
                        send(id="restart", method="workspace/executeCommand", params={
                            "command": restart["command"], "arguments": restart["arguments"],
                        })
                        self.assertIn("result", wait_for(lambda m: m.get("id") == "restart"))
                        wait_for(lambda _: rendered("\n56\n```"))
                        self.assertEqual(source.read_text(), "-- saved version\n")
                    send(id=4, method="shutdown", params=None)
                    wait_for(lambda m: m.get("id") == 4 and "result" in m)
                finally:
                    send(method="exit", params={})
                    server.stdin.close()
                    try:
                        server.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        server.kill()
                    reader.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
