//! The projects folder, and what the window can do with a project.

use crate::command::Command;
use crate::model::{Built, Document, FORMAT, View};
use crate::repo::{FILE, Position, Repo, Version};
use crate::script::{self, Call, Menus};
use crate::solid::Solid;
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Files that Tierra makes and git does not keep.
const EXPORTS: &str = "exports";

pub struct Home {
    folder: PathBuf,
    /// The solids of the open project, by part.
    open: Mutex<(String, HashMap<String, Built>)>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    /// The folder's name.
    pub id: String,
    pub name: String,
    pub description: String,
    pub position: Option<Position>,
    pub when: i64,
    pub failure: Option<String>,
}

/// All that the window shows of an open project.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: String,
    pub path: String,
    pub document: Document,
    pub position: Position,
    pub versions: Vec<Version>,
    pub branches: Vec<String>,
    /// What an undo would take away.
    pub undo: Option<String>,
    pub parts: Vec<View>,
}

/// A project after a script, with what the script said.
#[derive(Serialize)]
pub struct Scripted {
    pub snapshot: Snapshot,
    pub messages: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Format {
    Step,
    Stl,
}

pub fn slug(name: &str) -> String {
    let dashed: String = name.to_lowercase().chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).collect();
    let slug = dashed.split('-').filter(|w| !w.is_empty()).collect::<Vec<_>>().join("-");
    let short: String = slug.chars().take(60).collect();
    if short.is_empty() { "project".into() } else { short }
}

fn read(dir: &Path) -> Result<Document, String> {
    let text = fs::read_to_string(dir.join(FILE)).map_err(|e| format!("{FILE} could not be read: {e}"))?;
    let document: Document = serde_json::from_str(&text).map_err(|e| format!("{FILE} has a mistake: {e}"))?;
    if document.format > FORMAT {
        return Err("this project was made with a newer Tierra".into());
    }
    Ok(document)
}

/// Through a temporary file, so that a crash cannot leave half a recipe.
fn write(dir: &Path, document: &Document) -> Result<(), String> {
    let text = serde_json::to_string_pretty(document).map_err(|e| e.to_string())? + "\n";
    let temporary = dir.join(format!(".{FILE}.new"));
    fs::write(&temporary, text)
        .and_then(|()| fs::rename(&temporary, dir.join(FILE)))
        .map_err(|e| format!("{FILE} could not be saved: {e}"))
}

impl Home {
    pub fn at(folder: PathBuf) -> Self {
        Self { folder, open: Default::default() }
    }

    /// `TIERRA_HOME`, or `~/Tierra`.
    pub fn find() -> Result<Self, String> {
        let set = |name| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
        set("TIERRA_HOME").or(set("HOME").map(|h| h.join("Tierra"))).map(Self::at).ok_or("there is no home folder".into())
    }

    /// The folder of a project. The window only names projects, never paths.
    fn dir(&self, id: &str) -> Result<PathBuf, String> {
        let plain = !id.is_empty() && !id.starts_with('.') && !id.contains(['/', '\\', '\0']);
        let dir = self.folder.join(id);
        if plain && dir.join(FILE).is_file() { Ok(dir) } else { Err(format!("there is no project “{id}”")) }
    }

    pub fn projects(&self) -> Result<Vec<Card>, String> {
        let Ok(entries) = fs::read_dir(&self.folder) else { return Ok(Vec::new()) };
        let mut cards: Vec<Card> = entries
            .flatten()
            .filter_map(|e| e.file_name().into_string().ok())
            .filter_map(|id| self.dir(&id).ok().map(|dir| card(id, &dir)))
            .collect();
        cards.sort_by(|a, b| b.when.cmp(&a.when).then(a.name.cmp(&b.name)));
        Ok(cards)
    }

    pub fn create(&self, name: &str, description: &str) -> Result<String, String> {
        let mut document = Document {
            format: FORMAT,
            name: "New".into(),
            description: String::new(),
            variables: Default::default(),
            parts: vec![],
        };
        document.run(Command::Describe { name: name.into(), description: description.into() })?;
        fs::create_dir_all(&self.folder).map_err(|e| format!("{} could not be made: {e}", self.folder.display()))?;
        let base = slug(name);
        let mut id = base.clone();
        for n in 2.. {
            // Not `create_dir_all`: a folder that is there already is never written to.
            match fs::create_dir(self.folder.join(&id)) {
                Ok(()) => break,
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => id = format!("{base}-{n}"),
                Err(e) => return Err(format!("the project folder could not be made: {e}")),
            }
        }
        let dir = self.folder.join(&id);
        write(&dir, &document)?;
        fs::write(dir.join(".gitignore"), format!("/{EXPORTS}/\n")).map_err(|e| e.to_string())?;
        Repo::new(&dir).init("Create the project")?;
        Ok(id)
    }

