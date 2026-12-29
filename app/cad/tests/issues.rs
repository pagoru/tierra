//! Files issues against a local repository that stands in for GitHub.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tierra_cad::issues::{Draft, Edit, Issues};

fn git(dir: &Path, args: &[&str]) -> String {
    let out = Command::new("git").arg("-C").arg(dir).args(args).output().unwrap();
    assert!(out.status.success(), "git {args:?}: {}", String::from_utf8_lossy(&out.stderr));
    String::from_utf8_lossy(&out.stdout).trim_end().into()
}

/// A bare repository with an `issues` branch that has one issue.
fn remote(root: &Path) -> PathBuf {
    let (seed, remote) = (root.join("seed"), root.join("remote.git"));
    fs::create_dir_all(seed.join("open")).unwrap();
    git(&seed, &["init", "-q", "-b", "issues"]);
    git(&seed, &["config", "user.name", "Test"]);
    git(&seed, &["config", "user.email", "test@localhost"]);
    fs::write(seed.join("INDEX.md"), "# Index\n\nNext id: 0005\n\n| Id | Type |\n| --- | --- |\n| 0004 | feature |\n").unwrap();
    fs::write(seed.join("open/0004-sketcher.md"), "---\nid: \"0004\"\nsummary: Sketcher\n---\n").unwrap();
    git(&seed, &["add", "."]);
    git(&seed, &["commit", "-q", "-m", "Start"]);
    git(root, &["clone", "-q", "--bare", "seed", "remote.git"]);
    remote
}

fn draft(summary: &str) -> Draft {
    let text = String::from;
    Draft {
        kind: text("bug"),
        priority: text("p1"),
        area: text("cad"),
        summary: text(summary),
        description: text("It skips one."),
        steps: text(""),
        expected: text(""),
        actual: text(""),
        place: text("History bar › Roll back"),
        tab: text("Design"),
        project: text("Stand"),
    }
}

