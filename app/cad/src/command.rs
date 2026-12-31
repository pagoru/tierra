//! Every change to a project. The window sends these, and scripts will use the same ones.

use crate::body::{self, Body};
use crate::make::Until;
use crate::model::{
    Body as Tooled, Built, Combine, Composite, Copied, Document, FORMAT, Failure, Feature, Node, Op, Part, density, point,
};
use crate::picture::Picture;
use crate::place::{Layout, Move, PlaneRef};
use crate::reference::{Definition, Reference, follow, used};
use crate::sketch::Sketch;
use crate::steps::Area;
use crate::value::{eval, is_name};
use serde::{Deserialize, Serialize};
use serde_json::Value as Json;
use std::collections::{HashMap, HashSet};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "do")]
pub enum Command {
    Describe {
        name: String,
        description: String,
        /// Left out: as they are.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        materials: Option<Vec<String>>,
    },
    AddPart {
        name: String,
        material: String,
        color: String,
        feature: Feature,
    },
    RemovePart {
        part: String,
    },
    RenamePart {
        part: String,
        name: String,
    },
    SetMaterial {
        part: String,
        material: String,
    },
    SetColor {
        part: String,
        color: String,
    },
    /// The material, the color or both of several parts.
    SetParts {
        parts: Vec<String>,
        #[serde(default)]
        material: Option<String>,
        #[serde(default)]
        color: Option<String>,
    },
    RemoveParts {
        parts: Vec<String>,
    },
    /// The folders and order of the parts list.
    Arrange {
        outline: Vec<Node>,
    },
    MovePart {
        part: String,
        at: [String; 3],
    },
    AddCopy {
        part: String,
        at: [String; 3],
    },
    MoveCopy {
        copy: String,
        at: [String; 3],
    },
    RemoveCopy {
        copy: String,
    },
    AddFeature {
        part: String,
        feature: Feature,
    },
    SetFeature {
        part: String,
        index: usize,
        feature: Feature,
    },
    RemoveFeature {
        part: String,
        index: usize,
    },
    /// A feature that makes a shape from picks: a new part, or a step of each part in `scope`. Adding
    /// to several merges them.
    Make {
        feature: Box<Feature>,
        #[serde(default)]
        scope: Vec<String>,
        /// What the part is called, and made of, when the feature's `op` is `new`.
        name: String,
        material: String,
        color: String,
    },
    /// Repeats the steps at `of` of one part, or whole parts: joined to them, or as parts of their own.
    Pattern {
        parts: Vec<String>,
        #[serde(default)]
        of: Vec<usize>,
        layout: Layout,
        #[serde(default)]
        separate: bool,
    },
    Transform {
        parts: Vec<String>,
        by: Move,
        /// Leaves the parts and moves copies of them.
        #[serde(default)]
        copy: bool,
    },
    /// A union or an intersection becomes the first tool. A subtraction takes the tools out of each target.
    Boolean {
        op: Combine,
        tools: Vec<String>,
        #[serde(default)]
        targets: Vec<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        clearance: Option<String>,
        #[serde(default)]
        keep: bool,
    },
    /// None for `keep` leaves both sides, the one behind the plane as a new part.
    Split {
        parts: Vec<String>,
        plane: PlaneRef,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        keep: Option<Keep>,
    },
    DeleteParts {
        parts: Vec<String>,
    },
    /// A plane or a mate connector. With an empty id it is new.
    SetReference {
        reference: Reference,
    },
    RemoveReference {
        reference: String,
    },
    /// Several parts as one. With an empty id it is new.
    SetComposite {
        composite: Composite,
    },
    RemoveComposite {
        composite: String,
    },
    /// An empty name gives the kind back.
    RenameFeature {
        part: String,
        index: usize,
        name: String,
    },
    Suppress {
        part: String,
        index: usize,
        on: bool,
    },
    /// Suppresses every feature after this one, and brings back the rest.
    RollTo {
        part: String,
        index: usize,
    },
    AddSketch {
        sketch: Sketch,
    },
    /// The sketch with the same id takes its place.
    SetSketch {
        sketch: Sketch,
    },
    RemoveSketch {
        sketch: String,
    },
    /// A reference image whose file is in the project already.
    AddImage {
        image: Picture,
    },
    /// The image with the same id takes its place. Its file stays.
    SetImage {
        image: Picture,
    },
    RemoveImage {
        image: String,
    },
    AddBody {
        body: Body,
    },
    /// The body with the same id takes its place.
    SetBody {
        body: Body,
    },
    RemoveBody {
        body: String,
    },
    SetVariable {
        name: String,
        value: String,
    },
    RemoveVariable {
        name: String,
    },
    /// Every formula that uses it follows.
    RenameVariable {
        name: String,
        to: String,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Keep {
    Front,
    Back,
}

impl Command {
    /// The tab whose history it belongs to.
    pub fn area(&self) -> Area {
        match self {
            Self::MovePart { .. } | Self::AddCopy { .. } | Self::MoveCopy { .. } | Self::RemoveCopy { .. } => Area::Assembly,
            _ => Area::Design,
        }
    }
}

/// `text` with the whole word `from` replaced.
fn renamed(text: &str, from: &str, to: &str) -> String {
    let mut out = String::new();
    let mut word = String::new();
    for c in text.chars().chain(['\0']) {
        if c.is_alphanumeric() || c == '_' {
            word.push(c);
            continue;
        }
        out.push_str(if word == from { to } else { &word });
        word.clear();
        if c != '\0' {
            out.push(c);
        }
    }
    out
}

fn named(name: &str) -> Result<String, String> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() { Err("a name is needed".into()) } else { Ok(name) }
}

fn prune(nodes: &mut Vec<Node>, there: &HashSet<&str>) {
    nodes.retain_mut(|node| match node {
        Node::Part(id) => there.contains(id.as_str()),
        Node::Folder { items, .. } => {
            prune(items, there);
            true
        }
    });
}

/// Takes the parts `gone` out of the list, and the folders that held nothing else.
fn drop_emptied(nodes: &mut Vec<Node>, gone: &HashSet<&str>) {
    nodes.retain_mut(|node| match node {
        Node::Part(id) => !gone.contains(id.as_str()),
        Node::Folder { items, .. } => {
            let had = !items.is_empty();
            drop_emptied(items, gone);
            !had || !items.is_empty()
        }
    });
}

fn color(text: &str) -> Result<String, String> {
    let ok = text.len() == 7 && text.starts_with('#') && text[1..].chars().all(|c| c.is_ascii_hexdigit());
    if ok { Ok(text.into()) } else { Err(format!("“{text}” is not a color")) }
}

impl Document {
    fn part(&mut self, id: &str) -> Result<&mut Part, String> {
        self.parts.iter_mut().find(|p| p.id == id).ok_or("that part is no longer in the project".into())
    }

