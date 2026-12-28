//! Tierra's own issues: Markdown files on the `issues` branch of its repository, in Brisa's format.
//! A bare copy of that branch is kept here. A new issue is committed on top of it and pushed, with
//! nothing checked out. One that cannot be sent waits as a file.

use crate::spawn;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::{SystemTime, UNIX_EPOCH};

const BRANCH: &str = "issues";
const TRACKED: &str = "refs/remotes/origin/issues";
const REPOSITORY: &str = "pagoru/tierra";
/// How often a push is tried again when someone else pushed first.
const TRIES: usize = 5;

pub struct Issues {
    /// Holds `copy.git`, the waiting issues and the temporary index.
    data: PathBuf,
    remote: String,
}

#[derive(Debug, Serialize)]
pub struct File {
    pub path: String,
    pub text: String,
}

#[derive(Debug, Serialize)]
pub struct Board {
    pub repository: String,
    pub issues: Vec<File>,
    /// Filed but not sent yet. `path` is the name it waits under.
    pub waiting: Vec<File>,
    /// Why the repository could not be read, when it was asked.
    pub offline: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Draft {
    pub kind: String,
    pub priority: String,
    pub area: String,
    pub summary: String,
    pub description: String,
    pub steps: String,
    pub expected: String,
    pub actual: String,
    /// Where in the window, as pointed at.
    pub place: String,
    pub tab: String,
    pub project: String,
}

#[derive(Debug, Serialize)]
pub struct Filed {
    /// The file on the branch, or the name it waits under.
    pub path: String,
    /// None while it waits.
    pub id: Option<String>,
}

impl Issues {
    pub fn at(data: PathBuf, remote: String) -> Self {
        Self { data, remote }
    }

    /// `TIERRA_ISSUES` for the folder and `TIERRA_ISSUES_REMOTE` for the repository. Otherwise the
    /// repository that this Tierra was installed from.
    pub fn find() -> Result<Self, String> {
        let set = |name| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
        let home = set("HOME").ok_or("there is no home folder")?;
        let data = set("TIERRA_ISSUES").unwrap_or_else(|| home.join(".local/share/tierra-issues"));
        let remote = std::env::var("TIERRA_ISSUES_REMOTE").ok().filter(|v| !v.is_empty()).unwrap_or_else(|| {
            let installed = fs::read_to_string(home.join(".local/share/tierra/repository")).unwrap_or_default();
            let name = Some(installed.trim()).filter(|n| !n.is_empty()).unwrap_or(REPOSITORY);
            format!("https://github.com/{name}.git")
        });
        Ok(Self::at(data, remote))
    }

    /// The last read copy, or with `fetch` the repository itself. What waited is sent then.
    pub fn board(&self, fetch: bool) -> Result<Board, String> {
        self.prepare()?;
        let mut offline = None;
        if fetch {
            match self.fetch() {
                Ok(()) => offline = self.send_waiting().err(),
                Err(why) => offline = Some(why),
            }
        }
        let mut issues = Vec::new();
        if self.has_copy() {
            for path in self.git(&["ls-tree", "-r", "--name-only", TRACKED, "--", "open", "closed"], None)?.lines() {
                if path.ends_with(".md") {
                    let text = self.git(&["show", &format!("{TRACKED}:{path}")], None)?;
                    issues.push(File { path: path.into(), text });
                }
            }
        }
        let repository = self.remote.trim_end_matches(".git").trim_end_matches('/');
        let repository = repository.strip_prefix("https://github.com/").unwrap_or(repository).into();
        Ok(Board { repository, issues, waiting: self.waiting(), offline })
    }

    /// Sends a new issue, or keeps it until the repository can be reached.
    pub fn create(&self, draft: &Draft, version: &str, system: &str) -> Result<Filed, String> {
        if draft.summary.trim().is_empty() {
            return Err("An issue needs a summary".into());
        }
        self.prepare()?;
        let text = write(draft, version, system, &today());
        match self.fetch().and_then(|()| self.push(&text)) {
            Ok((id, path)) => Ok(Filed { path, id: Some(id) }),
            Err(_) => {
                let folder = self.data.join("waiting");
                fs::create_dir_all(&folder).map_err(|e| format!("The issue could not be kept: {e}"))?;
                let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
                let name = format!("{stamp}.md");
                fs::write(folder.join(&name), text).map_err(|e| format!("The issue could not be kept: {e}"))?;
                Ok(Filed { path: name, id: None })
            }
        }
    }

    fn waiting(&self) -> Vec<File> {
        let Ok(entries) = fs::read_dir(self.data.join("waiting")) else { return Vec::new() };
        let mut files: Vec<File> = entries
            .flatten()
            .filter_map(|e| {
                let path = e.file_name().to_string_lossy().into_owned();
                Some(File { text: fs::read_to_string(e.path()).ok()?, path })
            })
            .filter(|f| f.path.ends_with(".md"))
            .collect();
        files.sort_by(|a, b| a.path.cmp(&b.path));
        files
    }

