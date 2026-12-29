//! Keeps settings, spools and the list of shared projects the same on several computers, through a
//! git repo of the person's, after Brisa's settings sync. See docs/sync.md.
//!
//! A run is `fetch` (network), `merge` (local files; nothing else may write them meanwhile) and
//! `send` (network). `sync/base.json` is what both sides last agreed on, and moves only after a send.

use crate::repo::Repo;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const SETTINGS: &str = "settings.json";
const SPOOLS: &str = "spools.json";
const PROJECTS: &str = "projects.json";
const FILES: [&str; 3] = [SETTINGS, SPOOLS, PROJECTS];

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Config {
    pub enabled: bool,
    pub repository: String,
    /// Projects taken off the shared list: not added again until one is opened here.
    pub hidden: BTreeSet<String>,
    /// Seconds since 1970 of the last run that ended well.
    pub at: u64,
}

/// Something that both sides changed.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub key: String,
    /// `setting`, `spool`, `project` or `branch`.
    pub kind: String,
    /// The setting, spool or project.
    pub name: String,
    pub kept: Value,
    pub other: Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct Shared {
    pub key: String,
    pub name: String,
    /// The folder of the project here. None: it is not on this computer.
    pub here: Option<String>,
}

/// A project of this computer that has a repo.
#[derive(Debug, Clone)]
pub struct Local {
    pub id: String,
    pub name: String,
    pub origin: String,
}

#[derive(Debug, Serialize)]
pub struct State {
    pub enabled: bool,
    pub repository: String,
    pub at: u64,
    pub notes: Vec<Note>,
    pub projects: Vec<Shared>,
}

/// What a project is called on the shared list. Only GitHub repos are shared; a folder is for tests.
pub fn key_of(origin: &str) -> Option<String> {
    let trim = |path: &str| path.trim_end_matches('/').trim_end_matches(".git").to_string();
    let github = ["https://github.com/", "git@github.com:", "ssh://git@github.com/"];
    if let Some(path) = github.iter().find_map(|p| origin.strip_prefix(p)) {
        return Some(format!("github.com/{}", trim(path)));
    }
    origin.starts_with('/').then(|| trim(origin))
}

/// Where a shared project is cloned from.
pub fn address_of(key: &str) -> String {
    if key.starts_with('/') { format!("{key}.git") } else { format!("https://{key}.git") }
}

type Items = Map<String, Value>;

/// Three versions of the same keys. Returns the result and what both sides changed, as
/// `(key, kept, other)`. Without a `base` this is the first run, where the repo wins.
pub fn merge(base: Option<&Items>, ours: &Items, theirs: &Items, theirs_newer: bool) -> (Items, Vec<(String, Value, Value)>) {
    let mut result = Items::new();
    let mut clashes = Vec::new();
    let keys: BTreeSet<&String> = ours.keys().chain(theirs.keys()).collect();
    for key in keys {
        let (o, t, b) = (ours.get(key), theirs.get(key), base.and_then(|b| b.get(key)));
        let value = if o == t {
            o
        } else if base.is_some() && o == b {
            t
        } else if base.is_some() && t == b {
            o
        } else if base.is_none() && (o.is_none() || t.is_none()) {
            o.or(t)
        } else {
            let take_theirs = base.is_none() || theirs_newer;
            let (kept, other) = if take_theirs { (t, o) } else { (o, t) };
            clashes.push((key.clone(), kept.cloned().unwrap_or(Value::Null), other.cloned().unwrap_or(Value::Null)));
            kept
        };
        if let Some(value) = value {
            result.insert(key.clone(), value.clone());
        }
    }
    (result, clashes)
}

/// Two computers each add their first spool as `spool-1`: ours gets another id, so both stay.
fn renumber(base: &Items, ours: &mut Items, theirs: &Items) {
    let taken: Vec<String> = ours
        .iter()
        .filter(|(id, spool)| !base.contains_key(*id) && theirs.get(*id).is_some_and(|t| t["name"] != spool["name"]))
        .map(|(id, _)| id.clone())
        .collect();
    for id in taken {
        let Some(mut spool) = ours.remove(&id) else { continue };
        let free = (1..).map(|n| format!("spool-{n}")).find(|n| !ours.contains_key(n) && !theirs.contains_key(n));
        if let Some(free) = free {
            spool["id"] = json!(free);
            ours.insert(free, spool);
        }
    }
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_secs())
}

/// The items of one of the synced files, by key. Spools are a list in their file.
fn parse(file: &str, text: &str) -> Result<Items, String> {
    let wrong = |e: serde_json::Error| format!("{file} has a mistake: {e}");
    if file != SPOOLS {
        return serde_json::from_str(text).map_err(wrong);
    }
    let spools: Vec<Value> = serde_json::from_str(text).map_err(wrong)?;
    Ok(spools.into_iter().filter_map(|s| Some((s["id"].as_str()?.to_string(), s))).collect())
}

fn print(file: &str, items: &Items) -> String {
    let value = if file == SPOOLS { Value::Array(items.values().cloned().collect()) } else { Value::Object(items.clone()) };
    format!("{value:#}\n")
}

