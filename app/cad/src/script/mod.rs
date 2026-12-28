//! TypeScript scripts from a project's `scripts/` folder, run in QuickJS. A script has no files, network or
//! clock. It changes the project only through the same commands as the window, on a copy of the recipe.

mod engine;

use crate::command::Command;
use crate::model::Document;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;

pub const FOLDER: &str = "scripts";
const TYPES: &str = include_str!("tierra.d.ts");
const CONFIG: &str = include_str!("tsconfig.json");
const EXAMPLES: [(&str, &str); 3] = [
    ("my-tools.ts", include_str!("example.ts")),
    ("round-edges.ts", include_str!("example-part.ts")),
    ("sizes.ts", include_str!("example-view.ts")),
];

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Param {
    pub name: String,
    /// `length`, `count`, `text` or `choice`.
    #[serde(rename = "type")]
    pub kind: String,
    pub start: String,
    pub options: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Entry {
    Separator,
    /// Drawn on the 3D view. The menu only turns it on and off.
    View {
        name: String,
    },
    Menu {
        name: String,
        /// `bar` or `part`.
        r#where: String,
        items: Vec<Entry>,
    },
    Action {
        name: String,
        r#where: String,
        params: Vec<Param>,
        enabled: bool,
        /// Where it is inside the file's menu.
        path: Vec<usize>,
    },
}

#[derive(Debug, Serialize)]
pub struct Listed {
    pub file: String,
    pub entry: Entry,
}

#[derive(Debug, Serialize)]
pub struct Broken {
    pub file: String,
    pub why: String,
}

#[derive(Debug, Default, Serialize)]
pub struct Menus {
    pub menus: Vec<Listed>,
    pub errors: Vec<Broken>,
}

/// Which action, and what was typed for it.
#[derive(Debug, Deserialize)]
pub struct Call {
    pub file: String,
    pub path: Vec<usize>,
    #[serde(default)]
    pub values: HashMap<String, String>,
    /// The right-clicked or selected part.
    #[serde(default)]
    pub part: Option<String>,
}

pub struct Ran {
    pub document: Document,
    pub name: String,
    pub messages: Vec<String>,
}

/// The folder, only if it is a real one: a link could lead anywhere.
fn folder(project: &Path) -> Option<std::path::PathBuf> {
    let dir = project.join(FOLDER);
    fs::symlink_metadata(&dir).is_ok_and(|m| m.is_dir()).then_some(dir)
}

fn files(dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(dir) else { return Vec::new() };
    let mut names: Vec<String> = entries
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| n.ends_with(".ts") && !n.ends_with(".d.ts"))
        .collect();
    names.sort();
    names
}

/// Through a temporary file, which also replaces a link instead of writing through it.
fn put(dir: &Path, name: &str, text: &str) -> Result<(), String> {
    let path = dir.join(name);
    if fs::read_to_string(&path).is_ok_and(|old| old == text) {
        return Ok(());
    }
    let temporary = dir.join(format!(".{name}.new"));
    let _ = fs::remove_file(&temporary);
    fs::write(&temporary, text)
        .and_then(|()| fs::rename(&temporary, &path))
        .map_err(|e| format!("{FOLDER}/{name} could not be saved: {e}"))
}

/// What editors need to check the scripts.
fn types(dir: &Path) -> Result<(), String> {
    put(dir, "tierra.d.ts", TYPES)?;
    if fs::symlink_metadata(dir.join("tsconfig.json")).is_err() {
        put(dir, "tsconfig.json", CONFIG)?;
    }
    Ok(())
}

/// The scripts and the types that an editor needs.
#[derive(Debug, Serialize)]
pub struct Sources {
    pub files: Vec<Source>,
    pub types: &'static str,
}

#[derive(Debug, Serialize)]
pub struct Source {
    pub name: String,
    pub text: String,
}

/// A name the editor may save: a plain `.ts` file directly in the folder.
fn plain(name: &str) -> Result<(), String> {
    let stem = name.strip_suffix(".ts").unwrap_or_default();
    let ok = !stem.is_empty()
        && !name.ends_with(".d.ts")
        && name.len() <= 80
        && stem.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if ok { Ok(()) } else { Err(format!("“{name}” cannot be a script name: use letters, numbers, - and _, ending in .ts")) }
}

pub fn sources(project: &Path) -> Sources {
    let files = folder(project).map_or_else(Vec::new, |dir| {
        files(&dir)
            .into_iter()
            .filter_map(|name| Some(Source { text: fs::read_to_string(dir.join(&name)).ok()?, name }))
            .collect()
    });
    Sources { files, types: TYPES }
}

