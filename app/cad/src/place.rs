//! Where patterns, mirrors, transforms and splits put things. Everything is in the own space of a part.

use crate::sketch::Sketch;
use crate::value::{Variables, eval};
use serde::{Deserialize, Serialize};

type P = [f64; 3];
/// Three rows of a 4×4 matrix: rotation, mirror or scale, then the shift.
pub type Matrix = [f64; 12];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum PlaneRef {
    Top,
    Front,
    Right,
    /// A flat face, or a plane of the design: the way it looks and how far along that it is.
    Face {
        normal: P,
        offset: f64,
        /// The plane or mate connector it follows.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        reference: Option<String>,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum AxisRef {
    X,
    Y,
    Z,
    /// A picked straight edge, or the middle of a circle and the way it looks.
    Line {
        at: P,
        dir: P,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        reference: Option<String>,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Move {
    Translate {
        x: String,
        y: String,
        z: String,
    },
    Along {
        axis: AxisRef,
        distance: String,
    },
    /// Degrees.
    Rotate {
        axis: AxisRef,
        angle: String,
    },
    Scale {
        x: String,
        y: String,
        z: String,
        about: P,
    },
    Mirror {
        plane: PlaneRef,
    },
    /// What the arrows and rings on a part do: turns about `about`, then a shift. `about` is where the
    /// parts are seen, so it is moved into the space of each part when the step is made.
    Free {
        x: String,
        y: String,
        z: String,
        /// Degrees about X, then Y, then Z.
        rx: String,
        ry: String,
        rz: String,
        about: P,
    },
    /// From one point to another, as between two mate connectors.
    Points {
        from: P,
        to: P,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Direction {
    pub axis: AxisRef,
    pub distance: String,
    pub count: String,
}

/// How a pattern or a mirror repeats. The one that is repeated counts as one.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Layout {
    Linear {
        first: Direction,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        second: Option<Direction>,
        #[serde(default)]
        centered: bool,
    },
    Circular {
        axis: AxisRef,
        angle: String,
        count: String,
        /// `angle` is the whole sweep, and not the step between two.
        equal: bool,
        #[serde(default)]
        centered: bool,
    },
    /// Along the curves of a sketch.
    Curve {
        sketch: String,
        count: String,
        /// Left out: spread evenly over the whole path.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        spacing: Option<String>,
        /// Turns with the path.
        tangent: bool,
    },
    Mirror {
        plane: PlaneRef,
    },
}

impl Move {
    /// The same move in the space of a part that stands at `at`.
    pub fn seen_from(&self, at: P) -> Self {
        let mut own = self.clone();
        if let Self::Free { about, .. } = &mut own {
            *about = [0, 1, 2].map(|i| about[i] - at[i]);
        }
        own
    }
}

fn unit(v: P) -> Result<P, String> {
    let l = v.iter().map(|c| c * c).sum::<f64>().sqrt();
    if l.is_finite() && l > 1e-9 { Ok(v.map(|c| c / l)) } else { Err("the direction has no length".into()) }
}

impl PlaneRef {
    /// Its normal, and how far along that it is.
    pub fn plane(&self) -> Result<(P, f64), String> {
        Ok(match self {
            Self::Top => ([0.0, 0.0, 1.0], 0.0),
            Self::Front => ([0.0, -1.0, 0.0], 0.0),
            Self::Right => ([1.0, 0.0, 0.0], 0.0),
            Self::Face { normal, offset, .. } => (unit(*normal)?, *offset),
        })
    }
}

impl AxisRef {
    /// A point on it, and its direction.
    pub fn line(&self) -> Result<(P, P), String> {
        Ok(match self {
            Self::X => ([0.0; 3], [1.0, 0.0, 0.0]),
            Self::Y => ([0.0; 3], [0.0, 1.0, 0.0]),
            Self::Z => ([0.0; 3], [0.0, 0.0, 1.0]),
            Self::Line { at, dir, .. } => (*at, unit(*dir)?),
        })
    }
}

/// Keeps the point `about` where it is under the linear part `m`.
fn about(m: [P; 3], about: P, shift: P) -> Matrix {
    let mut out = [0.0; 12];
    for r in 0..3 {
        out[r * 4..r * 4 + 3].copy_from_slice(&m[r]);
        out[r * 4 + 3] = about[r] - (0..3).map(|c| m[r][c] * about[c]).sum::<f64>() + shift[r];
    }
    out
}

const SAME: [P; 3] = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

impl Move {
    pub fn matrix(&self, v: &Variables) -> Result<Matrix, String> {
        Ok(match self {
            Self::Translate { x, y, z } => about(SAME, [0.0; 3], [eval(x, v)?, eval(y, v)?, eval(z, v)?]),
            Self::Along { axis, distance } => {
                let (d, by) = (axis.line()?.1, eval(distance, v)?);
                about(SAME, [0.0; 3], d.map(|c| c * by))
            }
            Self::Free { x, y, z, rx, ry, rz, about: at } => {
                let mut turned = SAME;
                for (axis, angle) in [(0, rx), (1, ry), (2, rz)] {
                    let (sin, cos) = eval(angle, v)?.to_radians().sin_cos();
                    let (a, b) = ((axis + 1) % 3, (axis + 2) % 3);
                    // Turns the two rows across the axis.
                    let (u, w) = (turned[a], turned[b]);
                    turned[a] = [0, 1, 2].map(|c| cos * u[c] - sin * w[c]);
                    turned[b] = [0, 1, 2].map(|c| sin * u[c] + cos * w[c]);
                }
                about(turned, *at, [eval(x, v)?, eval(y, v)?, eval(z, v)?])
            }
            Self::Rotate { axis, angle } => {
                let (at, [x, y, z]) = axis.line()?;
                let (s, c) = eval(angle, v)?.to_radians().sin_cos();
                let t = 1.0 - c;
                let m = [
                    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
                    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
                    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
                ];
                about(m, at, [0.0; 3])
            }
            Self::Scale { x, y, z, about: at } => {
                let k = [eval(x, v)?, eval(y, v)?, eval(z, v)?];
                if k.iter().any(|k| *k <= 0.0) {
                    return Err("the scale must be more than 0".into());
                }
                about([[k[0], 0.0, 0.0], [0.0, k[1], 0.0], [0.0, 0.0, k[2]]], *at, [0.0; 3])
            }
            Self::Mirror { plane } => {
                let (n, d) = plane.plane()?;
                let m = [0, 1, 2].map(|r| [0, 1, 2].map(|c| SAME[r][c] - 2.0 * n[r] * n[c]));
                about(m, [0.0; 3], n.map(|c| 2.0 * d * c))
            }
            Self::Points { from, to } => about(SAME, [0.0; 3], [0, 1, 2].map(|i| to[i] - from[i])),
        })
    }
}

fn counted(text: &str, v: &Variables) -> Result<i64, String> {
    let n = eval(text, v)?;
    if n.fract() != 0.0 || !(1.0..=500.0).contains(&n) {
        return Err("the instance count must be a whole number from 1 to 500".into());
    }
    Ok(n as i64)
}

/// The places of the instances, counted from the seed. With `centered` they are on both sides of it.
fn places(count: i64, centered: bool) -> Vec<f64> {
    (0..count).map(|i| if centered { i as f64 - (count - 1) as f64 / 2.0 } else { i as f64 }).collect()
}

impl Layout {
    /// The moves of every instance but the seed. They keep the typed formulas.
    pub fn instances(&self, sketches: &[Sketch], v: &Variables) -> Result<Vec<Vec<Move>>, String> {
        let times = |text: &str, k: f64| format!("({text})*{k}");
        let out: Vec<Vec<Move>> = match self {
            Self::Linear { first, second, centered } => {
                let along = |d: &Direction, k: f64| Move::Along { axis: d.axis.clone(), distance: times(&d.distance, k) };
                let second_places = match second {
                    Some(d) => places(counted(&d.count, v)?, *centered),
                    None => vec![0.0],
                };
                let mut out = Vec::new();
                for i in places(counted(&first.count, v)?, *centered) {
                    for &j in &second_places {
                        if i == 0.0 && j == 0.0 {
                            continue;
                        }
                        let mut moves = vec![along(first, i)];
                        moves.extend(second.as_ref().map(|d| along(d, j)));
                        out.push(moves);
                    }
                }
                out
            }
            Self::Circular { axis, angle, count, equal, centered } => {
                let n = counted(count, v)?;
                // A full turn does not put the last one onto the first.
                let parts = if eval(angle, v)?.abs() >= 360.0 { n } else { (n - 1).max(1) };
                let step = if *equal { 1.0 / parts as f64 } else { 1.0 };
                places(n, *centered)
                    .into_iter()
                    .filter(|i| *i != 0.0)
                    .map(|i| vec![Move::Rotate { axis: axis.clone(), angle: times(angle, i * step) }])
                    .collect()
            }
            Self::Curve { sketch, count, spacing, tangent } => {
                let drawn = sketches.iter().find(|s| s.id == *sketch).ok_or("its sketch is no longer in the project")?;
                let path = Path::new(drawn.path()?)?;
                let n = counted(count, v)?;
                let gap = match spacing {
                    Some(text) => eval(text, v)?,
                    None => path.length() / if path.closed() { n as f64 } else { (n - 1).max(1) as f64 },
                };
                if gap <= 0.0 {
                    return Err("the spacing must be more than 0".into());
                }
                let normal = drawn.frame().normal;
                let (start, heading) = path.at(0.0);
                (1..n)
                    .map(|i| {
                        let (to, way) = path.at(gap * i as f64);
                        let mut moves = Vec::new();
                        if *tangent {
                            let dot = (0..3).map(|k| heading[k] * way[k]).sum::<f64>();
                            let cross = (0..3)
                                .map(|k| {
                                    let (a, b) = ((k + 1) % 3, (k + 2) % 3);
                                    (heading[a] * way[b] - heading[b] * way[a]) * normal[k]
                                })
                                .sum::<f64>();
                            let angle = cross.atan2(dot).to_degrees();
                            moves.push(Move::Rotate {
                                axis: AxisRef::Line { at: start, dir: normal, reference: None },
                                angle: format!("{angle:.6}"),
                            });
                        }
                        moves.push(Move::Points { from: start, to });
                        moves
                    })
                    .collect()
            }
            Self::Mirror { plane } => vec![vec![Move::Mirror { plane: plane.clone() }]],
        };
        if out.len() >= 500 {
            return Err("a pattern can have 500 instances at most".into());
        }
        Ok(out)
    }
}

/// A line through many points, measured along its length.
struct Path(Vec<P>);

fn gap(a: P, b: P) -> f64 {
    (0..3).map(|i| (a[i] - b[i]).powi(2)).sum::<f64>().sqrt()
}

impl Path {
    fn new(points: Vec<P>) -> Result<Self, String> {
        let path = Self(points);
        if path.0.len() < 2 || path.length() < 1e-6 {
            return Err("the sketch has no curve to follow".into());
        }
        Ok(path)
    }

    fn length(&self) -> f64 {
        self.0.windows(2).map(|w| gap(w[0], w[1])).sum()
    }

    fn closed(&self) -> bool {
        gap(self.0[0], self.0[self.0.len() - 1]) < 1e-4
    }

    /// The point that far along, and the direction there. Past the end it stays at the end.
    fn at(&self, mut far: f64) -> (P, P) {
        let mut last = (self.0[0], [1.0, 0.0, 0.0]);
        for w in self.0.windows(2) {
            let l = gap(w[0], w[1]);
            if l < 1e-9 {
                continue;
            }
            let way = [0, 1, 2].map(|i| (w[1][i] - w[0][i]) / l);
            if far <= l + 1e-9 {
                return ([0, 1, 2].map(|i| w[0][i] + way[i] * far.max(0.0)), way);
            }
            far -= l;
            last = (w[1], way);
        }
        last
    }
}
