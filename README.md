# Lean 4 InfoView for Zed

Zed で Lean 4 のソースを編集しながら、カーソル位置の証明ゴール、ローカル仮定、期待される型、診断、`#eval` の値を隣のペインに表示する開発拡張。未保存の変更にも追従する。

## インストール

Zed、rustup の安定版 Rust、just、elan を用意し、Zed の環境から `lean` と `lake` を起動できるようにする。

```sh
git clone https://github.com/mizchi/zed-lean-extension.git
cd zed-lean-extension
just build
```

Zed の拡張一覧で **Install Dev Extension** を選び、このリポジトリのルートを指定する。Zed は初回に Lean の Tree-sitter 文法を取得してコンパイルする。拡張 ID は `lean4` なので、インストール先のプロファイルでは既存の Lean 4 拡張がこの開発版に置き換わる。チェックアウトを移動したときは、移動先で再ビルドして開発拡張をインストールし直す。

## 左右に並べて試す

1. このフォルダーを Zed で開き、[Scratch.lean](Scratch.lean) を選ぶ。初回は拡張が `.lake/InfoView.md` を開く。
2. `InfoView.md` の Markdown ソースを選び、コマンドパレットで **markdown: open preview to the side** を実行する。左ペインを `Scratch.lean` に戻す。左右の配置は手動で、以後のプレビュー更新は自動。
3. `decide` の先頭にカーソルを置くと `⊢ triangle 4 = 10` が見える。`#eval triangle 6` の引数を `7` に変えると、保存前に評価値が `21` から `28` に変わる。

ペインを閉じた場合は Lean ファイルで **lsp command selector: toggle → Lean 4: Open InfoView** を実行するか、生成先の `.lake/InfoView.md` を開く。

## 証明中に InfoView の表示を切り替える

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
| 複数の証明位置のピン留め | 未移植。現在の表示を一時停止する機能は利用できる。 |
| 部分式にマウスを合わせて型を表示・トレースを展開 | RPC はプロキシに実装済み。Markdown ペインから操作する UI は未実装。 |
| ProofWidgets の対話 UI | Lean が返した代替テキストを表示する。React ウィジェットの実行は未実装。 |
| モジュールの import / imported-by ツリー、elan・Lake の管理画面 | 未移植。Lake プロジェクトの言語サーバーは起動できる。 |

## 実装とテスト

[src/lib.rs](src/lib.rs) が Zed とネイティブの [lean-proxy](proxy) を接続する。プロジェクトルートに `lakefile.toml` または `lakefile.lean` がある場合は `lake serve --`、単独ファイルでは `lean --server` を起動する。Lake の依存モジュールを使う場合は Lake ファイルのあるフォルダーを開き、必要なライブラリを先に `lake build` する。

`just test` はプロキシの Rust テストと、実際の Lean を使った [統合テスト](tests/test_preview.py) を実行する。統合テストには Python 3.9 以降を使う。サンプルとテストの Lean バージョンは [lean-toolchain](lean-toolchain) に固定している。

プロキシ、言語設定、スニペットは [zed-lean4 の 2871cfd](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) を取り込んだ。ライセンスは [Apache-2.0](LICENSE.txt)。
