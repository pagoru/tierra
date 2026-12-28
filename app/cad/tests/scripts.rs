//! Scripts on real projects.

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use tierra_cad::command::Command;
use tierra_cad::model::{Feature, Shape};
use tierra_cad::project::Home;
use tierra_cad::script::{Call, Entry};
use tierra_cad::steps::Area;

struct Place(Home, PathBuf);

impl Drop for Place {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.1);
    }
}

fn place(name: &str) -> Place {
    let dir = std::env::temp_dir().join(format!("tierra-script-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    Place(Home::at(dir.clone()), dir)
}

fn call(file: &str, path: &[usize], values: &[(&str, &str)], part: Option<&str>) -> Call {
    let values: HashMap<_, _> = values.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect();
    Call { file: file.into(), path: path.to_vec(), values, part: part.map(String::from) }
}

#[test]
fn the_examples_add_menus_and_one_run_is_one_commit() {
    let Place(home, dir) = &place("examples");
    let id = home.create("Spacers", "").unwrap();
    assert!(home.scripts(&id, None).unwrap().menus.is_empty());
    home.start_scripts(&id).unwrap();
    let listed = home.scripts(&id, None).unwrap();
    assert!(listed.errors.is_empty(), "{:?}", listed.errors);
    assert_eq!(listed.menus.len(), 5);
    let Entry::Menu { items, .. } = &listed.menus[2].entry else { panic!() };
    let Entry::Action { params, .. } = &items[0] else { panic!() };
    assert_eq!(params.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["total", "outer", "hole", "height", "material"]);

    let a = home.open(&id).unwrap();
    let b = home.run_script(&id, &a.position.hash, &call("my-tools.ts", &[0], &[("total", "3")], None)).unwrap().snapshot;
    assert_eq!((b.parts.len(), b.versions.len(), b.versions[0].message.as_str()), (3, 2, "Add spacers"));
    let ring = std::f64::consts::PI * (25.0 - 2.6 * 2.6) * 8.0;
    assert!((b.parts[2].volume - ring).abs() < 1e-6, "{}", b.parts[2].volume);
    let files = std::process::Command::new("git").arg("-C").arg(dir.join(&id)).args(["ls-files", "scripts"]).output().unwrap();
    assert!(String::from_utf8_lossy(&files.stdout).contains("scripts/my-tools.ts"));

    let c = home
        .run_script(&id, &b.position.hash, &call("round-edges.ts", &[], &[("radius", "1")], Some(&b.parts[0].id)))
        .unwrap_err_or_ok();
    // A cylinder has no vertical edges to round, so this is refused and nothing changes.
    assert!(c.contains("round-edges.ts:10"), "{c}");
    assert_eq!(home.open(&id).unwrap().versions.len(), 2);
    let back = home.roll(&id, &b.position.hash, Area::Design, 0).unwrap();
    assert!(back.parts.is_empty());
}

trait Why {
    fn unwrap_err_or_ok(self) -> String;
}

impl Why for Result<tierra_cad::project::Scripted, String> {
    fn unwrap_err_or_ok(self) -> String {
        self.err().unwrap_or_else(|| "it ran".into())
    }
}

fn one(script: &str) -> String {
    let Place(home, dir) = &place(&format!("one-{}", script.len()));
    let id = home.create("P", "").unwrap();
    std::fs::create_dir(dir.join(&id).join("scripts")).unwrap();
    std::fs::write(dir.join(&id).join("scripts/a.ts"), script).unwrap();
    std::fs::write(dir.join("outside.ts"), "export const secret = 1;").unwrap();
    let a = home.open(&id).unwrap();
    let why = home.run_script(&id, &a.position.hash, &call("a.ts", &[], &[], None)).unwrap_err_or_ok();
    let after = home.open(&id).unwrap();
    assert_eq!((after.versions.len(), after.parts.len()), (1, 0), "a failed run changes nothing");
    why
}

fn action(body: &str) -> String {
    format!(
        "import {{ action }} from \"tierra\";\n\nexport default action({{\n  name: \"A\",\n  run({{ studio }}) {{\n{body}\n  }},\n}});\n"
    )
}

#[test]
fn a_script_that_fails_changes_nothing_and_names_the_line() {
    let why =
        one(&action("    studio.box(\"B\", { size: [10, 10, 10] });\n    const n: number = 1;\n    throw new Error(\"stop\");"));
    assert_eq!(why, "a.ts:8: stop");
}

#[test]
fn a_script_is_shut_in() {
    assert!(one(&action("    while (true) {}")).contains("took too long"));
    assert!(one(&action("    const a = []; while (true) a.push(new Array(1e6).fill(1));")).contains("memory"));
    assert!(one(&action("    Date.now();")).contains("Date"));
    assert!(one("import { secret } from \"../../outside\";\nexport default secret;\n").contains("outside"));
    assert!(one("import fs from \"node:fs\";\nexport default fs;\n").contains("node:fs"));
    assert!(one("const = ;").contains("a.ts:1"));
}

#[test]
fn saving_a_script_is_a_commit_outside_the_design_history() {
    let Place(home, _) = &place("save");
    let id = home.create("P", "").unwrap();
    let a = home.open(&id).unwrap();
    for name in ["../a.ts", "a.js", "tierra.d.ts", ".ts"] {
        assert!(home.write_script(&id, &a.position.hash, name, Some("")).is_err(), "{name}");
    }
    let b = home.write_script(&id, &a.position.hash, "a.ts", Some("export default 1;\n")).unwrap();
    assert_eq!((b.versions.len(), b.versions[0].message.as_str()), (2, "Save script a.ts"));
    assert_eq!(b.design.done, 0);
    assert_eq!(home.script_sources(&id).unwrap().files[0].text, "export default 1;\n");
    let c = home.write_script(&id, &b.position.hash, "a.ts", None).unwrap();
    assert!(home.script_sources(&id).unwrap().files.is_empty());
    assert_eq!(c.versions[0].message, "Delete script a.ts");
}

#[test]
fn a_view_shows_on_the_3d_view_and_its_controls_work() {
    let Place(home, _) = &place("view");
    let id = home.create("P", "").unwrap();
    home.start_scripts(&id).unwrap();
    let a = home.open(&id).unwrap();
    let b = home.run_script(&id, &a.position.hash, &call("my-tools.ts", &[0], &[("total", "2")], None)).unwrap().snapshot;
    let part = b.parts[1].id.clone();
    let shown = home.script_views(&id, "design", Some(&part), &Default::default()).unwrap();
    assert!(shown.errors.is_empty(), "{:?}", shown.errors);
    let items = shown.views[0].items.as_array().unwrap();
    // The panel and the width of the picked spacer.
    assert_eq!((items.len(), items[1]["text"].as_str()), (2, Some("10 mm")));
    assert!(home.script_views(&id, "print", None, &Default::default()).unwrap().views.is_empty());

    let event = |path: &[usize], value: &str| tierra_cad::script::Event {
        file: "sizes.ts".into(),
        path: path.to_vec(),
        value: value.into(),
        values: Default::default(),
        part: None,
        state: serde_json::Value::Null,
    };
    let on = home.view_event(&id, &b.position.hash, &event(&[0, 0], "true")).unwrap();
    assert!(on.snapshot.is_none());
    assert_eq!(on.state["names"], true);
    let states = HashMap::from([("sizes.ts".to_string(), on.state)]);
    let named = home.script_views(&id, "design", None, &states).unwrap();
    assert_eq!(named.views[0].items.as_array().unwrap().len(), 3);
    let counted = home.view_event(&id, &b.position.hash, &event(&[0, 1], "")).unwrap();
    assert_eq!(counted.messages, ["2 parts"]);
}

#[test]
fn a_shared_tool_is_in_every_project_and_saved_in_the_settings_repo() {
    let Place(_, root) = &place("shared");
    let settings = root.join("settings");
    let home = Home::at(root.clone()).sharing(settings.clone());
    let first = home.create("A", "").unwrap();
    let other = home.create("B", "").unwrap();
    let seen = home.open(&first).unwrap().position.hash;
    let code = r#"import { action } from "tierra";
export default action({ name: "Add a box", run({ studio }) {
  studio.cylinder("Box", { diameter: 4, height: 4 });
} });"#;
    let after = home.write_script(&first, &seen, "shared/box.ts", Some(code)).unwrap();
    assert_eq!(after.position.hash, seen, "the project did not change");
    let git = |args: &[&str]| {
        let out = std::process::Command::new("git").arg("-C").arg(&settings).args(args).output().unwrap();
        String::from_utf8(out.stdout).unwrap().trim().to_string()
    };
    assert_eq!(git(&["log", "--format=%s"]), "Save tool box.ts");
    let listed = home.scripts(&other, None).unwrap();
    assert_eq!(listed.menus[0].file, "shared/box.ts");
    let at = home.open(&other).unwrap().position.hash;
    let done = home.run_script(&other, &at, &call("shared/box.ts", &[], &[], None)).unwrap();
    assert_eq!(done.snapshot.parts.len(), 1);
    home.write_script(&first, &seen, "shared/box.ts", None).unwrap();
    assert_eq!(git(&["log", "--format=%s", "-1"]), "Delete tool box.ts");
    assert!(home.scripts(&other, None).unwrap().menus.is_empty());
    assert!(home.write_script(&first, &seen, "shared/../x.ts", Some("")).is_err());
}

#[test]
fn a_feature_script_is_a_step_of_a_part_and_follows_variables() {
    let Place(home, _) = &place("feature");
    let id = home.create("P", "").unwrap();
    home.start_scripts(&id).unwrap();
    let a = home.open(&id).unwrap();
    let b = home
        .write_script(
            &id,
            &a.position.hash,
            "holes.ts",
            Some(
                r#"import { count, feature } from "tierra";
export default feature({ name: "Row", params: { n: count(2) }, build({ part, variables }, p) {
  for (let i = 0; i < p.n; i++) part.hole({ x: -6 + i * variables.get("step"), diameter: 2 });
} });"#,
            ),
        )
        .unwrap();
    let b = home.run(&id, &b.position.hash, Command::SetVariable { name: "step".into(), value: "4".into() }).unwrap();
    let plate = Feature::Extrude {
        shapes: vec![Shape::Rect { x: "0".into(), y: "0".into(), w: "20".into(), h: "10".into(), r: "0".into(), inside: false }],
        from: "0".into(),
        depth: "2".into(),
        cut: false,
    };
    let add = Command::AddPart { name: "Plate".into(), material: "PLA".into(), color: "#e8a21c".into(), feature: plate };
    let c = home.run(&id, &b.position.hash, add).unwrap();
    let part = c.document.parts[0].id.clone();
    let values = BTreeMap::from([("n".to_string(), "3".to_string())]);
    let d = home.script_feature(&id, &c.position.hash, &part, None, "holes.ts", &values).unwrap();
    let Feature::Script { made, .. } = &d.document.parts[0].features[1] else { panic!("no script step") };
    assert_eq!(made.len(), 3);
    assert!(d.parts[0].failure.is_none() && d.parts[0].volume < c.parts[0].volume);
    let e = home.run(&id, &d.position.hash, Command::SetVariable { name: "step".into(), value: "6".into() }).unwrap();
    assert!(e.parts[0].volume != d.parts[0].volume || e.document != d.document);
    let f = home.run(&id, &e.position.hash, Command::RemoveVariable { name: "step".into() }).unwrap();
    assert!(f.parts[0].failure.as_ref().is_some_and(|x| x.why.contains("step")), "{:?}", f.parts[0].failure);
}

#[test]
fn copies_roll_with_the_assembly_and_a_motion_gives_frames() {
    let Place(home, _) = &place("motion");
    let id = home.create("P", "").unwrap();
    home.start_scripts(&id).unwrap();
    let a = home.open(&id).unwrap();
    let ring = r#"import { action } from "tierra";
export default action({ name: "Row", run({ parts }) {
  for (const old of parts[0].copies) old.remove();
  for (let i = 1; i <= 3; i++) parts[0].copy(i * 20);
} });"#;
    let b = home.write_script(&id, &a.position.hash, "row.ts", Some(ring)).unwrap();
    let c = home.run_script(&id, &b.position.hash, &call("my-tools.ts", &[0], &[("total", "2")], None)).unwrap().snapshot;
    let d = home.run_script(&id, &c.position.hash, &call("row.ts", &[], &[], None)).unwrap().snapshot;
    assert_eq!((d.copies.len(), d.copies[2].at[0], d.assembly.done), (3, 60.0, 1));
    let again = home.run_script(&id, &d.position.hash, &call("row.ts", &[], &[], None)).unwrap().snapshot;
    assert_eq!(again.copies.len(), 3);
    let back = home.roll(&id, &again.position.hash, Area::Assembly, 0).unwrap();
    assert!(back.copies.is_empty() && back.parts.len() == 2);
    let forward = home.roll(&id, &back.position.hash, Area::Assembly, 1).unwrap();
    assert_eq!(forward.copies.len(), 3);
    let motion = home.script_motion(&id, "lift.ts").unwrap();
    assert_eq!((motion.frames.len(), motion.frames[0].len()), (61, 5));
    let second = &forward.document.parts[1].id;
    assert!((motion.frames[30][second][2] - 10.0).abs() < 1e-9);
    assert_eq!(home.open(&id).unwrap().position.hash, forward.position.hash);
}
