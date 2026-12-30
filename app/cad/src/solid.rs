//! Exact solids. The only file that talks to OpenCascade (occ/occ.cpp).

use serde::{Deserialize, Serialize};
use std::ffi::{CStr, CString, c_char, c_void};
use std::path::Path;

type Raw = *mut c_void;

unsafe extern "C" {
    fn tc_error() -> *const c_char;
    fn tc_free(s: Raw);
    fn tc_crash(deep: bool) -> bool;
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
    fn tc_sketch_faces(data: *const f64, n: usize, frame: *const f64, at: *const f64, picks: usize) -> Raw;
    fn tc_sketch_wires(data: *const f64, n: usize, frame: *const f64) -> Raw;
    fn tc_edge_wires(s: Raw, points: *const f64, n: usize) -> Raw;
    fn tc_face(s: Raw, normal: *const f64, offset: f64, at: *const f64) -> Raw;
    fn tc_group(shapes: *const Raw, n: usize) -> Raw;
    fn tc_vertex(s: Raw, at: *const f64, out: *mut f64) -> bool;
    fn tc_is_solid(s: Raw) -> bool;
    fn tc_center(s: Raw, out: *mut f64) -> bool;
    fn tc_ends(s: Raw, out: *mut f64) -> bool;
    fn tc_extrude(s: Raw, way: *const f64, start: f64, length: f64, draft: f64) -> Raw;
    fn tc_extrude_until(s: Raw, way: *const f64, start: f64, obstacle: Raw, draft: f64) -> Raw;
    fn tc_stop_at(s: Raw, at: *const f64, normal: *const f64) -> Raw;
    fn tc_revolve(s: Raw, origin: *const f64, dir: *const f64, from: f64, sweep: f64) -> Raw;
    fn tc_revolve_until(s: Raw, origin: *const f64, dir: *const f64, obstacle: Raw, offset: f64) -> Raw;
    fn tc_thin(s: Raw, outer: f64, inner: f64) -> Raw;
    fn tc_offset(s: Raw, by: f64) -> Raw;
    fn tc_outlines(s: Raw) -> Raw;
    #[allow(clippy::too_many_arguments)]
    fn tc_sweep(
        profile: Raw,
        path: Raw,
        control: i32,
        lock: *const f64,
        support: Raw,
        twist: f64,
        scale: f64,
        full: bool,
        flip: bool,
    ) -> Raw;
    #[allow(clippy::too_many_arguments)]
    fn tc_loft(
        profiles: *const Raw,
        n: usize,
        path: Raw,
        conditions: *const i32,
        magnitudes: *const f64,
        along: *const f64,
        turn: f64,
        solid: bool,
    ) -> Raw;
    fn tc_thicken(s: Raw, front: f64, back: f64) -> Raw;
    fn tc_enclose(shapes: *const Raw, n: usize, planes: *const f64, n_planes: usize) -> Raw;
    fn tc_rib(wires: Raw, way: *const f64, thickness: f64, draft: f64, extend: bool, obstacle: Raw) -> Raw;
    #[allow(clippy::too_many_arguments)]
    fn tc_shell(s: Raw, open_top: bool, thickness: f64, faces: *const f64, n_faces: usize, outward: bool, closed: bool) -> Raw;
    fn tc_spin(profile: *const f64, n: usize, origin: *const f64, way: *const f64) -> Raw;
    fn tc_screw(origin: *const f64, way: *const f64, inner: f64, outer: f64, pitch: f64, length: f64) -> Raw;
    fn tc_cylinder(s: Raw, pick: *const f64, out: *mut f64) -> bool;
    fn tc_inside(s: Raw, at: *const f64, out: *mut bool) -> bool;
    fn tc_nearest(part: Raw, tool: Raw, at: *const f64) -> Raw;
    fn tc_blend(s: Raw, a: *const f64, na: usize, b: *const f64, nb: usize, radius: f64) -> Raw;
    fn tc_draft(s: Raw, neutral: *const f64, faces: *const f64, n: usize, angle: f64) -> Raw;
    fn tc_offset_faces(s: Raw, faces: *const f64, n: usize, distance: f64) -> Raw;
    fn tc_defeature(s: Raw, faces: *const f64, n: usize) -> Raw;
    fn tc_refillet(s: Raw, at: *const f64, radius: f64) -> Raw;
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

/// A picked face of the part itself: where it faces, how far along that, and a point on it.
/// A round face has no normal, and is found by the point alone.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FaceAt {
    pub normal: [f64; 3],
    pub offset: f64,
    pub at: [f64; 3],
}

fn flat(faces: &[FaceAt]) -> Vec<f64> {
    faces.iter().flat_map(|f| f.normal.into_iter().chain([f.offset]).chain(f.at)).collect()
}

