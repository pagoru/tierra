//! The projects folder, and what the window can do with a project.

use crate::body;
use crate::command::Command;
use crate::github::{self, Holds, Remote};
use crate::model::{Built, Derived, Document, FORMAT, Feature, View, touched};
use crate::picture::{self, Picture};
use crate::repo::{FILE, Position, Repo, Tag, Version};
use crate::script::{self, Call, Event, Menus, Motion, Places, Sources, Views};
use crate::solid::Solid;
use crate::steps::{Area, Steps, Trail};
use crate::sync::{Local, address_of};
use crate::value::{Variables, eval};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

/// Files that Tierra makes and git does not keep.
const EXPORTS: &str = "exports";

pub struct Home {
    folder: PathBuf,
    /// The settings repo, for the tools that all projects share.
    settings: Option<PathBuf>,
    /// The program that talks to GitHub.
    gh: String,
    /// The solids of the open project, by part.
    open: Mutex<(String, HashMap<String, Built>)>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    /// The folder's name.
    pub id: String,
    pub path: String,
    pub name: String,
    pub description: String,
    pub materials: Vec<String>,
    /// `owner/name` on GitHub, or the address it is sent to.
    pub repo: Option<String>,
    /// Some changes are not there yet.
    pub unsent: bool,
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
    pub tags: Vec<Tag>,
    pub design: Steps,
    pub assembly: Steps,
    pub exports: Vec<Export>,
    pub parts: Vec<View>,
    pub copies: Vec<Stands>,
}

/// What a change would give, without making it.
#[derive(Serialize)]
pub struct Preview {
    pub document: Document,
    pub parts: Vec<View>,
    /// For an extrude: the parts that it touches.
    pub hits: Vec<String>,
    pub error: Option<String>,
}

/// Where a copy of a part is, in mm.
#[derive(Serialize)]
pub struct Stands {
    pub id: String,
    pub of: String,
    pub at: [f64; 3],
}

/// A project after a script, with what the script said.
#[derive(Serialize)]
pub struct Scripted {
    pub snapshot: Snapshot,
    pub messages: Vec<String>,
}

/// A project after something in a script's view. No snapshot: the project did not change.
#[derive(Serialize)]
pub struct Happening {
    pub snapshot: Option<Snapshot>,
    pub state: serde_json::Value,
    pub messages: Vec<String>,
}

/// A file that was saved for the slicer or another program.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Export {
    pub file: String,
    /// The version that it was made from.
    pub hash: String,
    pub when: i64,
}

/// What the project's dialog asks for.
#[derive(Clone, Debug, serde::Deserialize)]
pub struct Details {
    pub name: String,
    pub description: String,
    pub materials: Vec<String>,
}