    /// Changes the document and says what changed, for the commit. On an error nothing has changed.
    pub fn run(&mut self, command: Command) -> Result<String, String> {
        self.run_with(command, &mut HashMap::new())
    }

    /// Like `run`, with the solids of the parts from before, by id, so that trying whether a change
    /// works only builds what it touches.
    pub fn run_with(&mut self, command: Command, built: &mut HashMap<String, Built>) -> Result<String, String> {
        let mut next = self.clone();
        let message = next.change(command, built)?;
        next.follow()?;
        // A composite cannot hold a part that is gone.
        for c in &mut next.composites {
            c.parts.retain(|id| next.parts.iter().any(|p| p.id == *id));
        }
        next.composites.retain(|c| !c.parts.is_empty());
        // Nor can the parts list show it.
        let there: HashSet<&str> = next.parts.iter().map(|p| p.id.as_str()).collect();
        prune(&mut next.outline, &there);
        // Older versions of Tierra would build these wrong, so they are told that it is newer.
        let new = |f: &Feature| matches!(f, Feature::ProfileExtrude { .. } | Feature::Join { .. });
        let newer = |f: &Feature| {
            matches!(
                f,
                Feature::Pattern { .. }
                    | Feature::Transform { .. }
                    | Feature::Copy { .. }
                    | Feature::Boolean { .. }
                    | Feature::Split { .. }
                    | Feature::Derived { .. }
            )
        };
        // Unsuppressing everything, or deleting what is new, lets older versions open it again.
        if next.format >= 4 {
            next.format = 1;
        }
        if next.sketches.iter().any(|s| s.on.is_some()) || next.parts.iter().any(|p| p.features.iter().any(new)) {
            next.format = next.format.max(2);
        }
        if next.parts.iter().any(|p| p.features.iter().any(Feature::picks)) {
            next.format = next.format.max(3);
        }
        if next.parts.iter().any(|p| !p.suppressed.is_empty()) {
            next.format = next.format.max(4);
        }
        if !next.bodies.is_empty() {
            next.format = next.format.max(5);
        }
        if next.parts.iter().any(|p| p.features.iter().any(Feature::finishing)) {
            next.format = next.format.max(6);
        }
        if !next.references.is_empty() || !next.composites.is_empty() || next.parts.iter().any(|p| p.features.iter().any(newer)) {
            next.format = next.format.max(7);
        }
        if next.parts.iter().any(|p| p.features.iter().any(Feature::fabrication)) {
            next.format = next.format.max(8);
        }
        if next.parts.iter().any(|p| p.features.iter().any(Feature::newest)) {
            next.format = next.format.max(9);
        }
        if next.parts.iter().any(|p| p.features.iter().any(Feature::moved_freely)) {
            next.format = 10;
        }
        // Older versions would drop the images on the next save.
        if !next.images.is_empty() {
            next.format = FORMAT;
        }
        *self = next;
        Ok(message)
    }

