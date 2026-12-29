//! Holes on sketch points, threads, blends, draft and direct editing.

use serde_json::{Value, json};
use std::f64::consts::PI;
use tierra_cad::model::{Feature, Part, Scope};
use tierra_cad::sketch::Sketch;
use tierra_cad::value::Variables;

fn near(got: f64, want: f64, within: f64) {
    assert!((got - want).abs() <= within, "got {got}, want {want}");
}

fn block(w: &str, depth: &str) -> Value {
    json!({"kind": "extrude", "shapes": [{"kind": "rect", "x": "0", "y": "0", "w": w, "h": w}], "from": "0", "depth": depth})
}

fn boss() -> Value {
    json!({"kind": "extrude", "shapes": [{"kind": "circle", "x": "0", "y": "0", "d": "10"}], "from": "10", "depth": "12"})
}

/// A block with one point drawn on the top plane at (3, 4).
fn sketch() -> Sketch {
    serde_json::from_value(json!({"id": "s1", "name": "Points", "points": [{"id": 1, "x": 3, "y": 4}],
        "entities": [{"t": "point", "id": 2, "c": 1}]}))
    .unwrap()
}

fn build(features: Vec<Value>) -> Result<f64, String> {
    let features: Vec<Feature> = features.into_iter().map(|f| serde_json::from_value(f).unwrap()).collect();
    let part: Part = serde_json::from_value(json!({"id": "p1", "name": "Test", "material": "PLA", "color": "#fff",
        "features": []}))
    .unwrap();
    let part = Part { features, ..part };
    let sketches = [sketch()];
    let scope = Scope { variables: &Variables::new(), sketches: &sketches, parts: &[] };
    part.finished(scope)?.volume()
}

fn top(z: f64) -> Value {
    json!({"normal": [0, 0, 1], "offset": z, "at": [8, 8, z]})
}

fn side() -> Value {
    json!({"normal": [1, 0, 0], "offset": 10, "at": [10, 0, 5]})
}

/// A point on the round face of the boss.
fn round() -> Value {
    json!({"normal": [0, 0, 0], "offset": 0, "at": [5, 0, 16]})
}

fn holes(kind: &str, style: &str, end: &str) -> Value {
    json!({"kind": "holes", "sketch": "s1", "points": [1], "hole": kind, "style": style, "size": "M3", "diameter": "4",
        "end": end, "depth": "6", "tip": "flat", "cbDiameter": "8", "cbDepth": "3", "csDiameter": "8"})
}

/// The top of the boss.
fn cap() -> Value {
    json!({"normal": [0, 0, 1], "offset": 22, "at": [0, 0, 22]})
}

const BLOCK: f64 = 4000.0;

#[test]
fn holes_on_sketch_points() {
    let with = |h: Value| build(vec![block("20", "10"), h.clone()]).unwrap_or_else(|e| panic!("{e}: {h}"));
    near(with(holes("drilled", "simple", "through")), BLOCK - PI * 4.0 * 10.0, 1e-6);
    near(with(holes("drilled", "simple", "blind")), BLOCK - PI * 4.0 * 6.0, 1e-6);
    near(with(holes("clearance", "simple", "next")), BLOCK - PI * 1.7 * 1.7 * 10.0, 1e-6);
    near(with(holes("insert", "simple", "blind")), BLOCK - PI * 4.0 * 6.0, 1e-6);
    near(with(holes("drilled", "counterbore", "through")), BLOCK - PI * 4.0 * 7.0 - PI * 16.0 * 3.0, 1e-6);
    // A 90° cone from radius 4 to 2 over the top 2 mm.
    let cone = PI * 2.0 / 3.0 * (16.0 + 8.0 + 4.0);
    near(with(holes("drilled", "countersink", "through")), BLOCK - PI * 4.0 * 8.0 - cone, 1e-6);
    // Tapped takes more than the tap drill and less than the full thread size.
    let tapped = with(holes("tapped", "simple", "through"));
    assert!(tapped < BLOCK - PI * 1.23 * 1.23 * 10.0 && tapped > BLOCK - PI * 1.55 * 1.55 * 10.0, "{tapped}");
}

