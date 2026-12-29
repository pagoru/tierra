//! Extrude options, revolve, sweep, loft, thicken, enclose and rib against volumes worked out by hand.

use serde_json::{Value, json};
use std::f64::consts::PI;
use tierra_cad::command::Command;
use tierra_cad::model::{Document, Scope};

fn close(got: f64, want: f64, to: f64) {
    assert!((got / want - 1.0).abs() < to, "got {got}, want {want}");
}

fn near(got: f64, want: f64) {
    close(got, want, 1e-6);
}

fn empty() -> Document {
    serde_json::from_value(json!({"format": 1, "name": "t"})).unwrap()
}

/// A polygon on a plane, as sketch `s<n>` in order of adding. `open` leaves the last side out.
fn polygon(d: &mut Document, plane: &str, corners: &[(f64, f64)], open: bool) {
    let n = corners.len();
    let points: Vec<_> = corners.iter().enumerate().map(|(i, p)| json!({"id": i + 1, "x": p.0, "y": p.1})).collect();
    let sides = if open { n - 1 } else { n };
    let lines: Vec<_> = (0..sides).map(|i| json!({"t": "line", "id": 100 + i, "a": i + 1, "b": (i + 1) % n + 1})).collect();
    sketch(d, json!({"plane": plane, "points": points, "entities": lines}));
}

fn sketch(d: &mut Document, sketch: Value) {
    d.run(Command::AddSketch { sketch: serde_json::from_value(sketch).unwrap() }).unwrap();
}

fn circle(d: &mut Document, plane: &str, x: f64, y: f64, r: f64) {
    sketch(
        d,
        json!({"plane": plane, "points": [{"id": 1, "x": x, "y": y}], "entities": [{"t": "circle", "id": 9, "c": 1, "r": r}]}),
    );
}

/// A square around (x, y).
fn square(d: &mut Document, plane: &str, x: f64, y: f64, size: f64) {
    let h = size / 2.0;
    polygon(d, plane, &[(x - h, y - h), (x + h, y - h), (x + h, y + h), (x - h, y + h)], false);
}

fn region(id: &str) -> Value {
    json!({"kind": "sketch", "sketch": id, "regions": []})
}

fn make(d: &mut Document, feature: Value, scope: &[&str]) -> Result<String, String> {
    d.run(Command::Make {
        feature: serde_json::from_value(feature).unwrap(),
        scope: scope.iter().map(|s| s.to_string()).collect(),
        name: "Part".into(),
        material: "PLA".into(),
        color: "#888888".into(),
    })
}

fn extrude(profile: &str, depth: &str, more: Value) -> Value {
    let mut f = json!({"kind": "profileExtrude", "profiles": [region(profile)], "op": "new", "depth": depth});
    for (k, v) in more.as_object().unwrap() {
        f[k] = v.clone();
    }
    f
}

fn volume(d: &Document, i: usize) -> f64 {
    d.parts[i].finished(Scope::from(d)).unwrap().volume().unwrap()
}

/// The volume of the one part that the feature makes from the sketches that are there.
fn made(d: &Document, feature: Value) -> f64 {
    let mut d = d.clone();
    make(&mut d, feature, &[]).unwrap();
    volume(&d, d.parts.len() - 1)
}