fn read(folder: &Path, file: &str) -> Result<Items, String> {
    match fs::read_to_string(folder.join(file)) {
        Ok(text) => parse(file, &text),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Items::new()),
        Err(e) => Err(format!("{file} could not be read: {e}")),
    }
}

fn write(folder: &Path, file: &str, text: &str) -> Result<(), String> {
    let temporary = folder.join(format!(".{file}.new"));
    fs::create_dir_all(folder)
        .and_then(|()| fs::write(&temporary, text))
        .and_then(|()| fs::rename(&temporary, folder.join(file)))
        .map_err(|e| format!("{file} could not be saved: {e}"))
}

#[derive(Default, Serialize, Deserialize)]
struct Base {
    /// By file name.
    files: std::collections::BTreeMap<String, Items>,
}

/// What `merge` leaves to be sent.
pub struct Ready {
    base: Base,
}

#[derive(Clone)]
pub struct Sync {
    /// The settings folder.
    folder: PathBuf,
}

impl Sync {
    pub fn at(folder: PathBuf) -> Self {
        Self { folder }
    }

    fn own(&self) -> PathBuf {
        self.folder.join("sync")
    }

    fn clone_dir(&self) -> PathBuf {
        self.own().join("repo")
    }

    fn json<T: serde::de::DeserializeOwned>(&self, path: PathBuf) -> Option<T> {
        serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
    }

    pub fn config(&self) -> Config {
        self.json(self.folder.join("sync.json")).unwrap_or_default()
    }

