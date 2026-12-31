//! Reference images: pictures lying on a plane or a face, to draw over. The files are kept in the
//! project's `images/` folder and committed with it. They take no part in the model.

use crate::sketch::{Frame, Plane};
use serde::{Deserialize, Serialize};

pub const FOLDER: &str = "images";
/// The largest file that is taken.
pub const LARGEST: usize = 20 << 20;
/// The kinds of file, by their ending and media type.
pub const KINDS: [(&str, &str); 6] =
    [("png", "png"), ("jpg", "jpeg"), ("gif", "gif"), ("bmp", "bmp"), ("webp", "webp"), ("svg", "svg+xml")];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Picture {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    /// `images/<hash>.<ending>`.
    #[serde(default)]
    pub file: String,
    #[serde(default)]
    pub plane: Plane,
    /// On a face of a part instead of `plane`, as for a sketch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub on: Option<Frame>,
    /// The plane of the design that `on` follows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
    /// The middle on the plane and the width, in mm. The height is the width over `ratio`.
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub ratio: f64,
    /// In degrees.
    pub angle: f64,
    /// In percent.
    pub opacity: f64,
    /// Off the plane, in mm.
    pub offset: f64,
    /// Shown over the parts in front of it.
    #[serde(default)]
    pub through: bool,
    #[serde(default)]
    pub flip_x: bool,
    #[serde(default)]
    pub flip_y: bool,
    /// Cannot be dragged.
    #[serde(default)]
    pub locked: bool,
}

/// Only a plain file in the folder: a project from someone else cannot name one elsewhere.
pub fn kind(file: &str) -> Option<&'static str> {
    let (stem, ending) = file.strip_prefix(FOLDER)?.strip_prefix('/')?.split_once('.')?;
    let plain = !stem.is_empty() && stem.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    KINDS.iter().find(|k| plain && k.0 == ending).map(|k| k.1)
}

impl Picture {
    pub fn check(&self) -> Result<(), String> {
        let numbers = [self.x, self.y, self.w, self.ratio, self.angle, self.opacity, self.offset];
        if kind(&self.file).is_none() {
            return Err("that is not an image of the project".into());
        }
        if !numbers.iter().all(|n| n.is_finite()) || self.w <= 0.0 || self.ratio <= 0.0 {
            return Err("the size of an image must be more than 0".into());
        }
        if !(0.0..=100.0).contains(&self.opacity) || self.on.as_ref().is_some_and(|f| !f.square()) {
            return Err("the image cannot be placed like that".into());
        }
        Ok(())
    }
}

/// A name for a file from what is in it (FNV-1a), so that the same picture is kept once.
pub fn file_name(bytes: &[u8], ending: &str) -> String {
    let hash = bytes.iter().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| (h ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3));
    format!("{FOLDER}/{hash:016x}.{ending}")
}
