//! Patterns, mirrors, booleans, splits and transforms, against volumes worked out by hand.

use serde_json::{Value, json};
use std::f64::consts::PI;
use tierra_cad::command::Command;
use tierra_cad::model::{Derived, Document};

fn run(d: &mut Document, command: Value) -> Result<String, String> {
    d.run(serde_json::from_value::<Command>(command).unwrap())
}

/// A project with one 40 × 20 × 10 block around the origin.
fn block() -> Document {
    let mut d: Document = serde_json::from_value(json!({ "format": 1, "name": "Test" })).unwrap();
    add(&mut d, "Block", "40", "20", "10");
    d
}

fn add(d: &mut Document, name: &str, w: &str, h: &str, depth: &str) {
    let shape = json!({ "kind": "rect", "x": "0", "y": "0", "w": w, "h": h });
    let feature = json!({ "kind": "extrude", "shapes": [shape], "from": "0", "depth": depth });
    run(d, json!({ "do": "addPart", "name": name, "material": "PLA", "color": "#ffffff", "feature": feature })).unwrap();
}

fn volume(d: &Document, i: usize) -> f64 {
    d.parts[i].finished(d).unwrap().volume().unwrap()
}

fn near(got: f64, want: f64) {
    assert!((got / want - 1.0).abs() < 1e-6, "got {got}, want {want}");
}

#[test]
fn a_hole_repeats_along_two_directions_and_around() {
    let mut d = block();
    run(
        &mut d,
        json!({ "do": "addFeature", "part": "p1", "feature": { "kind": "hole", "x": "-15", "y": "-5", "diameter": "4" } }),
    )
    .unwrap();
    let first = json!({ "axis": { "kind": "x" }, "distance": "10", "count": "4" });
    let second = json!({ "axis": { "kind": "y" }, "distance": "10", "count": "2" });
    let layout = json!({ "kind": "linear", "first": first, "second": second });
    run(&mut d, json!({ "do": "pattern", "parts": ["p1"], "of": [1], "layout": layout })).unwrap();
    near(volume(&d, 0), 8000.0 - 8.0 * PI * 4.0 * 10.0);
    // The pattern follows the hole.
    let hole = json!({ "kind": "hole", "x": "-15", "y": "-5", "diameter": "2" });
    run(&mut d, json!({ "do": "setFeature", "part": "p1", "index": 1, "feature": hole })).unwrap();
    near(volume(&d, 0), 8000.0 - 8.0 * PI * 10.0);
    assert!(run(&mut d, json!({ "do": "removeFeature", "part": "p1", "index": 1 })).is_err());

    let layout = json!({ "kind": "circular", "axis": { "kind": "z" }, "angle": "360", "count": "2", "equal": true });
    let mut around = block();
    let hole = json!({ "kind": "hole", "x": "10", "y": "0", "diameter": "4" });
    run(&mut around, json!({ "do": "addFeature", "part": "p1", "feature": hole })).unwrap();
    run(&mut around, json!({ "do": "pattern", "parts": ["p1"], "of": [1], "layout": layout })).unwrap();
    near(volume(&around, 0), 8000.0 - 2.0 * PI * 40.0);
}

#[test]
fn whole_parts_mirror_and_pattern() {
    let mut d = block();
    let layout = json!({ "kind": "mirror", "plane": { "kind": "face", "normal": [1, 0, 0], "offset": 20 } });
    run(&mut d, json!({ "do": "pattern", "parts": ["p1"], "layout": layout })).unwrap();
    near(volume(&d, 0), 16000.0);
    let first = json!({ "axis": { "kind": "y" }, "distance": "30", "count": "3" });
    let layout = json!({ "kind": "linear", "first": first });
    run(&mut d, json!({ "do": "pattern", "parts": ["p1"], "layout": layout, "separate": true })).unwrap();
    assert_eq!(d.parts.len(), 3);
    near(volume(&d, 2), 16000.0);
    // The copies follow their source, which therefore has to stay.
    assert!(run(&mut d, json!({ "do": "removePart", "part": "p1" })).is_err());
    run(&mut d, json!({ "do": "deleteParts", "parts": ["p1", "p2", "p3"] })).unwrap();
    assert!(d.parts.is_empty());
}

#[test]
fn booleans_use_up_their_tools_unless_kept() {
    let mut d = block();
    add(&mut d, "Peg", "10", "10", "20");
    let mut kept = d.clone();
    run(&mut kept, json!({ "do": "boolean", "op": "subtract", "tools": ["p2"], "targets": ["p1"], "keep": true })).unwrap();
    assert_eq!(kept.parts.len(), 2);
    near(volume(&kept, 0), 7000.0);

    let mut loose = d.clone();
    let cut = json!({ "do": "boolean", "op": "subtract", "tools": ["p2"], "targets": ["p1"], "clearance": "0.5" });
    run(&mut loose, cut).unwrap();
    assert_eq!(loose.parts.len(), 1);
    assert!(volume(&loose, 0) < 8000.0 - 1100.0 && volume(&loose, 0) > 8000.0 - 1210.0);

    let mut joined = d.clone();
    run(&mut joined, json!({ "do": "boolean", "op": "union", "tools": ["p1", "p2"] })).unwrap();
    near(volume(&joined, 0), 9000.0);
    run(&mut d, json!({ "do": "boolean", "op": "intersect", "tools": ["p1", "p2"] })).unwrap();
    near(volume(&d, 0), 1000.0);
}