    fn change(&mut self, command: Command, cache: &mut HashMap<String, Built>) -> Result<String, String> {
        let gone = "that feature is no longer in the part";
        let lost = "that copy is no longer in the assembly";
        Ok(match command {
            Command::Describe { name, description, materials } => {
                self.name = named(&name)?;
                self.description = description.trim().into();
                if let Some(materials) = materials {
                    for material in &materials {
                        density(material)?;
                    }
                    self.materials = materials;
                }
                "Change the project settings".into()
            }
            Command::AddPart { name, material, color: c, feature } => {
                density(&material)?;
                let name = named(&name)?;
                let message = format!("Add {name}");
                let part = Part {
                    id: self.next_id(),
                    name,
                    material,
                    color: color(&c)?,
                    at: ["0", "0", "0"].map(String::from),
                    features: vec![feature],
                    names: Default::default(),
                    suppressed: Default::default(),
                };
                self.check(&part, cache)?;
                self.parts.push(part);
                message
            }
            Command::RemovePart { part } => {
                let name = self.part(&part)?.name.clone();
                self.free(&part)?;
                self.parts.retain(|p| p.id != part);
                self.copies.retain(|c| c.of != part);
                format!("Delete {name}")
            }
            Command::RenamePart { part, name } => {
                let name = named(&name)?;
                let old = std::mem::replace(&mut self.part(&part)?.name, name.clone());
                format!("Rename {old} to {name}")
            }
            Command::SetMaterial { part, material } => {
                density(&material)?;
                let p = self.part(&part)?;
                p.material = material;
                format!("Make {} of {}", p.name, p.material)
            }
            Command::SetColor { part, color: c } => {
                let p = self.part(&part)?;
                p.color = color(&c)?;
                format!("Change the color of {}", p.name)
            }
            Command::SetParts { parts, material, color: c } => {
                self.names(&parts)?;
                if let Some(m) = &material {
                    density(m)?;
                }
                let c = c.map(|c| color(&c)).transpose()?;
                for id in &parts {
                    let p = self.part(id)?;
                    p.material = material.clone().unwrap_or(p.material.clone());
                    p.color = c.clone().unwrap_or(p.color.clone());
                }
                let what = match parts.as_slice() {
                    [one] => self.part(one)?.name.clone(),
                    _ => format!("{} parts", parts.len()),
                };
                match material {
                    Some(m) => format!("Make {what} of {m}"),
                    None => format!("Change the color of {what}"),
                }
            }
            Command::RemoveParts { parts } => {
                let names = self.names(&parts)?;
                let mut left = parts.clone();
                // One that another is pulled from goes after it.
                while !left.is_empty() {
                    let Some(i) = left.iter().position(|id| self.free(id).is_ok()) else {
                        return Err(self.free(&left[0]).unwrap_err());
                    };
                    let id = left.remove(i);
                    self.parts.retain(|p| p.id != id);
                    self.copies.retain(|c| c.of != id);
                }
                // A folder that is emptied by this goes too.
                let gone: HashSet<&str> = parts.iter().map(String::as_str).collect();
                drop_emptied(&mut self.outline, &gone);
                format!("Delete {names}")
            }
            Command::Arrange { outline } => self.arrange(outline)?,
            Command::MovePart { part, at } => {
                for text in &at {
                    eval(text, &self.variables)?;
                }
                let p = self.part(&part)?;
                p.at = at;
                format!("Move {}", p.name)
            }
            Command::AddCopy { part, at } => {
                for text in &at {
                    eval(text, &self.variables)?;
                }
                let name = self.part(&part)?.name.clone();
                if self.copies.len() >= 1000 {
                    return Err("an assembly can have 1000 copies at most".into());
                }
                let last = self.copies.iter().filter_map(|c| c.id.strip_prefix('c')?.parse::<u64>().ok()).max();
                self.copies.push(Copied { id: format!("c{}", last.unwrap_or(0) + 1), of: part, at });
                format!("Copy {name}")
            }
            Command::MoveCopy { copy, at } => {
                for text in &at {
                    eval(text, &self.variables)?;
                }
                let c = self.copies.iter_mut().find(|c| c.id == copy).ok_or(lost)?;
                c.at = at;
                let of = c.of.clone();
                format!("Move a copy of {}", self.part(&of)?.name)
            }
            Command::RemoveCopy { copy } => {
                let of = self.copies.iter().find(|c| c.id == copy).ok_or(lost)?.of.clone();
                self.copies.retain(|c| c.id != copy);
                format!("Delete a copy of {}", self.part(&of)?.name)
            }
            Command::AddFeature { part, feature } => {
                let label = feature.label().to_lowercase();
                let p = self.part(&part)?;
                p.features.push(feature);
                let p = p.clone();
                // A new feature has to work. One that stops working later stays, and shows its error.
                self.check(&p, cache)?;
                format!("Add a {label} to {}", p.name).replace("a extrude", "an extrude").replace("a enclose", "an enclose")
            }
            Command::SetFeature { part, index, feature } => {
                let p = self.part(&part)?;
                *p.features.get_mut(index).ok_or(gone)? = feature;
                let message = format!("Change the {} of {}", p.features[index].label().to_lowercase(), p.name);
                let p = p.clone();
                match self.failure(&p, cache) {
                    Some(f) if f.feature == Some(index) => return Err(f.why),
                    _ => message,
                }
            }
            Command::RemoveFeature { part, index } => {
                let p = self.part(&part)?;
                if index == 0 {
                    return Err("the first feature is the part itself: delete the part instead".into());
                }
                if index >= p.features.len() {
                    return Err(gone.into());
                }
                if p.features.iter().any(|f| matches!(f, Feature::Pattern { of, .. } if of.contains(&index))) {
                    return Err("a pattern repeats it: delete the pattern first".into());
                }
                let label = p.features.remove(index).label().to_lowercase();
                for f in &mut p.features {
                    if let Feature::Pattern { of, .. } = f {
                        of.iter_mut().filter(|i| **i > index).for_each(|i| *i -= 1);
                    }
                }
                // The features after it move up, and take their names and state along.
                let up = |i: usize| if i > index { i - 1 } else { i };
                p.names = std::mem::take(&mut p.names).into_iter().filter(|n| n.0 != index).map(|(i, n)| (up(i), n)).collect();
                p.suppressed = std::mem::take(&mut p.suppressed).into_iter().filter(|i| *i != index).map(up).collect();
                format!("Delete the {label} of {}", p.name)
            }
            Command::Make { mut feature, scope, name, material, color: c } => {
                let op = feature.op().ok_or("that feature does not make a shape")?;
                self.fill_next(&mut feature);
                let feature = *feature;
                if op == Op::New {
                    return self.change(Command::AddPart { name, material, color: c, feature }, cache);
                }
                let mut targets = Vec::new();
                for p in &self.parts {
                    if scope.contains(&p.id) {
                        targets.push(p.id.clone());
                    }
                }
                let Some(first) = targets.first().cloned() else {
                    return Err("pick the parts in the merge scope".into());
                };
                if op == Op::Add {
                    for id in &targets[1..] {
                        self.free(id)?;
                        let joined = self.part(id)?.clone();
                        self.parts.retain(|p| p.id != *id);
                        self.copies.retain(|c| c.of != *id);
                        let join = Feature::Join { part: joined.id, at: joined.at, features: joined.features };
                        self.part(&first)?.features.push(join);
                    }
                    targets.truncate(1);
                }
                // Every part gets the same step, built from the parts as they are now.
                for id in &targets {
                    self.part(id)?.features.push(feature.clone());
                }
                let mut names = Vec::new();
                for id in &targets {
                    let p = self.part(id)?.clone();
                    self.check(&p, cache)?;
                    names.push(p.name);
                }
                let what = feature.label();
                format!("{what} {}", names.join(", "))
            }
            Command::Pattern { parts, of, layout, separate } => {
                let names = self.names(&parts)?;
                let what = if matches!(layout, Layout::Mirror { .. }) { "Mirror" } else { "Pattern" };
                if !of.is_empty() && parts.len() != 1 {
                    return Err("pick the steps of one part".into());
                }
                for id in &parts {
                    if separate && of.is_empty() {
                        for moves in layout.instances(&self.sketches, &self.variables)? {
                            let source = self.part(id)?.clone();
                            self.another(&source, Feature::Copy { part: source.id.clone(), moves }, cache)?;
                        }
                    } else {
                        let p = self.part(id)?;
                        p.features.push(Feature::Pattern { of: of.clone(), layout: layout.clone() });
                        let p = p.clone();
                        self.check(&p, cache)?;
                    }
                }
                format!("{what} {names}")
            }
            Command::Transform { parts, by, copy } => {
                let names = self.names(&parts)?;
                for id in &parts {
                    let at = self.part(id)?.at.clone();
                    let by = by.seen_from(point(&at, &self.variables)?);
                    if copy {
                        let source = self.part(id)?.clone();
                        self.another(&source, Feature::Copy { part: source.id.clone(), moves: vec![by] }, cache)?;
                    } else {
                        let p = self.part(id)?;
                        p.features.push(Feature::Transform { by });
                        let p = p.clone();
                        self.check(&p, cache)?;
                    }
                }
                format!("{} {names}", if copy { "Copy" } else { "Transform" })
            }
            Command::Boolean { op, mut tools, mut targets, clearance, keep } => {
                if op != Combine::Subtract {
                    if tools.len() < 2 {
                        return Err("pick two parts or more".into());
                    }
                    targets = vec![tools.remove(0)];
                }
                if tools.is_empty() || targets.is_empty() {
                    return Err("pick the tools and the targets".into());
                }
                if tools.iter().any(|t| targets.contains(t)) {
                    return Err("a part cannot be its own tool".into());
                }
                let names = self.names(&targets)?;
                let mut bodies = Vec::new();
                for id in &tools {
                    let p = self.part(id)?.clone();
                    let mut features = Vec::new();
                    if !keep {
                        // Suppressed steps are not built, so they are not taken along.
                        if p.features.iter().any(|f| matches!(f, Feature::Pattern { of, .. } if !of.is_empty()))
                            && !p.suppressed.is_empty()
                        {
                            return Err(format!("unsuppress the steps of {} first", p.name));
                        }
                        features =
                            p.features.iter().enumerate().filter(|f| !p.suppressed.contains(&f.0)).map(|f| f.1.clone()).collect();
                    }
                    bodies.push(Tooled { part: p.id, at: p.at, features });
                }
                for id in &targets {
                    let p = self.part(id)?;
                    p.features.push(Feature::Boolean { op, tools: bodies.clone(), clearance: clearance.clone() });
                }
                if !keep {
                    for id in &tools {
                        self.free(id)?;
                        self.parts.retain(|p| p.id != *id);
                        self.copies.retain(|c| c.of != *id);
                    }
                }
                for id in &targets {
                    let p = self.part(id)?.clone();
                    self.check(&p, cache)?;
                }
                let what = match op {
                    Combine::Union => "Join",
                    Combine::Subtract => "Subtract from",
                    Combine::Intersect => "Intersect",
                };
                format!("{what} {names}")
            }
            Command::Split { parts, plane, keep } => {
                let names = self.names(&parts)?;
                for id in &parts {
                    let source = self.part(id)?.clone();
                    let p = self.part(id)?;
                    p.features.push(Feature::Split { plane: plane.clone(), back: keep == Some(Keep::Back) });
                    let p = p.clone();
                    self.check(&p, cache)?;
                    if keep.is_none() {
                        let mut other = source.clone();
                        other.id = self.next_id();
                        other.name = self.free_name(&source.name);
                        other.features.push(Feature::Split { plane: plane.clone(), back: true });
                        self.check(&other, cache)?;
                        self.parts.push(other);
                    }
                }
                format!("Split {names}")
            }
            Command::DeleteParts { parts } => {
                let names = self.names(&parts)?;
                // Those that are pulled from others of the list go first.
                let mut left = parts.clone();
                while !left.is_empty() {
                    let Some(i) = left.iter().position(|id| self.free(id).is_ok()) else {
                        self.free(&left[0])?;
                        break;
                    };
                    let id = left.remove(i);
                    self.parts.retain(|p| p.id != id);
                    self.copies.retain(|c| c.of != id);
                }
                format!("Delete {names}")
            }
            Command::SetReference { mut reference } => {
                let old = self.references.iter().position(|r| r.id == reference.id);
                if !reference.id.is_empty() && old.is_none() {
                    return Err("that plane is no longer in the project".into());
                }
                let what = if reference.by.is_mate() { "Mate connector" } else { "Plane" };
                if old.is_none() {
                    let last = self.references.iter().filter_map(|r| r.id.strip_prefix('r')?.parse::<u64>().ok()).max();
                    let n = last.unwrap_or(0) + 1;
                    reference.id = format!("r{n}");
                    reference.name = named(&reference.name).unwrap_or(format!("{what} {n}"));
                } else {
                    reference.name = named(&reference.name)?;
                }
                // It can only be made from the ones before it.
                let json = serde_json::to_value(&reference.by).map_err(|e| e.to_string())?;
                let at = old.unwrap_or(self.references.len());
                if self.references[at..].iter().any(|r| used(&json, &r.id)) {
                    return Err("a plane can only use the ones made before it".into());
                }
                reference.frame = reference.by.place(&self.variables)?;
                let message = format!("{} {}", if old.is_some() { "Change" } else { "Add" }, reference.name);
                match old {
                    Some(i) => self.references[i] = reference,
                    None => self.references.push(reference),
                }
                message
            }
            Command::RemoveReference { reference } => {
                let i = self.references.iter().position(|r| r.id == reference).ok_or("that plane is no longer in the project")?;
                let json = serde_json::to_value(&*self).map_err(|e| e.to_string())?;
                if used(&json, &reference) {
                    return Err(format!("{} is in use: delete what was made with it first", self.references[i].name));
                }
                format!("Delete {}", self.references.remove(i).name)
            }
            Command::SetComposite { mut composite } => {
                let old = self.composites.iter().position(|c| c.id == composite.id);
                if !composite.id.is_empty() && old.is_none() {
                    return Err("that composite part is no longer in the project".into());
                }
                self.names(&composite.parts)?;
                if old.is_none() {
                    let last = self.composites.iter().filter_map(|c| c.id.strip_prefix('k')?.parse::<u64>().ok()).max();
                    let n = last.unwrap_or(0) + 1;
                    composite.id = format!("k{n}");
                    composite.name = named(&composite.name).unwrap_or(format!("Composite {n}"));
                } else {
                    composite.name = named(&composite.name)?;
                }
                let message = format!("{} {}", if old.is_some() { "Change" } else { "Add" }, composite.name);
                match old {
                    Some(i) => self.composites[i] = composite,
                    None => self.composites.push(composite),
                }
                message
            }
            Command::RemoveComposite { composite } => {
                let i = self
                    .composites
                    .iter()
                    .position(|c| c.id == composite)
                    .ok_or("that composite part is no longer in the project")?;
                format!("Delete {}", self.composites.remove(i).name)
            }
            Command::RenameFeature { part, index, name } => {
                let p = self.part(&part)?;
                let kind = p.features.get(index).ok_or(gone)?.label().to_lowercase();
                match named(&name) {
                    Ok(name) => p.names.insert(index, name),
                    Err(_) => p.names.remove(&index),
                };
                format!("Rename the {kind} of {}", p.name)
            }
            Command::Suppress { part, index, on } => {
                let p = self.part(&part)?;
                let kind = p.features.get(index).ok_or(gone)?.label().to_lowercase();
                if index == 0 {
                    return Err("the first feature is the part itself: hide the part instead".into());
                }
                if on {
                    p.suppressed.insert(index)
                } else {
                    p.suppressed.remove(&index)
                };
                let p = p.clone();
                if !on {
                    self.check(&p, cache)?;
                }
                format!("{} the {kind} of {}", if on { "Suppress" } else { "Unsuppress" }, p.name)
            }
            Command::RollTo { part, index } => {
                let p = self.part(&part)?;
                if index >= p.features.len() {
                    return Err(gone.into());
                }
                p.suppressed = (index + 1..p.features.len()).collect();
                format!("Roll {} to feature {}", p.name, index + 1)
            }
            Command::AddSketch { mut sketch } => {
                sketch.check()?;
                let last = self.sketches.iter().filter_map(|s| s.id.strip_prefix('s')?.parse::<u64>().ok()).max();
                let n = last.unwrap_or(0) + 1;
                sketch.id = format!("s{n}");
                sketch.name = named(&sketch.name).unwrap_or(format!("Sketch {n}"));
                let message = format!("Add {}", sketch.name);
                self.sketches.push(sketch);
                message
            }
            Command::SetSketch { mut sketch } => {
                sketch.check()?;
                sketch.name = named(&sketch.name)?;
                let i = self.sketches.iter().position(|s| s.id == sketch.id).ok_or("that sketch is no longer in the project")?;
                let users: Vec<Part> =
                    self.parts.iter().filter(|p| p.features.iter().any(|f| f.uses(&sketch.id))).cloned().collect();
                let mut broken = |d: &Document, p: &Part| {
                    let f = d.failure(p, cache)?;
                    f.feature.filter(|i| p.features[*i].uses(&sketch.id)).map(|_| format!("{}: {}", p.name, f.why))
                };
                // It has to keep working where it did.
                let worked: Vec<&Part> = users.iter().filter(|p| broken(self, p).is_none()).collect();
                let message = format!("Change {}", sketch.name);
                self.sketches[i] = sketch.clone();
                if let Some(why) = worked.iter().find_map(|p| broken(self, p)) {
                    return Err(why);
                }
                message
            }
            Command::RemoveSketch { sketch } => {
                if let Some(p) = self.parts.iter().find(|p| p.features.iter().any(|f| f.uses(&sketch))) {
                    return Err(format!("{} is made from this sketch: delete that first", p.name));
                }
                let i = self.sketches.iter().position(|s| s.id == sketch).ok_or("that sketch is no longer in the project")?;
                format!("Delete {}", self.sketches.remove(i).name)
            }
            Command::AddImage { mut image } => {
                image.check()?;
                let last = self.images.iter().filter_map(|i| i.id.strip_prefix('i')?.parse::<u64>().ok()).max();
                let n = last.unwrap_or(0) + 1;
                image.id = format!("i{n}");
                image.name = named(&image.name).unwrap_or(format!("Image {n}"));
                let message = format!("Add {}", image.name);
                self.images.push(image);
                message
            }
            Command::SetImage { mut image } => {
                let i = self.images.iter().position(|p| p.id == image.id).ok_or("that image is no longer in the project")?;
                image.file = self.images[i].file.clone();
                image.check()?;
                image.name = named(&image.name)?;
                let message = format!("Change {}", image.name);
                self.images[i] = image;
                message
            }
            Command::RemoveImage { image } => {
                let i = self.images.iter().position(|p| p.id == image).ok_or("that image is no longer in the project")?;
                format!("Delete {}", self.images.remove(i).name)
            }
            Command::AddBody { mut body } => {
                let kind = body::label(&body.tool)?;
                let last = self.bodies.iter().filter_map(|b| b.id.strip_prefix('b')?.parse::<u64>().ok()).max();
                body.id = format!("b{}", last.unwrap_or(0) + 1);
                let number = self.bodies.iter().filter(|b| b.tool == body.tool).count() + 1;
                body.name = named(&body.name).unwrap_or(format!("{kind} {number}"));
                let message = format!("Add {}", body.name);
                self.bodies.push(body);
                self.check_bodies()?;
                message
            }
            Command::SetBody { mut body } => {
                body::label(&body.tool)?;
                body.name = named(&body.name)?;
                let i = self.bodies.iter().position(|b| b.id == body.id).ok_or("that body is no longer in the project")?;
                let message = format!("Change {}", body.name);
                self.bodies[i] = body;
                self.check_bodies()?;
                message
            }
            Command::RemoveBody { body } => {
                let i = self.bodies.iter().position(|b| b.id == body).ok_or("that body is no longer in the project")?;
                let takes = |p: &&Part| {
                    let mut needs = Vec::new();
                    p.features.iter().for_each(|f| f.needs(&p.id, &mut needs));
                    needs.contains(&body)
                };
                if let Some(user) = self.parts.iter().find(takes) {
                    return Err(format!("{} is made from it: delete that first", user.name));
                }
                if let Some(user) = self.bodies.iter().find(|b| b.picks.iter().flatten().any(|s| s.of == body)) {
                    return Err(format!("{} is made from it: delete that first", user.name));
                }
                format!("Delete {}", self.bodies.remove(i).name)
            }
            Command::SetVariable { name, value } => {
                if !is_name(&name) {
                    return Err(format!("“{name}” cannot be a variable: use letters, numbers and _"));
                }
                self.variables.insert(name.clone(), value.trim().into());
                eval(&name, &self.variables)?;
                format!("Set {name} to {}", value.trim())
            }
            Command::RenameVariable { name, to } => {
                if !is_name(&to) {
                    return Err(format!("“{to}” cannot be a variable: use letters, numbers and _"));
                }
                if self.variables.contains_key(&to) {
                    return Err(format!("there is already a variable “{to}”"));
                }
                if !self.variables.contains_key(&name) {
                    return Err(format!("there is no variable “{name}”"));
                }
                self.rename_variable(&name, &to)?;
                format!("Rename the variable {name} to {to}")
            }
            Command::RemoveVariable { name } => {
                self.variables.remove(&name).ok_or(format!("there is no variable “{name}”"))?;
                format!("Delete the variable {name}")
            }
        })
    }

