# Lean 4 InfoView for Zed

English · [日本語](README.ja.md)

See the proof goal, local hypotheses, expected type, and `#eval` results beside your Lean 4 code in Zed. InfoView follows the cursor and updates as you edit, including before you save.

![Zed shows Lean code on the left and the goal ⊢ triangle 4 = 10 and evaluation result 21 in InfoView on the right](docs/images/zed-infoview.jpg)

## Install

Install Zed, then install Lean with elan. Check that `zed --version` and `lean --version` work in your terminal. To use the interactive browser view, also install Node.js 24 or later. [Lean installation guide](https://lean-lang.org/install/) · [Zed CLI setup](https://zed.dev/docs/reference/cli)

## Quick start

Paste the commands for your OS. They download the latest extension, install it in a temporary Zed profile, and open a one-line Lean example. [Latest GitHub Release](https://github.com/mizchi/zed-lean-extension/releases/latest)

**macOS / Linux**

```sh
demo=$(mktemp -d)
mkdir -p "$demo/zed/extensions/installed/lean4mz" "$demo/project"
curl -fL 'https://github.com/mizchi/zed-lean-extension/releases/latest/download/lean4mz-extension.tar.gz' \
  -o "$demo/lean4mz-extension.tar.gz"
tar -xzf "$demo/lean4mz-extension.tar.gz" -C "$demo/zed/extensions/installed/lean4mz"
printf '%s\n' '#eval 6 * 7' > "$demo/project/Hello.lean"
ZED_STATELESS=1 zed --foreground --user-data-dir "$demo/zed" "$demo/project" "$demo/project/Hello.lean"
```

**Windows (PowerShell)**

```powershell
$demo = Join-Path ([System.IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$profileDir = Join-Path $demo 'zed'
$installed = Join-Path $profileDir 'extensions/installed/lean4mz'
$project = Join-Path $demo 'project'
New-Item -ItemType Directory -Force -Path $installed, $project | Out-Null
$archive = Join-Path $demo 'lean4mz-extension.tar.gz'
Invoke-WebRequest 'https://github.com/mizchi/zed-lean-extension/releases/latest/download/lean4mz-extension.tar.gz' -OutFile $archive
tar.exe -xzf $archive -C $installed
$sample = Join-Path $project 'Hello.lean'
Set-Content -Encoding ascii -Path $sample -Value '#eval 6 * 7'
$previousStateless = $env:ZED_STATELESS
$env:ZED_STATELESS = '1'
try {
    zed --foreground --user-data-dir $profileDir $project $sample
} finally {
    $env:ZED_STATELESS = $previousStateless
}
```

Leave the terminal open while you try the sample. If Zed opens it in Restricted Mode, trust the generated project folder to start Lean. The extension downloads the runtime for your OS and CPU on first use. Look for `42` in the generated `.lake/InfoView.md`. [Open the side-by-side preview](#try-the-side-by-side-preview)

For everyday use, extract `lean4mz-extension.tar.gz` into `installed/lean4mz` under your regular Zed extensions directory while Zed is closed. To switch from a dev install, uninstall that copy first. [Download the extension](https://github.com/mizchi/zed-lean-extension/releases/latest/download/lean4mz-extension.tar.gz) · [Zed installation paths](https://zed.dev/docs/extensions/installing-extensions)

### Use alongside the Gallery extension

The extension ID is `lean4mz`. You can install it in the same Zed profile as `lean4` from the Gallery. If both are installed, pick one language server in your project's `.zed/settings.json`. Use `lean4mz-lsp` for this extension or `lean4-lsp` for the Gallery extension.

```json
{
  "languages": {
    "Lean 4": { "language_servers": ["lean4mz-lsp"] }
  }
}
```

## Try the side-by-side preview

1. With the sample open in Zed, select the generated `.lake/InfoView.md`. Run **markdown: open preview to the side** from the command palette.
2. Switch the left pane back to `Hello.lean`. Change `#eval 6 * 7` to `#eval 6 * 8` and watch the preview go from `42` to `48` before saving. For the proof shown in the screenshot, use the repository sample. [Scratch.lean](Scratch.lean)

To reopen the pane, focus a Lean file and use **lsp command selector: toggle → Lean 4: Open InfoView** or open `.lake/InfoView.md`.

## Subexpression types, traces, and ProofWidgets

Focus a Lean file and use **lsp command selector: toggle → Lean 4: Open Interactive InfoView**. Zed opens the official Lean InfoView in your default browser. It follows the cursor and unsaved edits through the same language server Zed uses. You can keep the Markdown pane open alongside it.

| Feature | How to use it |
| --- | --- |
| Subexpression types | Hover over a variable or expression in a goal to see its type. |
| Traces | Open **All Messages** and click the disclosure arrow on a trace. InfoView fetches its children from Lean and displays them. |
| ProofWidgets | Move the cursor to a `#widget` command or a ProofWidgets4 `#html` command. You can interact with the React component, including its buttons and disclosure controls. |

![The browser InfoView shows a Nat type popup for n and an expanded trace with a child message](docs/images/interactive-infoview.png)

Open the interactive view in Lean projects you trust, since it runs JavaScript from project widgets in your browser. The InfoView library is served over loopback for local development with Zed and Lean on the same machine. Reopen the browser view with the same command after restarting the language server.

## Control the Markdown pane

Focus the Lean source and open **lsp command selector: toggle** from the command palette. Search for one of the following commands and press Enter. Run the same command again to restore the previous setting.

| Command (all start with `Lean 4: Toggle`) | Behavior |
| --- | --- |
| `InfoView Updates` | Pause the entire right pane while editing in the left pane. Resume to catch up with the current cursor and unsaved edits. |
| `Expected Type` | Show the expected type at the cursor. |
| `All Messages` | Show messages from the entire file. Diagnostics at the cursor remain visible. |
| `Type Assumptions` / `Instance Assumptions` | Toggle type-variable assumptions and type class instances independently. |
| `Inaccessible Assumptions` / `Let Values` | Toggle assumptions whose names contain `✝` and the values of local `let` bindings independently. |

These settings apply for the language server session. Changes made while the pane is paused take effect when it resumes. The assumption filters use structured goals from Lean. With older servers that return plain-text goals, the pane displays that text as provided.

## VS Code feature comparison

Proof goals, expected types, diagnostics, go to definition, and Unicode abbreviations are available in Zed. Use the **Definitions** links below the goal to jump to a definition. The comparison uses version 0.0.244 of the official VS Code extension. [VS Code command list](https://github.com/leanprover/vscode-lean4/blob/v0.0.244/vscode-lean4/package.json)

| VS Code feature | Support in Zed |
| --- | --- |
| Pause InfoView and toggle what it displays | The seven commands above control the Markdown pane. Pausing freezes the entire pane. |
| Pin multiple proof positions | Pins are available in the browser InfoView. The Markdown pane can pause at the current position. |
| Hover to see subexpression types and expand traces | Both are available in the browser InfoView. Children are fetched when you expand a trace. |
| Interactive ProofWidgets | The browser executes project widgets. The Markdown pane shows fallback text. |
| Import and imported-by trees, elan and Lake management UI | Pending. The extension can start the language server for Lake projects. |

## Contributing

See the contribution guide to build from source, debug the extension in Zed, or run the tests. [CONTRIBUTING.md](CONTRIBUTING.md)

The proxy, language settings, and snippets were adapted from zed-lean4 at commit `2871cfd`. The project is licensed under Apache-2.0. [Upstream source](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) · [License](LICENSE.txt)