#[test]
fn split_and_transform() {
    let mut d = block();
    run(&mut d, json!({ "do": "split", "parts": ["p1"], "plane": { "kind": "face", "normal": [1, 0, 0], "offset": 10 } }))
        .unwrap();
    assert_eq!(d.parts.len(), 2);
    near(volume(&d, 0), 2000.0);
    near(volume(&d, 1), 6000.0);
    let by = json!({ "kind": "scale", "x": "2", "y": "1", "z": "1", "about": [0, 0, 0] });
    run(&mut d, json!({ "do": "transform", "parts": ["p1"], "by": by })).unwrap();
    near(volume(&d, 0), 4000.0);
    let by = json!({ "kind": "rotate", "axis": { "kind": "z" }, "angle": "90" });
    run(&mut d, json!({ "do": "transform", "parts": ["p2"], "by": by, "copy": true })).unwrap();
    assert_eq!(d.parts.len(), 3);
    let size = d.parts[2].view(&d).size;
    near(size[0], 20.0);
    near(size[1], 30.0);
}

#[test]
fn a_pattern_follows_a_sketch_path_and_variables() {
    let mut d = block();
    run(&mut d, json!({ "do": "setVariable", "name": "n", "value": "3" })).unwrap();
    let points = json!([{ "id": 1, "x": 0.0, "y": 0.0 }, { "id": 2, "x": 100.0, "y": 0.0 }]);
    let sketch = json!({ "points": points, "entities": [{ "t": "line", "id": 3, "a": 1, "b": 2 }] });
    run(&mut d, json!({ "do": "addSketch", "sketch": sketch })).unwrap();
    let layout = json!({ "kind": "curve", "sketch": "s1", "count": "n", "tangent": true });
    run(&mut d, json!({ "do": "pattern", "parts": ["p1"], "layout": layout })).unwrap();
    near(volume(&d, 0), 24000.0);
    run(&mut d, json!({ "do": "renameVariable", "name": "n", "to": "many" })).unwrap();
    near(volume(&d, 0), 24000.0);
    assert!(run(&mut d, json!({ "do": "removeSketch", "sketch": "s1" })).is_err());
}

#[test]
fn planes_and_mate_connectors_carry_what_was_made_with_them() {
    let mut d = block();
    run(&mut d, json!({ "do": "setVariable", "name": "gap", "value": "5" })).unwrap();
    let by = json!({ "kind": "offset", "from": { "kind": "right" }, "distance": "gap" });
    run(&mut d, json!({ "do": "setReference", "reference": { "by": by } })).unwrap();
    assert_eq!(d.references[0].name, "Plane 1");
    let plane = json!({ "kind": "face", "normal": [1, 0, 0], "offset": 5, "reference": "r1" });
    run(&mut d, json!({ "do": "split", "parts": ["p1"], "plane": plane, "keep": "back" })).unwrap();
    near(volume(&d, 0), 25.0 * 200.0);
    run(&mut d, json!({ "do": "setVariable", "name": "gap", "value": "10" })).unwrap();
    near(volume(&d, 0), 30.0 * 200.0);
    assert!(run(&mut d, json!({ "do": "removeReference", "reference": "r1" })).is_err());

    let points = json!({ "kind": "threePoints", "a": [0, 0, 3], "b": [1, 0, 3], "c": [0, 1, 3] });
    run(&mut d, json!({ "do": "setReference", "reference": { "by": points } })).unwrap();
    assert_eq!(d.references[1].frame.normal, [0.0, 0.0, 1.0]);
    let between = json!({ "kind": "mid", "a": { "kind": "top" }, "b": { "kind": "face", "normal": [0, 0, 1], "offset": 3, "reference": "r2" } });
    run(&mut d, json!({ "do": "setReference", "reference": { "by": between } })).unwrap();
    assert_eq!(d.references[2].frame.origin, [0.0, 0.0, 1.5]);
    let mate = json!({ "kind": "mate", "at": [1, 2, 3], "axis": { "kind": "z" }, "offset": ["0", "0", "gap"], "turn": "90" });
    run(&mut d, json!({ "do": "setReference", "reference": { "by": mate } })).unwrap();
    assert_eq!(d.references[3].frame.origin, [1.0, 2.0, 13.0]);
}

