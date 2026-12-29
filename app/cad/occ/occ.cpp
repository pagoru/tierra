// The only C++ in Tierra: a thin layer over OpenCascade, called from src/solid.rs.
// Every function that can fail returns null (or false) and leaves the reason in tc_error().
#include <BRepAdaptor_Curve.hxx>
#include <BRepAlgoAPI_Section.hxx>
#include <BRepBuilderAPI_Copy.hxx>
#include <BRepFill.hxx>
#include <BRepPrimAPI_MakeHalfSpace.hxx>
#include <BRepPrimAPI_MakeRevol.hxx>
#include <TopoDS_Vertex.hxx>
#include <BRepLib.hxx>
#include <BRepOffsetAPI_MakeFilling.hxx>
#include <BRepOffsetAPI_ThruSections.hxx>
#include <BRepOffsetAPI_MakeOffsetShape.hxx>
#include <BRepTools_WireExplorer.hxx>
#include <GCPnts_AbscissaPoint.hxx>
#include <GeomAPI_Interpolate.hxx>
#include <GeomAPI_ProjectPointOnSurf.hxx>
#include <GeomAdaptor_Curve.hxx>
#include <GeomConvert.hxx>
#include <GeomConvert_CompCurveToBSplineCurve.hxx>
#include <GeomLProp_SLProps.hxx>
#include <GeomLib.hxx>
#include <Geom_BSplineSurface.hxx>
#include <Geom_BoundedSurface.hxx>
#include <GeomPlate_Surface.hxx>
#include <GeomPlate_BuildPlateSurface.hxx>
#include <GeomPlate_MakeApprox.hxx>
#include <GeomPlate_PointConstraint.hxx>
#include <Geom_BSplineCurve.hxx>
#include <Geom_ConicalSurface.hxx>
#include <Geom_CylindricalSurface.hxx>
#include <Geom_RectangularTrimmedSurface.hxx>
#include <Geom2d_Line.hxx>
#include <TColgp_HArray1OfPnt.hxx>
#include <gp_Ax3.hxx>
#include <BRepAlgoAPI_Defeaturing.hxx>
#include <BRepBuilderAPI_MakePolygon.hxx>
#include <BRepBuilderAPI_MakeSolid.hxx>
#include <BRepOffsetAPI_DraftAngle.hxx>
#include <BRepOffsetAPI_MakePipeShell.hxx>
#include <BRepOffset_MakeOffset.hxx>
#include <BRepPrimAPI_MakeRevol.hxx>
#include <GC_MakeArcOfCircle.hxx>
#include <Geom_BezierCurve.hxx>
#include <Geom_TrimmedCurve.hxx>
#include <TColgp_Array1OfPnt.hxx>
#include <gp_Elips.hxx>
#include <BRepAlgoAPI_Common.hxx>
#include <BRepAlgoAPI_Cut.hxx>
#include <BRepClass_FaceClassifier.hxx>
#include <BRepClass3d_SolidClassifier.hxx>
#include <BRepExtrema_DistShapeShape.hxx>
#include <BRepAlgoAPI_Fuse.hxx>
#include <BRepAlgoAPI_Splitter.hxx>
#include <BRepBndLib.hxx>
#include <BRepBuilderAPI_MakeEdge.hxx>
#include <BRepBuilderAPI_MakeFace.hxx>
#include <BRepBuilderAPI_MakeVertex.hxx>
#include <BRepBuilderAPI_MakeWire.hxx>
#include <BRepBuilderAPI_Transform.hxx>
#include <BRepCheck_Analyzer.hxx>
#include <BRepFilletAPI_MakeChamfer.hxx>
#include <BRepFilletAPI_MakeFillet.hxx>
#include <BRepGProp.hxx>
#include <BRepLProp_SLProps.hxx>
#include <BRepMesh_IncrementalMesh.hxx>
#include <BRepOffsetAPI_MakeThickSolid.hxx>
#include <BRepOffsetAPI_MakeOffsetShape.hxx>
#include <BRepBuilderAPI_GTransform.hxx>
#include <BRepBuilderAPI_MakeSolid.hxx>
#include <gp_GTrsf.hxx>
#include <BRepPrimAPI_MakePrism.hxx>
#include <BRepTools.hxx>
#include <BRep_Builder.hxx>
#include <BRep_Tool.hxx>
#include <Bnd_Box.hxx>
#include <GCPnts_QuasiUniformDeflection.hxx>
#include <GProp_GProps.hxx>
#include <IFSelect_ReturnStatus.hxx>
#include <IMeshTools_Parameters.hxx>
#include <Interface_Static.hxx>
#include <Message.hxx>
#include <Message_Messenger.hxx>
#include <Poly_Triangulation.hxx>
#include <STEPControl_Reader.hxx>
#include <STEPControl_Writer.hxx>
#include <ShapeUpgrade_UnifySameDomain.hxx>
#include <Standard_Failure.hxx>
#include <StlAPI_Writer.hxx>
#include <TopExp.hxx>
#include <TopExp_Explorer.hxx>
#include <TopTools_IndexedDataMapOfShapeListOfShape.hxx>
#include <TopTools_IndexedMapOfShape.hxx>
#include <TopTools_ListOfShape.hxx>
#include <TopoDS.hxx>
#include <TopoDS_Compound.hxx>
#include <TopoDS_Iterator.hxx>
#include <TopoDS_Wire.hxx>
#include <gp_Pln.hxx>
#include <gp_Ax2.hxx>
#include <gp_Circ.hxx>
#include <gp_Trsf.hxx>
#include <BRepAdaptor_Surface.hxx>
#include <algorithm>
#include <cmath>
#include <functional>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
thread_local std::string last_error;
constexpr double NEAR = 1e-6;

struct Mesh {
  std::vector<float> points, normals, lines;
  std::vector<uint32_t> triangles;
  /** Per face: first triangle, triangles, flat, outward normal, offset along it. */
  std::vector<double> faces;
  /** Per edge, in the order of the lines: segments, kind (0 line, 1 circle, 2 other), center. */
  std::vector<double> edges;
};

template <class T> T guard(T failed, const std::function<T()> &run) {
  try {
    last_error.clear();
    return run();
  } catch (const Standard_Failure &e) {
    const char *text = e.GetMessageString();
    last_error = text && *text ? text : "OpenCascade could not do this";
  } catch (const std::exception &e) {
    last_error = e.what();
  } catch (...) {
    last_error = "unknown error";
  }
  return failed;
}

[[noreturn]] void fail(const char *why) { throw std::runtime_error(why); }

/** A result is kept only if it is a valid solid. */
TopoDS_Shape *keep(const TopoDS_Shape &s) {
  if (s.IsNull()) fail("the result is empty");
  if (!TopExp_Explorer(s, TopAbs_SOLID).More()) fail("nothing is left of the part");
  if (!BRepCheck_Analyzer(s, Standard_True, Standard_True).IsValid()) fail("the result is not a valid solid");
  return new TopoDS_Shape(s);
}

