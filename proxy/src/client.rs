// Modified for lean4mz from zed-lean4. See THIRD_PARTY_NOTICES.md.

//! Zed → Lean direction.
//!
//! Most messages are forwarded; the few the infoview needs are also inspected.
//! Unicode completions are answered locally, and responses to the proxy's own
//! requests to Zed are dropped.

use crate::abbrev::{self, Table, completion};
use crate::lsp::{self, Cursor, Position, RequestId, text_document_uri};
use crate::shared::{ClientPending, Event, Initialization, Shared, log};
use crate::{commands, framing, hover, progress, status};
use serde_json::{Value, json};
use std::io::{self, BufReader, Read};

/// State only this direction uses.
struct Input {
    /// Loaded once the client is known to accept `workspace/applyEdit`.
    abbreviations: Option<Table>,
    /// Client accepts versioned `documentChanges` in workspace edits.
    document_changes: bool,
    /// Snippet edits and completion snippets are negotiated separately by LSP.
    workspace_snippets: bool,
    completion_snippets: bool,
    /// The editor can open the infoview and abbreviation reference on demand.
    show_document: bool,
    /// Ask Zed to open the infoview file on the next `didOpen`.
    show_infoview: bool,
    automatically_build_dependencies: Option<bool>,
    proof_folding_only: bool,
}