    /// Works out where the planes and mate connectors are now, and moves what was made with them.
    fn follow(&mut self) -> Result<(), String> {
        if self.references.is_empty() {
            return Ok(());
        }
        for i in 0..self.references.len() {
            let mut json = serde_json::to_value(&self.references[i].by).map_err(|e| e.to_string())?;
            follow(&mut json, &self.references[..i]);
            let by: Definition = serde_json::from_value(json).map_err(|e| e.to_string())?;
            let frame = by.place(&self.variables).map_err(|why| format!("{}: {why}", self.references[i].name))?;
            (self.references[i].by, self.references[i].frame) = (by, frame);
        }
        let mut json = serde_json::to_value(&self.parts).map_err(|e| e.to_string())?;
        follow(&mut json, &self.references);
        self.parts = serde_json::from_value(json).map_err(|e| e.to_string())?;
        for sketch in &mut self.sketches {
            if let Some(r) = self.references.iter().find(|r| Some(&r.id) == sketch.reference.as_ref()) {
                sketch.on = Some(r.frame.clone());
            }
        }
        for image in &mut self.images {
            if let Some(r) = self.references.iter().find(|r| Some(&r.id) == image.reference.as_ref()) {
                image.on = Some(r.frame.clone());
            }
        }
        Ok(())
    }