Bnd_Box box_of(const TopoDS_Shape &s) {
  Bnd_Box box;
  BRepBndLib::AddOptimal(s, box, Standard_False, Standard_False);
  return box;
}

/** Edges by where they are, which stays true when earlier features change. */
std::vector<TopoDS_Edge> edges_of(const TopoDS_Shape &s, int group) {
  double x0, y0, z0, x1, y1, z1;
  box_of(s).Get(x0, y0, z0, x1, y1, z1);
  TopTools_IndexedMapOfShape all;
  TopExp::MapShapes(s, TopAbs_EDGE, all);
  TopTools_IndexedDataMapOfShapeListOfShape around;
  TopExp::MapShapesAndAncestors(s, TopAbs_EDGE, TopAbs_FACE, around);
  std::vector<TopoDS_Edge> found;
  for (int i = 1; i <= all.Extent(); i++) {
    const TopoDS_Edge e = TopoDS::Edge(all(i));
    if (BRep_Tool::Degenerated(e)) continue;
    BRepAdaptor_Curve c(e);
    const double a = c.FirstParameter(), b = c.LastParameter();
    const gp_Pnt p = c.Value(a), q = c.Value(b), m = c.Value((a + b) / 2);
    const auto flat = [&](double z) {
      return std::abs(p.Z() - z) < NEAR && std::abs(q.Z() - z) < NEAR && std::abs(m.Z() - z) < NEAR;
    };
    // Where a round corner or a hole is closed on itself there is a seam, not an edge to round.
    const bool line = c.GetType() == GeomAbs_Line;
    const bool upright = line && std::abs(c.Line().Direction().Z()) > 1 - 1e-9;
    bool smooth = false;
    if (upright) {
      const TopTools_ListOfShape &faces = around.FindFromKey(e);
      smooth = faces.Extent() < 2;
      for (const TopoDS_Shape &f : faces)
        smooth = smooth || BRepAdaptor_Surface(TopoDS::Face(f)).GetType() != GeomAbs_Plane;
    }
    if (smooth) continue;
    if ((group == 0 && upright) || (group == 1 && flat(z1)) || (group == 2 && flat(z0)) || group == 3) found.push_back(e);
  }
  if (found.empty()) fail("there are no such edges on the part");
  return found;
}

TopoDS_Shape clean(const TopoDS_Shape &s) {
  ShapeUpgrade_UnifySameDomain u(s, Standard_True, Standard_True, Standard_False);
  u.Build();
  return u.Shape();
}

/** The normal of a flat face, out of the solid, and how far along it the face is. */
bool flat_face(const TopoDS_Face &f, gp_Dir &n, double &offset) {
  const BRepAdaptor_Surface surface(f);
  if (surface.GetType() != GeomAbs_Plane) return false;
  const gp_Pln plane = surface.Plane();
  n = plane.Axis().Direction();
  if (!plane.Direct()) n.Reverse();
  if (f.Orientation() == TopAbs_REVERSED) n.Reverse();
  offset = gp_Vec(plane.Location().XYZ()).Dot(gp_Vec(n));
  return true;
}

TopoDS_Shape bare_prism(const TopoDS_Wire &w, double depth) {
  return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(w, Standard_True).Face(), gp_Vec(0, 0, depth)).Shape();
}

TopoDS_Shape *prism(const TopoDS_Wire &w, double depth) {
  return keep(BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(w, Standard_True).Face(), gp_Vec(0, 0, depth)).Shape());
}

void triangulate(const TopoDS_Shape &s, double linear, double angular, IMeshTools_MeshAlgoType algorithm = IMeshTools_MeshAlgoType_Watson) {
  BRepTools::Clean(s);
  IMeshTools_Parameters how;
  how.Deflection = linear;
  how.Angle = angular;
  how.InParallel = Standard_True;
  how.MeshAlgo = algorithm;
  BRepMesh_IncrementalMesh(s, how);
}

/** For the screen. Delabella is several times faster on a face with many holes; Watson takes what it cannot. */
void triangulate_to_show(const TopoDS_Shape &s, double linear, double angular) {
  triangulate(s, linear, angular, IMeshTools_MeshAlgoType_Delabella);
  for (TopExp_Explorer x(s, TopAbs_FACE); x.More(); x.Next()) {
    TopLoc_Location at;
    if (BRep_Tool::Triangulation(TopoDS::Face(x.Current()), at).IsNull()) return triangulate(s, linear, angular);
  }
}
/** The flat face with this normal under the point; one that moved along its normal is still found. */
TopoDS_Face find_face(const TopoDS_Shape &s, const double *normal, double offset, const double *at, const char *lost) {
  // No normal: a round face, picked by a point on it as it was drawn.
  if (std::abs(normal[0]) + std::abs(normal[1]) + std::abs(normal[2]) < NEAR) {
    const TopoDS_Vertex point = BRepBuilderAPI_MakeVertex(gp_Pnt(at[0], at[1], at[2]));
    TopoDS_Face best;
    double near = 0.2;
    for (TopExp_Explorer x(s, TopAbs_FACE); x.More(); x.Next()) {
      const TopoDS_Face f = TopoDS::Face(x.Current());
      if (BRepAdaptor_Surface(f).GetType() == GeomAbs_Plane) continue;
      BRepExtrema_DistShapeShape d(point, f);
      if (d.IsDone() && d.Value() < near) near = d.Value(), best = f;
    }
    if (best.IsNull()) fail(lost);
    return best;
  }
  const gp_Dir want(normal[0], normal[1], normal[2]);
  const gp_Pnt picked(at[0], at[1], at[2]);
  TopoDS_Face found, other;
  int others = 0;
  for (TopExp_Explorer x(s, TopAbs_FACE); x.More() && found.IsNull(); x.Next()) {
    const TopoDS_Face f = TopoDS::Face(x.Current());
    gp_Dir n;
    double d;
    if (!flat_face(f, n, d) || n.Dot(want) < 1 - 1e-6) continue;
    // The point moved onto this face.
    const gp_Pnt on = picked.Translated(gp_Vec(n) * (d - gp_Vec(picked.XYZ()).Dot(gp_Vec(n))));
    BRepClass_FaceClassifier where(f, on, 1e-4);
    if (where.State() != TopAbs_IN && where.State() != TopAbs_ON) continue;
    if (std::abs(d - offset) < 1e-3) found = f;
    else other = f, others++;
  }
  if (found.IsNull() && others == 1) found = other;
  if (found.IsNull()) fail(lost);
  return found;
}

