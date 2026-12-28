//! Projects on disk, with real git repos in a temporary folder.

use serde_json::json;
use std::path::PathBuf;
use tierra_cad::command::Command;
use tierra_cad::project::{Format, Home, Snapshot};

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

#[test]
fn a_change_is_a_commit_and_undo_goes_back_step_by_step() {
    let Place(home, _) = &place("undo");
    let id = home.create("Z axis", "").unwrap();
    assert_eq!(id, "z-axis");
    let a = home.open(&id).unwrap();
    assert_eq!((a.versions.len(), a.position.branch.as_deref(), a.undo.as_deref()), (1, Some("main"), None));
    let b = run(home, &a, command(json!({ "do": "setVariable", "name": "width", "value": "95" }))).unwrap();
    let c = run(home, &b, plate("Carriage", "width")).unwrap();
    assert_eq!(c.versions[0].message, "Add Carriage");
    assert!((c.parts[0].volume - 19000.0).abs() < 1e-6);
    assert!((c.parts[0].mass - 24.13).abs() < 1e-9);
    let d = run(home, &c, command(json!({ "do": "setVariable", "name": "width", "value": "width + 1" })));
    assert!(d.err().unwrap().contains("depends on itself"));
    let d = run(home, &c, command(json!({ "do": "setVariable", "name": "width", "value": "100" }))).unwrap();
    assert!((d.parts[0].volume - 20000.0).abs() < 1e-6);

    let e = home.undo(&id).unwrap();
    assert_eq!(e.document, c.document);
    let f = home.undo(&id).unwrap();
    assert_eq!(f.document, b.document);
    // A change after undoing: the next undo takes that change away.
    let g = run(home, &f, plate("Foot", "10")).unwrap();
    let h = home.undo(&id).unwrap();
    assert_eq!((h.document, h.versions.len()), (f.document, g.versions.len() + 1));
    let i = home.undo(&id).unwrap();
    assert_eq!((i.document, i.undo), (a.document, None));
    assert!(home.undo(&id).is_err());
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
    assert!(home.undo(&id).is_err());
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
    assert_eq!(home.open(&one).unwrap().position.hash, a.position.hash);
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
