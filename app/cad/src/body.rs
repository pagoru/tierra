//! Curves and surfaces: bodies beside the parts. Each is made again from its recipe, like a part.
//! A body can only be made from sketches, parts and the bodies before it, so none can wait for itself.

use crate::model::{Document, Failure, View};
use crate::solid::Solid;
use crate::value::{Variables, eval};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Something picked: a sketch, a body or a part by its id, or one face or edge of one.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Source {
    pub of: String,
    /// A point on the picked face or edge, in the space of the 3D view. None: all of it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<[f64; 3]>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub face: bool,
}

/// The tool, what was picked in each of its fields, and what was typed.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Body {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub tool: String,
    #[serde(default)]
    pub picks: Vec<Vec<Source>>,
    #[serde(default)]
    pub values: std::collections::BTreeMap<String, String>,
}

/// Every tool: its id and its name.
pub const TOOLS: [(&str, &str); 18] = [
    ("helix", "Helix"),
    ("spline", "3D fit spline"),
    ("projected", "Projected curve"),
    ("bridging", "Bridging curve"),
    ("composite", "Composite curve"),
    ("intersection", "Intersection curve"),
    ("trim", "Trim curve"),
    ("isocline", "Isocline"),
    ("offsetCurve", "Offset curve"),
    ("isoparametric", "Isoparametric curve"),
    ("editCurve", "Edit curve"),
    ("routing", "Routing curve"),
    ("offsetSurface", "Offset surface"),
    ("boundary", "Boundary surface"),
    ("fill", "Fill"),
    ("ruled", "Ruled surface"),
    ("constrained", "Constrained surface"),
    ("moveBoundary", "Move boundary"),
];

pub const MUTUAL: (&str, &str) = ("mutualTrim", "Mutual trim");

pub fn label(tool: &str) -> Result<&'static str, String> {
    TOOLS.iter().chain([&MUTUAL]).find(|t| t.0 == tool).map(|t| t.1).ok_or("this Tierra does not have that tool".into())
}

struct Making<'a> {
    document: &'a Document,
    made: &'a HashMap<String, Solid>,
    parts: &'a mut HashMap<String, Solid>,
    body: &'a Body,
}

