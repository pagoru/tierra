//! Shapes against volumes worked out by hand.

use serde_json::json;
use std::f64::consts::PI;
use tierra_cad::command::Command;
use tierra_cad::model::{Built, Document, Feature, Op, Part, Scope, Shape, Side};
use tierra_cad::sketch::Sketch;
use tierra_cad::solid::{Edges, Solid};
use tierra_cad::value::Variables;

fn s(v: &str) -> String {
    v.into()
}

fn near(got: f64, want: f64) {
    assert!((got / want - 1.0).abs() < 1e-9, "got {got}, want {want}");
}

fn rect(w: &str, h: &str, r: &str) -> Shape {
    Shape::Rect { x: s("0"), y: s("0"), w: s(w), h: s(h), r: s(r), inside: false }
}

fn extrude(shapes: Vec<Shape>, depth: &str) -> Feature {
    Feature::Extrude { shapes, from: s("0"), depth: s(depth), cut: false }
}

fn part(features: Vec<Feature>) -> Part {
    Part {
        id: s("p1"),
        name: s("Test"),
        material: s("PLA"),
        color: s("#ffffff"),
        at: [s("0"), s("0"), s("0")],
        features,
        names: Default::default(),
        suppressed: Default::default(),
    }
}

fn volume(features: Vec<Feature>) -> f64 {
    part(features).finished(&Variables::new()).unwrap().volume().unwrap()
}

#[test]
fn carriage() {
    // 90 x 40 x 14 with 4 mm corners and two 15.2 mm holes.
    let hole = |x: &str| Feature::Hole { x: s(x), y: s("0"), diameter: s("15.2") };
    let v = volume(vec![extrude(vec![rect("90", "40", "4")], "14"), hole("-25"), hole("25")]);
    near(v, 14.0 * (90.0 * 40.0 - (4.0 - PI) * 16.0 - 2.0 * PI * 7.6 * 7.6));
}

#[test]
fn round_corners_equal_a_vertical_fillet() {
    let drawn = volume(vec![extrude(vec![rect("60", "30", "5")], "8")]);
    let filleted = volume(vec![
        extrude(vec![rect("60", "30", "0")], "8"),
        Feature::Fillet { edges: Edges::Vertical, radius: s("5"), points: vec![], faces: vec![] },
    ]);
    near(filleted, drawn);
    near(drawn, 8.0 * (1800.0 - (4.0 - PI) * 25.0));
}

#[test]
fn cutouts_and_chamfers() {
    let inside = Shape::Circle { x: s("5"), y: s("0"), d: s("10"), inside: true };
    near(volume(vec![extrude(vec![rect("40", "40", "0"), inside], "6")]), 6.0 * (1600.0 - PI * 25.0));
    // Four mitered edges: a prism of 1/2 each, minus the overlap at the corners.
    let v = volume(vec![
        extrude(vec![rect("20", "20", "0")], "10"),
        Feature::Chamfer { edges: Edges::Top, size: s("1"), points: vec![], faces: vec![] },
    ]);
    near(v, 20.0 * 20.0 * 9.0 + (400.0 + 324.0 + 360.0) / 3.0);
}

#[test]
fn shell_leaves_walls() {
    let v = volume(vec![
        extrude(vec![rect("50", "30", "0")], "20"),
        Feature::Shell { open: Side::Top, thickness: s("2"), faces: vec![], outward: false, closed: false },
    ]);
    near(v, 50.0 * 30.0 * 20.0 - 46.0 * 26.0 * 18.0);
}

#[test]
fn cut_from_above() {
    let cut = Feature::Extrude { shapes: vec![rect("10", "10", "0")], from: s("5"), depth: s("20"), cut: true };
    near(volume(vec![extrude(vec![rect("30", "30", "0")], "10"), cut]), 9000.0 - 500.0);
}

