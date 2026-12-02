# lean4mz

English · [日本語](README.ja.md)

lean4mz is an alternative Lean 4 extension for Zed. It provides syntax highlighting, Unicode abbreviations, and diagnostics from Lean's language server.

Its InfoView shows proof goals, local hypotheses, expected types, and `#eval` results beside your code. It follows the cursor and updates as you edit, including before you save.

![Zed shows Lean code on the left and the goal ⊢ triangle 4 = 10 and evaluation result 21 in InfoView on the right](docs/images/zed-infoview.jpg)

## Install

Install Zed, then install Lean with elan. Check that `zed --version` and `lean --version` work in your terminal. To use the interactive browser view, also install Node.js 24 or later. [Lean installation guide](https://lean-lang.org/install/) · [Zed CLI setup](https://zed.dev/docs/reference/cli)

If you previously installed `lean4mz` as a dev extension, uninstall that copy in Zed first. Quit Zed, then run the commands for your OS to install the latest release into your regular Zed profile. Use the same commands to update an existing release installation. [Latest GitHub Release](https://github.com/mizchi/zed-lean-extension/releases/latest) · [Zed installation paths](https://zed.dev/docs/extensions/installing-extensions)

**macOS / Linux**

```sh
case "$(uname -s)" in
  Darwin) extensions="$HOME/Library/Application Support/Zed/extensions" ;;
  Linux)  extensions="${XDG_DATA_HOME:-$HOME/.local/share}/zed/extensions" ;;
esac
installed="$extensions/installed/lean4mz"
archive="$(mktemp -d)/lean4mz-extension.tar.gz"
if [ -L "$installed" ]; then
  printf '%s\n' 'Uninstall the lean4mz dev extension in Zed first.' >&2
else
  curl -fL 'https://github.com/mizchi/zed-lean-extension/releases/latest/download/lean4mz-extension.tar.gz' -o "$archive" &&
    mkdir -p "$installed" &&
    tar -xzf "$archive" -C "$installed"
fi
```

**Windows (PowerShell)**

```powershell
$installed = Join-Path $env:LOCALAPPDATA 'Zed/extensions/installed/lean4mz'
$existing = Get-Item -LiteralPath $installed -ErrorAction SilentlyContinue
if ($existing -and ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Uninstall the lean4mz dev extension in Zed first.'
}
$archive = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString() + '.tar.gz')
Invoke-WebRequest 'https://github.com/mizchi/zed-lean-extension/releases/latest/download/lean4mz-extension.tar.gz' -UseBasicParsing -OutFile $archive -ErrorAction Stop
New-Item -ItemType Directory -Force -Path $installed | Out-Null
tar.exe -xzf $archive -C $installed
```

## Quick start

Open a Lean project in Zed, or create and open a one-line sample from the terminal.

**macOS / Linux**

```sh
demo=$(mktemp -d)
printf '%s\n' '#eval 6 * 7' > "$demo/Hello.lean"
zed "$demo" "$demo/Hello.lean"
```

**Windows (PowerShell)**

```powershell
$demo = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $demo | Out-Null
$sample = Join-Path $demo 'Hello.lean'
Set-Content -Encoding ascii -Path $sample -Value '#eval 6 * 7'
zed $demo $sample
```

If Zed opens the sample in Restricted Mode, trust the generated sample folder to start Lean. The extension downloads the runtime for your OS and CPU on first use. Look for `42` in the generated `.lake/InfoView.md`. [Open the side-by-side preview](#try-the-side-by-side-preview)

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

1. Focus `Hello.lean` and run **lsp command selector: toggle → Lean 4: Open InfoView** to open `.lake/InfoView.md`. With that tab focused, run **markdown: open preview to the side**.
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
