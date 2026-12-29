//! A project's git repo: each change is a commit. Runs the `git` command, like Brisa.

use crate::model::Document;
use crate::spawn;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const FILE: &str = "tierra.json";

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
    pub tags: Vec<String>,
}

/// A version that someone named: a git tag.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub name: String,
    pub hash: String,
}

/// A commit on the way to the open version.
#[derive(Clone, Debug)]
pub struct Commit {
    pub hash: String,
    pub when: i64,
    /// All of it. The first line is what the window shows.
    pub message: String,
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

    pub(crate) fn git(&self, args: &[&str]) -> Result<String, String> {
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
            // An address is never a command to run.
            .env("GIT_ALLOW_PROTOCOL", "https:ssh:file")
            .env("LC_ALL", "C")
            .output()
            .map_err(|e| format!("git could not run: {e}"))?;
        if out.status.success() {
            return Ok(String::from_utf8_lossy(&out.stdout).trim_end().into());
        }
        let why = String::from_utf8_lossy(&out.stderr);
        Err(format!("git: {}", why.trim()))
    }

    /// Where changes are sent, if anywhere.
    pub fn origin(&self) -> Option<String> {
        self.git(&["config", "--get", "remote.origin.url"]).ok().filter(|url| !url.is_empty())
    }

    pub fn set_origin(&self, url: Option<&str>) -> Result<(), String> {
        if self.origin().is_some() {
            self.git(&["remote", "remove", "origin"])?;
        }
        match url {
            Some(url) => self.git(&["remote", "add", "--", "origin", url]).map(drop),
            None => Ok(()),
        }
    }

    /// Whether a branch has changes that the remote does not have.
    pub fn unsent(&self) -> bool {
        self.origin().is_some()
            && self.git(&["rev-list", "-n", "1", "--branches", "--not", "--remotes=origin"]).is_ok_and(|l| !l.is_empty())
    }

    /// All branches and named versions. Nothing on the remote is overwritten.
    pub fn push(&self) -> Result<(), String> {
        static ONE: Mutex<()> = Mutex::new(());
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        self.signed(&["push", "-q", "origin", "refs/heads/*:refs/heads/*", "refs/tags/*:refs/tags/*"]).map(drop)
    }

    /// A copy of the repo at `url`, into an empty folder, with all its branches.
    pub fn clone_from(&self, url: &str) -> Result<(), String> {
        self.signed(&["clone", "-q", "--", url, "."])?;
        let remote = self.git(&["for-each-ref", "--format=%(refname:lstrip=3)", "refs/remotes/origin"])?;
        let local = self.branches()?;
        for name in remote.lines().filter(|n| *n != "HEAD" && !local.iter().any(|l| l == n)) {
            self.git(&["branch", "-q", name, &format!("origin/{name}")])?;
        }
        // The remote may name a default branch that it does not have.
        if self.position().is_err() && self.branches()?.iter().any(|b| b == "main") {
            self.git(&["checkout", "-q", "main", "--"])?;
        }
        Ok(())
    }

    /// With `gh` as one more way to sign in to GitHub.
    pub(crate) fn signed(&self, args: &[&str]) -> Result<String, String> {
        let helper = format!("credential.https://github.com.helper=!{} auth git-credential", crate::github::program());
        self.git(&[&["-c", &helper], args].concat())
    }

    pub fn init(&self, message: &str) -> Result<(), String> {
        self.create()?;
        self.commit(message)
    }

    /// An empty repo, with no commit yet.
    pub fn create(&self) -> Result<(), String> {
        self.git(&["init", "-q", "-b", "main"]).map(drop)
    }

    /// Commits the recipe only: other files that someone put in the folder are left alone.
    pub fn commit(&self, message: &str) -> Result<(), String> {
        self.commit_files(&[FILE, ".gitignore"], message)
    }

    /// The recipe together with the scripts that made the change.
    pub fn commit_with(&self, message: &str, folder: &str) -> Result<(), String> {
        // A shared tool changes a project that may have no scripts, and git refuses a path that is not there.
        if !self.dir.join(folder).exists() && !self.tracks(folder) {
            return self.commit(message);
        }
        self.commit_files(&[FILE, ".gitignore", folder], message)
    }

    /// The same, for a repo that keeps other files.
    pub fn commit_files(&self, files: &[&str], message: &str) -> Result<(), String> {
        self.git(&[&["add", "--"], files].concat())?;
        if self.git(&[&["diff", "--cached", "--quiet", "--"], files].concat()).is_ok() {
            return Ok(());
        }
        // Git refuses to commit without a name. Only then, use Tierra's.
        let known = self.git(&["var", "GIT_COMMITTER_IDENT"]).is_ok() && self.git(&["config", "user.email"]).is_ok();
        let mut args = if known { vec![] } else { vec!["-c", "user.name=Tierra", "-c", "user.email=tierra@localhost"] };
        args.extend(["commit", "-q", "-m", message, "--"]);
        args.extend(files);
        self.git(&args).map(drop)
    }

