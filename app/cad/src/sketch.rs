//! Sketches: curves drawn on a plane, and the closed outlines that can be extruded.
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

    fn square(&self) -> bool {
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
    Ellipse(P, f64, f64, f64),
    Bezier(Vec<P>),
}

const JOINED: f64 = 1e-4;

fn near(a: P, b: P) -> bool {
    (a[0] - b[0]).hypot(a[1] - b[1]) < JOINED
}

impl Curve {
    /// Where an open curve starts and ends.
    fn ends(&self) -> Option<(P, P)> {
        match self {
            Self::Line(a, b) | Self::Arc(a, _, b) => Some((*a, *b)),
            Self::Bezier(p) => Some((p[0], p[p.len() - 1])),
            Self::Circle(..) | Self::Ellipse(..) => None,
        }
    }

    fn reversed(mut self) -> Self {
        match &mut self {
            Self::Line(a, b) | Self::Arc(a, _, b) => std::mem::swap(a, b),
            Self::Bezier(p) => p.reverse(),
            _ => {}
        }
        self
    }

    /// Moves the start exactly onto `to`, which it already touches.
    fn start_at(&mut self, to: P) {
        match self {
            Self::Line(a, _) | Self::Arc(a, _, _) => *a = to,
            Self::Bezier(p) => p[0] = to,
            _ => {}
        }
    }

    /// For telling which outline is inside which.
    fn sample(&self, out: &mut Vec<P>) {
        const N: usize = 48;
        match self {
            Self::Line(a, _) => out.push(*a),
            Self::Arc(a, m, b) => out.extend([*a, *m, *b]),
            Self::Circle(c, r) => Self::Ellipse(*c, *r, *r, 0.0).sample(out),
            Self::Ellipse(c, rx, ry, rot) => out.extend((0..N).map(|i| {
                let t = i as f64 / N as f64 * TAU;
                let (u, v) = (rx * t.cos(), ry * t.sin());
                [c[0] + u * rot.cos() - v * rot.sin(), c[1] + u * rot.sin() + v * rot.cos()]
            })),
            Self::Bezier(poles) => out.extend((0..N).map(|i| {
                let t = i as f64 / N as f64;
                let mut p = poles.clone();
                while p.len() > 1 {
                    p = p.windows(2).map(|w| [w[0][0] + (w[1][0] - w[0][0]) * t, w[0][1] + (w[1][1] - w[0][1]) * t]).collect();
                }
                p[0]
            })),
        }
    }

    /// As occ.cpp reads it: the kind, how many numbers follow, and the numbers.
    fn encode(&self, out: &mut Vec<f64>) {
        let (kind, numbers): (f64, Vec<f64>) = match self {
            Self::Line(a, b) => (0.0, [*a, *b].concat()),
            Self::Arc(a, m, b) => (1.0, [*a, *m, *b].concat()),
            Self::Circle(c, r) => (2.0, vec![c[0], c[1], *r]),
            Self::Ellipse(c, rx, ry, rot) => (3.0, vec![c[0], c[1], *rx, *ry, *rot]),
            Self::Bezier(p) => (4.0, p.concat()),
        };
        out.extend([kind, numbers.len() as f64]);
        out.extend(numbers);
    }
}

struct Outline {
    curves: Vec<Curve>,
    polygon: Vec<P>,
}

fn area(polygon: &[P]) -> f64 {
    let next = polygon.iter().cycle().skip(1);
    polygon.iter().zip(next).map(|(a, b)| a[0] * b[1] - b[0] * a[1]).sum::<f64>().abs() / 2.0
}

fn outline(curves: Vec<Curve>) -> Outline {
    let mut polygon = Vec::new();
    for c in &curves {
        c.sample(&mut polygon);
    }
    Outline { curves, polygon }
}

