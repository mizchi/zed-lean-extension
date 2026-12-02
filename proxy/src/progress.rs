//! Temporary inlay hints for Lean's per-document elaboration ranges.

use crate::document::Document;
use crate::infoview::{SourcePosition, SourceRange};
use crate::lsp::{RequestId, text_document_uri};
use crate::shared::Shared;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Arc;

#[derive(Default)]
pub struct Progress {
    pub enabled: bool,
    pub upstream_hints: bool,
    ranges: HashMap<String, Vec<SourceRange>>,
    pub requests: HashMap<RequestId, HintRequest>,
}

pub struct HintRequest {
    pub uri: String,
    pub document: Arc<Document>,
    pub visible: SourceRange,
}

impl Progress {
    pub fn clear(&mut self, uri: &str) -> bool {
        self.ranges.remove(uri).is_some()
    }

    pub fn update(&mut self, uri: &str, params: &Value) -> bool {
        let Some(processing) = params["processing"].as_array() else {
            return false;
        };
        let ranges: Vec<SourceRange> = processing
            .iter()
            .filter(|item| item["kind"].as_u64().unwrap_or(1) == 1)
            .filter_map(|item| serde_json::from_value(item["range"].clone()).ok())
            .filter(|range: &SourceRange| coords(range.start) < coords(range.end))
            .collect();
        if ranges.is_empty() {
            return self.clear(uri);
        }
        if self.ranges.get(uri) == Some(&ranges) {
            return false;
        }
        self.ranges.insert(uri.to_owned(), ranges);
        true
    }

    pub fn hints(&self, request: &HintRequest) -> Vec<Value> {
        let last = request
            .document
            .position_at_offset(request.document.text.len())
            .line;
        self.ranges
            .get(&request.uri)
            .into_iter()
            .flatten()
            .filter_map(|range| {
                let start = range.start.line;
                let end = if range.end.character == 0 {
                    range.end.line.saturating_sub(1)
                } else {
                    range.end.line
                }
                .min(last);
                let position = if coords(request.visible.start) > coords(range.start) {
                    request.visible.start
                } else {
                    range.start
                };
                if position.line > end
                    || coords(position) >= coords(range.end)
                    || coords(position) >= coords(request.visible.end)
                {
                    return None;
                }
                let label = if start == end {
                    format!("⏳ Lean checking line {}", start + 1)
                } else {
                    format!("⏳ Lean checking lines {}–{}", start + 1, end + 1)
                };
                Some(json!({"position": position, "label": label, "paddingRight": true}))
            })
            .collect()
    }
}

pub fn update(shared: &Shared, params: &Value) {
    let Some(uri) = text_document_uri(params) else {
        return;
    };
    let mut state = shared.state();
    let version = params["textDocument"]["version"].as_i64();
    if !state.progress.enabled
        || !state
            .documents
            .get(uri)
            .is_some_and(|doc| version == Some(doc.version))
        || !state.progress.update(uri, params)
    {
        return;
    }
    drop(state);
    refresh(shared);
}

pub fn refresh(shared: &Shared) {
    shared.request_client("workspace/inlayHint/refresh", Value::Null);
}

fn coords(pos: SourcePosition) -> (u64, u64) {
    (pos.line, pos.character)
}