/** The edge that runs through the point. */
TopoDS_Edge edge_at(const TopoDS_Shape &s, const double *at) {
  const TopoDS_Vertex point = BRepBuilderAPI_MakeVertex(gp_Pnt(at[0], at[1], at[2]));
  TopoDS_Edge best;
  double near = 1e-2;
  for (TopExp_Explorer x(s, TopAbs_EDGE); x.More(); x.Next()) {
    const TopoDS_Edge e = TopoDS::Edge(x.Current());
    if (BRep_Tool::Degenerated(e)) continue;
    BRepExtrema_DistShapeShape d(point, e);
    if (d.IsDone() && d.Value() < near) near = d.Value(), best = e;
  }
  if (best.IsNull()) fail("a picked edge is no longer there");
  return best;
}

/** Picks as 7 numbers each: normal, offset and a point. */
TopTools_ListOfShape faces_of(const TopoDS_Shape &s, const double *faces, size_t n) {
  TopTools_ListOfShape found;
  for (size_t i = 0; i < n; i++) {
    const double *f = faces + 7 * i;
    found.Append(find_face(s, f, f[3], f + 4, "a picked face is no longer there"));
  }
  return found;
}

/** The one solid in a result, sewn shut if it came as a shell. */
TopoDS_Shape solid_of(const TopoDS_Shape &s) {
  if (s.IsNull() || TopExp_Explorer(s, TopAbs_SOLID).More()) return s;
  TopExp_Explorer shell(s, TopAbs_SHELL);
  if (!shell.More()) return s;
  return BRepBuilderAPI_MakeSolid(TopoDS::Shell(shell.Current())).Shape();
}

} // namespace

extern "C" {
const char *tc_error() { return last_error.c_str(); }
void tc_free(TopoDS_Shape *s) { delete s; }

TopoDS_Shape *tc_rect(double x, double y, double w, double h, double r, double z, double depth) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const double a = x - w / 2, b = x + w / 2, c = y - h / 2, d = y + h / 2;
    BRepBuilderAPI_MakeWire wire;
    const auto line = [&](double px, double py, double qx, double qy) {
      if (std::hypot(qx - px, qy - py) > NEAR) wire.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(px, py, z), gp_Pnt(qx, qy, z)));
    };
    const auto arc = [&](double cx, double cy, double from) {
      if (r > 0)
        wire.Add(BRepBuilderAPI_MakeEdge(gp_Circ(gp_Ax2(gp_Pnt(cx, cy, z), gp::DZ(), gp::DX()), r), from, from + M_PI / 2));
    };
    line(a + r, c, b - r, c);
    arc(b - r, c + r, -M_PI / 2);
    line(b, c + r, b, d - r);
    arc(b - r, d - r, 0);
    line(b - r, d, a + r, d);
    arc(a + r, d - r, M_PI / 2);
    line(a, d - r, a, c + r);
    arc(a + r, c + r, M_PI);
    if (!wire.IsDone()) fail("the rectangle is not closed");
    return prism(wire.Wire(), depth);
  });
}

TopoDS_Shape *tc_circle(double x, double y, double r, double z, double depth) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Circ c(gp_Ax2(gp_Pnt(x, y, z), gp::DZ(), gp::DX()), r);
    return prism(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(c)).Wire(), depth);
  });
}

/** One closed outline, drawn flat and then stood on its plane: origin, x and normal. See src/sketch.rs. */
/** The edges of one sketch curve, at height z. */
static TopoDS_Edge edge_of(int kind, const double *d, size_t count, double z) {
  const auto at = [&](int k) { return gp_Pnt(d[k], d[k + 1], z); };
  if (kind == 0) return BRepBuilderAPI_MakeEdge(at(0), at(2));
  if (kind == 1) {
    GC_MakeArcOfCircle arc(at(0), at(2), at(4));
    if (!arc.IsDone()) fail("an arc is flat");
    return BRepBuilderAPI_MakeEdge(arc.Value());
  }
  if (kind == 2) return BRepBuilderAPI_MakeEdge(gp_Circ(gp_Ax2(at(0), gp::DZ(), gp::DX()), d[2]));
  if (kind == 3) {
    double major = d[2], minor = d[3], turn = d[4];
    if (minor > major) {
      std::swap(major, minor);
      turn += M_PI / 2;
    }
    const gp_Ax2 axis(at(0), gp::DZ(), gp_Dir(std::cos(turn), std::sin(turn), 0));
    return BRepBuilderAPI_MakeEdge(gp_Elips(axis, major, minor));
  }
  TColgp_Array1OfPnt poles(1, static_cast<int>(count / 2));
  for (int k = 0; k < poles.Length(); k++) poles.SetValue(k + 1, at(2 * k));
  const Handle(Geom_BezierCurve) curve = new Geom_BezierCurve(poles);
  return BRepBuilderAPI_MakeEdge(curve);
}

/** The face without the edges that bound nothing: loose ends and bridges inside it. */
static TopoDS_Face bounded(const TopoDS_Face &face) {
  BRep_Builder build;
  const TopoDS_Face base = TopoDS::Face(face.Oriented(TopAbs_FORWARD));
  TopoDS_Face out = TopoDS::Face(base.EmptyCopied());
  for (TopoDS_Iterator w(base); w.More(); w.Next()) {
    if (w.Value().ShapeType() != TopAbs_WIRE) continue;
    TopTools_IndexedMapOfShape once, twice;
    for (TopoDS_Iterator e(w.Value()); e.More(); e.Next())
      if (!once.Contains(e.Value())) once.Add(e.Value());
      else twice.Add(e.Value());
    TopoDS_Wire wire;
    build.MakeWire(wire);
    bool any = false;
    for (TopoDS_Iterator e(w.Value()); e.More(); e.Next()) {
      const TopAbs_Orientation o = e.Value().Orientation();
      if ((o != TopAbs_FORWARD && o != TopAbs_REVERSED) || twice.Contains(e.Value())) continue;
      build.Add(wire, e.Value());
      any = true;
    }
    if (any) build.Add(out, wire.Oriented(w.Value().Orientation()));
  }
  out.Orientation(face.Orientation());
  return out;
}

/**
 * Prisms of the areas that the curves of a sketch close off, crossing or not. `at` holds points inside
 * the picked areas. With none, every area but the holes: what is inside an outline is a hole, and so on.
 */
