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
#include <BOPAlgo_MakerVolume.hxx>
#include <BRepAdaptor_CompCurve.hxx>
#include <BRepBuilderAPI_MakeSolid.hxx>
#include <BRepBuilderAPI_Sewing.hxx>
#include <BRepClass3d_SolidClassifier.hxx>
#include <BRepOffsetAPI_DraftAngle.hxx>
#include <BRepOffsetAPI_MakeOffset.hxx>
#include <BRepOffsetAPI_MakePipeShell.hxx>
#include <BRepOffsetAPI_ThruSections.hxx>
#include <BRepPrimAPI_MakeHalfSpace.hxx>
#include <BRepPrimAPI_MakeRevol.hxx>
#include <BRepTools_WireExplorer.hxx>
#include <GCPnts_AbscissaPoint.hxx>
#include <GeomConvert.hxx>
#include <GeomConvert_CompCurveToBSplineCurve.hxx>
#include <GeomFill_Profiler.hxx>
#include <Geom_BSplineCurve.hxx>
#include <Geom_BSplineSurface.hxx>
#include <Law_Linear.hxx>
#include <ShapeAnalysis_FreeBounds.hxx>
#include <ShapeFix_Solid.hxx>
#include <TopTools_HSequenceOfShape.hxx>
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
#include <csetjmp>
#include <csignal>
#include <functional>
#include <memory>
#include <mutex>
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

/* OpenCascade can also crash on a shape, not only throw. Inside guard() that comes back here as an error;
   what the call had allocated is lost. Threads that OpenCascade starts itself are not covered. */
thread_local sigjmp_buf *landing = nullptr;
constexpr int CRASHES[] = {SIGSEGV, SIGBUS, SIGFPE};
struct sigaction before[std::size(CRASHES)];

void crashed(int signal, siginfo_t *info, void *context) {
  if (landing) siglongjmp(*landing, 1);
  // Not ours: left to whoever was there before.
  for (size_t i = 0; i < std::size(CRASHES); i++) {
    if (CRASHES[i] != signal) continue;
    const struct sigaction &old = before[i];
    if (old.sa_flags & SA_SIGINFO) old.sa_sigaction(signal, info, context);
    else if (old.sa_handler == SIG_DFL) sigaction(signal, &old, nullptr); // Happens again on return.
    else if (old.sa_handler != SIG_IGN) old.sa_handler(signal);
  }
}

void catch_crashes() {
  static std::once_flag once;
  std::call_once(once, [] {
    for (size_t i = 0; i < std::size(CRASHES); i++) {
      struct sigaction ours = {};
      ours.sa_sigaction = crashed;
      // Its own stack, where the thread has one, so that running out of stack is caught too.
      ours.sa_flags = SA_SIGINFO | SA_ONSTACK;
      sigemptyset(&ours.sa_mask);
      sigaction(CRASHES[i], &ours, &before[i]);
    }
  });
}

struct Landing {
  sigjmp_buf *outer = landing;
  ~Landing() { landing = outer; }
};

template <class T> T guard(T failed, const std::function<T()> &run) {
  catch_crashes();
  const Landing restored;
  sigjmp_buf here;
  if (sigsetjmp(here, 1)) {
    last_error = "OpenCascade crashed on this shape";
    return failed;
  }
  landing = &here;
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

/** Uses up the stack. */
static int sink(int depth) {
  volatile char frame[4096];
  frame[0] = static_cast<char>(depth);
  return depth == 0 ? 0 : sink(depth - 1) + frame[0];
}

/** Crashes on purpose, for the test of guard(): a bad address, or running out of stack. */
bool tc_crash(bool deep) {
  return guard<bool>(false, [deep] {
    if (deep) return sink(1 << 30) > 0;
    volatile int *nowhere = nullptr;
    *nowhere = 1;
    return true;
  });
}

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
    double major = d[2], minor = d[3], turn = d[4], shift = 0;
    if (minor > major) {
      std::swap(major, minor);
      turn += M_PI / 2;
      shift = M_PI / 2;
    }
    const gp_Ax2 axis(at(0), gp::DZ(), gp_Dir(std::cos(turn), std::sin(turn), 0));
    const gp_Elips ellipse(axis, major, minor);
    if (count < 7) return BRepBuilderAPI_MakeEdge(ellipse);
    // An arc of it: the parameters are counted from the longer radius.
    return BRepBuilderAPI_MakeEdge(ellipse, d[5] - shift, d[6] - shift);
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

/** The edges of a sketch, drawn flat at height z. */
static TopTools_ListOfShape sketch_edges(const double *data, size_t n, double z, Bnd_Box &box) {
  TopTools_ListOfShape tools;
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
  return tools;
}

/** From the flat drawing to its plane: origin, x and normal. */
static TopoDS_Shape stood(const TopoDS_Shape &shape, const double *frame) {
  const gp_Vec o(frame[0], frame[1], frame[2]), x(frame[3], frame[4], frame[5]), up(frame[6], frame[7], frame[8]);
  const gp_Vec y = up.Crossed(x);
  gp_Trsf t;
  t.SetValues(x.X(), y.X(), up.X(), o.X(), x.Y(), y.Y(), up.Y(), o.Y(), x.Z(), y.Z(), up.Z(), o.Z());
  return BRepBuilderAPI_Transform(shape, t, Standard_True).Shape();
}

/**
 * The areas that the curves of a sketch close off, crossing or not. `at` holds points inside the
 * picked areas. With none, every area but the holes: what is inside an outline is a hole, and so on.
 */
static std::vector<TopoDS_Face> areas(const double *data, size_t n, double z, const double *at, size_t picks) {
    Bnd_Box box;
    const TopTools_ListOfShape tools = sketch_edges(data, n, z, box);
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
    std::vector<TopoDS_Face> out;
    for (const int i : chosen) out.push_back(faces[i]);
    if (out.empty()) fail("no closed outline");
    return out;
}

/** Prisms of the picked areas of a sketch, joined, on its plane. */
TopoDS_Shape *tc_regions(const double *data, size_t n, const double *frame, double z, double depth, const double *at, size_t picks) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopoDS_Shape shape;
    for (const TopoDS_Face &face : areas(data, n, z, at, picks)) {
      const TopoDS_Shape next = BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, depth)).Shape();
      if (shape.IsNull()) {
        shape = next;
        continue;
      }
      BRepAlgoAPI_Fuse op(shape, next);
      if (!op.IsDone()) fail("the regions could not be joined");
      shape = clean(op.Shape());
    }
    return keep(stood(shape, frame));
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
    // Not in parallel: a crash on another thread could not be caught.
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