fn inside(p: P, polygon: &[P]) -> bool {
    let mut inside = false;
    for (i, a) in polygon.iter().enumerate() {
        let b = polygon[(i + 1) % polygon.len()];
        if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) {
            inside = !inside;
        }
    }
    inside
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
                Entity::Ellipse { c, rx, ry, rot, .. } => (vec![*c], vec![*rx, *ry, rot.abs() + 1.0]),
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
                Entity::Ellipse { c, rx, ry, rot, cons: false, .. } => curves.push(Curve::Ellipse(at(c), *rx, *ry, *rot)),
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

    /// The closed outlines. Curves that do not close are left out.
    fn outlines(&self) -> Result<Vec<Outline>, String> {
        let (mut open, closed): (Vec<Curve>, Vec<Curve>) = self.curves()?.into_iter().partition(|c| c.ends().is_some());
        let mut found: Vec<Outline> = closed.into_iter().map(|c| outline(vec![c])).collect();
        let ends: Vec<P> = open.iter().filter_map(Curve::ends).flat_map(|(a, b)| [a, b]).collect();
        if ends.iter().any(|p| ends.iter().filter(|q| near(*p, **q)).count() > 2) {
            return Err("3 or more curves meet at one point: trim the sketch so that each outline is a simple loop".into());
        }
        while let Some(first) = open.pop() {
            let Some((start, mut end)) = first.ends() else { continue };
            let mut chain = vec![first];
            while !near(start, end) {
                let touches = |c: &Curve| c.ends().is_some_and(|(a, b)| near(a, end) || near(b, end));
                let Some(i) = open.iter().position(touches) else { break };
                let mut next = open.remove(i);
                if next.ends().is_some_and(|(a, _)| !near(a, end)) {
                    next = next.reversed();
                }
                next.start_at(end);
                end = next.ends().unwrap_or((end, end)).1;
                chain.push(next);
            }
            if near(start, end) {
                // The last curve ends exactly where the first one starts.
                let mut last = chain.pop().ok_or("the sketch is broken")?.reversed();
                last.start_at(start);
                chain.push(last.reversed());
                found.push(outline(chain));
            }
        }
        Ok(found)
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

    fn found(&self) -> Result<Vec<Outline>, String> {
        let found = self.outlines()?;
        if found.is_empty() {
            return Err(format!("{} has no closed outline to extrude", self.name));
        }
        Ok(found)
    }

    fn prism(&self, o: &Outline, from: f64, depth: f64) -> Result<Solid, String> {
        let mut data = Vec::new();
        for c in &o.curves {
            c.encode(&mut data);
        }
        Solid::profile(&data, &self.frame().numbers(), from, depth)
    }

    /// Pulls the outlines up from `from` along the plane. An outline inside another is a hole, and so on.
    pub fn extrude(&self, from: f64, depth: f64) -> Result<Solid, String> {
        let found = self.found()?;
        let mut layered: Vec<(usize, &Outline)> = found
            .iter()
            .enumerate()
            .map(|(i, o)| {
                let around =
                    found.iter().enumerate().filter(|(k, other)| *k != i && inside(o.polygon[0], &other.polygon)).count();
                (around, o)
            })
            .collect();
        layered.sort_by_key(|l| l.0);
        let mut solid: Option<Solid> = None;
        for (around, o) in layered {
            let next = self.prism(o, from, depth)?;
            solid = Some(match solid {
                None => next,
                Some(s) if around % 2 == 0 => s.join(&next)?,
                Some(s) => s.cut(&next)?,
            });
        }
        solid.ok_or("the sketch has no closed outline".into())
    }

    /// Only the regions that hold these points. A region is an outline without the outlines right inside it.
    pub fn extrude_regions(&self, at: &[[f64; 2]], from: f64, depth: f64) -> Result<Solid, String> {
        let found = self.found()?;
        let sizes: Vec<f64> = found.iter().map(|o| area(&o.polygon)).collect();
        let smallest = |p: P, but: Option<usize>| {
            (0..found.len())
                .filter(|i| but.is_none_or(|b| *i != b && sizes[*i] > sizes[b]) && inside(p, &found[*i].polygon))
                .min_by(|a, b| sizes[*a].total_cmp(&sizes[*b]))
        };
        let mut picked = Vec::new();
        for p in at {
            let i = smallest(*p, None).ok_or(format!("a picked region of {} is no longer there", self.name))?;
            if !picked.contains(&i) {
                picked.push(i);
            }
        }
        let mut solid: Option<Solid> = None;
        for i in picked {
            let mut region = self.prism(&found[i], from, depth)?;
            for (k, hole) in found.iter().enumerate() {
                if smallest(hole.polygon[0], Some(k)) == Some(i) {
                    region = region.cut(&self.prism(hole, from, depth)?)?;
                }
            }
            solid = Some(match solid {
                Some(s) => s.join(&region)?,
                None => region,
            });
        }
        solid.ok_or("pick a region".into())
    }
}