TopoDS_Shape *tc_regions(const double *data, size_t n, const double *frame, double z, double depth, const double *at, size_t picks) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopTools_ListOfShape tools;
    Bnd_Box box;
    for (size_t i = 0; i + 2 <= n;) {
      const int kind = static_cast<int>(data[i]);
      const size_t count = static_cast<size_t>(data[i + 1]);
      const double *d = data + i + 2;
      i += 2 + count;
      if (i > n) fail("the outline is cut short");
      const TopoDS_Edge edge = edge_of(kind, d, count, z);
      BRepBndLib::Add(edge, box);
      tools.Append(edge);
    }
    if (tools.IsEmpty()) fail("no closed outline");
    // A sheet well around the drawing, cut by the curves: the piece that reaches its rim is outside.
    double x0, y0, z0, x1, y1, z1;
    box.Get(x0, y0, z0, x1, y1, z1);
    const double margin = 10 + (x1 - x0) + (y1 - y0);
    const gp_Pln plane(gp_Pnt(0, 0, z), gp::DZ());
    const TopoDS_Face sheet = BRepBuilderAPI_MakeFace(plane, x0 - margin, x1 + margin, y0 - margin, y1 + margin);
    BRepAlgoAPI_Splitter split;
    TopTools_ListOfShape arguments;
    arguments.Append(sheet);
    split.SetArguments(arguments);
    split.SetTools(tools);
    split.SetFuzzyValue(1e-4);
    split.Build();
    if (!split.IsDone()) fail("the outlines could not be worked out");
    std::vector<TopoDS_Face> faces;
    int outside = -1;
    for (TopExp_Explorer f(split.Shape(), TopAbs_FACE); f.More(); f.Next()) {
      const TopoDS_Face face = bounded(TopoDS::Face(f.Current()));
      Bnd_Box its;
      BRepBndLib::Add(face, its);
      double a, b, c, d, e, g;
      its.Get(a, b, c, d, e, g);
      if (a < x0 - margin / 2) outside = static_cast<int>(faces.size());
      faces.push_back(face);
    }
    if (outside < 0 || faces.size() < 2) fail("no closed outline");
    std::vector<int> chosen;
    if (picks == 0) {
      // How many outlines are around each face: neighbors share the count, a hole adds one.
      TopTools_IndexedDataMapOfShapeListOfShape users;
      std::vector<TopTools_IndexedMapOfShape> inner(faces.size());
      TopTools_IndexedMapOfShape all;
      for (size_t i = 0; i < faces.size(); i++) {
        all.Add(faces[i]);
        TopExp::MapShapesAndUniqueAncestors(faces[i], TopAbs_EDGE, TopAbs_FACE, users);
        const TopoDS_Wire rim = BRepTools::OuterWire(faces[i]);
        for (TopoDS_Iterator w(faces[i]); w.More(); w.Next())
          if (!w.Value().IsSame(rim)) TopExp::MapShapes(w.Value(), TopAbs_EDGE, inner[i]);
      }
      std::vector<int> around(faces.size(), -2);
      around[outside] = -1;
      std::vector<int> open{outside};
      while (!open.empty()) {
        const int i = open.back();
        open.pop_back();
        for (TopExp_Explorer e(faces[i], TopAbs_EDGE); e.More(); e.Next()) {
          if (!users.Contains(e.Current())) continue;
          for (TopTools_ListIteratorOfListOfShape other(users.FindFromKey(e.Current())); other.More(); other.Next()) {
            const int k = all.FindIndex(other.Value()) - 1;
            if (k < 0 || around[k] != -2) continue;
            const bool into = inner[i].Contains(e.Current()), out = inner[k].Contains(e.Current());
            around[k] = around[i] + (into ? 1 : 0) - (out ? 1 : 0);
            open.push_back(k);
          }
        }
      }
      for (size_t i = 0; i < faces.size(); i++)
        if (static_cast<int>(i) != outside && around[i] >= 0 && around[i] % 2 == 0) chosen.push_back(static_cast<int>(i));
    } else {
      for (size_t p = 0; p < picks; p++) {
        int found = -1;
        for (size_t i = 0; i < faces.size() && found < 0; i++) {
          if (static_cast<int>(i) == outside) continue;
          BRepClass_FaceClassifier inside(faces[i], gp_Pnt(at[2 * p], at[2 * p + 1], z), 1e-7);
          if (inside.State() == TopAbs_IN) found = static_cast<int>(i);
        }
        if (found < 0) fail("a picked region is no longer there");
        if (std::find(chosen.begin(), chosen.end(), found) == chosen.end()) chosen.push_back(found);
      }
    }
    TopoDS_Shape shape;
    for (const int i : chosen) {
      const TopoDS_Shape next = BRepPrimAPI_MakePrism(faces[i], gp_Vec(0, 0, depth)).Shape();
      if (shape.IsNull()) {
        shape = next;
        continue;
      }
      BRepAlgoAPI_Fuse op(shape, next);
      if (!op.IsDone()) fail("the regions could not be joined");
      shape = clean(op.Shape());
    }
    if (shape.IsNull()) fail("no closed outline");
    const gp_Vec o(frame[0], frame[1], frame[2]), x(frame[3], frame[4], frame[5]), up(frame[6], frame[7], frame[8]);
    const gp_Vec y = up.Crossed(x);
    gp_Trsf t;
    t.SetValues(x.X(), y.X(), up.X(), o.X(), x.Y(), y.Y(), up.Y(), o.Y(), x.Z(), y.Z(), up.Z(), o.Z());
    return keep(BRepBuilderAPI_Transform(shape, t, Standard_True).Shape());
  });
}

/** 0 joins, 1 cuts b from a, 2 keeps what they share. */
TopoDS_Shape *tc_boolean(const TopoDS_Shape *a, const TopoDS_Shape *b, int how) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    if (how == 1) {
      BRepAlgoAPI_Cut op(*a, *b);
      if (!op.IsDone()) fail("the cut failed");
      return keep(clean(op.Shape()));
    }
    if (how == 2) {
      BRepAlgoAPI_Common op(*a, *b);
      if (!op.IsDone()) fail("the shapes could not be intersected");
      return keep(clean(op.Shape()));
    }
    BRepAlgoAPI_Fuse op(*a, *b);
    if (!op.IsDone()) fail("the shapes could not be joined");
    return keep(clean(op.Shape()));
  });
}

/**
 * Cuts many round holes at once, which is far faster than one by one. `holes` is x, y, radius for each.
 * They must not overlap. Fails unless every hole is seen to take material away.
 */
