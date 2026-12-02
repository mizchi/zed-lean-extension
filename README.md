# lean4mz

English · [日本語](README.ja.md)

lean4mz is an alternative Lean 4 extension for Zed. It provides syntax highlighting, Unicode abbreviations, and diagnostics from Lean's language server.

Its InfoView shows proof goals, local hypotheses, expected types, and `#eval` results beside your code. It follows the cursor and updates as you edit, including before you save.

![Zed shows Lean code on the left and the goal ⊢ triangle 4 = 10 and evaluation result 21 in InfoView on the right](docs/images/zed-infoview.jpg)

## Features

| Feature | What you can do | Guide |
| --- | --- | --- |
| Lean editing | Use syntax highlighting, indentation, bracket matching, snippets, and language-server completions. | [Editing Lean 4](docs/editing.md#write-a-declaration) |
| Unicode input | Expand abbreviations like `\to`, complete partial input, and look up symbols on hover or in a reference table. | [Unicode abbreviations](docs/editing.md#enter-and-look-up-unicode-characters) |
| Diagnostics and navigation | See proof status, warnings, errors, and tactic goals in the editor. Jump from a name to its definition. | [Diagnostics and navigation](docs/editing.md#read-diagnostics-and-navigate) |
| Restart a file | Recheck the active Lean buffer and rebuild its changed Lake dependencies. | [Restart the current file](docs/editing.md#restart-the-current-file) |
| InfoView beside your code | Follow proof goals, hypotheses, expected types, and `#eval` results as you edit. Pause the view or change what it shows. | [Markdown InfoView](docs/infoview.md) |
| Interactive InfoView | Compare goals before and after a tactic, visit unfinished proofs, search traces, inspect subexpression types, and interact with ProofWidgets. | [Browser InfoView](docs/interactive-infoview.md) |
| Lemma search | Search Lean and Mathlib by name or by an expression from a proof goal. | [Search Loogle](docs/interactive-infoview.md#search-for-lemmas-with-loogle) |

<details>
<summary>Browser InfoView screenshot</summary>

![The browser InfoView shows a Nat type popup for n and an expanded trace with a child message](docs/images/interactive-infoview.png)

</details>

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

If Zed opens the sample in Restricted Mode, trust the generated sample folder to start Lean. The extension downloads the runtime for your OS and CPU on first use.

### Try the side-by-side preview

1. Focus `Hello.lean`. In Zed's command palette, run **lsp command selector: toggle**, then choose **Lean 4: Open InfoView**. Zed opens `.lake/InfoView.md`.
2. With `InfoView.md` focused, open the command palette again and run **markdown: open preview to the side**.
3. Select `Hello.lean` in the left pane and look for `42` in the right pane. Change `#eval 6 * 7` to `#eval 6 * 8` and watch the result change to `48` before saving.

If v0.1.0 has already opened the `InfoView.md` tab, start at step 2. To see the proof goal shown in the screenshot, open the repository sample. [Scratch.lean](Scratch.lean)

## Use alongside the Gallery extension

The extension ID is `lean4mz`. You can install it in the same Zed profile as `lean4` from the Gallery. If both are installed, pick one language server in your project's `.zed/settings.json`. Use `lean4mz-lsp` for this extension or `lean4-lsp` for the Gallery extension.

```json
{
  "languages": {
    "Lean 4": { "language_servers": ["lean4mz-lsp"] }
  }
}
```

## Contributing

See the contribution guide to build from source, debug the extension in Zed, or run the tests. [CONTRIBUTING.md](CONTRIBUTING.md)

The proxy, language settings, and snippets were adapted from zed-lean4 at commit `2871cfd`. The project is licensed under Apache-2.0. [Upstream source](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) · [License](LICENSE.txt)