#[test]
fn extrude_options() {
    let mut d = empty();
    square(&mut d, "top", 0.0, 0.0, 10.0);
    near(made(&d, extrude("s1", "4", json!({"symmetric": true}))), 400.0);
    near(made(&d, extrude("s1", "4", json!({"second": {"depth": "2"}}))), 600.0);
    near(made(&d, extrude("s1", "4", json!({"startOffset": "3"}))), 400.0);
    // A square frustum: each side leans in by 4 tan 10°.
    let t = 10f64.to_radians().tan();
    let frustum = |h: f64, sign: f64| {
        let b = 10.0 - sign * 2.0 * h * t;
        h / 3.0 * (100.0 + b * b + 10.0 * b)
    };
    near(made(&d, extrude("s1", "4", json!({"draft": {"angle": "10"}}))), frustum(4.0, 1.0));
    near(made(&d, extrude("s1", "4", json!({"draft": {"angle": "10", "outward": true}}))), frustum(4.0, -1.0));
    // Thin: inside, outside and around the middle of a 10 mm square. Outer corners are rounded.
    near(made(&d, extrude("s1", "2", json!({"thin": {"wall": "one", "t1": "1"}}))), 2.0 * (100.0 - 64.0));
    near(made(&d, extrude("s1", "2", json!({"thin": {"wall": "one", "t1": "1", "flip": true}}))), 2.0 * (40.0 + PI));
    near(made(&d, extrude("s1", "2", json!({"thin": {"wall": "mid", "t1": "2"}}))), 2.0 * (40.0 + PI + 100.0 - 64.0));
    // A direction along a sketch line at 45°: the same height along the slant.
    sketch(
        &mut d,
        json!({"plane": "front", "points": [{"id": 1, "x": 0, "y": 0}, {"id": 2, "x": 5, "y": 5}],
        "entities": [{"t": "line", "id": 7, "a": 1, "b": 2, "cons": true}]}),
    );
    let slanted = extrude("s1", "4", json!({"direction": {"kind": "line", "sketch": "s2", "entity": 7}}));
    near(made(&d, slanted), 400.0 / 2f64.sqrt());
}

#[test]
fn extrude_up_to() {
    let mut d = empty();
    // A roof 10 to 12 mm up, and a small profile under it.
    square(&mut d, "top", 0.0, 0.0, 30.0);
    square(&mut d, "top", 0.0, 0.0, 10.0);
    make(&mut d, extrude("s1", "2", json!({"startOffset": "10"})), &[]).unwrap();
    let face = json!({"part": "p1", "normal": [0, 0, -1], "offset": -10, "at": [0, 0, 10]});
    near(made(&d, extrude("s2", "1", json!({"until": {"kind": "next"}}))), 1000.0);
    near(made(&d, extrude("s2", "1", json!({"until": {"kind": "part", "part": "p1"}}))), 1000.0);
    near(made(&d, extrude("s2", "1", json!({"until": {"kind": "face", "face": face}, "endOffset": "1"}))), 900.0);
    let vertex = json!({"kind": "vertex", "vertex": {"part": "p1", "at": [15, 15, 12]}});
    near(made(&d, extrude("s2", "1", json!({"until": vertex}))), 1200.0);
    let mut away = d.clone();
    let wrong = extrude("s2", "1", json!({"until": {"kind": "face", "face": face}, "reverse": true}));
    assert!(make(&mut away, wrong, &[]).unwrap_err().contains("ahead"));
    // The part that it runs up to cannot be deleted from under it.
    make(&mut d, extrude("s2", "1", json!({"until": {"kind": "next"}})), &[]).unwrap();
    assert!(d.run(Command::RemovePart { part: "p1".into() }).is_err());
    assert_eq!(d.format, 7);
}

fn revolve(more: Value) -> Value {
    let mut f = json!({"kind": "revolve", "profiles": [region("s1")], "op": "new", "axis": {"kind": "world", "axis": "z"}});
    for (k, v) in more.as_object().unwrap() {
        f[k] = v.clone();
    }
    f
}

#[test]
fn revolves() {
    let mut d = empty();
    // On the front plane, x from 5 to 7 and z from 0 to 3.
    polygon(&mut d, "front", &[(5.0, 0.0), (7.0, 0.0), (7.0, 3.0), (5.0, 3.0)], false);
    let ring = PI * (49.0 - 25.0) * 3.0;
    near(made(&d, revolve(json!({}))), ring);
    near(made(&d, revolve(json!({"angle": "90"}))), ring / 4.0);
    near(made(&d, revolve(json!({"angle": "90", "symmetric": true}))), ring / 4.0);
    near(made(&d, revolve(json!({"angle": "90", "second": "45"}))), ring * 135.0 / 360.0);
    near(
        made(&d, revolve(json!({"angle": "360", "thin": {"wall": "one", "t1": "0.5"}}))),
        PI * (49.0 - 25.0) * 3.0 - 2.0 * PI * 6.0 * 2.0,
    );
    // Up to a wall on the far side: it stands in the x below 0, y from 0 up, so a quarter turn and a bit.
    polygon(&mut d, "top", &[(-10.0, 0.0), (-1.0, 0.0), (-1.0, 10.0), (-10.0, 10.0)], false);
    make(&mut d, extrude("s2", "10", json!({})), &[]).unwrap();
    near(made(&d, revolve(json!({"until": {"kind": "part", "part": "p1"}}))), ring * angle_to_wall());
}

