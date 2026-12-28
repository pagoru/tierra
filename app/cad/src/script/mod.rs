//! TypeScript scripts from a project's `scripts/` folder, and from the `tools/` folder that all projects share,
//! run in QuickJS. A script has no files, network or
//! clock. It changes the project only through the same commands as the window, on a copy of the recipe.

mod engine;

use crate::command::Command;
use crate::model::{Document, Feature};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};

pub const FOLDER: &str = "scripts";
/// In the settings repo.
pub const TOOLS: &str = "tools";
/// In front of the name of a script that all projects share.
pub const SHARED: &str = "shared/";
const TYPES: &str = include_str!("tierra.d.ts");
const CONFIG: &str = include_str!("tsconfig.json");
const EXAMPLES: [(&str, &str); 5] = [
    ("my-tools.ts", include_str!("example.ts")),
    ("round-edges.ts", include_str!("example-part.ts")),
    ("sizes.ts", include_str!("example-view.ts")),
    ("bolt-circle.ts", include_str!("example-feature.ts")),
    ("lift.ts", include_str!("example-motion.ts")),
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
    /// A step that a part can have.
    Feature {
        name: String,
        params: Vec<Param>,
    },
    /// A movement, played in the assembly.
    Motion {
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

/// Where the scripts of a project are.
#[derive(Clone, Copy)]
pub struct Places<'a> {
    pub project: &'a Path,
    /// The settings repo, for the shared tools.
    pub settings: Option<&'a Path>,
}

impl Places<'_> {
    /// Each script, by the name the window knows it by, with its folder and file.
    fn scripts(self) -> Vec<(String, PathBuf, String)> {
        let own = folder(&self.project.join(FOLDER)).map(|dir| ("", dir));
        let shared = self.settings.and_then(|s| folder(&s.join(TOOLS))).map(|dir| (SHARED, dir));
        own.into_iter()
            .chain(shared)
            .flat_map(|(prefix, dir)| files(&dir).into_iter().map(move |f| (format!("{prefix}{f}"), dir.clone(), f)))
            .collect()
    }

    fn find(self, name: &str) -> Result<(PathBuf, String), String> {
        let found = self.scripts().into_iter().find(|s| s.0 == name);
        found.map(|(_, dir, file)| (dir, file)).ok_or(format!("there is no script “{name}”"))
    }
}