pub fn forward(shared: &Shared, input: impl Read) -> io::Result<()> {
    let mut reader = BufReader::new(input);
    let mut input = Input {
        abbreviations: None,
        document_changes: false,
        workspace_snippets: false,
        completion_snippets: false,
        show_document: false,
        show_infoview: false,
        automatically_build_dependencies: None,
        proof_folding_only: false,
    };
    while let Some(msg) = framing::read_message(&mut reader)? {
        if let Some(id) = msg.response_id() {
            let pending = shared.state().client_pending.remove(&id);
            if let Some(pending) = pending {
                match pending {
                    ClientPending::ShowDocument { command_id, path } => {
                        commands::opened(shared, command_id, &path, &msg.value());
                    }
                    ClientPending::Ignore => {
                        if let Some(err) = msg.value().get("error") {
                            log(&format!("client rejected request {id:?}: {err}"));
                        }
                    }
                }
                continue;
            }
        }
        let Some(method) = msg.method().filter(|m| observed(shared, &input, m)) else {
            shared.write_server(msg.raw());
            continue;
        };

        let mut value = msg.value();
        let params = &value["params"];
        // Handle before forwarding, so e.g. a hover is tracked before its response.
        match method {
            "initialize" => {
                on_initialize(shared, &mut input, params);
                shared.state().initialize_request = msg.request_id().map(|id| Initialization {
                    id: RequestId::of(id),
                    completions: input.abbreviations.is_some(),
                    show_document: input.show_document,
                });
                if shared.config.status {
                    status::announce_silent(&mut value["params"]);
                }
                if shared.config.infoview {
                    crate::rpc::announce(&mut value["params"]);
                }
                if shared.config.status || shared.config.infoview {
                    shared.send_server(&value);
                    continue;
                }
            }
            "textDocument/didOpen" => {
                let mut state = shared.state();
                state.documents.open(params);
                if let Some(uri) = text_document_uri(params) {
                    state.document_changed(uri);
                    shared.event(Event::Changed {
                        uri: uri.to_owned(),
                    });
                }
                drop(state);
                if std::mem::take(&mut input.show_infoview) {
                    commands::auto_open_infoview(shared);
                }
                if let Some(build) = input.automatically_build_dependencies
                    && params["dependencyBuildMode"].is_null()
                {
                    value["params"]["dependencyBuildMode"] =
                        json!(if build { "always" } else { "never" });
                    shared.send_server(&value);
                    continue;
                }
            }
            "textDocument/didChange" => {
                let edit = abbreviation_edit(shared, &input, params);
                if text_document_uri(params).is_some_and(|uri| shared.state().progress.clear(uri)) {
                    progress::refresh(shared);
                }
                // Lean must see the edit before the worker refreshes its goals.
                shared.write_server(msg.raw());
                if let Some(uri) = text_document_uri(params) {
                    shared.event(Event::Changed {
                        uri: uri.to_owned(),
                    });
                }
                if let Some(edit) = edit {
                    shared.request_client("workspace/applyEdit", edit);
                }
                continue;
            }
            "textDocument/didClose" => {
                let mut state = shared.state();
                state.documents.close(params);
                if let Some(uri) = text_document_uri(params) {
                    state.document_closed(uri);
                    let refresh = state.progress.clear(uri);
                    drop(state);
                    if refresh {
                        progress::refresh(shared);
                    }
                    shared.event(Event::Changed {
                        uri: uri.to_owned(),
                    });
                }
            }
            "textDocument/documentHighlight" => track_cursor(shared, params, "/position"),
            "lean4mz/tacticRange" => {
                if let Some(id) = msg.request_id() {
                    let document = text_document_uri(params)
                        .and_then(|uri| shared.state().documents.get(uri).cloned())
                        .filter(|doc| {
                            params["textDocument"]["version"].as_i64() == Some(doc.version)
                        });
                    let result = Position::from_json(&params["position"])
                        .zip(document.as_deref())
                        .and_then(|(position, doc)| crate::syntax::tactic_range(doc, position));
                    shared.send_client(&json!({"jsonrpc": "2.0", "id": id, "result": result}));
                }
                continue;
            }
            "textDocument/inlayHint" => {
                if let (Some(id), Some(uri), Ok(visible)) = (
                    msg.request_id(),
                    text_document_uri(params),
                    serde_json::from_value(params["range"].clone()),
                ) {
                    let mut state = shared.state();
                    if state.progress.enabled {
                        let request =
                            state
                                .documents
                                .get(uri)
                                .map(|document| progress::HintRequest {
                                    uri: uri.to_owned(),
                                    document: document.clone(),
                                    visible,
                                });
                        if state.progress.upstream_hints {
                            if let Some(request) = request {
                                state.progress.requests.insert(RequestId::of(id), request);
                            }
                        } else {
                            let hints = request
                                .as_ref()
                                .map(|r| state.progress.hints(r))
                                .unwrap_or_default();
                            drop(state);
                            shared.send_client(&json!({"jsonrpc":"2.0","id":id,"result":hints}));
                            continue;
                        }
                    }
                }
            }
            "textDocument/foldingRange" => {
                if let (Some(id), Some(uri)) = (msg.request_id(), text_document_uri(params)) {
                    let mut state = shared.state();
                    if let Some(document) = state.documents.get(uri).cloned() {
                        state
                            .proof_folding_requests
                            .insert(RequestId::of(id), (uri.to_owned(), document));
                    }
                }
            }
            "textDocument/codeAction" => {
                // Source actions requested on save need not refer to the cursor.
                if params.pointer("/context/only").is_none() {
                    track_cursor(shared, params, "/range/start");
                    if let (Some(id), Some(uri)) = (msg.request_id(), text_document_uri(params)) {
                        let mut state = shared.state();
                        if state.documents.get(uri).is_some() {
                            state.restart_actions.insert(RequestId::of(id), uri.into());
                        }
                    }
                }
            }
            "$/cancelRequest" => {
                if let Some(id) = params.get("id") {
                    let id = RequestId::of(id);
                    {
                        let mut state = shared.state();
                        state.restart_actions.remove(&id);
                        state.proof_folding_requests.remove(&id);
                        state.progress.requests.remove(&id);
                    }
                    hover::cancel(shared, &id);
                }
            }
            "textDocument/hover" => {
                if let Some(id) = msg.request_id() {
                    hover::start(shared, id, params, input.abbreviations.as_ref());
                }
            }
            "textDocument/completion" => {
                if let Some(id) = msg.request_id()
                    && let Some(result) = abbreviation_completion(shared, &input, params)
                {
                    shared.send_client(&json!({"jsonrpc": "2.0", "id": id, "result": result}));
                    continue;
                }
            }
            "completionItem/resolve" => {
                if let Some(id) = msg.request_id()
                    && completion::is_ours(params)
                {
                    shared.send_client(&json!({"jsonrpc": "2.0", "id": id, "result": params}));
                    continue;
                }
            }
            "workspace/executeCommand" => {
                if let Some(command) = params
                    .get("command")
                    .and_then(Value::as_str)
                    .and_then(commands::parse)
                {
                    if let Some(id) = msg.request_id() {
                        commands::execute(shared, id, command, params, input.show_document);
                    }
                    continue;
                }
            }
            _ => {}
        }
        shared.write_server(msg.raw());
    }
    Ok(())
}