    /// Commits what was added, as a change made at `date` (`--date=…`).
    pub(crate) fn commit_dated(&self, file: &str, date: &str) -> Result<(), String> {
        if self.git(&["diff", "--cached", "--quiet", "--", file]).is_ok() {
            return Ok(());
        }
        let known = self.git(&["var", "GIT_COMMITTER_IDENT"]).is_ok() && self.git(&["config", "user.email"]).is_ok();
        let mut args = if known { vec![] } else { vec!["-c", "user.name=Tierra", "-c", "user.email=tierra@localhost"] };
        args.extend(["commit", "-q", date, "-m", "Sync", "--", file]);
        self.git(&args).map(drop)
    }

    /// Gets what the remote has, without changing anything here.
    pub fn fetch(&self) -> Result<(), String> {
        self.signed(&["fetch", "-q", "--prune", "origin"])?;
        // A version name that means something else there keeps its meaning here.
        let _ = self.signed(&["fetch", "-q", "origin", "refs/tags/*:refs/tags/*"]);
        Ok(())
    }

    /// Brings the fetched changes into the branches. A branch that changed on both sides becomes the
    /// remote's, and what was here stays as a branch named after this computer: its name is returned.
    pub fn take(&self, computer: &str) -> Result<Vec<String>, String> {
        let list = self.git(&["for-each-ref", "--format=%(refname:lstrip=3)", "refs/remotes/origin"])?;
        let local = self.branches()?;
        let mut kept = Vec::new();
        for name in list.lines().filter(|n| *n != "HEAD") {
            let (here, there) = (format!("refs/heads/{name}"), format!("refs/remotes/origin/{name}"));
            if !local.iter().any(|l| l == name) {
                self.git(&["branch", "-q", name, &there])?;
                continue;
            }
            let inside = |a: &str, b: &str| self.git(&["merge-base", "--is-ancestor", a, b]).is_ok();
            if inside(&there, &here) {
                continue;
            }
            let open = self.position()?.branch.as_deref() == Some(name);
            if open && self.dirty()? {
                continue;
            }
            if !inside(&here, &there) {
                let other = self.free(computer)?;
                self.git(&["branch", "-q", &other, &here])?;
                kept.push(other);
            }
            if open {
                self.git(&["reset", "-q", "--keep", &there])?;
            } else {
                self.git(&["branch", "-q", "-f", name, &there])?;
            }
        }
        Ok(kept)
    }

