// Modified for lean4mz from zed-lean4. See THIRD_PARTY_NOTICES.md.

//! LSP commands exposed in Zed’s command selector.

use crate::abbrev::reference;
use crate::lsp::RequestId;
use crate::shared::{ClientPending, Event, Shared, log};
use crate::{render, uri};
use serde_json::{Value, json};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

#[derive(Clone, Copy)]
pub enum DisplayToggle {
    Updates,
    ExpectedType,
    AllMessages,
    Types,
    Instances,
    Inaccessible,
    LetValues,
}

#[derive(Clone, Copy)]
pub enum Command {
    ShowAbbreviations,
    OpenInfoView,
    OpenBrowserView,
    RestartFile,
    Toggle(DisplayToggle),
}

pub const RESTART_FILE: &str = "lean4mz.restartFile";

const COMMANDS: &[(&str, Command)] = &[
    (
        "Lean 4: Show Unicode Input Abbreviations",
        Command::ShowAbbreviations,
    ),
    ("Lean 4: Open InfoView", Command::OpenInfoView),
    (
        "Lean 4: Open Interactive InfoView",
        Command::OpenBrowserView,
    ),
    ("Lean 4: Search Loogle", Command::OpenBrowserView),
    (
        "Lean 4: Toggle InfoView Updates",
        Command::Toggle(DisplayToggle::Updates),
    ),
    (
        "Lean 4: Toggle Expected Type",
        Command::Toggle(DisplayToggle::ExpectedType),
    ),
    (
        "Lean 4: Toggle All Messages",
        Command::Toggle(DisplayToggle::AllMessages),
    ),
    (
        "Lean 4: Toggle Type Assumptions",
        Command::Toggle(DisplayToggle::Types),
    ),
    (
        "Lean 4: Toggle Instance Assumptions",
        Command::Toggle(DisplayToggle::Instances),
    ),
    (
        "Lean 4: Toggle Inaccessible Assumptions",
        Command::Toggle(DisplayToggle::Inaccessible),
    ),
    (
        "Lean 4: Toggle Let Values",
        Command::Toggle(DisplayToggle::LetValues),
    ),
    (RESTART_FILE, Command::RestartFile),
];

pub fn parse(name: &str) -> Option<Command> {
    COMMANDS
        .iter()
        .find(|(n, _)| *n == name)
        .map(|(_, cmd)| *cmd)
}

/// Append our commands while preserving Lean's commands and provider options.
pub fn announce(response: &mut Value, infoview: bool, show_document: bool) {
    let Some(capabilities) = response
        .pointer_mut("/result/capabilities")
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    let provider = capabilities
        .entry("executeCommandProvider")
        .or_insert_with(|| json!({"commands": []}));
    let Some(provider) = provider.as_object_mut() else {
        return;
    };
    let commands = provider.entry("commands").or_insert_with(|| json!([]));
    if let Some(commands) = commands.as_array_mut() {
        for &(name, command) in COMMANDS {
            let supported = match command {
                Command::ShowAbbreviations => show_document,
                Command::OpenInfoView | Command::OpenBrowserView => show_document && infoview,
                Command::Toggle(_) => infoview,
                Command::RestartFile => true,
            };
            if supported && !commands.iter().any(|existing| existing == name) {
                commands.push(json!(name));
            }
        }
    }
}

pub fn append_restart_action(response: &mut Value, uri: &str) {
    let Some(result) = response.get_mut("result") else {
        return;
    };
    if result.is_null() {
        *result = json!([]);
    }
    if let Some(actions) = result.as_array_mut() {
        actions.push(json!({
            "title": "Lean 4: Restart File",
            "command": RESTART_FILE,
            "arguments": [uri],
        }));
    }
}

pub fn execute(shared: &Shared, id: &Value, command: Command, params: &Value, show_document: bool) {
    let path = match command {
        Command::RestartFile => return restart_file(shared, id, params),
        Command::OpenInfoView | Command::OpenBrowserView | Command::Toggle(_)
            if !shared.config.infoview =>
        {
            fail(shared, id, "InfoView is disabled; enable infoview.enabled");
            return;
        }
        Command::Toggle(toggle) => {
            shared.event(Event::ToggleDisplay(toggle, RequestId::of(id)));
            return;
        }
        _ if !show_document => {
            fail(
                shared,
                id,
                "The client does not support window/showDocument",
            );
            return;
        }
        Command::OpenBrowserView => {
            fail(
                shared,
                id,
                "Install Node.js 24 or later, add node to PATH, and restart Zed to use this command.",
            );
            return;
        }
        Command::OpenInfoView => {
            let path = &shared.config.goals_file;
            if let Err(error) = ensure_infoview(path) {
                fail(
                    shared,
                    id,
                    &format!("Cannot write {}: {error}", path.display()),
                );
                return;
            }
            path.clone()
        }
        Command::ShowAbbreviations => match reference::prepare(shared) {
            Ok(path) => path,
            Err(error) => {
                fail(shared, id, &error.to_string());
                return;
            }
        },
    };
    // Complete the command only after the editor reports whether opening worked.
    shared.request_client_with(
        "window/showDocument",
        json!({"uri": uri::from_path(&path), "external": false, "takeFocus": true}),
        ClientPending::ShowDocument {
            command_id: RequestId::of(id),
            path,
        },
    );
}

