//! Exact solids. The only file that talks to OpenCascade (occ/occ.cpp).

use serde::{Deserialize, Serialize};
use std::ffi::{CStr, CString, c_char, c_void};
use std::path::Path;

type Raw = *mut c_void;

unsafe extern "C" {
    fn tc_error() -> *const c_char;
    fn tc_free(s: Raw);
    fn tc_rect(x: f64, y: f64, w: f64, h: f64, r: f64, z: f64, depth: f64) -> Raw;
    fn tc_circle(x: f64, y: f64, r: f64, z: f64, depth: f64) -> Raw;
    fn tc_regions(data: *const f64, n: usize, frame: *const f64, z: f64, depth: f64, at: *const f64, picks: usize) -> Raw;
    fn tc_face_prism(s: Raw, normal: *const f64, offset: f64, at: *const f64, from: f64, depth: f64) -> Raw;
    fn tc_distance(a: Raw, b: Raw, out: *mut f64) -> bool;
    fn tc_boolean(a: Raw, b: Raw, how: i32) -> Raw;
    fn tc_drill(s: Raw, holes: *const f64, n: usize, z: f64, depth: f64) -> Raw;
    #[allow(clippy::too_many_arguments)]
    fn tc_round(
        s: Raw,
        group: i32,
        size: f64,
        chamfer: bool,
        points: *const f64,
        n_points: usize,
        faces: *const f64,
        n_faces: usize,
    ) -> Raw;
    fn tc_shell(s: Raw, open_top: bool, thickness: f64, faces: *const f64, n_faces: usize) -> Raw;
    fn tc_move(s: Raw, x: f64, y: f64, z: f64) -> Raw;
    fn tc_transform(s: Raw, m: *const f64) -> Raw;
    fn tc_half(s: Raw, normal: *const f64, offset: f64, front: bool) -> Raw;
    fn tc_grow(s: Raw, d: f64) -> Raw;
    fn tc_volume(s: Raw, exact: bool, out: *mut f64) -> bool;
    fn tc_bounds(s: Raw, out: *mut f64) -> bool;
    fn tc_mesh(s: Raw, linear: f64, angular: f64) -> Raw;
    fn tc_mesh_free(m: Raw);
    fn tc_mesh_points(m: Raw, n: *mut usize) -> *const f32;
    fn tc_mesh_normals(m: Raw, n: *mut usize) -> *const f32;
    fn tc_mesh_lines(m: Raw, n: *mut usize) -> *const f32;
    fn tc_mesh_triangles(m: Raw, n: *mut usize) -> *const u32;
    fn tc_mesh_faces(m: Raw, n: *mut usize) -> *const f64;
    fn tc_mesh_edges(m: Raw, n: *mut usize) -> *const f64;
    fn tc_write_step(shapes: *const Raw, n: usize, path: *const c_char) -> bool;
    fn tc_read_step(path: *const c_char) -> Raw;
    fn tc_geo(op: *const c_char, shapes: *const Raw, n_shapes: usize, nums: *const f64, n: usize) -> Raw;
    fn tc_wires(data: *const f64, n: usize, frame: *const f64) -> Raw;
    fn tc_sub(s: Raw, at: *const f64, face: bool) -> Raw;
    fn tc_beside(s: Raw, edge: Raw) -> Raw;
    fn tc_length(s: Raw) -> f64;
    fn tc_area(s: Raw) -> f64;
    fn tc_write_stl(s: Raw, path: *const c_char, linear: f64) -> bool;
}

/// Edges picked by where they are, so that a change to an earlier feature cannot move the pick.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Edges {
    Vertical,
    Top,
    Bottom,
    All,
}

/// A picked flat face of the part itself: where it faces, how far along that, and a point on it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FaceAt {
    pub normal: [f64; 3],
    pub offset: f64,
    pub at: [f64; 3],
}

fn flat(faces: &[FaceAt]) -> Vec<f64> {
    faces.iter().flat_map(|f| f.normal.into_iter().chain([f.offset]).chain(f.at)).collect()
}

/// What the window draws: triangles, and the lines of the true edges.
#[derive(Clone, Debug, Serialize)]
pub struct Mesh {
    pub points: Vec<f32>,
    pub normals: Vec<f32>,
    pub triangles: Vec<u32>,
    pub lines: Vec<f32>,
    pub faces: Vec<Face>,
    pub edges: Vec<Edge>,
}

/// A run of the mesh's triangles. A flat one has a normal out of the solid, and can be picked.
#[derive(Clone, Debug, Serialize)]
pub struct Face {
    pub first: u32,
    pub count: u32,
    pub flat: bool,
    pub normal: [f64; 3],
    pub offset: f64,
}

/// A run of the mesh's lines: 0 a straight edge, 1 a circle with its center, 2 another curve.
#[derive(Clone, Debug, Serialize)]
pub struct Edge {
    pub count: u32,
    pub kind: u8,
    pub center: [f64; 3],
}

pub struct Solid(Raw);