/// Methods inspected by [`forward`]; everything else passes through unparsed.
fn observed(shared: &Shared, input: &Input, method: &str) -> bool {
    match method {
        "initialize"
        | "textDocument/didOpen"
        | "textDocument/didChange"
        | "textDocument/didClose"
        | "textDocument/documentHighlight"
        | "textDocument/codeAction"
        | "textDocument/inlayHint"
        | "$/cancelRequest"
        | "workspace/executeCommand"
        | "lean4mz/tacticRange" => true,
        "textDocument/foldingRange" => input.proof_folding_only,
        "textDocument/hover" => shared.config.goal_hover() || shared.config.abbreviations,
        "textDocument/completion" | "completionItem/resolve" => shared.config.abbreviations,
        _ => false,
    }
}

fn on_initialize(shared: &Shared, input: &mut Input, params: &Value) {
    let capability = |path: &str| {
        params
            .pointer(&format!("/capabilities{path}"))
            .and_then(Value::as_bool)
            .unwrap_or(false)
    };
    input.document_changes = capability("/workspace/workspaceEdit/documentChanges");
    input.workspace_snippets =
        input.document_changes && capability("/workspace/workspaceEdit/snippetEditSupport");
    input.completion_snippets =
        capability("/textDocument/completion/completionItem/snippetSupport");
    input.show_document = capability("/window/showDocument/support");
    shared.state().progress.enabled = capability("/workspace/inlayHint/refreshSupport")
        && params
            .pointer("/initializationOptions/lean4mz/showProcessingRanges")
            .and_then(Value::as_bool)
            != Some(false);
    shared.state().suggestion_review_url = params
        .pointer("/initializationOptions/lean4mz/suggestionReviewUrl")
        .and_then(Value::as_str)
        .filter(|url| {
            url.strip_prefix("http://127.0.0.1:")
                .and_then(|url| url.split_once("/review#key="))
                .is_some_and(|(port, key)| {
                    port.parse::<u16>().is_ok()
                        && key.len() == 64
                        && key.bytes().all(|c| c.is_ascii_hexdigit())
                })
        })
        .map(str::to_owned);
    input.automatically_build_dependencies = params
        .pointer("/initializationOptions/lean4mz/automaticallyBuildDependencies")
        .and_then(Value::as_bool);
    input.proof_folding_only = params
        .pointer("/initializationOptions/lean4mz/proofFoldingOnly")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    if shared.config.abbreviations {
        if capability("/workspace/applyEdit") {
            input.abbreviations = Some(Table::load());
        } else {
            log("client does not support workspace/applyEdit; abbreviations are disabled");
        }
    }
    if shared.config.infoview
        && shared.config.auto_open
        && !commands::opened_marker(shared).exists()
    {
        input.show_infoview = input.show_document;
        if !input.show_infoview {
            log("client does not support window/showDocument; open the infoview file manually");
        }
    }
}

fn track_cursor(shared: &Shared, params: &Value, position: &str) {
    if !shared.config.infoview {
        return;
    }
    if let (Some(uri), Some(pos)) = (
        text_document_uri(params),
        params.pointer(position).and_then(Position::from_json),
    ) {
        let changed = shared.state().set_cursor(Some(Cursor {
            uri: uri.to_owned(),
            pos,
        }));
        if changed {
            shared.event(Event::Cursor);
        }
    }
}