/// The share of a turn before the ring of radius 5 to 7 first meets x = -1: only a flat stop is exact,
/// so the wall is measured along each radius.
fn angle_to_wall() -> f64 {
    // Area of the ring section left of x = -1 is not part of it: integrate the angle acos(-1 / r).
    let n = 20000;
    let sum: f64 = (0..n)
        .map(|i| {
            let r = 5.0 + 2.0 * (i as f64 + 0.5) / n as f64;
            (-1.0 / r).acos() * r
        })
        .sum();
    sum * (2.0 / n as f64) / (12.0 * 2.0 * PI)
}

#[test]
fn sweeps() {
    let mut d = empty();
    circle(&mut d, "top", 0.0, 0.0, 2.0);
    polygon(&mut d, "front", &[(0.0, 0.0), (0.0, 20.0)], true);
    let sweep = |more: Value| {
        let mut f = json!({"kind": "sweep", "profiles": [region("s1")], "op": "new", "path": {"kind": "sketch", "sketch": "s2"}});
        for (k, v) in more.as_object().unwrap() {
            f[k] = v.clone();
        }
        f
    };
    near(made(&d, sweep(json!({}))), PI * 4.0 * 20.0);
    near(made(&d, sweep(json!({"control": {"kind": "keep"}}))), PI * 4.0 * 20.0);
    near(made(&d, sweep(json!({"endScale": "0.5"}))), PI * 20.0 / 3.0 * (4.0 + 1.0 + 2.0));
    close(made(&d, sweep(json!({"twist": {"by": "turns", "value": "1"}}))), PI * 4.0 * 20.0, 1e-3);
    near(made(&d, sweep(json!({"thin": {"wall": "one", "t1": "0.5"}}))), PI * (4.0 - 2.25) * 20.0);
    // A profile in the middle of the path: one side, or both.
    polygon(&mut d, "front", &[(0.0, -5.0), (0.0, 15.0)], true);
    let both = |full: bool| {
        let mut f = sweep(json!({"full": full}));
        f["path"]["sketch"] = json!("s3");
        f
    };
    near(made(&d, both(false)), PI * 4.0 * 15.0);
    near(made(&d, both(true)), PI * 4.0 * 20.0);
}

#[test]
fn lofts() {
    let mut d = empty();
    square(&mut d, "top", 0.0, 0.0, 10.0);
    square(&mut d, "top", 0.0, 0.0, 6.0);
    make(&mut d, extrude("s2", "1", json!({"startOffset": "9"})), &[]).unwrap();
    let top = json!({"kind": "face", "face": {"part": "p1", "normal": [0, 0, 1], "offset": 10, "at": [0, 0, 10]}});
    let loft = |more: Value| {
        let mut f = json!({"kind": "loft", "profiles": [region("s1"), top], "op": "new"});
        for (k, v) in more.as_object().unwrap() {
            f[k] = v.clone();
        }
        f
    };
    near(made(&d, loft(json!({}))), 10.0 / 3.0 * (100.0 + 36.0 + 60.0));
    // Leaving both ends square to the profiles, the sides follow 3s² - 2s³: ∫(10 - 4h(s))² · 10.
    let smooth = json!({"leave": "normal", "magnitude": "1"});
    let shaped = made(&d, loft(json!({"start": smooth, "end": smooth})));
    close(shaped, 10.0 * (100.0 - 80.0 * 0.5 + 16.0 * 13.0 / 35.0), 1e-6);
    let thin = made(&d, loft(json!({"thin": {"wall": "one", "t1": "1"}})));
    near(thin, 10.0 / 3.0 * (100.0 + 36.0 + 60.0 - 64.0 - 16.0 - 32.0));
}

