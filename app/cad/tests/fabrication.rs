//! Frames and sheet metal, against volumes worked out by hand.

use std::f64::consts::PI;
use tierra_cad::command::Command;
use tierra_cad::model::{Document, Feature};
use tierra_cad::solid::FaceAt;

/// A project with one sketch of the lines through `points`.
fn drawn(points: &[[f64; 2]], closed: bool) -> Document {
    let mut d: Document = serde_json::from_str(r#"{"format":1,"name":"Test"}"#).unwrap();
    let list: Vec<String> =
        points.iter().enumerate().map(|(i, p)| format!(r#"{{"id":{},"x":{},"y":{}}}"#, i + 1, p[0], p[1])).collect();
    let count = if closed { points.len() } else { points.len() - 1 };
    let lines: Vec<String> = (0..count)
        .map(|i| format!(r#"{{"t":"line","id":{},"a":{},"b":{}}}"#, 100 + i, i + 1, (i + 1) % points.len() + 1))
        .collect();
    let sketch = format!(r#"{{"points":[{}],"entities":[{}]}}"#, list.join(","), lines.join(","));
    d.run(Command::AddSketch { sketch: serde_json::from_str(&sketch).unwrap() }).unwrap();
    d
}

fn part(d: &mut Document, feature: Feature) {
    d.run(Command::AddPart { name: "P".into(), material: "PLA".into(), color: "#ffffff".into(), feature }).unwrap();
}

fn add(d: &mut Document, feature: Feature) {
    d.run(Command::AddFeature { part: "p1".into(), feature }).unwrap();
}

fn volume(d: &Document) -> f64 {
    d.parts[0].finished(d).unwrap().volume().unwrap()
}

fn close(a: f64, b: f64, by: f64) {
    assert!((a - b).abs() <= by, "{a} is not {b}");
}

fn frame(corner: &str) -> Feature {
    Feature::Frame { sketch: "s1".into(), profile: "square".into(), size: "4".into(), wall: "1".into(), corner: corner.into() }
}

#[test]
fn a_frame_closes_at_its_corners() {
    // A tube of 4 with a wall of 1 has 12 mm² of section, along 2 × (40 + 30) of centerline.
    let mut d = drawn(&[[0.0, 0.0], [40.0, 0.0], [40.0, 30.0], [0.0, 30.0]], true);
    part(&mut d, frame("miter"));
    close(volume(&d), 12.0 * 140.0, 1e-6);
    assert_eq!(d.format, 7);
    d.run(Command::SetFeature { part: "p1".into(), index: 0, feature: frame("butt") }).unwrap();
    close(volume(&d), 12.0 * 140.0, 40.0);
}

#[test]
fn caps_and_gussets_add_to_a_frame() {
    let mut d = drawn(&[[0.0, 0.0], [30.0, 0.0], [30.0, 30.0]], false);
    part(&mut d, frame("miter"));
    let before = volume(&d);
    let end = FaceAt { normal: [-1.0, 0.0, 0.0], offset: 0.0, at: [0.0, 1.5, 0.0] };
    add(&mut d, Feature::EndCap { faces: vec![end], thickness: "1".into() });
    close(volume(&d), before + 16.0, 1e-6);
    let a = FaceAt { normal: [0.0, 1.0, 0.0], offset: 2.0, at: [15.0, 2.0, 0.0] };
    let b = FaceAt { normal: [-1.0, 0.0, 0.0], offset: -28.0, at: [28.0, 15.0, 0.0] };
    add(&mut d, Feature::Gusset { faces: vec![a, b], size: "6".into(), thickness: "2".into() });
    close(volume(&d), before + 16.0 + 36.0, 1e-6);
}

fn plate() -> Document {
    let mut d = drawn(&[[0.0, 0.0], [40.0, 0.0], [40.0, 20.0], [0.0, 20.0]], true);
    part(&mut d, Feature::SheetMetal { sketch: "s1".into(), regions: vec![], thickness: "2".into(), k: "0.5".into() });
    d
}

#[test]
fn a_flange_bends_up_and_lies_flat_again() {
    let mut d = plate();
    // The top edge at x = 40, so the bend goes up.
    add(&mut d, Feature::Flange { at: [40.0, 10.0, 2.0], length: "10".into(), angle: "90".into(), radius: "3".into() });
    let bend = PI / 2.0 * (25.0 - 9.0) / 2.0;
    close(volume(&d), 40.0 * 20.0 * 2.0 + (bend + 20.0) * 20.0, 1e-6);
    let b = d.parts[0].finished(&d).unwrap().bounds().unwrap();
    close(b[3], 45.0, 1e-6);
    close(b[5], 15.0, 1e-6);
    let flat = d.parts[0].flat(&d).unwrap();
    close(flat.bounds().unwrap()[3], 40.0 + PI / 2.0 * 4.0 + 10.0, 1e-6);
    close(flat.bounds().unwrap()[5], 2.0, 1e-6);
    // A second bend, on the wall of the first, goes on in the same direction.
    add(&mut d, Feature::Flange { at: [43.0, 10.0, 15.0], length: "5".into(), angle: "90".into(), radius: "3".into() });
    close(d.parts[0].flat(&d).unwrap().bounds().unwrap()[3], 40.0 + 2.0 * (PI / 2.0 * 4.0) + 15.0, 1e-6);
}

#[test]
fn hems_and_jogs() {
    let mut d = plate();
    add(&mut d, Feature::Flange { at: [40.0, 10.0, 2.0], length: "6".into(), angle: "180".into(), radius: "0.5".into() });
    close(d.parts[0].finished(&d).unwrap().bounds().unwrap()[5], 5.0, 1e-6);
    add(&mut d, Feature::Jog { at: [0.0, 10.0, 2.0], offset: "10".into(), length: "8".into(), radius: "1".into() });
    let b = d.parts[0].finished(&d).unwrap().bounds().unwrap();
    close(b[5], 12.0, 1e-6);
    close(b[0], -(3.0 + 8.0 + 3.0 - 2.0), 1.01);
}
