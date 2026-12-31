//! The features that make a shape from picks: extrude, revolve, sweep, loft, thicken, enclose and rib.
//! After Onshape's: see docs/solids.md.

use crate::body;
use crate::model::{Document, FORMAT, FaceRef, Op, Owner, Profile, Scope, is_body, other, point, positive};
use crate::sketch::{Plane, Sketch};
use crate::solid::Solid;
use crate::value::eval;
use serde::{Deserialize, Serialize};

fn zero(text: &str) -> bool {
    text.is_empty() || text == "0"
}

/// A point of a part, in that part's own space.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PointRef {
    pub part: String,
    pub at: [f64; 3],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum World {
    X,
    Y,
    Z,
}

/// A line to turn about or to go along.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Axis {
    /// Through the origin.
    World { axis: World },
    /// A line of a sketch, construction or not.
    Line { sketch: String, entity: u32 },
    /// A straight edge of a part.
    Edge { part: String, at: [f64; 3] },
}

/// Where an extrude or a revolve ends, when it is not a typed size.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Until {
    /// Whatever it meets first. `parts` are the other parts that count; filled in when it is made.
    Next {
        #[serde(default)]
        parts: Vec<String>,
    },
    /// The plane of a flat face. A revolve stops at its part.
    Face {
        face: FaceRef,
    },
    Part {
        part: String,
    },
    Vertex {
        vertex: PointRef,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Second {
    #[serde(default)]
    pub through: bool,
    #[serde(default)]
    pub depth: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Draft {
    pub angle: String,
    #[serde(default)]
    pub outward: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Wall {
    /// `t1` to one side of the outline.
    #[default]
    One,
    /// `t1` outward and `t2` inward.
    Two,
    /// `t1` around the middle.
    Mid,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Thin {
    #[serde(default)]
    pub wall: Wall,
    pub t1: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub t2: String,
    /// One side: outward instead of inward.
    #[serde(default)]
    pub flip: bool,
}

/// Solid, thin or surface.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Body {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thin: Option<Thin>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub surface: bool,
}

/// What an extrude can have besides its depth.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Extras {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub until: Option<Until>,
    /// How far short of `until` it stops.
    #[serde(default, skip_serializing_if = "zero")]
    pub end_offset: String,
    /// Along this instead of the normal.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub direction: Option<Axis>,
    #[serde(default, skip_serializing_if = "zero")]
    pub start_offset: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub symmetric: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub second: Option<Second>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub draft: Option<Draft>,
    #[serde(flatten)]
    pub body: Body,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Revolve {
    pub profiles: Vec<Profile>,
    pub op: Op,
    pub axis: Axis,
    /// Degrees. None with no `until`: all the way round.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub angle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub until: Option<Until>,
    /// Degrees short of `until`.
    #[serde(default, skip_serializing_if = "zero")]
    pub end_offset: String,
    #[serde(default)]
    pub reverse: bool,
    #[serde(default)]
    pub symmetric: bool,
    /// Degrees the other way.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub second: Option<String>,
    #[serde(flatten)]
    pub body: Body,
}

/// The curves of a sketch, or edges of a part.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Path {
    Sketch { sketch: String },
    Edges { part: String, points: Vec<[f64; 3]> },
}

/// How the profile turns on its way.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Control {
    #[default]
    None,
    Keep,
    Faces {
        face: FaceRef,
    },
    Direction {
        axis: Axis,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TwistBy {
    Turns,
    Angle,
    Pitch,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Twist {
    pub by: TwistBy,
    pub value: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sweep {
    pub profiles: Vec<Profile>,
    pub op: Op,
    pub path: Path,
    #[serde(default)]
    pub control: Control,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub twist: Option<Twist>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub end_scale: String,
    /// With the profile along the path: the shorter side.
    #[serde(default)]
    pub reverse: bool,
    /// Both ways from the profile.
    #[serde(default)]
    pub full: bool,
    #[serde(flatten)]
    pub body: Body,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Leave {
    Normal,
    Tangent,
    Along,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Condition {
    pub leave: Leave,
    pub magnitude: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub axis: Option<Axis>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Loft {
    /// In order.
    pub profiles: Vec<Profile>,
    pub op: Op,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<Condition>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<Condition>,
    /// Degrees that the second profile's points are paired further round.
    #[serde(default, skip_serializing_if = "zero")]
    pub turn: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Path>,
    #[serde(flatten)]
    pub body: Body,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Thicken {
    #[serde(default)]
    pub faces: Vec<FaceRef>,
    /// Surface parts.
    #[serde(default)]
    pub surfaces: Vec<String>,
    pub op: Op,
    pub t1: String,
    #[serde(default, skip_serializing_if = "zero")]
    pub t2: String,
    /// `t1` around the middle.
    #[serde(default)]
    pub mid: bool,
    #[serde(default)]
    pub reverse: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum PlaneRef {
    World { plane: Plane },
    Sketch { sketch: String },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Enclose {
    #[serde(default)]
    pub planes: Vec<PlaneRef>,
    /// Each stands for its whole plane.
    #[serde(default)]
    pub faces: Vec<FaceRef>,
    #[serde(default)]
    pub parts: Vec<String>,
    pub op: Op,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Rib {
    pub sketch: String,
    pub op: Op,
    /// What it runs up to.
    pub parts: Vec<String>,
    pub thickness: String,
    /// Along the sketch's normal instead of in its plane.
    #[serde(default)]
    pub normal: bool,
    #[serde(default)]
    pub reverse: bool,
    #[serde(default, skip_serializing_if = "zero")]
    pub draft: String,
    #[serde(default)]
    pub extend: bool,
}

/* ---- What a feature is made from, for rebuilding and for what may be deleted. ---- */

#[derive(Default)]
pub struct Uses {
    pub parts: Vec<String>,
    pub sketches: Vec<String>,
}

impl Uses {
    pub fn profiles(&mut self, profiles: &[Profile]) {
        for p in profiles {
            match p {
                Profile::Sketch { sketch, .. } => self.sketches.push(sketch.clone()),
                Profile::Face { face } => self.parts.push(face.part.clone()),
            }
        }
    }

    fn axis(&mut self, axis: &Axis) {
        match axis {
            Axis::World { .. } => {}
            Axis::Line { sketch, .. } => self.sketches.push(sketch.clone()),
            Axis::Edge { part, .. } => self.parts.push(part.clone()),
        }
    }

    pub fn until(&mut self, until: &Until) {
        match until {
            Until::Next { parts } => self.parts.extend(parts.iter().cloned()),
            Until::Face { face } => self.parts.push(face.part.clone()),
            Until::Part { part } => self.parts.push(part.clone()),
            Until::Vertex { vertex } => self.parts.push(vertex.part.clone()),
        }
    }

    pub fn extras(&mut self, e: &Extras) {
        e.direction.iter().for_each(|a| self.axis(a));
        e.until.iter().for_each(|u| self.until(u));
    }

    pub fn revolve(&mut self, r: &Revolve) {
        self.profiles(&r.profiles);
        self.axis(&r.axis);
        r.until.iter().for_each(|u| self.until(u));
    }

    fn path(&mut self, path: &Path) {
        match path {
            Path::Sketch { sketch } => self.sketches.push(sketch.clone()),
            Path::Edges { part, .. } => self.parts.push(part.clone()),
        }
    }

    pub fn sweep(&mut self, s: &Sweep) {
        self.profiles(&s.profiles);
        self.path(&s.path);
        match &s.control {
            Control::Faces { face } => self.parts.push(face.part.clone()),
            Control::Direction { axis } => self.axis(axis),
            _ => {}
        }
    }

    pub fn loft(&mut self, l: &Loft) {
        self.profiles(&l.profiles);
        l.path.iter().for_each(|p| self.path(p));
        [&l.start, &l.end].into_iter().flatten().flat_map(|c| &c.axis).for_each(|a| self.axis(a));
    }

    pub fn thicken(&mut self, t: &Thicken) {
        self.parts.extend(t.faces.iter().map(|f| f.part.clone()).chain(t.surfaces.iter().cloned()));
    }

    pub fn enclose(&mut self, e: &Enclose) {
        self.parts.extend(e.faces.iter().map(|f| f.part.clone()).chain(e.parts.iter().cloned()));
        for p in &e.planes {
            if let PlaneRef::Sketch { sketch } = p {
                self.sketches.push(sketch.clone());
            }
        }
    }

    pub fn rib(&mut self, r: &Rib) {
        self.sketches.push(r.sketch.clone());
        self.parts.extend(r.parts.iter().cloned());
    }
}

/* ---- Building ---- */

/// What the tools build from: the part so far, the project, and whose feature it is.
pub(crate) struct Maker<'a> {
    pub before: Option<&'a Solid>,
    pub scope: Scope<'a>,
    pub own: &'a Owner,
}

type V = [f64; 3];

fn add(a: V, b: V) -> V {
    [0, 1, 2].map(|i| a[i] + b[i])
}
fn sub(a: V, b: V) -> V {
    [0, 1, 2].map(|i| a[i] - b[i])
}
fn times(a: V, k: f64) -> V {
    a.map(|c| c * k)
}
fn dot(a: V, b: V) -> f64 {
    (0..3).map(|i| a[i] * b[i]).sum()
}
fn cross(a: V, b: V) -> V {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn unit(a: V) -> Result<V, String> {
    let long = dot(a, a).sqrt();
    if long > 1e-9 { Ok(times(a, 1.0 / long)) } else { Err("that direction has no length".into()) }
}

fn moved(s: Solid, by: V) -> Result<Solid, String> {
    if by == [0.0; 3] { Ok(s) } else { s.moved(by) }
}

fn union(all: Vec<Solid>) -> Result<Solid, String> {
    let mut out: Option<Solid> = None;
    for s in all {
        out = Some(match out {
            Some(o) if o.is_solid() => o.join(&s)?,
            Some(o) => Solid::group(&[o, s])?,
            None => s,
        });
    }
    out.ok_or("pick a region or a face".into())
}

/// A profile in the part's space, with the way it faces.
struct Flat {
    shape: Solid,
    normal: V,
}

impl Maker<'_> {
    fn number(&self, text: &str) -> Result<f64, String> {
        eval(text, self.scope.variables)
    }

    fn size(&self, what: &str, text: &str) -> Result<f64, String> {
        positive(what, text, self.scope.variables)
    }

    /// The part `id` as far as it is, and how to get from its space to this part's.
    fn part(&self, id: &str) -> Result<(Solid, V), String> {
        if id == self.own.id {
            let s = self.before.ok_or("it needs a part that is there already")?;
            return Ok((s.moved([0.0; 3])?, [0.0; 3]));
        }
        if is_body(id) {
            let at = point(&self.own.at, self.scope.variables)?;
            return Ok((self.body(id)?, at.map(|c| -c)));
        }
        let (solid, at) = other(id, self.scope, self.own)?;
        let shift = sub(at, point(&self.own.at, self.scope.variables)?);
        Ok((solid, shift))
    }

    /// A surface of the surface tools, where it is in space. One made from a part cannot be used here: the
    /// part could then wait for itself.
    fn body(&self, id: &str) -> Result<Solid, String> {
        let document = Document {
            format: FORMAT,
            name: String::new(),
            description: String::new(),
            materials: Vec::new(),
            variables: self.scope.variables.clone(),
            parts: Vec::new(),
            sketches: self.scope.sketches.to_vec(),
            bodies: self.scope.bodies.to_vec(),
            copies: Vec::new(),
            composites: Vec::new(),
            outline: Vec::new(),
            references: Vec::new(),
            images: Vec::new(),
        };
        let found = body::build(&document).into_iter().find(|b| b.0 == id).ok_or("that surface is no longer in the project")?;
        found.1.map_err(|_| "that surface cannot be used here: it is made from a part, or it has an error".into())
    }

    /// The part `id`, moved into this part's space.
    fn here(&self, id: &str) -> Result<Solid, String> {
        let (s, shift) = self.part(id)?;
        moved(s, shift)
    }

    /// The sketch, and how far to move what is made from it.
    fn sketch(&self, id: &str) -> Result<(&Sketch, V), String> {
        let drawn = self.scope.sketches.iter().find(|s| s.id == id).ok_or("its sketch is no longer in the project")?;
        let on = drawn.frame().part;
        // A sketch on a plane goes with the part; one on a face goes with the part of that face.
        if on.is_empty() || on == self.own.id {
            return Ok((drawn, [0.0; 3]));
        }
        let face =
            self.scope.parts.iter().find(|p| p.id == on).ok_or("the part its sketch is drawn on is no longer in the project")?;
        let v = self.scope.variables;
        Ok((drawn, sub(point(&face.at, v)?, point(&self.own.at, v)?)))
    }

    fn face(&self, face: &FaceRef) -> Result<Flat, String> {
        let (s, shift) = self.part(&face.part)?;
        Ok(Flat { shape: moved(s.face(face.normal, face.offset, face.at)?, shift)?, normal: face.normal })
    }

    /// Faces of a profile; its curves, which may be open, for a surface.
    fn profile(&self, profile: &Profile, curves: bool) -> Result<Flat, String> {
        match profile {
            Profile::Sketch { sketch, regions } => {
                let (drawn, shift) = self.sketch(sketch)?;
                let shape = if !curves {
                    drawn.faces(regions)?
                } else if regions.is_empty() {
                    drawn.chains()?
                } else {
                    drawn.faces(regions)?.outlines()?
                };
                Ok(Flat { shape: moved(shape, shift)?, normal: drawn.frame().normal })
            }
            Profile::Face { face } => {
                let mut flat = self.face(face)?;
                if curves {
                    flat.shape = flat.shape.outlines()?;
                }
                Ok(flat)
            }
        }
    }

    /// The inner and outer side of a thin wall.
    fn wall(&self, t: &Thin) -> Result<(f64, f64), String> {
        let t1 = self.size("thickness", &t.t1)?;
        Ok(match t.wall {
            Wall::One if t.flip => (t1, 0.0),
            Wall::One => (0.0, -t1),
            Wall::Two => (t1, -self.size("second thickness", &t.t2)?),
            Wall::Mid => (t1 / 2.0, -t1 / 2.0),
        })
    }

    fn profiles(&self, profiles: &[Profile], body: &Body) -> Result<Vec<Flat>, String> {
        if profiles.is_empty() {
            return Err("pick a region or a face".into());
        }
        profiles
            .iter()
            .map(|p| {
                let mut flat = self.profile(p, body.surface)?;
                if let (Some(t), false) = (&body.thin, body.surface) {
                    let (outer, inner) = self.wall(t)?;
                    flat.shape = flat.shape.thin(outer, inner)?;
                }
                Ok(flat)
            })
            .collect()
    }

    /// A point on the axis and its direction.
    fn axis(&self, axis: &Axis) -> Result<(V, V), String> {
        match axis {
            Axis::World { axis } => Ok((
                [0.0; 3],
                match axis {
                    World::X => [1.0, 0.0, 0.0],
                    World::Y => [0.0, 1.0, 0.0],
                    World::Z => [0.0, 0.0, 1.0],
                },
            )),
            Axis::Line { sketch, entity } => {
                let (drawn, shift) = self.sketch(sketch)?;
                let (a, b) = drawn.line(*entity)?;
                Ok((add(a, shift), unit(sub(b, a))?))
            }
            Axis::Edge { part, at } => {
                let (s, shift) = self.part(part)?;
                let (a, b) = s.edge_wires(&[*at])?.ends().map_err(|_| "pick a straight edge".to_string())?;
                Ok((add(a, shift), unit(sub(b, a))?))
            }
        }
    }

    /// What `Next` runs into.
    fn around(&self, parts: &[String]) -> Result<Solid, String> {
        let mut all = Vec::new();
        if let Some(s) = self.before {
            all.push(s.moved([0.0; 3])?);
        }
        for id in parts.iter().filter(|id| **id != self.own.id) {
            all.push(self.here(id)?);
        }
        if all.is_empty() {
            return Err("there is nothing to run up to that way".into());
        }
        Solid::group(&all)
    }

    /// How far `depth` has to go from `from` along `way` to pass the part.
    fn past(&self, from: V, way: V) -> Result<f64, String> {
        let b = self.before.ok_or("through all needs a part to go through")?.bounds()?;
        let far = (0..8)
            .map(|c| (0..3).map(|i| (b[if c >> i & 1 == 1 { i + 3 } else { i }] - from[i]) * way[i]).sum::<f64>())
            .fold(f64::MIN, f64::max);
        if far > 1e-6 { Ok(far + 1.0) } else { Err("there is nothing to go through that way".into()) }
    }

    pub fn extrude(&self, profiles: &[Profile], depth: &str, reverse: bool, through: bool, e: &Extras) -> Result<Solid, String> {
        let flats = self.profiles(profiles, &e.body)?;
        let start = if e.start_offset.is_empty() { 0.0 } else { self.number(&e.start_offset)? };
        let draft = match &e.draft {
            Some(_) if e.body.surface => return Err("a surface cannot be drafted".into()),
            Some(d) => {
                let angle = self.size("draft angle", &d.angle)?;
                if angle >= 89.0 {
                    return Err("the draft angle must be under 89°".into());
                }
                if d.outward { -angle } else { angle }
            }
            None => 0.0,
        };
        let mut made = Vec::new();
        for Flat { shape, normal } in &flats {
            let (center, _) = shape.center()?;
            let mut way = *normal;
            if let Some(axis) = &e.direction {
                let (_, along) = self.axis(axis)?;
                let slant = dot(along, *normal);
                if slant.abs() < 1e-3 {
                    return Err("the direction lies in the plane of the profile".into());
                }
                way = times(along, slant.signum());
            }
            if reverse {
                way = times(way, -1.0);
            }
            let back = times(way, -1.0);
            let reach = |way: V, from: f64| self.past(add(center, times(way, from)), way);
            if let Some(until) = &e.until {
                if e.symmetric {
                    return Err("symmetric works with a depth or through all".into());
                }
                let short = if e.end_offset.is_empty() { 0.0 } else { self.number(&e.end_offset)? };
                made.push(self.up_to(shape, way, start, until, short, draft)?);
            } else if e.symmetric {
                let half = if through {
                    reach(way, 0.0).unwrap_or(0.0).max(reach(back, 0.0).unwrap_or(0.0))
                } else {
                    self.size("depth", depth)? / 2.0
                };
                if half <= 0.0 {
                    return Err("there is nothing to go through".into());
                }
                made.push(shape.extrude(way, start, half, draft)?);
                made.push(shape.extrude(back, -start, half, draft)?);
            } else {
                let length = if through { reach(way, start)? } else { self.size("depth", depth)? };
                made.push(shape.extrude(way, start, length, draft)?);
            }
            if let (Some(second), false) = (&e.second, e.symmetric) {
                let length = if second.through { reach(back, -start)? } else { self.size("second depth", &second.depth)? };
                made.push(shape.extrude(back, -start, length, draft)?);
            }
        }
        union(made)
    }

    fn up_to(&self, shape: &Solid, way: V, start: f64, until: &Until, short: f64, draft: f64) -> Result<Solid, String> {
        let (center, _) = shape.center()?;
        let from = add(center, times(way, start));
        // Stops at the plane through `at` that looks along `normal`.
        let plane = |at: V, normal: V| -> Result<Solid, String> {
            let slant = dot(way, normal);
            if slant.abs() < 1e-3 {
                return Err("that face runs along the direction".into());
            }
            let normal = times(normal, slant.signum());
            let at = sub(at, times(way, short));
            let ahead = dot(sub(at, from), normal) / slant.abs();
            if ahead <= 1e-6 {
                return Err("that is not ahead of the profile: flip the direction".into());
            }
            let b = shape.bounds()?;
            let span = (0..3).map(|i| (b[i + 3] - b[i]).powi(2)).sum::<f64>().sqrt();
            // Long enough to cross a tilted plane everywhere.
            shape.extrude(way, start, ahead + span / slant.abs().powi(2) + 1.0, draft)?.stop_at(at, normal)
        };
        let obstacle = |s: Solid| shape.extrude_until(way, start, &s.moved(times(way, -short))?, draft);
        match until {
            Until::Next { parts } => obstacle(self.around(parts)?),
            Until::Part { part } => obstacle(self.here(part)?),
            Until::Face { face } => {
                let (_, shift) = self.part(&face.part)?;
                plane(add(face.at, shift), face.normal)
            }
            Until::Vertex { vertex } => {
                let (s, shift) = self.part(&vertex.part)?;
                plane(add(s.vertex(vertex.at)?, shift), way)
            }
        }
    }

    pub fn revolve(&self, r: &Revolve) -> Result<Solid, String> {
        let flats = self.profiles(&r.profiles, &r.body)?;
        let (origin, mut dir) = self.axis(&r.axis)?;
        if r.reverse {
            dir = times(dir, -1.0);
        }
        let degrees = |what: &str, text: &str| -> Result<f64, String> {
            let a = self.size(what, text)?;
            if a <= 360.0 { Ok(a) } else { Err(format!("the {what} must be 360° at most")) }
        };
        let mut made = Vec::new();
        for Flat { shape, .. } in &flats {
            if let Some(until) = &r.until {
                if r.body.surface {
                    return Err("a surface revolves by an angle".into());
                }
                let short = if r.end_offset.is_empty() { 0.0 } else { self.number(&r.end_offset)? };
                made.push(match until {
                    Until::Next { parts } => shape.revolve_until(origin, dir, &self.around(parts)?, short)?,
                    Until::Part { part } => shape.revolve_until(origin, dir, &self.here(part)?, short)?,
                    Until::Face { face } => shape.revolve_until(origin, dir, &self.here(&face.part)?, short)?,
                    Until::Vertex { vertex } => {
                        let (s, shift) = self.part(&vertex.part)?;
                        let to = sub(add(s.vertex(vertex.at)?, shift), origin);
                        let from = sub(shape.center()?.0, origin);
                        let flat = |p: V| sub(p, times(dir, dot(p, dir)));
                        let (a, b) = (unit(flat(from))?, unit(flat(to))?);
                        let angle = dot(cross(a, b), dir).atan2(dot(a, b)).to_degrees().rem_euclid(360.0) - short;
                        if angle <= 1e-6 {
                            return Err("that vertex leaves nothing to revolve".into());
                        }
                        shape.revolve(origin, dir, 0.0, angle)?
                    }
                });
                if let Some(second) = &r.second {
                    made.push(shape.revolve(origin, times(dir, -1.0), 0.0, degrees("second angle", second)?)?);
                }
                continue;
            }
            let (from, sweep) = match &r.angle {
                None => (0.0, 360.0),
                Some(a) => {
                    let a = degrees("angle", a)?;
                    if r.symmetric {
                        (-a / 2.0, a)
                    } else if let Some(second) = &r.second {
                        let b = degrees("second angle", second)?;
                        if a + b > 360.0 {
                            return Err("both angles together must be 360° at most".into());
                        }
                        (-b, a + b)
                    } else {
                        (0.0, a)
                    }
                }
            };
            made.push(shape.revolve(origin, dir, from, sweep)?);
        }
        union(made)
    }

    fn path(&self, path: &Path) -> Result<Solid, String> {
        match path {
            Path::Sketch { sketch } => {
                let (drawn, shift) = self.sketch(sketch)?;
                moved(drawn.chains()?, shift)
            }
            Path::Edges { part, points } => {
                let (s, shift) = self.part(part)?;
                moved(s.edge_wires(points)?, shift)
            }
        }
    }

    pub fn sweep(&self, s: &Sweep) -> Result<Solid, String> {
        let flats = self.profiles(&s.profiles, &s.body)?;
        let path = self.path(&s.path)?;
        let (control, lock, support) = match &s.control {
            Control::None => (0, [0.0, 0.0, 1.0], None),
            Control::Keep => (1, [0.0, 0.0, 1.0], None),
            Control::Faces { face } => (2, [0.0, 0.0, 1.0], Some(self.face(face)?.shape)),
            Control::Direction { axis } => (3, self.axis(axis)?.1, None),
        };
        let twist = match &s.twist {
            None => 0.0,
            Some(t) => match t.by {
                TwistBy::Turns => self.number(&t.value)? * 360.0,
                TwistBy::Angle => self.number(&t.value)?,
                TwistBy::Pitch => path.length() / self.size("pitch", &t.value)? * 360.0,
            },
        };
        let scale = if s.end_scale.is_empty() { 1.0 } else { self.size("end scale", &s.end_scale)? };
        let shape = Solid::group(&flats.into_iter().map(|f| f.shape).collect::<Vec<_>>())?;
        shape.sweep(&path, control, lock, support.as_ref(), twist, scale, s.full, s.reverse)
    }

    pub fn loft(&self, l: &Loft) -> Result<Solid, String> {
        let shapes: Vec<Solid> =
            l.profiles.iter().map(|p| Ok(self.profile(p, l.body.surface)?.shape)).collect::<Result<_, String>>()?;
        let path = l.path.as_ref().map(|p| self.path(p)).transpose()?;
        let mut along = [0.0, 0.0, 1.0];
        let mut condition = |c: &Option<Condition>| -> Result<(i32, f64), String> {
            let Some(c) = c else { return Ok((0, 1.0)) };
            let kind = match c.leave {
                Leave::Normal => 1,
                Leave::Tangent => 2,
                Leave::Along => {
                    along = self.axis(c.axis.as_ref().ok_or("pick a direction")?)?.1;
                    3
                }
            };
            Ok((kind, self.number(&c.magnitude)?))
        };
        let (start, end) = (condition(&l.start)?, condition(&l.end)?);
        let turn = if l.turn.is_empty() { 0.0 } else { self.number(&l.turn)? };
        let through = |shapes: &[Solid], solid: bool| {
            Solid::loft(shapes, path.as_ref(), [start.0, end.0], [start.1, end.1], along, turn, solid)
        };
        match &l.body.thin {
            Some(t) if !l.body.surface => {
                let (outer, inner) = self.wall(t)?;
                let side = |by: f64| -> Result<Solid, String> {
                    let moved = shapes.iter().map(|s| s.offset(by)).collect::<Result<Vec<_>, _>>()?;
                    through(&moved, true)
                };
                side(outer)?.cut(&side(inner)?)
            }
            _ => through(&shapes, !l.body.surface),
        }
    }

    pub fn thicken(&self, t: &Thicken) -> Result<Solid, String> {
        let mut shapes = Vec::new();
        for face in &t.faces {
            shapes.push(self.face(face)?.shape);
        }
        for id in &t.surfaces {
            shapes.push(self.here(id)?);
        }
        if shapes.is_empty() {
            return Err("pick a face or a surface".into());
        }
        let t1 = self.number(&t.t1)?;
        let t2 = if t.t2.is_empty() { 0.0 } else { self.number(&t.t2)? };
        if t1 < 0.0 || t2 < 0.0 {
            return Err("a thickness cannot be below 0".into());
        }
        let (mut front, mut back) = if t.mid { (t1 / 2.0, t1 / 2.0) } else { (t1, t2) };
        if t.reverse {
            (front, back) = (back, front);
        }
        Solid::group(&shapes)?.thicken(front, back)
    }

    pub fn enclose(&self, e: &Enclose) -> Result<Solid, String> {
        let mut shapes = Vec::new();
        for id in &e.parts {
            shapes.push(self.here(id)?);
        }
        let mut planes = Vec::new();
        let plane = |at: V, normal: V| [at[0], at[1], at[2], normal[0], normal[1], normal[2]];
        for p in &e.planes {
            planes.push(match p {
                PlaneRef::World { plane: which } => {
                    plane([0.0; 3], Sketch { plane: *which, ..Default::default() }.frame().normal)
                }
                PlaneRef::Sketch { sketch } => {
                    let (drawn, shift) = self.sketch(sketch)?;
                    let f = drawn.frame();
                    plane(add(f.origin, shift), f.normal)
                }
            });
        }
        for face in &e.faces {
            let (_, shift) = self.part(&face.part)?;
            planes.push(plane(add(face.at, shift), face.normal));
        }
        Solid::enclose(&shapes, &planes)
    }

    pub fn rib(&self, r: &Rib) -> Result<Solid, String> {
        let (drawn, shift) = self.sketch(&r.sketch)?;
        let wires = moved(drawn.chains()?, shift)?;
        let obstacle = self.around(&r.parts)?;
        let normal = drawn.frame().normal;
        let thickness = self.size("thickness", &r.thickness)?;
        let draft = if r.draft.is_empty() { 0.0 } else { self.number(&r.draft)? };
        let toward = |way: V| wires.rib(way, thickness, draft, r.extend, &obstacle);
        // The side that reaches the parts; `reverse` takes the other one.
        let side = if r.normal {
            normal
        } else {
            let (a, b) = wires.ends()?;
            unit(cross(normal, sub(b, a)))?
        };
        let first = toward(side);
        match (first, r.reverse) {
            (Ok(made), false) => Ok(made),
            (Ok(_), true) => toward(times(side, -1.0)),
            (Err(_), false) => toward(times(side, -1.0)),
            (Err(_), true) => toward(side),
        }
    }
}
