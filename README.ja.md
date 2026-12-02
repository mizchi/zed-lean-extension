# lean4mz

[English](README.md) · 日本語

lean4mz は Zed 向けの独立した Lean 4 拡張です。シンタックスハイライト、Unicode 略記入力、Lean の言語サーバーによる診断に対応します。

InfoView では、カーソル位置の証明ゴール・仮定・期待される型・`#eval` の結果を、コードの隣のペインで確認できます。未保存の編集にも追従します。

![Zed の左ペインで三角数を定義し、右の InfoView で証明ゴール「⊢ triangle 4 = 10」と評価値 21 を表示している](docs/images/zed-infoview.jpg)

## インストール

Zed をインストールし、elan で Lean を入れる。ターミナルで `zed --version` と `lean --version` が通ることを確認する。ブラウザの対話型 InfoView を使う場合は Node.js 24 以降も用意する。[Lean のインストール](https://lean-lang.org/install/) · [Zed CLI の設定](https://zed.dev/docs/reference/cli)

すでに `lean4mz` の開発版を入れている場合は、先に Zed の拡張一覧でアンインストールする。Zed を終了し、自分の OS のコマンドを実行して、最新のリリースを普段使う Zed にインストールする。リリース版の更新も同じコマンドで行える。[最新の GitHub Release](https://github.com/mizchi/zed-lean-extension/releases/latest) · [Zed のインストール先](https://zed.dev/docs/extensions/installing-extensions)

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

**Windows（PowerShell）**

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

## クイックスタート

既存の Lean プロジェクトでは、`lakefile.toml` または `lakefile.lean` があるフォルダーを Zed で開く。拡張をすぐに試すには、評価と証明を含む単独ファイルを作って開く。

**macOS / Linux**

```sh
demo=$(mktemp -d)
printf '%s\n' '#eval 6 * 7' '' 'example (n : Nat) : n + 0 = n := by' '  simp?' > "$demo/Hello.lean"
zed "$demo" "$demo/Hello.lean"
```

**Windows（PowerShell）**

```powershell
$demo = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $demo | Out-Null
$sample = Join-Path $demo 'Hello.lean'
Set-Content -Encoding ascii -Path $sample -Value @('#eval 6 * 7', '', 'example (n : Nat) : n + 0 = n := by', '  simp?')
zed $demo $sample
```

Restricted Mode が表示されたら、サンプルフォルダーを信頼して Lean を起動する。初回はランタイムの自動取得と Lean の言語サーバーの起動を待つ。

## 左右に並べて試す

1. `Hello.lean` にフォーカスする。`Cmd+Shift+P`（macOS）または `Ctrl+Shift+P`（Linux・Windows）でコマンドパレットを開く。**lsp command selector: toggle** を実行し、**Lean 4: Open InfoView** を選ぶと `.lake/InfoView.md` が開く。
2. `InfoView.md` を選んだ状態で **markdown: open preview to the side** を実行する。既定のショートカットは macOS では `Cmd+K` のあと `V`、Linux・Windows では `Ctrl+K` のあと `V`。
3. 左の `Hello.lean` に戻り、`#eval` の行で右に `42` が出ることを確認する。`7` を `8` に書き換えると、保存前に `48` に更新される。
4. `simp?` の先頭にカーソルを置くと `⊢ n + 0 = n` が見える。**editor: toggle code actions**（macOS は `Cmd+.`、Linux・Windows は `Ctrl+.`）を開き、**Try this** を選ぶと `simp?` が Lean の提案で置き換わる。

部分式の型表示、タクティク前後の比較、補題検索を使うときは Lean ファイルに戻り、LSP コマンド一覧から **Lean 4: Open Interactive InfoView** または **Lean 4: Search Loogle** を選ぶ。ブラウザが開く。Node.js 24 以降が必要。[ブラウザ版 InfoView](docs/interactive-infoview.ja.md)

LSP コマンド一覧が出ないときは、`.lean` ファイルにフォーカスし、フォルダーの信頼設定と `lean4mz-lsp` の選択を確認する。依存関係があるプロジェクトは Lake ファイルのあるフォルダーを開く。[言語サーバーの切り替え](#本家の-lean-4-拡張と使い分ける) · [Lake プロジェクトの開き方](docs/editing.ja.md#単独ファイルと-lake-プロジェクトを開く)

## 機能一覧

| 機能 | できること | 詳しい使い方 |
| --- | --- | --- |
| Lean の編集 | 構文ハイライト、インデント、括弧の対応、スニペット、言語サーバーの補完を使う。 | [Zed で Lean 4 を書く](docs/editing.ja.md#宣言を書く) |
| Unicode 入力 | `\to` などの略記を展開し、途中まで入力した略記を補完する。ホバーや一覧で記号を調べる。 | [Unicode 略記](docs/editing.ja.md#unicode-を入力検索する) |
| 診断と定義への移動 | エディターで証明の状態、警告、エラー、タクティクのゴールを確認し、名前の定義に移動する。 | [診断と定義への移動](docs/editing.ja.md#診断を読む定義に移動する) |
| ファイルの再検査 | 今開いている Lean ファイルを再検査し、そのファイルが使う変更済みの Lake 依存を再ビルドする。 | [ファイルを再検査する](docs/editing.ja.md#開いているファイルを再検査する) |
| コードの隣の InfoView | ゴール、仮定、期待型、`#eval` の結果を確認する。更新の一時停止や表示項目の切り替えもできる。 | [Markdown 版 InfoView](docs/infoview.ja.md) |
| 対話型 InfoView | ブラウザでタクティク前後のゴールを比較し、未証明の宣言を回る。トレース検索、部分式の型表示、ProofWidgets にも対応する。 | [ブラウザ版 InfoView](docs/interactive-infoview.ja.md) |
| 補題検索 | ゴールの式や補題名を手がかりに、Lean と Mathlib の補題を探す。 | [Loogle で補題を探す](docs/interactive-infoview.ja.md#loogle-で補題を探す) |

<details>
<summary>ブラウザ版 InfoView のスクリーンショット</summary>

![ブラウザの InfoView で変数 n の型 Nat を表示し、Parent trace を展開して子トレースを表示している](docs/images/interactive-infoview.png)

</details>

## 本家の Lean 4 拡張と使い分ける

この拡張の ID は `lean4mz`。Gallery の `lean4` と同じプロファイルにインストールできる。両方を入れた場合は、プロジェクトの `.zed/settings.json` で使いたい言語サーバーを一つ選ぶ。下の設定はこの拡張を選ぶ。本家を使うプロジェクトでは `lean4-lsp` に替える。

```json
{
  "languages": {
    "Lean 4": { "language_servers": ["lean4mz-lsp"] }
  }
}
```

## 開発・コントリビュート

ソースからのビルド、Zed でのローカルデバッグ、テストの実行はコントリビューションガイドを参照。[CONTRIBUTING.md](CONTRIBUTING.md)

プロキシ、言語設定、スニペットは [zed-lean4 の 2871cfd](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) を取り込んだ。ライセンスは [Apache-2.0](LICENSE.txt)。
