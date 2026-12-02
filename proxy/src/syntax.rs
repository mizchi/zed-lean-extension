//! Queries over the pinned Lean grammar and the editor's current buffer.

use crate::document::Document;
use crate::lsp::{Position, range};
use serde_json::Value;
use tree_sitter::{Parser, Tree};

pub fn parse(text: &str) -> Option<Tree> {
    let mut parser = Parser::new();
    parser
        .set_language(&tree_sitter_lean::LANGUAGE.into())
        .ok()?;
    parser.parse(text, None)
}

pub fn tactic_range(document: &Document, position: Position) -> Option<Value> {
    let tree = parse(&document.text)?;
    let root = tree.root_node();
    let line = document.line(position.line);
    let line_start = document.line_range(position.line).start;
    let first = line_start + line.len() - line.trim_start().len();
    let end = line_start + line.trim_end().len();
    if first >= end {
        return None;
    }
    let mut offset = document.offset(position).max(first);
    if offset >= end {
        offset = line_start + line[..end - line_start].char_indices().last()?.0;
    }
    let mut node = root.named_descendant_for_byte_range(offset, offset + 1)?;
    while let Some(parent) = node.parent() {
        if node.kind().contains("comment") {
            return None;
        }
        if parent.kind() == "by"
            && ["stmt", "inline"].into_iter().any(|field| {
                parent
                    .children_by_field_name(field, &mut parent.walk())
                    .any(|stmt| stmt.id() == node.id())
            })
        {
            // Some compound tactic nodes include the trailing line break.
            let body = document.text[node.byte_range()].trim_end();
            return Some(range(
                document.position_at_offset(node.start_byte()),
                document.position_at_offset(node.start_byte() + body.len()),
            ));
        }
        node = parent;
    }
    None
}