// A solid is never changed after it is made, and only one thread holds it at a time.
unsafe impl Send for Solid {}

impl Drop for Solid {
    fn drop(&mut self) {
        unsafe { tc_free(self.0) }
    }
}

fn why() -> String {
    unsafe { CStr::from_ptr(tc_error()) }.to_string_lossy().into_owned()
}

fn made(raw: Raw) -> Result<Solid, String> {
    if raw.is_null() { Err(why()) } else { Ok(Solid(raw)) }
}

fn path_of(path: &Path) -> Result<CString, String> {
    CString::new(path.to_string_lossy().as_bytes()).map_err(|e| e.to_string())
}

/// How far the print mesh can be from the true shape, in mm.
pub const PRINT_TOLERANCE: f64 = 0.01;

impl Solid {
    /// A rectangle around (x, y) with corner radius r, extruded up from z.
    pub fn rect(x: f64, y: f64, w: f64, h: f64, r: f64, z: f64, depth: f64) -> Result<Self, String> {
        made(unsafe { tc_rect(x, y, w, h, r, z, depth) })
    }

    pub fn circle(x: f64, y: f64, r: f64, z: f64, depth: f64) -> Result<Self, String> {
        made(unsafe { tc_circle(x, y, r, z, depth) })
    }

    /// The regions that the curves of a sketch close off, encoded as in occ.cpp. `at` holds points
    /// inside the picked ones; with none it is every region but the holes.
    pub fn regions(data: &[f64], frame: &[f64; 9], z: f64, depth: f64, at: &[[f64; 2]]) -> Result<Self, String> {
        let at = at.as_flattened();
        made(unsafe { tc_regions(data.as_ptr(), data.len(), frame.as_ptr(), z, depth, at.as_ptr(), at.len() / 2) })
    }

    /// A flat face of this solid, moved by `from` and pulled by `depth` along its normal.
    pub fn face_prism(&self, normal: [f64; 3], offset: f64, at: [f64; 3], from: f64, depth: f64) -> Result<Self, String> {
        made(unsafe { tc_face_prism(self.0, normal.as_ptr(), offset, at.as_ptr(), from, depth) })
    }

    pub fn common(&self, other: &Self) -> Result<Self, String> {
        made(unsafe { tc_boolean(self.0, other.0, 2) })
    }

    /// Whether the two solids share at least a point.
    pub fn touches(&self, other: &Self) -> Result<bool, String> {
        let mut d = 0.0;
        if unsafe { tc_distance(self.0, other.0, &mut d) } { Ok(d < 1e-6) } else { Err(why()) }
    }

    pub fn join(&self, other: &Self) -> Result<Self, String> {
        made(unsafe { tc_boolean(self.0, other.0, 0) })
    }

    pub fn cut(&self, other: &Self) -> Result<Self, String> {
        made(unsafe { tc_boolean(self.0, other.0, 1) })
    }

    /// Cuts round holes, each x, y and radius, all in one step. They must not overlap, and each has to
    /// take something away.
    pub fn drill(&self, holes: &[[f64; 3]], z: f64, depth: f64) -> Result<Self, String> {
        made(unsafe { tc_drill(self.0, holes.as_flattened().as_ptr(), holes.len(), z, depth) })
    }

    /// The edges of the group, or else the picked ones: edges through `points` and all around `faces`.
    fn round(&self, edges: Edges, size: f64, chamfer: bool, points: &[[f64; 3]], faces: &[FaceAt]) -> Result<Self, String> {
        let (p, f) = (points.concat(), flat(faces));
        made(unsafe { tc_round(self.0, edges as i32, size, chamfer, p.as_ptr(), points.len(), f.as_ptr(), faces.len()) })
    }

    pub fn fillet(&self, edges: Edges, radius: f64, points: &[[f64; 3]], faces: &[FaceAt]) -> Result<Self, String> {
        self.round(edges, radius, false, points, faces)
    }

    pub fn chamfer(&self, edges: Edges, size: f64, points: &[[f64; 3]], faces: &[FaceAt]) -> Result<Self, String> {
        self.round(edges, size, true, points, faces)
    }

    /// Opens the picked faces, or else the top or bottom.
    pub fn shell(&self, open_top: bool, thickness: f64, faces: &[FaceAt]) -> Result<Self, String> {
        let f = flat(faces);
        made(unsafe { tc_shell(self.0, open_top, thickness, f.as_ptr(), faces.len()) })
    }

    /// The same shape again: shapes are never changed, so this is cheap.
    pub fn copy(&self) -> Result<Self, String> {
        Self::geo("compound", &[self], &[])
    }

    /// A curve or a surface made from others: see occ/geo.inc for each `op` and its numbers.
    pub fn geo(op: &str, from: &[&Solid], nums: &[f64]) -> Result<Self, String> {
        if nums.iter().any(|n| !n.is_finite()) {
            return Err("a number is out of range".into());
        }
        let op = CString::new(op).map_err(|e| e.to_string())?;
        let raw: Vec<Raw> = from.iter().map(|s| s.0).collect();
        made(unsafe { tc_geo(op.as_ptr(), raw.as_ptr(), raw.len(), nums.as_ptr(), nums.len()) })
    }