    /// Renames it where it is defined and in every typed value that uses it.
    fn rename_variable(&mut self, from: &str, to: &str) -> Result<(), String> {
        /// The fields that hold a number or a formula, and the lists and maps of them.
        const TYPED: [&str; 31] = [
            "length",
            "wall",
            "k",
            "x",
            "y",
            "w",
            "h",
            "r",
            "d",
            "from",
            "depth",
            "diameter",
            "radius",
            "size",
            "thickness",
            "angle",
            "t1",
            "t2",
            "endOffset",
            "startOffset",
            "second",
            "value",
            "endScale",
            "magnitude",
            "turn",
            "draft",
            "distance",
            "count",
            "spacing",
            "clearance",
            "offset",
        ];
        fn walk(value: &mut Json, typed: bool, from: &str, to: &str) {
            match value {
                // Another project's variables.
                Json::Object(map) if map.get("kind").and_then(Json::as_str) == Some("derived") => {}
                Json::String(text) if typed => *text = renamed(text, from, to),
                Json::Array(list) => list.iter_mut().for_each(|v| walk(v, typed, from, to)),
                Json::Object(map) => {
                    for (key, v) in map.iter_mut() {
                        let inside =
                            typed || TYPED.contains(&key.as_str()) || ["at", "variables", "values"].contains(&key.as_str());
                        walk(v, inside, from, to);
                    }
                }
                _ => {}
            }
        }
        let mut json = serde_json::to_value(&*self).map_err(|e| e.to_string())?;
        walk(&mut json, false, from, to);
        if let Some(Json::Object(variables)) = json.get_mut("variables")
            && let Some(value) = variables.remove(from)
        {
            variables.insert(to.into(), value);
        }
        *self = serde_json::from_value(json).map_err(|e| e.to_string())?;
        Ok(())
    }

