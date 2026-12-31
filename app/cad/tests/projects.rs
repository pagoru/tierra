//! Projects on disk, with real git repos in a temporary folder.

use serde_json::json;
use std::path::PathBuf;
use tierra_cad::command::Command;
use tierra_cad::github::{Holds, Remote};
use tierra_cad::project::{Details, Format, Home, Place as Kept, Snapshot};
use tierra_cad::steps::Area::{self, Assembly, Design};

struct Place(Home, PathBuf);

impl Drop for Place {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.1);
    }
}

fn place(name: &str) -> Place {
    let dir = std::env::temp_dir().join(format!("tierra-test-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    Place(Home::at(dir.clone()), dir)
}

fn command(v: serde_json::Value) -> Command {
    serde_json::from_value(v).unwrap()
}

fn plate(name: &str, w: &str) -> Command {
    command(json!({ "do": "addPart", "name": name, "material": "PETG", "color": "#e8a21c", "feature":
        { "kind": "extrude", "from": "0", "depth": "10", "shapes": [{ "kind": "rect", "x": "0", "y": "0", "w": w, "h": "20" }] } }))
}

fn run(home: &Home, at: &Snapshot, c: Command) -> Result<Snapshot, String> {
    home.run(&at.id, &at.position.hash, c)
}

/// What the rollback button does.
fn back(home: &Home, at: &Snapshot, area: Area) -> Result<Snapshot, String> {
    let steps = if area == Design { &at.design } else { &at.assembly };
    home.roll(&at.id, &at.position.hash, area, steps.back.ok_or("nothing to roll back")?)
}

fn forward(home: &Home, at: &Snapshot, area: Area) -> Result<Snapshot, String> {
    let steps = if area == Design { &at.design } else { &at.assembly };
    home.roll(&at.id, &at.position.hash, area, steps.forward.ok_or("nothing to go forward to")?)
}

fn to(part: &str, x: &str) -> Command {
    command(json!({ "do": "movePart", "part": part, "at": [x, "0", "0"] }))
}

#[test]
fn a_change_is_a_commit_and_rollback_goes_back_step_by_step() {
    let Place(home, _) = &place("undo");
    let id = home.create("Z axis", "").unwrap();
    assert_eq!(id, "z-axis");
    let a = home.open(&id).unwrap();
    assert_eq!((a.versions.len(), a.position.branch.as_deref(), a.design.back), (1, Some("main"), None));
    let b = run(home, &a, command(json!({ "do": "setVariable", "name": "width", "value": "95" }))).unwrap();
    let c = run(home, &b, plate("Carriage", "width")).unwrap();
    assert_eq!(c.versions[0].message, "Add Carriage");
    assert!((c.parts[0].volume - 19000.0).abs() < 1e-6);
    assert!((c.parts[0].mass - 24.13).abs() < 1e-9);
    let d = run(home, &c, command(json!({ "do": "setVariable", "name": "width", "value": "width + 1" })));
    assert!(d.err().unwrap().contains("depends on itself"));
    let d = run(home, &c, command(json!({ "do": "setVariable", "name": "width", "value": "100" }))).unwrap();
    assert!((d.parts[0].volume - 20000.0).abs() < 1e-6);

    let e = back(home, &d, Design).unwrap();
    assert_eq!((&e.document, e.versions[0].message.as_str()), (&c.document, "Roll back: Set width to 100"));
    let f = back(home, &e, Design).unwrap();
    assert_eq!((&f.document, f.design.done, f.design.list.len()), (&b.document, 1, 3));
    let g = forward(home, &forward(home, &f, Design).unwrap(), Design).unwrap();
    assert_eq!((&g.document, g.design.forward), (&d.document, None));
    // Any step, in one commit.
    let h = home.roll(&id, &g.position.hash, Design, 0).unwrap();
    assert_eq!((&h.document, h.versions[0].message.as_str()), (&a.document, "Roll back 3 design changes"));
    assert!(back(home, &h, Design).is_err());
    assert_eq!(home.roll(&id, &h.position.hash, Design, 3).unwrap().document, d.document);
    let h = home.open(&id).unwrap();
    assert!(home.roll(&id, &h.position.hash, Design, 4).is_err());
    assert!(home.roll(&id, &a.position.hash, Design, 1).is_err(), "the window shows another version");
    // A change after rolling back: there is no way forward, and the next rollback takes that change away.
    let i = back(home, &h, Design).unwrap();
    let j = run(home, &i, plate("Foot", "10")).unwrap();
    assert_eq!((j.design.forward, j.design.list.len()), (None, 3));
    assert_eq!(back(home, &j, Design).unwrap().document, i.document);
}

#[test]
fn design_and_assembly_roll_on_their_own() {
    let Place(home, _) = &place("areas");
    let id = home.create("Z axis", "").unwrap();
    let a = run(home, &home.open(&id).unwrap(), plate("One", "10")).unwrap();
    let b = run(home, &a, to("p1", "5")).unwrap();
    let c = run(home, &b, plate("Two", "10")).unwrap();
    let d = run(home, &c, to("p2", "7")).unwrap();
    assert_eq!((d.design.list.len(), d.assembly.list.len()), (2, 2));
    let x = |s: &Snapshot| s.document.parts.iter().map(|p| p.at[0].clone()).collect::<Vec<_>>();

    let e = home.roll(&id, &d.position.hash, Assembly, 0).unwrap();
    assert_eq!((x(&e), e.design.done, e.design.back), (vec!["0".into(), "0".into()], 2, Some(1)));
    let f = home.roll(&id, &e.position.hash, Assembly, 2).unwrap();
    assert_eq!(f.document, d.document);

    // The part is gone, so its move has no effect: the button passes over it.
    let g = back(home, &f, Design).unwrap();
    assert_eq!((x(&g), g.assembly.done, g.assembly.back), (vec!["5".into()], 2, Some(0)));
    assert!(home.roll(&id, &g.position.hash, Assembly, 1).is_err());
    // It comes back where the assembly had it.
    assert_eq!(forward(home, &g, Design).unwrap().document, d.document);

    // The same after a part is deleted.
    let h = run(home, &home.open(&id).unwrap(), command(json!({ "do": "removePart", "part": "p1" }))).unwrap();
    assert_eq!(x(&h), ["7"]);
    assert_eq!(back(home, &h, Design).unwrap().document, d.document);
}

#[test]
fn a_version_has_a_name_and_a_branch_can_start_from_it() {
    let Place(home, dir) = &place("tags");
    let id = home.create("Clip", "").unwrap();
    let a = run(home, &home.open(&id).unwrap(), plate("One", "10")).unwrap();
    let b = home.tag(&id, &a.position.hash, "v1.0").unwrap();
    assert_eq!((b.tags[0].name.as_str(), &b.tags[0].hash, &b.versions[0].tags), ("v1.0", &a.position.hash, &vec!["v1.0".into()]));
    for bad in ["v1.0", "", "-d", "a b", "a..b"] {
        assert!(home.tag(&id, &a.position.hash, bad).is_err(), "{bad}");
    }
    let c = run(home, &b, plate("Two", "10")).unwrap();
    assert!(home.tag(&id, &a.position.hash, "old").is_err());
    let d = home.branch_from(&id, "v1.0").unwrap();
    assert_eq!((d.position.branch.as_deref(), &d.document), (Some("from-v1.0"), &a.document));
    assert_eq!(home.branch_from(&id, "v1.0").unwrap().position.branch.as_deref(), Some("from-v1.0-2"));
    assert!(home.branch_from(&id, "v2").is_err());
    // A change to an open version leaves the version alone.
    run(home, &d, plate("Three", "10")).unwrap();
    run(home, &home.switch(&id, "from-v1.0").unwrap(), plate("Four", "10")).unwrap();
    let old = home.open_version(&id, &a.position.hash).unwrap();
    assert_eq!((old.position.branch.clone(), old.design.done), (None, 1));
    let e = run(home, &old, plate("Five", "10")).unwrap();
    assert_eq!(e.position.branch.as_deref(), Some("from-v1.0-3"));
    assert_eq!(e.tags[0].hash, a.position.hash);
    // A version and a branch may share a name, and tags made with git count too.
    let git = |args: &[&str]| {
        let who = ["-c", "user.name=T", "-c", "user.email=t@localhost"];
        assert!(std::process::Command::new("git").arg("-C").arg(dir.join(&id)).args(who).args(args).status().unwrap().success());
    };
    git(&["tag", "-a", "main", "-m", "Mine", &c.position.hash]);
    let f = home.switch(&id, "main").unwrap();
    assert_eq!((f.position.branch.as_deref(), &f.document), (Some("main"), &c.document));
    assert!(f.branches.contains(&"main".into()) && f.tags.iter().any(|t| t.name == "main" && t.hash == c.position.hash));
}

#[test]
fn projects_from_tierra_0_1_keep_their_history() {
    let Place(home, dir) = &place("old");
    let id = home.create("Old", "").unwrap();
    let mut at = home.open(&id).unwrap();
    let git = |args: &[&str]| {
        let who = ["-c", "user.name=T", "-c", "user.email=t@localhost"];
        let out = std::process::Command::new("git").arg("-C").arg(dir.join(&id)).args(who).args(args).output().unwrap();
        assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
        String::from_utf8(out.stdout).unwrap().trim().to_string()
    };
    for (change, message) in [(plate("One", "10"), "Add One"), (to("p1", "5"), "Move One"), (plate("Two", "10"), "Add Two")] {
        run(home, &at, change).unwrap();
        git(&["commit", "-q", "--amend", "-m", message]);
        at = home.open(&id).unwrap();
    }
    assert_eq!((at.design.list.len(), at.assembly.list.len()), (2, 1));
    // Its undo restored the whole project.
    let target = git(&["rev-parse", "HEAD^"]);
    git(&["checkout", "-q", &target, "--", "tierra.json"]);
    git(&["commit", "-q", "-m", &format!("Undo: Add Two\n\nTierra-Restores: {target}")]);
    let undone = home.open(&id).unwrap();
    assert_eq!((undone.design.list.len(), undone.assembly.list.len(), undone.design.forward), (1, 1, None));
    assert_eq!(back(home, &undone, Design).unwrap().document.parts.len(), 0);
}

#[test]
fn changing_an_older_version_starts_a_branch() {
    let Place(home, _) = &place("branches");
    let id = home.create("Clip", "").unwrap();
    let a = home.open(&id).unwrap();
    let b = run(home, &a, plate("One", "10")).unwrap();
    let old = home.open_version(&id, &a.position.hash).unwrap();
    assert_eq!((old.position.branch.clone(), old.document.parts.len()), (None, 0));
    let c = run(home, &old, plate("Two", "10")).unwrap();
    assert_eq!(c.position.branch, Some(format!("from-{}", a.position.hash)));
    assert_eq!(c.versions.len(), 3);
    let main = home.switch(&id, "main").unwrap();
    assert_eq!(main.document, b.document);
    // The newest version of a branch opens the branch.
    assert_eq!(home.open_version(&id, &c.position.hash).unwrap().position.branch, c.position.branch);
    assert_eq!(home.branch(&id, "wide-bed").unwrap().position.branch.as_deref(), Some("wide-bed"));
    for bad in ["wide-bed", "", "-x", "a b", "a..b"] {
        assert!(home.branch(&id, bad).is_err(), "{bad}");
    }
    assert!(home.open_version(&id, "--help").is_err());
}

#[test]
fn nothing_changes_when_a_command_fails() {
    let Place(home, dir) = &place("fails");
    let id = home.create("Box", "").unwrap();
    let a = run(home, &home.open(&id).unwrap(), plate("One", "10")).unwrap();
    let part = a.document.parts[0].id.clone();
    let too_big =
        json!({ "do": "addFeature", "part": part, "feature": { "kind": "fillet", "edges": "vertical", "radius": "40" } });
    assert!(run(home, &a, command(too_big)).is_err());
    assert!(run(home, &a, plate("Bad", "0")).is_err());
    let b = home.open(&id).unwrap();
    assert_eq!((b.position.hash.clone(), b.document), (a.position.hash.clone(), a.document.clone()));

    // An edit from outside is never overwritten.
    let file = dir.join(&id).join("tierra.json");
    let text = std::fs::read_to_string(&file).unwrap().replace("One", "Mine");
    std::fs::write(&file, &text).unwrap();
    assert!(run(home, &a, plate("Two", "10")).is_err());
    assert!(home.roll(&id, &a.position.hash, Design, 0).is_err());
    assert_eq!(std::fs::read_to_string(&file).unwrap(), text);
}

#[test]
fn projects_are_listed_exported_and_kept_apart() {
    let Place(home, dir) = &place("list");
    assert_eq!(home.projects().unwrap().len(), 0);
    let one = home.create("Same name", "First").unwrap();
    let two = home.create("Same name", "").unwrap();
    assert_eq!((one.as_str(), two.as_str()), ("same-name", "same-name-2"));
    std::fs::create_dir(dir.join("not-a-project")).unwrap();
    assert_eq!(home.projects().unwrap().len(), 2);
    for bad in ["../same-name", "", ".", "..", "not-a-project"] {
        assert!(home.open(bad).is_err(), "{bad}");
    }
    let a = home.open(&one).unwrap();
    assert!(home.export(&one, None, Format::Step).is_err());
    let a = run(home, &a, plate("Plate", "10")).unwrap();
    let a = run(home, &a, command(json!({ "do": "movePart", "part": "p1", "at": ["0", "0", "5"] }))).unwrap();
    for (part, format) in [(None, Format::Step), (Some("p1"), Format::Step), (Some("p1"), Format::Stl)] {
        let path = home.export(&one, part, format).unwrap();
        assert!(path.metadata().unwrap().len() > 500, "{path:?}");
    }
    // Exports are not versions.
    let b = home.open(&one).unwrap();
    assert_eq!(b.position.hash, a.position.hash);
    assert_eq!((b.exports.len(), &b.exports[0].hash), (3, &a.position.hash));
    assert!(run(home, &a, plate("Next", "10")).is_ok());
}

#[test]
fn one_variable_drives_two_parts_and_an_early_change_rebuilds_the_later_features() {
    let Place(home, _) = &place("variables");
    let id = home.create("Rods", "").unwrap();
    let set = |v: &str| command(json!({ "do": "setVariable", "name": "w", "value": v }));
    let a = run(home, &home.open(&id).unwrap(), set("30")).unwrap();
    let a = run(home, &a, plate("One", "w")).unwrap();
    let a = run(home, &a, plate("Two", "w / 2")).unwrap();
    let hole = json!({ "do": "addFeature", "part": "p2", "feature": { "kind": "hole", "x": "0", "y": "0", "diameter": "6" } });
    let a = run(home, &a, command(hole)).unwrap();
    let drilled = |w: f64| w * 20.0 * 10.0 - std::f64::consts::PI * 90.0;
    assert!((a.parts[1].volume - drilled(15.0)).abs() < 1e-6);
    let b = run(home, &a, set("40")).unwrap();
    assert!((b.parts[0].volume - 8000.0).abs() < 1e-6);
    assert!((b.parts[1].volume - drilled(20.0)).abs() < 1e-6);
}

#[test]
fn any_change_can_be_looked_at_restored_and_branched_from() {
    let Place(home, _) = &place("tree");
    let id = home.create("Box", "").unwrap();
    let a = run(home, &home.open(&id).unwrap(), plate("One", "10")).unwrap();
    let b = run(home, &a, plate("Two", "10")).unwrap();

    let (then, views) = home.look(&id, &a.position.hash).unwrap();
    assert_eq!((&then, views.len()), (&a.document, 1));
    assert_eq!(home.open(&id).unwrap().position.hash, b.position.hash, "looking changes nothing");
    assert!(home.look(&id, "--help").is_err());

    // Restoring is one new change, and what was there stays in the line.
    let c = home.restore(&id, &b.position.hash, &a.position.hash).unwrap();
    assert_eq!((&c.document, c.versions[0].message.as_str()), (&a.document, "Restore “Add One”"));
    assert_eq!((c.versions.len(), c.position.branch.as_deref()), (4, Some("main")));
    assert!(home.restore(&id, &c.position.hash, &a.position.hash).is_err(), "nothing to bring back");
    assert_eq!(back(home, &c, Design).unwrap().document, b.document);

    let d = home.branch_at(&id, &a.position.hash, "").unwrap();
    assert_eq!((d.position.branch.clone(), &d.document), (Some(format!("from-{}", a.position.hash)), &a.document));
    let e = home.branch_at(&id, &b.position.hash, "taller").unwrap();
    assert_eq!((e.position.branch.as_deref(), &e.document), (Some("taller"), &b.document));
    for bad in ["taller", "-x", "a b"] {
        assert!(home.branch_at(&id, &a.position.hash, bad).is_err(), "{bad}");
    }
}

#[test]
fn features_are_named_and_suppressed_and_variables_renamed() {
    let Place(home, _) = &place("menu");
    let id = home.create("Menu", "").unwrap();
    let a = home.open(&id).unwrap();
    let a = run(home, &a, command(json!({ "do": "setVariable", "name": "width", "value": "40" }))).unwrap();
    let a = run(home, &a, command(json!({ "do": "setVariable", "name": "widths", "value": "width * 2" }))).unwrap();
    let a = run(home, &a, plate("Plate", "width")).unwrap();
    let part = a.document.parts[0].id.clone();
    let hole = |d: &str| {
        command(json!({ "do": "addFeature", "part": part, "feature": { "kind": "hole", "x": "0", "y": "0", "diameter": d } }))
    };
    let a = run(home, &a, hole("5")).unwrap();
    let a = run(home, &a, hole("8")).unwrap();
    let full = a.parts[0].volume;

    let a = run(home, &a, command(json!({ "do": "renameFeature", "part": part, "index": 2, "name": "Big hole" }))).unwrap();
    let a = run(home, &a, command(json!({ "do": "suppress", "part": part, "index": 2, "on": true }))).unwrap();
    assert!(a.parts[0].volume > full);
    assert_eq!(a.document.format, 4);
    // Deleting an earlier feature takes the name and the state along.
    let a = run(home, &a, command(json!({ "do": "removeFeature", "part": part, "index": 1 }))).unwrap();
    assert_eq!(a.document.parts[0].names.get(&1).map(String::as_str), Some("Big hole"));
    assert!(a.document.parts[0].suppressed.contains(&1));
    let a = run(home, &a, command(json!({ "do": "rollTo", "part": part, "index": 1 }))).unwrap();
    assert!(a.document.parts[0].suppressed.is_empty());
    assert!(a.parts[0].volume < full + 1000.0);
    assert!(run(home, &a, command(json!({ "do": "suppress", "part": part, "index": 0, "on": true }))).is_err());

    let a = run(home, &a, command(json!({ "do": "renameVariable", "name": "width", "to": "w" }))).unwrap();
    assert_eq!(a.document.variables["widths"], "w * 2");
    assert!(a.parts[0].failure.is_none());
    assert!(run(home, &a, command(json!({ "do": "renameVariable", "name": "w", "to": "widths" }))).is_err());
}

#[test]
fn a_project_is_duplicated_with_its_history_and_moved_to_the_trash() {
    let Place(home, dir) = &place("copy");
    let id = home.create("Bracket", "").unwrap();
    let a = run(home, &home.open(&id).unwrap(), plate("Plate", "30")).unwrap();
    let copy = home.duplicate(&id).unwrap();
    let b = home.open(&copy).unwrap();
    assert_eq!((copy.as_str(), b.document.name.as_str()), ("bracket-copy", "Bracket copy"));
    assert_eq!(b.versions.len(), a.versions.len() + 1);
    home.delete(&copy).unwrap();
    assert!(!dir.join("bracket-copy").exists());
    assert_eq!(home.projects().unwrap().len(), 1);
}

/// A program in place of `gh`, whose repos are folders.
fn fake_gh(dir: &std::path::Path) -> String {
    use std::os::unix::fs::PermissionsExt;
    let script = r#"#!/bin/sh
case "$1 $2" in
  "repo create") git init -q --bare "$(dirname "$0")/$3.git" && echo "$(dirname "$0")/$3.git" ;;
  "api graphql") echo '{"data":{"viewer":{"login":"me","repositories":{"nodes":[{"nameWithOwner":"me/a","url":"u","visibility":"PUBLIC","isEmpty":false,"file":{"id":"1"}}]}}}}' ;;
  *) exit 1 ;;
