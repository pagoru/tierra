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
    fn tc_profile(data: *const f64, n: usize, plane: i32, z: f64, depth: f64) -> Raw;
    fn tc_boolean(a: Raw, b: Raw, cut: bool) -> Raw;
    fn tc_round(s: Raw, group: i32, size: f64, chamfer: bool) -> Raw;
    fn tc_shell(s: Raw, open_top: bool, thickness: f64) -> Raw;
    fn tc_move(s: Raw, x: f64, y: f64, z: f64) -> Raw;
    fn tc_volume(s: Raw, exact: bool, out: *mut f64) -> bool;
    fn tc_bounds(s: Raw, out: *mut f64) -> bool;
    fn tc_mesh(s: Raw, linear: f64, angular: f64) -> Raw;
    fn tc_mesh_free(m: Raw);
    fn tc_mesh_points(m: Raw, n: *mut usize) -> *const f32;
    fn tc_mesh_normals(m: Raw, n: *mut usize) -> *const f32;
    fn tc_mesh_lines(m: Raw, n: *mut usize) -> *const f32;
    fn tc_mesh_triangles(m: Raw, n: *mut usize) -> *const u32;
    fn tc_write_step(shapes: *const Raw, n: usize, path: *const c_char) -> bool;
    fn tc_read_step(path: *const c_char) -> Raw;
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

/// What the window draws: triangles, and the lines of the true edges.
#[derive(Clone, Debug, Serialize)]
pub struct Mesh {
    pub points: Vec<f32>,
    pub normals: Vec<f32>,
    pub triangles: Vec<u32>,
    pub lines: Vec<f32>,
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

    /// One closed outline of a sketch, encoded as in occ.cpp.
    pub fn profile(data: &[f64], plane: i32, z: f64, depth: f64) -> Result<Self, String> {
        made(unsafe { tc_profile(data.as_ptr(), data.len(), plane, z, depth) })
    }

    pub fn join(&self, other: &Self) -> Result<Self, String> {
        made(unsafe { tc_boolean(self.0, other.0, false) })
    }

    pub fn cut(&self, other: &Self) -> Result<Self, String> {
        made(unsafe { tc_boolean(self.0, other.0, true) })
    }

    pub fn fillet(&self, edges: Edges, radius: f64) -> Result<Self, String> {
        made(unsafe { tc_round(self.0, edges as i32, radius, false) })
    }

    pub fn chamfer(&self, edges: Edges, size: f64) -> Result<Self, String> {
        made(unsafe { tc_round(self.0, edges as i32, size, true) })
    }

    pub fn shell(&self, open_top: bool, thickness: f64) -> Result<Self, String> {
        made(unsafe { tc_shell(self.0, open_top, thickness) })
    }

    pub fn moved(&self, at: [f64; 3]) -> Result<Self, String> {
        made(unsafe { tc_move(self.0, at[0], at[1], at[2]) })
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