TopoDS_Shape *tc_drill(const TopoDS_Shape *s, const double *holes, size_t n, double z, double depth) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopTools_ListOfShape part, drills;
    part.Append(*s);
    std::vector<TopoDS_Face> walls;
    for (size_t i = 0; i < n; i++) {
      const gp_Circ c(gp_Ax2(gp_Pnt(holes[3 * i], holes[3 * i + 1], z), gp::DZ(), gp::DX()), holes[3 * i + 2]);
      const TopoDS_Shape drill = bare_prism(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(c)).Wire(), depth);
      drills.Append(drill);
      for (TopExp_Explorer f(drill, TopAbs_FACE); f.More(); f.Next())
        if (BRepAdaptor_Surface(TopoDS::Face(f.Current())).GetType() != GeomAbs_Plane) walls.push_back(TopoDS::Face(f.Current()));
    }
    BRepAlgoAPI_Cut op;
    op.SetArguments(part);
    op.SetTools(drills);
    op.SetRunParallel(Standard_True);
    op.Build();
    if (!op.IsDone()) fail("the cut failed");
    TopTools_IndexedMapOfShape left;
    TopExp::MapShapes(op.Shape(), TopAbs_FACE, left);
    for (const TopoDS_Face &wall : walls) {
      bool cut = false;
      for (TopTools_ListIteratorOfListOfShape piece(op.Modified(wall)); piece.More(); piece.Next())
        cut = cut || left.Contains(piece.Value());
      if (!cut) fail("a hole does not touch the part");
    }
    return keep(clean(op.Shape()));
  });
}

/** The shortest way from a to b; 0 when they touch. */
bool tc_distance(const TopoDS_Shape *a, const TopoDS_Shape *b, double *out) {
  return guard<bool>(false, [&] {
    BRepExtrema_DistShapeShape d(*a, *b);
    if (!d.IsDone()) fail("the distance could not be measured");
    *out = d.Value();
    return true;
  });
}

/** A flat face of s, picked by its normal, offset and a point on it. */
TopoDS_Shape *tc_face_prism(const TopoDS_Shape *s, const double *normal, double offset, const double *at, double from, double depth) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const TopoDS_Face found = find_face(*s, normal, offset, at, "the face it was pulled from is no longer there");
    gp_Dir n;
    double d;
    flat_face(found, n, d);
    gp_Trsf t;
    t.SetTranslation(gp_Vec(n) * from);
    const TopoDS_Shape moved = BRepBuilderAPI_Transform(found, t, Standard_True).Shape();
    return keep(BRepPrimAPI_MakePrism(moved, gp_Vec(n) * depth).Shape());
  });
}

/** The group of edges, or else those nearest the picked points and those around the picked faces.
 *  A point is 3 numbers; a face is 7: its normal, offset and a point on it. */
TopoDS_Shape *tc_round(const TopoDS_Shape *s, int group, double size, bool chamfer, const double *points, size_t n_points,
                       const double *faces, size_t n_faces) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopTools_IndexedMapOfShape picked;
    for (size_t i = 0; i < n_points; i++) picked.Add(edge_at(*s, points + 3 * i));
    for (size_t i = 0; i < n_faces; i++) {
      const double *f = faces + 7 * i;
      const TopoDS_Face face = find_face(*s, f, f[3], f + 4, "a picked face is no longer there");
      for (TopExp_Explorer e(face, TopAbs_EDGE); e.More(); e.Next())
        if (!BRep_Tool::Degenerated(TopoDS::Edge(e.Current()))) picked.Add(e.Current());
    }
    std::vector<TopoDS_Edge> edges;
    for (int i = 1; i <= picked.Extent(); i++) edges.push_back(TopoDS::Edge(picked(i)));
    if (n_points + n_faces == 0)
      for (const auto &e : edges_of(*s, group)) edges.push_back(e);
    if (chamfer) {
      BRepFilletAPI_MakeChamfer op(*s);
      for (const auto &e : edges) op.Add(size, e);
      op.Build();
      if (!op.IsDone()) fail("the chamfer does not fit on these edges");
      return keep(op.Shape());
    }
    BRepFilletAPI_MakeFillet op(*s);
    for (const auto &e : edges) op.Add(size, e);
    op.Build();
    if (!op.IsDone()) fail("the fillet does not fit on these edges");
    return keep(op.Shape());
  });
}

/** Opens the picked faces, or else the flat ones at the top or bottom. */
TopoDS_Shape *tc_shell(const TopoDS_Shape *s, bool open_top, double thickness, const double *faces, size_t n_faces,
                       bool outward, bool closed) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopTools_ListOfShape open;
    for (size_t i = 0; i < n_faces; i++) {
      const double *f = faces + 7 * i;
      open.Append(find_face(*s, f, f[3], f + 4, "a picked face is no longer there"));
    }
    if (closed && n_faces == 0) {
      BRepOffsetAPI_MakeOffsetShape grown;
      grown.PerformByJoin(*s, outward ? thickness : -thickness, 1e-5, BRepOffset_Skin, Standard_False, Standard_False, GeomAbs_Intersection);
      if (!grown.IsDone()) fail("the walls do not fit inside the part");
      TopoDS_Shape other = solid_of(grown.Shape());
      GProp_GProps props;
      BRepGProp::VolumeProperties(other, props);
      if (props.Mass() < 0) other.Reverse();
      BRepAlgoAPI_Cut op(outward ? other : *s, outward ? *s : other);
      if (!op.IsDone()) fail("the walls do not fit inside the part");
      return keep(op.Shape());
    }
    if (n_faces == 0) {
      double x0, y0, z0, x1, y1, z1;
      box_of(*s).Get(x0, y0, z0, x1, y1, z1);
      for (TopExp_Explorer f(*s, TopAbs_FACE); f.More(); f.Next()) {
        BRepAdaptor_Surface face(TopoDS::Face(f.Current()));
        if (face.GetType() != GeomAbs_Plane) continue;
        const gp_Pln plane = face.Plane();
        if (std::abs(std::abs(plane.Axis().Direction().Z()) - 1) < 1e-9 && std::abs(plane.Location().Z() - (open_top ? z1 : z0)) < NEAR)
          open.Append(f.Current());
      }
    }
    if (open.IsEmpty()) fail("there is no flat face to open");
    BRepOffsetAPI_MakeThickSolid op;
    op.MakeThickSolidByJoin(*s, open, outward ? thickness : -thickness, 1e-5, BRepOffset_Skin, Standard_False, Standard_False,
                            outward ? GeomAbs_Intersection : GeomAbs_Arc);
    op.Build();
    if (!op.IsDone()) fail("the walls do not fit inside the part");
    return keep(op.Shape());
  });
}

/** A profile of (radius, height) pairs turned around the axis from `origin` along `way`. */
TopoDS_Shape *tc_revolve(const double *profile, size_t n, const double *origin, const double *way) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Pnt o(origin[0], origin[1], origin[2]);
    const gp_Dir z(way[0], way[1], way[2]);
    const gp_Ax2 frame(o, z);
    const gp_Dir x = frame.XDirection();
    BRepBuilderAPI_MakePolygon outline;
    for (size_t i = 0; i < n; i++)
      outline.Add(o.Translated(gp_Vec(x) * profile[2 * i] + gp_Vec(z) * profile[2 * i + 1]));
    outline.Close();
    const TopoDS_Face face = BRepBuilderAPI_MakeFace(outline.Wire(), Standard_True).Face();
    return keep(BRepPrimAPI_MakeRevol(face, gp_Ax1(o, z)).Shape());
  });
}

