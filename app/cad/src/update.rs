//! What the window knows about updates. The `tierra` command does the updating (app/release/tierra.sh),
//! so there is one way of doing it.

use crate::spawn;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::process::Stdio;

const BUILT_HERE: &str = "This Tierra was built here. Build it again to update it.";

pub struct Updates {
    /// Where install.sh puts the version and the repository's name.
    share: PathBuf,
    launcher: PathBuf,
    gh: PathBuf,
    /// The version that was installed when the window opened.
    at_start: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Change {
    pub subject: String,
    /// ISO 8601.
    pub when: String,
    /// Not in the installed version.
    pub new: bool,
}

#[derive(Debug, Serialize)]
pub struct Latest {
    pub name: String,
    pub available: bool,
    /// GitHub has a build of it. Otherwise updating builds it on this computer.
    pub built: bool,
    pub changes: Vec<Change>,
}

impl Updates {
    pub fn find() -> Self {
        let home = PathBuf::from(std::env::var_os("HOME").unwrap_or_default());
        Self::at(home, "gh".into())
    }

    pub fn at(home: PathBuf, gh: PathBuf) -> Self {
        let mut updates =
            Self { share: home.join(".local/share/tierra"), launcher: home.join(".local/bin/tierra"), gh, at_start: None };
        updates.at_start = updates.version();
        updates
    }

    fn file(&self, name: &str) -> Option<String> {
        fs::read_to_string(self.share.join(name)).ok().map(|t| t.trim().to_string()).filter(|t| !t.is_empty())
    }

    /// A tag, a commit or "local". None when Tierra was not installed.
    fn version(&self) -> Option<String> {
        self.file("version")
    }

    pub fn installed(&self) -> String {
        self.version().map_or_else(|| "local build".into(), |v| short(&v))
    }

    pub fn ready(&self) -> bool {
        self.version() != self.at_start
    }

    fn gh(&self, args: &[&str]) -> Result<String, String> {
        let out = spawn::command(&self.gh)
            .args(args)
            .env("GH_PROMPT_DISABLED", "1")
            .output()
            .map_err(|_| "Updates need the GitHub command, gh. Install it, then run: gh auth login".to_string())?;
        if out.status.success() {
            return Ok(String::from_utf8_lossy(&out.stdout).trim_end().into());
        }
        Err(format!("gh: {}", String::from_utf8_lossy(&out.stderr).trim()))
    }

    pub fn check(&self, channel: &str) -> Result<Latest, String> {
        let have = self.version().filter(|v| v != "local").ok_or(BUILT_HERE)?;
        let repository = self.file("repository").ok_or(BUILT_HERE)?;
        let canary = channel == "canary";
        let (latest, built) = if canary {
            // No canary release yet, or one being replaced, is the same as no build.
            let built = self
                .gh(&["release", "view", "canary", "-R", &repository, "--json", "targetCommitish", "-q", ".targetCommitish"])
                .unwrap_or_default();
            let latest = self.tip(&repository, &built)?;
            let same = latest == built;
            (latest, same)
        } else {
            (self.gh(&["release", "view", "-R", &repository, "--json", "tagName", "-q", ".tagName"])?, true)
        };
        // A version that is gone from GitHub only loses the "new" marks.
        let commit = self.gh(&["api", &format!("repos/{repository}/commits/{have}"), "-q", ".sha"]).unwrap_or_default();
        let list = self.gh(&[
            "api",
            &format!("repos/{repository}/commits?sha={latest}&per_page=10"),
            "-q",
            r#".[] | [.sha, .commit.committer.date, (.commit.message | split("\n")[0])] | @tsv"#,
        ])?;
        let mut new = have != latest && !commit.is_empty();
        let changes = list
            .lines()
            .filter_map(|line| {
                let mut field = line.splitn(3, '\t');
                let (sha, when, subject) = (field.next()?, field.next()?, field.next()?);
                new &= sha != commit;
                Some(Change { subject: subject.into(), when: when.into(), new })
            })
            .collect();
        let name = if canary { format!("canary {}", short(&latest)) } else { latest.clone() };
        Ok(Latest { name, available: have != latest, built, changes })
    }

    /// The last commit of master, unless only docs changed since GitHub's build: those are not built.
    /// The same as in app/release/tierra.sh.
    fn tip(&self, repository: &str, built: &str) -> Result<String, String> {
        let last = self.gh(&["api", &format!("repos/{repository}/commits/master"), "-q", ".sha"])?;
        if built.is_empty() || built == last {
            return Ok(last);
        }
        let compare = format!("repos/{repository}/compare/{built}...{last}");
        let files = self.gh(&["api", &compare, "-q", ".files[].filename"]).unwrap_or_default();
        let docs = !files.is_empty() && files.lines().all(|f| f.starts_with("docs/") || f.ends_with(".md"));
        Ok(if docs { built.into() } else { last })
    }

    /// Gets the newest version of the channel now. Returns when it is installed.
    pub fn start(&self, channel: &str) -> Result<(), String> {
        let out = spawn::command(&self.launcher)
            .arg("--update")
            .env("TIERRA_CHANNEL", channel)
            .output()
            .map_err(|_| BUILT_HERE.to_string())?;
        if out.status.success() {
            return Ok(());
        }
        let said = [out.stdout, out.stderr].concat();
        Err(format!("The update failed. {}", String::from_utf8_lossy(&said).trim()))
    }

    /// Writes down what the running package is, and adds the `tierra` command: what install.sh does.
    pub fn register(&self, package: &std::path::Path) -> std::io::Result<()> {
        fs::create_dir_all(&self.share)?;
        if let Some(bin) = self.launcher.parent() {
            fs::create_dir_all(bin)?;
        }
        // In one step, because the old command may be running.
        let new = self.launcher.with_extension("new");
        fs::copy(package.join("tierra"), &new)?;
        fs::rename(new, &self.launcher)?;
        fs::copy(package.join("repository"), self.share.join("repository"))?;
        fs::copy(package.join("version"), self.share.join("version")).map(drop)
    }

    /// Gets a newer version for the next start, unless automatic updates are off.
    pub fn in_background(&self) {
        let mut command = spawn::command(&self.launcher);
        command.arg("--auto-update").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        // If this fails Tierra stays as it is.
        if let Ok(mut child) = command.spawn() {
            std::thread::spawn(move || child.wait());
        }
    }

    /// Starts the installed Tierra, to take this one's place.
    pub fn reopen(&self) -> Result<(), String> {
        let mut command = spawn::command(&self.launcher);
        command.arg("--no-update").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        // Its own group, so that closing this one does not take it along.
        #[cfg(unix)]
        std::os::unix::process::CommandExt::process_group(&mut command, 0);
        command.spawn().map(drop).map_err(|e| format!("Tierra could not be started again: {e}"))
    }
}

/// Commits are shown short; tags and "local" as they are.
fn short(version: &str) -> String {
    let commit = version.len() == 40 && version.bytes().all(|b| b.is_ascii_hexdigit());
    version.chars().take(if commit { 7 } else { version.len() }).collect()
}