impl Making<'_> {
    fn text(&self, key: &str, or: &'static str) -> String {
        self.body.values.get(key).filter(|v| !v.is_empty()).cloned().unwrap_or(or.into())
    }

    fn number(&self, key: &str, or: &'static str) -> Result<f64, String> {
        eval(&self.text(key, or), &self.document.variables)
    }

    fn on(&self, key: &str) -> bool {
        self.text(key, "") == "true"
    }

    /// Lines of `x, y, z`.
    fn points(&self, key: &str) -> Result<Vec<f64>, String> {
        points(&self.text(key, ""), &self.document.variables)
    }

    fn whole(&mut self, id: &str) -> Result<Solid, String> {
        if let Some(sketch) = self.document.sketches.iter().find(|s| s.id == id) {
            return sketch.wires();
        }
        if let Some(body) = self.made.get(id) {
            return body.copy();
        }
        if let Some(part) = self.document.parts.iter().find(|p| p.id == id) {
            if !self.parts.contains_key(id) {
                let at = part.place(&self.document.variables)?;
                let solid = part.finished(self.document)?.moved(at)?;
                self.parts.insert(id.into(), solid);
            }
            return self.parts[id].copy();
        }
        Err("something it is made from is gone, or comes after it".into())
    }

    fn one(&mut self, source: &Source) -> Result<Solid, String> {
        let whole = self.whole(&source.of)?;
        match source.at {
            Some(at) => whole.sub(at, source.face),
            None => Ok(whole),
        }
    }

    fn field(&self, i: usize) -> Result<&[Source], String> {
        self.body.picks.get(i).map(Vec::as_slice).filter(|p| !p.is_empty()).ok_or("pick what it is made from".into())
    }

    fn field_shapes(&mut self, i: usize) -> Result<Vec<Solid>, String> {
        let sources = self.field(i)?.to_vec();
        sources.iter().map(|s| self.one(s)).collect()
    }

    /// All of a field as one shape.
    fn joined(&mut self, i: usize) -> Result<Solid, String> {
        let mut shapes = self.field_shapes(i)?;
        if shapes.len() == 1 {
            return Ok(shapes.remove(0));
        }
        Solid::geo("compound", &shapes.iter().collect::<Vec<_>>(), &[])
    }

    /// The normal of the sketch of a field.
    fn normal(&self, i: usize) -> Result<[f64; 3], String> {
        let of = &self.field(i)?[0].of;
        let sketch = self.document.sketches.iter().find(|s| s.id == *of);
        Ok(sketch.ok_or("pick a sketch here")?.frame().normal)
    }

    fn make(&mut self) -> Result<Solid, String> {
        let geo = |op: &str, from: &[Solid], nums: &[f64]| Solid::geo(op, &from.iter().collect::<Vec<_>>(), nums);
        let axis = |name: &str| match name {
            "X" => [1.0, 0.0, 0.0],
            "Y" => [0.0, 1.0, 0.0],
            _ => [0.0, 0.0, 1.0],
        };
        let way = if self.on("flip") { -1.0 } else { 1.0 };
        let level = |text: String| match text.as_str() {
            "Tangent" => 1.0,
            "Curvature" => 2.0,
            _ => 0.0,
        };
        match self.body.tool.as_str() {
            "helix" => {
                let at = [self.number("x", "0")?, self.number("y", "0")?, self.number("z", "0")?];
                let (radius, height) = (self.number("radius", "10")?, self.number("height", "30")?);
                let end = match self.text("end", "").is_empty() {
                    true => radius,
                    false => self.number("end", "10")?,
                };
                let (turns, height) = match self.text("by", "Turns").as_str() {
                    "Pitch" => {
                        let pitch = self.number("pitch", "5")?;
                        if pitch <= 0.0 {
                            return Err("the pitch must be more than 0".into());
                        }
                        (height / pitch, height)
                    }
                    _ => (self.number("turns", "5")?, height),
                };
                let mut n = at.to_vec();
                n.extend(axis(&self.text("axis", "Z")));
                n.extend([radius, end, turns, height, f64::from(self.on("clockwise"))]);
                geo("helix", &[], &n)
            }
            "spline" => {
                let mut n = vec![f64::from(self.on("closed"))];
                n.extend(self.points("points")?);
                geo("spline", &[], &n)
            }
            "routing" => {
                let mut n = vec![self.number("radius", "3")?];
                n.extend(self.points("points")?);
                geo("routing", &[], &n)
            }
            "constrained" => {
                let mut n = vec![self.number("tolerance", "0.1")?];
                if n[0] <= 0.0 {
                    return Err("the tolerance must be more than 0".into());
                }
                n.extend(self.points("points")?);
                // Points alone need no picks, and `compound` needs one: an unused shape stands in.
                let none = Solid::rect(0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 1.0)?;
                geo("constrained", &[none], &n)
            }
            "composite" => geo("composite", &self.field_shapes(0)?, &[]),
            "projected" => {
                let onto = self.text("type", "Two sketches") == "Curve to face";
                let mut n = vec![f64::from(onto)];
                n.extend(self.normal(0)?);
                n.extend(if onto { [0.0; 3] } else { self.normal(1)? });
                geo("projected", &[self.joined(0)?, self.joined(1)?], &n)
            }
            "intersection" => geo("intersection", &[self.joined(0)?, self.joined(1)?], &[]),
            "bridging" => {
                let n =
                    [level(self.text("start", "Tangent")), level(self.text("finish", "Tangent")), self.number("magnitude", "1")?];
                geo("bridging", &[self.joined(0)?, self.joined(1)?], &n)
            }
            "trim" => {
                let n = [self.number("position", "50")? / 100.0, f64::from(self.on("flip"))];
                geo("trim", &[self.joined(0)?], &n)
            }
            "isocline" => {
                let mut n = axis(&self.text("direction", "Z")).to_vec();
                n.push(self.number("angle", "45")?.to_radians());
                geo("isocline", &self.field_shapes(0)?, &n)
            }
            "offsetCurve" => {
                let d = self.number("distance", "5")? * way;
                geo("offsetCurve", &[self.joined(0)?, self.joined(1)?], &[d])
            }
            "isoparametric" => {
                let n = [
                    f64::from(self.text("direction", "U") == "V"),
                    self.number("position", "50")? / 100.0,
                    self.number("count", "1")?.round(),
                ];
                geo("isoparametric", &[self.joined(0)?], &n)
            }
            "editCurve" => {
                let n = [
                    self.number("point", "2")?.round(),
                    self.number("x", "0")?,
                    self.number("y", "0")?,
                    self.number("z", "0")?,
                    self.number("degree", "0")?.round(),
                ];
                geo("editCurve", &[self.joined(0)?], &n)
            }
            "offsetSurface" => {
                let d = self.number("distance", "5")? * way;
                geo("offsetSurface", &self.field_shapes(0)?, &[d])
            }
            "boundary" | "fill" => {
                let mut pairs = Vec::new();
                let second = self.body.picks.get(1).is_some_and(|p| !p.is_empty());
                // Curves in one direction only: the surface goes through them.
                if self.body.tool == "boundary" && !second {
                    return geo("loft", &self.field_shapes(0)?, &[]);
                }
                let mut fields = vec![0];
                // A second direction of curves, or guides.
                if second {
                    fields.push(1);
                }
                for i in fields {
                    for source in self.field(i)?.to_vec() {
                        let edge = self.one(&source)?;
                        let beside = self.whole(&source.of)?.beside(&edge)?;
                        pairs.push(edge);
                        pairs.push(beside);
                    }
                }
                geo("filling", &pairs, &[level(self.text("continuity", "Position"))])
            }
            "ruled" => {
                let kind = match self.text("type", "Normal").as_str() {
                    "Tangent" => 1.0,
                    "Aligned with vector" => 2.0,
                    "Angle from vector" => 3.0,
                    _ => 0.0,
                };
                let edges = self.joined(0)?;
                // The surface that the edges belong to, which gives the normal.
                let first = self.field(0)?[0].clone();
                let owner = self.whole(&first.of)?;
                let beside = match first.at {
                    Some(at) => owner.beside(&owner.sub(at, false)?)?,
                    None => owner,
                };
                let mut n = vec![kind, self.number("distance", "10")? * way, self.number("angle", "15")?.to_radians()];
                n.extend(axis(&self.text("direction", "Z")));
                geo("ruled", &[edges, beside], &n)
            }
            "moveBoundary" => {
                let source = self.field(0)?[0].clone();
                let at = source.at.ok_or("pick an edge of a surface")?;
                let surface = self.whole(&source.of)?;
                let edge = surface.sub(at, false)?;
                let d = self.number("distance", "5")?.abs();
                let d = if self.text("operation", "Extend") == "Trim" { -d } else { d };
                let n = [d, f64::from(self.text("extension", "Linear") == "Natural"), at[0], at[1], at[2]];
                geo("moveBoundary", &[surface.beside(&edge)?], &n)
            }
            "mutualTrim" => {
                let n = [f64::from(self.text("first", "Back") == "Front"), f64::from(self.text("second", "Back") == "Front")];
                geo("mutualTrim", &[self.joined(0)?, self.joined(1)?], &n)
            }
            _ => Err("this Tierra does not have that tool".into()),
        }
    }
}