/// Where a project is to be kept, besides this computer.
#[derive(Debug, serde::Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Place {
    /// As it is.
    Keep,
    Local,
    Existing {
        repo: Remote,
    },
    New {
        name: String,
        public: bool,
    },
    /// The same repo, made private or public.
    Visibility {
        public: bool,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Format {
    Step,
    Stl,
    /// A sheet metal part laid flat.
    FlatStep,
    FlatStl,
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

fn empty() -> Document {
    Document {
        format: 1,
        name: "New".into(),
        description: String::new(),
        materials: Vec::new(),
        variables: Default::default(),
        parts: vec![],
        sketches: Vec::new(),
        copies: Vec::new(),
        references: Vec::new(),
        composites: Vec::new(),
        outline: Vec::new(),
        bodies: Vec::new(),
        images: Vec::new(),
    }
}

/// Keeps what is in the file already.
fn ignore_exports(dir: &Path) -> Result<(), String> {
    let path = dir.join(".gitignore");
    let mut text = fs::read_to_string(&path).unwrap_or_default();
    let line = format!("/{EXPORTS}/");
    if !text.lines().any(|l| l == line) {
        if !text.is_empty() && !text.ends_with('\n') {
            text.push('\n');
        }
        text += &(line + "\n");
    }
    fs::write(path, text).map_err(|e| e.to_string())
}

/// `owner/name`, for an address on GitHub.
fn on_github(url: &str) -> Option<String> {
    let path = url.strip_prefix("https://github.com/").or_else(|| url.strip_prefix("git@github.com:"))?;
    Some(path.trim_end_matches('/').trim_end_matches(".git").to_string())
}

/// Oldest first. Files with other names are not Tierra's.
fn exports(dir: &Path) -> Vec<Export> {
    let read = |e: fs::DirEntry| {
        let file = e.file_name().into_string().ok()?;
        let hash = file.strip_suffix(".stl").or(file.strip_suffix(".step"))?.rsplit_once('-')?.1.to_string();
        let since = e.metadata().ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?;
        let ours = hash.len() >= 7 && hash.chars().all(|c| c.is_ascii_hexdigit());
        ours.then_some(Export { file, hash, when: since.as_secs() as i64 })
    };
    let mut list: Vec<Export> = fs::read_dir(dir.join(EXPORTS)).into_iter().flatten().flatten().filter_map(read).collect();
    list.sort_by(|a, b| a.when.cmp(&b.when).then(a.file.cmp(&b.file)));
    list
}

/// Saves and commits. If git refuses, what is on screen, on disk and in git stay the same.
fn save(dir: &Path, repo: &Repo, before: &Document, document: &Document, message: &str) -> Result<(), String> {
    save_by(dir, before, document, repo, |repo| repo.commit(message))
}

fn save_by(
    dir: &Path,
    before: &Document,
    document: &Document,
    repo: &Repo,
    commit: impl FnOnce(&Repo) -> Result<(), String>,
) -> Result<(), String> {
    repo.ensure_branch()?;
    write(dir, document)?;
    commit(repo).inspect_err(|_| {
        let _ = write(dir, before);
    })
}

/// A script that only moved parts belongs to the assembly's history.
fn area(before: &Document, after: &Document) -> Area {
    let mut moved = before.clone();
    for part in &mut moved.parts {
        if let Some(now) = after.parts.iter().find(|p| p.id == part.id) {
            part.at = now.at.clone();
        }
    }
    moved.copies = after.copies.clone();
    moved.copies.retain(|c| moved.parts.iter().any(|p| p.id == c.of));
    if moved == *after { Area::Assembly } else { Area::Design }
}

fn numbers(at: &[String; 3], v: &Variables) -> Option<[f64; 3]> {
    Some([eval(&at[0], v).ok()?, eval(&at[1], v).ok()?, eval(&at[2], v).ok()?])
}

/// What the window draws: the parts, then the curves and surfaces.
fn drawn(document: &Document) -> Vec<View> {
    let mut views: Vec<View> = document.parts.iter().map(|p| p.view(document)).collect();
    views.extend(body::views(document));
    views
}

/// `seen` is the version that the window shows.
fn unchanged(repo: &Repo, seen: &str) -> Result<(), String> {
    if repo.position()?.hash != seen || repo.dirty()? {
        return Err("the project was changed outside this window. Open it again to continue".into());
    }
    Ok(())
}

impl Home {
    pub fn at(folder: PathBuf) -> Self {
        Self { folder, settings: None, gh: github::program(), open: Default::default() }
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

    /// A new project, kept in `place` too. A repo that already holds a project is copied here.
    pub fn create_in(&self, details: &Details, place: &Place) -> Result<String, String> {
        if let Place::Existing { repo } = place
            && repo.holds != Holds::Nothing
        {
            return self.create_from(details, repo);
        }
        let id = self.start(details)?;
        let dir = self.folder.join(&id);
        let done = self.keep(&dir, place);
        // Without the repo that was asked for, there is no project: it can be tried again.
        done.inspect_err(|_| drop(fs::remove_dir_all(&dir)))?;
        Ok(id)
    }

    fn create_from(&self, details: &Details, remote: &Remote) -> Result<String, String> {
        fs::create_dir_all(&self.folder).map_err(|e| format!("{} could not be made: {e}", self.folder.display()))?;
        let id = self.fresh(&slug(&details.name))?;
        let dir = self.folder.join(&id);
        let repo = Repo::new(&dir);
        let done = repo.clone_from(&remote.url).and_then(|()| {
            if dir.join(FILE).is_file() {
                let before = read(&dir)?;
                // What it holds stays, unless the dialog says otherwise.
                let kept = Details {
                    name: details.name.clone(),
                    description: Some(details.description.clone()).filter(|d| !d.is_empty()).unwrap_or(before.description),
                    materials: Some(before.materials).filter(|m| !m.is_empty()).unwrap_or(details.materials.clone()),
                };
                return self.describe(&id, &kept);
            }
            if dir.join(FILE).exists() {
                return Err(format!("{FILE} in that repo is not a file"));
            }
            let mut document = empty();
            document.run(Command::Describe {
                name: details.name.clone(),
                description: details.description.clone(),
                materials: Some(details.materials.clone()),
            })?;
            write(&dir, &document)?;
            ignore_exports(&dir)?;
            repo.commit("Create the project")
        });
        done.inspect_err(|_| drop(fs::remove_dir_all(&dir)))?;
        // What could not be sent shows on the card, and is sent with the next change.
        let _ = repo.push();
        Ok(id)
    }

    /// Changes the project's details and where it is kept.
    pub fn configure(&self, id: &str, details: &Details, place: &Place) -> Result<(), String> {
        let dir = self.dir(id)?;
        self.describe(id, details)?;
        self.keep(&dir, place)
    }

    fn describe(&self, id: &str, details: &Details) -> Result<(), String> {
        let document = read(&self.dir(id)?)?;
        let Details { name, description, materials } = details;
        if (name.trim(), description.trim(), materials) == (&document.name, &document.description, &document.materials) {
            return Ok(());
        }
        let seen = Repo::new(&self.dir(id)?).position()?.hash;
        let (name, description, materials) = (name.clone(), description.clone(), Some(materials.clone()));
        self.run(id, &seen, Command::Describe { name, description, materials }).map(drop)
    }

    fn keep(&self, dir: &Path, place: &Place) -> Result<(), String> {
        let repo = Repo::new(dir);
        match place {
            Place::Keep => Ok(()),
            Place::Local => repo.set_origin(None),
            Place::Existing { repo: remote } => {
                let before = repo.origin();
                repo.set_origin(Some(&remote.url))?;
                // A repo with another history refuses this: the project stays where it was.
                repo.push().map_err(|why| {
                    let _ = repo.set_origin(before.as_deref());
                    format!("that repo could not take the project. Pick an empty one. {why}")
                })
            }
            Place::New { name, public } => {
                let url = github::create(&self.gh, name, *public)?;
                repo.set_origin(Some(&url))?;
                let _ = repo.push();
                Ok(())
            }
            Place::Visibility { public } => {
                let name = repo.origin().and_then(|url| on_github(&url)).ok_or("this project has no repo on GitHub")?;
                github::set_visibility(&self.gh, &name, *public)
            }
        }
    }

    /// The projects that have a repo, which are the ones that can be on other computers.
    pub fn with_repos(&self) -> Result<Vec<Local>, String> {
        let local = |card: Card| {
            let origin = Repo::new(&self.dir(&card.id).ok()?).origin()?;
            Some(Local { id: card.id, name: card.name, origin })
        };
        Ok(self.projects()?.into_iter().filter_map(local).collect())
    }

    /// The repo of a project, to fetch without holding the projects.
    pub fn repo_of(&self, id: &str) -> Result<Repo, String> {
        Ok(Repo::new(&self.dir(id)?))
    }

    /// A copy of a shared project.
    pub fn clone_shared(&self, key: &str, name: &str) -> Result<String, String> {
        fs::create_dir_all(&self.folder).map_err(|e| format!("{} could not be made: {e}", self.folder.display()))?;
        let id = self.fresh(&slug(name))?;
        let dir = self.folder.join(&id);
        let done = Repo::new(&dir)
            .clone_from(&address_of(key))
            .and_then(|()| if dir.join(FILE).is_file() { Ok(()) } else { Err(format!("that repo has no {FILE}")) });
        done.inspect_err(|_| drop(fs::remove_dir_all(&dir)))?;
        Ok(id)
    }

    /// The person's repos on GitHub.
    pub fn repos(&self) -> Result<github::Account, String> {
        github::account(&self.gh)
    }

    /// Sends what is new, without making anyone wait.
    fn send(dir: &Path) {
        let repo = Repo::new(dir);
        if repo.origin().is_some() {
            std::thread::spawn(move || repo.push());
        }
    }

    pub fn create(&self, name: &str, description: &str) -> Result<String, String> {
        self.start(&Details { name: name.into(), description: description.into(), materials: Vec::new() })
    }

    /// A new project on this computer, as one change.
    fn start(&self, details: &Details) -> Result<String, String> {
        let Details { name, description, materials } = details.clone();
        let mut document = empty();
        document.run(Command::Describe { name, description, materials: Some(materials) })?;
        fs::create_dir_all(&self.folder).map_err(|e| format!("{} could not be made: {e}", self.folder.display()))?;
        let id = self.fresh(&slug(&details.name))?;
        let dir = self.folder.join(&id);
        write(&dir, &document)?;
        ignore_exports(&dir)?;
        Repo::new(&dir).init("Create the project")?;
        Ok(id)
    }

    /// For tests: another program in place of `gh`.
    pub fn talking_through(mut self, gh: String) -> Self {
        self.gh = gh;
        self
    }

    pub fn open(&self, id: &str) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        Self::send(&dir);
        let document = read(&dir)?;
        let repo = Repo::new(&dir);
        let trail = Trail::read(&repo)?;
        Ok(Snapshot {
            id: id.into(),
            path: dir.to_string_lossy().into(),
            position: repo.position()?,
            versions: repo.versions()?,
            branches: repo.branches()?,
            tags: repo.tags()?,
            design: trail.steps(Area::Design, &document),
            assembly: trail.steps(Area::Assembly, &document),
            exports: exports(&dir),
            parts: self.views(id, &document),
            copies: document
                .copies
                .iter()
                .filter_map(|c| Some(Stands { id: c.id.clone(), of: c.of.clone(), at: numbers(&c.at, &document.variables)? }))
                .collect(),
            document,
        })
    }

    /// The solids of the open project, kept from the last time.
    fn cache(&self, id: &str) -> MutexGuard<'_, (String, HashMap<String, Built>)> {
        let mut open = self.open.lock().unwrap_or_else(|e| e.into_inner());
        if open.0 != id {
            *open = (id.into(), HashMap::new());
        }
        open
    }

    fn views(&self, id: &str, document: &Document) -> Vec<View> {
        let mut open = self.cache(id);
        open.1.retain(|part, _| document.parts.iter().any(|p| p.id == *part));
        let mut view = |p: &crate::model::Part| p.view_again(open.1.entry(p.id.clone()).or_default(), document);
        let mut views: Vec<View> = document.parts.iter().map(&mut view).collect();
        views.extend(body::views(document));
        views
    }

    /// Nothing is written. A change that does not work gives the parts as they are, and why.
    pub fn try_out(&self, id: &str, command: Command) -> Result<Preview, String> {
        let before = read(&self.dir(id)?)?;
        let hits = match &command {
            Command::Make { feature, .. } if feature.op() != Some(crate::model::Op::New) => touched(&before, feature),
            _ => Vec::new(),
        };
        let mut document = before.clone();
        let mut open = self.cache(id);
        let error = document.run_with(command, &mut open.1).err();
        let mut parts: Vec<View> =
            document.parts.iter().map(|p| p.view_again(open.1.entry(p.id.clone()).or_default(), &document)).collect();
        drop(open);
        parts.extend(body::views(&document));
        Ok(Preview { document, parts, hits, error })
    }

    /// The parts as they were before anything was made from this sketch.
    pub fn without(&self, id: &str, sketch: &str) -> Result<(Document, Vec<View>), String> {
        let mut document = read(&self.dir(id)?)?;
        for part in &mut document.parts {
            if let Some(i) = part.features.iter().position(|f: &Feature| f.uses(sketch)) {
                part.features.truncate(i);
            }
        }
        document.parts.retain(|p| !p.features.is_empty());
        let views = drawn(&document);
        Ok((document, views))
    }

    /// The project as it was at a change, to look at. Nothing is opened or changed.
    pub fn look(&self, id: &str, hash: &str) -> Result<(Document, Vec<View>), String> {
        let document = self.then(&Repo::new(&self.dir(id)?), hash)?;
        let views = drawn(&document);
        Ok((document, views))
    }

    fn then(&self, repo: &Repo, hash: &str) -> Result<Document, String> {
        crate::repo::plain(hash)?;
        repo.documents(&[hash])?.pop().ok_or("that version is empty".into())
    }

    /// Brings the recipe of an older change back, as a new change on the open branch.
    pub fn restore(&self, id: &str, seen: &str, hash: &str) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        let before = read(&dir)?;
        let document = self.then(&repo, hash)?;
        if document == before {
            return Err("that change is the same as what is open".into());
        }
        let message = area(&before, &document).sign(&format!("Restore “{}”", repo.title(hash)?));
        save(&dir, &repo, &before, &document, &message)?;
        self.open(id)
    }

    pub fn branch_at(&self, id: &str, hash: &str, name: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).branch_at(hash, name)?;
        self.open(id)
    }

    /// Only the shapes, for the pictures on the welcome screen.
    pub fn preview(&self, id: &str) -> Result<(Document, Vec<View>), String> {
        let document = read(&self.dir(id)?)?;
        let views = drawn(&document);
        Ok((document, views))
    }

    /// One change, one commit.
    pub fn run(&self, id: &str, seen: &str, command: Command) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        let before = read(&dir)?;
        let mut document = before.clone();
        let area = command.area();
        let message = document.run_with(command, &mut self.cache(id).1)?;
        self.rebuilt(&dir, &before, &mut document);
        if document != before {
            save(&dir, &repo, &before, &document, &area.sign(&message))?;
        }
        self.open(id)
    }

    /// Keeps the file of a reference image in the project and places it, as one change.
    /// `data` is a `data:image/…;base64,` address.
    pub fn add_image(&self, id: &str, seen: &str, mut image: Picture, data: &str) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        let (ending, bytes) = data
            .strip_prefix("data:image/")
            .and_then(|d| d.split_once(";base64,"))
            .and_then(|(media, text)| Some((picture::KINDS.iter().find(|k| k.1 == media)?.0, text)))
            .ok_or("this kind of image cannot be used: take a PNG, JPEG, GIF, BMP, WebP or SVG")?;
        if bytes.len() / 4 * 3 > picture::LARGEST {
            return Err("the image is larger than 20 MB".into());
        }
        let bytes = STANDARD.decode(bytes).map_err(|_| "the image could not be read")?;
        image.file = picture::file_name(&bytes, ending);
        let before = read(&dir)?;
        let mut document = before.clone();
        let file = image.file.clone();
        let message = document.run_with(Command::AddImage { image }, &mut self.cache(id).1)?;
        let folder = dir.join(picture::FOLDER);
        // Not through a link that someone put there.
        if folder.is_symlink() || dir.join(&file).is_symlink() {
            return Err("the images folder of this project is a link".into());
        }
        fs::create_dir_all(&folder)
            .and_then(|()| fs::write(dir.join(&file), bytes))
            .map_err(|e| format!("the image could not be saved: {e}"))?;
        save_by(&dir, &before, &document, &repo, |repo| {
            repo.commit_files(&[FILE, ".gitignore", &file], &Area::Design.sign(&message))
        })?;
        self.open(id)
    }

    /// The file of a reference image, as a `data:` address.
    pub fn image(&self, id: &str, file: &str) -> Result<String, String> {
        let dir = self.dir(id)?;
        let media = picture::kind(file).ok_or("that is not an image of the project")?;
        let path = dir.join(file);
        if dir.join(picture::FOLDER).is_symlink() || path.is_symlink() {
            return Err("the image is a link".into());
        }
        let bytes = fs::read(path).map_err(|e| format!("the image could not be read: {e}"))?;
        Ok(format!("data:image/{media};base64,{}", STANDARD.encode(bytes)))
    }

    /// What the project's scripts put in the menus.
    pub fn scripts(&self, id: &str, part: Option<&str>) -> Result<Menus, String> {
        let dir = self.dir(id)?;
        Ok(script::list(self.places(&dir), &read(&dir)?, part))
    }

    /// What the scripts draw on the 3D view of `tab`.
    pub fn script_views(
        &self,
        id: &str,
        tab: &str,
        part: Option<&str>,
        states: &HashMap<String, serde_json::Value>,
    ) -> Result<Views, String> {
        let dir = self.dir(id)?;
        Ok(script::views(self.places(&dir), &read(&dir)?, tab, part, states))
    }

    pub fn view_event(&self, id: &str, seen: &str, event: &Event) -> Result<Happening, String> {
        let dir = self.dir(id)?;
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        let before = read(&dir)?;
        let done = script::event(self.places(&dir), &before, event)?;
        let mut after = done.ran.document;
        self.rebuilt(&dir, &before, &mut after);
        let mut snapshot = None;
        if after != before {
            let message = area(&before, &after).sign(&done.ran.name);
            save_by(&dir, &before, &after, &repo, |repo| repo.commit_with(&message, script::FOLDER))?;
            snapshot = Some(self.open(id)?);
        }
        Ok(Happening { snapshot, state: done.state, messages: done.ran.messages })
    }

    pub fn script_sources(&self, id: &str) -> Result<Sources, String> {
        Ok(script::sources(self.places(&self.dir(id)?)))
    }

    pub fn sharing(mut self, settings: PathBuf) -> Self {
        self.settings = Some(settings);
        self
    }

    fn places<'a>(&'a self, project: &'a Path) -> Places<'a> {
        Places { project, settings: self.settings.as_deref() }
    }

    /// Saves or deletes a shared tool, as a commit in the settings repo.
    fn write_tool(&self, name: &str, text: Option<&str>) -> Result<(), String> {
        let settings = self.settings.as_ref().ok_or("there is no settings folder")?;
        let repo = Repo::new(settings);
        let path = format!("{}/{name}", script::TOOLS);
        let known = settings.join(".git").exists() && repo.tracks(&path);
        script::write(&settings.join(script::TOOLS), name, text)?;
        if !settings.join(".git").exists() {
            repo.create()?;
        }
        // Deleting a file that git never saw leaves nothing to commit.
        if text.is_none() && !known {
            return Ok(());
        }
        let what = if text.is_some() { "Save" } else { "Delete" };
        repo.commit_files(&[&path], &format!("{what} tool {name}"))
    }

    /// The frames of a `motion()` script. Nothing is changed.
    pub fn script_motion(&self, id: &str, file: &str) -> Result<Motion, String> {
        let dir = self.dir(id)?;
        script::motion(self.places(&dir), &read(&dir)?, file)
    }

    /// Saves or deletes a script, as a commit of its own.
    pub fn write_script(&self, id: &str, seen: &str, name: &str, text: Option<&str>) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        if let Some(tool) = name.strip_prefix(script::SHARED) {
            self.write_tool(tool, text)?;
            self.refresh(&dir, name)?;
            return self.open(id);
        }
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        repo.ensure_branch()?;
        script::write(&dir.join(script::FOLDER), name, text)?;
        let what = if text.is_some() { "Save" } else { "Delete" };
        repo.commit_with(&crate::steps::sign_scripts(&format!("{what} script {name}")), script::FOLDER)?;
        self.refresh(&dir, name)?;
        self.open(id)
    }

    /// Runs a `feature()` script and adds what it made to a part, or changes step `index`.
    pub fn script_feature(
        &self,
        id: &str,
        seen: &str,
        part: &str,
        index: Option<usize>,
        file: &str,
        values: &BTreeMap<String, String>,
    ) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let feature = script::feature(self.places(&dir), &read(&dir)?, file, values)?;
        let part = part.to_string();
        let command = match index {
            Some(index) => Command::SetFeature { part, index, feature },
            None => Command::AddFeature { part, feature },
        };
        self.run(id, seen, command)
    }

    /// Feature scripts can read variables, so they run again when one changes.
    fn rebuilt(&self, dir: &Path, before: &Document, after: &mut Document) {
        if after.variables != before.variables {
            script::refresh(self.places(dir), after);
        }
    }

    /// The same, after a script was saved: a change of its own in the design history.
    fn refresh(&self, dir: &Path, name: &str) -> Result<(), String> {
        let before = read(dir)?;
        let mut after = before.clone();
        script::refresh(self.places(dir), &mut after);
        if after != before {
            save(dir, &Repo::new(dir), &before, &after, &Area::Design.sign(&format!("Rebuild with {name}")))?;
        }
        Ok(())
    }

    /// Adds the example scripts, and returns their folder. They are committed with the first change they make.
    pub fn start_scripts(&self, id: &str) -> Result<PathBuf, String> {
        script::start(&self.dir(id)?)
    }

    /// A script action is one commit, however many changes it makes. It holds the scripts too.
    pub fn run_script(&self, id: &str, seen: &str, call: &Call) -> Result<Scripted, String> {
        let dir = self.dir(id)?;
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        let before = read(&dir)?;
        let mut ran = script::run(self.places(&dir), &before, call)?;
        self.rebuilt(&dir, &before, &mut ran.document);
        if ran.document != before {
            let message = area(&before, &ran.document).sign(&ran.name);
            save_by(&dir, &before, &ran.document, &repo, |repo| repo.commit_with(&message, script::FOLDER))?;
        }
        Ok(Scripted { snapshot: self.open(id)?, messages: ran.messages })
    }

    /// Takes one area to step `to` of its history, back or forward. The other area stays as it is.
    pub fn roll(&self, id: &str, seen: &str, area: Area, to: usize) -> Result<Snapshot, String> {
        let dir = self.dir(id)?;
        let repo = Repo::new(&dir);
        unchanged(&repo, seen)?;
        let before = read(&dir)?;
        let (document, message) = Trail::read(&repo)?.roll(area, &before, to)?;
        if document == before {
            return Err("that step changes nothing now: its part is gone".into());
        }
        save(&dir, &repo, &before, &document, &message)?;
        self.open(id)
    }

    /// A copy of a project, with its history, under a new name.
    pub fn duplicate(&self, id: &str) -> Result<String, String> {
        let from = self.dir(id)?;
        let name = format!("{} copy", read(&from)?.name);
        let copy = self.fresh(&slug(&name))?;
        let dir = self.folder.join(&copy);
        let done = copy_into(&from, &dir).and_then(|()| {
            let repo = Repo::new(&dir);
            // The copy is its own project: it is not sent where the first one is.
            repo.set_origin(None)?;
            let before = read(&dir)?;
            let mut after = before.clone();
            after.name = name;
            save(&dir, &repo, &before, &after, &Area::Design.sign("Duplicate the project"))
        });
        // Half a copy would show as a broken project.
        done.inspect_err(|_| drop(fs::remove_dir_all(&dir)))?;
        Ok(copy)
    }

    /// Moves a project to the system's trash, where it can be taken back from.
    pub fn delete(&self, id: &str) -> Result<(), String> {
        to_trash(&self.dir(id)?).map_err(|e| format!("the project could not be moved to the trash: {e}"))
    }

    pub fn folder_of(&self, id: &str) -> Result<PathBuf, String> {
        self.dir(id)
    }

    /// Makes an empty folder named `base`, or `base-2` and so on.
    fn fresh(&self, base: &str) -> Result<String, String> {
        let mut id = base.to_string();
        for n in 2.. {
            // Not `create_dir_all`: a folder that is there already is never written to.
            match fs::create_dir(self.folder.join(&id)) {
                Ok(()) => break,
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => id = format!("{base}-{n}"),
                Err(e) => return Err(format!("the project folder could not be made: {e}")),
            }
        }
        Ok(id)
    }

    /// Names a change of the history, without opening it.
    pub fn tag_at(&self, id: &str, hash: &str, name: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).tag_at(name, hash)?;
        self.open(id)
    }

    /// Names the open version, so that it is easy to go back to.
    pub fn tag(&self, id: &str, seen: &str, name: &str) -> Result<Snapshot, String> {
        let repo = Repo::new(&self.dir(id)?);
        unchanged(&repo, seen)?;
        repo.tag(name)?;
        self.open(id)
    }

    pub fn branch_from(&self, id: &str, tag: &str) -> Result<Snapshot, String> {
        Repo::new(&self.dir(id)?).branch_from(tag)?;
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

    /// A part of another project, ready to be a feature of this one. `hash` picks a named version.
    pub fn derived(&self, id: &str, part: &str, hash: Option<&str>) -> Result<Feature, String> {
        let dir = self.dir(id)?;
        let document = match hash {
            Some(hash) => self.then(&Repo::new(&dir), hash)?,
            None => read(&dir)?,
        };
        Ok(Feature::Derived { source: Box::new(Derived::of(&document, id, part)?) })
    }

    /// What can be derived from a project: its parts, and its named versions.
    pub fn sources(&self, id: &str) -> Result<(Document, Vec<Tag>), String> {
        let dir = self.dir(id)?;
        Ok((read(&dir)?, Repo::new(&dir).tags()?))
    }

    /// One part, or several as one STEP (a composite, a folder, or ids with commas), or all parts where they stand (STEP only). Returns the file.
    pub fn export(&self, id: &str, part: Option<&str>, format: Format) -> Result<PathBuf, String> {
        let dir = self.dir(id)?;
        let document = read(&dir)?;
        let v = &document.variables;
        let version = Repo::new(&dir).position()?.hash;
        let folder = dir.join(EXPORTS);
        fs::create_dir_all(&folder).map_err(|e| format!("{} could not be made: {e}", folder.display()))?;
        let Some(part) = part else {
            if format != Format::Step {
                return Err("STL holds one part at a time".into());
            }
            let mut solids =
                document.parts.iter().map(|p| p.finished(&document)?.moved(p.place(v)?)).collect::<Result<Vec<_>, _>>()?;
            // Surfaces have no inside, so they are not exported.
            solids.retain(Solid::is_solid);
            if solids.is_empty() {
                return Err("the project has no parts yet".into());
            }
            let path = folder.join(format!("{}-{version}.step", slug(&document.name)));
            Solid::write_step(&solids.iter().collect::<Vec<_>>(), &path)?;
            return Ok(path);
        };
        let composite = document.composites.iter().find(|c| c.id == part);
        let filed = document.outline.iter().find_map(|n| n.folder(part));
        let group: Option<(Vec<&str>, String)> = if let Some(c) = composite {
            Some((c.parts.iter().map(String::as_str).collect(), format!("{}-{}", slug(&c.name), c.id)))
        } else if let Some((name, items)) = filed {
            let mut ids = Vec::new();
            items.iter().for_each(|n| n.parts(&mut ids));
            Some((ids, format!("{}-{part}", slug(name))))
        } else if part.contains(',') {
            Some((part.split(',').collect(), format!("{}-selection", slug(&document.name))))
        } else {
            None
        };
        if let Some((ids, name)) = group {
            if format != Format::Step {
                return Err("STL holds one part at a time: export them as STEP".into());
            }
            let held = document.parts.iter().filter(|p| ids.contains(&p.id.as_str()));
            let mut solids = held.map(|p| p.finished(&document)?.moved(p.place(v)?)).collect::<Result<Vec<_>, _>>()?;
            solids.retain(Solid::is_solid);
            if solids.is_empty() {
                return Err("there is no solid part in there".into());
            }
            let path = folder.join(format!("{name}-{version}.step"));
            Solid::write_step(&solids.iter().collect::<Vec<_>>(), &path)?;
            return Ok(path);
        }
        let part = document.parts.iter().find(|p| p.id == part).ok_or("that part is no longer in the project")?;
        let flat = matches!(format, Format::FlatStep | Format::FlatStl);
        let solid = if flat { part.flat(&document)? } else { part.finished(&document)? };
        if !solid.is_solid() {
            return Err(format!("{} is a surface: thicken it to export it", part.name));
        }
        // The id keeps two parts with the same name apart.
        let name = format!("{}-{}{}-{version}", slug(&part.name), part.id, if flat { "-flat" } else { "" });
        match format {
            Format::Step | Format::FlatStep => {
                let path = folder.join(name + ".step");
                Solid::write_step(&[&solid], &path)?;
                Ok(path)
            }
            Format::Stl | Format::FlatStl => {
                let path = folder.join(name + ".stl");
                solid.write_stl(&path)?;
                Ok(path)
            }
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn to_trash(folder: &Path) -> Result<(), trash::Error> {
    trash::delete(folder)
}

/// Without asking Finder, which would want the permission to control it.
#[cfg(target_os = "macos")]
fn to_trash(folder: &Path) -> Result<(), trash::Error> {
    use trash::macos::{DeleteMethod, TrashContextExtMacos};
    let mut context = trash::TrashContext::default();
    context.set_delete_method(DeleteMethod::NsFileManager);
    context.delete(folder)
}

/// Links are copied as links, so that a copy never reaches outside its own folder.
fn copy_into(from: &Path, to: &Path) -> Result<(), String> {
    let failed = |e: std::io::Error| format!("the project could not be copied: {e}");
    for entry in fs::read_dir(from).map_err(failed)? {
        let entry = entry.map_err(failed)?;
        let (source, target) = (entry.path(), to.join(entry.file_name()));
        let kind = entry.file_type().map_err(failed)?;
        if kind.is_dir() {
            fs::create_dir(&target).map_err(failed)?;
            copy_into(&source, &target)?;
        } else if kind.is_symlink() {
            #[cfg(unix)]
            std::os::unix::fs::symlink(fs::read_link(&source).map_err(failed)?, &target).map_err(failed)?;
        } else {
            fs::copy(&source, &target).map_err(failed)?;
        }
    }
    Ok(())
}

fn card(id: String, dir: &Path) -> Card {
    let repo = Repo::new(dir);
    let position = repo.position();
    let when = repo.versions().ok().and_then(|v| v.iter().map(|v| v.when).max()).unwrap_or(0);
    let origin = repo.origin().map(|url| on_github(&url).unwrap_or(url));
    let mut card = Card {
        path: dir.to_string_lossy().into(),
        name: id.clone(),
        id,
        description: String::new(),
        materials: Vec::new(),
        repo: origin,
        unsent: repo.unsent(),
        position: None,
        when,
        failure: None,
    };
    match read(dir).and_then(|d| Ok((d, position.clone()?))) {
        Ok((d, p)) => {
            (card.name, card.description, card.materials, card.position) = (d.name, d.description, d.materials, Some(p));
        }
        Err(why) => (card.position, card.failure) = (position.ok(), Some(why)),
    }
    card
}