/* ---- Profiles: the faces or curves that extrude, revolve, sweep and loft start from. ---- */

static TopoDS_Compound compound(const std::vector<TopoDS_Shape> &shapes) {
  BRep_Builder build;
  TopoDS_Compound c;
  build.MakeCompound(c);
  for (const auto &s : shapes) build.Add(c, s);
  return c;
}

/** Solids if it was made from faces, surfaces if from curves. */
static TopoDS_Shape *kept(const TopoDS_Shape &s) {
  if (TopExp_Explorer(s, TopAbs_SOLID).More()) return keep(s);
  if (s.IsNull() || !TopExp_Explorer(s, TopAbs_FACE).More()) fail("the result is empty");
  if (!BRepCheck_Analyzer(s).IsValid()) fail("the result is not a valid surface");
  return new TopoDS_Shape(s);
}

static std::vector<TopoDS_Shape> parts_of(const TopoDS_Shape &s, TopAbs_ShapeEnum type) {
  std::vector<TopoDS_Shape> out;
  for (TopExp_Explorer x(s, type); x.More(); x.Next()) out.push_back(x.Current());
  return out;
}

static TopoDS_Shape fused(const TopoDS_Shape &a, const TopoDS_Shape &b) {
  if (a.IsNull()) return b;
  BRepAlgoAPI_Fuse op(a, b);
  if (!op.IsDone()) fail("the shapes could not be joined");
  return clean(op.Shape());
}

static TopoDS_Shape cut_from(const TopoDS_Shape &a, const TopoDS_Shape &b) {
  BRepAlgoAPI_Cut op(a, b);
  if (!op.IsDone()) fail("the cut failed");
  return op.Shape();
}

TopoDS_Shape *tc_sketch_faces(const double *data, size_t n, const double *frame, const double *at, size_t picks) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    std::vector<TopoDS_Shape> faces;
    for (const TopoDS_Face &f : areas(data, n, 0, at, picks)) faces.push_back(f);
    return new TopoDS_Shape(stood(compound(faces), frame));
  });
}

/** The curves joined end to end. */
TopoDS_Shape *tc_sketch_wires(const double *data, size_t n, const double *frame) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    Bnd_Box box;
    Handle(TopTools_HSequenceOfShape) edges = new TopTools_HSequenceOfShape, wires;
    for (const TopoDS_Shape &e : sketch_edges(data, n, 0, box)) edges->Append(e);
    ShapeAnalysis_FreeBounds::ConnectEdgesToWires(edges, 1e-4, Standard_False, wires);
    std::vector<TopoDS_Shape> out;
    for (int i = 1; i <= wires->Length(); i++) out.push_back(wires->Value(i));
    return new TopoDS_Shape(stood(compound(out), frame));
  });
}

/** The edges of a part through the points, as one path. */
TopoDS_Shape *tc_edge_wires(const TopoDS_Shape *s, const double *points, size_t n) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    Handle(TopTools_HSequenceOfShape) edges = new TopTools_HSequenceOfShape, wires;
    for (size_t i = 0; i < n; i++) edges->Append(edge_at(*s, points + 3 * i));
    ShapeAnalysis_FreeBounds::ConnectEdgesToWires(edges, 1e-4, Standard_False, wires);
    std::vector<TopoDS_Shape> out;
    for (int i = 1; i <= wires->Length(); i++) out.push_back(wires->Value(i));
    return new TopoDS_Shape(compound(out));
  });
}

TopoDS_Shape *tc_face(const TopoDS_Shape *s, const double *normal, double offset, const double *at) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    return new TopoDS_Shape(compound({find_face(*s, normal, offset, at, "a picked face is no longer there")}));
  });
}

TopoDS_Shape *tc_group(const TopoDS_Shape *const *shapes, size_t n) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    std::vector<TopoDS_Shape> all;
    for (size_t i = 0; i < n; i++) all.push_back(*shapes[i]);
    return new TopoDS_Shape(compound(all));
  });
}

/** The ends of the edge at a point, or else the nearest vertex of the part. */
bool tc_vertex(const TopoDS_Shape *s, const double *at, double *out) {
  return guard<bool>(false, [&] {
    const gp_Pnt want(at[0], at[1], at[2]);
    double best = 1e100;
    for (TopExp_Explorer x(*s, TopAbs_VERTEX); x.More(); x.Next()) {
      const gp_Pnt p = BRep_Tool::Pnt(TopoDS::Vertex(x.Current()));
      if (p.Distance(want) < best) best = p.Distance(want), out[0] = p.X(), out[1] = p.Y(), out[2] = p.Z();
    }
    if (best > 1e99) fail("there is no vertex there");
    return true;
  });
}

bool tc_is_solid(const TopoDS_Shape *s) { return TopExp_Explorer(*s, TopAbs_SOLID).More(); }

/** The middle and the normal of the first face, or of the plane of the first curve. */
bool tc_center(const TopoDS_Shape *s, double *out) {
  return guard<bool>(false, [&] {
    GProp_GProps props;
    if (TopExp_Explorer(*s, TopAbs_FACE).More()) BRepGProp::SurfaceProperties(*s, props);
    else BRepGProp::LinearProperties(*s, props);
    const gp_Pnt c = props.CentreOfMass();
    out[0] = c.X(), out[1] = c.Y(), out[2] = c.Z();
    out[3] = out[4] = out[5] = 0;
    for (TopExp_Explorer f(*s, TopAbs_FACE); f.More(); f.Next()) {
      gp_Dir n;
      double d;
      if (!flat_face(TopoDS::Face(f.Current()), n, d)) continue;
      out[3] = n.X(), out[4] = n.Y(), out[5] = n.Z();
      break;
    }
    return true;
  });
}

/* ---- Extrude and revolve ---- */