    fn send_waiting(&self) -> Result<(), String> {
        for file in self.waiting() {
            self.push(&file.text)?;
            let sent = self.data.join("waiting").join(&file.path);
            fs::remove_file(sent).map_err(|e| format!("A sent issue could not be removed: {e}"))?;
        }
        Ok(())
    }

    fn copy(&self) -> PathBuf {
        self.data.join("copy.git")
    }

    fn prepare(&self) -> Result<(), String> {
        if self.copy().join("HEAD").exists() {
            return Ok(());
        }
        fs::create_dir_all(self.copy()).map_err(|e| format!("{} could not be made: {e}", self.data.display()))?;
        self.git(&["init", "-q", "--bare"], None).map(drop)
    }

    fn has_copy(&self) -> bool {
        self.git(&["rev-parse", "-q", "--verify", TRACKED], None).is_ok()
    }

    fn fetch(&self) -> Result<(), String> {
        let spec = format!("+refs/heads/{BRANCH}:{TRACKED}");
        self.git(&["fetch", "-q", "--no-tags", &self.remote, &spec], None).map(drop)
    }

    /// Commits the issue with the next number and pushes it. Takes the next one if the number went
    /// to someone else meanwhile.
    fn push(&self, text: &str) -> Result<(String, String), String> {
        let mut last = String::new();
        for _ in 0..TRIES {
            let base = self.git(&["rev-parse", TRACKED], None)?;
            let index = self.git(&["show", &format!("{base}:INDEX.md")], None).unwrap_or_default();
            let names = self.git(&["ls-tree", "-r", "--name-only", &base, "--", "open", "closed"], None)?;
            let number = next_number(&index, &names);
            let id = format!("{number:04}");
            let summary = field(text, "summary");
            let path = format!("open/{id}-{}.md", slug(&summary));
            let issue = text.replacen("id: \"\"", &format!("id: \"{id}\""), 1);
            let row = format!(
                "| {id} | {} | open | {} | {} | {} |",
                field(text, "type"),
                field(text, "priority"),
                field(text, "area"),
                summary.replace('|', "\\|")
            );

            self.git(&["read-tree", &base], None)?;
            for (name, content) in [(path.as_str(), issue), ("INDEX.md", with_row(&index, &row, number + 1))] {
                let blob = self.git(&["hash-object", "-w", "--stdin"], Some(&content))?;
                self.git(&["update-index", "--add", "--cacheinfo", &format!("100644,{blob},{name}")], None)?;
            }
            let tree = self.git(&["write-tree"], None)?;
            let message = format!("File {id}: {summary}");
            let commit = self.commit(&tree, &base, &message)?;
            match self.git(&["push", "-q", &self.remote, &format!("{commit}:refs/heads/{BRANCH}")], None) {
                Ok(_) => {
                    self.git(&["update-ref", TRACKED, &commit], None)?;
                    return Ok((id, path));
                }
                Err(why) => {
                    last = why;
                    self.fetch()?;
                    // Nobody else pushed, so trying again would not help.
                    if self.git(&["rev-parse", TRACKED], None)? == base {
                        break;
                    }
                }
            }
        }
        Err(last)
    }

    fn commit(&self, tree: &str, parent: &str, message: &str) -> Result<String, String> {
        // Git refuses to commit without a name. Only then, use Tierra's.
        let known = self.git(&["var", "GIT_COMMITTER_IDENT"], None).is_ok() && self.git(&["config", "user.email"], None).is_ok();
        let mut args = if known { vec![] } else { vec!["-c", "user.name=Tierra", "-c", "user.email=tierra@localhost"] };
        args.extend(["commit-tree", tree, "-p", parent, "-m", message]);
        self.git(&args, None)
    }

    fn git(&self, args: &[&str], input: Option<&str>) -> Result<String, String> {
        let mut command = spawn::command("git");
        command
            .arg("--git-dir")
            .arg(self.copy())
            // The repository is private: besides the person's own helpers, the sign-in of gh counts.
            .args(["-c", "credential.https://github.com.helper=!gh auth git-credential"])
            .args(["-c", "http.lowSpeedLimit=1", "-c", "http.lowSpeedTime=20"])
            .args(args)
            .env("GIT_INDEX_FILE", self.data.join("index"))
            .env_remove("GIT_DIR")
            .env_remove("GIT_WORK_TREE")
            .env("GIT_TERMINAL_PROMPT", "0")
            .env("LC_ALL", "C")
            .stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() })
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        let failed = |e: std::io::Error| format!("git could not run: {e}");
        let mut child = command.spawn().map_err(failed)?;
        if let (Some(mut pipe), Some(input)) = (child.stdin.take(), input) {
            pipe.write_all(input.as_bytes()).map_err(failed)?;
        }
        let out = child.wait_with_output().map_err(failed)?;
        if out.status.success() {
            return Ok(String::from_utf8_lossy(&out.stdout).trim_end().into());
        }
        Err(format!("git: {}", String::from_utf8_lossy(&out.stderr).trim()))
    }
}