fn points(text: &str, v: &Variables) -> Result<Vec<f64>, String> {
    let mut out = Vec::new();
    for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
        let parts: Vec<&str> = line.split(',').collect();
        if parts.len() != 3 {
            return Err(format!("“{line}” is not a point: write x, y, z"));
        }
        for part in parts {
            out.push(eval(part.trim(), v)?);
        }
    }
    if out.len() > 3000 {
        return Err("1000 points at most".into());
    }
    Ok(out)
}

/// All bodies, in order. A failed one has its reason and no shape.
pub fn build(document: &Document) -> Vec<(String, Result<Solid, String>)> {
    let mut made = HashMap::new();
    let mut parts = HashMap::new();
    let mut failed = Vec::new();
    for body in &document.bodies {
        match (Making { document, made: &made, parts: &mut parts, body }).make() {
            Ok(shape) => drop(made.insert(body.id.clone(), shape)),
            Err(why) => failed.push((body.id.clone(), why)),
        }
    }
    let result = |b: &Body| {
        let shape = made.remove(&b.id);
        let why = || failed.iter().find(|f| f.0 == b.id).map(|f| f.1.clone()).unwrap_or_default();
        (b.id.clone(), shape.ok_or_else(why))
    };
    document.bodies.iter().map(result).collect()
}

/// What the window draws of them.
pub fn views(document: &Document) -> Vec<View> {
    let view = |(id, shape): (String, Result<Solid, String>)| {
        let mut view =
            View { id, mesh: None, volume: 0.0, mass: 0.0, size: [0.0; 3], at: [0.0; 3], failure: None, surface: true };
        let drawn = shape.and_then(|s| {
            let b = s.bounds()?;
            view.size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
            s.mesh()
        });
        match drawn {
            Ok(mesh) => view.mesh = Some(mesh),
            Err(why) => view.failure = Some(Failure { feature: None, why }),
        }
        view
    };
    build(document).into_iter().map(view).collect()
}
