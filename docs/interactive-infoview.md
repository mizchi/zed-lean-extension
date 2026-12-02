# Inspect proofs interactively in the browser

English · [日本語](interactive-infoview.ja.md) · [README](../README.md)

Use the browser InfoView to inspect subexpressions, expand traces, pin proof positions, or operate ProofWidgets. It uses the official Lean InfoView frontend and the same Lean server as Zed, so edits in your unsaved buffer are reflected in both views. You can keep [the Markdown pane](infoview.md) open at the same time.

## Open the browser InfoView

Focus a `.lean` file, open **lsp command selector: toggle**, and select **Lean 4: Open Interactive InfoView**. Zed opens your default browser. Use the browser's pin control to keep the current proof position visible as you move to another line in Zed.

The browser commands require Node.js 24 or later on the machine running Lean. If the selector reports that Node.js is required, add `node` to your PATH, check `node --version` in a terminal, and quit and reopen Zed before trying again. You can keep editing Lean and using the Markdown pane while you set up Node.js.

If the browser shows a **Restart File** button after a Lean worker stops, click it to check that buffer again. This also picks up imports you create or fix in a Lake project. [Restart a file from Zed](editing.md#restart-the-current-file)

The server listens on loopback on the machine running Lean. Open this view in Lean projects you trust, since the browser runs JavaScript supplied by project widgets. If you restart Lean's language server, run **Lean 4: Open Interactive InfoView** again to open the new session. [Lean InfoView frontend](https://github.com/leanprover/vscode-lean4/tree/v0.0.244/lean4-infoview)

## Search for lemmas with Loogle

Focus a `.lean` file and choose **Lean 4: Search Loogle** from **lsp command selector: toggle**. At a tactic, the search field starts with the first goal's conclusion. Local names such as `n` become pattern variables such as `?n`.

In the browser InfoView, select an expression and choose **Search Loogle** to start with that text. With no selection, the button uses the current goal. The query can also be entered by hand, for example `Nat.add_zero` or `⊢ ?n + 0 = ?n`.

Review the query and choose **Search** to send it to the public Loogle service. Each result shows its signature and module, links to the declaration in the online docs, and has a button to copy its name. The public index covers Lean and Mathlib and may use a different revision from your project. [Loogle query syntax](https://loogle.lean-lang.org/)

## Try the sample project

From a checkout of this repository, build the sample's ProofWidgets4 dependency and open the Lake project in Zed.

```sh
lake -d tests/browser build ProofWidgets.Component.HtmlDisplay
zed tests/browser
```

Open [Demo.lean](../tests/browser/Demo.lean). If Zed opens the sample in Restricted Mode, trust the sample folder to start Lean.

### Inspect a subexpression

Put the Zed cursor at the start of the final `rfl`. In the browser, hover over an `n` in the goal `⊢ n = n`. The popup shows `n : Nat`. Move the pointer away to close the popup.

### Insert a goal as a comment

With the Zed cursor still on the tactic, choose **Insert goal as comment** in the browser. The goal and its hypotheses are inserted on comment lines above the cursor line in Zed's unsaved buffer.

### Compare a tactic's input and output

With the cursor on a tactic in Zed, choose **Compare tactic** to show Lean's states at its start and end side by side. Changed lines are marked, including new hypotheses and cases. Moving the cursor or editing clears the comparison. The tactic must be recognized by the bundled grammar and Lean must have elaborated it.

### Visit unfinished proofs

Choose **Unfinished proofs** to list declarations with a Lean `sorry` warning in the open files. Choose a declaration to open its source in Zed, or use **Previous unfinished proof** and **Next unfinished proof** to visit those declarations in file order. The list updates with Lean's diagnostics. Open and check other files to include them.

### Expand a trace

Open **All Messages** and expand **Parent trace** to see **Expanded trace child**. The browser requests the children from Lean on expansion. Click again to collapse the trace. Use **Show search** in a trace message and press Enter to keep matches and their ancestors. **Collapse all** clears the search.

![A Nat type popup and expanded trace in the browser InfoView](images/interactive-infoview.png)

### Run ProofWidgets

1. Put the cursor on `#widget counter` and look for **Count 3**. Change `initial := 3` to `initial := 9` in Zed. The button changes to **Count 9** before you save. Click it to reach **Count 10**.
2. Move the cursor to `#html (do`. In the browser, open **Library widget** to see the HTML produced by ProofWidgets4, including the expression `1 + 3` returned by Lean through RPC.

## Which view has which controls?

| Feature | Zed Markdown pane | Browser InfoView |
| --- | --- | --- |
| Goals, hypotheses, diagnostics, and evaluation results | Live preview inside Zed | Interactive rendering in the browser |
| Keep a proof position visible | Pause the pane with **Lean 4: Toggle InfoView Updates** | Pin multiple positions |
| Inspect a subexpression or expand a lazy trace | Rendered text and definition links | Hover popups and expandable trace nodes |
| Project widgets | Fallback text in Markdown | JavaScript and React interactions |

The extension can launch Lean for Lake projects. The VS Code extension also offers import and imported-by trees and management UI for elan and Lake, which are outside lean4mz's current feature set. [VS Code extension v0.0.244 command list](https://github.com/leanprover/vscode-lean4/blob/v0.0.244/vscode-lean4/package.json)