    /// "Up to next" runs into the parts that are there when it is made.
    fn fill_next(&self, feature: &mut Feature) {
        let until = match feature {
            Feature::ProfileExtrude { extras, .. } => extras.until.as_mut(),
            Feature::Revolve(r) => r.until.as_mut(),
            _ => None,
        };
        if let Some(Until::Next { parts }) = until {
            *parts = self.parts.iter().filter(|p| !p.features.is_empty()).map(|p| p.id.clone()).collect();
        }
    }

    /// A part that others are pulled from has to stay.
    fn free(&self, id: &str) -> Result<(), String> {
        for p in self.parts.iter().filter(|p| p.id != id) {
            let mut needs = Vec::new();
            p.features.iter().for_each(|f| f.needs(&p.id, &mut needs));
            let drawn = self.sketches.iter().filter(|s| p.features.iter().any(|f| f.uses(&s.id)));
            needs.extend(drawn.filter_map(|s| s.on.as_ref().map(|o| o.part.clone())));
            if needs.iter().any(|n| n == id) {
                return Err(format!("{} is pulled from a face of this part: change that first", p.name));
            }
        }
        Ok(())
    }

    /// The names of the picked parts, which must all be there.
    fn names(&mut self, ids: &[String]) -> Result<String, String> {
        if ids.is_empty() {
            return Err("pick a part".into());
        }
        let names = ids.iter().map(|id| self.part(id).map(|p| p.name.clone())).collect::<Result<Vec<_>, _>>()?;
        Ok(names.join(", "))
    }

