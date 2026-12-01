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

## 実装とテスト

[src/lib.rs](src/lib.rs) が Zed とネイティブの [lean-proxy](proxy) を接続する。プロジェクトルートに `lakefile.toml` または `lakefile.lean` がある場合は `lake serve --`、単独ファイルでは `lean --server` を起動する。Lake の依存モジュールを使う場合は Lake ファイルのあるフォルダーを開き、必要なライブラリを先に `lake build` する。

`just test` はプロキシの Rust テストと、実際の Lean を使った [統合テスト](tests/test_preview.py) を実行する。統合テストには Python 3.9 以降を使う。サンプルとテストの Lean バージョンは [lean-toolchain](lean-toolchain) に固定している。

プロキシ、言語設定、スニペットは [zed-lean4 の 2871cfd](https://github.com/blackbird314/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) を取り込んだ。ライセンスは [Apache-2.0](LICENSE.txt)。