#[test]
fn a_thread_on_a_shaft() {
    let plain = build(vec![block("20", "10"), boss()]).unwrap();
    let thread = |chamfer, undercut| {
        json!({"kind": "thread", "face": round(), "pitch": "1.5", "chamfer": chamfer, "undercut": undercut, "allowance": "0.2"})
    };
    let cut = build(vec![block("20", "10"), boss(), thread(false, false)]).unwrap();
    // Less than the shaft, more than its core.
    let core = 4.9 - 0.5413 * 1.5;
    assert!(cut < plain && cut > plain - PI * (25.0 - core * core) * 12.0, "{cut}");
    let both = build(vec![block("20", "10"), boss(), thread(true, true)]).unwrap();
    assert!(both < cut, "{both} {cut}");
}

#[test]
fn face_blend_and_draft() {
    let blend = json!({"kind": "blend", "first": [top(10.0)], "second": [side()], "radius": "2"});
    near(build(vec![block("20", "10"), blend]).unwrap(), BLOCK - (4.0 - PI) * 20.0, 1e-6);
    let bottom = json!({"normal": [0, 0, -1], "offset": 0, "at": [0, 0, 0]});
    let draft = |flip| json!({"kind": "draft", "neutral": bottom, "faces": [side()], "angle": "10", "flip": flip});
    let wedge = 0.5 * 10.0 * 10.0 * 10f64.to_radians().tan() * 20.0;
    let got = build(vec![block("20", "10"), draft(false)]).unwrap();
    near((got - BLOCK).abs(), wedge, 1e-6);
    near(build(vec![block("20", "10"), draft(true)]).unwrap(), 2.0 * BLOCK - got, 1e-6);
}

#[test]
fn shells_outward_and_closed() {
    let shell = |outward, closed, faces| {
        json!({"kind": "shell", "open": "top", "thickness": "2", "faces": faces, "outward": outward, "closed": closed})
    };
    near(build(vec![block("20", "10"), shell(false, true, json!([]))]).unwrap(), BLOCK - 16.0 * 16.0 * 6.0, 1e-6);
    near(build(vec![block("20", "10"), shell(true, false, json!([top(10.0)]))]).unwrap(), 24.0 * 24.0 * 12.0 - BLOCK, 1e-6);
    near(build(vec![block("20", "10"), shell(true, true, json!([]))]).unwrap(), 24.0 * 24.0 * 14.0 - BLOCK, 1e-6);
}

#[test]
fn direct_editing() {
    let base = || vec![block("20", "10"), boss()];
    let with = |f: Value| build([base(), vec![f.clone()]].concat()).unwrap_or_else(|e| panic!("{e}: {f}"));
    let boss_volume = PI * 25.0 * 12.0;
    near(with(json!({"kind": "moveFace", "faces": [side()], "distance": "3"})), BLOCK + 3.0 * 200.0 + boss_volume, 1e-6);
    near(with(json!({"kind": "moveFace", "faces": [round()], "distance": "1"})), BLOCK + PI * 36.0 * 12.0, 1e-6);
    near(with(json!({"kind": "moveFace", "faces": [round(), cap()], "by": ["3", "0", "0"]})), BLOCK + boss_volume, 1e-6);
    near(with(json!({"kind": "deleteFace", "faces": [round(), cap()]})), BLOCK, 1e-6);
    let lower = json!({"kind": "replaceFace", "faces": [{"normal": [0, 0, 1], "offset": 22, "at": [0, 0, 22]}], "with": top(10.0), "offset": "4"});
    near(with(lower), BLOCK + PI * 25.0 * 4.0, 1e-6);
}

#[test]
fn modify_a_fillet() {
    let fillet = json!({"kind": "fillet", "edges": "all", "radius": "2", "points": [[10, 10, 5]]});
    let face = json!({"normal": [0, 0, 0], "offset": 0, "at": [9.414213562, 9.414213562, 5]});
    let change = json!({"kind": "modifyFillet", "faces": [face], "radius": "4"});
    near(build(vec![block("20", "10"), fillet.clone(), change]).unwrap(), BLOCK - (4.0 - PI) * 4.0 * 10.0, 1e-6);
    let gone = json!({"kind": "deleteFace", "faces": [face]});
    near(build(vec![block("20", "10"), fillet, gone]).unwrap(), BLOCK, 1e-6);
}