/** A point inside the face. */
static gp_Pnt inner_point(const TopoDS_Face &face) {
  triangulate(face, 0.1, 0.3);
  TopLoc_Location at;
  const Handle(Poly_Triangulation) t = BRep_Tool::Triangulation(face, at);
  if (t.IsNull()) fail("a face could not be read");
  double most = -1;
  gp_Pnt best;
  for (int i = 1; i <= t->NbTriangles(); i++) {
    int a, b, c;
    t->Triangle(i).Get(a, b, c);
    const gp_Pnt p = t->Node(a).Transformed(at), q = t->Node(b).Transformed(at), r = t->Node(c).Transformed(at);
    const double size = gp_Vec(p, q).Crossed(gp_Vec(p, r)).Magnitude();
    if (size > most) most = size, best = gp_Pnt((p.XYZ() + q.XYZ() + r.XYZ()) / 3);
  }
  return best;
}

/** Tilts the sides of a prism that runs along `way` from the plane through `from`. */
static TopoDS_Shape drafted(const TopoDS_Shape &solid, const gp_Dir &way, const gp_Pnt &from, double degrees) {
  if (degrees == 0) return solid;
  BRepOffsetAPI_DraftAngle op(solid);
  const gp_Pln neutral(from, way);
  for (const TopoDS_Shape &f : parts_of(solid, TopAbs_FACE)) {
    const TopoDS_Face face = TopoDS::Face(f);
    BRepAdaptor_Surface surface(face);
    gp_Dir n;
    double d;
    const bool flat = flat_face(face, n, d);
    if (flat && std::abs(n.Dot(way)) > 0.5) continue;
    op.Add(face, way, degrees * M_PI / 180, neutral);
    if (!op.AddDone()) fail("these sides cannot be drafted");
  }
  op.Build();
  if (!op.IsDone()) fail("the draft does not fit");
  return op.Shape();
}

static TopoDS_Shape prism_of(const TopoDS_Shape &profile, const gp_Vec &way, double start, double length) {
  gp_Trsf t;
  t.SetTranslation(way * start);
  const TopoDS_Shape moved = BRepBuilderAPI_Transform(profile, t, Standard_True).Shape();
  return BRepPrimAPI_MakePrism(moved, way * length).Shape();
}

/** Pulls every face (or curve) of the profile along `way`, from `start` by `length`. */
TopoDS_Shape *tc_extrude(const TopoDS_Shape *profile, const double *way, double start, double length, double draft) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Vec v(gp_Dir(way[0], way[1], way[2]));
    const std::vector<TopoDS_Shape> faces = parts_of(*profile, TopAbs_FACE);
    if (faces.empty()) return kept(prism_of(*profile, v, start, length));
    TopoDS_Shape all;
    for (const TopoDS_Shape &f : faces) {
      const gp_Pnt from = inner_point(TopoDS::Face(f)).Translated(v * start);
      all = fused(all, drafted(prism_of(f, v, start, length), gp_Dir(v * (length < 0 ? -1 : 1)), from, draft));
    }
    return keep(all);
  });
}

/** What is left of `tool` outside `obstacle`: only the pieces that hold one of the probes. */
static TopoDS_Shape piece(const TopoDS_Shape &tool, const TopoDS_Shape &obstacle, const std::vector<gp_Pnt> &probes) {
  const TopoDS_Shape left = cut_from(tool, obstacle);
  std::vector<TopoDS_Shape> found;
  for (const gp_Pnt &p : probes) {
    bool any = false;
    for (const TopoDS_Shape &s : parts_of(left, TopAbs_SOLID)) {
      BRepClass3d_SolidClassifier in(s, p, 1e-7);
      if (in.State() != TopAbs_IN) continue;
      any = true;
      if (std::none_of(found.begin(), found.end(), [&](const TopoDS_Shape &o) { return o.IsSame(s); })) found.push_back(s);
    }
    if (!any) fail("the profile starts inside what it should reach");
  }
  return found.size() == 1 ? found[0] : TopoDS_Shape(compound(found));
}

/** Pulls the faces along `way` from `start` until they meet the obstacle. */
TopoDS_Shape *tc_extrude_until(const TopoDS_Shape *profile, const double *way, double start, const TopoDS_Shape *obstacle, double draft) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Vec v(gp_Dir(way[0], way[1], way[2]));
    Bnd_Box box = box_of(*obstacle);
    box.Add(box_of(*profile));
    const double far = std::sqrt(box.SquareExtent()) + std::abs(start) + 10;
    TopoDS_Shape all;
    for (const TopoDS_Shape &f : parts_of(*profile, TopAbs_FACE)) {
      const gp_Pnt at = inner_point(TopoDS::Face(f)).Translated(v * start);
      const TopoDS_Shape tool = drafted(prism_of(f, v, start, far), gp_Dir(v), at, draft);
      const TopoDS_Shape got = piece(tool, *obstacle, {at.Translated(v * 1e-3)});
      // Where it reaches the far end, part of the profile went past.
      const Bnd_Box its = box_of(got);
      double x0, y0, z0, x1, y1, z1, reach = -1e100;
      its.Get(x0, y0, z0, x1, y1, z1);
      for (double x : {x0, x1})
        for (double y : {y0, y1})
          for (double z : {z0, z1}) reach = std::max(reach, gp_Vec(at, gp_Pnt(x, y, z)).Dot(v));
      double px0, py0, pz0, px1, py1, pz1, own = -1e100;
      box_of(f).Get(px0, py0, pz0, px1, py1, pz1);
      for (double x : {px0, px1})
        for (double y : {py0, py1})
          for (double z : {pz0, pz1}) own = std::max(own, gp_Vec(at, gp_Pnt(x, y, z)).Dot(v) + start);
      if (reach > far + own - start - 1) fail("the profile does not all reach it in this direction");
      all = fused(all, got);
    }
    return keep(all);
  });
}

/** Takes away what is beyond the plane through `at` that looks along `normal`. */
TopoDS_Shape *tc_stop_at(const TopoDS_Shape *s, const double *at, const double *normal) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Pnt p(at[0], at[1], at[2]);
    const gp_Dir n(normal[0], normal[1], normal[2]);
    const TopoDS_Face plane = BRepBuilderAPI_MakeFace(gp_Pln(p, n)).Face();
    const TopoDS_Shape beyond = BRepPrimAPI_MakeHalfSpace(plane, p.Translated(gp_Vec(n))).Solid();
    return keep(clean(cut_from(*s, beyond)));
  });
}

