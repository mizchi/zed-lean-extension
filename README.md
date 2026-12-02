# Lean 4 InfoView for Zed

English · [日本語](README.ja.md)

See the proof goal, local hypotheses, expected type, and `#eval` results beside your Lean 4 code in Zed. InfoView follows the cursor and updates as you edit, including before you save.

![Zed shows Lean code on the left and the goal ⊢ triangle 4 = 10 and evaluation result 21 in InfoView on the right](docs/images/zed-infoview.jpg)

## Install

Install Zed and elan, then run `lean --version` and `lake --version` from your project directory to verify the toolchain. Install Node.js 24 or later to use the interactive InfoView in your browser. [Lean installation guide](https://lean-lang.org/install/)

1. Sign in to GitHub and open a successful run on `main`. [Build and distribute workflow](https://github.com/mizchi/zed-lean-extension/actions/workflows/build.yml?query=branch%3Amain)
2. Under **Artifacts**, download `dist-extension` and the runtime for your platform **from the same run**.

   | OS | x64 (Intel / AMD) | arm64 |
   | --- | --- | --- |
   | macOS | `dist-macos-x64` | `dist-macos-arm64` (Apple Silicon) |
   | Linux | `dist-linux-x64` | `dist-linux-arm64` |
   | Windows | `dist-windows-x64` | `dist-windows-arm64` |

3. Open both ZIP files and put `lean4mz-extension.tar.gz` and `lean-infoview-…tar.gz` in the same empty directory. If you previously installed `lean4mz` with **Install Dev Extension**, uninstall that copy before switching to the packaged build. Quit Zed and run the commands below from the directory containing the two archives.

**macOS / Linux**

```sh
case "$(uname -s)" in
  Darwin) extensions="$HOME/Library/Application Support/Zed/extensions" ;;
  Linux)  extensions="${XDG_DATA_HOME:-$HOME/.local/share}/zed/extensions" ;;
esac
mkdir -p "$extensions/installed/lean4mz" "$extensions/work/lean4mz"
tar -xzf lean4mz-extension.tar.gz -C "$extensions/installed/lean4mz"
tar -xzf lean-infoview-*.tar.gz -C "$extensions/work/lean4mz"
```

**Windows (PowerShell)**

```powershell
$extensions = Join-Path $env:LOCALAPPDATA 'Zed/extensions'
$installed = Join-Path $extensions 'installed/lean4mz'
$work = Join-Path $extensions 'work/lean4mz'
New-Item -ItemType Directory -Force -Path $installed, $work | Out-Null
tar.exe -xzf lean4mz-extension.tar.gz -C $installed
$runtime = Get-Item .\lean-infoview-*.tar.gz
tar.exe -xzf $runtime.FullName -C $work
```

Open a Lean project in Zed and enter `#eval 6 * 7` in a `.lean` file. If `.lake/InfoView.md` shows `42`, the extension is working. [Open the side-by-side preview](#try-the-side-by-side-preview)

To install from a tagged release, extract the extension archive into the same `installed/lean4mz` directory. The extension downloads the runtime for that tag on first use. When updating from a CI build, replace the extension and runtime together with artifacts from the new run. [GitHub Releases](https://github.com/mizchi/zed-lean-extension/releases) · [Zed installation paths](https://zed.dev/docs/extensions/installing-extensions)

### Use alongside the Gallery extension

The extension ID is `lean4mz`. You can install it in the same Zed profile as `lean4` from the Gallery. If both are installed, pick one language server in your project's `.zed/settings.json`. Use `lean4mz-lsp` for this extension or `lean4-lsp` for the Gallery extension.

```json
{
  "languages": {
    "Lean 4": { "language_servers": ["lean4mz-lsp"] }
  }
}
```

To migrate a dev install with the old ID, quit Zed and confirm that `installed/lean4` is a symlink to this repository. Rename it to `installed/lean4mz`. Put language server settings for this extension under `lsp.lean4mz-lsp`. Leave `binary.path` unset when using InfoView, since Zed launches a configured `lake` or `lean` binary directly.

## CI and distribution

The build workflow runs on branch pushes, pull requests, and manual dispatch. Zed's official builder packages the extension WASM, Tree-sitter grammar, language settings, and snippets. Each platform job packages the native proxy with the browser dependencies and starts the runtime from the extracted archive. The Linux x64 job also tests the interactive InfoView with Lean and Chromium. [Build workflow](.github/workflows/build.yml)

Push a `v<version>` tag that matches the versions in `extension.toml` and `Cargo.toml` to publish seven archives and `SHA256SUMS` to GitHub Releases after all build and test jobs pass. Run `just package-runtime` with Python 3.11 or later to build a runtime archive for your own platform.

This repository develops and distributes `lean4mz` independently. Listing it in the Zed Gallery requires a submission and review. [Publishing guide](https://zed.dev/docs/extensions/publishing/publishing-guide) · [Publishing prerequisites](https://zed.dev/docs/extensions/publishing/prerequisites)

## Install a development build from source

Install Zed, stable Rust via rustup, just, elan, Node.js 24 or later, and pnpm. Make sure Zed can find `lean`, `lake`, and `node`.

```sh
git clone https://github.com/mizchi/zed-lean-extension.git
cd zed-lean-extension
just build
```

In Zed's Extensions view, choose **Install Dev Extension** and select this repository's root directory. Zed fetches and compiles the Lean Tree-sitter grammar on the first install. If you move the checkout, rebuild from the new location and reinstall the dev extension.

## Try the side-by-side preview

1. Open the repository folder in Zed and select the sample file. The extension opens `.lake/InfoView.md` on first use. [Scratch.lean](Scratch.lean)
2. Select the `InfoView.md` source tab and run **markdown: open preview to the side** from the command palette. Switch the left pane back to `Scratch.lean`. The preview updates automatically once the panes are in place.
3. Put the cursor at the start of `decide` to see `⊢ triangle 4 = 10`. Change the argument in `#eval triangle 6` to `7` to see the result update from `21` to `28` before saving.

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

Run `just test`, then open the `tests/browser` project folder in Zed to try the examples. If Zed opens it in Restricted Mode, trust the sample folder to start the Lean language server. [Demo.lean](tests/browser/Demo.lean)

To try a widget with unsaved edits, put the cursor on `#widget counter` and open the interactive InfoView. When the button shows **Count 3**, change `initial := 3` to `initial := 9` on the same line in Zed. The button changes to **Count 9** before you save. Click it to see **Count 10**. [Lean InfoView embedding documentation](https://github.com/leanprover/vscode-lean4/tree/v0.0.244/lean4-infoview)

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

## Implementation and tests

The Zed extension launches the native proxy. It runs `lake serve --` when the project root has a `lakefile.toml` or `lakefile.lean`, and `lean --server` for standalone files. For projects that use Lake dependencies, open the directory with the Lake file and run `lake build` to build the required libraries. [Zed adapter](src/lib.rs) · [Lean proxy](proxy)

`just test` runs the Rust proxy tests, Python integration tests against Lean, and browser tests with Playwright Chromium and ProofWidgets4 v0.0.120. Use Python 3.9 or later for the integration tests. Run `pnpm exec playwright install chromium` to install Chromium for the first test run. The examples and tests use a pinned Lean version. [Integration tests](tests/test_preview.py) · [Lean toolchain](lean-toolchain)

The proxy, language settings, and snippets were adapted from zed-lean4 at commit `2871cfd`. The project is licensed under Apache-2.0. [Upstream source](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) · [License](LICENSE.txt)