/// A round face: its axis from `base`, and whether it is the outside of a shaft.
pub struct Cylinder {
    pub base: [f64; 3],
    pub axis: [f64; 3],
    pub radius: f64,
    pub length: f64,
    pub shaft: bool,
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

/// Crashes inside OpenCascade's guard, for its test.
#[doc(hidden)]
pub fn crash(deep: bool) -> Result<(), String> {
    if unsafe { tc_crash(deep) } { Ok(()) } else { Err(why()) }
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

    /// The faces of the picked regions of a sketch; every region but the holes with no `at`.
    pub fn sketch_faces(data: &[f64], frame: &[f64; 9], at: &[[f64; 2]]) -> Result<Self, String> {
        let at = at.as_flattened();
        made(unsafe { tc_sketch_faces(data.as_ptr(), data.len(), frame.as_ptr(), at.as_ptr(), at.len() / 2) })
    }

    /// The curves of a sketch, joined end to end.
    pub fn sketch_wires(data: &[f64], frame: &[f64; 9]) -> Result<Self, String> {
        made(unsafe { tc_sketch_wires(data.as_ptr(), data.len(), frame.as_ptr()) })
    }

    pub fn edge_wires(&self, points: &[[f64; 3]]) -> Result<Self, String> {
        let p = points.concat();
        made(unsafe { tc_edge_wires(self.0, p.as_ptr(), points.len()) })
    }

    pub fn face(&self, normal: [f64; 3], offset: f64, at: [f64; 3]) -> Result<Self, String> {
        made(unsafe { tc_face(self.0, normal.as_ptr(), offset, at.as_ptr()) })
    }

    /// Several shapes as one.
    pub fn group(shapes: &[Self]) -> Result<Self, String> {
        let raw: Vec<Raw> = shapes.iter().map(|s| s.0).collect();
        made(unsafe { tc_group(raw.as_ptr(), raw.len()) })
    }

    /// The vertex nearest to the point.
    pub fn vertex(&self, at: [f64; 3]) -> Result<[f64; 3], String> {
        let mut out = [0.0; 3];
        if unsafe { tc_vertex(self.0, at.as_ptr(), out.as_mut_ptr()) } { Ok(out) } else { Err(why()) }
    }

    /// Not only surfaces or curves.
    pub fn is_solid(&self) -> bool {
        unsafe { tc_is_solid(self.0) }
    }

    /// The middle, and the normal of a flat face (0 without one).
    pub fn center(&self) -> Result<([f64; 3], [f64; 3]), String> {
        let mut o = [0.0; 6];
        if unsafe { tc_center(self.0, o.as_mut_ptr()) } { Ok(([o[0], o[1], o[2]], [o[3], o[4], o[5]])) } else { Err(why()) }
    }

    pub fn ends(&self) -> Result<([f64; 3], [f64; 3]), String> {
        let mut o = [0.0; 6];
        if unsafe { tc_ends(self.0, o.as_mut_ptr()) } { Ok(([o[0], o[1], o[2]], [o[3], o[4], o[5]])) } else { Err(why()) }
    }

    pub fn extrude(&self, way: [f64; 3], start: f64, length: f64, draft: f64) -> Result<Self, String> {
        made(unsafe { tc_extrude(self.0, way.as_ptr(), start, length, draft) })
    }

    pub fn extrude_until(&self, way: [f64; 3], start: f64, obstacle: &Self, draft: f64) -> Result<Self, String> {
        made(unsafe { tc_extrude_until(self.0, way.as_ptr(), start, obstacle.0, draft) })
    }

    /// Without what is beyond the plane.
    pub fn stop_at(&self, at: [f64; 3], normal: [f64; 3]) -> Result<Self, String> {
        made(unsafe { tc_stop_at(self.0, at.as_ptr(), normal.as_ptr()) })
    }

    /// Degrees.
    pub fn revolve(&self, origin: [f64; 3], dir: [f64; 3], from: f64, sweep: f64) -> Result<Self, String> {
        made(unsafe { tc_revolve(self.0, origin.as_ptr(), dir.as_ptr(), from, sweep) })
    }

    pub fn revolve_until(&self, origin: [f64; 3], dir: [f64; 3], obstacle: &Self, offset: f64) -> Result<Self, String> {
        made(unsafe { tc_revolve_until(self.0, origin.as_ptr(), dir.as_ptr(), obstacle.0, offset) })
    }

    pub fn thin(&self, outer: f64, inner: f64) -> Result<Self, String> {
        made(unsafe { tc_thin(self.0, outer, inner) })
    }

    pub fn offset(&self, by: f64) -> Result<Self, String> {
        made(unsafe { tc_offset(self.0, by) })
    }

    pub fn outlines(&self) -> Result<Self, String> {
        made(unsafe { tc_outlines(self.0) })
    }

    #[allow(clippy::too_many_arguments)]
    pub fn sweep(
        &self,
        path: &Self,
        control: i32,
        lock: [f64; 3],
        support: Option<&Self>,
        twist: f64,
        scale: f64,
        full: bool,
        flip: bool,
    ) -> Result<Self, String> {
        let support = support.map_or(std::ptr::null_mut(), |s| s.0);
        made(unsafe { tc_sweep(self.0, path.0, control, lock.as_ptr(), support, twist, scale, full, flip) })
    }

    #[allow(clippy::too_many_arguments)]
    pub fn loft(
        profiles: &[Self],
        path: Option<&Self>,
        conditions: [i32; 2],
        magnitudes: [f64; 2],
        along: [f64; 3],
        turn: f64,
        solid: bool,
    ) -> Result<Self, String> {
        let raw: Vec<Raw> = profiles.iter().map(|s| s.0).collect();
        let path = path.map_or(std::ptr::null_mut(), |s| s.0);
        made(unsafe {
            tc_loft(raw.as_ptr(), raw.len(), path, conditions.as_ptr(), magnitudes.as_ptr(), along.as_ptr(), turn, solid)
        })
    }

    pub fn thicken(&self, front: f64, back: f64) -> Result<Self, String> {
        made(unsafe { tc_thicken(self.0, front, back) })
    }

    /// The closed spaces between the shapes and the planes (a point and a normal each).
    pub fn enclose(shapes: &[Self], planes: &[[f64; 6]]) -> Result<Self, String> {
        let raw: Vec<Raw> = shapes.iter().map(|s| s.0).collect();
        let p = planes.concat();
        made(unsafe { tc_enclose(raw.as_ptr(), raw.len(), p.as_ptr(), planes.len()) })
    }

    pub fn rib(&self, way: [f64; 3], thickness: f64, draft: f64, extend: bool, obstacle: &Self) -> Result<Self, String> {
        made(unsafe { tc_rib(self.0, way.as_ptr(), thickness, draft, extend, obstacle.0) })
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
    /// With `closed` and no faces it hollows the part without opening it.
    pub fn shell(&self, open_top: bool, thickness: f64, faces: &[FaceAt], outward: bool, closed: bool) -> Result<Self, String> {
        let f = flat(faces);
        made(unsafe { tc_shell(self.0, open_top, thickness, f.as_ptr(), faces.len(), outward, closed) })
    }

    /// (radius, height) pairs turned around the axis from `origin` along `way`.
    pub fn spin(profile: &[[f64; 2]], origin: [f64; 3], way: [f64; 3]) -> Result<Self, String> {
        made(unsafe { tc_spin(profile.as_flattened().as_ptr(), profile.len(), origin.as_ptr(), way.as_ptr()) })
    }

    /// A threaded rod whose surface runs between two radii.
    pub fn screw(origin: [f64; 3], way: [f64; 3], inner: f64, outer: f64, pitch: f64, length: f64) -> Result<Self, String> {
        made(unsafe { tc_screw(origin.as_ptr(), way.as_ptr(), inner, outer, pitch, length) })
    }

    pub fn cylinder(&self, face: &FaceAt) -> Result<Cylinder, String> {
        let (pick, mut o) = (flat(std::slice::from_ref(face)), [0.0; 9]);
        if !unsafe { tc_cylinder(self.0, pick.as_ptr(), o.as_mut_ptr()) } {
            return Err(why());
        }
        Ok(Cylinder { base: [o[0], o[1], o[2]], axis: [o[3], o[4], o[5]], radius: o[6], length: o[7], shaft: o[8] != 0.0 })
    }

    pub fn inside(&self, at: [f64; 3]) -> Result<bool, String> {
        let mut inside = false;
        if unsafe { tc_inside(self.0, at.as_ptr(), &mut inside) } { Ok(inside) } else { Err(why()) }
    }

    /// The piece of what `tool` shares with this solid that is nearest `at`.
    pub fn nearest(&self, tool: &Self, at: [f64; 3]) -> Result<Self, String> {
        made(unsafe { tc_nearest(self.0, tool.0, at.as_ptr()) })
    }

    pub fn blend(&self, first: &[FaceAt], second: &[FaceAt], radius: f64) -> Result<Self, String> {
        let (a, b) = (flat(first), flat(second));
        made(unsafe { tc_blend(self.0, a.as_ptr(), first.len(), b.as_ptr(), second.len(), radius) })
    }

    /// `angle` in degrees.
    pub fn draft(&self, neutral: &FaceAt, faces: &[FaceAt], angle: f64) -> Result<Self, String> {
        let (n, f) = (flat(std::slice::from_ref(neutral)), flat(faces));
        made(unsafe { tc_draft(self.0, n.as_ptr(), f.as_ptr(), faces.len(), angle.to_radians()) })
    }

    pub fn offset_faces(&self, faces: &[FaceAt], distance: f64) -> Result<Self, String> {
        let f = flat(faces);
        made(unsafe { tc_offset_faces(self.0, f.as_ptr(), faces.len(), distance) })
    }

    pub fn without_faces(&self, faces: &[FaceAt]) -> Result<Self, String> {
        let f = flat(faces);
        made(unsafe { tc_defeature(self.0, f.as_ptr(), faces.len()) })
    }

    pub fn fillet_near(&self, at: [f64; 3], radius: f64) -> Result<Self, String> {
        made(unsafe { tc_refillet(self.0, at.as_ptr(), radius) })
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