#[test]
fn step_comes_back_the_same() {
    let features = vec![
        extrude(vec![rect("90", "40", "4")], "14"),
        Feature::Fillet { edges: Edges::Top, radius: s("2"), points: vec![], faces: vec![] },
    ];
    let solid = part(features).finished(&Variables::new()).unwrap();
    let path = std::env::temp_dir().join(format!("tierra-{}.step", std::process::id()));
    Solid::write_step(&[&solid], &path).unwrap();
    let back = Solid::read_step(&path).unwrap();
    std::fs::remove_file(&path).unwrap();
    near(back.volume().unwrap(), solid.volume().unwrap());
    for (a, b) in back.bounds().unwrap().iter().zip(solid.bounds().unwrap()) {
        assert!((a - b).abs() < 1e-6, "{a} {b}");
    }
}

#[test]
fn a_feature_that_fails_is_named_and_nothing_is_guessed() {
    let mut p = part(vec![
        extrude(vec![rect("20", "20", "0")], "10"),
        Feature::Fillet { edges: Edges::Vertical, radius: s("50"), points: vec![], faces: vec![] },
        Feature::Hole { x: s("0"), y: s("0"), diameter: s("5") },
    ]);
    let view = p.view(&Variables::new());
    assert_eq!(view.failure.unwrap().feature, Some(1));
    near(view.volume, 4000.0);
    assert!(p.finished(&Variables::new()).is_err());
    p.features[1] = Feature::Hole { x: s("100"), y: s("0"), diameter: s("5") };
    assert!(p.view(&Variables::new()).failure.unwrap().why.contains("does not touch"));
}

