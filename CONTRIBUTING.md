# Contributing to Lean 4 InfoView for Zed

For a bug report, include your Zed and Lean versions, a minimal `.lean` file, and the action that reproduces the issue. For a pull request, describe the behavior that changes and include a screenshot when it helps explain an InfoView change. [GitHub issues](https://github.com/mizchi/zed-lean-extension/issues)

## Install a development build

Install Zed, stable Rust via rustup, just, elan, Node.js 24 or later, and pnpm. Make sure Zed can find `lean`, `lake`, and `node`.

```sh
git clone https://github.com/mizchi/zed-lean-extension.git
cd zed-lean-extension
just build
```

In Zed's Extensions view, choose **Install Dev Extension** and select the repository root. Zed builds the extension and compiles the Lean Tree-sitter grammar. After changing the Rust proxy or browser dependencies, re-run `just build`, then run **zed: reload extensions** and **editor: restart language server**. If you move the checkout, rebuild and reinstall from the new location.

A dev installation uses the ID `lean4mz`. To keep a release installation available in your regular profile, open the checkout in a separate profile and install the dev extension there.

```sh
ZED_STATELESS=1 zed --foreground --user-data-dir "$(mktemp -d)" . Scratch.lean:10:3
```

If you still have a dev install under the old ID, quit Zed and confirm that `installed/lean4` is a symlink to this repository before renaming it to `installed/lean4mz`. Put language server settings for this extension under `lsp.lean4mz-lsp`. Leave `binary.path` unset to let Zed launch the InfoView proxy.

## Debug locally

1. Open `Scratch.lean` in Zed and confirm it stays focused. Put the cursor at the start of `decide`, then use **lsp command selector: toggle → Lean 4: Open InfoView** and check that `.lake/InfoView.md` shows `⊢ triangle 4 = 10`.
2. Change `#eval triangle 6` to `#eval triangle 7` and check that the preview updates from `21` to `28` before saving. [Side-by-side preview](README.md#try-the-side-by-side-preview)
3. If the server fails to start, run **zed: open log** and look for `lean4mz-lsp`. If results are stale, run **dev: open language server logs**, select the Lean server, and check that the outgoing `textDocument/didOpen` or `textDocument/didChange` and incoming diagnostics refer to the same document version. Focus a Lean buffer and run **editor: restart language server** after making a fix.
4. For the browser InfoView, run **Lean 4: Open Interactive InfoView** from the LSP command selector. Use the browser's Console and Network panels to inspect widget errors and the local WebSocket.

For a widget fixture with compiled dependencies, run the following command and open `tests/browser` in the Zed profile where you installed the dev extension. If Restricted Mode appears, trust the sample directory. [Demo.lean](tests/browser/Demo.lean)

```sh
lake -d tests/browser build ProofWidgets.Component.HtmlDisplay
```

Move the cursor to `#widget counter`, open the interactive InfoView, and change `initial := 3` to `initial := 9` without saving. The button should change from **Count 3** to **Count 9**, then to **Count 10** when clicked.

The Zed adapter launches the native proxy, which runs `lake serve --` in a project with a Lake file or `lean --server` for a standalone file. If a Lake project imports a dependency, open the folder containing the Lake file and run `lake build` as needed. [Zed adapter](src/lib.rs) · [Lean proxy](proxy)

## Run tests

Install Chromium once, then run the full build and tests. The integration tests use Python 3.9 or later. The examples and tests use the pinned Lean toolchain. [Lean version](lean-toolchain)

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
just test
```

`just test` runs the Rust proxy tests, Python integration tests against Lean, and Playwright tests with real Lean and ProofWidgets4 v0.0.120. To rerun only the browser tests after building the proxy, run `pnpm test`. [Python integration tests](tests/test_preview.py) · [Browser tests](tests/browser/interactive.spec.mjs)

## Build release assets

The build workflow packages the extension WASM, grammar, settings, and snippets once, and builds the native proxy and browser runtime for each supported OS and architecture. The Linux x64 job also tests the extracted runtime with Lean and Chromium. [Build workflow](.github/workflows/build.yml)

Run `just package-runtime` with Python 3.11 or later to build a local runtime archive. Release tags use `v<version>`, matching `extension.toml` and `Cargo.toml`. The tag workflow publishes the extension archive, six platform runtimes, and `SHA256SUMS` to GitHub Releases once all jobs pass.