static TopoDS_Shape turned(const TopoDS_Shape &profile, const gp_Ax1 &axis, double from, double sweep) {
  gp_Trsf t;
  t.SetRotation(axis, from);
  const TopoDS_Shape start = BRepBuilderAPI_Transform(profile, t, Standard_True).Shape();
  if (std::abs(sweep) >= 2 * M_PI - 1e-9) return BRepPrimAPI_MakeRevol(start, axis).Shape();
  return BRepPrimAPI_MakeRevol(start, axis, sweep).Shape();
}

/** Turns the profile about the axis, from `from` degrees by `sweep` degrees. */
TopoDS_Shape *tc_revolve(const TopoDS_Shape *profile, const double *origin, const double *dir, double from, double sweep) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Ax1 axis(gp_Pnt(origin[0], origin[1], origin[2]), gp_Dir(dir[0], dir[1], dir[2]));
    std::vector<TopoDS_Shape> pieces = parts_of(*profile, TopAbs_FACE);
    if (pieces.empty()) return kept(turned(*profile, axis, from * M_PI / 180, sweep * M_PI / 180));
    TopoDS_Shape all;
    for (const TopoDS_Shape &f : pieces) all = fused(all, turned(f, axis, from * M_PI / 180, sweep * M_PI / 180));
    return keep(all);
  });
}

/** Turns the faces about the axis until they meet the obstacle. `offset` degrees stops short. */
TopoDS_Shape *tc_revolve_until(const TopoDS_Shape *profile, const double *origin, const double *dir, const TopoDS_Shape *obstacle,
                               double offset) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Ax1 axis(gp_Pnt(origin[0], origin[1], origin[2]), gp_Dir(dir[0], dir[1], dir[2]));
    gp_Trsf back;
    back.SetRotation(axis, -offset * M_PI / 180);
    const TopoDS_Shape wall = BRepBuilderAPI_Transform(*obstacle, back, Standard_True).Shape();
    TopoDS_Shape all;
    for (const TopoDS_Shape &f : parts_of(*profile, TopAbs_FACE)) {
      const gp_Pnt at = inner_point(TopoDS::Face(f));
      const TopoDS_Shape got = piece(turned(f, axis, 0, 2 * M_PI - 1e-4), wall, {at.Rotated(axis, 5e-5)});
      BRepClass3d_SolidClassifier end(got, at.Rotated(axis, 2 * M_PI - 2e-4), 1e-7);
      if (end.State() == TopAbs_IN) fail("there is nothing to stop at that way");
      all = fused(all, got);
    }
    return keep(all);
  });
}

/* ---- Thin ---- */

/** The closed outline moved in its plane: outward above 0. */
static TopoDS_Face moved_outline(const TopoDS_Wire &wire, double by) {
  const TopoDS_Face face = BRepBuilderAPI_MakeFace(wire, Standard_True).Face();
  if (by == 0) return face;
  BRepOffsetAPI_MakeOffset op(BRepTools::OuterWire(face), GeomAbs_Arc);
  op.Perform(by);
  if (!op.IsDone() || op.Shape().ShapeType() != TopAbs_WIRE) fail("the thickness does not fit in the outline");
  return BRepBuilderAPI_MakeFace(TopoDS::Wire(op.Shape()), Standard_True).Face();
}

/** A band along every outline of the faces, from `inner` to `outer` of it. */
TopoDS_Shape *tc_thin(const TopoDS_Shape *profile, double outer, double inner) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    if (outer - inner <= NEAR) fail("the thickness must be more than 0");
    std::vector<TopoDS_Shape> bands;
    for (const TopoDS_Shape &f : parts_of(*profile, TopAbs_FACE))
      for (const TopoDS_Shape &w : parts_of(f, TopAbs_WIRE)) {
        const TopoDS_Wire wire = TopoDS::Wire(w);
        const TopoDS_Shape band = cut_from(moved_outline(wire, outer), moved_outline(wire, inner));
        for (const TopoDS_Shape &b : parts_of(band, TopAbs_FACE)) bands.push_back(b);
      }
    if (bands.empty()) fail("thin needs a closed outline");
    return new TopoDS_Shape(compound(bands));
  });
}

/** Every outline of the faces moved by `by` in its plane. */
TopoDS_Shape *tc_offset(const TopoDS_Shape *profile, double by) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    std::vector<TopoDS_Shape> out;
    for (const TopoDS_Shape &f : parts_of(*profile, TopAbs_FACE))
      out.push_back(moved_outline(BRepTools::OuterWire(TopoDS::Face(f)), by));
    if (out.empty()) fail("thin needs a closed outline");
    return new TopoDS_Shape(compound(out));
  });
}

/** The outlines of the faces, as curves. */
TopoDS_Shape *tc_outlines(const TopoDS_Shape *profile) {
  return guard<TopoDS_Shape *>(nullptr, [&] { return new TopoDS_Shape(compound(parts_of(*profile, TopAbs_WIRE))); });
}

/** The two ends of the first curve. */
bool tc_ends(const TopoDS_Shape *s, double *out) {
  return guard<bool>(false, [&] {
    const std::vector<TopoDS_Shape> wires = parts_of(*s, TopAbs_WIRE);
    if (wires.empty()) fail("there is no curve");
    BRepAdaptor_CompCurve c(TopoDS::Wire(wires[0]));
    const gp_Pnt a = c.Value(c.FirstParameter()), b = c.Value(c.LastParameter());
    out[0] = a.X(), out[1] = a.Y(), out[2] = a.Z(), out[3] = b.X(), out[4] = b.Y(), out[5] = b.Z();
    return true;
  });
}

/* ---- Sweep and loft ---- */

static TopoDS_Wire one_wire(const TopoDS_Shape &s, const char *why) {
  const std::vector<TopoDS_Shape> wires = parts_of(s, TopAbs_WIRE);
  if (wires.size() != 1) fail(why);
  return TopoDS::Wire(wires[0]);
}