fn restart_file(shared: &Shared, id: &Value, params: &Value) {
    let Some(uri) = params.pointer("/arguments/0").and_then(Value::as_str) else {
        fail(
            shared,
            id,
            "Choose Lean 4: Restart File from the file's code actions.",
        );
        return;
    };
    let mut state = shared.state();
    let Some(document) = state.documents.get(uri).cloned() else {
        drop(state);
        fail(shared, id, "Cannot restart a closed Lean file.");
        return;
    };
    state.document_changed(uri);
    let refresh = state.progress.clear(uri);
    drop(state);
    if refresh {
        crate::progress::refresh(shared);
    }
    if let Err(error) = shared.restart_file(uri, &document) {
        fail(shared, id, &format!("Cannot restart Lean file: {error}"));
        return;
    }
    shared.event(Event::Restarted { uri: uri.into() });
    shared.send_client(&json!({"jsonrpc": "2.0", "id": id, "result": null}));
}

pub fn opened(shared: &Shared, id: RequestId, path: &Path, response: &Value) {
    if response.pointer("/result/success").and_then(Value::as_bool) == Some(true) {
        if path == shared.config.goals_file {
            mark_infoview_opened(shared);
        }
        shared.send_client(&json!({"jsonrpc": "2.0", "id": id.to_value(), "result": null}));
    } else {
        let message = response
            .pointer("/error/message")
            .and_then(Value::as_str)
            .unwrap_or("the editor did not open the document");
        fail(
            shared,
            &id.to_value(),
            &format!("Cannot open {}: {message}", path.display()),
        );
    }
}

fn fail(shared: &Shared, id: &Value, message: &str) {
    shared.send_client(&json!({
        "jsonrpc": "2.0", "id": id,
        "error": {"code": -32803, "message": message},
    }));
}

/// Reopening must preserve the current goals. Only recreate a missing file.
fn ensure_infoview(path: &Path) -> io::Result<()> {
    if path.is_file() {
        return Ok(());
    }
    if let Some(parent) = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
    {
        std::fs::create_dir_all(parent)?;
    }
    match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
    {
        Ok(mut file) => file.write_all(render::PLACEHOLDER.as_bytes()),
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists && path.is_file() => Ok(()),
        Err(error) => Err(error),
    }
}

/// Zed restores previously opened files with the project layout.
pub fn opened_marker(shared: &Shared) -> PathBuf {
    shared.config.goals_file.with_extension("opened")
}

fn mark_infoview_opened(shared: &Shared) {
    let marker = opened_marker(shared);
    if let Err(error) = std::fs::write(&marker, "") {
        log(&format!("cannot write {}: {error}", marker.display()));
    }
}

pub fn auto_open_infoview(shared: &Shared) {
    shared.request_client(
        "window/showDocument",
        json!({"uri": uri::from_path(&shared.config.goals_file), "takeFocus": false}),
    );
    mark_infoview_opened(shared);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn announces_commands_once_without_changing_leans_provider() {
        for provider in [
            Value::Null,
            json!({"commands": ["lean.original"], "workDoneProgress": true}),
        ] {
            let mut response = json!({"result": {"capabilities": {"hoverProvider": true}}});
            if !provider.is_null() {
                response["result"]["capabilities"]["executeCommandProvider"] = provider.clone();
            }
            announce(&mut response, true, true);
            announce(&mut response, true, true);
            let commands = response["result"]["capabilities"]["executeCommandProvider"]["commands"]
                .as_array()
                .unwrap();
            for &(command, _) in COMMANDS {
                assert_eq!(commands.iter().filter(|c| *c == command).count(), 1);
            }
            assert_eq!(response["result"]["capabilities"]["hoverProvider"], true);
            if !provider.is_null() {
                assert_eq!(commands[0], "lean.original");
                assert_eq!(
                    response["result"]["capabilities"]["executeCommandProvider"]["workDoneProgress"],
                    true
                );
            }
        }
        let mut failed = json!({"error": {"code": -32603}});
        announce(&mut failed, true, true);
        assert!(failed.get("result").is_none());
    }
}
