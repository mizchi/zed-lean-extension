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

Zed で Lean プロジェクトを開く。すぐに試すには、ターミナルで1行のサンプルを作って開く。

**macOS / Linux**

```sh
demo=$(mktemp -d)
printf '%s\n' '#eval 6 * 7' > "$demo/Hello.lean"
zed "$demo" "$demo/Hello.lean"
```

**Windows（PowerShell）**

```powershell
$demo = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $demo | Out-Null
$sample = Join-Path $demo 'Hello.lean'
Set-Content -Encoding ascii -Path $sample -Value '#eval 6 * 7'
zed $demo $sample
```

Restricted Mode が表示されたら、生成したサンプルフォルダーを信頼して Lean を起動する。初回に OS と CPU に合うランタイムが自動で取得される。生成された `.lake/InfoView.md` に `42` が表示されることを確認する。[左右に並べて試す](#左右に並べて試す)

### 本家の Lean 4 拡張と使い分ける

この拡張の ID は `lean4mz`。Gallery の `lean4` と同じプロファイルにインストールできる。両方を入れた場合は、プロジェクトの `.zed/settings.json` で使いたい言語サーバーを一つ選ぶ。下の設定はこの拡張を選ぶ。本家を使うプロジェクトでは `lean4-lsp` に替える。

```json
{
  "languages": {
    "Lean 4": { "language_servers": ["lean4mz-lsp"] }
  }
}
```

## 左右に並べて試す

1. `Hello.lean` にフォーカスし、**lsp command selector: toggle → Lean 4: Open InfoView** で `.lake/InfoView.md` を開く。そのタブで **markdown: open preview to the side** を実行する。
2. 左ペインを `Hello.lean` に戻す。`#eval 6 * 7` を `#eval 6 * 8` に変更すると、保存前に右ペインの結果が `42` から `48` に変わる。スクリーンショットの証明ゴールは次のサンプルで確認できる。[Scratch.lean](Scratch.lean)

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

## 開発・コントリビュート

ソースからのビルド、Zed でのローカルデバッグ、テストの実行はコントリビューションガイドを参照。[CONTRIBUTING.md](CONTRIBUTING.md)

プロキシ、言語設定、スニペットは [zed-lean4 の 2871cfd](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) を取り込んだ。ライセンスは [Apache-2.0](LICENSE.txt)。