static TopoDS_Shape solid_of_shell(const TopoDS_Shape &shell) {
  const std::vector<TopoDS_Shape> shells = parts_of(shell, TopAbs_SHELL);
  if (shells.size() != 1) fail("the surfaces do not close up");
  ShapeFix_Solid fix;
  return fix.SolidFromShell(TopoDS::Shell(shells[0]));
}

struct Sweep {
  int control;
  gp_Dir lock;
  TopoDS_Shape support;
  double twist, scale;
};

/** Rotation that keeps turning as little as possible, along the path. */
static std::vector<gp_Trsf> stations(const BRepAdaptor_CompCurve &path, int count, const Sweep &how) {
  const double a = path.FirstParameter(), length = GCPnts_AbscissaPoint::Length(path);
  std::vector<gp_Trsf> out;
  gp_Pnt at, before;
  gp_Vec tangent, last;
  gp_Dir x;
  gp_Ax3 first;
  for (int i = 0; i <= count; i++) {
    const double s = double(i) / count;
    GCPnts_AbscissaPoint where(path, length * s, a);
    path.D1(where.Parameter(), at, tangent);
    const gp_Dir t(tangent);
    if (i == 0) x = gp_Ax2(at, t).XDirection();
    else {
      // Double reflection.
      const gp_Vec v1(before, at);
      const double c1 = v1.Dot(v1);
      gp_Vec r = gp_Vec(x), tl = last;
      if (c1 > 1e-18) r -= v1 * (2 / c1 * v1.Dot(r)), tl -= v1 * (2 / c1 * v1.Dot(tl));
      const gp_Vec v2 = gp_Vec(t) - tl;
      const double c2 = v2.Dot(v2);
      if (c2 > 1e-18) r -= v2 * (2 / c2 * v2.Dot(r));
      x = gp_Dir(r);
    }
    before = at, last = gp_Vec(t);
    gp_Ax3 frame(at, t, x);
    if (how.control == 1 && i > 0) frame = gp_Ax3(at, first.Direction(), first.XDirection());
    if (how.control == 3) {
      const gp_Vec side = gp_Vec(how.lock).Crossed(gp_Vec(t));
      if (side.Magnitude() < 1e-6) fail("the path runs along the locked direction");
      frame = gp_Ax3(at, t, gp_Dir(side));
    }
    if (i == 0) first = frame;
    gp_Trsf move, spin, grow;
    move.SetDisplacement(first, frame);
    spin.SetRotation(gp_Ax1(at, frame.Direction()), how.twist * s);
    grow.SetScale(at, 1 + (how.scale - 1) * s);
    out.push_back(grow * spin * move);
  }
  return out;
}

/** One outline along the path. */
static TopoDS_Shape swept(const TopoDS_Wire &profile, const TopoDS_Wire &path, const Sweep &how, bool solid) {
  if (how.twist != 0) {
    BRepOffsetAPI_ThruSections op(solid, Standard_False, 1e-6);
    // The sections are one outline, moved: they match as they are. Matching them again fails on macOS.
    op.CheckCompatibility(Standard_False);
    for (const gp_Trsf &t : stations(BRepAdaptor_CompCurve(path), 48, how))
      op.AddWire(TopoDS::Wire(BRepBuilderAPI_Transform(profile, t, Standard_True).Shape()));
    op.Build();
    if (!op.IsDone()) fail("the twisted sweep failed");
    return op.Shape();
  }
  BRepOffsetAPI_MakePipeShell op(path);
  if (how.control == 1) {
    BRepAdaptor_CompCurve c(path);
    gp_Pnt at;
    gp_Vec t;
    c.D1(c.FirstParameter(), at, t);
    op.SetMode(gp_Ax2(at, gp_Dir(t)));
  } else if (how.control == 2) {
    if (!op.SetMode(how.support)) fail("the path does not lie on those faces");
  } else if (how.control == 3) op.SetMode(how.lock);
  else op.SetMode(Standard_False);
  op.SetTransitionMode(BRepBuilderAPI_RightCorner);
  if (how.scale != 1) {
    const Handle(Law_Linear) line = new Law_Linear();
    line->Set(0, 1, 1, how.scale);
    op.SetLaw(profile, line, Standard_False, Standard_False);
  } else op.Add(profile, Standard_False, Standard_False);
  if (!op.IsReady()) fail("the sweep cannot start there");
  op.Build();
  if (!op.IsDone()) fail("the profile does not get along the path");
  if (solid && !op.MakeSolid()) fail("the sweep does not close up: the profile must be closed");
  return op.Shape();
}

/** The path cut in two at its point nearest to `near`; each half starts there. */
static std::vector<TopoDS_Wire> halves(const TopoDS_Wire &path, const gp_Pnt &near, bool full, bool flip) {
  const TopoDS_Vertex v = BRepBuilderAPI_MakeVertex(near);
  BRepExtrema_DistShapeShape d(v, path);
  if (!d.IsDone() || d.NbSolution() < 1) fail("the path could not be measured");
  const gp_Pnt on = d.PointOnShape2(1);
  std::vector<TopoDS_Edge> edges;
  std::vector<bool> reversed;
  for (BRepTools_WireExplorer x(path); x.More(); x.Next()) edges.push_back(x.Current());
  Handle(TopTools_HSequenceOfShape) before = new TopTools_HSequenceOfShape, after = new TopTools_HSequenceOfShape;
  bool passed = false;
  for (const TopoDS_Edge &e : edges) {
    double a, b;
    Handle(Geom_Curve) c = BRep_Tool::Curve(e, a, b);
    const bool backwards = e.Orientation() == TopAbs_REVERSED;
    BRepExtrema_DistShapeShape here(BRepBuilderAPI_MakeVertex(on).Vertex(), e);
    if (!passed && here.IsDone() && here.Value() < 1e-6) {
      passed = true;
      double t = a;
      if (here.SupportTypeShape2(1) == BRepExtrema_IsOnEdge) here.ParOnEdgeS2(1, t);
      else t = here.PointOnShape2(1).Distance(c->Value(a)) < here.PointOnShape2(1).Distance(c->Value(b)) ? a : b;
      const auto add = [&](Handle(TopTools_HSequenceOfShape) & to, double from, double until) {
        if (until - from > 1e-9) to->Append(BRepBuilderAPI_MakeEdge(c, from, until).Edge());
      };
      add(backwards ? after : before, a, t);
      add(backwards ? before : after, t, b);
      continue;
    }
    (passed ? after : before)->Append(e);
  }
  const auto joined = [&](Handle(TopTools_HSequenceOfShape) list, std::vector<TopoDS_Wire> &out) {
    if (list->IsEmpty()) return;
    Handle(TopTools_HSequenceOfShape) wires;
    ShapeAnalysis_FreeBounds::ConnectEdgesToWires(list, 1e-4, Standard_False, wires);
    TopoDS_Wire w = TopoDS::Wire(wires->Value(1));
    TopoDS_Vertex first, last;
    TopExp::Vertices(w, first, last);
    if (BRep_Tool::Pnt(first).Distance(on) > BRep_Tool::Pnt(last).Distance(on)) w.Reverse();
    out.push_back(w);
  };
  std::vector<TopoDS_Wire> sides;
  joined(after, sides);
  joined(before, sides);
  if (sides.empty()) fail("the path is empty");
  if (sides.size() == 2) {
    const auto length = [](const TopoDS_Wire &w) { return GCPnts_AbscissaPoint::Length(BRepAdaptor_CompCurve(w)); };
    // The longer way first.
    if (length(sides[1]) > length(sides[0])) std::swap(sides[0], sides[1]);
    if (!full) sides = {sides[flip ? 1 : 0]};
  }
  return sides;
}