    pub fn open(&self, id: &str) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let document = read(&dir)?;
        let repo = Repo::new(&dir);
        Ok(Snapshot {
            id: id.into(),
            path: dir.to_string_lossy().into(),
            position: repo.position()?,
            versions: repo.versions()?,
            branches: repo.branches()?,
            undo: repo.undo_target()?.map(|t| t.1),
            parts: self.views(id, &document),
            document,
        })
    }

    fn views(&self, id: &str, document: &Document) -> Vec<View> {
        let mut open = self.open.lock().unwrap_or_else(|e| e.into_inner());
        if open.0 != id {
            *open = (id.into(), HashMap::new());
        }
        open.1.retain(|part, _| document.parts.iter().any(|p| p.id == *part));
        let mut view = |p: &crate::model::Part| p.view_again(open.1.entry(p.id.clone()).or_default(), &document.variables);
        document.parts.iter().map(&mut view).collect()
    }

    /// Only the shapes, for the pictures on the welcome screen.
    pub fn preview(&self, id: &str) -> Result<(Document, Vec<View>), String> {
        let document = read(&self.dir(id)?)?;
        let views = document.parts.iter().map(|p| p.view(&document.variables)).collect();
        Ok((document, views))
    }

    /// One change, one commit. `seen` is the version that the window shows.
    pub fn run(&self, id: &str, seen: &str, command: Command) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let (before, repo) = current(&dir, seen)?;
        let mut document = before.clone();
        let message = document.run(command)?;
        save(&dir, &repo, &before, &document, |repo| repo.commit(&message))?;
        self.open(id)
    }

    /// What the project's scripts put in the menus.
    pub fn scripts(&self, id: &str, part: Option<&str>) -> Result<Menus, String> {
        let dir = self.dir(id)?;
        Ok(script::list(&dir, &read(&dir)?, part))
    }

    /// Adds the example scripts, and returns their folder. They are committed with the first change they make.
    pub fn start_scripts(&self, id: &str) -> Result<PathBuf, String> {
        script::start(&self.dir(id)?)
    }

    /// A script action is one commit, however many changes it makes. It holds the scripts too.
    pub fn run_script(&self, id: &str, seen: &str, call: &Call) -> Result<Scripted, String> {
        let dir = self.dir(id)?;
        let (before, repo) = current(&dir, seen)?;
        let ran = script::run(&dir, &before, call)?;
        save(&dir, &repo, &before, &ran.document, |repo| repo.commit_with(&ran.name, script::FOLDER))?;
        Ok(Scripted { snapshot: self.open(id)?, messages: ran.messages })
    }

    pub fn undo(&self, id: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).undo()?;
        self.open(id)
    }

    pub fn switch(&self, id: &str, branch: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).switch(branch)?;
        self.open(id)
    }

    pub fn open_version(&self, id: &str, hash: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).open_version(hash)?;
        self.open(id)
    }

    pub fn branch(&self, id: &str, name: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).branch(name)?;
        self.open(id)
    }

    /// One part, or all of them where they stand (STEP only). Returns the file.
    pub fn export(&self, id: &str, part: Option<&str>, format: Format) -> Result<PathBuf, String> {
        let dir = self.dir(id)?;
        let document = read(&dir)?;
        let v = &document.variables;
        let version = Repo::new(&dir).position()?.hash;
        let folder = dir.join(EXPORTS);
        fs::create_dir_all(&folder).map_err(|e| format!("{} could not be made: {e}", folder.display()))?;
        let Some(part) = part else {
            if format == Format::Stl {
                return Err("STL holds one part at a time".into());
            }
            let solids = document.parts.iter().map(|p| p.finished(v)?.moved(p.place(v)?)).collect::<Result<Vec<_>, _>>()?;
            if solids.is_empty() {
                return Err("the project has no parts yet".into());
            }
            let path = folder.join(format!("{}-{version}.step", slug(&document.name)));
            Solid::write_step(&solids.iter().collect::<Vec<_>>(), &path)?;
            return Ok(path);
        };
        let part = document.parts.iter().find(|p| p.id == part).ok_or("that part is no longer in the project")?;
        let solid = part.finished(v)?;
        // The id keeps two parts with the same name apart.
        let name = format!("{}-{}-{version}", slug(&part.name), part.id);
        match format {
            Format::Step => {
                let path = folder.join(name + ".step");
                Solid::write_step(&[&solid], &path)?;
                Ok(path)
            }
            Format::Stl => {
                let path = folder.join(name + ".stl");
                solid.write_stl(&path)?;
                Ok(path)
            }
        }
    }
}

/// The recipe, if it is still the one that the window shows.
fn current(dir: &Path, seen: &str) -> Result<(Document, Repo), String> {
    let repo = Repo::new(dir);
    if repo.position()?.hash != seen || repo.dirty()? {
        return Err("the project was changed outside this window. Open it again to continue".into());
    }
    Ok((read(dir)?, repo))
}

fn save(
    dir: &Path,
    repo: &Repo,
    before: &Document,
    after: &Document,
    commit: impl FnOnce(&Repo) -> Result<(), String>,
) -> Result<(), String> {
    if after == before {
        return Ok(());
    }
    repo.ensure_branch()?;
    write(dir, after)?;
    commit(repo).inspect_err(|_| {
        // What is on screen, on disk and in git stay the same.
        let _ = write(dir, before);
    })
}

fn card(id: String, dir: &Path) -> Card {
    let repo = Repo::new(dir);
    let position = repo.position();
    let when = repo.versions().ok().and_then(|v| v.iter().map(|v| v.when).max()).unwrap_or(0);
    match read(dir).and_then(|d| Ok((d, position.clone()?))) {
        Ok((d, p)) => Card { id, name: d.name, description: d.description, position: Some(p), when, failure: None },
        Err(why) => Card { name: id.clone(), id, description: String::new(), position: position.ok(), when, failure: Some(why) },
    }
}