#[test]
fn derived_parts_keep_their_own_sizes_and_composites_group() {
    let mut source = block();
    run(&mut source, json!({ "do": "setVariable", "name": "w", "value": "4" })).unwrap();
    add(&mut source, "Pin", "w", "w", "10");
    let mut d = block();
    run(&mut d, json!({ "do": "setVariable", "name": "w", "value": "100" })).unwrap();
    let derived = Derived::of(&source, "Source", "p2").unwrap();
    let feature = json!({ "kind": "derived", "source": derived });
    run(&mut d, json!({ "do": "addPart", "name": "Pin", "material": "PLA", "color": "#ffffff", "feature": feature })).unwrap();
    near(volume(&d, 1), 160.0);
    run(&mut d, json!({ "do": "renameVariable", "name": "w", "to": "wide" })).unwrap();
    near(volume(&d, 1), 160.0);
    run(&mut d, json!({ "do": "setComposite", "composite": { "parts": ["p1", "p2"], "closed": true } })).unwrap();
    assert_eq!(d.composites[0].name, "Composite 1");
    run(&mut d, json!({ "do": "removePart", "part": "p2" })).unwrap();
    assert_eq!(d.composites[0].parts, ["p1"]);
}

#[test]
fn folders_hold_parts_and_change_them_together() {
    let mut d = block();
    add(&mut d, "Lid", "40", "20", "2");
    add(&mut d, "Peg", "2", "2", "5");
    let folder = |items: Value| json!({ "do": "arrange", "outline": [{ "id": "", "name": "Box", "items": items }, "p3"] });
    assert_eq!(run(&mut d, folder(json!(["p1", "p2"]))).unwrap(), "Add folder Box");
    let saved = serde_json::to_value(&d).unwrap()["outline"].clone();
    assert_eq!(saved, json!([{ "id": "d1", "name": "Box", "items": ["p1", "p2"] }, "p3"]));
    assert!(run(&mut d, folder(json!(["p1", "p1"]))).is_err());
    assert!(run(&mut d, folder(json!(["p9"]))).is_err());

    assert_eq!(
        run(&mut d, json!({ "do": "setParts", "parts": ["p1", "p2"], "material": "PETG" })).unwrap(),
        "Make 2 parts of PETG"
    );
    assert_eq!([&d.parts[0].material, &d.parts[1].material, &d.parts[2].material], ["PETG", "PETG", "PLA"]);

    // A deleted part leaves the list, and a folder emptied with its parts goes too.
    run(&mut d, json!({ "do": "removePart", "part": "p2" })).unwrap();
    assert_eq!(serde_json::to_value(&d).unwrap()["outline"][0]["items"], json!(["p1"]));
    assert_eq!(run(&mut d, json!({ "do": "removeParts", "parts": ["p1"] })).unwrap(), "Delete Block");
    assert_eq!(serde_json::to_value(&d).unwrap()["outline"], json!(["p3"]));
}

/// The middle of the box around a part, in its own space.
fn middle(d: &Document, i: usize) -> [f64; 3] {
    let points = d.parts[i].view(d).mesh.unwrap().points;
    [0, 1, 2].map(|axis| {
        let along = points.iter().skip(axis).step_by(3).map(|v| f64::from(*v));
        (along.clone().fold(f64::MAX, f64::min) + along.fold(f64::MIN, f64::max)) / 2.0
    })
}

#[test]
fn a_free_move_turns_about_x_then_y_then_z() {
    let mut d = block();
    let by = json!({ "kind": "free", "x": "0", "y": "0", "z": "0", "rx": "90", "ry": "0", "rz": "90", "about": [0, 0, 0] });
    run(&mut d, json!({ "do": "transform", "parts": ["p1"], "by": by })).unwrap();
    // 40 × 20 × 10 stands up, then turns a quarter: depth along X, width along Y, height 20.
    let size = d.parts[0].view(&d).size;
    near(size[0], 10.0);
    near(size[1], 40.0);
    near(size[2], 20.0);
}

#[test]
fn a_free_move_turns_and_shifts_in_one_step() {
    let mut d = block();
    run(&mut d, json!({ "do": "movePart", "part": "p1", "at": ["100", "0", "0"] })).unwrap();
    run(&mut d, json!({ "do": "setVariable", "name": "far", "value": "5" })).unwrap();
    // 20 mm to the right of the middle of the part, where it is seen.
    let by = json!({ "kind": "free", "x": "far", "y": "0", "z": "0", "rx": "0", "ry": "0", "rz": "90", "about": [120, 0, 0] });
    let mut copied = d.clone();
    run(&mut d, json!({ "do": "transform", "parts": ["p1"], "by": by })).unwrap();
    run(&mut copied, json!({ "do": "transform", "parts": ["p1"], "by": by, "copy": true })).unwrap();
    assert_eq!((d.format, copied.format), (10, 10));
    assert_eq!((d.parts.len(), d.parts[0].features.len(), copied.parts.len()), (1, 2, 2));
    for (of, i) in [(&d, 0), (&copied, 1)] {
        for (got, want) in middle(of, i).into_iter().zip([25.0, -20.0, 5.0]) {
            assert!((got - want).abs() < 1e-4, "got {got}, want {want}");
        }
    }
}