esac
"#;
    let path = dir.join("gh");
    std::fs::write(&path, script).unwrap();
    std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
    path.to_string_lossy().into()
}

fn details(name: &str, materials: &[&str]) -> Details {
    Details { name: name.into(), description: String::new(), materials: materials.iter().map(|m| m.to_string()).collect() }
}

fn git(dir: &std::path::Path, args: &[&str]) -> String {
    let out = std::process::Command::new("git").arg("-C").arg(dir).args(args).output().unwrap();
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    String::from_utf8_lossy(&out.stdout).trim().into()
}

#[test]
fn a_project_has_a_repo_and_preferred_materials() {
    let Place(_, dir) = &place("repos");
    let home = Home::at(dir.join("home")).talking_through(fake_gh(dir));
    let new = Kept::New { name: "parts".into(), public: false };
    let id = home.create_in(&details("Wall hook", &["PETG", "PLA"]), &new).unwrap();
    let bare = dir.join("parts.git");
    assert_eq!(home.open(&id).unwrap().document.materials, ["PETG", "PLA"]);
    let card = &home.projects().unwrap()[0];
    assert_eq!((card.repo.as_deref(), card.unsent), (Some(bare.to_str().unwrap()), false));

    // A repo that holds a project is copied, with its history. An empty title is refused.
    let remote = Remote { name: "me/parts".into(), url: bare.to_string_lossy().into(), public: false, holds: Holds::Project };
    let again = Home::at(dir.join("other"));
    let copied = again.create_in(&details("Hook again", &["ABS"]), &Kept::Existing { repo: remote.clone() }).unwrap();
    let open = again.open(&copied).unwrap();
    assert_eq!((open.document.name.as_str(), open.document.materials.len(), open.versions.len() > 1), ("Hook again", 2, true));
    assert!(again.create_in(&details(" ", &[]), &Kept::Existing { repo: remote }).is_err());
    assert_eq!(again.projects().unwrap().len(), 1);

    // Settings change the document; "local only" stops sending; a copy never has the repo.
    let copy = home.duplicate(&id).unwrap();
    assert!(home.projects().unwrap().iter().all(|c| (c.id == copy) == c.repo.is_none()));
    home.configure(&id, &details("Hook", &["TPU"]), &Kept::Local).unwrap();
    let open = home.open(&id).unwrap();
    assert_eq!((open.document.name.as_str(), open.document.materials.as_slice()), ("Hook", &["TPU".to_string()][..]));
    assert!(home.projects().unwrap().iter().all(|c| c.repo.is_none()));
    assert!(home.configure(&id, &details("Hook", &["wood"]), &Kept::Keep).is_err());
    assert_eq!(home.repos().unwrap().repos[0].holds, Holds::Project);
}