/**
 * The profile along the path. `control`: 0 none, 1 keep its orientation, 2 lock to the faces of
 * `support`, 3 lock to the direction `lock`. `twist` in degrees over the whole path.
 */
TopoDS_Shape *tc_sweep(const TopoDS_Shape *profile, const TopoDS_Shape *path, int control, const double *lock,
                       const TopoDS_Shape *support, double twist, double scale, bool full, bool flip) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    Sweep how{control, gp_Dir(lock[0], lock[1], lock[2]), support ? *support : TopoDS_Shape(), twist * M_PI / 180, scale};
    const TopoDS_Wire spine = one_wire(*path, "the path must be one unbroken chain of curves");
    const std::vector<TopoDS_Shape> faces = parts_of(*profile, TopAbs_FACE);
    GProp_GProps props;
    if (faces.empty()) BRepGProp::LinearProperties(*profile, props);
    else BRepGProp::SurfaceProperties(*profile, props);
    TopoDS_Shape all;
    std::vector<TopoDS_Shape> surfaces;
    for (const TopoDS_Wire &side : halves(spine, props.CentreOfMass(), full, flip)) {
      if (faces.empty()) {
        for (const TopoDS_Shape &w : parts_of(*profile, TopAbs_WIRE)) surfaces.push_back(swept(TopoDS::Wire(w), side, how, false));
        continue;
      }
      for (const TopoDS_Shape &f : faces) {
        const TopoDS_Wire rim = BRepTools::OuterWire(TopoDS::Face(f));
        TopoDS_Shape one = swept(rim, side, how, true);
        for (const TopoDS_Shape &w : parts_of(f, TopAbs_WIRE))
          if (!w.IsSame(rim)) one = cut_from(one, swept(TopoDS::Wire(w), side, how, true));
        all = fused(all, one);
      }
    }
    return kept(faces.empty() ? TopoDS_Shape(compound(surfaces)) : all);
  });
}

/** The closed outline as one curve. */
static Handle(Geom_BSplineCurve) one_curve(const TopoDS_Wire &w) {
  GeomConvert_CompCurveToBSplineCurve all;
  for (BRepTools_WireExplorer x(w); x.More(); x.Next()) {
    double a, b;
    const Handle(Geom_Curve) c = BRep_Tool::Curve(x.Current(), a, b);
    Handle(Geom_BSplineCurve) piece = GeomConvert::CurveToBSplineCurve(new Geom_TrimmedCurve(c, a, b));
    if (piece->IsPeriodic()) piece->SetNotPeriodic();
    if (x.Current().Orientation() == TopAbs_REVERSED) piece->Reverse();
    if (!all.Add(piece, 1e-4, Standard_True)) fail("an outline could not be followed");
  }
  return all.BSplineCurve();
}

static gp_Pnt middle(const Handle(Geom_BSplineCurve) & c) {
  gp_XYZ sum(0, 0, 0);
  const double a = c->FirstParameter(), b = c->LastParameter();
  for (int i = 0; i < 64; i++) sum += c->Value(a + (b - a) * i / 64).XYZ();
  return gp_Pnt(sum / 64);
}

/** Which way round it runs, seen along `up`. */
static gp_Vec area_vector(const Handle(Geom_BSplineCurve) & c) {
  const gp_Pnt o = middle(c);
  const double a = c->FirstParameter(), b = c->LastParameter();
  gp_Vec sum(0, 0, 0);
  for (int i = 0; i < 64; i++)
    sum += gp_Vec(o, c->Value(a + (b - a) * i / 64)).Crossed(gp_Vec(o, c->Value(a + (b - a) * (i + 1) / 64)));
  return sum;
}

/** Starts the closed curve where it is nearest to `toward`, seen from its middle, turned by `turn`. */
static void start_at(Handle(Geom_BSplineCurve) & c, const gp_Vec &toward, const gp_Vec &up, double turn) {
  const gp_Pnt o = middle(c);
  const gp_Vec want = toward.Rotated(gp_Ax1(gp::Origin(), gp_Dir(up)), turn);
  const double a = c->FirstParameter(), b = c->LastParameter();
  double best = -2, at = a;
  for (int i = 0; i < 360; i++) {
    const double t = a + (b - a) * i / 360;
    gp_Vec r(o, c->Value(t));
    r -= gp_Vec(gp_Dir(up)) * r.Dot(gp_Vec(gp_Dir(up)));
    if (r.Magnitude() < 1e-9) continue;
    const double match = r.Normalized().Dot(want.Normalized());
    if (match > best + 1e-9) best = match, at = t;
  }
  if (at - a < 1e-9 || b - at < 1e-9) return;
  c->SetPeriodic();
  c->InsertKnot(at, 1, 1e-9);
  for (int i = c->FirstUKnotIndex(); i <= c->LastUKnotIndex(); i++)
    if (std::abs(c->Knot(i) - at) < 1e-6) {
      c->SetOrigin(i);
      break;
    }
  c->SetNotPeriodic();
}