    fn arrange(&mut self, mut outline: Vec<Node>) -> Result<String, String> {
        fn folders(nodes: &[Node], out: &mut Vec<(String, String)>) {
            for node in nodes {
                if let Node::Folder { id, name, items } = node {
                    out.push((id.clone(), name.clone()));
                    folders(items, out);
                }
            }
        }
        fn fill(nodes: &mut [Node], last: &mut u64, seen: &mut HashSet<String>, depth: usize) -> Result<(), String> {
            for node in nodes {
                match node {
                    Node::Part(id) => {
                        if !seen.insert(id.clone()) {
                            return Err("a part is in the list twice".into());
                        }
                    }
                    Node::Folder { id, name, items } => {
                        if depth >= 16 {
                            return Err("folders can be 16 deep at most".into());
                        }
                        if id.is_empty() {
                            *last += 1;
                            *id = format!("d{last}");
                        }
                        if !seen.insert(id.clone()) {
                            return Err("a folder is in the list twice".into());
                        }
                        *name = named(name)?;
                        fill(items, last, seen, depth + 1)?;
                    }
                }
            }
            Ok(())
        }
        let (mut old, mut new) = (Vec::new(), Vec::new());
        folders(&self.outline, &mut old);
        folders(&outline, &mut new);
        let number = |(id, _): &(String, String)| id.strip_prefix('d').and_then(|n| n.parse::<u64>().ok());
        let mut last = old.iter().chain(&new).filter_map(number).max().unwrap_or(0);
        let mut seen = HashSet::new();
        fill(&mut outline, &mut last, &mut seen, 0)?;
        let mut held = Vec::new();
        outline.iter().for_each(|n| n.parts(&mut held));
        for id in &held {
            self.part(id)?;
        }
        new.clear();
        folders(&outline, &mut new);
        let had = |id: &str| old.iter().find(|f| f.0 == id);
        let message = if let Some(f) = new.iter().find(|f| had(&f.0).is_none()) {
            format!("Add folder {}", f.1)
        } else if let Some(f) = old.iter().find(|f| new.iter().all(|n| n.0 != f.0)) {
            format!("Remove folder {}", f.1)
        } else if let Some((was, name)) = new.iter().find_map(|f| had(&f.0).filter(|o| o.1 != f.1).map(|o| (&o.1, &f.1))) {
            format!("Rename folder {was} to {name}")
        } else {
            "Arrange the parts".into()
        };
        self.outline = outline;
        Ok(message)
    }