fn empty(name: &str) -> PathBuf {
    let root = std::env::temp_dir().join(format!("tierra-issues-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    fs::create_dir_all(&root).unwrap();
    root
}

#[test]
fn files_with_the_next_number() {
    let root = empty("next");
    let remote = remote(&root);
    let at = |name: &str| Issues::at(root.join(name), remote.to_string_lossy().into());
    let (one, other) = (at("one"), at("other"));
    assert_eq!(one.board(true).unwrap().issues.len(), 1);
    assert_eq!(other.board(true).unwrap().issues.len(), 1);

    let filed = one.create(&draft("Roll back: skips | a change"), "v1", "Linux").unwrap();
    assert_eq!(filed.id.as_deref(), Some("0005"));
    assert_eq!(filed.path, "open/0005-roll-back-skips-a-change.md");
    // The other one has not seen that yet.
    assert_eq!(other.create(&draft("Second"), "v1", "Linux").unwrap().id.as_deref(), Some("0006"));

    let text = git(&remote, &["show", &format!("issues:{}", filed.path)]);
    for part in [
        "id: \"0005\"",
        "summary: \"Roll back: skips | a change\"",
        "- Place: History bar › Roll back",
        "## Steps to reproduce\n\nn/a",
    ] {
        assert!(text.contains(part), "{part} is missing in {text}");
    }
    let index = git(&remote, &["show", "issues:INDEX.md"]);
    assert!(index.contains("Next id: 0007"), "{index}");
    assert!(
        index.ends_with(
            "| 0005 | bug | open | p1 | cad | Roll back: skips \\| a change |\n| 0006 | bug | open | p1 | cad | Second |"
        ),
        "{index}"
    );
    assert_eq!(one.board(true).unwrap().issues.len(), 3);
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn waits_until_the_repository_is_there() {
    let root = empty("waits");
    let remote = remote(&root);
    let issues = Issues::at(root.join("data"), remote.to_string_lossy().into());
    assert_eq!(issues.board(false).unwrap().fetched, None);
    let fetched = issues.board(true).unwrap().fetched;
    assert!(fetched.is_some());
    let away = root.join("away.git");
    fs::rename(&remote, &away).unwrap();

    let filed = issues.create(&draft("Offline"), "v1", "Linux").unwrap();
    assert_eq!(filed.id, None);
    let board = issues.board(true).unwrap();
    assert!(board.offline.is_some());
    // The time stays that of the last fetch that worked.
    assert_eq!(board.fetched, fetched);
    assert_eq!((board.waiting.len(), board.issues.len()), (1, 1));

    fs::rename(&away, &remote).unwrap();
    let board = issues.board(true).unwrap();
    assert_eq!((board.offline, board.waiting.len(), board.issues.len()), (None, 0, 2));
    assert!(git(&remote, &["show", "issues:open/0005-offline.md"]).contains("summary: Offline"));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn edits_closes_and_reopens() {
    let root = empty("edit");
    let remote = remote(&root);
    let issues = Issues::at(root.join("data"), remote.to_string_lossy().into());
    let filed = issues.create(&draft("Old"), "v1", "Linux").unwrap();
    let text_of = |path: &str| issues.board(true).unwrap().issues.into_iter().find(|f| f.path == path).unwrap().text;
    let edit = |path: &str, base: &str, status: &str| Edit {
        path: path.into(),
        base: base.into(),
        kind: "bug".into(),
        status: status.into(),
        priority: "p0".into(),
        area: "app".into(),
        summary: "New".into(),
        resolution: "PR #9".into(),
        description: "Better\n## not a section".into(),
        steps: "".into(),
        expected: "It works".into(),
        actual: "".into(),
    };
    let first = text_of(&filed.path);

    let done = issues.update(&edit(&filed.path, &first, "done")).unwrap();
    assert_eq!(done.path, "closed/0005-old.md");
    let text = text_of(&done.path);
    for part in [
        "summary: New",
        "status: done",
        "resolution: \"PR #9\"",
        "Better\n### not a section",
        "## Expected\n\nIt works",
        "- Place: ",
    ] {
        assert!(text.contains(part), "{part} is missing in {text}");
    }
    assert_eq!(issues.board(true).unwrap().issues.len(), 2);
    assert!(git(&remote, &["show", "issues:INDEX.md"]).contains("| 0005 | bug | done | p0 | app | New |"));
    // What was edited is no longer there.
    assert!(issues.update(&edit(&filed.path, &first, "open")).is_err());

    let back = issues.update(&edit(&done.path, &text, "open")).unwrap();
    assert_eq!(back.path, "open/0005-old.md");
    assert!(text_of(&back.path).contains("resolution: \"\""));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn keeps_pasted_pictures_as_files() {
    let root = empty("pictures");
    let remote = remote(&root);
    let issues = Issues::at(root.join("data"), remote.to_string_lossy().into());
    let picture = |data: &str| format!("![](data:image/png;base64,{data})");
    let pictured = Draft { description: format!("Look\n\n{}\n\n{}", picture("b25l"), picture("dHdv")), ..draft("Seen") };
    let filed = issues.create(&pictured, "v1", "Linux").unwrap();
    let files = || git(&remote, &["ls-tree", "-r", "--name-only", "issues", "images"]);
    assert_eq!(files(), "images/0005-1.png\nimages/0005-2.png");
    assert_eq!(git(&remote, &["show", "issues:images/0005-2.png"]), "two");
    let text = git(&remote, &["show", &format!("issues:{}", filed.path)]);
    assert!(text.contains("Look\n\n![](../images/0005-1.png)\n\n![](../images/0005-2.png)"), "{text}");
    assert_eq!(issues.image("../images/0005-1.png").unwrap(), "data:image/png;base64,b25l");
    assert!(issues.image("../images/../INDEX.md").is_err());

    // One removed, one added.
    let base = issues.board(true).unwrap().issues.into_iter().find(|f| f.path == filed.path).unwrap().text;
    let edit = Edit {
        path: filed.path.clone(),
        base,
        kind: "bug".into(),
        status: "open".into(),
        priority: "p1".into(),
        area: "cad".into(),
        summary: "Seen".into(),
        resolution: "".into(),
        description: format!("Look\n\n![](../images/0005-2.png)\n\n{}", picture("dGhyZWU=")),
        steps: "".into(),
        expected: "".into(),
        actual: "".into(),
    };
    issues.update(&edit).unwrap();
    assert_eq!(files(), "images/0005-2.png\nimages/0005-3.png");
    fs::remove_dir_all(root).unwrap();
}