/**
 * A threaded rod from `origin` along `way`: its surface runs between the radii `inner` and `outer`.
 * Its cross section is the same all along, turned with the height, so it is that section swept
 * along the axis while a helix turns it. Flats of an eighth and a quarter of the pitch, as in ISO.
 */
TopoDS_Shape *tc_screw(const double *origin, const double *way, double inner, double outer, double pitch, double length) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    if (!(inner > 0 && outer > inner && pitch > 0 && length > 0)) fail("the thread does not fit");
    if (length / pitch > 100) fail("the thread has too many turns");
    const gp_Ax2 frame(gp_Pnt(origin[0], origin[1], origin[2]), gp_Dir(way[0], way[1], way[2]));
    const gp_Vec x(frame.XDirection()), y(frame.YDirection()), z(frame.Direction());
    const gp_Pnt o = frame.Location();
    // The radius at a part `t` of a turn.
    const auto radius = [&](double t) {
      if (t < 0.3125) return inner + (outer - inner) * t / 0.3125;
      if (t < 0.4375) return outer;
      if (t < 0.75) return outer - (outer - inner) * (t - 0.4375) / 0.3125;
      return inner;
    };
    BRepBuilderAPI_MakeWire section;
    const double cuts[] = {0, 0.3125, 0.4375, 0.75, 1};
    for (int i = 0; i < 4; i++) {
      const int n = 12;
      Handle(TColgp_HArray1OfPnt) points = new TColgp_HArray1OfPnt(1, n + 1);
      for (int k = 0; k <= n; k++) {
        const double t = cuts[i] + (cuts[i + 1] - cuts[i]) * k / n, a = 2 * M_PI * t;
        const double r = radius(t == 1 ? 0 : t);
        points->SetValue(k + 1, o.Translated(x * (r * std::cos(a)) + y * (r * std::sin(a))));
      }
      GeomAPI_Interpolate curve(points, Standard_False, 1e-9);
      curve.Perform();
      if (!curve.IsDone()) fail("the thread could not be made");
      section.Add(BRepBuilderAPI_MakeEdge(curve.Curve()).Edge());
    }
    const TopoDS_Wire spine = BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(o, o.Translated(z * length)).Edge()).Wire();
    const Handle(Geom_CylindricalSurface) on = new Geom_CylindricalSurface(gp_Ax3(frame), outer * 2);
    const Handle(Geom2d_Line) line = new Geom2d_Line(gp_Pnt2d(0, 0), gp_Dir2d(2 * M_PI, pitch));
    const TopoDS_Edge helix = BRepBuilderAPI_MakeEdge(line, on, 0.0, length / pitch * std::hypot(2 * M_PI, pitch));
    BRepLib::BuildCurves3d(helix, 1e-7, GeomAbs_C2, 14, 2000);
    BRepOffsetAPI_MakePipeShell sweep(spine);
    sweep.SetMode(BRepBuilderAPI_MakeWire(helix).Wire(), Standard_False);
    sweep.Add(section.Wire());
    sweep.SetTolerance(1e-6, 1e-6, 1e-5);
    sweep.SetMaxSegments(1000);
    sweep.Build();
    if (!sweep.IsDone() || !sweep.MakeSolid()) fail("the thread could not be made");
    TopoDS_Shape rod = sweep.Shape();
    GProp_GProps props;
    BRepGProp::VolumeProperties(rod, props);
    if (props.Mass() < 0) rod.Reverse();
    return keep(rod);
  });
}

/** A round face: a point of its axis at one end, the way to the other, radius, length, and 1 if it is a shaft. */
bool tc_cylinder(const TopoDS_Shape *s, const double *pick, double *out) {
  return guard<bool>(false, [&] {
    const TopoDS_Face f = find_face(*s, pick, pick[3], pick + 4, "the picked face is no longer there");
    const BRepAdaptor_Surface surface(f);
    if (surface.GetType() != GeomAbs_Cylinder) fail("pick a round face");
    const gp_Cylinder c = surface.Cylinder();
    const gp_Ax1 axis = c.Axis();
    const double from = surface.FirstVParameter(), to = surface.LastVParameter();
    const gp_Pnt base = axis.Location().Translated(gp_Vec(axis.Direction()) * from);
    for (int k = 0; k < 3; k++) out[k] = base.Coord(k + 1), out[3 + k] = axis.Direction().Coord(k + 1);
    out[6] = c.Radius();
    out[7] = to - from;
    // Its normal points away from the axis on a shaft, toward it in a hole.
    const bool direct = c.Position().Direct();
    out[8] = (f.Orientation() == TopAbs_REVERSED) == direct ? 0 : 1;
    return true;
  });
}

bool tc_inside(const TopoDS_Shape *s, const double *at, bool *out) {
  return guard<bool>(false, [&] {
    BRepClass3d_SolidClassifier where(*s, gp_Pnt(at[0], at[1], at[2]), 1e-7);
    *out = where.State() == TopAbs_IN;
    return true;
  });
}

/** What `tool` shares with the part, only the piece nearest `at`: for "up to next". */
TopoDS_Shape *tc_nearest(const TopoDS_Shape *part, const TopoDS_Shape *tool, const double *at) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    BRepAlgoAPI_Common both(*part, *tool);
    if (!both.IsDone()) fail("the hole could not be worked out");
    const TopoDS_Vertex point = BRepBuilderAPI_MakeVertex(gp_Pnt(at[0], at[1], at[2]));
    TopoDS_Shape best;
    double near = 1e100;
    for (TopExp_Explorer x(both.Shape(), TopAbs_SOLID); x.More(); x.Next())
      for (TopExp_Explorer f(x.Current(), TopAbs_FACE); f.More(); f.Next()) {
        BRepExtrema_DistShapeShape d(point, f.Current());
        if (d.IsDone() && d.Value() < near) near = d.Value(), best = x.Current();
      }
    if (best.IsNull()) fail("the hole does not touch the part");
    return keep(best);
  });
}

/** A round blend along the edges that the two sets of faces share. */
TopoDS_Shape *tc_blend(const TopoDS_Shape *s, const double *a, size_t na, const double *b, size_t nb, double radius) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopTools_IndexedMapOfShape first;
    for (const TopoDS_Shape &f : faces_of(*s, a, na)) TopExp::MapShapes(f, TopAbs_EDGE, first);
    TopTools_IndexedMapOfShape shared;
    for (const TopoDS_Shape &f : faces_of(*s, b, nb))
      for (TopExp_Explorer e(f, TopAbs_EDGE); e.More(); e.Next())
        if (first.Contains(e.Current()) && !BRep_Tool::Degenerated(TopoDS::Edge(e.Current()))) shared.Add(e.Current());
    if (shared.IsEmpty()) fail("the two sets of faces do not meet");
    BRepFilletAPI_MakeFillet op(*s);
    for (int i = 1; i <= shared.Extent(); i++) op.Add(radius, TopoDS::Edge(shared(i)));
    op.Build();
    if (!op.IsDone()) fail("the blend does not fit between these faces");
    return keep(op.Shape());
  });
}

