//! The recipe of a project (`tierra.json`), and how it becomes solids.

use crate::finish;
use crate::make::{Enclose, Extras, Loft, Maker, Revolve, Rib, Sweep, Thicken, Uses};
use crate::place::{Layout, Move, PlaneRef};
use crate::reference::Reference;
use crate::sketch::Sketch;
use crate::solid::{Edges, FaceAt, Mesh, Solid};
use crate::value::{Variables, eval};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

/// 2 added extrudes of picked regions and faces, 3 picked edges and faces of fillets, chamfers and shells,
/// 4 suppressed features, 5 curves and surfaces,
/// 6 holes on sketch points, threads, blends, draft, direct editing and more shells,
/// 7 patterns, mirrors, booleans, splits, transforms, copies, planes, mate connectors, derived and composite parts.
/// 8 frames and sheet metal.
/// 9 revolve, sweep, loft, thicken, enclose, rib and the options of an extrude.
/// 10 moves with the arrows,
/// 11 reference images.
pub const FORMAT: u32 = 11;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub format: u32,
    pub name: String,
    #[serde(default)]
    pub description: String,
    /// Preferred ones. New parts are made of the first.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub materials: Vec<String>,
    #[serde(default)]
    pub variables: Variables,
    #[serde(default)]
    pub parts: Vec<Part>,
    /// Drawings on a plane. Parts extrude them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sketches: Vec<Sketch>,
    /// Curves and surfaces.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bodies: Vec<crate::body::Body>,
    /// Planes and mate connectors, each able to use the ones before it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub references: Vec<Reference>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub composites: Vec<Composite>,
    /// The parts list: folders, and the order. Parts that it leaves out come last.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub outline: Vec<Node>,
    /// Reference images to draw over.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub images: Vec<crate::picture::Picture>,
    /// More of a part in the assembly. They follow the part's shape.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub copies: Vec<Copied>,
}

/// A line of the parts list: a part by its id, or a folder of lines.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Node {
    Part(String),
    Folder {
        #[serde(default)]
        id: String,
        name: String,
        items: Vec<Node>,
    },
}

impl Node {
    /// The ids of the parts on this line and inside it.
    pub fn parts<'a>(&'a self, out: &mut Vec<&'a str>) {
        match self {
            Node::Part(id) => out.push(id),
            Node::Folder { items, .. } => items.iter().for_each(|n| n.parts(out)),
        }
    }

    /// The name and the items of the folder `id`, here or inside.
    pub fn folder<'a>(&'a self, id: &str) -> Option<(&'a str, &'a [Node])> {
        match self {
            Node::Part(_) => None,
            Node::Folder { id: own, name, items } if own == id => Some((name, items)),
            Node::Folder { items, .. } => items.iter().find_map(|n| n.folder(id)),
        }
    }
}

/// Several parts handled as one.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Composite {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub parts: Vec<String>,
    /// Its parts are only reached through it.
    #[serde(default)]
    pub closed: bool,
}

/// A part of another project as it was when it was brought in, with all it was built from.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Derived {
    /// The project it came from, and the part in it.
    pub project: String,
    pub part: String,
    pub parts: Vec<Part>,
    #[serde(default)]
    pub sketches: Vec<Sketch>,
    #[serde(default)]
    pub variables: Variables,
}

impl Derived {
    pub fn of(document: &Document, project: &str, part: &str) -> Result<Self, String> {
        let source = document.parts.iter().find(|p| p.id == part).ok_or("that part is no longer in its project")?;
        source.finished(document)?;
        let mut parts = needed(source, Scope::from(document)).0;
        parts.insert(0, source.clone());
        let features = || parts.iter().flat_map(|p| p.features.iter());
        let sketches = document.sketches.iter().filter(|s| features().any(|f| f.uses(&s.id))).cloned().collect();
        Ok(Self { project: project.into(), part: part.into(), parts, sketches, variables: document.variables.clone() })
    }

