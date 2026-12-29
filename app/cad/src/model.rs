//! The recipe of a project (`tierra.json`), and how it becomes solids.

use crate::sketch::Sketch;
use crate::solid::{Edges, Mesh, Solid};
use crate::value::{Variables, eval};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const FORMAT: u32 = 1;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub format: u32,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub variables: Variables,
    #[serde(default)]
    pub parts: Vec<Part>,
    /// Drawings on a plane. Parts extrude them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sketches: Vec<Sketch>,
    /// More of a part in the assembly. They follow the part's shape.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub copies: Vec<Copied>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Copied {
    pub id: String,
    /// The part's id.
    pub of: String,
    pub at: [String; 3],
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Part {
    /// Never changes and is never used again.
    pub id: String,
    pub name: String,
    pub material: String,
    pub color: String,
    /// Where it stands beside the other parts.
    #[serde(default = "origin")]
    pub at: [String; 3],
    pub features: Vec<Feature>,
}

fn origin() -> [String; 3] {
    ["0", "0", "0"].map(String::from)
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Feature {
    /// Closed shapes on a flat plane at `from`, pulled up by `depth`.
    Extrude {
        shapes: Vec<Shape>,
        from: String,
        depth: String,
        /// Takes material away instead of adding it.
        #[serde(default)]
        cut: bool,
    },
    /// The closed outlines of a sketch, pulled along its plane from `from` by `depth`.
    SketchExtrude {
        sketch: String,
        #[serde(default = "zero")]
        from: String,
        depth: String,
        #[serde(default)]
        cut: bool,
    },
    /// From the top, all the way through.
    Hole {
        x: String,
        y: String,
        diameter: String,
    },
    Fillet {
        edges: Edges,
        radius: String,
    },
    Chamfer {
        edges: Edges,
        size: String,
    },
    Shell {
        open: Side,
        thickness: String,
    },
    /// The features that a script made. They are kept, so that the part builds the same without running it.
    Script {
        file: String,
        name: String,
        #[serde(default)]
        values: BTreeMap<String, String>,
        #[serde(default)]
        made: Vec<Feature>,
        /// Why the script failed the last time it ran.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        error: Option<String>,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Side {
    Top,
    Bottom,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Shape {
    /// x and y are its center; r rounds its corners.
    Rect {
        x: String,
        y: String,
        w: String,
        h: String,
        #[serde(default = "zero")]
        r: String,
        #[serde(default)]
        inside: bool,
    },
    Circle {
        x: String,
        y: String,
        d: String,
        /// A cutout in the other shapes of the sketch.
        #[serde(default)]
        inside: bool,
    },
}

fn zero() -> String {
    "0".into()
}

/// Name, and density in g/cm³.
pub const MATERIALS: [(&str, f64); 7] =
    [("PLA", 1.24), ("PETG", 1.27), ("TPU", 1.21), ("ABS", 1.04), ("ASA", 1.07), ("Aluminum", 2.70), ("Steel", 7.85)];

pub fn density(material: &str) -> Result<f64, String> {
    MATERIALS.iter().find(|m| m.0 == material).map(|m| m.1).ok_or(format!("there is no material “{material}”"))
}

impl Feature {
    /// Whether it is built from this sketch.
    pub fn uses(&self, id: &str) -> bool {
        match self {
            Self::SketchExtrude { sketch, .. } => sketch == id,
            Self::Script { made, .. } => made.iter().any(|f| f.uses(id)),
            _ => false,
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::Extrude { cut: false, .. } | Self::SketchExtrude { cut: false, .. } => "Extrude",
            Self::Extrude { cut: true, .. } | Self::SketchExtrude { cut: true, .. } => "Cut",
            Self::Hole { .. } => "Hole",
            Self::Fillet { .. } => "Fillet",
            Self::Chamfer { .. } => "Chamfer",
            Self::Shell { .. } => "Shell",
            Self::Script { .. } => "Script",
        }
    }
}

/// What features can use besides their own sizes.
#[derive(Clone, Copy)]
pub struct Scope<'a> {
    pub variables: &'a Variables,
    pub sketches: &'a [Sketch],
}

impl<'a> From<&'a Variables> for Scope<'a> {
    fn from(variables: &'a Variables) -> Self {
        Self { variables, sketches: &[] }
    }
}

impl<'a> From<&'a Document> for Scope<'a> {
    fn from(d: &'a Document) -> Self {
        Self { variables: &d.variables, sketches: &d.sketches }
    }
}

