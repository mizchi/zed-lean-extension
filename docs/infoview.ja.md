# コードの隣で証明ゴールを読む

[English](infoview.md) · 日本語 · [README](../README.ja.md)

Markdown 版の InfoView は、ゴール、仮定、期待される型、診断、評価結果を Zed の隣のペインに表示します。ソースのカーソル位置に追従し、保存前の編集も反映します。

## 右ペインを開く

1. `.lean` ファイルにフォーカスします。Zed のコマンドパレットで **lsp command selector: toggle** を実行し、**Lean 4: Open InfoView** を選ぶと `.lake/InfoView.md` が開きます。
2. Markdown タブを選んだ状態で **markdown: open preview to the side** を実行します。
3. 左の Lean ソースにフォーカスを戻します。右ペインはカーソル移動に追従します。閉じたあとも同じ手順で開き直せます。

![左に Lean のソース、右に Markdown 版 InfoView を表示した Zed](images/zed-infoview.jpg)

## 証明と評価の更新を確かめる

リポジトリのサンプルを Zed で開き、`decide` の先頭にカーソルを置くと `⊢ triangle 4 = 10` が表示されます。`#eval triangle 6` の引数を `7` に変えると、保存前に **All messages** の評価結果が `21` から `28` に変わります。`#eval` 行にカーソルを移すと、同じ評価結果を **Messages** でも確認できます。[Scratch.lean](../Scratch.lean)

仮定も見るには次の証明を試します。`exact hp` の先頭にカーソルを置くと、仮定 `hp : p` と残りのゴール `⊢ p` が見えます。

```lean
example (p : Prop) : p → p := by
  intro hp
  exact hp
```

**Goal** はカーソル位置で残っている証明ゴール、**Expected type** はその項に求められる型と文脈です。**Messages** はカーソル位置の情報を表示します。**All messages** には、そのファイル全体の診断や `#eval` の結果が並びます。

## ソースと定義に移動する

ページ上部のファイル名と行番号から、現在位置のソースに戻れます。メッセージの位置リンクも対応する行を開きます。プレビューでは、ゴールや期待される型の下の **Definitions** に `Nat` などの名前が表示されます。名前をクリックすると定義へ移動します。

## 証明の提案を確認して適用する

Zed から Node.js を使える状態で `simp?` などを実行し、Markdown プレビューの **Review Lean suggestions** を開きます。ブラウザで置き換え後のコードを確認し、**Apply suggestion** を押すと Zed の未保存バッファーに反映されます。ファイルを編集した場合は、現在のプレビューから提案を開き直してください。

## 表示内容を切り替える

Lean ソースにフォーカスを戻し、**lsp command selector: toggle** から次のコマンドを選びます。同じコマンドを再実行すると元の表示に戻ります。

| コマンド | 動作 |
| --- | --- |
| `Lean 4: Toggle InfoView Updates` | ペイン全体を一時停止します。再開すると現在のカーソル位置と編集内容に追従します。 |
| `Lean 4: Toggle Expected Type` | 項の期待型と文脈を表示・非表示にします。 |
| `Lean 4: Toggle All Messages` | ファイル全体の一覧を切り替えます。カーソル位置のメッセージは表示されます。 |
| `Lean 4: Toggle Type Assumptions` | `α : Type` のような型変数の仮定を切り替えます。 |
| `Lean 4: Toggle Instance Assumptions` | ローカルの型クラスインスタンスを切り替えます。 |
| `Lean 4: Toggle Inaccessible Assumptions` | 名前に `✝` が付く仮定を切り替えます。 |
| `Lean 4: Toggle Let Values` | ローカルの `let` 束縛の右辺を切り替えます。 |

次の例で、型変数、インスタンス、ローカル値の表示を切り替えられます。

```lean
example (α : Type) [inst : Inhabited α] : α := by
  let witness : α := default
  exact witness
```

`exact witness` の先頭にカーソルを置きます。**Toggle Type Assumptions** は `α : Type`、**Toggle Instance Assumptions** は `inst : Inhabited α`、**Toggle Let Values** は `witness` の値の表示を切り替えます。

設定は言語サーバーのセッション中有効です。一時停止中に切り替えた項目は、更新を再開したときに反映されます。仮定の絞り込みには Lean が返す構造化ゴールを使います。プレーンテキストのゴールが返った場合は、そのまま表示します。複数の証明位置のピン留め、部分式の型表示、トレースやウィジェットの操作は[ブラウザ版 InfoView](interactive-infoview.ja.md) で使えます。