    fn free_name(&self, base: &str) -> String {
        (2..).map(|n| format!("{base} {n}")).find(|name| self.parts.iter().all(|p| p.name != *name)).unwrap_or_default()
    }

    /// A new part that looks like `source` and starts with `feature`.
    fn another(&mut self, source: &Part, feature: Feature, cache: &mut HashMap<String, Built>) -> Result<(), String> {
        if self.parts.len() >= 1000 {
            return Err("a project can have 1000 parts at most".into());
        }
        let part = Part {
            id: self.next_id(),
            name: self.free_name(&source.name),
            features: vec![feature],
            names: Default::default(),
            suppressed: Default::default(),
            ..source.clone()
        };
        self.check(&part, cache)?;
        self.parts.push(part);
        Ok(())
    }

    fn failure(&self, part: &Part, cache: &mut HashMap<String, Built>) -> Option<Failure> {
        let built = cache.entry(part.id.clone()).or_default();
        built.update(part, self.into());
        built.failure.clone()
    }

    fn check(&self, part: &Part, cache: &mut HashMap<String, Built>) -> Result<(), String> {
        self.failure(part, cache).map_or(Ok(()), |f| Err(f.why))
    }

    /// Every body has to build. One that a later change of a part breaks stays, and shows its error.
    fn check_bodies(&self) -> Result<(), String> {
        body::build(self).into_iter().find_map(|(_, shape)| shape.err()).map_or(Ok(()), Err)
    }

    fn next_id(&self) -> String {
        let last = self.parts.iter().filter_map(|p| p.id.strip_prefix('p')?.parse::<u64>().ok()).max();
        format!("p{}", last.unwrap_or(0) + 1)
    }
}