/// Saves a script, or deletes it when there is no text.
pub fn write(project: &Path, name: &str, text: Option<&str>) -> Result<(), String> {
    plain(name)?;
    let made = project.join(FOLDER);
    if fs::symlink_metadata(&made).is_err() {
        fs::create_dir(&made).map_err(|e| format!("{FOLDER} could not be made: {e}"))?;
    }
    let dir = folder(project).ok_or(format!("{FOLDER} is not a folder"))?;
    types(&dir)?;
    match text {
        Some(text) => put(&dir, name, text),
        None => fs::remove_file(dir.join(name)).map_err(|e| format!("{FOLDER}/{name} could not be deleted: {e}")),
    }
}

/// Adds the example scripts that are not there yet, and returns the folder.
pub fn start(project: &Path) -> Result<std::path::PathBuf, String> {
    let dir = project.join(FOLDER);
    if fs::symlink_metadata(&dir).is_err() {
        fs::create_dir(&dir).map_err(|e| format!("{FOLDER} could not be made: {e}"))?;
    }
    let dir = folder(project).ok_or(format!("{FOLDER} is not a folder"))?;
    types(&dir)?;
    for (name, text) in EXAMPLES {
        if fs::symlink_metadata(dir.join(name)).is_err() {
            put(&dir, name, text)?;
        }
    }
    Ok(dir)
}

pub fn list(project: &Path, document: &Document, part: Option<&str>) -> Menus {
    let mut all = Menus::default();
    let Some(dir) = folder(project) else { return all };
    if let Err(why) = types(&dir) {
        all.errors.push(Broken { file: "tierra.d.ts".into(), why });
    }
    for file in files(&dir) {
        match engine::list(&dir, &file, document, part) {
            Ok(Some(entry)) => all.menus.push(Listed { file, entry }),
            Ok(None) => {}
            Err(why) => all.errors.push(Broken { file, why }),
        }
    }
    all
}

/// Runs an action on a copy of the recipe. On an error nothing has changed.
pub fn run(project: &Path, document: &Document, call: &Call) -> Result<Ran, String> {
    let dir = folder(project).ok_or("there are no scripts in this project")?;
    if !files(&dir).contains(&call.file) {
        return Err(format!("there is no script “{}”", call.file));
    }
    engine::run(&dir, document, call)
}

/// What a view shows: panels, labels, dimensions and pins, as the prelude describes them.
#[derive(Debug, Serialize, Deserialize)]
pub struct Shown {
    #[serde(default)]
    pub file: String,
    pub name: String,
    pub state: serde_json::Value,
    pub items: serde_json::Value,
}

#[derive(Debug, Default, Serialize)]
pub struct Views {
    pub views: Vec<Shown>,
    pub errors: Vec<Broken>,
}

/// A click or a change in a view.
#[derive(Debug, Deserialize)]
pub struct Event {
    pub file: String,
    pub path: Vec<usize>,
    /// Of a slider or a toggle.
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub values: HashMap<String, String>,
    #[serde(default)]
    pub part: Option<String>,
    #[serde(default)]
    pub state: serde_json::Value,
}

pub struct Happened {
    pub ran: Ran,
    pub state: serde_json::Value,
}

pub fn views(
    project: &Path,
    document: &Document,
    tab: &str,
    part: Option<&str>,
    states: &HashMap<String, serde_json::Value>,
) -> Views {
    let mut all = Views::default();
    let Some(dir) = folder(project) else { return all };
    for file in files(&dir) {
        match engine::show(&dir, &file, document, tab, part, states.get(&file)) {
            Ok(Some(shown)) => all.views.push(Shown { file, ..shown }),
            Ok(None) => {}
            Err(why) => all.errors.push(Broken { file, why }),
        }
    }
    all
}

pub fn event(project: &Path, document: &Document, event: &Event) -> Result<Happened, String> {
    let dir = folder(project).ok_or("there are no scripts in this project")?;
    if !files(&dir).contains(&event.file) {
        return Err(format!("there is no script “{}”", event.file));
    }
    engine::event(&dir, document, event)
}

/// The same checks as for a change from the window.
fn change(document: &mut Document, command: &str) -> Result<(), String> {
    let command: Command = serde_json::from_str(command).map_err(|e| format!("that change is not valid: {e}"))?;
    document.run(command).map(drop)
}
