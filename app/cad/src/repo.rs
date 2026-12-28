//! A project's git repo: each change is a commit. Runs the `git` command, like Brisa.

use crate::spawn;
use serde::Serialize;
use std::path::{Path, PathBuf};

pub const FILE: &str = "tierra.json";
/// In the message of an undo: the version it went back to, so that the next undo goes further.
const RESTORES: &str = "Tierra-Restores: ";

pub struct Repo {
    pub dir: PathBuf,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Version {
    pub hash: String,
    pub parents: Vec<String>,
    pub message: String,
    /// Seconds since 1970.
    pub when: i64,
    pub branches: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Position {
    pub hash: String,
    /// None: an older version is open.
    pub branch: Option<String>,
}

impl Repo {
    pub fn new(dir: &Path) -> Self {
        Self { dir: dir.into() }
    }

    fn git(&self, args: &[&str]) -> Result<String, String> {
        let out = spawn::command("git")
            .arg("-C")
            .arg(&self.dir)
            .args(args)
            // A repo around the projects folder must not be mistaken for the project's own.
            .env("GIT_CEILING_DIRECTORIES", self.dir.parent().unwrap_or(&self.dir))
            .env_remove("GIT_DIR")
            .env_remove("GIT_WORK_TREE")
            .env_remove("GIT_INDEX_FILE")
            .env("GIT_TERMINAL_PROMPT", "0")
            .env("LC_ALL", "C")
            .output()
            .map_err(|e| format!("git could not run: {e}"))?;
        if out.status.success() {
            return Ok(String::from_utf8_lossy(&out.stdout).trim_end().into());
        }
        let why = String::from_utf8_lossy(&out.stderr);
        Err(format!("git: {}", why.trim()))
    }

    pub fn init(&self, message: &str) -> Result<(), String> {
        self.git(&["init", "-q", "-b", "main"])?;
        self.commit(message)
    }

    /// Commits the recipe only: other files that someone put in the folder are left alone.
    pub fn commit(&self, message: &str) -> Result<(), String> {
        self.commit_paths(message, &[FILE, ".gitignore"])
    }

    /// The recipe together with the scripts that made the change.
    pub fn commit_with(&self, message: &str, folder: &str) -> Result<(), String> {
        self.commit_paths(message, &[FILE, ".gitignore", folder])
    }

    fn commit_paths(&self, message: &str, paths: &[&str]) -> Result<(), String> {
        self.git(&[&["add", "--"], paths].concat())?;
        if self.git(&[&["diff", "--cached", "--quiet", "--"], paths].concat()).is_ok() {
            return Ok(());
        }
        // Git refuses to commit without a name. Only then, use Tierra's.
        let known = self.git(&["var", "GIT_COMMITTER_IDENT"]).is_ok() && self.git(&["config", "user.email"]).is_ok();
        let mut args = if known { vec![] } else { vec!["-c", "user.name=Tierra", "-c", "user.email=tierra@localhost"] };
        args.extend(["commit", "-q", "-m", message, "--"]);
        args.extend(paths);
        self.git(&args).map(drop)
    }

    /// Whether the recipe was edited outside Tierra and not committed.
    pub fn dirty(&self) -> Result<bool, String> {
        Ok(!self.git(&["status", "--porcelain", "--", FILE, ".gitignore"])?.is_empty())
    }

    fn clean(&self) -> Result<(), String> {
        if self.dirty()? {
            return Err(format!("{FILE} was changed outside Tierra. Commit or discard that change first"));
        }
        Ok(())
    }

    pub fn position(&self) -> Result<Position, String> {
        Ok(Position {
            hash: self.git(&["rev-parse", "--short=7", "HEAD"])?,
            branch: self.git(&["symbolic-ref", "-q", "--short", "HEAD"]).ok(),
        })
    }

    pub fn branches(&self) -> Result<Vec<String>, String> {
        let list = self.git(&["for-each-ref", "--format=%(refname:short)", "refs/heads"])?;
        Ok(list.lines().map(String::from).collect())
    }

    /// Newest first, of all branches.
    pub fn versions(&self) -> Result<Vec<Version>, String> {
        let list = self.git(&[
            "log",
            "--branches",
            "HEAD",
            "--topo-order",
            "--abbrev=7",
            "-n",
            "2000",
            "--decorate=full",
            "--format=%h%x1f%p%x1f%ct%x1f%D%x1f%s",
        ])?;
        Ok(list
            .lines()
            .filter_map(|line| {
                let mut f = line.splitn(5, '\u{1f}');
                Some(Version {
                    hash: f.next()?.into(),
                    parents: f.next()?.split_whitespace().map(String::from).collect(),
                    when: f.next()?.parse().ok()?,
                    branches: f
                        .next()?
                        .split(", ")
                        .filter_map(|r| r.trim_start_matches("HEAD -> ").strip_prefix("refs/heads/"))
                        .map(String::from)
                        .collect(),
                    message: f.next()?.into(),
                })
            })
            .collect())
    }

    pub fn switch(&self, branch: &str) -> Result<(), String> {
        self.clean()?;
        if !self.branches()?.iter().any(|b| b == branch) {
            return Err(format!("there is no branch “{branch}”"));
        }
        self.git(&["checkout", "-q", branch, "--"]).map(drop)
    }

    /// Opens an older version. The newest of a branch opens the branch.
    pub fn open_version(&self, hash: &str) -> Result<(), String> {
        self.clean()?;
        if hash.is_empty() || !hash.chars().all(|c| c.is_ascii_hexdigit()) {
            return Err(format!("“{hash}” is not a version"));
        }
        let tips = self.git(&["for-each-ref", "--format=%(refname:short)", "--points-at", hash, "refs/heads"])?;
        let here = self.position()?;
        let tip = tips.lines().find(|b| Some(*b) == here.branch.as_deref()).or(tips.lines().next());
        match tip {
            Some(branch) => self.git(&["checkout", "-q", branch, "--"]),
            None => self.git(&["checkout", "-q", "--detach", hash, "--"]),
        }
        .map(drop)
    }

    /// Starts a branch at the open version, and opens it.
    pub fn branch(&self, name: &str) -> Result<(), String> {
        let name = name.trim();
        if name.starts_with('-') || self.git(&["check-ref-format", "--branch", name]).is_err() {
            return Err(format!("“{name}” cannot be a branch name: use letters, numbers and -"));
        }
        if self.branches()?.iter().any(|b| b == name) {
            return Err(format!("there is already a branch “{name}”"));
        }
        self.git(&["checkout", "-q", "-b", name]).map(drop)
    }

    /// A change to an older version goes on a branch of its own, so nothing is lost.
    pub fn ensure_branch(&self) -> Result<(), String> {
        let here = self.position()?;
        if here.branch.is_some() {
            return Ok(());
        }
        let taken = self.branches()?;
        let base = format!("from-{}", here.hash);
        let free = std::iter::once(base.clone())
            .chain((2..).map(|n| format!("{base}-{n}")))
            .find(|n| !taken.contains(n))
            .unwrap_or(base);
        self.branch(&free)
    }

    /// The version that an undo goes back to, and the message of the change it takes away.
    pub fn undo_target(&self) -> Result<Option<(String, String)>, String> {
        let mut at = self.git(&["rev-parse", "HEAD"])?;
        loop {
            let body = self.git(&["log", "-1", "--format=%B", &at])?;
            if let Some(hash) = body.lines().rev().find_map(|l| l.strip_prefix(RESTORES)) {
                at = hash.trim().into();
                continue;
            }
            let Ok(parent) = self.git(&["rev-parse", "-q", "--verify", &format!("{at}^")]) else {
                return Ok(None);
            };
            return Ok(Some((parent, body.lines().next().unwrap_or_default().into())));
        }
    }

    /// Adds a commit that takes the last change away.
    pub fn undo(&self) -> Result<(), String> {
        self.clean()?;
        let (target, message) = self.undo_target()?.ok_or("there is nothing to undo")?;
        self.ensure_branch()?;
        self.git(&["checkout", "-q", &target, "--", FILE])?;
        self.commit(&format!("Undo: {message}\n\n{RESTORES}{target}"))
    }
}