fn abbreviation_completion(shared: &Shared, input: &Input, params: &Value) -> Option<Value> {
    let table = input.abbreviations.as_ref()?;
    let uri = text_document_uri(params)?;
    let position = Position::from_json(params.get("position")?)?;
    let doc = shared.state().documents.get(uri)?.clone();
    completion::at(table, &doc, position, input.completion_snippets)
}

/// The `workspace/applyEdit` params replacing a just-finished `\abbreviation`.
fn abbreviation_edit(shared: &Shared, input: &Input, params: &Value) -> Option<Value> {
    let mut state = shared.state();
    let uri = text_document_uri(params)?;
    let insertion = state.documents.change(params);
    state.document_changed(uri);
    let insertion = insertion?;
    let table = input.abbreviations.as_ref()?;
    let doc = state.documents.get(uri)?;
    let replacement = abbrev::check(table, doc, &insertion)?;
    let range = lsp::range(replacement.start, replacement.end);
    let edit = match replacement.snippet.filter(|_| input.workspace_snippets) {
        Some(snippet) => json!({"range": range, "snippet": {"kind": "snippet", "value": snippet}}),
        None => json!({"range": range, "newText": replacement.text}),
    };
    let edit = if input.document_changes {
        // Include the source version so the client can validate/map the edit.
        json!({"documentChanges": [{
            "textDocument": {"uri": uri, "version": doc.version},
            "edits": [edit],
        }]})
    } else {
        json!({"changes": {uri: [edit]}})
    };
    Some(json!({"label": "Lean abbreviation", "edit": edit}))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    fn shared() -> Shared {
        Shared::new(
            crate::Config::new("unused.md".into()),
            io::sink(),
            io::sink(),
            mpsc::channel().0,
            mpsc::channel().0,
        )
    }

    fn send(shared: &Shared, message: &Value) {
        let mut bytes = Vec::new();
        framing::write_message(&mut bytes, message).unwrap();
        forward(shared, io::Cursor::new(bytes)).unwrap();
    }

    #[test]
    fn background_code_actions_do_not_move_the_infoview_cursor() {
        let shared = shared();
        let cursor = Cursor {
            uri: "file:///A.lean".into(),
            pos: Position {
                line: 5,
                character: 3,
            },
        };
        shared.state().set_cursor(Some(cursor.clone()));
        let target = shared.goal_target();
        let mut request = json!({"jsonrpc": "2.0", "id": 1,
        "method": "textDocument/codeAction", "params": {
            "textDocument": {"uri": cursor.uri},
            "range": {"start": {"line": 0, "character": 0},
                      "end": {"line": 20, "character": 0}},
            "context": {"diagnostics": [], "only": ["source.fixAll"]}
        }});
        send(&shared, &request);
        assert_eq!(shared.goal_target(), target);
        request["params"]["context"]["only"] = json!([]);
        send(&shared, &request);
        assert_eq!(shared.goal_target(), target);

        request["params"]["context"]
            .as_object_mut()
            .unwrap()
            .remove("only");
        send(&shared, &request);
        assert_eq!(
            shared.goal_target().unwrap().cursor.pos,
            Position {
                line: 0,
                character: 0
            }
        );
    }

    #[test]
    fn forwarding_hover_cancellation_cleans_up_its_companion_request() {
        let shared = shared();
        hover::start(
            &shared,
            &json!(12),
            &json!({
                "textDocument": {"uri": "file:///A.lean"},
                "position": {"line": 0, "character": 0}
            }),
            None,
        );
        assert_eq!(shared.state().pending.len(), 1);
        send(
            &shared,
            &json!({"jsonrpc": "2.0", "method": "$/cancelRequest",
            "params": {"id": 12}}),
        );
        assert!(shared.state().hovers.is_empty());
        assert!(shared.state().pending.is_empty());
    }
}