    fn solid(&self) -> Result<Solid, String> {
        let part = self.parts.iter().find(|p| p.id == self.part).ok_or("the derived part is broken")?;
        part.finished(Scope { variables: &self.variables, sketches: &self.sketches, parts: &self.parts, bodies: &[] })
    }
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
    /// Names that replace the kind of a feature, by its place in `features`.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub names: BTreeMap<usize, String>,
    /// Places of the features that are kept and not built.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    pub suppressed: BTreeSet<usize>,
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
    /// Picked regions of sketches and flat faces of parts, pulled along their normals.
    ProfileExtrude {
        profiles: Vec<Profile>,
        op: Op,
        depth: String,
        /// Against the normal.
        #[serde(default)]
        reverse: bool,
        /// All the way through what is there, whatever `depth` says.
        #[serde(default)]
        through: bool,
        #[serde(flatten)]
        extras: Box<Extras>,
    },
    Revolve(Box<Revolve>),
    Sweep(Box<Sweep>),
    Loft(Box<Loft>),
    Thicken(Box<Thicken>),
    Enclose(Box<Enclose>),
    Rib(Box<Rib>),
    /// Another part that an extrude merged into this one.
    Join {
        part: String,
        at: [String; 3],
        features: Vec<Feature>,
    },
    /// A tube or an angle along the lines of a sketch.
    Frame {
        sketch: String,
        /// `square`, `round` or `angle`.
        profile: String,
        size: String,
        wall: String,
        /// `miter` or `butt`.
        corner: String,
    },
    /// Plates over the ends of a frame.
    EndCap {
        faces: Vec<FaceAt>,
        thickness: String,
    },
    /// A triangle that braces the corner between two faces.
    Gusset {
        faces: Vec<FaceAt>,
        size: String,
        thickness: String,
    },
    /// The first wall of a sheet metal part: a region of a sketch, `thickness` thick.
    SheetMetal {
        sketch: String,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        regions: Vec<[f64; 2]>,
        thickness: String,
        /// Where the neutral line of a bend is, from the inside, as a part of the thickness.
        k: String,
    },
    /// A bend at the edge through `at`, and the wall after it. The bend goes to the side of the picked edge.
    Flange {
        at: [f64; 3],
        length: String,
        angle: String,
        radius: String,
    },
    /// Two right angles: the wall steps over by `offset` and goes on.
    Jog {
        at: [f64; 3],
        offset: String,
        length: String,
        radius: String,
    },
    /// From the top, all the way through.
    Hole {
        x: String,
        y: String,
        diameter: String,
    },
    /// `points` (one on each picked edge) and `faces` (all their edges) replace `edges` when there are any.
    Fillet {
        edges: Edges,
        radius: String,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        points: Vec<[f64; 3]>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        faces: Vec<FaceAt>,
    },
    Chamfer {
        edges: Edges,
        size: String,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        points: Vec<[f64; 3]>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        faces: Vec<FaceAt>,
    },
    /// `faces` replace `open` when there are any.
    Shell {
        open: Side,
        thickness: String,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        faces: Vec<FaceAt>,
        /// The wall goes around the part instead of into it.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        outward: bool,
        /// With no faces: hollow without an opening.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        closed: bool,
    },
    /// Holes at points of a sketch.
    #[serde(rename_all = "camelCase")]
    Holes {
        sketch: String,
        points: Vec<u32>,
        hole: HoleKind,
        style: HoleStyle,
        /// A screw size such as `M3`, for all but drilled holes.
        #[serde(default)]
        size: String,
        #[serde(default)]
        fit: Fit,
        #[serde(default = "zero")]
        diameter: String,
        end: HoleEnd,
        #[serde(default = "zero")]
        depth: String,
        #[serde(default)]
        tip: Tip,
        #[serde(default = "zero")]
        cb_diameter: String,
        #[serde(default = "zero")]
        cb_depth: String,
        #[serde(default = "zero")]
        cs_diameter: String,
        #[serde(default = "zero")]
        allowance: String,
    },
    /// A modeled thread on a round shaft. An empty `length` is the whole face.
    Thread {
        face: FaceAt,
        pitch: String,
        #[serde(default)]
        length: String,
        #[serde(default)]
        chamfer: bool,
        #[serde(default)]
        undercut: bool,
        #[serde(default = "zero")]
        allowance: String,
    },
    /// A round blend where two sets of faces meet.
    Blend {
        first: Vec<FaceAt>,
        second: Vec<FaceAt>,
        radius: String,
    },
    /// Tilts faces by `angle` degrees from where they cross the neutral face.
    Draft {
        neutral: FaceAt,
        faces: Vec<FaceAt>,
        angle: String,
        #[serde(default)]
        flip: bool,
    },
    /// Offsets faces by `distance`, or moves what they bound by `by`.
    MoveFace {
        faces: Vec<FaceAt>,
        #[serde(default = "zero")]
        distance: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        by: Option<[String; 3]>,
    },
    DeleteFace {
        faces: Vec<FaceAt>,
    },
    ReplaceFace {
        faces: Vec<FaceAt>,
        with: FaceAt,
        #[serde(default = "zero")]
        offset: String,
    },
    ModifyFillet {
        faces: Vec<FaceAt>,
        radius: String,
    },
    /// Repeats the steps at `of` in this part, or the whole part when there are none.
    Pattern {
        #[serde(default)]
        of: Vec<usize>,
        layout: Layout,
    },
    Transform {
        by: Move,
    },
    /// Another part as it is, moved. It follows that part.
    Copy {
        part: String,
        #[serde(default)]
        moves: Vec<Move>,
    },
    Boolean {
        op: Combine,
        tools: Vec<Body>,
        /// Clearance around the tools of a subtraction.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        clearance: Option<String>,
    },
    /// Keeps one side of a plane: the one its normal points to, or with `back` the other.
    Split {
        plane: PlaneRef,
        #[serde(default)]
        back: bool,
    },
    /// A part of another project. It changes only when it is brought in again.
    Derived {
        source: Box<Derived>,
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
pub enum Combine {
    Union,
    Subtract,
    Intersect,
}

/// A part that a boolean uses. One that was used up brings its own features along.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Body {
    pub part: String,
    pub at: [String; 3],
    /// Empty: the part is still in the project.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub features: Vec<Feature>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HoleKind {
    Drilled,
    Clearance,
    Tapped,
    Insert,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HoleStyle {
    Simple,
    Counterbore,
    Countersink,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Fit {
    Close,
    #[default]
    Normal,
    Loose,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HoleEnd {
    Blind,
    Through,
    Next,
}

/// The end of a blind hole: a 118° drill point, or flat.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Tip {
    #[default]
    Drill,
    Flat,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Op {
    /// A part of its own.
    New,
    Add,
    Remove,
    Intersect,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Profile {
    /// `regions` are points inside the picked ones; none is every outline of the sketch.
    Sketch {
        sketch: String,
        #[serde(default)]
        regions: Vec<[f64; 2]>,
    },
    Face {
        face: FaceRef,
    },
}

/// A flat face of a part, in the part's own space: where it faces, how far along that, and a point on it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FaceRef {
    pub part: String,
    pub normal: [f64; 3],
    pub offset: f64,
    pub at: [f64; 3],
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
    /// The parts and sketches that a feature made from picks takes.
    fn taken(&self) -> Uses {
        let mut uses = Uses::default();
        match self {
            Self::ProfileExtrude { profiles, extras, .. } => {
                uses.profiles(profiles);
                uses.extras(extras);
            }
            Self::Revolve(f) => uses.revolve(f),
            Self::Sweep(f) => uses.sweep(f),
            Self::Loft(f) => uses.loft(f),
            Self::Thicken(f) => uses.thicken(f),
            Self::Enclose(f) => uses.enclose(f),
            Self::Rib(f) => uses.rib(f),
            _ => {}
        }
        uses
    }

    /// What it does with the shape it makes; None for the features that only change a part.
    pub fn op(&self) -> Option<Op> {
        match self {
            Self::ProfileExtrude { op, .. } => Some(*op),
            Self::Revolve(f) => Some(f.op),
            Self::Sweep(f) => Some(f.op),
            Self::Loft(f) => Some(f.op),
            Self::Thicken(f) => Some(f.op),
            Self::Enclose(f) => Some(f.op),
            Self::Rib(f) => Some(f.op),
            _ => None,
        }
    }

    pub fn moved_freely(&self) -> bool {
        match self {
            Self::Transform { by } => matches!(by, Move::Free { .. }),
            Self::Copy { moves, .. } => moves.iter().any(|m| matches!(m, Move::Free { .. })),
            _ => false,
        }
    }

    /// Whether older versions of Tierra cannot build it.
    pub fn newest(&self) -> bool {
        match self {
            Self::ProfileExtrude { extras, .. } => **extras != Extras::default(),
            Self::Revolve(_) | Self::Sweep(_) | Self::Loft(_) | Self::Thicken(_) | Self::Enclose(_) | Self::Rib(_) => true,
            Self::Script { made, .. } | Self::Join { features: made, .. } => made.iter().any(Self::newest),
            _ => false,
        }
    }

    /// Whether it is built from this sketch.
    pub fn uses(&self, id: &str) -> bool {
        match self {
            Self::SketchExtrude { sketch, .. }
            | Self::Holes { sketch, .. }
            | Self::Frame { sketch, .. }
            | Self::SheetMetal { sketch, .. } => sketch == id,
            Self::Pattern { layout: Layout::Curve { sketch, .. }, .. } => sketch == id,
            Self::Boolean { tools, .. } => tools.iter().any(|t| t.features.iter().any(|f| f.uses(id))),
            Self::Script { made, .. } | Self::Join { features: made, .. } => made.iter().any(|f| f.uses(id)),
            _ => self.taken().sketches.iter().any(|s| s == id),
        }
    }

    /// The other parts that it is made from. `own` is the part that it is in.
    pub fn needs(&self, own: &str, out: &mut Vec<String>) {
        match self {
            Self::Script { made, .. } => made.iter().for_each(|f| f.needs(own, out)),
            Self::Join { part, features, .. } => features.iter().for_each(|f| f.needs(part, out)),
            Self::Copy { part, .. } => out.push(part.clone()),
            Self::Boolean { tools, .. } => {
                for t in tools {
                    match t.features.is_empty() {
                        true => out.push(t.part.clone()),
                        false => t.features.iter().for_each(|f| f.needs(&t.part, out)),
                    }
                }
            }
            _ => out.extend(self.taken().parts.into_iter().filter(|p| p != own)),
        }
    }

    /// Whether it holds picks of edges or faces, which older versions would not see.
    pub fn picks(&self) -> bool {
        match self {
            Self::Fillet { points, faces, .. } | Self::Chamfer { points, faces, .. } => !points.is_empty() || !faces.is_empty(),
            Self::Shell { faces, .. } => !faces.is_empty(),
            Self::Script { made, .. } | Self::Join { features: made, .. } => made.iter().any(Self::picks),
            _ => false,
        }
    }

    /// Whether it is a frame or sheet metal, which versions before those do not know.
    pub fn fabrication(&self) -> bool {
        match self {
            Self::Frame { .. }
            | Self::EndCap { .. }
            | Self::Gusset { .. }
            | Self::SheetMetal { .. }
            | Self::Flange { .. }
            | Self::Jog { .. } => true,
            Self::Script { made, .. } | Self::Join { features: made, .. } => made.iter().any(Self::fabrication),
            _ => false,
        }
    }

    /// Whether older versions do not know it at all.
    pub fn finishing(&self) -> bool {
        match self {
            Self::Holes { .. }
            | Self::Thread { .. }
            | Self::Blend { .. }
            | Self::Draft { .. }
            | Self::MoveFace { .. }
            | Self::DeleteFace { .. }
            | Self::ReplaceFace { .. }
            | Self::ModifyFillet { .. } => true,
            Self::Shell { outward, closed, .. } => *outward || *closed,
            Self::Script { made, .. } | Self::Join { features: made, .. } => made.iter().any(Self::finishing),
            _ => false,
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::Extrude { cut: false, .. } | Self::SketchExtrude { cut: false, .. } => "Extrude",
            Self::Extrude { cut: true, .. } | Self::SketchExtrude { cut: true, .. } => "Cut",
            Self::ProfileExtrude { op: Op::Remove, .. } => "Cut",
            Self::ProfileExtrude { op: Op::Intersect, .. } => "Intersect",
            Self::ProfileExtrude { .. } => "Extrude",
            Self::Revolve(_) => "Revolve",
            Self::Sweep(_) => "Sweep",
            Self::Loft(_) => "Loft",
            Self::Thicken(_) => "Thicken",
            Self::Enclose(_) => "Enclose",
            Self::Rib(_) => "Rib",
            Self::Join { .. } => "Merge",
            Self::Pattern { layout: Layout::Mirror { .. }, .. } => "Mirror",
            Self::Pattern { .. } => "Pattern",
            Self::Transform { .. } => "Transform",
            Self::Copy { .. } => "Copy",
            Self::Boolean { .. } => "Boolean",
            Self::Split { .. } => "Split",
            Self::Derived { .. } => "Derived",
            Self::Hole { .. } => "Hole",
            Self::Frame { .. } => "Frame",
            Self::EndCap { .. } => "End cap",
            Self::Gusset { .. } => "Gusset",
            Self::SheetMetal { .. } => "Sheet metal",
            // A bend that turns right back is a hem.
            Self::Flange { angle, .. } if angle.trim() == "180" => "Hem",
            Self::Flange { .. } => "Flange",
            Self::Jog { .. } => "Jog",
            Self::Fillet { .. } => "Fillet",
            Self::Chamfer { .. } => "Chamfer",
            Self::Shell { .. } => "Shell",
            Self::Holes { .. } => "Hole",
            Self::Thread { .. } => "Thread",
            Self::Blend { .. } => "Face blend",
            Self::Draft { .. } => "Draft",
            Self::MoveFace { .. } => "Move face",
            Self::DeleteFace { .. } => "Delete face",
            Self::ReplaceFace { .. } => "Replace face",
            Self::ModifyFillet { .. } => "Modify fillet",
            Self::Script { .. } => "Script",
        }
    }
}

/// What features can use besides their own sizes.
#[derive(Clone, Copy)]
pub struct Scope<'a> {
    pub variables: &'a Variables,
    pub sketches: &'a [Sketch],
    pub parts: &'a [Part],
    /// Curves and surfaces.
    pub bodies: &'a [crate::body::Body],
}

impl<'a> From<&'a Variables> for Scope<'a> {
    fn from(variables: &'a Variables) -> Self {
        Self { variables, sketches: &[], parts: &[], bodies: &[] }
    }
}

impl<'a> From<&'a Document> for Scope<'a> {
    fn from(d: &'a Document) -> Self {
        Self { variables: &d.variables, sketches: &d.sketches, parts: &d.parts, bodies: &d.bodies }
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
    /// None: a hole that was cut together with the ones after it.
    steps: Vec<(Feature, Option<Solid>)>,
    suppressed: BTreeSet<usize>,
    variables: Variables,
    /// The sketches that the steps were built from.
    sketches: Vec<Sketch>,
    /// The surfaces that they were built from.
    bodies: Vec<crate::body::Body>,
    /// The other parts that they were built from, and where this part stood.
    needed: (Vec<Part>, [String; 3]),
    view: Option<(Part, View)>,
    pub failure: Option<Failure>,
}

impl Built {
    pub fn solid(&self) -> Option<&Solid> {
        self.steps.last().and_then(|s| s.1.as_ref())
    }

    /// Builds what changed since the last time.
    pub(crate) fn update(&mut self, part: &Part, scope: Scope) {
        let v = scope.variables;
        let used = |f: &Feature| scope.sketches.iter().filter(|s| f.uses(&s.id)).cloned().collect::<Vec<_>>();
        let sketches: Vec<Sketch> = part.features.iter().flat_map(used).collect();
        let needed = needed(part, scope);
        // A sketch of a part that this one needs counts too.
        let others = needed.0.iter().flat_map(|p| p.features.iter().flat_map(used));
        let sketches: Vec<Sketch> = sketches.into_iter().chain(others).collect();
        // A surface can be drawn from any sketch.
        let surfaced = std::iter::once(part).chain(&needed.0).any(|p| {
            let mut ids = Vec::new();
            p.features.iter().for_each(|f| f.needs(&p.id, &mut ids));
            ids.iter().any(|id| is_body(id))
        });
        let (sketches, bodies) = if surfaced { (scope.sketches.to_vec(), scope.bodies.to_vec()) } else { (sketches, Vec::new()) };
        if self.variables != *v || self.sketches != sketches || self.needed != needed || self.bodies != bodies {
            self.bodies = bodies;
            self.steps.clear();
            self.view = None;
            self.variables = v.clone();
            self.sketches = sketches;
            self.needed = needed;
        }
        let same = (self.steps.iter().zip(&part.features).enumerate())
            .take_while(|(i, (step, f))| step.0 == **f && self.suppressed.contains(i) == part.suppressed.contains(i))
            .count();
        self.suppressed = part.suppressed.clone();
        self.steps.truncate(same);
        // Holes cut together are kept or built again together.
        while self.steps.last().is_some_and(|s| s.1.is_none()) {
            self.steps.pop();
        }
        self.failure = None;
        while let Some(feature) = part.features.get(self.steps.len()) {
            let i = self.steps.len();
            if let Some((count, solid)) = self.solid().and_then(|s| drilled(s, part, i, v)) {
                let holes = &part.features[i..i + count];
                self.steps.extend(holes.iter().map(|f| (f.clone(), None)));
                if let Some(last) = self.steps.last_mut() {
                    last.1 = Some(solid);
                }
                continue;
            }
            let built = match self.solid() {
                // A suppressed step leaves the part as it was.
                Some(s) if part.suppressed.contains(&i) => s.moved([0.0; 3]),
                before => apply(before, feature, scope, &Owner::of(part)),
            };
            match built {
                Ok(next) => self.steps.push((feature.clone(), Some(next))),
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
    /// It has no inside: nothing to print.
    pub surface: bool,
}

/// The holes from `first` on that do not overlap, cut in one step. None: there are not two of them, or
/// something is wrong, and building them one by one says what.
fn drilled(s: &Solid, part: &Part, first: usize, v: &Variables) -> Option<(usize, Solid)> {
    let mut holes: Vec<[f64; 3]> = Vec::new();
    for (i, feature) in part.features.iter().enumerate().skip(first) {
        let Feature::Hole { x, y, diameter } = feature else { break };
        if part.suppressed.contains(&i) {
            break;
        }
        let (Ok(x), Ok(y), Ok(d)) = (eval(x, v), eval(y, v), positive("diameter", diameter, v)) else { break };
        if holes.iter().any(|h| (h[0] - x).hypot(h[1] - y) <= h[2] + d / 2.0 + 1e-3) {
            break;
        }
        holes.push([x, y, d / 2.0]);
    }
    if holes.len() < 2 {
        return None;
    }
    let b = s.bounds().ok()?;
    let cut = s.drill(&holes, b[2] - 1.0, b[5] - b[2] + 2.0).ok()?;
    Some((holes.len(), cut))
}

/// Whether the id is of a curve or surface, not of a part.
pub(crate) fn is_body(id: &str) -> bool {
    id.starts_with('b')
}

/// The parts that `part` needs, directly or through others.
fn needed(part: &Part, scope: Scope) -> (Vec<Part>, [String; 3]) {
    let mut ids = Vec::new();
    part.features.iter().for_each(|f| f.needs(&part.id, &mut ids));
    let drawn_on = |f: &Feature| {
        let on = scope.sketches.iter().filter(|s| f.uses(&s.id)).filter_map(|s| s.on.as_ref());
        on.map(|o| o.part.clone()).collect::<Vec<_>>()
    };
    ids.extend(part.features.iter().flat_map(drawn_on));
    let mut found: Vec<Part> = Vec::new();
    while let Some(id) = ids.pop() {
        if id != part.id
            && !found.iter().any(|p| p.id == id)
            && let Some(p) = scope.parts.iter().find(|p| p.id == id)
        {
            p.features.iter().for_each(|f| f.needs(&p.id, &mut ids));
            ids.extend(p.features.iter().flat_map(drawn_on));
            found.push(p.clone());
        }
    }
    (found, part.at.clone())
}

/// The part that is being built.
#[derive(Clone)]
pub(crate) struct Owner {
    pub id: String,
    pub at: [String; 3],
    /// The parts that wait for it, so that two cannot wait for each other.
    waiting: Vec<String>,
    /// Its features, which a pattern repeats.
    features: Vec<Feature>,
}

impl Owner {
    fn of(part: &Part) -> Self {
        Self { id: part.id.clone(), at: part.at.clone(), waiting: Vec::new(), features: part.features.clone() }
    }
}

pub(crate) fn point(at: &[String; 3], v: &Variables) -> Result<[f64; 3], String> {
    Ok([eval(&at[0], v)?, eval(&at[1], v)?, eval(&at[2], v)?])
}

/// The solid of another part, as far as it builds.
pub(crate) fn other(id: &str, scope: Scope, own: &Owner) -> Result<(Solid, [f64; 3]), String> {
    let part = scope.parts.iter().find(|p| p.id == id).ok_or("the part of a picked face is no longer in the project")?;
    if own.waiting.iter().any(|w| w == id) {
        return Err(format!("{} and this part are pulled from each other", part.name));
    }
    let mut inner = Owner::of(part);
    inner.waiting = own.waiting.iter().chain([&own.id]).cloned().collect();
    let mut solid: Option<Solid> = None;
    for (i, feature) in part.features.iter().enumerate() {
        if part.suppressed.contains(&i) {
            continue;
        }
        solid = Some(apply(solid.as_ref(), feature, scope, &inner)?);
    }
    let solid = solid.ok_or(format!("{} is empty", part.name))?;
    Ok((solid, point(&part.at, scope.variables)?))
}

/// The shape that a feature makes from its picks, in the space of the part `own`. `before` is that part
/// so far.
fn shaped_by(before: Option<&Solid>, feature: &Feature, scope: Scope, own: &Owner) -> Result<Solid, String> {
    let maker = Maker { before, scope, own };
    match feature {
        Feature::ProfileExtrude { profiles, depth, reverse, through, extras, .. } => {
            maker.extrude(profiles, depth, *reverse, *through, extras)
        }
        Feature::Revolve(f) => maker.revolve(f),
        Feature::Sweep(f) => maker.sweep(f),
        Feature::Loft(f) => maker.loft(f),
        Feature::Thicken(f) => maker.thicken(f),
        Feature::Enclose(f) => maker.enclose(f),
        Feature::Rib(f) => maker.rib(f),
        _ => unreachable!(),
    }
}

/// Which parts a feature that adds, removes or intersects touches, in the order of the document.
pub fn touched(document: &Document, feature: &Feature) -> Vec<String> {
    let scope = Scope::from(document);
    let op = feature.op();
    let touches = |part: &Part| -> Result<bool, String> {
        let solid = part.finished(scope)?;
        let new = shaped_by(Some(&solid), feature, scope, &Owner::of(part))?;
        if op == Some(Op::Add) { solid.touches(&new) } else { Ok(solid.common(&new).is_ok()) }
    };
    document.parts.iter().filter(|p| touches(p).unwrap_or(false)).map(|p| p.id.clone()).collect()
}

pub(crate) fn positive(what: &str, text: &str, v: &Variables) -> Result<f64, String> {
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

fn scripted(before: Option<&Solid>, made: &[Feature], scope: Scope, own: &Owner) -> Result<Solid, String> {
    let mut built: Option<Solid> = None;
    for feature in made {
        if matches!(feature, Feature::Script { .. }) {
            return Err("a script cannot add another script".into());
        }
        built = Some(apply(built.as_ref().or(before), feature, scope, own)?);
    }
    built.ok_or("the script made nothing".into())
}

/// One hole at each picked point of the sketch, square to its plane.
fn drill_all(
    part: &Solid,
    hole: &finish::Hole,
    sketch: &str,
    points: &[u32],
    scope: Scope,
    own: &Owner,
) -> Result<Solid, String> {
    let v = scope.variables;
    let drawn = scope.sketches.iter().find(|s| s.id == *sketch).ok_or("its sketch is no longer in the project")?;
    let frame = drawn.frame();
    let mut origin = frame.origin;
    if !frame.part.is_empty() && frame.part != own.id {
        let face = scope
            .parts
            .iter()
            .find(|p| p.id == frame.part)
            .ok_or("the part its sketch is drawn on is no longer in the project")?;
        let (from, at) = (point(&face.at, v)?, point(&own.at, v)?);
        origin = [0, 1, 2].map(|i| origin[i] + from[i] - at[i]);
    }
    let (n, x) = (frame.normal, frame.x);
    let y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    let mut solid: Option<Solid> = None;
    for id in points {
        let p = drawn.points.iter().find(|p| p.id == *id).ok_or("a picked sketch point is no longer there")?;
        let start = [0, 1, 2].map(|i| origin[i] + x[i] * p.x + y[i] * p.y);
        solid = Some(finish::drill(solid.as_ref().unwrap_or(part), hole, start, n)?);
    }
    solid.ok_or("pick a sketch point".into())
}

fn merge(before: Option<&Solid>, new: Solid, cut: bool) -> Result<Solid, String> {
    match (before, cut) {
        (Some(s), true) => s.cut(&new),
        (Some(s), false) => s.join(&new),
        (None, false) => Ok(new),
        (None, true) => Err("there is nothing to cut yet".into()),
    }
}

fn apply(before: Option<&Solid>, feature: &Feature, scope: Scope, own: &Owner) -> Result<Solid, String> {
    let v = scope.variables;
    if let Feature::Script { made, error, .. } = feature {
        return match error {
            Some(why) => Err(why.clone()),
            None => scripted(before, made, scope, own),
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
    if let Some(op) = feature.op() {
        let new = shaped_by(before, feature, scope, own)?;
        return match before {
            Some(s) if op != Op::New && (!s.is_solid() || !new.is_solid()) => {
                Err("a surface is a part of its own: make it New".into())
            }
            Some(s) if op == Op::Remove => s.cut(&new),
            Some(s) if op == Op::Intersect => s.common(&new),
            Some(s) => s.join(&new),
            None if matches!(op, Op::New | Op::Add) => Ok(new),
            None => Err("there is nothing to cut yet".into()),
        };
    }
    if let Feature::Join { part, at, features } = feature {
        let target = before.ok_or("there is nothing to merge into")?;
        let inner = Owner { id: part.clone(), at: at.clone(), waiting: own.waiting.clone(), features: features.clone() };
        let mut joined: Option<Solid> = None;
        for f in features {
            joined = Some(apply(joined.as_ref(), f, scope, &inner)?);
        }
        let (from, to) = (point(at, v)?, point(&own.at, v)?);
        let joined = joined.ok_or("the merged part is empty")?.moved([0, 1, 2].map(|i| from[i] - to[i]))?;
        return target.join(&joined);
    }
    if let Feature::Frame { sketch, profile, size, wall, corner } = feature {
        let drawn = scope.sketches.iter().find(|s| s.id == *sketch).ok_or("its sketch is no longer in the project")?;
        let kind = match profile.as_str() {
            "round" => 1.0,
            "angle" => 2.0,
            _ => 0.0,
        };
        let mut n = vec![kind, positive("size", size, v)?, positive("wall", wall, v)?, f64::from(corner == "butt")];
        n.extend(drawn.frame().normal);
        n.extend(drawn.lines().into_iter().flatten());
        let new = Solid::geo("frame", &[], &n)?;
        return merge(before, new, false);
    }
    if let Feature::SheetMetal { sketch, regions, thickness, .. } = feature {
        let drawn = scope.sketches.iter().find(|s| s.id == *sketch).ok_or("its sketch is no longer in the project")?;
        let t = positive("thickness", thickness, v)?;
        let new = if regions.is_empty() { drawn.extrude(0.0, t)? } else { drawn.extrude_regions(regions, 0.0, t)? };
        return merge(before, new, false);
    }
    if let Feature::Derived { source } = feature {
        let solid = source.solid()?;
        return match before {
            Some(s) => s.join(&solid),
            None => Ok(solid),
        };
    }
    if let Feature::Copy { part, moves } = feature {
        let (mut solid, from) = other(part, scope, own)?;
        let to = point(&own.at, v)?;
        solid = solid.moved([0, 1, 2].map(|i| from[i] - to[i]))?;
        for m in moves {
            solid = solid.transformed(&m.matrix(v)?)?;
        }
        return match before {
            Some(s) => s.join(&solid),
            None => Ok(solid),
        };
    }
    let s = before.ok_or("a part starts with an extrude")?;
    if !s.is_solid() {
        return Err("a surface can only be thickened or used in another feature".into());
    }
    match feature {
        Feature::Extrude { .. }
        | Feature::SketchExtrude { .. }
        | Feature::ProfileExtrude { .. }
        | Feature::Revolve(_)
        | Feature::Sweep(_)
        | Feature::Loft(_)
        | Feature::Thicken(_)
        | Feature::Enclose(_)
        | Feature::Rib(_)
        | Feature::Join { .. }
        | Feature::Copy { .. }
        | Feature::Derived { .. }
        | Feature::Script { .. }
        | Feature::Frame { .. }
        | Feature::SheetMetal { .. } => unreachable!(),
        Feature::EndCap { faces, thickness } => {
            let picked = faces.iter().map(|f| s.sub(f.at, true)).collect::<Result<Vec<_>, _>>()?;
            if picked.is_empty() {
                return Err("pick the end faces".into());
            }
            let shapes: Vec<&Solid> = [s].into_iter().chain(&picked).collect();
            Solid::geo("endcap", &shapes, &[positive("thickness", thickness, v)?])
        }
        Feature::Gusset { faces, size, thickness } => {
            let [a, b] = faces.as_slice() else { return Err("pick two faces that make a corner".into()) };
            let n = [positive("size", size, v)?, positive("thickness", thickness, v)?];
            Solid::geo("gusset", &[s, &s.sub(a.at, true)?, &s.sub(b.at, true)?], &n)
        }
        Feature::Flange { at, length, angle, radius } => {
            let n = [
                at[0],
                at[1],
                at[2],
                eval(length, v)?,
                positive("angle", angle, v)?.to_radians(),
                positive("radius", radius, v)?,
            ];
            Solid::geo("flange", &[s], &n)
        }
        Feature::Jog { at, offset, length, radius } => {
            let n = [at[0], at[1], at[2], positive("offset", offset, v)?, eval(length, v)?, positive("radius", radius, v)?];
            Solid::geo("jog", &[s], &n)
        }
        Feature::Pattern { of, layout } => patterned(s, of, layout, scope, own),
        Feature::Transform { by } => s.transformed(&by.matrix(v)?),
        Feature::Boolean { op, tools, clearance } => combined(s, *op, tools, clearance.as_deref(), scope, own),
        Feature::Split { plane, back } => {
            let (normal, offset) = plane.plane()?;
            s.half(normal, offset, !back)
        }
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
        Feature::Fillet { edges, radius, points, faces } => s.fillet(*edges, positive("radius", radius, v)?, points, faces),
        Feature::Chamfer { edges, size, points, faces } => s.chamfer(*edges, positive("size", size, v)?, points, faces),
        Feature::Shell { open, thickness, faces, outward, closed } => {
            s.shell(*open == Side::Top, positive("thickness", thickness, v)?, faces, *outward, *closed)
        }
        Feature::Holes {
            sketch,
            points,
            hole,
            style,
            size,
            fit,
            diameter,
            end,
            depth,
            tip,
            cb_diameter,
            cb_depth,
            cs_diameter,
            allowance,
        } => {
            let spec = finish::Hole {
                kind: *hole,
                style: *style,
                size: size.clone(),
                fit: *fit,
                end: *end,
                tip: *tip,
                diameter: eval(diameter, v)?,
                depth: eval(depth, v)?,
                cb_diameter: eval(cb_diameter, v)?,
                cb_depth: eval(cb_depth, v)?,
                cs_diameter: eval(cs_diameter, v)?,
                allowance: eval(allowance, v)?,
            };
            drill_all(s, &spec, sketch, points, scope, own)
        }
        Feature::Thread { face, pitch, length, chamfer, undercut, allowance } => {
            let thread = finish::Thread {
                pitch: positive("pitch", pitch, v)?,
                length: if length.trim().is_empty() { None } else { Some(positive("length", length, v)?) },
                chamfer: *chamfer,
                undercut: *undercut,
                allowance: eval(allowance, v)?,
            };
            finish::thread(s, face, &thread)
        }
        Feature::Blend { first, second, radius } => s.blend(first, second, positive("radius", radius, v)?),
        Feature::Draft { neutral, faces, angle, flip } => {
            let angle = eval(angle, v)?;
            if angle == 0.0 || angle.abs() >= 89.0 {
                return Err("the angle must be between 0 and 89°".into());
            }
            s.draft(neutral, faces, if *flip { -angle } else { angle })
        }
        Feature::MoveFace { faces, distance, by: Some(by) } => {
            let _ = distance;
            finish::translate(s, faces, point(by, v)?)
        }
        Feature::MoveFace { faces, distance, by: None } => {
            let distance = eval(distance, v)?;
            if distance == 0.0 {
                return Err("the distance must not be 0".into());
            }
            s.offset_faces(faces, distance)
        }
        Feature::DeleteFace { faces } => s.without_faces(faces),
        Feature::ReplaceFace { faces, with, offset } => finish::replace(s, faces, with, eval(offset, v)?),
        Feature::ModifyFillet { faces, radius } => finish::refillet(s, faces, positive("radius", radius, v)?),
    }
}

/// What a step adds or takes away, and which of the two.
fn tool(before: &Solid, feature: &Feature, scope: Scope, own: &Owner) -> Result<(Solid, bool), String> {
    let v = scope.variables;
    Ok(match feature {
        Feature::Extrude { shapes, from, depth, cut } => {
            (extrusion(shapes, eval(from, v)?, positive("depth", depth, v)?, v)?, *cut)
        }
        Feature::SketchExtrude { sketch, from, depth, cut } => {
            let drawn = scope.sketches.iter().find(|s| s.id == *sketch).ok_or("its sketch is no longer in the project")?;
            (drawn.extrude(eval(from, v)?, positive("depth", depth, v)?)?, *cut)
        }
        f if f.op().is_some_and(|op| op != Op::Intersect) => {
            (shaped_by(Some(before), f, scope, own)?, f.op() == Some(Op::Remove))
        }
        Feature::Hole { x, y, diameter } => {
            let b = before.bounds()?;
            let r = positive("diameter", diameter, v)? / 2.0;
            (Solid::circle(eval(x, v)?, eval(y, v)?, r, b[2] - 1.0, b[5] - b[2] + 2.0)?, true)
        }
        other => return Err(format!("a pattern cannot repeat a {}", other.label().to_lowercase())),
    })
}

fn patterned(s: &Solid, of: &[usize], layout: &Layout, scope: Scope, own: &Owner) -> Result<Solid, String> {
    let v = scope.variables;
    let instances = layout.instances(scope.sketches, v)?;
    let seeds = if of.is_empty() {
        vec![(s.moved([0.0; 3])?, false)]
    } else {
        of.iter()
            .map(|i| tool(s, own.features.get(*i).ok_or("a step that it repeats is gone")?, scope, own))
            .collect::<Result<Vec<_>, String>>()?
    };
    let mut out = s.moved([0.0; 3])?;
    for moves in &instances {
        for (seed, cut) in &seeds {
            let mut next = seed.moved([0.0; 3])?;
            for m in moves {
                next = next.transformed(&m.matrix(v)?)?;
            }
            out = if *cut { out.cut(&next)? } else { out.join(&next)? };
        }
    }
    Ok(out)
}

fn combined(s: &Solid, op: Combine, tools: &[Body], clearance: Option<&str>, scope: Scope, own: &Owner) -> Result<Solid, String> {
    let v = scope.variables;
    let to = point(&own.at, v)?;
    let mut out = s.moved([0.0; 3])?;
    for body in tools {
        let (solid, from) = if body.features.is_empty() {
            other(&body.part, scope, own)?
        } else {
            let inner = Owner {
                id: body.part.clone(),
                at: body.at.clone(),
                waiting: own.waiting.clone(),
                features: body.features.clone(),
            };
            let mut built: Option<Solid> = None;
            for f in &body.features {
                built = Some(apply(built.as_ref(), f, scope, &inner)?);
            }
            (built.ok_or("a used part is empty")?, point(&body.at, v)?)
        };
        let mut solid = solid.moved([0, 1, 2].map(|i| from[i] - to[i]))?;
        if let Some(text) = clearance
            && op == Combine::Subtract
        {
            solid = solid.grown(positive("clearance", text, v)?)?;
        }
        out = match op {
            Combine::Union => out.join(&solid)?,
            Combine::Subtract => out.cut(&solid)?,
            Combine::Intersect => out.common(&solid)?,
        };
    }
    Ok(out)
}

impl Part {
    /// A sheet metal part laid flat, to cut or print before bending it.
    pub fn flat<'a>(&self, scope: impl Into<Scope<'a>>) -> Result<Solid, String> {
        let scope = scope.into();
        let v = scope.variables;
        let Some(first @ Feature::SheetMetal { k, .. }) = self.features.first() else {
            return Err("only a sheet metal part can be laid flat".into());
        };
        let base = apply(None, first, scope, &Owner::of(self))?;
        let mut n = vec![eval(k, v)?];
        for (i, f) in self.features.iter().enumerate().skip(1) {
            if self.suppressed.contains(&i) {
                continue;
            }
            match f {
                Feature::Flange { at, length, angle, radius } => {
                    n.extend(at);
                    n.extend([eval(length, v)?, eval(angle, v)?.to_radians(), eval(radius, v)?]);
                }
                _ => return Err(format!("the flat pattern cannot take the {} yet", f.label().to_lowercase())),
            }
        }
        Solid::geo("unfold", &[&base], &n)
    }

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
            (Some((_, Some(s))), None) => Ok(s),
            _ => Err(format!("{} is empty", self.name)),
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
        let mut view = View {
            id: self.id.clone(),
            mesh: None,
            volume: 0.0,
            mass: 0.0,
            size: [0.0; 3],
            at: [0.0; 3],
            failure: None,
            surface: false,
        };
        let mut measure = || -> Result<(), String> {
            view.at = self.place(v)?;
            if let Some(s) = solid {
                view.surface = !s.is_solid();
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