/** Tilts the faces by `angle` radians around where they cross the neutral plane. */
TopoDS_Shape *tc_draft(const TopoDS_Shape *s, const double *neutral, const double *faces, size_t n, double angle) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const TopoDS_Face base = find_face(*s, neutral, neutral[3], neutral + 4, "the neutral face is no longer there");
    gp_Dir up;
    double offset;
    if (!flat_face(base, up, offset)) fail("the neutral face must be flat");
    const gp_Pln plane(gp_Pnt(up.XYZ() * offset), up);
    BRepOffsetAPI_DraftAngle op(*s);
    for (const TopoDS_Shape &f : faces_of(*s, faces, n)) {
      // Pulled away from the neutral face, into the part.
      op.Add(TopoDS::Face(f), up.Reversed(), angle, plane);
      if (!op.AddDone()) fail("this face cannot be drafted from that plane");
    }
    op.Build();
    if (!op.IsDone()) fail("the draft does not fit");
    return keep(op.Shape());
  });
}

/** Moves faces along their normals; the faces around them follow. */
TopoDS_Shape *tc_offset_faces(const TopoDS_Shape *s, const double *faces, size_t n, double distance) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    BRepOffset_MakeOffset op;
    op.Initialize(*s, 0, 1e-6, BRepOffset_Skin, Standard_True, Standard_False, GeomAbs_Intersection);
    for (const TopoDS_Shape &f : faces_of(*s, faces, n)) op.SetOffsetOnFace(TopoDS::Face(f), distance);
    op.MakeOffsetShape();
    if (!op.IsDone()) fail("the face cannot move that far");
    return keep(solid_of(op.Shape()));
  });
}

/** Takes the faces away and closes the gap by extending their neighbors. */
TopoDS_Shape *tc_defeature(const TopoDS_Shape *s, const double *faces, size_t n) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const TopTools_ListOfShape gone = faces_of(*s, faces, n);
    BRepAlgoAPI_Defeaturing op;
    op.SetShape(*s);
    op.AddFacesToRemove(gone);
    op.Build();
    if (!op.IsDone() || op.HasWarnings()) fail("these faces cannot be removed: their neighbors do not close the gap");
    return keep(clean(op.Shape()));
  });
}

/** Rounds the edge nearest the point, however far: where a removed fillet was. */
TopoDS_Shape *tc_refillet(const TopoDS_Shape *s, const double *at, double radius) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const TopoDS_Vertex point = BRepBuilderAPI_MakeVertex(gp_Pnt(at[0], at[1], at[2]));
    TopoDS_Edge best;
    double near = 1e100;
    for (TopExp_Explorer x(*s, TopAbs_EDGE); x.More(); x.Next()) {
      const TopoDS_Edge e = TopoDS::Edge(x.Current());
      if (BRep_Tool::Degenerated(e)) continue;
      BRepExtrema_DistShapeShape d(point, e);
      if (d.IsDone() && d.Value() < near) near = d.Value(), best = e;
    }
    if (best.IsNull()) fail("there is no edge to round");
    BRepFilletAPI_MakeFillet op(*s);
    op.Add(radius, best);
    op.Build();
    if (!op.IsDone()) fail("the fillet does not fit on this edge");
    return keep(op.Shape());
  });
}

TopoDS_Shape *tc_move(const TopoDS_Shape *s, double x, double y, double z) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    gp_Trsf t;
    t.SetTranslation(gp_Vec(x, y, z));
    return keep(BRepBuilderAPI_Transform(*s, t, Standard_True).Shape());
  });
}

/** m is three rows of a 4x4 matrix. */
TopoDS_Shape *tc_transform(const TopoDS_Shape *s, const double *m) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    // A turn, a shift or a mirror keeps lines lines and circles circles; an uneven scale does not.
    bool even = true;
    for (int a = 0; a < 3; a++)
      for (int b = a; b < 3; b++) {
        double dot = 0, first = 0;
        for (int r = 0; r < 3; r++) dot += m[r * 4 + a] * m[r * 4 + b], first += m[r * 4] * m[r * 4];
        if (std::abs(dot - (a == b ? first : 0)) > 1e-9) even = false;
      }
    if (even) {
      gp_Trsf t;
      t.SetValues(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11]);
      return keep(BRepBuilderAPI_Transform(*s, t, Standard_True).Shape());
    }
    gp_GTrsf g;
    for (int r = 1; r <= 3; r++)
      for (int c = 1; c <= 4; c++) g.SetValue(r, c, m[(r - 1) * 4 + c - 1]);
    return keep(BRepBuilderAPI_GTransform(*s, g, Standard_True).Shape());
  });
}

/** What is on one side of the plane: the side the normal points to, or the other. */
TopoDS_Shape *tc_half(const TopoDS_Shape *s, const double *normal, double offset, bool front) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Dir n(normal[0], normal[1], normal[2]);
    double x0, y0, z0, x1, y1, z1;
    box_of(*s).Get(x0, y0, z0, x1, y1, z1);
    const double far = 10 + std::abs(offset) +
                       2 * std::max({std::abs(x0), std::abs(y0), std::abs(z0), std::abs(x1), std::abs(y1), std::abs(z1)});
    const gp_Pln plane(gp_Pnt(gp_Vec(n).Multiplied(offset).XYZ()), n);
    const TopoDS_Face face = BRepBuilderAPI_MakeFace(plane, -far, far, -far, far);
    const TopoDS_Shape side = BRepPrimAPI_MakePrism(face, gp_Vec(n) * (front ? far : -far)).Shape();
    BRepAlgoAPI_Common op(*s, side);
    if (!op.IsDone()) fail("the part could not be split");
    if (!TopExp_Explorer(op.Shape(), TopAbs_SOLID).More()) fail("there is nothing on that side of the plane");
    return keep(clean(op.Shape()));
  });
}

/** Grown by d on every side, for clearance. */
TopoDS_Shape *tc_grow(const TopoDS_Shape *s, double d) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopoDS_Shape all;
    for (TopExp_Explorer x(*s, TopAbs_SOLID); x.More(); x.Next()) {
      BRepOffsetAPI_MakeOffsetShape op;
      op.PerformByJoin(x.Current(), d, 1e-4);
      if (!op.IsDone()) fail("the clearance does not fit this shape");
      TopExp_Explorer shell(op.Shape(), TopAbs_SHELL);
      if (!shell.More()) fail("the clearance does not fit this shape");
      TopoDS_Solid solid = BRepBuilderAPI_MakeSolid(TopoDS::Shell(shell.Current())).Solid();
      GProp_GProps props;
      BRepGProp::VolumeProperties(solid, props);
      if (props.Mass() < 0) solid.Reverse();
      if (all.IsNull()) all = solid;
      else all = BRepAlgoAPI_Fuse(all, solid).Shape();
    }
    return keep(all);
  });
}

