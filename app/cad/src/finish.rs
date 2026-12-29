//! The finishing features: holes on sketch points, threads, blends, draft and direct editing.

use crate::model::{Fit, HoleEnd, HoleKind, HoleStyle, Tip};
use crate::solid::{FaceAt, Solid};

/// Name, tap drill, clearance (close, normal, loose), coarse pitch and heat-set insert bore, in mm.
type Screw = (&'static str, f64, [f64; 3], f64, f64);
pub const SCREWS: [Screw; 7] = [
    ("M2", 1.6, [2.2, 2.4, 2.6], 0.4, 3.2),
    ("M2.5", 2.05, [2.7, 2.9, 3.1], 0.45, 4.0),
    ("M3", 2.5, [3.2, 3.4, 3.6], 0.5, 4.0),
    ("M4", 3.3, [4.3, 4.5, 4.8], 0.7, 5.6),
    ("M5", 4.2, [5.3, 5.5, 5.8], 0.8, 6.4),
    ("M6", 5.0, [6.4, 6.6, 7.0], 1.0, 8.0),
    ("M8", 6.8, [8.4, 9.0, 10.0], 1.25, 9.7),
];

/// The depth of a thread for each mm of pitch, with 60° flanks.
const THREAD: f64 = 0.5413;

pub struct Hole {
    pub kind: HoleKind,
    pub style: HoleStyle,
    pub size: String,
    pub fit: Fit,
    pub end: HoleEnd,
    pub tip: Tip,
    /// Drilled only.
    pub diameter: f64,
    pub depth: f64,
    pub cb_diameter: f64,
    pub cb_depth: f64,
    pub cs_diameter: f64,
    /// Added to the diameter for the printer.
    pub allowance: f64,
}

impl Hole {
    fn screw(&self) -> Result<&'static Screw, String> {
        SCREWS.iter().find(|s| s.0 == self.size).ok_or(format!("there is no screw size “{}”", self.size))
    }

    /// The diameter that is drilled.
    fn bore(&self) -> Result<f64, String> {
        Ok(match self.kind {
            HoleKind::Drilled => self.diameter + self.allowance,
            HoleKind::Clearance => self.screw()?.2[self.fit as usize] + self.allowance,
            HoleKind::Tapped => {
                let s = self.screw()?;
                s.0[1..].parse::<f64>().unwrap_or(s.1) - 2.0 * THREAD * s.3 + self.allowance
            }
            // Heat-set inserts need the plastic.
            HoleKind::Insert => self.screw()?.4,
        })
    }

    /// Radius and height pairs from the start down, for a hole `deep` mm.
    fn profile(&self, deep: f64) -> Result<Vec<[f64; 2]>, String> {
        let r = self.bore()? / 2.0;
        if r <= 0.0 {
            return Err("the diameter must be more than 0".into());
        }
        let mut p = vec![[0.0, -0.01]];
        match self.style {
            HoleStyle::Simple => p.push([r, -0.01]),
            HoleStyle::Counterbore => {
                let wide = self.cb_diameter / 2.0;
                if wide <= r || self.cb_depth <= 0.0 || self.cb_depth >= deep {
                    return Err("the counterbore must be wider than the hole and shallower".into());
                }
                p.extend([[wide, -0.01], [wide, self.cb_depth], [r, self.cb_depth]]);
            }
            HoleStyle::Countersink => {
                let wide = self.cs_diameter / 2.0;
                if wide <= r || wide - r >= deep {
                    return Err("the countersink must be wider than the hole and shallower".into());
                }
                p.extend([[wide + 0.01, -0.01], [r, wide - r]]);
            }
        }
        p.push([r, deep]);
        let point = match (self.end, self.tip) {
            (HoleEnd::Blind, Tip::Drill) => r / 59f64.to_radians().tan(),
            _ => 0.0,
        };
        p.push([0.0, deep + point]);
        Ok(p)
    }
}

fn add(a: [f64; 3], b: [f64; 3], k: f64) -> [f64; 3] {
    [0, 1, 2].map(|i| a[i] + b[i] * k)
}

/// The volume of what two solids share; 0 when they share none.
fn shared(a: &Solid, b: &Solid) -> f64 {
    a.common(b).and_then(|c| c.rough_volume()).unwrap_or(0.0)
}