#[test]
fn other_files_of_a_repo_stay_and_a_taken_repo_is_refused() {
    let Place(home, dir) = &place("files");
    let bare = dir.join("notes.git");
    let seed = dir.join("seed");
    std::fs::create_dir_all(&seed).unwrap();
    git(&seed, &["init", "-q", "-b", "main"]);
    std::fs::write(seed.join("README.md"), "Notes\n").unwrap();
    std::fs::write(seed.join(".gitignore"), "*.tmp").unwrap();
    git(&seed, &["add", "."]);
    git(&seed, &["-c", "user.name=T", "-c", "user.email=t@localhost", "commit", "-qm", "Notes"]);
    git(dir, &["clone", "-q", "--bare", "seed", "notes.git"]);
    let remote = Remote { name: "me/notes".into(), url: bare.to_string_lossy().into(), public: false, holds: Holds::Files };

    let mine = home.create("Mine", "").unwrap();
    let taken = Kept::Existing { repo: Remote { holds: Holds::Nothing, ..remote.clone() } };
    assert!(home.configure(&mine, &details("Mine", &[]), &taken).is_err());
    assert!(home.projects().unwrap()[0].repo.is_none());

    let id = home.create_in(&details("Notes", &["PLA"]), &Kept::Existing { repo: remote }).unwrap();
    assert_eq!(std::fs::read_to_string(dir.join(&id).join(".gitignore")).unwrap(), "*.tmp\n/exports/\n");
    assert_eq!(git(&bare, &["ls-tree", "--name-only", "main"]), ".gitignore\nREADME.md\ntierra.json");
}

