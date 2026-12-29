//! Runs `tierra-slice`, libslic3r behind a small program of our own (app/slicer): see docs/slicing.md.

use crate::spawn;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// What a sliced print takes.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Sliced {
    /// As the slicer writes it, such as `33m 16s`.
    pub time: String,
    pub grams: f64,
}

/// `TIERRA_SLICER`, or `tierra-slice` beside the app.
pub fn program() -> PathBuf {
    std::env::var_os("TIERRA_SLICER").filter(|v| !v.is_empty()).map_or_else(
        || std::env::current_exe().map_or_else(|_| "tierra-slice".into(), |app| app.with_file_name("tierra-slice")),
        PathBuf::from,
    )
}

/// Writes the G-code for one STL. `settings` is the printer's config file.
pub fn slice(program: &Path, settings: &Path, stl: &Path, gcode: &Path) -> Result<Sliced, String> {
    let out = spawn::command(program)
        .args([settings, stl, gcode])
        .output()
        .map_err(|e| format!("the slicer could not be started: {e}"))?;
    if !out.status.success() {
        return Err(format!("the part could not be sliced: {}", String::from_utf8_lossy(&out.stderr).trim()));
    }
    // libslic3r may write lines of its own before the answer.
    let text = String::from_utf8_lossy(&out.stdout);
    let answer = text.lines().last().unwrap_or("");
    serde_json::from_str(answer).map_err(|e| format!("the slicer's answer could not be read: {e}"))
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_slicer_says() {
        let run = |script: &str| {
            let (sh, nothing) = (Path::new("/bin/sh"), Path::new("x"));
            // `sh` stands in for the slicer: its first argument is the script to run.
            let dir = std::env::temp_dir().join(format!("tierra-slice-{}-{}", std::process::id(), script.len()));
            std::fs::write(&dir, script).unwrap();
            let result = slice(sh, &dir, nothing, nothing);
            std::fs::remove_file(dir).unwrap();
            result
        };
        let sliced = run("echo warming up; echo '{\"time\":\"33m 16s\",\"grams\":8.5}'").unwrap();
        assert_eq!(sliced, Sliced { time: "33m 16s".into(), grams: 8.5 });
        assert_eq!(run("echo 'no room' >&2; exit 1").unwrap_err(), "the part could not be sliced: no room");
    }
}
