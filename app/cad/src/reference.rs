//! Planes and mate connectors of the design. Each keeps how it was made, and where that puts it now.

use crate::place::{AxisRef, PlaneRef};
use crate::sketch::Frame;
use crate::value::{Variables, eval};
use serde::{Deserialize, Serialize};
use serde_json::{Value as Json, json};

type P = [f64; 3];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Reference {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub by: Definition,
    /// Where it is. Worked out from `by` after every change.
    #[serde(default = "nowhere")]
    pub frame: Frame,
}

fn nowhere() -> Frame {
    frame([0.0; 3], [0.0, 0.0, 1.0])
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Definition {
    /// A plane at a distance from another one or from a flat face.
    Offset {
        from: PlaneRef,
        distance: String,
    },
    /// Halfway between two parallel planes, or the one that halves the angle of two that cross.
    Mid {
        a: PlaneRef,
        b: PlaneRef,
    },
    ThreePoints {
        a: P,
        b: P,
        c: P,
    },
    /// Through a point, across a line.
    Normal {
        at: P,
        axis: AxisRef,
    },
    /// A plane turned around a line, in degrees.
    Angle {
        axis: AxisRef,
        from: PlaneRef,
        angle: String,
    },
    /// Parallel to a plane, through a point.
    Through {
        from: PlaneRef,
        at: P,
    },
    /// A mate connector: a point, the way its Z looks, and how far X is turned around it.
    Mate {
        at: P,
        axis: AxisRef,
        offset: [String; 3],
        #[serde(default)]
        flip: bool,
        turn: String,
    },
}

impl Definition {
    pub fn is_mate(&self) -> bool {
        matches!(self, Self::Mate { .. })
    }
}

fn dot(a: P, b: P) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn cross(a: P, b: P) -> P {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

fn unit(v: P) -> Option<P> {
    let l = dot(v, v).sqrt();
    (l.is_finite() && l > 1e-9).then(|| v.map(|c| c / l))
}

/// The frame of a plane, with x to the right as on the three standard ones.
fn frame(origin: P, normal: P) -> Frame {
    let x = unit(cross([0.0, 0.0, 1.0], normal)).filter(|_| normal[2].abs() < 0.999_999).unwrap_or([1.0, 0.0, 0.0]);
    Frame { part: String::new(), origin, x, normal }
}

/// Turns `v` around the unit `axis` by `angle` radians.
fn turned(v: P, axis: P, angle: f64) -> P {
    let (s, c) = angle.sin_cos();
    let side = cross(axis, v);
    let along = dot(axis, v) * (1.0 - c);
    [0, 1, 2].map(|i| v[i] * c + side[i] * s + axis[i] * along)
}

impl Definition {
    pub fn place(&self, v: &Variables) -> Result<Frame, String> {
        Ok(match self {
            Self::Offset { from, distance } => {
                let (n, d) = from.plane()?;
                let far = d + eval(distance, v)?;
                frame(n.map(|c| c * far), n)
            }
            Self::Mid { a, b } => {
                let ((na, da), (mut nb, mut db)) = (a.plane()?, b.plane()?);
                // Two faces that look at each other count as looking the same way.
                if dot(na, nb) < -0.999_999 {
                    (nb, db) = (nb.map(|c| -c), -db);
                }
                if dot(na, nb) > 0.999_999 {
                    return Ok(frame(na.map(|c| c * (da + db) / 2.0), na));
                }
                let n = unit([0, 1, 2].map(|i| na[i] - nb[i])).ok_or("there is no plane between these two")?;
                // A point on the line where they cross.
                let line = cross(na, nb);
                let (u, w) = (cross(nb, line), cross(line, na));
                let k = dot(line, line);
                let origin = [0, 1, 2].map(|i| (u[i] * da + w[i] * db) / k);
                frame(origin, n)
            }
            Self::ThreePoints { a, b, c } => {
                let (p, q) = ([0, 1, 2].map(|i| b[i] - a[i]), [0, 1, 2].map(|i| c[i] - a[i]));
                frame(*a, unit(cross(p, q)).ok_or("the three points are on one line")?)
            }
            Self::Normal { at, axis } => frame(*at, axis.line()?.1),
            Self::Angle { axis, from, angle } => {
                let ((at, way), (n, _)) = (axis.line()?, from.plane()?);
                frame(at, turned(n, way, eval(angle, v)?.to_radians()))
            }
            Self::Through { from, at } => frame(*at, from.plane()?.0),
            Self::Mate { at, axis, offset, flip, turn } => {
                let way = axis.line()?.1;
                let normal = if *flip { way.map(|c| -c) } else { way };
                let mut out = frame(*at, normal);
                out.x = turned(out.x, normal, eval(turn, v)?.to_radians());
                let y = cross(normal, out.x);
                let shift = [eval(&offset[0], v)?, eval(&offset[1], v)?, eval(&offset[2], v)?];
                out.origin = [0, 1, 2].map(|i| at[i] + out.x[i] * shift[0] + y[i] * shift[1] + normal[i] * shift[2]);
                out
            }
        })
    }
}

/// Puts every value that was taken from a plane or mate connector where that one is now.
pub fn follow(value: &mut Json, references: &[Reference]) {
    match value {
        Json::Array(list) => list.iter_mut().for_each(|v| follow(v, references)),
        // What was derived from another project has planes of its own.
        Json::Object(map) if map.get("kind").and_then(Json::as_str) == Some("derived") => {}
        Json::Object(map) => {
            map.values_mut().for_each(|v| follow(v, references));
            let found = map.get("reference").and_then(Json::as_str).and_then(|id| references.iter().find(|r| r.id == id));
            let Some(Frame { origin, normal, .. }) = found.map(|r| r.frame.clone()) else { return };
            match map.get("kind").and_then(Json::as_str) {
                Some("face") => {
                    map.insert("normal".into(), json!(normal));
                    map.insert("offset".into(), json!(dot(origin, normal)));
                }
                Some("line") => {
                    map.insert("at".into(), json!(origin));
                    map.insert("dir".into(), json!(normal));
                }
                _ => {}
            }
        }
        _ => {}
    }
}

/// Whether anything in `value` is taken from the reference `id`.
pub fn used(value: &Json, id: &str) -> bool {
    match value {
        Json::Array(list) => list.iter().any(|v| used(v, id)),
        Json::Object(map) if map.get("kind").and_then(Json::as_str) == Some("derived") => false,
        Json::Object(map) => map.get("reference").and_then(Json::as_str) == Some(id) || map.values().any(|v| used(v, id)),
        _ => false,
    }
}
