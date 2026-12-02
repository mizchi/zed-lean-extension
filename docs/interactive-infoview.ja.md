# ブラウザで証明を対話的に調べる

[English](interactive-infoview.md) · 日本語 · [README](../README.ja.md)

ブラウザ版 InfoView では、部分式の型を調べたり、トレースを展開したり、証明位置をピン留めしたり、ProofWidgets を操作したりできます。公式の Lean InfoView のフロントエンドを使い、Zed と同じ Lean サーバーにつなぐため、未保存の編集も反映されます。[Markdown 版](infoview.ja.md) と同時に開いておくこともできます。

## ブラウザ版を開く

`.lean` ファイルにフォーカスし、**lsp command selector: toggle → Lean 4: Open Interactive InfoView** を実行すると既定のブラウザが開きます。ブラウザ側のピン操作で、Zed のカーソルを別の行に動かしたあとも現在の証明位置を表示しておけます。

ブラウザを開くコマンドには、Lean を実行するマシンに Node.js 24 以降が必要です。LSP コマンド一覧に Node.js が必要と表示されたら、PATH に `node` を追加し、ターミナルで `node --version` を確認してから Zed を終了して開き直します。設定中も Lean の編集と Markdown 版 InfoView は使えます。

Lean のファイル処理が止まってブラウザに **Restart File** が出たら、クリックしてそのファイルを再検査できます。Lake プロジェクトで不足していた import の追加や修正を反映するときにも使えます。[Zed から再検査する](editing.ja.md#開いているファイルを再検査する)

接続先は Lean を実行しているマシンのループバックです。プロジェクトのウィジェットが供給する JavaScript をブラウザで実行するため、信頼できる Lean プロジェクトで開きます。Lean の言語サーバーを再起動した場合は、Zed から **Lean 4: Open Interactive InfoView** をもう一度実行します。[Lean InfoView のフロントエンド](https://github.com/leanprover/vscode-lean4/tree/v0.0.244/lean4-infoview)

## Loogle で補題を探す

`.lean` ファイルにフォーカスし、**lsp command selector: toggle → Lean 4: Search Loogle** を選びます。タクティク上では最初のゴールの結論が検索欄に入り、`n` などのローカル変数は `?n` のようなパターン変数になります。

ブラウザ版 InfoView で式を選択して **Search Loogle** を押すと、その式から検索できます。選択がなければ現在のゴールが入ります。`Nat.add_zero` や `⊢ ?n + 0 = ?n` を手入力しても検索できます。

検索欄を確認して **Search** を押すと、入力したクエリを公開 Loogle サービスへ送ります。検索結果には型とモジュールが表示され、名前をクリックするとオンラインドキュメントの定義を開きます。**Copy name** で名前をコピーできます。検索先は公開されている Lean と Mathlib の索引で、手元のプロジェクトとバージョンが異なる場合があります。 [Loogle の検索構文](https://loogle.lean-lang.org/)

## サンプルプロジェクトを試す

このリポジトリのチェックアウトでサンプルの ProofWidgets4 依存をビルドし、Lake プロジェクトを Zed で開きます。

```sh
lake -d tests/browser build ProofWidgets.Component.HtmlDisplay
zed tests/browser
```

[Demo.lean](../tests/browser/Demo.lean) を開きます。Restricted Mode が表示されたら、サンプルフォルダーを信頼して Lean を起動します。

### 部分式の型を調べる

Zed で最後の `rfl` の先頭にカーソルを置きます。ブラウザでゴール `⊢ n = n` の `n` にマウスを合わせると、ポップアップに `n : Nat` が表示されます。マウスを離すと閉じます。

### ゴールをコメントとして挿入する

Zed のカーソルをタクティクに置き、ブラウザで **Insert goal as comment** を押します。カーソル行の上に、ゴールと仮定が行コメントとして挿入されます。編集は Zed の未保存バッファーに反映されます。

### タクティク前後のゴールを比べる

Zed でタクティク上にカーソルを置き、**Compare tactic** を押します。Lean が返した実行前後の状態が並び、変化した行や、新しい仮定・ケースを見比べられます。カーソル移動や編集で表示が閉じます。文法で認識でき、Lean が検査済みのタクティクで使えます。

### 未証明の宣言を回る

**Unfinished proofs** に、開いているファイルのうち Lean が `sorry` を報告した宣言が並びます。名前を選ぶと Zed でその宣言が開きます。**Previous unfinished proof** と **Next unfinished proof** で、ファイル名と行番号の順に移動できます。一覧は診断に追従します。

### トレースを展開する

**All Messages** を開き、**Parent trace** を展開すると **Expanded trace child** が現れます。展開した時点でブラウザが Lean から子トレースを取得します。もう一度クリックすると折りたためます。トレースメッセージの **Show search** を開いて Enter を押すと、一致した項目とその親だけが残ります。**Collapse all** で検索を解除できます。

![ブラウザ版 InfoView の Nat 型ポップアップと展開したトレース](images/interactive-infoview.png)

### ProofWidgets を操作する

1. `#widget counter` の行にカーソルを置くと、**Count 3** が表示されます。Zed で `initial := 3` を `initial := 9` に変えると、保存前に **Count 9** になります。ボタンを押すと **Count 10** に変わります。
2. `#html (do` の行に移り、ブラウザで **Library widget** を開きます。ProofWidgets4 が生成した HTML と、Lean が RPC で返した式 `1 + 3` が表示されます。

## 表示先ごとに使える操作

| 機能 | Zed の Markdown ペイン | ブラウザ版 InfoView |
| --- | --- | --- |
| ゴール・仮定・診断・評価結果 | Zed 内のライブプレビュー | ブラウザ内の対話表示 |
| 証明位置を固定する | **Lean 4: Toggle InfoView Updates** でペイン全体を一時停止 | 複数箇所をピン留め |
| 部分式の型や遅延トレースを調べる | テキスト表示と定義へのリンク | 型のポップアップとトレースの展開 |
| プロジェクトのウィジェット | Markdown の代替テキスト | JavaScript・React の操作 |

Lake プロジェクトの言語サーバーはこの拡張から起動できます。VS Code 版にある import ツリー、被 import ツリー、elan と Lake の管理画面は未移植です。[VS Code 版 v0.0.244 のコマンド一覧](https://github.com/leanprover/vscode-lean4/blob/v0.0.244/vscode-lean4/package.json)