/// A feature that could not be built. Nothing after it is built either.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Failure {
    /// Its place in the part's features. None: the part's position or material.
    pub feature: Option<usize>,
    pub why: String,
}

/// A part as far as it could be built: the solid after each feature, so that a change to a late feature
/// does not build the early ones again.
#[derive(Default)]
pub struct Built {
    steps: Vec<(Feature, Solid)>,
    variables: Variables,
    /// The sketches that the steps were built from.
    sketches: Vec<Sketch>,
    view: Option<(Part, View)>,
    pub failure: Option<Failure>,
}

impl Built {
    pub fn solid(&self) -> Option<&Solid> {
        self.steps.last().map(|s| &s.1)
    }

    /// Builds what changed since the last time.
    fn update(&mut self, part: &Part, scope: Scope) {
        let v = scope.variables;
        let used = |f: &Feature| scope.sketches.iter().filter(|s| f.uses(&s.id)).cloned().collect::<Vec<_>>();
        let sketches: Vec<Sketch> = part.features.iter().flat_map(used).collect();
        if self.variables != *v || self.sketches != sketches {
            self.steps.clear();
            self.view = None;
            self.variables = v.clone();
            self.sketches = sketches;
        }
        let same = self.steps.iter().zip(&part.features).take_while(|(step, f)| step.0 == **f).count();
        self.steps.truncate(same);
        self.failure = None;
        for (i, feature) in part.features.iter().enumerate().skip(same) {
            match apply(self.solid(), feature, scope) {
                Ok(next) => self.steps.push((feature.clone(), next)),
                Err(why) => {
                    self.failure = Some(Failure { feature: Some(i), why });
                    return;
                }
            }
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub id: String,
    pub mesh: Option<Mesh>,
    /// mm³
    pub volume: f64,
    /// Grams, printed solid.
    pub mass: f64,
    pub size: [f64; 3],
    pub at: [f64; 3],
    pub failure: Option<Failure>,
}

fn positive(what: &str, text: &str, v: &Variables) -> Result<f64, String> {
    let value = eval(text, v)?;
    if value > 0.0 { Ok(value) } else { Err(format!("the {what} must be more than 0")) }
}

fn shape(s: &Shape, z: f64, depth: f64, v: &Variables) -> Result<(Solid, bool), String> {
    match s {
        Shape::Rect { x, y, w, h, r, inside } => {
            let (w, h, r) = (positive("width", w, v)?, positive("height", h, v)?, eval(r, v)?);
            if r < 0.0 || r * 2.0 > w.min(h) {
                return Err("the corner radius does not fit in the rectangle".into());
            }
            Ok((Solid::rect(eval(x, v)?, eval(y, v)?, w, h, r, z, depth)?, *inside))
        }
        Shape::Circle { x, y, d, inside } => {
            Ok((Solid::circle(eval(x, v)?, eval(y, v)?, positive("diameter", d, v)? / 2.0, z, depth)?, *inside))
        }
    }
}

fn extrusion(shapes: &[Shape], z: f64, depth: f64, v: &Variables) -> Result<Solid, String> {
    let all = shapes.iter().map(|s| shape(s, z, depth, v)).collect::<Result<Vec<_>, _>>()?;
    let mut solid: Option<Solid> = None;
    let (cutouts, outsides): (Vec<_>, Vec<_>) = all.into_iter().partition(|s| s.1);
    for (next, _) in outsides {
        solid = Some(match solid {
            Some(s) => s.join(&next)?,
            None => next,
        });
    }
    let mut solid = solid.ok_or("the sketch needs a shape that is not a cutout")?;
    for (next, _) in cutouts {
        solid = solid.cut(&next)?;
    }
    Ok(solid)
}

fn scripted(before: Option<&Solid>, made: &[Feature], scope: Scope) -> Result<Solid, String> {
    let mut built: Option<Solid> = None;
    for feature in made {
        if matches!(feature, Feature::Script { .. }) {
            return Err("a script cannot add another script".into());
        }
        built = Some(apply(built.as_ref().or(before), feature, scope)?);
    }
    built.ok_or("the script made nothing".into())
}

fn merge(before: Option<&Solid>, new: Solid, cut: bool) -> Result<Solid, String> {
    match (before, cut) {
        (Some(s), true) => s.cut(&new),
        (Some(s), false) => s.join(&new),
        (None, false) => Ok(new),
        (None, true) => Err("there is nothing to cut yet".into()),
    }
}

fn apply(before: Option<&Solid>, feature: &Feature, scope: Scope) -> Result<Solid, String> {
    let v = scope.variables;
    if let Feature::Script { made, error, .. } = feature {
        return match error {
            Some(why) => Err(why.clone()),
            None => scripted(before, made, scope),
        };
    }
    if let Feature::Extrude { shapes, from, depth, cut } = feature {
        let new = extrusion(shapes, eval(from, v)?, positive("depth", depth, v)?, v)?;
        return merge(before, new, *cut);
    }
    if let Feature::SketchExtrude { sketch, from, depth, cut } = feature {
        let drawn = scope.sketches.iter().find(|s| s.id == *sketch).ok_or("its sketch is no longer in the project")?;
        let new = drawn.extrude(eval(from, v)?, positive("depth", depth, v)?)?;
        return merge(before, new, *cut);
    }
    let s = before.ok_or("a part starts with an extrude")?;
    match feature {
        Feature::Extrude { .. } | Feature::SketchExtrude { .. } | Feature::Script { .. } => unreachable!(),
        Feature::Hole { x, y, diameter } => {
            let b = s.bounds()?;
            let r = positive("diameter", diameter, v)? / 2.0;
            let drill = Solid::circle(eval(x, v)?, eval(y, v)?, r, b[2] - 1.0, b[5] - b[2] + 2.0)?;
            let cut = s.cut(&drill)?;
            if (cut.rough_volume()? - s.rough_volume()?).abs() < 1e-6 {
                return Err("the hole does not touch the part".into());
            }
            Ok(cut)
        }
        Feature::Fillet { edges, radius } => s.fillet(*edges, positive("radius", radius, v)?),
        Feature::Chamfer { edges, size } => s.chamfer(*edges, positive("size", size, v)?),
        Feature::Shell { open, thickness } => s.shell(*open == Side::Top, positive("thickness", thickness, v)?),
    }
}

impl Part {
    pub fn build<'a>(&self, scope: impl Into<Scope<'a>>) -> Built {
        let mut built = Built::default();
        built.update(self, scope.into());
        built
    }

    pub fn place(&self, v: &Variables) -> Result<[f64; 3], String> {
        Ok([eval(&self.at[0], v)?, eval(&self.at[1], v)?, eval(&self.at[2], v)?])
    }

    /// The finished solid, or why there is none. Never a half-built part.
    pub fn finished<'a>(&self, scope: impl Into<Scope<'a>>) -> Result<Solid, String> {
        let mut built = self.build(scope);
        match (built.steps.pop(), built.failure) {
            (_, Some(f)) => Err(format!("{}: {}", self.name, f.why)),
            (Some((_, s)), None) => Ok(s),
            (None, None) => Err(format!("{} is empty", self.name)),
        }
    }

