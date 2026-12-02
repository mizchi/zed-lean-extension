# Read proof goals beside your code

English · [日本語](infoview.ja.md) · [README](../README.md)

Use the Markdown InfoView to watch Lean's goals, hypotheses, expected type, diagnostics, and evaluation results while you edit. It follows the position in the source editor and uses the current buffer, including unsaved changes.

## Open the side pane

1. Focus a `.lean` file. From Zed's command palette run **lsp command selector: toggle**, then choose **Lean 4: Open InfoView**. This opens `.lake/InfoView.md`.
2. With the Markdown tab focused, run **markdown: open preview to the side**.
3. Return focus to the Lean file on the left. The preview on the right follows the cursor. Repeat the same commands to reopen it.

![Zed with Lean code on the left and its Markdown InfoView on the right](images/zed-infoview.jpg)

## Watch the proof and evaluation update

Open the repository sample in Zed. Place the cursor at the start of `decide` to see `⊢ triangle 4 = 10`. Edit the argument in `#eval triangle 6` to `7`. Under **All messages**, the value changes from `21` to `28` before you save. Move the cursor into the `#eval` line to see its result under **Messages** at the cursor. [Scratch.lean](../Scratch.lean)

To see hypotheses as well as the target, try this proof. At the start of `exact hp`, Lean reports the local hypothesis `hp : p` and the remaining goal `⊢ p`.

```lean
example (p : Prop) : p → p := by
  intro hp
  exact hp
```

**Goal** shows what remains to prove at the cursor. **Expected type**, when present, describes the type Lean expects at a term and the context available there. **Messages** shows feedback associated with the cursor. **All messages** includes feedback elsewhere in the same file, including `#eval` results.

## Follow source and definition links

The file and line at the top link back to the current source position. Message locations link to the relevant lines. Under a goal or expected type, **Definitions** links to declarations that Lean can resolve from those expressions. Click one to inspect where a symbol comes from.

## Review and apply proof suggestions

With Node.js available to Zed, run a tactic such as `simp?` and open its **Review Lean suggestions** link from the Markdown preview. The browser shows Lean's suggested replacement. Choose **Apply suggestion** to edit Zed's unsaved buffer. If the buffer has changed, reopen the link from the current preview.

## Control what the pane shows

Return focus to the Lean editor and run **lsp command selector: toggle**. Run one of the following commands. Run it again to undo the toggle.

| Command | What it changes |
| --- | --- |
| `Lean 4: Toggle InfoView Updates` | Freezes the entire pane. Resuming updates it to the current cursor and buffer. |
| `Lean 4: Toggle Expected Type` | Shows or hides the term's expected type and context. |
| `Lean 4: Toggle All Messages` | Shows or hides the file-wide list. Messages at the cursor remain visible. |
| `Lean 4: Toggle Type Assumptions` | Shows or hides type-variable assumptions such as `α : Type`. |
| `Lean 4: Toggle Instance Assumptions` | Shows or hides local type class instances. |
| `Lean 4: Toggle Inaccessible Assumptions` | Shows or hides hypotheses whose names contain `✝`. |
| `Lean 4: Toggle Let Values` | Shows or hides the right-hand sides of local `let` bindings. |

Try the filters with a proof that has all three kinds of local context.

```lean
example (α : Type) [inst : Inhabited α] : α := by
  let witness : α := default
  exact witness
```

Place the cursor at the start of `exact witness`. **Toggle Type Assumptions** hides or shows `α : Type`. **Toggle Instance Assumptions** controls `inst : Inhabited α`. **Toggle Let Values** controls the displayed value of `witness`.

The toggles last for the current language server session. Display changes made while paused take effect when you resume updates. The assumption filters use structured goals. If Lean returns a plain-text goal, InfoView displays it as provided. To pin several proof positions, inspect subexpression types, or interact with traces and widgets, open the [browser InfoView](interactive-infoview.md).