    pub fn tracks(&self, file: &str) -> bool {
        self.git(&["ls-files", "--error-unmatch", "--", file]).is_ok()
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
            // Not `--short`: that adds `heads/` when a tag has the same name.
            branch: self.git(&["symbolic-ref", "-q", "HEAD"]).ok().and_then(|r| Some(r.strip_prefix("refs/heads/")?.into())),
        })
    }

    pub fn branches(&self) -> Result<Vec<String>, String> {
        let list = self.git(&["for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads"])?;
        Ok(list.lines().map(String::from).collect())
    }

    /// Newest first.
    pub fn tags(&self) -> Result<Vec<Tag>, String> {
        // The second hash is the commit of a tag that has a message of its own, made outside Tierra.
        let format = "--format=%(objectname:short=7) %(*objectname:short=7) %(refname:lstrip=2)";
        let list = self.git(&["for-each-ref", "--sort=-version:refname", "--sort=-creatordate", format, "refs/tags"])?;
        Ok(list
            .lines()
            .filter_map(|line| {
                let mut f = line.splitn(3, ' ');
                let (own, target, name) = (f.next()?, f.next()?, f.next()?);
                Some(Tag { name: name.into(), hash: if target.is_empty() { own } else { target }.into() })
            })
            .collect())
    }

    /// Names the open version.
    pub fn tag(&self, name: &str) -> Result<(), String> {
        self.tag_at(name, "HEAD")
    }

    pub fn tag_at(&self, name: &str, hash: &str) -> Result<(), String> {
        if hash != "HEAD" {
            plain(hash)?;
        }
        let name = name.trim();
        if name.starts_with('-') || self.git(&["check-ref-format", &format!("refs/tags/{name}")]).is_err() {
            return Err(format!("“{name}” cannot be a version name: use letters, numbers, dots and -"));
        }
        if self.tags()?.iter().any(|t| t.name == name) {
            return Err(format!("there is already a version “{name}”"));
        }
        self.git(&["tag", "--no-sign", name, hash]).map(drop)
    }

    /// From the first change to the open version.
    pub fn chain(&self) -> Result<Vec<Commit>, String> {
        let list =
            self.git(&["log", "--first-parent", "--abbrev=7", "-n", "2000", "--format=%h%x1f%ct%x1f%B%x1e", "HEAD", "--"])?;
        let read = |entry: &str| {
            let mut f = entry.trim_start().splitn(3, '\u{1f}');
            Some(Commit { hash: f.next()?.into(), when: f.next()?.parse().ok()?, message: f.next()?.trim_end().into() })
        };
        Ok(list.split('\u{1e}').rev().filter_map(read).collect())
    }

    /// The recipe as it was in each of these commits.
    pub fn documents(&self, hashes: &[&str]) -> Result<Vec<Document>, String> {
        if hashes.is_empty() {
            return Ok(Vec::new());
        }
        let files: Vec<String> = hashes.iter().map(|h| format!("{h}:{FILE}")).collect();
        let mut args = vec!["show", "--no-textconv"];
        args.extend(files.iter().map(String::as_str));
        let text = self.git(&args)?;
        let read = serde_json::Deserializer::from_str(&text).into_iter().collect::<Result<Vec<_>, _>>();
        read.map_err(|e| format!("an older {FILE} has a mistake: {e}"))
    }

    /// Newest first, of all branches.
    pub fn versions(&self) -> Result<Vec<Version>, String> {
        let list = self.git(&[
            "log",
            "--branches",
            "--tags",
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
                let (hash, parents, when, refs) = (f.next()?, f.next()?, f.next()?, f.next()?);
                let named = |kind: &str| {
                    let name = |r: &str| Some(r.trim_start_matches("HEAD -> ").strip_prefix(kind)?.to_string());
                    refs.split(", ").filter_map(name).collect()
                };
                Some(Version {
                    hash: hash.into(),
                    parents: parents.split_whitespace().map(String::from).collect(),
                    when: when.parse().ok()?,
                    branches: named("refs/heads/"),
                    tags: named("tag: refs/tags/"),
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
        plain(hash)?;
        let tips = self.git(&["for-each-ref", "--format=%(refname:lstrip=2)", "--points-at", hash, "refs/heads"])?;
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
        let name = self.tags()?.into_iter().find(|t| t.hash == here.hash).map_or(here.hash, |t| t.name);
        self.branch(&self.free(&name)?)
    }

    /// Starts a branch at a named version, and opens it.
    pub fn branch_from(&self, tag: &str) -> Result<(), String> {
        self.clean()?;
        let tag = self.tags()?.into_iter().find(|t| t.name == tag).ok_or(format!("there is no version “{tag}”"))?;
        self.git(&["checkout", "-q", "-b", &self.free(&tag.name)?, &tag.hash, "--"]).map(drop)
    }

    /// Starts a branch at any change, and opens it. Without a name, it is named after that change.
    pub fn branch_at(&self, hash: &str, name: &str) -> Result<(), String> {
        self.clean()?;
        plain(hash)?;
        let name = name.trim();
        if name.is_empty() {
            let from = self.tags()?.into_iter().find(|t| t.hash == hash).map_or(hash.into(), |t| t.name);
            let free = self.free(&from)?;
            return self.git(&["checkout", "-q", "-b", &free, hash, "--"]).map(drop);
        }
        if name.starts_with('-') || self.git(&["check-ref-format", "--branch", name]).is_err() {
            return Err(format!("“{name}” cannot be a branch name: use letters, numbers and -"));
        }
        if self.branches()?.iter().any(|b| b == name) {
            return Err(format!("there is already a branch “{name}”"));
        }
        self.git(&["checkout", "-q", "-b", name, hash, "--"]).map(drop)
    }

    /// The first line of a change's message.
    pub fn title(&self, hash: &str) -> Result<String, String> {
        plain(hash)?;
        self.git(&["log", "-n", "1", "--format=%s", hash, "--"])
    }

    /// A branch name that is not taken.
    fn free(&self, from: &str) -> Result<String, String> {
        let taken = self.branches()?;
        let base = format!("from-{from}");
        let free = std::iter::once(base.clone())
            .chain((2..).map(|n| format!("{base}-{n}")))
            .find(|n| !taken.contains(n))
            .unwrap_or(base);
        Ok(free)
    }
}

/// A hash and nothing else, so that it cannot be read as an option of git.
pub fn plain(hash: &str) -> Result<(), String> {
    let ok = !hash.is_empty() && hash.chars().all(|c| c.is_ascii_hexdigit());
    if ok { Ok(()) } else { Err(format!("“{hash}” is not a version")) }
}