/// One more than the highest in use, and not below the index's "Next id".
fn next_number(index: &str, names: &str) -> u32 {
    let used = names.lines().filter_map(|n| n.split('/').next_back()?.split('-').next()?.parse::<u32>().ok()).max();
    let said = index.lines().find_map(|l| l.strip_prefix("Next id:")?.trim().parse::<u32>().ok());
    used.map_or(1, |n| n + 1).max(said.unwrap_or(1))
}

fn with_row(index: &str, row: &str, next: u32) -> String {
    let mut lines: Vec<String> =
        index.lines().map(|l| if l.starts_with("Next id:") { format!("Next id: {next:04}") } else { l.into() }).collect();
    // After the last row of the table.
    let at = lines.iter().rposition(|l| l.starts_with('|')).map_or(lines.len(), |i| i + 1);
    lines.insert(at, row.into());
    lines.join("\n") + "\n"
}

/// The value of a front matter line, without quotes and without the template's note.
fn field(text: &str, name: &str) -> String {
    let value = text.lines().find_map(|l| l.strip_prefix(name)?.strip_prefix(':')).unwrap_or_default().trim();
    serde_json::from_str::<String>(value).unwrap_or_else(|_| value.into())
}

/// Quoted only where YAML would read the bare text as something else, as Brisa does.
fn quoted(value: &str) -> String {
    let starts = value.starts_with(|c: char| c.is_ascii_digit() || "\"'#&*!|>%@`{[?-".contains(c));
    if value.is_empty() || starts || value.contains(": ") || value.ends_with(':') || value.contains(" #") {
        serde_json::Value::from(value).to_string()
    } else {
        value.into()
    }
}

fn slug(summary: &str) -> String {
    let words = summary.to_lowercase();
    let words = words.split(|c: char| !c.is_ascii_alphanumeric()).filter(|w| !w.is_empty());
    let mut slug = words.collect::<Vec<_>>().join("-");
    slug.truncate(48);
    let slug = slug.trim_end_matches('-');
    if slug.is_empty() { "issue".into() } else { slug.into() }
}

/// The text of a new issue, after TEMPLATE.md of the branch. Its number is given when it is sent.
fn write(draft: &Draft, version: &str, system: &str, created: &str) -> String {
    // One line each, so that nothing typed can pose as another field.
    let line = |text: &str| text.split_whitespace().collect::<Vec<_>>().join(" ");
    let part = |text: &str| Some(text.trim()).filter(|t| !t.is_empty()).unwrap_or("n/a").to_string();
    let bug = draft.kind == "bug";
    let mut environment = format!("- Version / commit: {version}\n- OS and version: {system}\n- Tool versions: n/a");
    for (name, value) in [("Tab", &draft.tab), ("Project", &draft.project), ("Place", &draft.place)] {
        if !value.trim().is_empty() {
            environment += &format!("\n- {name}: {}", line(value));
        }
    }
    format!(
        "---\nid: \"\"\ntype: {}\nstatus: open\npriority: {}\narea: {}\nsummary: {}\nassignee: \"\"\nresolution: \"\"\ncreated: {created}\n---\n\n\
         ## Description\n\n{}\n\n## Steps to reproduce\n\n{}\n\n## Expected\n\n{}\n\n## Actual\n\n{}\n\n\
         ## Environment\n\n{environment}\n\n## Acceptance criteria\n\n- [ ] Works as described, with tests.\n- [ ] Docs updated.\n\n## Notes\n\nn/a\n",
        line(&draft.kind),
        line(&draft.priority),
        line(&draft.area),
        quoted(&line(&draft.summary)),
        part(&draft.description),
        part(if bug { &draft.steps } else { "" }),
        part(&draft.expected),
        part(if bug { &draft.actual } else { "" }),
    )
}

/// The date in UTC, as YYYY-MM-DD.
fn today() -> String {
    let days = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs() / 86_400;
    date(days as i64)
}

/// Days since 1970 to a date (Howard Hinnant's algorithm).
fn date(days: i64) -> String {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!("{year:04}-{month:02}-{day:02}")
}

/// The system's own name for itself, such as "Ubuntu 24.04.1 LTS".
pub fn system() -> String {
    fs::read_to_string("/etc/os-release")
        .ok()
        .and_then(|text| text.lines().find_map(|l| Some(l.strip_prefix("PRETTY_NAME=")?.trim_matches('"').into())))
        .unwrap_or_else(|| std::env::consts::OS.into())
}

#[cfg(test)]
mod tests {
    #[test]
    fn dates() {
        assert_eq!(super::date(0), "1970-01-01");
        assert_eq!(super::date(19_782), "2024-02-29");
        assert_eq!(super::date(20_453), "2025-12-31");
    }
}