/** A smooth skin from one outline to the other with the given directions at both ends. */
static TopoDS_Shape skin(const std::vector<TopoDS_Wire> &wires, const int *conditions, const double *magnitudes, const gp_Dir &along,
                         double turn, bool solid) {
  Handle(Geom_BSplineCurve) a = one_curve(wires[0]), b = one_curve(wires[1]);
  const gp_Vec chord(middle(a), middle(b));
  if (chord.Magnitude() < 1e-6) fail("the profiles are on top of each other");
  if (area_vector(a).Dot(chord) < 0) a->Reverse();
  if (area_vector(b).Dot(chord) < 0) b->Reverse();
  const gp_Vec na = gp_Vec(gp_Dir(area_vector(a))), nb = gp_Vec(gp_Dir(area_vector(b)));
  const gp_Vec start(middle(a), a->Value(a->FirstParameter()));
  start_at(b, start, chord, turn * M_PI / 180);
  GeomFill_Profiler profiler;
  profiler.AddCurve(a);
  profiler.AddCurve(b);
  profiler.Perform(1e-7);
  const int n = profiler.NbPoles(), knots = profiler.NbKnots();
  TColgp_Array1OfPnt p0(1, n), p1(1, n);
  TColStd_Array1OfReal w0(1, n), w1(1, n), uk(1, knots);
  TColStd_Array1OfInteger um(1, knots);
  profiler.Poles(1, p0);
  profiler.Poles(2, p1);
  profiler.Weights(1, w0);
  profiler.Weights(2, w1);
  profiler.KnotsAndMults(uk, um);
  // 0 none, 1 normal to the profile, 2 tangent to its plane, 3 along a direction.
  const auto pull = [&](int end, int i) -> gp_Vec {
    const gp_Vec straight(p0(i), p1(i));
    const int condition = conditions[end];
    if (condition == 0) return straight;
    const double length = chord.Magnitude() * magnitudes[end];
    const gp_Vec normal = end == 0 ? na : nb;
    if (condition == 1) return normal * length;
    if (condition == 3) return gp_Vec(along) * length;
    gp_Vec out(middle(end == 0 ? a : b), end == 0 ? p0(i) : p1(i));
    out -= normal * out.Dot(normal);
    if (out.Magnitude() < 1e-9) return normal * length;
    out.Normalize();
    return out * (end == 0 ? length : -length);
  };
  TColgp_Array2OfPnt poles(1, n, 1, 4);
  TColStd_Array2OfReal weights(1, n, 1, 4);
  for (int i = 1; i <= n; i++) {
    poles.SetValue(i, 1, p0(i));
    poles.SetValue(i, 2, p0(i).Translated(pull(0, i) / 3));
    poles.SetValue(i, 3, p1(i).Translated(-pull(1, i) / 3));
    poles.SetValue(i, 4, p1(i));
    for (int v = 1; v <= 4; v++) weights.SetValue(i, v, v < 3 ? w0(i) : w1(i));
  }
  TColStd_Array1OfReal vk(1, 2);
  TColStd_Array1OfInteger vm(1, 2);
  vk(1) = 0, vk(2) = 1, vm(1) = vm(2) = 4;
  const Handle(Geom_BSplineSurface) surface =
      new Geom_BSplineSurface(poles, weights, uk, vk, um, vm, profiler.Degree(), 3, profiler.IsPeriodic(), Standard_False);
  const TopoDS_Face side = BRepBuilderAPI_MakeFace(surface, 1e-7).Face();
  if (!solid) return side;
  BRepBuilderAPI_Sewing sew(1e-4);
  sew.Add(side);
  for (const double v : {0.0, 1.0}) {
    const Handle(Geom_Curve) rim = surface->VIso(v);
    sew.Add(BRepBuilderAPI_MakeFace(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(rim).Edge()).Wire(), Standard_True).Face());
  }
  sew.Perform();
  return solid_of_shell(sew.SewedShape());
}

/** Through the profiles in order. With a path, the profiles sit at its ends. */
TopoDS_Shape *tc_loft(const TopoDS_Shape *const *profiles, size_t n, const TopoDS_Shape *path, const int *conditions,
                      const double *magnitudes, const double *along, double turn, bool solid) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    if (n < 2) fail("pick two or more profiles");
    std::vector<TopoDS_Wire> wires;
    for (size_t i = 0; i < n; i++) {
      const std::vector<TopoDS_Shape> faces = parts_of(*profiles[i], TopAbs_FACE);
      if (faces.size() > 1) fail("each profile needs to be one region");
      if (faces.size() == 1) wires.push_back(BRepTools::OuterWire(TopoDS::Face(faces[0])));
      else wires.push_back(one_wire(*profiles[i], "each profile needs to be one outline"));
    }
    const bool shaped = conditions[0] || conditions[1] || turn != 0;
    if (path) {
      if (shaped || n != 2) fail("a path takes two profiles, without conditions or connections");
      BRepOffsetAPI_MakePipeShell op(one_wire(*path, "the path must be one unbroken chain of curves"));
      op.SetMode(Standard_False);
      for (const auto &w : wires) op.Add(w, Standard_False, Standard_False);
      if (!op.IsReady()) fail("the profiles must sit at the ends of the path");
      op.Build();
      if (!op.IsDone()) fail("the loft could not follow the path");
      if (solid && !op.MakeSolid()) fail("the loft does not close up");
      return kept(op.Shape());
    }
    if (shaped) {
      if (n != 2) fail("conditions and connections work between two profiles");
      return kept(skin(wires, conditions, magnitudes, gp_Dir(along[0], along[1], along[2]), turn, solid));
    }
    BRepOffsetAPI_ThruSections op(solid, Standard_False, 1e-6);
    for (const auto &w : wires) op.AddWire(w);
    op.CheckCompatibility(Standard_True);
    op.Build();
    if (!op.IsDone()) fail("a loft cannot be made through these profiles");
    return kept(op.Shape());
  });
}

/* ---- Thicken, enclose, rib ---- */

