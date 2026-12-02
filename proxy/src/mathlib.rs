//! Recovery advice for an import that needs Mathlib build artifacts.

use crate::document::Document;
use crate::{syntax, uri};
use serde_json::Value;
use std::path::{Path, PathBuf};

pub fn add_cache_hint(params: &mut Value, uri: &str, document: &Document) {
    let Some(diagnostics) = params["diagnostics"].as_array_mut() else {
        return;
    };
    let Some(message) = diagnostics.iter_mut().find_map(|diagnostic| {
        if diagnostic["severity"] != 1 {
            return None;
        }
        match diagnostic.get_mut("message")? {
            Value::String(message) if import_needs_build(message) => Some(message),
            _ => None,
        }
    }) else {
        return;
    };
    let Some(file) = uri::to_path(uri) else {
        return;
    };
    let Some(root) = file
        .ancestors()
        .skip(1)
        .find(|dir| dir.join("lakefile.toml").is_file() || dir.join("lakefile.lean").is_file())
    else {
        return;
    };
    let Some(mathlib) = mathlib_package(root) else {
        return;
    };
    if imports_missing_artifacts(document, &mathlib) {
        message.insert_str(
            0,
            &format!(
                "Mathlib build artifacts are missing. Run `lake exe cache get` in the Lake project root.\nOpen a terminal in {}. After fetching the cache, choose Lean 4: Restart File in Zed's code actions.\n\n",
                root.display()
            ),
        );
    }
}

fn import_needs_build(message: &str) -> bool {
    message.starts_with("Imports are out of date and must be rebuilt;")
        || message
            .strip_prefix("object file '")
            .and_then(|message| message.split_once("' of module "))
            .and_then(|(_, module)| module.strip_suffix(" does not exist"))
            .is_some_and(is_mathlib_module)
}

fn mathlib_package(root: &Path) -> Option<PathBuf> {
    let manifest = std::fs::read(root.join("lake-manifest.json")).ok()?;
    let manifest: Value = serde_json::from_slice(&manifest).ok()?;
    if manifest["name"] == "mathlib" {
        return Some(root.to_owned());
    }
    let package = manifest["packages"]
        .as_array()?
        .iter()
        .find(|package| package["name"] == "mathlib")?;
    match package["type"].as_str()? {
        "path" => Some(root.join(package["dir"].as_str()?)),
        "git" => {
            let packages = manifest["packagesDir"].as_str().unwrap_or(".lake/packages");
            let package_dir = root.join(packages).join("mathlib");
            Some(package_dir.join(package["subDir"].as_str().unwrap_or("")))
        }
        _ => None,
    }
}

fn is_mathlib_module(name: &str) -> bool {
    name == "Mathlib" || name.starts_with("Mathlib.")
}

fn imports_missing_artifacts(document: &Document, package: &Path) -> bool {
    let Some(tree) = syntax::parse(&document.text) else {
        return false;
    };
    let root = tree.root_node();
    root.named_children(&mut root.walk())
        .filter(|node| node.kind() == "import")
        .filter_map(|node| node.child_by_field_name("name"))
        .map(|name| &document.text[name.byte_range()])
        .filter(|name| is_mathlib_module(name))
        .any(|name| {
            let path = name.split('.').collect::<PathBuf>();
            package.join(&path).with_extension("lean").is_file()
                && !package
                    .join(".lake/build/lib/lean")
                    .join(path)
                    .with_extension("olean")
                    .is_file()
        })
}