#[test]
fn surfaces_thicken_and_enclose() {
    let mut d = empty();
    square(&mut d, "top", 0.0, 0.0, 10.0);
    // A surface is a part with no volume.
    make(&mut d, extrude("s1", "5", json!({"surface": true})), &[]).unwrap();
    let view = d.parts[0].view(&d);
    assert!(view.surface && view.volume == 0.0 && view.mesh.is_some());
    assert!(make(&mut d, extrude("s1", "5", json!({"surface": true, "op": "add"})), &["p1"]).is_err());
    let thick = json!({"kind": "thicken", "surfaces": ["p1"], "op": "new", "t1": "1"});
    let got = made(&d, thick);
    // Four walls of 5 high, 1 thick, one way or the other from a 10 mm square.
    assert!((got - 220.0).abs() < 1e-6 || (got - 180.0).abs() < 1e-6, "{got}");
    make(&mut d, extrude("s1", "4", json!({})), &[]).unwrap();
    let face = json!({"part": "p2", "normal": [0, 0, 1], "offset": 4, "at": [0, 0, 4]});
    near(made(&d, json!({"kind": "thicken", "faces": [face], "op": "new", "t1": "2", "mid": true})), 200.0);
    near(made(&d, json!({"kind": "thicken", "faces": [face], "op": "new", "t1": "2", "t2": "1"})), 300.0);
    // The room between the top plane, a face 4 mm up and the surface around it.
    let room =
        json!({"kind": "enclose", "planes": [{"kind": "world", "plane": "top"}], "faces": [face], "parts": ["p1"], "op": "new"});
    near(made(&d, room), 400.0);
}

#[test]
fn ribs() {
    let mut d = empty();
    // An L: a floor 20 × 10 × 2, and a wall 2 thick up to 12 at its left.
    polygon(&mut d, "front", &[(0.0, -2.0), (20.0, -2.0), (20.0, 0.0), (2.0, 0.0), (2.0, 12.0), (0.0, 12.0)], false);
    make(&mut d, extrude("s1", "5", json!({"symmetric": false, "second": {"depth": "5"}})), &[]).unwrap();
    let base = volume(&d, 0);
    near(base, 10.0 * (40.0 + 24.0));
    // From the wall down to the floor: a gusset with legs of 10.
    polygon(&mut d, "front", &[(2.0, 10.0), (12.0, 0.0)], true);
    let rib = |more: Value| {
        let mut f = json!({"kind": "rib", "sketch": "s2", "op": "add", "parts": ["p1"], "thickness": "2"});
        for (k, v) in more.as_object().unwrap() {
            f[k] = v.clone();
        }
        f
    };
    for more in [json!({}), json!({"extend": true})] {
        let mut with = d.clone();
        make(&mut with, rib(more), &["p1"]).unwrap();
        near(volume(&with, 0), base + 2.0 * 50.0);
    }
    let mut away = d.clone();
    assert!(make(&mut away, rib(json!({"reverse": true})), &["p1"]).is_err());
    // Normal to the sketch: a line drawn above the floor, run down onto it.
    polygon(&mut d, "top", &[(6.0, 0.0), (16.0, 0.0)], true);
    let lifted = json!({"part": "", "origin": [0, 0, 6], "x": [1, 0, 0], "normal": [0, 0, 1]});
    d.sketches.last_mut().unwrap().on = Some(serde_json::from_value(lifted).unwrap());
    let down = json!({"kind": "rib", "sketch": "s3", "op": "new", "parts": ["p1"], "thickness": "1", "normal": true});
    near(made(&d, down), 10.0 * 1.0 * 6.0);
}

#[test]
fn a_surface_of_the_surface_tools_is_thickened() {
    let mut d = empty();
    let helix = json!({"tool": "boundary", "picks": [[{"of": "s1"}, {"of": "s2"}]], "values": {}});
    polygon(&mut d, "front", &[(0.0, 0.0), (10.0, 0.0)], true);
    polygon(&mut d, "front", &[(0.0, 0.0), (10.0, 0.0)], true);
    let lifted = json!({"part": "", "origin": [0, 5, 0], "x": [1, 0, 0], "normal": [0, -1, 0]});
    d.sketches.last_mut().unwrap().on = Some(serde_json::from_value(lifted).unwrap());
    d.run(Command::AddBody { body: serde_json::from_value(helix).unwrap() }).unwrap();
    make(&mut d, json!({"kind": "thicken", "surfaces": ["b1"], "op": "new", "t1": "2"}), &[]).unwrap();
    near(volume(&d, 0), 100.0);
    assert!(d.run(Command::RemoveBody { body: "b1".into() }).unwrap_err().contains("made from it"));
}