static TopoDS_Shape thick(const TopoDS_Shape &face, double by) {
  BRepOffsetAPI_MakeThickSolid op;
  op.MakeThickSolidBySimple(face, by);
  op.Build();
  if (!op.IsDone()) fail("the surface cannot be thickened that much");
  TopoDS_Shape s = op.Shape();
  GProp_GProps props;
  BRepGProp::VolumeProperties(s, props);
  if (props.Mass() < 0) s.Reverse();
  return s;
}

/** Every face of the profile gets `front` along its normal and `back` against it. */
TopoDS_Shape *tc_thicken(const TopoDS_Shape *s, double front, double back) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    if (front + back <= NEAR) fail("the thickness must be more than 0");
    TopoDS_Shape all;
    for (const TopoDS_Shape &f : parts_of(*s, TopAbs_FACE)) {
      TopoDS_Shape one;
      if (front > NEAR) one = thick(f, front);
      if (back > NEAR) one = fused(one, thick(f, -back));
      all = fused(all, one);
    }
    return keep(all);
  });
}

/** A profile of (radius, height) pairs turned around the axis from `origin` along `way`. */
TopoDS_Shape *tc_spin(const double *profile, size_t n, const double *origin, const double *way) {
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

/**
 * The closed spaces between the shapes. A plane is 6 numbers, a point and a normal, and runs as
 * far as everything else.
 */
TopoDS_Shape *tc_enclose(const TopoDS_Shape *const *shapes, size_t n, const double *planes, size_t n_planes) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    Bnd_Box box;
    box.Add(gp_Pnt(0, 0, 0));
    for (size_t i = 0; i < n; i++) box.Add(box_of(*shapes[i]));
    for (size_t i = 0; i < n_planes; i++) box.Add(gp_Pnt(planes[6 * i], planes[6 * i + 1], planes[6 * i + 2]));
    const double far = 2 * std::sqrt(box.SquareExtent()) + 100;
    TopTools_ListOfShape all;
    for (size_t i = 0; i < n; i++) all.Append(*shapes[i]);
    for (size_t i = 0; i < n_planes; i++) {
      const double *p = planes + 6 * i;
      const gp_Pln plane(gp_Pnt(p[0], p[1], p[2]), gp_Dir(p[3], p[4], p[5]));
      all.Append(BRepBuilderAPI_MakeFace(plane, -far, far, -far, far).Face());
    }
    BOPAlgo_MakerVolume op;
    op.SetArguments(all);
    op.SetIntersect(Standard_True);
    op.Perform();
    if (op.HasErrors()) fail("the space between these could not be worked out");
    TopoDS_Shape out;
    for (const TopoDS_Shape &s : parts_of(op.Shape(), TopAbs_SOLID)) out = fused(out, s);
    if (out.IsNull()) fail("these do not close off a space");
    return keep(out);
  });
}

/** Ends of an open chain, carried on straight by `far`. */
static TopoDS_Wire extended(const TopoDS_Wire &w, double far) {
  if (BRep_Tool::IsClosed(w)) return w;
  BRepAdaptor_CompCurve c(w);
  BRepBuilderAPI_MakeWire out;
  gp_Pnt a, b;
  gp_Vec ta, tb;
  c.D1(c.FirstParameter(), a, ta);
  c.D1(c.LastParameter(), b, tb);
  out.Add(BRepBuilderAPI_MakeEdge(a.Translated(-ta.Normalized() * far), a).Edge());
  out.Add(w);
  out.Add(BRepBuilderAPI_MakeEdge(b, b.Translated(tb.Normalized() * far)).Edge());
  if (!out.IsDone()) fail("the ends of the profile could not be carried on");
  return out.Wire();
}

/** A wall of `thickness` on the curves, running along `way` until it meets the obstacle. */
TopoDS_Shape *tc_rib(const TopoDS_Shape *wires, const double *way, double thickness, double draft, bool extend,
                     const TopoDS_Shape *obstacle) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const gp_Vec v(gp_Dir(way[0], way[1], way[2]));
    Bnd_Box box = box_of(*obstacle);
    box.Add(box_of(*wires));
    const double far = std::sqrt(box.SquareExtent()) + 10;
    TopoDS_Shape all;
    for (const TopoDS_Shape &item : parts_of(*wires, TopAbs_WIRE)) {
      const TopoDS_Wire drawn = TopoDS::Wire(item);
      BRepAdaptor_CompCurve c(drawn);
      const gp_Pnt mid = c.Value((c.FirstParameter() + c.LastParameter()) / 2);
      const TopoDS_Wire w = extend ? extended(drawn, far) : drawn;
      TopoDS_Shape wall;
      for (const TopoDS_Shape &f : parts_of(BRepPrimAPI_MakePrism(w, v * far).Shape(), TopAbs_FACE))
        wall = fused(wall, fused(thick(f, thickness / 2), thick(f, -thickness / 2)));
      if (draft != 0) wall = drafted(wall, gp_Dir(v), mid, -draft);
      const TopoDS_Shape got = piece(wall, *obstacle, {mid.Translated(v * 1e-3)});
      double x0, y0, z0, x1, y1, z1;
      box_of(got).Get(x0, y0, z0, x1, y1, z1);
      for (double x : {x0, x1})
        for (double y : {y0, y1})
          for (double z : {z0, z1})
            if (gp_Vec(mid, gp_Pnt(x, y, z)).Dot(v) > far - 5) fail("the rib does not reach the part: flip the direction");
      all = fused(all, got);
    }
    if (all.IsNull()) fail("the sketch has no curves for a rib");
    return keep(all);
  });
}

TopoDS_Shape *tc_move(const TopoDS_Shape *s, double x, double y, double z) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    gp_Trsf t;
    t.SetTranslation(gp_Vec(x, y, z));
    // A rigid move keeps it as valid as it was, whether it is a solid, faces or curves.
    return new TopoDS_Shape(BRepBuilderAPI_Transform(*s, t, Standard_True).Shape());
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
bool tc_is_solid(const TopoDS_Shape *s);
bool tc_volume(const TopoDS_Shape *s, bool exact, double *out) {
  return guard<bool>(false, [&] {
    if (!tc_is_solid(s)) return *out = 0, true;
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