/// Drills one hole at `start`, against `normal` unless only the other way has material.
pub fn drill(part: &Solid, hole: &Hole, start: [f64; 3], normal: [f64; 3]) -> Result<Solid, String> {
    let b = part.bounds()?;
    let reach = (0..3).map(|i| (b[i + 3] - b[i]).powi(2)).sum::<f64>().sqrt()
        + (0..3).map(|i| (start[i] - (b[i] + b[i + 3]) / 2.0).powi(2)).sum::<f64>().sqrt()
        + 1.0;
    let deep = if hole.end == HoleEnd::Blind { hole.depth } else { reach };
    if deep <= 0.0 {
        return Err("the depth must be more than 0".into());
    }
    let mut profile = hole.profile(deep)?;
    if hole.kind == HoleKind::Tapped {
        // The screw below cuts the wall: what is drilled stays inside it, so their sides never cross.
        let r = hole.bore()? / 2.0;
        for p in profile.iter_mut().filter(|p| (p[0] - r).abs() < 1e-9) {
            p[0] = r * 0.9;
        }
    }
    let against = normal.map(|c| -c);
    let (down, up) = (Solid::revolve(&profile, start, against)?, Solid::revolve(&profile, start, normal)?);
    // The lip over the start reaches into the part on the wrong side too, so the larger share wins.
    let (below, above) = (shared(part, &down), shared(part, &up));
    let (mut tool, way) = if above > below * 2.0 { (up, normal) } else { (down, against) };
    let lip = hole.bore()?.max(hole.cb_diameter).max(hole.cs_diameter).powi(2) * 0.02;
    if below.max(above) < lip {
        return Err("the hole does not touch the part".into());
    }
    if hole.end == HoleEnd::Next {
        tool = part.nearest(&tool, start)?;
    }
    let mut cut = part.cut(&tool)?;
    if hole.kind == HoleKind::Tapped {
        let pitch = hole.screw()?.3;
        let inner = hole.bore()? / 2.0;
        let long = match hole.end {
            HoleEnd::Blind => hole.depth,
            _ => {
                // As far as the part goes, or as far as the hole when it stops at the next face.
                let t = if hole.end == HoleEnd::Next { tool.bounds()? } else { b };
                (0..8)
                    .map(|c| (0..3).map(|i| (t[if c >> i & 1 == 1 { i + 3 } else { i }] - start[i]) * way[i]).sum::<f64>())
                    .fold(0.0, f64::max)
                    + pitch
            }
        };
        // A turn before the start, so that the thread runs out of the face.
        let screw = Solid::screw(add(start, way, -pitch), way, inner, inner + THREAD * pitch, pitch, long + pitch)?;
        cut = cut.cut(&screw)?;
    }
    Ok(cut)
}

pub struct Thread {
    pub pitch: f64,
    /// None is the whole face.
    pub length: Option<f64>,
    pub chamfer: bool,
    pub undercut: bool,
    pub allowance: f64,
}

/// Takes away from a shaft what is outside a threaded rod, from its free end.
pub fn thread(part: &Solid, face: &FaceAt, t: &Thread) -> Result<Solid, String> {
    let c = part.cylinder(face)?;
    if !c.shaft {
        return Err("a thread goes on a round shaft: pick its outside".into());
    }
    let far = add(c.base, c.axis, c.length);
    // The free end has nothing beyond it.
    let free = |end: [f64; 3], out: f64| part.inside(add(end, c.axis, out * 0.05)).map(|i| !i);
    let (low, high) = (free(c.base, -1.0)?, free(far, 1.0)?);
    let near = |p: [f64; 3]| (0..3).map(|i| (p[i] - face.at[i]).powi(2)).sum::<f64>();
    let (end, out) = match (low, high) {
        (true, false) => (c.base, c.axis.map(|v| -v)),
        (false, true) => (far, c.axis),
        (true, true) if near(c.base) < near(far) => (c.base, c.axis.map(|v| -v)),
        (true, true) => (far, c.axis),
        _ => return Err("both ends of this face are closed".into()),
    };
    let long = t.length.unwrap_or(c.length).min(c.length);
    let p = t.pitch;
    let major = c.radius - t.allowance / 2.0;
    let minor = major - THREAD * p;
    if p <= 0.0 || long <= p || minor <= p / 2.0 {
        return Err("the thread does not fit on this face".into());
    }
    let start = add(end, out, -long);
    let outside = c.radius + 0.01;
    let skip = if t.undercut { p } else { 0.0 };
    // What is around the thread: a tube less the rod, running a turn past the free end.
    let from = add(start, out, skip);
    let around = long - skip + p;
    let die = Solid::revolve(&[[0.0, 0.0], [outside, 0.0], [outside, around], [0.0, around]], from, out)?
        .cut(&Solid::screw(from, out, minor, major, p, around)?)?;
    let mut threaded = part.cut(&die)?;
    if t.undercut {
        threaded = threaded.cut(&Solid::revolve(
            &[[minor - 0.2, 0.0], [outside, 0.0], [outside, p], [minor - 0.2, p]],
            start,
            out,
        )?)?;
    }
    if t.chamfer {
        let wide = outside - minor;
        threaded =
            threaded.cut(&Solid::revolve(&[[minor, long + 0.01], [outside, long - wide], [outside, long + 0.01]], start, out)?)?;
    }
    Ok(threaded)
}

/// Moves the material or the cavity that the faces bound, such as a boss or a hole.
pub fn translate(part: &Solid, faces: &[FaceAt], by: [f64; 3]) -> Result<Solid, String> {
    let healed = part.without_faces(faces)?;
    if healed.volume()? > part.volume()? {
        healed.cut(&healed.cut(part)?.moved(by)?)
    } else {
        healed.join(&part.cut(&healed)?.moved(by)?)
    }
}

/// Puts each flat face on the plane of `with`, `offset` further out.
pub fn replace(part: &Solid, faces: &[FaceAt], with: &FaceAt, offset: f64) -> Result<Solid, String> {
    let mut solid: Option<Solid> = None;
    for face in faces {
        let dot: f64 = (0..3).map(|i| face.normal[i] * with.normal[i]).sum();
        if dot.abs() < 1.0 - 1e-6 {
            return Err("replace works between parallel flat faces".into());
        }
        let distance = with.offset * dot.signum() - face.offset + offset;
        if distance.abs() > 1e-9 {
            solid = Some(solid.as_ref().unwrap_or(part).offset_faces(std::slice::from_ref(face), distance)?);
        }
    }
    solid.ok_or("the faces are there already".into())
}

/// Gives a fillet another radius: takes it away and rounds the sharp edge again.
pub fn refillet(part: &Solid, faces: &[FaceAt], radius: f64) -> Result<Solid, String> {
    let mut solid = part.without_faces(faces)?;
    for face in faces {
        solid = solid.fillet_near(face.at, radius)?;
    }
    Ok(solid)
}
