//! A project's repo on GitHub, through the person's `gh` sign-in.

use crate::spawn;
use serde::{Deserialize, Serialize};
use std::process::Command;

/// The owner's repos, newest first, each with whether it already holds a project.
const REPOS: &str = "query($endCursor: String) { viewer { login repositories(first: 100, after: $endCursor, \
    ownerAffiliations: OWNER, orderBy: {field: PUSHED_AT, direction: DESC}) { pageInfo { hasNextPage endCursor } \
    nodes { nameWithOwner url visibility isEmpty file: object(expression: \"HEAD:tierra.json\") { id } } } } }";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Holds {
    Nothing,
    Project,
    Files,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Remote {
    /// `owner/name`.
    pub name: String,
    pub url: String,
    pub public: bool,
    pub holds: Holds,
}

#[derive(Debug, Serialize)]
pub struct Account {
    pub login: String,
    pub repos: Vec<Remote>,
}

#[derive(Deserialize)]
struct Page {
    data: Data,
}

#[derive(Deserialize)]
struct Data {
    viewer: Viewer,
}

#[derive(Deserialize)]
struct Viewer {
    login: String,
    repositories: Nodes,
}

#[derive(Deserialize)]
struct Nodes {
    nodes: Vec<Node>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Node {
    name_with_owner: String,
    url: String,
    visibility: String,
    is_empty: bool,
    file: Option<serde_json::Value>,
}

/// `TIERRA_GH` names another program, for tests.
pub fn program() -> String {
    std::env::var("TIERRA_GH").ok().filter(|v| !v.is_empty()).unwrap_or_else(|| "gh".into())
}

fn gh(program: &str, args: &[&str]) -> Result<String, String> {
    let mut command: Command = spawn::command(program);
    let out = command
        .args(args)
        .env("GH_PROMPT_DISABLED", "1")
        .output()
        .map_err(|e| format!("GitHub needs the gh program, signed in with “gh auth login”. It could not run: {e}"))?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).trim().into());
    }
    Err(format!("GitHub: {}", String::from_utf8_lossy(&out.stderr).trim()))
}

pub fn account(program: &str) -> Result<Account, String> {
    let text = gh(program, &["api", "graphql", "--paginate", "-f", &format!("query={REPOS}")])?;
    let mut account = Account { login: String::new(), repos: Vec::new() };
    for page in serde_json::Deserializer::from_str(&text).into_iter::<Page>() {
        let viewer = page.map_err(|e| format!("GitHub’s answer could not be read: {e}"))?.data.viewer;
        account.login = viewer.login;
        account.repos.extend(viewer.repositories.nodes.into_iter().map(|n| Remote {
            name: n.name_with_owner,
            url: n.url,
            public: n.visibility == "PUBLIC",
            holds: match (n.is_empty, n.file) {
                (true, _) => Holds::Nothing,
                (false, Some(_)) => Holds::Project,
                (false, None) => Holds::Files,
            },
        }));
    }
    Ok(account)
}

/// Makes an empty repo and returns its address.
pub fn create(program: &str, name: &str, public: bool) -> Result<String, String> {
    let plain = |c: char| c.is_ascii_alphanumeric() || "-_.".contains(c);
    if name.is_empty() || name.starts_with(['-', '.']) || !name.chars().all(plain) {
        return Err(format!("“{name}” cannot be a repo name: use letters, numbers, - _ and ."));
    }
    let visibility = if public { "--public" } else { "--private" };
    let printed = gh(program, &["repo", "create", name, visibility])?;
    printed.lines().last().map(str::to_string).ok_or("GitHub did not say where the repo is".into())
}

pub fn set_visibility(program: &str, name: &str, public: bool) -> Result<(), String> {
    let visibility = if public { "public" } else { "private" };
    let args = ["repo", "edit", name, "--visibility", visibility, "--accept-visibility-change-consequences"];
    gh(program, &args).map(drop)
}

/// The private repo that settings sync offers to make, or the one already there.
pub fn settings_repo(program: &str) -> Result<String, String> {
    const NAME: &str = "tierra-settings";
    create(program, NAME, false).or_else(|why| {
        if !why.contains("already exists") {
            return Err(why);
        }
        Ok(format!("https://github.com/{}/{NAME}", gh(program, &["api", "user", "--jq", ".login"])?))
    })
}

/// `PUBLIC`, `PRIVATE` or `INTERNAL`. None when GitHub cannot tell.
pub fn visibility(program: &str, address: &str) -> Option<String> {
    gh(program, &["repo", "view", address, "--json", "visibility", "--jq", ".visibility"]).ok()
}
