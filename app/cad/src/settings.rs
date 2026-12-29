//! The person's own settings: `settings.json` in a git repo of its own, one commit per change.

use crate::repo::Repo;
use serde::Serialize;
use serde_json::{Map, Value};
use std::fs;
use std::path::PathBuf;

const FILE: &str = "settings.json";
/// Values of this computer only, which sync never touches.
const LOCAL: &str = "settings.local.json";

pub struct Settings {
    folder: PathBuf,
}

#[derive(Debug, Serialize)]
pub struct Stored {
    pub path: String,
    /// The last commit. None until something is set.
    pub hash: Option<String>,
    /// Also names that this version of Tierra does not know: they are kept.
    pub values: Map<String, Value>,
    /// The names that count for this computer only.
    pub local: Vec<String>,
}

impl Settings {
    pub fn at(folder: PathBuf) -> Self {
        Self { folder }
    }

    pub fn folder(&self) -> &std::path::Path {
        &self.folder
    }

    /// `TIERRA_SETTINGS`, or `tierra` in `XDG_CONFIG_HOME` or `~/.config`.
    pub fn find() -> Result<Self, String> {
        let set = |name| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
        set("TIERRA_SETTINGS")
            .or(set("XDG_CONFIG_HOME").map(|c| c.join("tierra")))
            .or(set("HOME").map(|h| h.join(".config/tierra")))
            .map(Self::at)
            .ok_or("there is no home folder".into())
    }

    fn values(&self, file: &str) -> Result<Map<String, Value>, String> {
        match fs::read_to_string(self.folder.join(file)) {
            Ok(text) => serde_json::from_str(&text).map_err(|e| format!("{file} has a mistake: {e}")),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Map::new()),
            Err(e) => Err(format!("{file} could not be read: {e}")),
        }
    }

    fn save(&self, file: &str, values: &Map<String, Value>) -> Result<(), String> {
        fs::create_dir_all(&self.folder).map_err(|e| format!("{} could not be made: {e}", self.folder.display()))?;
        let text = serde_json::to_string_pretty(values).map_err(|e| e.to_string())? + "\n";
        let temporary = self.folder.join(format!(".{file}.new"));
        fs::write(&temporary, text)
            .and_then(|()| fs::rename(&temporary, self.folder.join(file)))
            .map_err(|e| format!("{file} could not be saved: {e}"))
    }

    /// `Some` keeps the value for this computer only; `None` goes back to the shared one.
    pub fn set_local(&self, key: &str, value: Option<Value>) -> Result<Stored, String> {
        let mut values = self.values(LOCAL)?;
        match value {
            Some(value) => values.insert(key.into(), value),
            None => values.remove(key),
        };
        self.save(LOCAL, &values)?;
        self.read()
    }

    pub fn read(&self) -> Result<Stored, String> {
        let repo = Repo::new(&self.folder);
        let mut values = self.values(FILE)?;
        let own = self.values(LOCAL)?;
        let local = own.keys().cloned().collect();
        values.extend(own);
        Ok(Stored {
            path: self.folder.join(FILE).to_string_lossy().into(),
            hash: self.folder.join(".git").exists().then(|| repo.position().ok()).flatten().map(|p| p.hash),
            values,
            local,
        })
    }

    /// `None` removes the setting, so that the default counts. A file with a mistake is not overwritten.
    pub fn set(&self, key: &str, value: Option<Value>) -> Result<Stored, String> {
        if self.values(LOCAL)?.contains_key(key) {
            return self.set_local(key, value);
        }
        let mut values = self.values(FILE)?;
        let message = match &value {
            Some(value) => format!("Set {key} to {}", value.as_str().map_or_else(|| value.to_string(), String::from)),
            None => format!("Reset {key}"),
        };
        match value {
            Some(value) => values.insert(key.into(), value),
            None => values.remove(key),
        };
        fs::create_dir_all(&self.folder).map_err(|e| format!("{} could not be made: {e}", self.folder.display()))?;
        let repo = Repo::new(&self.folder);
        if !self.folder.join(".git").exists() {
            repo.create()?;
        }
        self.save(FILE, &values)?;
        repo.commit_files(&[FILE], &message)?;
        self.read()
    }
}
