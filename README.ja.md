# Lean 4 InfoView for Zed

[English](README.md) · 日本語

Lean 4 の証明を書きながら、カーソル位置のゴール・仮定・期待される型・`#eval` の結果を Zed の隣のペインで読める。InfoView は未保存の編集にも追従する。

![Zed の左ペインで三角数を定義し、右の InfoView で証明ゴール「⊢ triangle 4 = 10」と評価値 21 を表示している](docs/images/zed-infoview.jpg)

## インストール

Zed と [elan](https://lean-lang.org/install/) をインストールし、プロジェクトのフォルダーで `lean --version` と `lake --version` が通ることを確認する。ブラウザの対話型 InfoView を使う場合は Node.js 24 以降も用意する。

1. GitHub にサインインし、[Build and distribute](https://github.com/mizchi/zed-lean-extension/actions/workflows/build.yml?query=branch%3Amain) で成功した `main` の実行を開く。
2. ページ下部の **Artifacts** から、拡張本体の `dist-extension` と、自分の環境に合うランタイムを**同じ実行**からダウンロードする。

   | OS | x64（Intel / AMD） | arm64 |
   | --- | --- | --- |
   | macOS | `dist-macos-x64` | `dist-macos-arm64`（Apple Silicon） |
   | Linux | `dist-linux-x64` | `dist-linux-arm64` |
   | Windows | `dist-windows-x64` | `dist-windows-arm64` |

3. それぞれの ZIP を開き、中の `lean4mz-extension.tar.gz` と `lean-infoview-…tar.gz` を同じ空のフォルダーに置く。Zed を終了し、そのフォルダーで下記のコマンドを実行する。すでに `lean4mz` を **Install Dev Extension** で入れている場合は、配布版に切り替える前にその開発版をアンインストールする。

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

**Windows（PowerShell）**

```powershell
$extensions = Join-Path $env:LOCALAPPDATA 'Zed/extensions'
$installed = Join-Path $extensions 'installed/lean4mz'
$work = Join-Path $extensions 'work/lean4mz'
New-Item -ItemType Directory -Force -Path $installed, $work | Out-Null
tar.exe -xzf lean4mz-extension.tar.gz -C $installed
$runtime = Get-Item .\lean-infoview-*.tar.gz
tar.exe -xzf $runtime.FullName -C $work
```

Zed で Lean プロジェクトのフォルダーを開き、`.lean` ファイルに `#eval 6 * 7` と入力する。`.lake/InfoView.md` に `42` が表示されれば導入完了。左右に並べる操作は「[左右に並べて試す](#左右に並べて試す)」を参照。

タグ付きの [GitHub Release](https://github.com/mizchi/zed-lean-extension/releases) から導入するときは、本体を同じ `installed/lean4mz` に展開する。初回に同じタグのランタイムを自動取得する。CI 版を更新するときは、新しい実行の本体とランタイムを組で入れ替える。[Zed のインストール先](https://zed.dev/docs/extensions/installing-extensions)

### 本家の Lean 4 拡張と使い分ける

この拡張の ID は `lean4mz`。Gallery の `lean4` と同じプロファイルにインストールできる。両方を入れた場合は、プロジェクトの `.zed/settings.json` で使いたい言語サーバーを一つ選ぶ。下の設定はこの拡張を選ぶ。本家を使うプロジェクトでは `lean4-lsp` に替える。

```json
{
  "languages": {
    "Lean 4": { "language_servers": ["lean4mz-lsp"] }
  }
}
```

旧 ID の開発版から移行するときは、Zed を終了し、`installed/lean4` がこのリポジトリへの開発用リンクであることを確認して `installed/lean4mz` に改名する。この拡張の言語サーバー設定は `lsp.lean4mz-lsp` に置く。`binary.path` に `lake` や `lean` を指定すると Zed がそれを直接起動するため、InfoView を使う場合は `binary.path` を省略する。

## CI と配布

ブランチへの push、PR、手動実行で、[ワークフロー](.github/workflows/build.yml) が Zed 公式のビルダーで拡張 WASM、Tree-sitter 文法、言語設定、スニペットを一つにまとめる。各 OS・CPU のジョブではネイティブプロキシとブラウザ用依存を別のアーカイブにし、展開後に起動する。Linux x64 では実際の Lean と Chromium で対話操作も検証する。

`extension.toml` と `Cargo.toml` のバージョンに対応する `v<version>` タグを push すると、すべてのビルドとテストの成功後に 7 個のアーカイブと `SHA256SUMS` が GitHub Release に載る。手元の OS 向けのランタイムは `just package-runtime` でも作れる（Python 3.11 以降）。

このリポジトリは `lean4mz` を独立して開発・配布する。Zed の公式 Gallery への掲載は別途レジストリへの申請と審査が必要になる。[公式の公開手順](https://zed.dev/docs/extensions/publishing/publishing-guide)・[登録要件](https://zed.dev/docs/extensions/publishing/prerequisites)

## 開発版をソースから入れる

Zed、rustup の安定版 Rust、just、elan、Node.js 24 以降、pnpm を用意する。Zed の環境から `lean`、`lake`、`node` を起動できるようにする。

```sh
git clone https://github.com/mizchi/zed-lean-extension.git
cd zed-lean-extension
just build
```

Zed の拡張一覧で **Install Dev Extension** を選び、このリポジトリのルートを指定する。Zed は初回に Lean の Tree-sitter 文法を取得してコンパイルする。チェックアウトを移動したときは、移動先で再ビルドして開発拡張をインストールし直す。

## 左右に並べて試す

1. このフォルダーを Zed で開き、[Scratch.lean](Scratch.lean) を選ぶ。初回は拡張が `.lake/InfoView.md` を開く。
2. `InfoView.md` の Markdown ソースを選び、コマンドパレットで **markdown: open preview to the side** を実行する。左ペインを `Scratch.lean` に戻す。左右の配置は手動で、以後のプレビュー更新は自動。
3. `decide` の先頭にカーソルを置くと `⊢ triangle 4 = 10` が見える。`#eval triangle 6` の引数を `7` に変えると、保存前に評価値が `21` から `28` に変わる。

ペインを閉じた場合は Lean ファイルで **lsp command selector: toggle → Lean 4: Open InfoView** を実行するか、生成先の `.lake/InfoView.md` を開く。

## 部分式の型・トレース・ProofWidgets

Lean ファイルにカーソルを置き、コマンドパレットで **lsp command selector: toggle → Lean 4: Open Interactive InfoView** を選ぶ。既定ブラウザに公式 Lean InfoView が開き、Zed と同じ Lean サーバーのカーソル位置・未保存の編集を表示する。Zed 内の Markdown ペインも併用できる。

| 試すこと | 操作 |
| --- | --- |
| 部分式の型 | ゴールに含まれる変数や式にマウスを置くと、ポップアップにその部分式の型が出る。 |
| トレース | **All Messages** を開き、トレース行の三角をクリックする。Lean から子ノードを取得して展開する。 |
| ProofWidgets | `#widget` や ProofWidgets4 の `#html` の行にカーソルを置く。表示された React コンポーネントのボタンや開閉項目を操作できる。 |

![ブラウザの InfoView で変数 n の型 Nat を表示し、Parent trace を展開して子トレースを表示している](docs/images/interactive-infoview.png)

この画面は信頼する Lean プロジェクトで開く。プロジェクトが提供したウィジェットの JavaScript をブラウザで実行する。InfoView のライブラリはローカル配信され、Zed と Lean を同じマシンで使うローカル開発向けに、接続先をループバックに限定している。Zed の言語サーバーを再起動したら、同じコマンドで開き直す。

実例は [Demo.lean](tests/browser/Demo.lean)。`just test` の実行後、Zed で `tests/browser` をプロジェクトとして開く。Restricted Mode が表示されたら、このサンプルフォルダーを信頼して Lean サーバーを起動する。

未保存の編集への追従を試すには、`#widget counter` の行にカーソルを置き、対話型 InfoView を開く。ボタンに **Count 3** と表示されたら、Zed で同じ行の `initial := 3` を `initial := 9` に書き換える。保存前に **Count 9** に変わり、ボタンをクリックすると **Count 10** になる。[公式 InfoView の埋め込み仕様](https://github.com/leanprover/vscode-lean4/tree/v0.0.244/lean4-infoview)

## Markdown ペインの表示を切り替える

Lean ソース側にフォーカスを置き、コマンドパレットで **lsp command selector: toggle** を開く。次の名前で検索し、Enter で実行する。同じコマンドをもう一度実行すると元の表示に戻る。

| コマンド（先頭の `Lean 4: Toggle` は共通） | 動作 |
| --- | --- |
| `InfoView Updates` | 右ペイン全体を一時停止する。左で証明を編集しても表示は固定され、再開すると現在のカーソル位置と未保存の編集に追従する。 |
| `Expected Type` | カーソル位置の期待型を表示する。 |
| `All Messages` | ファイル全体のメッセージ一覧を表示する。カーソル位置の診断は引き続き読める。 |
| `Type Assumptions` / `Instance Assumptions` | 型変数の仮定と型クラスのインスタンスを個別に表示する。 |
| `Inaccessible Assumptions` / `Let Values` | 名前に `✝` が付く仮定と、ローカルの `let` 束縛の値を個別に表示する。 |

表示の選択は言語サーバーのセッション中有効。一時停止中の設定変更は再開時に反映する。仮定のフィルターには Lean が返す構造化ゴールを使う。旧サーバーがプレーンテキストだけを返す場合は、そのテキストをそのまま表示する。

## VS Code 版との対応

比較対象は公式拡張 v0.0.244。証明ゴール、期待型、診断、定義への移動、Unicode 略記は Zed でも使える。定義への移動はゴール下の **Definitions** リンクから行う。[公式版のコマンド一覧](https://github.com/leanprover/vscode-lean4/blob/v0.0.244/vscode-lean4/package.json)

| 公式版の機能 | Zed での対応 |
| --- | --- |
| InfoView の一時停止・表示項目の切り替え | 上の7コマンド。Zed では表示中の Markdown 全体を一時停止する。 |
| 複数の証明位置のピン留め | ブラウザ版のピンで固定できる。Markdown ペインは現在の表示の一時停止に対応。 |
| 部分式にマウスを合わせて型を表示・トレースを展開 | ブラウザ版でホバーによる型表示と遅延トレースの展開に対応。 |
| ProofWidgets の対話 UI | ブラウザ版でプロジェクトのウィジェットを実行する。Markdown ペインには代替テキストを表示する。 |
| モジュールの import / imported-by ツリー、elan・Lake の管理画面 | 未移植。Lake プロジェクトの言語サーバーは起動できる。 |

## 実装とテスト

[src/lib.rs](src/lib.rs) が Zed とネイティブの [lean-proxy](proxy) を接続する。プロジェクトルートに `lakefile.toml` または `lakefile.lean` がある場合は `lake serve --`、単独ファイルでは `lean --server` を起動する。Lake の依存モジュールを使う場合は Lake ファイルのあるフォルダーを開き、必要なライブラリを先に `lake build` する。

`just test` はプロキシの Rust テストと、実際の Lean を使った [統合テスト](tests/test_preview.py) を実行する。統合テストには Python 3.9 以降を使う。ブラウザの E2E は Playwright の Chromium、Lean、ProofWidgets4 v0.0.120 を使う。初回は `pnpm exec playwright install chromium` で Chromium を用意する。サンプルとテストの Lean バージョンは [lean-toolchain](lean-toolchain) に固定している。

プロキシ、言語設定、スニペットは [zed-lean4 の 2871cfd](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) を取り込んだ。ライセンスは [Apache-2.0](LICENSE.txt)。
