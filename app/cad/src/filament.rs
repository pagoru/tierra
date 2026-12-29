//! The person's spools: `spools.json` next to the settings, one commit per change.

use crate::model::density;
use crate::repo::Repo;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const FILE: &str = "spools.json";

/// Filament taken from a spool since it was last weighed.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Use {
    pub what: String,
    pub grams: f64,
    /// Seconds since 1970.
    pub when: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Spool {
    /// Empty for a new one.
    pub id: String,
    pub name: String,
    pub material: String,
    pub color: String,
    /// Grams of filament when new.
    pub net: f64,
    pub cardboard: bool,
    /// Grams of the empty spool.
    pub tare: f64,
    /// Grams on the scale, spool included, when last weighed.
    pub scale: f64,
    #[serde(default)]
    pub used: Vec<Use>,
}

pub fn read(folder: &Path) -> Result<Vec<Spool>, String> {
    match fs::read_to_string(folder.join(FILE)) {
        Ok(text) => serde_json::from_str(&text).map_err(|e| format!("{FILE} has a mistake: {e}")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(e) => Err(format!("{FILE} could not be read: {e}")),
    }
}

fn write(folder: &Path, spools: &[Spool], message: &str) -> Result<(), String> {
    fs::create_dir_all(folder).map_err(|e| format!("{} could not be made: {e}", folder.display()))?;
    let repo = Repo::new(folder);
    if !folder.join(".git").exists() {
        repo.create()?;
    }
    let text = serde_json::to_string_pretty(spools).map_err(|e| e.to_string())? + "\n";
    let temporary = folder.join(format!(".{FILE}.new"));
    fs::write(&temporary, text)
        .and_then(|()| fs::rename(&temporary, folder.join(FILE)))
        .map_err(|e| format!("{FILE} could not be saved: {e}"))?;
    repo.commit_files(&[FILE], message)
}

fn weight(grams: f64, what: &str) -> Result<(), String> {
    if grams.is_finite() && grams >= 0.0 { Ok(()) } else { Err(format!("the {what} must be 0 g or more")) }
}

fn position(spools: &[Spool], id: &str) -> Result<usize, String> {
    spools.iter().position(|s| s.id == id).ok_or("that spool is not there anymore".into())
}

/// Adds or changes a spool. Its history is kept until it is weighed again.
pub fn save(folder: &Path, mut spool: Spool) -> Result<Vec<Spool>, String> {
    spool.name = spool.name.trim().into();
    if spool.name.is_empty() {
        return Err("a spool needs a name".into());
    }
    density(&spool.material)?;
    weight(spool.net, "filament when new")?;
    weight(spool.tare, "empty spool")?;
    weight(spool.scale, "weight on the scale")?;
    if spool.net == 0.0 {
        return Err("the filament when new must be more than 0 g".into());
    }
    let mut spools = read(folder)?;
    let message = if spool.id.is_empty() {
        let mut next = spools.len() + 1;
        while spools.iter().any(|s| s.id == format!("spool-{next}")) {
            next += 1;
        }
        spool.id = format!("spool-{next}");
        spool.used.clear();
        let message = format!("Add spool {}", spool.name);
        spools.push(spool);
        message
    } else {
        let at = position(&spools, &spool.id)?;
        spool.used = if spool.scale == spools[at].scale { spools[at].used.clone() } else { Vec::new() };
        let message = format!("Change spool {}", spool.name);
        spools[at] = spool;
        message
    };
    write(folder, &spools, &message)?;
    Ok(spools)
}

pub fn remove(folder: &Path, id: &str) -> Result<Vec<Spool>, String> {
    let mut spools = read(folder)?;
    let gone = spools.remove(position(&spools, id)?);
    write(folder, &spools, &format!("Remove spool {}", gone.name))?;
    Ok(spools)
}

/// Takes filament from a spool: a print, or what was thrown away.
pub fn take(folder: &Path, id: &str, what: &str, grams: f64) -> Result<Vec<Spool>, String> {
    weight(grams, "amount used")?;
    let mut spools = read(folder)?;
    let at = position(&spools, id)?;
    let when = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_secs());
    spools[at].used.push(Use { what: what.into(), grams, when });
    let message = format!("Use {grams:.0} g of {} for {what}", spools[at].name);
    write(folder, &spools, &message)?;
    Ok(spools)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filament_is_taken_until_the_spool_is_weighed_again() {
        let folder = std::env::temp_dir().join(format!("tierra-spools-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        let new = Spool {
            id: String::new(),
            name: "Orange".into(),
            material: "PETG".into(),
            color: "#ee7a1c".into(),
            net: 1000.0,
            cardboard: true,
            tare: 170.0,
            scale: 512.0,
            used: Vec::new(),
        };
        assert!(save(&folder, Spool { name: " ".into(), ..new.clone() }).is_err());
        let mut spool = save(&folder, new).unwrap().remove(0);
        assert_eq!(spool.id, "spool-1");
        assert_eq!(take(&folder, "spool-1", "Bracket", 57.0).unwrap()[0].used.len(), 1);
        spool.name = "Orange eSUN".into();
        assert_eq!(save(&folder, spool.clone()).unwrap()[0].used.len(), 1);
        spool.scale = 400.0;
        assert!(save(&folder, spool).unwrap()[0].used.is_empty());
        assert!(take(&folder, "spool-1", "Bracket", -1.0).is_err());
        assert!(remove(&folder, "spool-1").unwrap().is_empty());
        fs::remove_dir_all(&folder).unwrap();
    }
}