/** `exact` integrates until the error is below 1e-10. */
bool tc_volume(const TopoDS_Shape *s, bool exact, double *out) {
  return guard<bool>(false, [&] {
    GProp_GProps props;
    // Gauss-Kronrod: as close as the adaptive Gauss one, many times faster.
    if (exact) BRepGProp::VolumePropertiesGK(*s, props, 1e-10);
    else BRepGProp::VolumeProperties(*s, props);
    *out = props.Mass();
    return true;
  });
}

bool tc_bounds(const TopoDS_Shape *s, double *out) {
  return guard<bool>(false, [&] {
    box_of(*s).Get(out[0], out[1], out[2], out[3], out[4], out[5]);
    return true;
  });
}

Mesh *tc_mesh(const TopoDS_Shape *s, double linear, double angular) {
  return guard<Mesh *>(nullptr, [&] {
    triangulate_to_show(*s, linear, angular);
    auto m = std::make_unique<Mesh>();
    for (TopExp_Explorer x(*s, TopAbs_FACE); x.More(); x.Next()) {
      const TopoDS_Face f = TopoDS::Face(x.Current());
      TopLoc_Location at;
      const Handle(Poly_Triangulation) t = BRep_Tool::Triangulation(f, at);
      if (t.IsNull()) fail("a face could not be drawn");
      const BRepAdaptor_Surface surface(f);
      const bool flip = f.Orientation() == TopAbs_REVERSED;
      const uint32_t first = m->points.size() / 3;
      gp_Dir out;
      double offset = 0;
      const bool flat = flat_face(f, out, offset);
      for (double v : {double(m->triangles.size() / 3), double(t->NbTriangles()), flat ? 1.0 : 0.0, flat ? out.X() : 0.0,
                       flat ? out.Y() : 0.0, flat ? out.Z() : 0.0, offset})
        m->faces.push_back(v);
      for (int i = 1; i <= t->NbNodes(); i++) {
        const gp_Pnt p = t->Node(i).Transformed(at);
        // From the true surface, so that round faces look round.
        const gp_Pnt2d uv = t->UVNode(i);
        BRepLProp_SLProps props(surface, uv.X(), uv.Y(), 1, 1e-9);
        gp_Dir n = props.IsNormalDefined() ? props.Normal() : gp::DZ();
        if (flip) n.Reverse();
        for (double v : {p.X(), p.Y(), p.Z()}) m->points.push_back(v);
        for (double v : {n.X(), n.Y(), n.Z()}) m->normals.push_back(v);
      }
      for (int i = 1; i <= t->NbTriangles(); i++) {
        int a, b, c;
        t->Triangle(i).Get(a, b, c);
        if (flip) std::swap(b, c);
        for (int v : {a, b, c}) m->triangles.push_back(first + v - 1);
      }
    }
    TopTools_IndexedDataMapOfShapeListOfShape edges;
    TopExp::MapShapesAndAncestors(*s, TopAbs_EDGE, TopAbs_FACE, edges);
    for (int i = 1; i <= edges.Extent(); i++) {
      const TopoDS_Edge e = TopoDS::Edge(edges.FindKey(i));
      // Where a round face closes on itself there is a seam, which is not an edge of the part.
      if (BRep_Tool::Degenerated(e) || (!edges(i).IsEmpty() && BRep_Tool::IsClosed(e, TopoDS::Face(edges(i).First())))) continue;
      BRepAdaptor_Curve c(e);
      GCPnts_QuasiUniformDeflection d(c, linear);
      if (!d.IsDone()) continue;
      const bool circle = c.GetType() == GeomAbs_Circle;
      const gp_Pnt center = circle ? c.Circle().Location() : gp_Pnt();
      for (double v : {double(std::max(0, d.NbPoints() - 1)), c.GetType() == GeomAbs_Line ? 0.0 : circle ? 1.0 : 2.0, center.X(),
                       center.Y(), center.Z()})
        m->edges.push_back(v);
      for (int k = 1; k < d.NbPoints(); k++)
        for (const gp_Pnt &p : {d.Value(k), d.Value(k + 1)})
          for (double v : {p.X(), p.Y(), p.Z()}) m->lines.push_back(v);
    }
    return m.release();
  });
}
void tc_mesh_free(Mesh *m) { delete m; }
const float *tc_mesh_points(const Mesh *m, size_t *n) { return *n = m->points.size(), m->points.data(); }
const float *tc_mesh_normals(const Mesh *m, size_t *n) { return *n = m->normals.size(), m->normals.data(); }
const float *tc_mesh_lines(const Mesh *m, size_t *n) { return *n = m->lines.size(), m->lines.data(); }
const double *tc_mesh_faces(const Mesh *m, size_t *n) { return *n = m->faces.size(), m->faces.data(); }
const double *tc_mesh_edges(const Mesh *m, size_t *n) { return *n = m->edges.size(), m->edges.data(); }
const uint32_t *tc_mesh_triangles(const Mesh *m, size_t *n) { return *n = m->triangles.size(), m->triangles.data(); }

bool tc_write_step(const TopoDS_Shape *const *shapes, size_t n, const char *path) {
  return guard<bool>(false, [&] {
    // It prints statistics otherwise.
    Message::DefaultMessenger()->ChangePrinters().Clear();
    STEPControl_Writer w;
    Interface_Static::SetCVal("write.step.unit", "MM");
    for (size_t i = 0; i < n; i++)
      if (w.Transfer(*shapes[i], STEPControl_AsIs) != IFSelect_RetDone) fail("a part could not be written as STEP");
    if (w.Write(path) != IFSelect_RetDone) fail("the STEP file could not be written");
    return true;
  });
}

TopoDS_Shape *tc_read_step(const char *path) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    STEPControl_Reader r;
    if (r.ReadFile(path) != IFSelect_RetDone) fail("the STEP file could not be read");
    r.TransferRoots();
    return keep(r.OneShape());
  });
}

bool tc_write_stl(const TopoDS_Shape *s, const char *path, double linear) {
  return guard<bool>(false, [&] {
    triangulate(*s, linear, 0.1);
    StlAPI_Writer w;
    w.ASCIIMode() = Standard_False;
    if (!w.Write(*s, path)) fail("the STL file could not be written");
    return true;
  });
}
}

#include "geo.inc"