    pub fn view<'a>(&self, scope: impl Into<Scope<'a>>) -> View {
        self.view_again(&mut Built::default(), scope)
    }

    /// Reuses what `built` has from the last time.
    pub fn view_again<'a>(&self, built: &mut Built, scope: impl Into<Scope<'a>>) -> View {
        let scope = scope.into();
        let v = scope.variables;
        built.update(self, scope);
        if let Some((part, view)) = &built.view
            && part == self
        {
            return view.clone();
        }
        let view = self.measure(built.solid(), built.failure.clone(), v);
        built.view = Some((self.clone(), view.clone()));
        view
    }

    fn measure(&self, solid: Option<&Solid>, mut failure: Option<Failure>, v: &Variables) -> View {
        let mut view =
            View { id: self.id.clone(), mesh: None, volume: 0.0, mass: 0.0, size: [0.0; 3], at: [0.0; 3], failure: None };
        let mut measure = || -> Result<(), String> {
            view.at = self.place(v)?;
            if let Some(s) = solid {
                view.volume = s.volume()?;
                view.mass = view.volume / 1000.0 * density(&self.material)?;
                let b = s.bounds()?;
                view.size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
                view.mesh = Some(s.mesh()?);
            }
            Ok(())
        };
        if let Err(why) = measure() {
            failure = failure.or(Some(Failure { feature: None, why }));
        }
        view.failure = failure;
        view
    }
}