    fn save<T: Serialize>(folder: &Path, file: &str, value: &T) -> Result<(), String> {
        let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())? + "\n";
        write(folder, file, &text)
    }

    fn set_config(&self, config: &Config) -> Result<(), String> {
        Self::save(&self.folder, "sync.json", config)
    }

    fn notes(&self) -> Vec<Note> {
        self.json(self.own().join("notes.json")).unwrap_or_default()
    }

    /// Keeps one note for each key, the newest.
    pub fn note(&self, new: Vec<Note>) -> Result<(), String> {
        if new.is_empty() {
            return Ok(());
        }
        let mut notes = self.notes();
        notes.retain(|n| !new.iter().any(|m| m.key == n.key));
        notes.extend(new);
        Self::save(&self.own(), "notes.json", &notes)
    }

    pub fn dismiss(&self, key: &str) -> Result<(), String> {
        let mut notes = self.notes();
        notes.retain(|n| n.key != key);
        Self::save(&self.own(), "notes.json", &notes)
    }

    /// Turns sync on or off. Every file stays.
    pub fn configure(&self, enabled: bool, repository: &str) -> Result<(), String> {
        let repository = repository.trim();
        let web = repository.strip_prefix("https://").and_then(|r| r.split('/').next());
        if web.is_some_and(|host| host.contains('@')) {
            return Err("leave the password out of the address: git signs in by itself".into());
        }
        if enabled && (repository.is_empty() || repository.starts_with('-')) {
            return Err("type the address of a repository".into());
        }
        let mut config = self.config();
        if config.repository != repository {
            // Another repo: nothing was agreed with it yet.
            let _ = fs::remove_dir_all(self.own());
            config.at = 0;
        }
        config.enabled = enabled;
        config.repository = repository.into();
        self.set_config(&config)
    }

    /// Takes a project off the shared list of every computer.
    pub fn forget(&self, key: &str) -> Result<(), String> {
        let mut projects = read(&self.folder, PROJECTS)?;
        projects.remove(key);
        self.keep(PROJECTS, &projects, "Stop sharing a project")?;
        let mut config = self.config();
        config.hidden.insert(key.into());
        self.set_config(&config)
    }

    /// An opened project is shared again, also after it was taken off the list.
    pub fn opened(&self, origin: &str) -> Result<(), String> {
        let mut config = self.config();
        if key_of(origin).is_some_and(|key| config.hidden.remove(&key)) {
            self.set_config(&config)?;
        }
        Ok(())
    }

    pub fn state(&self, local: &[Local]) -> State {
        let config = self.config();
        let listed = read(&self.folder, PROJECTS).unwrap_or_default();
        let projects = listed
            .iter()
            .map(|(key, value)| Shared {
                key: key.clone(),
                name: value["name"].as_str().unwrap_or(key).into(),
                here: local.iter().find(|p| key_of(&p.origin).as_ref() == Some(key)).map(|p| p.id.clone()),
            })
            .collect();
        State { enabled: config.enabled, repository: config.repository, at: config.at, notes: self.notes(), projects }
    }

    /// Writes one of the files here, as a commit when it changed.
    fn keep(&self, file: &str, items: &Items, message: &str) -> Result<(), String> {
        if read(&self.folder, file)? == *items && self.folder.join(file).exists() {
            return Ok(());
        }
        write(&self.folder, file, &print(file, items))?;
        let repo = Repo::new(&self.folder);
        if !self.folder.join(".git").exists() {
            repo.create()?;
        }
        repo.commit_files(&[file], message)
    }

    /// Gets what the repo has.
    pub fn fetch(&self) -> Result<(), String> {
        let config = self.config();
        let dir = self.clone_dir();
        let repo = Repo::new(&dir);
        if !dir.join(".git").exists() {
            fs::create_dir_all(&dir).map_err(|e| format!("{} could not be made: {e}", dir.display()))?;
            repo.create()?;
            repo.set_origin(Some(&config.repository))?;
        }
        repo.signed(&["fetch", "-q", "--prune", "origin"])?;
        if repo.git(&["rev-parse", "-q", "--verify", "refs/remotes/origin/main"]).is_ok() {
            repo.git(&["reset", "-q", "--hard", "refs/remotes/origin/main"])?;
        }
        Ok(())
    }

    /// When a file last changed, in seconds since 1970. `format` picks which of git's dates.
    fn changed(dir: &Path, format: &str, file: &str) -> u64 {
        let out = Repo::new(dir).git(&["log", "-n", "1", format, "--", file]);
        out.ok().and_then(|t| t.parse().ok()).unwrap_or(0)
    }

    /// Joins what was fetched with what is here. Writes both, and commits to the clone.
    pub fn merge(&self, local: &[Local]) -> Result<Ready, String> {
        let dir = self.clone_dir();
        let repo = Repo::new(&dir);
        let old: Option<Base> = self.json(self.own().join("base.json"));
        let mut config = self.config();
        let mut new = Base::default();
        let mut notes = Vec::new();
        let mut merged = Vec::new();
        // Everything is read before anything is written, so that a broken file stops the whole run.
        for file in FILES {
            let mut ours = read(&self.folder, file)?;
            let theirs = read(&dir, file).map_err(|e| format!("in the repository, {e}"))?;
            let base = old.as_ref().map(|b| b.files.get(file).cloned().unwrap_or_default());
            if file == SPOOLS {
                renumber(&base.clone().unwrap_or_default(), &mut ours, &theirs);
            }
            let ours_at = Self::changed(&self.folder, "--format=%ct", file);
            let theirs_at = Self::changed(&dir, "--format=%at", file);
            // A file that the repo never had says nothing about what was removed.
            let base = base.filter(|_| dir.join(file).exists());
            let (result, clashes) = merge(base.as_ref(), &ours, &theirs, theirs_at >= ours_at);
            let kind = [("setting", SETTINGS), ("spool", SPOOLS), ("project", PROJECTS)];
            let kind = kind.iter().find(|k| k.1 == file).map_or("setting", |k| k.0);
            for (key, kept, other) in clashes {
                if file == PROJECTS {
                    continue;
                }
                let name = kept["name"].as_str().unwrap_or(&key).to_string();
                notes.push(Note { key: format!("{kind}:{key}"), kind: kind.into(), name, kept, other });
            }
            if file == PROJECTS {
                // Taken off the list on another computer.
                config.hidden.extend(base.iter().flat_map(Map::keys).filter(|k| !result.contains_key(*k)).cloned());
            }
            let at = if result == theirs { theirs_at } else { ours_at.max(1) };
            merged.push((file, result, theirs, at));
        }
        for (file, result, theirs, at) in &mut merged {
            if *file == PROJECTS {
                for project in local {
                    let Some(key) = key_of(&project.origin) else { continue };
                    if !config.hidden.contains(&key) && !result.contains_key(&key) {
                        result.insert(key, json!({ "name": project.name }));
                        *at = now();
                    }
                }
            }
            let text = print(file, result);
            if ["ghp_", "github_pat_", "PRIVATE KEY"].iter().any(|s| text.contains(s)) {
                return Err(format!("{file} holds something that looks like a secret, so nothing is sent"));
            }
            if !result.is_empty() || self.folder.join(*file).exists() {
                self.keep(file, result, "Sync from another computer")?;
            }
            if result != theirs {
                write(&dir, file, &text)?;
                repo.git(&["add", "--", file])?;
                let date = format!("--date=@{at} +0000");
                repo.commit_dated(file, &date)?;
            }
            new.files.insert((*file).into(), result.clone());
        }
        self.set_config(&config)?;
        self.note(notes)?;
        Ok(Ready { base: new })
    }

    /// Sends the result. Only then is it what both sides agree on.
    pub fn send(&self, ready: Ready) -> Result<(), String> {
        let repo = Repo::new(&self.clone_dir());
        if repo.git(&["rev-parse", "-q", "--verify", "HEAD"]).is_ok() {
            repo.signed(&["push", "-q", "origin", "HEAD:refs/heads/main"])?;
        }
        Self::save(&self.own(), "base.json", &ready.base)?;
        let mut config = self.config();
        config.at = now();
        self.set_config(&config)
    }

    /// A whole run, for when nothing else is writing.
    pub fn run(&self, local: &[Local]) -> Result<(), String> {
        self.fetch()?;
        let ready = self.merge(local)?;
        self.send(ready)
    }
}
