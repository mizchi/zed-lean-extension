//! Proof-only folding ranges for Zed's document folding mode.

use crate::document::Document;
use serde_json::{Value, json};
use tree_sitter::{Node, Parser};

pub fn retain_proofs(response: &mut Value, document: &Document) {
    let Some(result) = response.get_mut("result") else {
        return;
    };
    if let Some(ranges) = result.as_array_mut() {
        ranges.retain(|range| range["kind"] == "proof");
        if !ranges.is_empty() {
            return;
        }
    }
    *result = Value::Array(syntax_ranges(document));
}

fn syntax_ranges(document: &Document) -> Vec<Value> {
    let mut parser = Parser::new();
    if parser
        .set_language(&tree_sitter_lean::LANGUAGE.into())
        .is_err()
    {
        return Vec::new();
    }
    let Some(tree) = parser.parse(&document.text, None) else {
        return Vec::new();
    };
    let source = tree.root_node();
    source
        .named_children(&mut source.walk())
        .filter_map(proof_declaration)
        .filter_map(|declaration| proof_range(document, declaration))
        .collect()
}

fn proof_declaration(mut command: Node<'_>) -> Option<Node<'_>> {
    // Scoped commands such as `open Nat in` wrap a command in their body.
    while command.kind() != "declaration" {
        command = command.child_by_field_name("body")?;
    }
    command
        .named_children(&mut command.walk())
        .find(|node| matches!(node.kind(), "theorem" | "example"))
}

fn proof_range(document: &Document, declaration: Node<'_>) -> Option<Value> {
    let marker = declaration
        .children(&mut declaration.walk())
        .find(|node| node.kind() == ":=");
    let body = declaration
        .children_by_field_name("body", &mut declaration.walk())
        .find(Node::is_named);
    let (start, end) = if let Some(body) = body {
        (
            marker.map_or(body.start_byte(), |node| node.end_byte()),
            body.end_byte(),
        )
    } else {
        let mut cursor = declaration.walk();
        let mut alternatives = declaration
            .named_children(&mut cursor)
            .filter(|node| node.kind() == "match_alt");
        let first = alternatives.next()?;
        (
            first.start_byte(),
            alternatives.last().unwrap_or(first).end_byte(),
        )
    };
    let trimmed = document.text[start..end].trim_end();
    let end = document.position_at_offset(start + trimmed.len());
    let start = document.position_at_offset(start);
    (start.line < end.line).then(|| {
        json!({
            "startLine": start.line, "startCharacter": start.character,
            "endLine": end.line, "endCharacter": end.character,
            "kind": "proof"
        })
    })
}