/// The folder, only if it is a real one: a link could lead anywhere.
fn folder(dir: &Path) -> Option<PathBuf> {
    fs::symlink_metadata(dir).is_ok_and(|m| m.is_dir()).then(|| dir.to_path_buf())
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
        .map_err(|e| format!("{name} could not be saved: {e}"))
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
/// The scripts and the types that an editor needs.
#[derive(Debug, Serialize)]
pub struct Sources {
    pub files: Vec<Source>,
    pub types: &'static str,
    /// Where the shared tools are.
    pub tools: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Source {
    pub name: String,
    pub text: String,
}

/// A name the editor may save: a plain `.ts` file directly in the folder.
pub fn plain(name: &str) -> Result<(), String> {
    let stem = name.strip_suffix(".ts").unwrap_or_default();
    let ok = !stem.is_empty()
        && !name.ends_with(".d.ts")
        && name.len() <= 80
        && stem.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if ok { Ok(()) } else { Err(format!("“{name}” cannot be a script name: use letters, numbers, - and _, ending in .ts")) }
}

pub fn sources(places: Places) -> Sources {
    let files = places
        .scripts()
        .into_iter()
        .filter_map(|(name, dir, file)| Some(Source { text: fs::read_to_string(dir.join(file)).ok()?, name }))
        .collect();
    Sources { files, types: TYPES, tools: places.settings.map(|s| s.join(TOOLS).to_string_lossy().into()) }
}

/// The folder, made if it is not there, with the types in it.
fn made(dir: &Path) -> Result<(), String> {
    if fs::symlink_metadata(dir).is_err() {
        fs::create_dir_all(dir).map_err(|e| format!("{} could not be made: {e}", dir.display()))?;
    }
    folder(dir).ok_or(format!("{} is not a folder", dir.display()))?;
    types(dir)
}

/// Saves a script in `dir`, or deletes it when there is no text.
pub fn write(dir: &Path, name: &str, text: Option<&str>) -> Result<(), String> {
    plain(name)?;
    made(dir)?;
    match text {
        Some(text) => put(dir, name, text),
        None => fs::remove_file(dir.join(name)).map_err(|e| format!("{name} could not be deleted: {e}")),
    }
}

/// Adds the example scripts that are not there yet, and returns the folder.
pub fn start(project: &Path) -> Result<PathBuf, String> {
    let dir = project.join(FOLDER);
    made(&dir)?;
    for (name, text) in EXAMPLES {
        if fs::symlink_metadata(dir.join(name)).is_err() {
            put(&dir, name, text)?;
        }
    }
    Ok(dir)
}

pub fn list(places: Places, document: &Document, part: Option<&str>) -> Menus {
    let mut all = Menus::default();
    if let Some(dir) = folder(&places.project.join(FOLDER))
        && let Err(why) = types(&dir)
    {
        all.errors.push(Broken { file: "tierra.d.ts".into(), why });
    }
    for (name, dir, file) in places.scripts() {
        match engine::list(&dir, &file, document, part) {
            Ok(Some(entry)) => all.menus.push(Listed { file: name, entry }),
            Ok(None) => {}
            Err(why) => all.errors.push(Broken { file: name, why }),
        }
    }
    all
}

/// Runs an action on a copy of the recipe. On an error nothing has changed.
pub fn run(places: Places, document: &Document, call: &Call) -> Result<Ran, String> {
    let (dir, file) = places.find(&call.file)?;
    engine::run(&dir, &file, document, call)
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
    places: Places,
    document: &Document,
    tab: &str,
    part: Option<&str>,
    states: &HashMap<String, serde_json::Value>,
) -> Views {
    let mut all = Views::default();
    for (name, dir, file) in places.scripts() {
        match engine::show(&dir, &file, document, tab, part, states.get(&name)) {
            Ok(Some(shown)) => all.views.push(Shown { file: name, ..shown }),
            Ok(None) => {}
            Err(why) => all.errors.push(Broken { file: name, why }),
        }
    }
    all
}

pub fn event(places: Places, document: &Document, event: &Event) -> Result<Happened, String> {
    let (dir, file) = places.find(&event.file)?;
    engine::event(&dir, &file, document, event)
}

/// Runs a `feature()` script and keeps what it made.
pub fn feature(places: Places, document: &Document, name: &str, values: &BTreeMap<String, String>) -> Result<Feature, String> {
    let (dir, file) = places.find(name)?;
    let (label, made) = engine::feature(&dir, &file, document, values)?;
    Ok(Feature::Script { file: name.into(), name: label, values: values.clone(), made, error: None })
}

/// Runs the feature scripts again, after a script or a variable changed. A script that is not here (a shared
/// tool of someone else) keeps what it made.
pub fn refresh(places: Places, document: &mut Document) {
    let before = document.clone();
    for f in document.parts.iter_mut().flat_map(|p| &mut p.features) {
        let Feature::Script { file, values, error, .. } = f else { continue };
        if places.find(file).is_err() {
            continue;
        }
        match feature(places, &before, file, values) {
            Ok(new) => *f = new,
            Err(why) => *error = Some(why),
        }
    }
}

/// Where things are at each moment of a movement, by the id of a part or a copy.
#[derive(Debug, Serialize, Deserialize)]
pub struct Motion {
    pub seconds: f64,
    pub frames: Vec<HashMap<String, [f64; 3]>>,
}

pub fn motion(places: Places, document: &Document, name: &str) -> Result<Motion, String> {
    let (dir, file) = places.find(name)?;
    engine::motion(&dir, &file, document)
}

/// The same checks as for a change from the window.
fn change(document: &mut Document, command: &str) -> Result<(), String> {
    let command: Command = serde_json::from_str(command).map_err(|e| format!("that change is not valid: {e}"))?;
    document.run(command).map(drop)
}