#[test]
fn mesh_is_closed_and_faces_out() {
    let hole = Feature::Hole { x: s("0"), y: s("0"), diameter: s("8") };
    let p = part(vec![
        extrude(vec![rect("30", "20", "3")], "10"),
        hole,
        Feature::Fillet { edges: Edges::Top, radius: s("1"), points: vec![], faces: vec![] },
    ]);
    let view = p.view(&Variables::new());
    assert_eq!(view.failure, None);
    let m = view.mesh.unwrap();
    let at = |i: u32, k: usize| m.points[i as usize * 3 + k] as f64;
    let mut volume = 0.0;
    for t in m.triangles.chunks(3) {
        let [a, b, c] = [t[0], t[1], t[2]].map(|i| [at(i, 0), at(i, 1), at(i, 2)]);
        volume +=
            (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6.0;
        let [u, w] = [0, 1].map(|n| [0, 1, 2].map(|k| [b, c][n][k] - a[k]));
        let normal = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        let shown: f64 = (0..3).map(|k| normal[k] * m.normals[t[0] as usize * 3 + k] as f64).sum();
        assert!(shown > -1e-6, "a normal points into the part");
    }
    assert!((volume / view.volume - 1.0).abs() < 0.005, "{volume} {}", view.volume);
}

#[test]
fn fifty_features() {
    let mut features = vec![extrude(vec![rect("200", "100", "5")], "10")];
    for i in 0..48 {
        let (x, y) = (-88 + (i % 12) * 16, -36 + (i / 12) * 24);
        features.push(Feature::Hole { x: x.to_string(), y: y.to_string(), diameter: s("6") });
    }
    features.push(Feature::Chamfer { edges: Edges::Bottom, size: s("0.5"), points: vec![], faces: vec![] });
    let (mut p, v) = (part(features), Variables::new());
    let mut built = Built::default();
    let mut time = |p: &Part, what: &str| {
        let start = std::time::Instant::now();
        let view = p.view_again(&mut built, &v);
        println!("50 features, {what}: {:?}", start.elapsed());
        assert_eq!(view.failure, None);
        view.volume
    };
    let first = time(&p, "all");
    p.features[49] = Feature::Chamfer { edges: Edges::Bottom, size: s("0.4"), points: vec![], faces: vec![] };
    assert!(time(&p, "the last one") > first);
    p.features[0] = extrude(vec![rect("210", "100", "5")], "10");
    // Reusing solids gives the same part as starting over.
    let again = time(&p, "the first one");
    near(again, p.finished(&v).unwrap().volume().unwrap());
}

fn drawn(plane: &str, entities: serde_json::Value, points: &[(f64, f64)]) -> Sketch {
    let points: Vec<_> = points.iter().enumerate().map(|(i, p)| serde_json::json!({ "id": i + 1, "x": p.0, "y": p.1 })).collect();
    serde_json::from_value(
        serde_json::json!({ "id": "s1", "name": "Sketch 1", "plane": plane, "points": points, "entities": entities }),
    )
    .unwrap()
}

/// A 40 x 20 rectangle from lines, drawn in no particular direction.
fn plate() -> serde_json::Value {
    serde_json::json!([
        { "t": "line", "id": 10, "a": 1, "b": 2 }, { "t": "line", "id": 11, "a": 3, "b": 2 },
        { "t": "line", "id": 12, "a": 3, "b": 4 }, { "t": "line", "id": 13, "a": 1, "b": 4 },
    ])
}

const CORNERS: [(f64, f64); 5] = [(0.0, 0.0), (40.0, 0.0), (40.0, 20.0), (0.0, 20.0), (20.0, 10.0)];

#[test]
fn a_sketch_extrudes_with_its_holes() {
    let mut lines = plate();
    lines.as_array_mut().unwrap().push(serde_json::json!({ "t": "circle", "id": 14, "c": 5, "r": 4.0 }));
    for plane in ["top", "front", "right"] {
        let solid = drawn(plane, lines.clone(), &CORNERS).extrude(0.0, 5.0).unwrap();
        near(solid.volume().unwrap(), 5.0 * (800.0 - PI * 16.0));
        let b = solid.bounds().unwrap();
        let size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
        let want = match plane {
            "top" => [40.0, 20.0, 5.0],
            "front" => [40.0, 5.0, 20.0],
            _ => [5.0, 40.0, 20.0],
        };
        for (got, want) in size.iter().zip(want) {
            assert!((got - want).abs() < 1e-6, "{plane}: {size:?}");
        }
    }
}

#[test]
fn arcs_and_ellipses_close_outlines() {
    // A slot: two lines and two half circles.
    let slot = serde_json::json!([
        { "t": "line", "id": 10, "a": 1, "b": 2 }, { "t": "arc", "id": 11, "c": 5, "a": 2, "b": 3 },
        { "t": "line", "id": 12, "a": 3, "b": 4 }, { "t": "arc", "id": 13, "c": 6, "a": 4, "b": 1 },
    ]);
    let points = [(0.0, -5.0), (30.0, -5.0), (30.0, 5.0), (0.0, 5.0), (30.0, 0.0), (0.0, 0.0)];
    near(drawn("top", slot, &points).extrude(0.0, 2.0).unwrap().volume().unwrap(), 2.0 * (300.0 + PI * 25.0));
    let oval = serde_json::json!([{ "t": "ellipse", "id": 10, "c": 1, "rx": 3.0, "ry": 8.0, "rot": 0.3 }]);
    let v = drawn("top", oval, &[(0.0, 0.0)]).extrude(0.0, 1.0).unwrap().volume().unwrap();
    assert!((v - PI * 24.0).abs() < 1e-5, "{v}");
}

#[test]
fn a_sketch_that_cannot_be_extruded_says_why() {
    let open = serde_json::json!([{ "t": "line", "id": 10, "a": 1, "b": 2 }]);
    assert!(drawn("top", open, &CORNERS).extrude(0.0, 1.0).err().unwrap().contains("no closed outline"));
}

#[test]
fn crossing_curves_split_a_sketch_into_regions() {
    let extrude = |lines: serde_json::Value, points: &[(f64, f64)], at: &[[f64; 2]]| {
        let sketch = drawn("top", lines, points);
        let solid = if at.is_empty() { sketch.extrude(0.0, 1.0) } else { sketch.extrude_regions(at, 0.0, 1.0) };
        solid.unwrap().volume().unwrap()
    };
    // A diagonal across the plate: two halves, one solid when both are taken.
    let mut cut = plate();
    cut.as_array_mut().unwrap().push(serde_json::json!({ "t": "line", "id": 14, "a": 1, "b": 3 }));
    near(extrude(cut.clone(), &CORNERS, &[]), 800.0);
    near(extrude(cut.clone(), &CORNERS, &[[30.0, 5.0]]), 400.0);
    // A circle that crosses the right side, in the middle of it.
    let mut lines = plate();
    lines.as_array_mut().unwrap().push(serde_json::json!({ "t": "circle", "id": 14, "c": 5, "r": 5.0 }));
    let points = [(0.0, 0.0), (40.0, 0.0), (40.0, 20.0), (0.0, 20.0), (40.0, 10.0)];
    near(extrude(lines.clone(), &points, &[]), 800.0 + PI * 12.5);
    near(extrude(lines.clone(), &points, &[[42.0, 10.0]]), PI * 12.5);
    near(extrude(lines, &points, &[[10.0, 10.0]]), 800.0 - PI * 12.5);
    // What Trim leaves: an arc that ends in the middle of a line, and a line with a loose end.
    let trimmed = serde_json::json!([
        { "t": "line", "id": 10, "a": 1, "b": 2 }, { "t": "arc", "id": 11, "c": 5, "a": 3, "b": 4 },
    ]);
    let points = [(-10.0, 0.0), (10.0, 0.0), (5.0, 0.0), (-5.0, 0.0), (0.0, 0.0)];
    near(extrude(trimmed, &points, &[]), PI * 12.5);
    // The same for an ellipse, whose longer radius is the second one: the right half of it.
    let half = serde_json::json!([
        { "t": "line", "id": 10, "a": 1, "b": 2 }, { "t": "ellipse", "id": 11, "c": 3, "rx": 10.0, "ry": 13.0, "rot": 0.0, "a": 1, "b": 2 },
    ]);
    near(extrude(half, &[(0.0, -13.0), (0.0, 13.0), (0.0, 0.0)], &[[5.0, 0.0]]), PI * 65.0);
    // A loose line from the outline to the hole changes nothing.
    let mut bridged = plate();
    let list = bridged.as_array_mut().unwrap();
    list.push(serde_json::json!({ "t": "circle", "id": 14, "c": 5, "r": 4.0 }));
    list.push(serde_json::json!({ "t": "line", "id": 15, "a": 1, "b": 6 }));
    let mut points = CORNERS.to_vec();
    points.push((16.0, 10.0));
    near(extrude(bridged, &points, &[]), 800.0 - PI * 16.0);
    let missing = drawn("top", plate(), &CORNERS).extrude_regions(&[[90.0, 90.0]], 0.0, 1.0);
    assert!(missing.err().unwrap().contains("no longer there"));
}

#[test]
fn changing_a_sketch_changes_the_part() {
    let mut d: Document = serde_json::from_value(serde_json::json!({ "format": 1, "name": "A" })).unwrap();
    d.run(Command::AddSketch { sketch: drawn("top", plate(), &CORNERS) }).unwrap();
    let feature = Feature::SketchExtrude { sketch: "s1".into(), from: s("0"), depth: s("3"), cut: false };
    d.run(Command::AddPart { name: s("Plate"), material: s("PLA"), color: s("#112233"), feature }).unwrap();
    let mut built = tierra_cad::model::Built::default();
    near(d.parts[0].view_again(&mut built, &d).volume, 2400.0);
    let mut wider = d.sketches[0].clone();
    wider.points[1].x = 50.0;
    wider.points[2].x = 50.0;
    d.run(Command::SetSketch { sketch: wider.clone() }).unwrap();
    near(d.parts[0].view_again(&mut built, &d).volume, 3000.0);
    assert!(d.run(Command::RemoveSketch { sketch: s("s1") }).unwrap_err().contains("Plate"));
    wider.entities.pop();
    assert!(d.run(Command::SetSketch { sketch: wider }).unwrap_err().contains("no closed outline"));
}

fn square(id: &str, x: f64, y: f64, size: f64, on: serde_json::Value) -> Command {
    let corners = [(x, y), (x + size, y), (x + size, y + size), (x, y + size)];
    let points: Vec<_> = corners.iter().enumerate().map(|(i, p)| json!({"id": i + 1, "x": p.0, "y": p.1})).collect();
    let lines: Vec<_> = (0..4).map(|i| json!({"t": "line", "id": 10 + i, "a": i + 1, "b": (i + 1) % 4 + 1})).collect();
    let mut sketch = json!({"id": id, "name": id, "plane": "top", "points": points, "entities": lines});
    if !on.is_null() {
        sketch["on"] = on;
    }
    Command::AddSketch { sketch: serde_json::from_value(sketch).unwrap() }
}

fn pull(profiles: serde_json::Value, op: Op, scope: &[&str], depth: &str, reverse: bool, through: bool) -> Command {
    let feature =
        json!({"kind": "profileExtrude", "profiles": profiles, "op": op, "depth": depth, "reverse": reverse, "through": through});
    Command::Make {
        feature: serde_json::from_value(feature).unwrap(),
        scope: scope.iter().map(|s| s.to_string()).collect(),
        name: "Block".into(),
        material: "PLA".into(),
        color: "#888888".into(),
    }
}

fn volumes(d: &Document) -> Vec<f64> {
    d.parts.iter().map(|p| p.finished(Scope::from(d)).unwrap().volume().unwrap()).collect()
}

/// The top face of a 20 × 20 × 10 block that starts at x 0, or somewhere over it.
fn top(part: &str) -> serde_json::Value {
    json!([{"kind": "face", "face": {"part": part, "normal": [0, 0, 1], "offset": 10, "at": [5, 5, 10]}}])
}

#[test]
fn extrudes_regions_and_faces() {
    let mut d: Document = serde_json::from_value(json!({"format": 1, "name": "t"})).unwrap();
    d.run(square("s1", 0.0, 0.0, 20.0, json!(null))).unwrap();
    d.run(square("s2", 5.0, 5.0, 4.0, json!(null))).unwrap();
    let block = json!([{"kind": "sketch", "sketch": "s1", "regions": [[1, 1]]}]);
    d.run(pull(block, Op::New, &[], "10", false, false)).unwrap();
    assert_eq!(d.format, 2);
    near(volumes(&d)[0], 4000.0);
    let id = d.parts[0].id.clone();

    // A face of the part, pulled further and then back into it.
    d.run(pull(top(&id), Op::Add, &[&id], "5", false, false)).unwrap();
    near(volumes(&d)[0], 6000.0);
    d.run(pull(json!([{"kind": "sketch", "sketch": "s2"}]), Op::Remove, &[&id], "1", false, true)).unwrap();
    near(volumes(&d)[0], 6000.0 - 16.0 * 15.0);
    d.run(pull(json!([{"kind": "sketch", "sketch": "s2"}]), Op::Intersect, &[&id], "3", false, false))
        .expect_err("that place is a hole now");

    // Two parts that an added extrude reaches become one.
    d.run(square("s3", 30.0, 0.0, 20.0, json!(null))).unwrap();
    d.run(pull(json!([{"kind": "sketch", "sketch": "s3"}]), Op::New, &[], "10", false, false)).unwrap();
    let other = d.parts[1].id.clone();
    d.run(square("s4", 10.0, 0.0, 30.0, json!(null))).unwrap();
    let bridge = json!([{"kind": "sketch", "sketch": "s4"}]);
    d.run(pull(bridge, Op::Add, &[&id, &other], "10", false, false)).unwrap();
    assert_eq!(d.parts.len(), 1);
}

#[test]
fn a_part_from_the_face_of_another_keeps_it() {
    let mut d: Document = serde_json::from_value(json!({"format": 1, "name": "t"})).unwrap();
    d.run(square("s1", 0.0, 0.0, 20.0, json!(null))).unwrap();
    d.run(pull(json!([{"kind": "sketch", "sketch": "s1"}]), Op::New, &[], "10", false, false)).unwrap();
    let id = d.parts[0].id.clone();
    d.run(Command::MovePart { part: id.clone(), at: ["100".into(), "0".into(), "0".into()] }).unwrap();
    d.run(pull(top(&id), Op::New, &[], "2", false, false)).unwrap();
    near(volumes(&d)[1], 800.0);
    let on = json!({"part": id, "origin": [0, 0, 10], "x": [1, 0, 0], "normal": [0, 0, 1]});
    d.run(square("s2", 2.0, 2.0, 5.0, on)).unwrap();
    d.run(pull(json!([{"kind": "sketch", "sketch": "s2"}]), Op::New, &[], "4", false, false)).unwrap();
    let last = d.parts[2].finished(Scope::from(&d)).unwrap().bounds().unwrap();
    near(last[0], 102.0);
    near(last[2], 10.0);
    assert!(d.run(Command::RemovePart { part: id }).unwrap_err().contains("pulled from"));
}

#[test]
fn picked_edges_and_faces() {
    let block = || extrude(vec![rect("20", "20", "0")], "10");
    let top = tierra_cad::solid::FaceAt { normal: [0.0, 0.0, 1.0], offset: 10.0, at: [0.0, 0.0, 10.0] };
    // One upright edge, by a point on it.
    let fillet = |points, faces| Feature::Fillet { edges: Edges::All, radius: s("2"), points, faces };
    let one = volume(vec![block(), fillet(vec![[10.0, 10.0, 5.0]], vec![])]);
    near(one, 4000.0 - (4.0 - std::f64::consts::PI) * 10.0);
    // A face stands for the edges around it: the same as the whole top.
    let around = volume(vec![block(), fillet(vec![], vec![top.clone()])]);
    near(around, volume(vec![block(), Feature::Fillet { edges: Edges::Top, radius: s("2"), points: vec![], faces: vec![] }]));
    // A shell opens the picked face.
    let shell = volume(vec![
        block(),
        Feature::Shell { open: Side::Bottom, thickness: s("2"), faces: vec![top], outward: false, closed: false },
    ]);
    near(shell, 4000.0 - 16.0 * 16.0 * 8.0);
    let gone = part(vec![block(), fillet(vec![[3.0, 3.0, 3.0]], vec![])]).finished(&Variables::new());
    assert!(gone.err().unwrap().contains("a picked edge is no longer there"));
}

#[test]
fn holes_cut_together_are_the_same_as_one_by_one() {
    let hole = |x: &str, d: &str| Feature::Hole { x: s(x), y: s("0"), diameter: s(d) };
    let plate = || extrude(vec![rect("100", "20", "0")], "10");
    let v = Variables::new();
    // The last one overlaps the one before it, so it is cut on its own.
    let mut p = part(vec![plate(), hole("-30", "6"), hole("0", "6"), hole("4", "6")]);
    let mut built = Built::default();
    let view = p.view_again(&mut built, &v);
    let r = 3.0_f64;
    let lens = 2.0 * r * r * (4.0 / (2.0 * r)).acos() - 2.0 * (4.0 * r * r - 16.0).sqrt();
    near(view.volume, 10.0 * (2000.0 - 3.0 * PI * r * r + lens));
    // A change in the middle of the holes that were cut together.
    p.features[1] = hole("-30", "8");
    let view = p.view_again(&mut built, &v);
    near(view.volume, 10.0 * (2000.0 - PI * 16.0 - 2.0 * PI * r * r + lens));
    // One that misses is still named, and the ones before it are built.
    p.features[2] = hole("200", "6");
    let view = p.view_again(&mut built, &v);
    let failure = view.failure.unwrap();
    assert_eq!((failure.feature, failure.why.as_str()), (Some(2), "the hole does not touch the part"));
    near(view.volume, 10.0 * (2000.0 - PI * 16.0));
}
