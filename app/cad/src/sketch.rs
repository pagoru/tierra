//! Sketches: curves drawn on a plane, and the regions they close that can be extruded.
//! The window keeps the constraints true while drawing. The core stores them, and works from the points.

use crate::solid::Solid;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::f64::consts::TAU;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Plane {
    #[default]
    Top,
    Front,
    Right,
}

/// A plane in space: its origin, the direction of x, and its normal. y is normal × x.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Frame {
    /// The part whose face it was taken from: the numbers are in that part's own space.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub part: String,
    pub origin: [f64; 3],
    pub x: [f64; 3],
    pub normal: [f64; 3],
}

impl Frame {
    fn numbers(&self) -> [f64; 9] {
        let mut n = [0.0; 9];
        n[..3].copy_from_slice(&self.origin);
        n[3..6].copy_from_slice(&self.x);
        n[6..].copy_from_slice(&self.normal);
        n
    }

    pub(crate) fn square(&self) -> bool {
        let dot = |a: [f64; 3], b: [f64; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        self.origin.iter().all(|v| v.is_finite())
            && (dot(self.x, self.x) - 1.0).abs() < 1e-6
            && (dot(self.normal, self.normal) - 1.0).abs() < 1e-6
            && dot(self.x, self.normal).abs() < 1e-6
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub id: u32,
    pub x: f64,
    pub y: f64,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub fixed: bool,
}

/// Points are named by their id. `cons` marks construction geometry, which is never extruded.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "t")]
pub enum Entity {
    Line {
        id: u32,
        a: u32,
        b: u32,
        #[serde(default)]
        cons: bool,
    },
    Circle {
        id: u32,
        c: u32,
        r: f64,
        #[serde(default)]
        cons: bool,
    },
    /// Counterclockwise from a to b around c.
    Arc {
        id: u32,
        c: u32,
        a: u32,
        b: u32,
        #[serde(default)]
        cons: bool,
    },
    Ellipse {
        id: u32,
        c: u32,
        rx: f64,
        ry: f64,
        /// Radians.
        rot: f64,
        /// With both, only the part counterclockwise from a to b.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        a: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        b: Option<u32>,
        #[serde(default)]
        cons: bool,
    },
    Bezier {
        id: u32,
        ids: Vec<u32>,
        #[serde(default)]
        cons: bool,
    },
    /// A smooth curve through its points (Catmull-Rom).
    Spline {
        id: u32,
        ids: Vec<u32>,
        #[serde(default)]
        cons: bool,
    },
    Point {
        id: u32,
        c: u32,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Constraint {
    pub t: String,
    pub e: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub f: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Dimension {
    pub id: u32,
    pub t: String,
    pub v: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub e: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub f: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub a: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub b: Option<u32>,
    /// Where the number is shown.
    pub at: [f64; 2],
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Sketch {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub plane: Plane,
    /// Drawn on a face of a part instead of `plane`. In the space of the 3D view.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub on: Option<Frame>,
    /// The plane of the design that `on` follows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
    #[serde(default)]
    pub points: Vec<Point>,
    #[serde(default)]
    pub entities: Vec<Entity>,
    #[serde(default)]
    pub constraints: Vec<Constraint>,
    #[serde(default)]
    pub dimensions: Vec<Dimension>,
}

type P = [f64; 2];

/// A piece of an outline, with its points worked out.
#[derive(Clone, Debug)]
enum Curve {
    Line(P, P),
    /// Start, a point on the way, end.
    Arc(P, P, P),
    Circle(P, f64),
    /// Center, radii, turn, and for an arc where it starts and ends in its parameter.
    Ellipse(P, f64, f64, f64, Option<(f64, f64)>),
    Bezier(Vec<P>),
}

const JOINED: f64 = 1e-4;

fn near(a: P, b: P) -> bool {
    (a[0] - b[0]).hypot(a[1] - b[1]) < JOINED
}

impl Curve {
    /// Points along it, close enough to measure with.
    fn points(&self) -> Vec<P> {
        const STEPS: usize = 64;
        let each = |f: &dyn Fn(f64) -> P| (0..=STEPS).map(|i| f(i as f64 / STEPS as f64)).collect();
        match self {
            Self::Line(a, b) => vec![*a, *b],
            Self::Circle(c, r) => each(&|t| [c[0] + r * (t * TAU).cos(), c[1] + r * (t * TAU).sin()]),
            Self::Ellipse(c, rx, ry, rot, span) => each(&|t| {
                let (from, to) = span.unwrap_or((0.0, TAU));
                let at = from + (to - from) * t;
                let (x, y) = (rx * at.cos(), ry * at.sin());
                [c[0] + x * rot.cos() - y * rot.sin(), c[1] + x * rot.sin() + y * rot.cos()]
            }),
            Self::Arc(a, m, b) => {
                let d = 2.0 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
                if d.abs() < 1e-12 {
                    return vec![*a, *b];
                }
                let q = |p: &P| p[0] * p[0] + p[1] * p[1];
                let c = [
                    (q(a) * (m[1] - b[1]) + q(m) * (b[1] - a[1]) + q(b) * (a[1] - m[1])) / d,
                    (q(a) * (b[0] - m[0]) + q(m) * (a[0] - b[0]) + q(b) * (m[0] - a[0])) / d,
                ];
                let angle = |p: &P| (p[1] - c[1]).atan2(p[0] - c[0]);
                let (r, start) = ((a[0] - c[0]).hypot(a[1] - c[1]), angle(a));
                let mut sweep = (angle(b) - start).rem_euclid(TAU);
                if (angle(m) - start).rem_euclid(TAU) > sweep {
                    sweep -= TAU;
                }
                each(&|t| [c[0] + r * (start + sweep * t).cos(), c[1] + r * (start + sweep * t).sin()])
            }
            Self::Bezier(poles) => each(&|t| {
                let mut p = poles.clone();
                while p.len() > 1 {
                    p = p.windows(2).map(|w| [0, 1].map(|i| w[0][i] + (w[1][i] - w[0][i]) * t)).collect();
                }
                p[0]
            }),
        }
    }

    /// As occ.cpp reads it: the kind, how many numbers follow, and the numbers.
    fn encode(&self, out: &mut Vec<f64>) {
        let (kind, numbers): (f64, Vec<f64>) = match self {
            Self::Line(a, b) => (0.0, [*a, *b].concat()),
            Self::Arc(a, m, b) => (1.0, [*a, *m, *b].concat()),
            Self::Circle(c, r) => (2.0, vec![c[0], c[1], *r]),
            Self::Ellipse(c, rx, ry, rot, span) => {
                let mut n = vec![c[0], c[1], *rx, *ry, *rot];
                n.extend(span.iter().flat_map(|&(from, to)| [from, to]));
                (3.0, n)
            }
            Self::Bezier(p) => (4.0, p.concat()),
        };
        out.extend([kind, numbers.len() as f64]);
        out.extend(numbers);
    }
}

impl Sketch {
    /// Everything it names must be there, and every number must be a number.
    pub fn check(&self) -> Result<(), String> {
        let broken = || "the sketch is broken".to_string();
        if self.points.len() > 20_000 || self.entities.len() > 10_000 {
            return Err("the sketch is too large".into());
        }
        if self.on.as_ref().is_some_and(|f| !f.square()) {
            return Err("the sketch is broken".into());
        }
        let points = self.by_id();
        if points.len() != self.points.len() || self.points.iter().any(|p| !p.x.is_finite() || !p.y.is_finite()) {
            return Err(broken());
        }
        for e in &self.entities {
            let (ids, sizes): (Vec<u32>, Vec<f64>) = match e {
                Entity::Line { a, b, .. } => (vec![*a, *b], vec![]),
                Entity::Arc { c, a, b, .. } => (vec![*c, *a, *b], vec![]),
                Entity::Circle { c, r, .. } => (vec![*c], vec![*r]),
                Entity::Ellipse { c, rx, ry, rot, a, b, .. } if a.is_some() == b.is_some() => {
                    ([Some(*c), *a, *b].into_iter().flatten().collect(), vec![*rx, *ry, rot.abs() + 1.0])
                }
                Entity::Ellipse { .. } => return Err(broken()),
                Entity::Bezier { ids, .. } | Entity::Spline { ids, .. } if (2..=25).contains(&ids.len()) => (ids.clone(), vec![]),
                Entity::Bezier { .. } | Entity::Spline { .. } => return Err("a curve needs 2 to 25 points".into()),
                Entity::Point { c, .. } => (vec![*c], vec![]),
            };
            if ids.iter().any(|id| !points.contains_key(id)) || sizes.iter().any(|s| !(s.is_finite() && *s > 0.0)) {
                return Err(broken());
            }
        }
        Ok(())
    }

    fn by_id(&self) -> HashMap<u32, P> {
        self.points.iter().map(|p| (p.id, [p.x, p.y])).collect()
    }

    fn curves(&self) -> Result<Vec<Curve>, String> {
        self.check()?;
        let points = self.by_id();
        let at = |id: &u32| points[id];
        let mut curves = Vec::new();
        for e in &self.entities {
            match e {
                Entity::Line { a, b, cons: false, .. } if !near(at(a), at(b)) => curves.push(Curve::Line(at(a), at(b))),
                Entity::Arc { c, a, b, cons: false, .. } => {
                    let (c, a, b) = (at(c), at(a), at(b));
                    let r = (a[0] - c[0]).hypot(a[1] - c[1]);
                    let start = (a[1] - c[1]).atan2(a[0] - c[0]);
                    let sweep = ((b[1] - c[1]).atan2(b[0] - c[0]) - start).rem_euclid(TAU);
                    if near(a, b) {
                        curves.push(Curve::Circle(c, r));
                    } else {
                        let half = start + sweep / 2.0;
                        curves.push(Curve::Arc(a, [c[0] + r * half.cos(), c[1] + r * half.sin()], b));
                    }
                }
                Entity::Circle { c, r, cons: false, .. } => curves.push(Curve::Circle(at(c), *r)),
                Entity::Ellipse { c, rx, ry, rot, a, b, cons: false, .. } => {
                    let c = at(c);
                    let angle = |id: &u32| {
                        let (p, (sin, cos)) = (at(id), rot.sin_cos());
                        let (x, y) = (p[0] - c[0], p[1] - c[1]);
                        ((y * cos - x * sin) / ry).atan2((x * cos + y * sin) / rx)
                    };
                    let span = a.as_ref().zip(b.as_ref()).filter(|(a, b)| !near(at(a), at(b))).map(|(a, b)| {
                        let from = angle(a);
                        (from, from + (angle(b) - from).rem_euclid(TAU))
                    });
                    curves.push(Curve::Ellipse(c, *rx, *ry, *rot, span));
                }
                Entity::Bezier { ids, cons: false, .. } => curves.push(Curve::Bezier(ids.iter().map(at).collect())),
                Entity::Spline { ids, cons: false, .. } => {
                    let q: Vec<P> = ids.iter().map(at).collect();
                    for i in 0..q.len() - 1 {
                        let (a, b, d) = (q[i.saturating_sub(1)], q[i], q[i + 1]);
                        let f = *q.get(i + 2).unwrap_or(&d);
                        let near_b = [b[0] + (d[0] - a[0]) / 6.0, b[1] + (d[1] - a[1]) / 6.0];
                        let near_d = [d[0] - (f[0] - b[0]) / 6.0, d[1] - (f[1] - b[1]) / 6.0];
                        curves.push(Curve::Bezier(vec![b, near_b, near_d, d]));
                    }
                }
                _ => {}
            }
        }
        Ok(curves)
    }

    pub fn frame(&self) -> Frame {
        let (x, normal) = match self.plane {
            Plane::Top => ([1.0, 0.0, 0.0], [0.0, 0.0, 1.0]),
            // Front looks along +Y and right along -X: x is to the right and y is up, as drawn.
            Plane::Front => ([1.0, 0.0, 0.0], [0.0, -1.0, 0.0]),
            Plane::Right => ([0.0, 1.0, 0.0], [1.0, 0.0, 0.0]),
        };
        self.on.clone().unwrap_or(Frame { part: String::new(), origin: [0.0; 3], x, normal })
    }

    /// Its straight lines in space, each as its two ends.
    pub fn lines(&self) -> Vec<[f64; 6]> {
        let points = self.by_id();
        let frame = self.frame();
        let n = frame.normal;
        let x = frame.x;
        let y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
        let at = |id: &u32| {
            let p = points.get(id).copied().unwrap_or_default();
            [0, 1, 2].map(|i| frame.origin[i] + x[i] * p[0] + y[i] * p[1])
        };
        let line = |e: &Entity| match e {
            Entity::Line { a, b, cons: false, .. } => {
                let (a, b) = (at(a), at(b));
                Some([a[0], a[1], a[2], b[0], b[1], b[2]])
            }
            _ => None,
        };
        self.entities.iter().filter_map(line).collect()
    }

    /// Its curves as one line of points in space, joined end to end from the first one drawn.
    pub fn path(&self) -> Result<Vec<[f64; 3]>, String> {
        let mut left: Vec<Vec<P>> = self.curves()?.iter().map(Curve::points).collect();
        if left.is_empty() {
            return Ok(Vec::new());
        }
        let mut path = left.remove(0);
        loop {
            let (first, last) = (path[0], path[path.len() - 1]);
            let found = left.iter().position(|c| [c[0], c[c.len() - 1]].iter().any(|e| near(*e, first) || near(*e, last)));
            let Some(i) = found else { break };
            let mut next = left.remove(i);
            let end = next[next.len() - 1];
            if near(next[0], last) {
                path.extend(next.into_iter().skip(1));
            } else if near(end, last) {
                next.reverse();
                path.extend(next.into_iter().skip(1));
            } else {
                if near(next[0], first) {
                    next.reverse();
                }
                next.pop();
                next.append(&mut path);
                path = next;
            }
        }
        let frame = self.frame();
        let (x, n) = (frame.x, frame.normal);
        let y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
        Ok(path.into_iter().map(|p| [0, 1, 2].map(|i| frame.origin[i] + x[i] * p[0] + y[i] * p[1])).collect())
    }

    /// Its drawn curves as shapes, where they are in space.
    pub fn wires(&self) -> Result<Solid, String> {
        let mut data = Vec::new();
        for c in self.curves()? {
            c.encode(&mut data);
        }
        if data.is_empty() {
            return Err(format!("{} has no curves", self.name));
        }
        Solid::wires(&data, &self.frame().numbers())
    }

    fn prisms(&self, at: &[[f64; 2]], from: f64, depth: f64) -> Result<Solid, String> {
        let data = self.encoded(self.curves()?);
        Solid::regions(&data, &self.frame().numbers(), from, depth, at).map_err(|why| self.explain(why))
    }

    fn encoded(&self, curves: Vec<Curve>) -> Vec<f64> {
        let mut data = Vec::new();
        for c in curves {
            c.encode(&mut data);
        }
        data
    }

    /// The faces of the picked regions, or of every region but the holes.
    pub fn faces(&self, at: &[[f64; 2]]) -> Result<Solid, String> {
        let data = self.encoded(self.curves()?);
        Solid::sketch_faces(&data, &self.frame().numbers(), at).map_err(|why| self.explain(why))
    }

    /// Its curves joined end to end into chains, without construction geometry.
    pub fn chains(&self) -> Result<Solid, String> {
        let data = self.encoded(self.curves()?);
        Solid::sketch_wires(&data, &self.frame().numbers()).map_err(|why| self.explain(why))
    }

    /// Two points in space of a line, construction or not: an axis to turn about.
    pub fn line(&self, id: u32) -> Result<([f64; 3], [f64; 3]), String> {
        self.check()?;
        let points = self.by_id();
        let (a, b) = self
            .entities
            .iter()
            .find_map(|e| match e {
                Entity::Line { id: i, a, b, .. } if *i == id => Some((points[a], points[b])),
                _ => None,
            })
            .ok_or(format!("the axis is no longer a line of {}", self.name))?;
        let f = self.frame();
        let y = [
            f.normal[1] * f.x[2] - f.normal[2] * f.x[1],
            f.normal[2] * f.x[0] - f.normal[0] * f.x[2],
            f.normal[0] * f.x[1] - f.normal[1] * f.x[0],
        ];
        let space = |p: P| [0, 1, 2].map(|i| f.origin[i] + f.x[i] * p[0] + y[i] * p[1]);
        Ok((space(a), space(b)))
    }

    fn explain(&self, why: String) -> String {
        if why.contains("no closed outline") {
            format!("{} has no closed outline to extrude", self.name)
        } else if why.contains("picked region") {
            format!("a picked region of {} is no longer there", self.name)
        } else {
            why
        }
    }

    /// Pulls every region up from `from` along the plane. An outline inside another is a hole, and so on.
    /// Curves that cross split the drawing into regions; loose ends are left out.
    pub fn extrude(&self, from: f64, depth: f64) -> Result<Solid, String> {
        self.prisms(&[], from, depth)
    }

    /// Only the regions that hold these points.
    pub fn extrude_regions(&self, at: &[[f64; 2]], from: f64, depth: f64) -> Result<Solid, String> {
        if at.is_empty() {
            return Err("pick a region".into());
        }
        self.prisms(at, from, depth)
    }
}