    /// The curves of a sketch, encoded as for `regions`.
    pub fn wires(data: &[f64], frame: &[f64; 9]) -> Result<Self, String> {
        made(unsafe { tc_wires(data.as_ptr(), data.len(), frame.as_ptr()) })
    }

    /// The face or edge nearest to the point.
    pub fn sub(&self, at: [f64; 3], face: bool) -> Result<Self, String> {
        made(unsafe { tc_sub(self.0, at.as_ptr(), face) })
    }

    /// A face of this shape that has the edge, or the edge itself when none does.
    pub fn beside(&self, edge: &Self) -> Result<Self, String> {
        made(unsafe { tc_beside(self.0, edge.0) })
    }

    /// The length of its edges, in mm.
    pub fn length(&self) -> f64 {
        unsafe { tc_length(self.0) }
    }

    /// In mm².
    pub fn area(&self) -> f64 {
        unsafe { tc_area(self.0) }
    }

    pub fn moved(&self, at: [f64; 3]) -> Result<Self, String> {
        made(unsafe { tc_move(self.0, at[0], at[1], at[2]) })
    }

    /// Turned, mirrored, scaled or shifted by three rows of a 4×4 matrix.
    pub fn transformed(&self, matrix: &[f64; 12]) -> Result<Self, String> {
        made(unsafe { tc_transform(self.0, matrix.as_ptr()) })
    }

    /// What is on one side of a plane: the side its normal points to, or the other.
    pub fn half(&self, normal: [f64; 3], offset: f64, front: bool) -> Result<Self, String> {
        made(unsafe { tc_half(self.0, normal.as_ptr(), offset, front) })
    }

    /// Larger by `d` on every side.
    pub fn grown(&self, d: f64) -> Result<Self, String> {
        made(unsafe { tc_grow(self.0, d) })
    }

    /// In mm³, from the exact shape.
    pub fn volume(&self) -> Result<f64, String> {
        self.integrate(true)
    }

    /// Fast, and good enough to see whether a cut took something away.
    pub fn rough_volume(&self) -> Result<f64, String> {
        self.integrate(false)
    }

    fn integrate(&self, exact: bool) -> Result<f64, String> {
        let mut v = 0.0;
        if unsafe { tc_volume(self.0, exact, &mut v) } { Ok(v) } else { Err(why()) }
    }

    /// x, y, z of the lowest corner, then of the highest.
    pub fn bounds(&self) -> Result<[f64; 6], String> {
        let mut b = [0.0; 6];
        if unsafe { tc_bounds(self.0, b.as_mut_ptr()) } { Ok(b) } else { Err(why()) }
    }

    pub fn mesh(&self) -> Result<Mesh, String> {
        fn list<T: Copy>(m: Raw, get: unsafe extern "C" fn(Raw, *mut usize) -> *const T) -> Vec<T> {
            let mut n = 0;
            let data = unsafe { get(m, &mut n) };
            if n == 0 { Vec::new() } else { unsafe { std::slice::from_raw_parts(data, n) }.to_vec() }
        }
        let raw = unsafe { tc_mesh(self.0, 0.05, 0.2) };
        if raw.is_null() {
            return Err(why());
        }
        let mesh = Mesh {
            points: list(raw, tc_mesh_points),
            normals: list(raw, tc_mesh_normals),
            triangles: list(raw, tc_mesh_triangles),
            lines: list(raw, tc_mesh_lines),
            faces: list(raw, tc_mesh_faces)
                .as_chunks::<7>()
                .0
                .iter()
                .map(|f| Face {
                    first: f[0] as u32,
                    count: f[1] as u32,
                    flat: f[2] != 0.0,
                    normal: [f[3], f[4], f[5]],
                    offset: f[6],
                })
                .collect(),
            edges: list(raw, tc_mesh_edges)
                .as_chunks::<5>()
                .0
                .iter()
                .map(|e| Edge { count: e[0] as u32, kind: e[1] as u8, center: [e[2], e[3], e[4]] })
                .collect(),
        };
        unsafe { tc_mesh_free(raw) };
        Ok(mesh)
    }

    pub fn write_step(solids: &[&Solid], path: &Path) -> Result<(), String> {
        let raw: Vec<Raw> = solids.iter().map(|s| s.0).collect();
        let path = path_of(path)?;
        if unsafe { tc_write_step(raw.as_ptr(), raw.len(), path.as_ptr()) } { Ok(()) } else { Err(why()) }
    }

    pub fn read_step(path: &Path) -> Result<Self, String> {
        let path = path_of(path)?;
        made(unsafe { tc_read_step(path.as_ptr()) })
    }

    pub fn write_stl(&self, path: &Path) -> Result<(), String> {
        let path = path_of(path)?;
        if unsafe { tc_write_stl(self.0, path.as_ptr(), PRINT_TOLERANCE) } { Ok(()) } else { Err(why()) }
    }
}
