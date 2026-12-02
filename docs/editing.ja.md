# Zed で Lean 4 を書く

[English](editing.md) · 日本語 · [README](../README.ja.md)

`.lean` ファイルを開くと、構文ハイライト、インデント、括弧の対応、Unicode 入力、スニペット、言語サーバーによる診断を使えます。ゴールや評価結果を隣に並べて読むには、[Zed 内の InfoView](infoview.ja.md) を開きます。

## 宣言を書く

`theorem` や `example` と入力し、Zed の補完からスニペットを選びます。`def`、`instance`、`structure`、`have`、`calc` などのスニペットもあります。挿入後は Tab キーで入力欄を移動できます。文法はコマンドとタクティクをハイライトし、`⟨⟩` などの括弧や、`by`、`do`、`where` に続くブロックのインデントを扱います。[スニペット一覧](../snippets/lean%204.json)

次の例で、矢印は `\to` のあとにスペースを入力すると書けます。`exact hp` にマウスを合わせると、ソース上のホバーで仮定 `hp : p` とゴール `⊢ p` を確認できます。

```lean
theorem editingDemo (p : Prop) : p → p := by
  intro hp
  exact hp
```

## Unicode を入力・検索する

| Lean バッファーでの入力 | 結果 |
| --- | --- |
| `\to` のあとにスペース | `→` とスペース |
| `\alpha` のあとにスペース | `α` とスペース |
| `\all` のあとにスペース | `∀` とスペース |
| `\<>` | `⟨⟩` が入り、カーソルは括弧の内側 |

`\alp` まで入力すると補完候補から探せます。すでに書かれている `→` などの記号にマウスを合わせると、対応する略記を確認できます。一覧を開くには、Lean ファイルで **lsp command selector: toggle → Lean 4: Show Unicode Input Abbreviations** を実行します。`.lake/AbbreviationView.md` が開きます。[略記テーブル](../proxy/data/abbreviations.json)

## 診断を読む・定義に移動する

Zed のインライン診断を有効にすると、ソースの横で結果を確認できます。証明が完了すると **✅ Goals accomplished** が表示されます。`exact hp` を `sorry` に変えると警告、`exact missingName` に変えるとエラーが出ます。`exact hp` に戻すと解消します。Lean の `Try this:` も、インラインで読めるよう一行に整形されます。

ソース中の名前には Zed の **Go to Definition** を使えます。ゴールに現れる名前から移動するには、InfoView のゴール下にある **Definitions** を使います。[InfoView のリンク](infoview.ja.md#ソースと定義に移動する)

## Zed 上で証明の提案を適用する

`simp?` や `rw?` の行にカーソルを置き、**editor: toggle code actions** を実行します。矢印キーで Lean の **Try this** を選び、Enter で現在のバッファーに適用します。

## Lean の処理中の範囲を見る

Lean 4 の **Inlay Hints** を有効にすると、処理中の範囲の先頭に、何行目から何行目までを検査しているか表示されます。処理の完了、編集、ファイルを閉じたときに表示が消えます。Problems には追加されません。この表示だけを無効にするには、言語サーバーの `initialization_options.lean4mz` で `showProcessingRanges` を `false` に設定します。 [Zed のインレイヒント](https://zed.dev/docs/configuring-languages#inlay-hints)

```json
{
  "languages": {
    "Lean 4": { "inlay_hints": { "enabled": true } }
  }
}
```

## 開いているファイルを再検査する

`.lean` ファイルにフォーカスし、Zed のコマンドパレットで **editor: toggle code actions** を実行して **Lean 4: Restart File** を選びます。保存前の編集を含めて、開いているファイルを Lean が再検査します。Lake プロジェクトでは、そのファイルが使う依存のうち変更されたものも再ビルドします。他のファイルと言語サーバーはそのまま動作します。

## 単独ファイルと Lake プロジェクトを開く

単独ファイルでは `lean --server` が起動します。`lakefile.toml` または `lakefile.lean` がある場合は、そのファイルがあるフォルダーを Zed で開くと `lake serve --` が使われます。プロジェクト全体をビルドするときは `lake build` を実行します。Lean 拡張を両方入れている場合は、プロジェクト設定で `lean4mz-lsp` を選びます。[言語サーバーの切り替え](../README.ja.md#本家の-lean-4-拡張と使い分ける)

## Mathlib のビルド済みファイルを取得する

import した Mathlib モジュールのビルド済みファイルがなく、Lean が検査を続けられない場合、Zed の診断に Lake プロジェクトのルートと `lake exe cache get` が表示されます。ターミナルで案内されたフォルダーからコマンドを実行し、対象ファイルのコードアクションで **Lean 4: Restart File** を選びます。[Mathlib プロジェクトのセットアップ](https://leanprover-community.github.io/install/project.html)

## 依存の自動再ビルドを設定する

Lean 4.36 は、ファイルを開くと変更済みの依存を既定で再ビルドします。Lake プロジェクトで必要なときだけ再ビルドするには、`.zed/settings.json` で `automaticallyBuildDependencies` を `false` にします。

```json
{
  "lsp": {
    "lean4mz-lsp": {
      "initialization_options": {
        "lean4mz": { "automaticallyBuildDependencies": false }
      }
    }
  }
}
```

設定の変更後は **editor: restart language server** を実行します。開いているファイルの依存を手動で再ビルドするには **Lean 4: Restart File** を使います。自動再ビルドを明示的に有効にするには `true` を指定します。

## 証明本体を折りたたむ

`.zed/settings.json` に次の設定を追加し、言語サーバーを再起動します。

```json
{
  "languages": {
    "Lean 4": {
      "document_folding_ranges": "on"
    }
  },
  "lsp": {
    "lean4mz-lsp": {
      "initialization_options": {
        "lean4mz": {
          "proofFoldingOnly": true
        }
      }
    }
  }
}
```

複数行の証明があるファイルで **editor: fold all** を実行すると、定理の文を残して証明本体を畳めます。個別に開くには、行番号横の折りたたみボタンを押すか、定理の行で **editor: unfold lines** を実行します。**editor: unfold all** は手動で畳んだ範囲もすべて開きます。

Lean が証明範囲を返す場合はその範囲を使います。Lean 4.36 では `theorem`、`lemma`、`example` の本体を構文から検出します。証明範囲が一件もないファイルでは、Zed の通常の折りたたみ規則が使われます。[Zed の折りたたみ設定](https://zed.dev/docs/reference/all-settings#lsp-folding-ranges)