#[test]
fn a_reference_image_is_kept_with_the_project() {
    let Place(home, dir) = &place("image");
    let id = home.create("Bracket", "").unwrap();
    let a = home.open(&id).unwrap();
    let image: tierra_cad::picture::Picture = serde_json::from_value(json!({ "name": "Drawing", "plane": "front",
        "x": 0, "y": 0, "w": 100, "ratio": 1.5, "angle": 0, "opacity": 60, "offset": 0 }))
    .unwrap();
    assert!(home.add_image(&id, &a.position.hash, image.clone(), "data:text/html;base64,aGk=").is_err());
    let b = home.add_image(&id, &a.position.hash, image, "data:image/png;base64,aGk=").unwrap();
    let kept = b.document.images[0].clone();
    assert_eq!((kept.id.as_str(), b.document.format), ("i1", 12));
    assert_eq!(home.image(&id, &kept.file).unwrap(), "data:image/png;base64,aGk=");
    assert!(home.image(&id, "images/../tierra.json").is_err());
    let tracked = std::process::Command::new("git").args(["ls-files", "images"]).current_dir(dir.join(&id)).output().unwrap();
    assert_eq!(String::from_utf8_lossy(&tracked.stdout).trim(), kept.file);
    // A change keeps its file, and rollback takes the change back.
    let mut wider = kept.clone();
    (wider.w, wider.file) = (80.0, "images/other.png".into());
    let c = run(home, &b, Command::SetImage { image: wider }).unwrap();
    assert_eq!((c.document.images[0].w, &c.document.images[0].file), (80.0, &kept.file));
    let d = run(home, &c, Command::RemoveImage { image: "i1".into() }).unwrap();
    assert!(d.document.images.is_empty());
    let e = back(home, &d, Design).unwrap();
    assert_eq!(e.document.images[0].w, 80.0);
}
