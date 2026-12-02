# Editing Lean 4 in Zed

English · [日本語](editing.ja.md) · [README](../README.md)

Open a `.lean` file to get Lean syntax highlighting, indentation, bracket matching, Unicode input, snippets, and language-server feedback. You can write and check code directly in the editor. For a separate view of goals and evaluation results, see [InfoView in Zed](infoview.md).

## Write a declaration

Type `theorem` or `example` and select the snippet from Zed's completions. There are also snippets for `def`, `instance`, `structure`, `have`, and `calc`. Tab through the fields after inserting a snippet. The language grammar highlights commands and tactic syntax, matches pairs such as `⟨⟩`, and indents common block starters such as `by`, `do`, and `where`. [All snippets](../snippets/lean%204.json)

For a small example, type the arrow as `\to` followed by a space. Move the cursor to `exact hp` to see the hypothesis `hp : p` and goal `⊢ p` in the tactic-state hover.

```lean
theorem editingDemo (p : Prop) : p → p := by
  intro hp
  exact hp
```

## Enter and look up Unicode characters

| Type in a Lean buffer | Result |
| --- | --- |
| `\to` then Space | `→` followed by a space |
| `\alpha` then Space | `α` followed by a space |
| `\all` then Space | `∀` followed by a space |
| `\<>` | `⟨⟩` with the cursor between the brackets |

Start typing `\alp` to look for a completion. Hover over an existing symbol such as `→` to see its input abbreviations. For the full list, focus a Lean file and run **lsp command selector: toggle → Lean 4: Show Unicode Input Abbreviations**. This opens `.lake/AbbreviationView.md`. [Abbreviation table](../proxy/data/abbreviations.json)

## Read diagnostics and navigate

Enable inline diagnostics in Zed to read Lean's feedback beside the source. A completed proof appears as **✅ Goals accomplished**. Replace `exact hp` with `sorry` to see the warning, or with `exact missingName` to see an error. Restore `exact hp` to clear it. The proxy also formats Lean's `Try this:` suggestions on one line so they are readable in inline diagnostics.

Use Zed's **Go to Definition** on a symbol in the source. For definitions referenced in a rendered goal, use the **Definitions** links under the goal. [InfoView navigation](infoview.md#follow-source-and-definition-links)

## Apply a proof suggestion in Zed

Put the cursor on a tactic such as `simp?`, run **editor: toggle code actions**, then use the arrow keys and Enter to choose Lean's **Try this** edit. Try `rw?` the same way. The edit applies to the current buffer.

## See where Lean is checking the file

Enable **Inlay Hints** for Lean 4. While Lean is working, a temporary hint at the start of each visible processing range shows which lines it is checking. It clears when the range finishes, the buffer is edited, or the file closes. These hints stay out of the Problems list. Set `showProcessingRanges` to `false` in `initialization_options.lean4mz` if you prefer to keep only your usual inlay hints. [Zed inlay hints](https://zed.dev/docs/configuring-languages#inlay-hints)

```json
{
  "languages": {
    "Lean 4": { "inlay_hints": { "enabled": true } }
  }
}
```

## Restart the current file

With a `.lean` file focused, open Zed's command palette and run **editor: toggle code actions**. Select **Lean 4: Restart File**. Lean checks the current buffer again, including unsaved edits. In a Lake project this also asks Lake to rebuild changed dependencies of that file. Other open files and the language server stay running.

## Open standalone and Lake projects

A standalone file uses `lean --server`. For a project with a `lakefile.toml` or `lakefile.lean`, open the folder containing the Lake file so the extension can use `lake serve --`. Run `lake build` when you need to build the entire project. If both Lean extensions are installed, select `lean4mz-lsp` in the project's settings. [Choose the language server](../README.md#use-alongside-the-gallery-extension)

## Recover missing Mathlib build artifacts

If Lean cannot check a file because an imported Mathlib module has no build artifacts, Zed's diagnostic shows the Lake project root and the command `lake exe cache get`. Run that command in a terminal from the indicated folder, then choose **Lean 4: Restart File** from the affected file's code actions. [Mathlib project setup](https://leanprover-community.github.io/install/project.html)

## Control automatic dependency builds

Lean 4.36 builds changed dependencies when opening a file by default. To build them on demand in a Lake project, set `automaticallyBuildDependencies` to `false` in `.zed/settings.json`.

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

Run **editor: restart language server** after changing the setting. Use **Lean 4: Restart File** to rebuild the current file's dependencies on demand. Set the option to `true` to explicitly enable automatic builds.

## Fold proof bodies

Enable proof-only folding in `.zed/settings.json` and restart the language server.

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

In a file containing multiline proofs, **editor: fold all** collapses the proof bodies and leaves the statements readable. Use the gutter control or **editor: unfold lines** on a proof's header to reopen that proof. **editor: unfold all** also clears manually selected folds.

lean4mz uses Lean's proof ranges when available. On Lean 4.36 it detects ordinary `theorem`, `lemma`, and `example` bodies from syntax. If a file returns no proof ranges, Zed uses its regular folding rules. [Zed folding settings](https://zed.dev/docs/reference/all-settings#lsp-folding-ranges)
