//! Curves and surfaces, against lengths and areas worked out by hand.

use std::f64::consts::PI;
use tierra_cad::body::{Body, Source, build};
use tierra_cad::command::Command;
use tierra_cad::model::Document;
use tierra_cad::solid::Solid;

fn empty() -> Document {
    serde_json::from_str(r#"{"format":1,"name":"Test"}"#).unwrap()
}

fn body(tool: &str, picks: &[&[Source]], values: &[(&str, &str)]) -> Body {
    Body {
        id: String::new(),
        name: String::new(),
        tool: tool.into(),
        picks: picks.iter().map(|p| p.to_vec()).collect(),
        values: values.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect(),
    }
}

fn all(of: &str) -> Source {
    Source { of: of.into(), at: None, face: false }
}

fn edge(of: &str, at: [f64; 3]) -> Source {
    Source { of: of.into(), at: Some(at), face: false }
}

fn add(d: &mut Document, b: Body) -> Solid {
    d.run(Command::AddBody { body: b }).unwrap();
    build(d).pop().unwrap().1.unwrap()
}

fn close(a: f64, b: f64, by: f64) {
    assert!((a - b).abs() <= by, "{a} is not {b}");
}

/// A straight line from a to b.
fn line(d: &mut Document, points: &str) -> String {
    add(d, body("spline", &[], &[("points", points)]));
    d.bodies.last().unwrap().id.clone()
}

#[test]
fn a_helix_is_as_long_as_its_turns() {
    let mut d = empty();
    let s = add(&mut d, body("helix", &[], &[("radius", "10"), ("height", "20"), ("turns", "4")]));
    close(s.length(), ((8.0 * PI * 10.0).powi(2) + 400.0).sqrt(), 1e-3);
    assert_eq!(d.bodies[0].name, "Helix 1");
    assert_eq!(d.format, 5);
    let cone = add(&mut d, body("helix", &[], &[("radius", "10"), ("end", "4"), ("by", "Pitch"), ("pitch", "5")]));
    close(cone.bounds().unwrap()[5], 30.0, 1e-2);
}

#[test]
fn routes_bend_with_the_radius() {
    let mut d = empty();
    let s = add(&mut d, body("routing", &[], &[("radius", "5"), ("points", "0,0,0\n20,0,0\n20,20,0")]));
    close(s.length(), 30.0 + 5.0 * PI / 2.0, 1e-6);
}

#[test]
fn curves_trim_join_and_bridge() {
    let mut d = empty();
    let a = line(&mut d, "0,0,0\n10,0,0");
    let b = line(&mut d, "20,0,0\n30,0,0");
    let trimmed = add(&mut d, body("trim", &[&[all(&a)]], &[("position", "25")]));
    close(trimmed.length(), 2.5, 1e-6);
    let bridge = add(&mut d, body("bridging", &[&[all(&a)], &[all(&b)]], &[("finish", "Curvature")]));
    close(bridge.length(), 10.0, 1e-6);
    let id = d.bodies.last().unwrap().id.clone();
    let whole = add(&mut d, body("composite", &[&[all(&a), all(&id), all(&b)]], &[]));
    close(whole.length(), 30.0, 1e-6);
    let moved = add(&mut d, body("editCurve", &[&[all(&a)]], &[("point", "2"), ("x", "5")]));
    close(moved.length(), 15.0, 1e-6);
    // What others are made from stays.
    assert!(d.run(Command::RemoveBody { body: a }).is_err());
}

#[test]
fn surfaces_from_curves() {
    let mut d = empty();
    let a = line(&mut d, "0,0,0\n10,0,0");
    let b = line(&mut d, "0,10,0\n10,10,0");
    let flat = add(&mut d, body("boundary", &[&[all(&a), all(&b)]], &[]));
    close(flat.area(), 100.0, 1e-3);
    let top = d.bodies.last().unwrap().id.clone();
    let up = add(&mut d, body("offsetSurface", &[&[all(&top)]], &[("distance", "4")]));
    close(up.area(), 100.0, 1e-3);
    close(up.bounds().unwrap()[2].abs(), 4.0, 1e-6);
    let wall = add(&mut d, body("ruled", &[&[edge(&top, [5.0, 0.0, 0.0])]], &[("distance", "3")]));
    close(wall.area(), 30.0, 1e-2);
    let longer = add(&mut d, body("moveBoundary", &[&[edge(&top, [10.0, 5.0, 0.0])]], &[("distance", "5")]));
    close(longer.area(), 150.0, 1e-2);
    let shorter =
        add(&mut d, body("moveBoundary", &[&[edge(&top, [10.0, 5.0, 0.0])]], &[("distance", "5"), ("operation", "Trim")]));
    close(shorter.area(), 50.0, 1e-2);
    let face = Source { of: top.clone(), at: Some([5.0, 5.0, 0.0]), face: true };
    let across = add(&mut d, body("isoparametric", &[std::slice::from_ref(&face)], &[]));
    close(across.length(), 10.0, 1e-3);
    let inside = add(&mut d, body("offsetCurve", &[&[edge(&top, [5.0, 0.0, 0.0])], &[face]], &[("distance", "2")]));
    close(inside.length(), 10.0, 1e-3);
}

#[test]
fn surfaces_cross() {
    let mut d = empty();
    let a = line(&mut d, "0,0,0\n10,0,0");
    let b = line(&mut d, "0,10,0\n10,10,0");
    let c = line(&mut d, "0,5,-5\n10,5,-5");
    let e = line(&mut d, "0,5,5\n10,5,5");
    add(&mut d, body("boundary", &[&[all(&a), all(&b)]], &[]));
    let flat = d.bodies.last().unwrap().id.clone();
    add(&mut d, body("boundary", &[&[all(&c), all(&e)]], &[]));
    let up = d.bodies.last().unwrap().id.clone();
    let cross = add(&mut d, body("intersection", &[&[all(&flat)], &[all(&up)]], &[]));
    close(cross.length(), 10.0, 1e-3);
    let trimmed = add(&mut d, body("mutualTrim", &[&[all(&flat)], &[all(&up)]], &[]));
    close(trimmed.area(), 100.0, 1e-2);
}

#[test]
fn points_make_a_surface_and_an_isocline() {
    let mut d = empty();
    let s = add(&mut d, body("constrained", &[], &[("points", "0,0,0\n10,0,0\n10,10,0\n0,10,0\n5,5,2")]));
    assert!(s.area() > 90.0);
    let id = d.bodies[0].id.clone();
    let level = add(&mut d, body("isocline", &[&[all(&id)]], &[("angle", "80")]));
    assert!(level.length() > 1.0);
}

fn sketch(d: &mut Document, plane: &str) -> String {
    let drawn = format!(
        r#"{{"plane":"{plane}","points":[{{"id":1,"x":0,"y":0}},{{"id":2,"x":10,"y":0}}],"entities":[{{"t":"line","id":3,"a":1,"b":2}}]}}"#
    );
    d.run(Command::AddSketch { sketch: serde_json::from_str(&drawn).unwrap() }).unwrap();
    d.sketches.last().unwrap().id.clone()
}

#[test]
fn a_projected_curve_is_where_two_sketches_meet() {
    let mut d = empty();
    let (top, front) = (sketch(&mut d, "top"), sketch(&mut d, "front"));
    let s = add(&mut d, body("projected", &[&[all(&top)], &[all(&front)]], &[]));
    close(s.length(), 10.0, 1e-3);
}

#[test]
fn fill_closes_an_outline() {
    let mut d = empty();
    let sides = ["0,0,0\n10,0,0", "10,0,0\n10,10,0", "10,10,0\n0,10,0", "0,10,0\n0,0,0"].map(|p| all(&line(&mut d, p)));
    close(add(&mut d, body("fill", &[&sides], &[])).area(), 100.0, 1e-2);
}
