// Curves and surfaces: bodies that are not solids. Included at the end of occ.cpp, which has the helpers.

namespace {

/** A curve or a surface is kept if it is valid and has something to draw. */
TopoDS_Shape *keep_geo(const TopoDS_Shape &s) {
  if (s.IsNull() || !TopExp_Explorer(s, TopAbs_EDGE).More()) fail("there is no result");
  if (!BRepCheck_Analyzer(s).IsValid()) fail("the result is not a valid shape");
  return new TopoDS_Shape(s);
}

std::vector<TopoDS_Edge> edges_in(const TopoDS_Shape &s) {
  TopTools_IndexedMapOfShape map;
  TopExp::MapShapes(s, TopAbs_EDGE, map);
  std::vector<TopoDS_Edge> out;
  for (int i = 1; i <= map.Extent(); i++)
    if (!BRep_Tool::Degenerated(TopoDS::Edge(map(i)))) out.push_back(TopoDS::Edge(map(i)));
  return out;
}

TopoDS_Face first_face(const TopoDS_Shape &s) {
  TopExp_Explorer f(s, TopAbs_FACE);
  if (!f.More()) fail("pick a face or a surface");
  return TopoDS::Face(f.Current());
}

/** The edges joined into one path, in order. */
TopoDS_Wire wire_of(const TopoDS_Shape &s) {
  TopTools_ListOfShape list;
  for (const auto &e : edges_in(s)) list.Append(e);
  if (list.IsEmpty()) fail("pick a curve or edges");
  BRepBuilderAPI_MakeWire wire;
  wire.Add(list);
  if (!wire.IsDone()) fail("the curves do not touch end to end");
  return wire.Wire();
}

/** A whole path as one B-spline. */
Handle(Geom_BSplineCurve) one_curve(const TopoDS_Shape &s) {
  GeomConvert_CompCurveToBSplineCurve all;
  for (BRepTools_WireExplorer e(wire_of(s)); e.More(); e.Next()) {
    double a, b;
    const Handle(Geom_Curve) c = BRep_Tool::Curve(e.Current(), a, b);
    Handle(Geom_BSplineCurve) piece = GeomConvert::CurveToBSplineCurve(new Geom_TrimmedCurve(c, a, b));
    if (e.Current().Orientation() == TopAbs_REVERSED) piece->Reverse();
    if (!all.Add(piece, 1e-4)) fail("the curves do not touch end to end");
  }
  return all.BSplineCurve();
}

TopoDS_Edge spline_edge(const std::vector<gp_Pnt> &p, bool closed) {
  if (p.size() < 2) fail("a spline needs at least 2 points");
  const Handle(TColgp_HArray1OfPnt) points = new TColgp_HArray1OfPnt(1, static_cast<int>(p.size()));
  for (size_t i = 0; i < p.size(); i++) points->SetValue(static_cast<int>(i + 1), p[i]);
  GeomAPI_Interpolate fit(points, closed, 1e-7);
  fit.Perform();
  if (!fit.IsDone()) fail("no spline goes through these points");
  return BRepBuilderAPI_MakeEdge(fit.Curve());
}

std::vector<gp_Pnt> points_from(const double *d, size_t from, size_t n) {
  std::vector<gp_Pnt> p;
  for (size_t i = from; i + 3 <= n; i += 3) p.emplace_back(d[i], d[i + 1], d[i + 2]);
  return p;
}

gp_Dir normal_at(const Handle(Geom_Surface) &s, double u, double v, bool reversed) {
  GeomLProp_SLProps props(s, u, v, 1, 1e-9);
  if (!props.IsNormalDefined()) return gp::DZ();
  gp_Dir n = props.Normal();
  if (reversed) n.Reverse();
  return n;
}

TopoDS_Shape section(const TopoDS_Shape &a, const TopoDS_Shape &b) {
  BRepAlgoAPI_Section op(a, b, Standard_False);
  op.Approximation(Standard_True);
  op.Build();
  if (!op.IsDone() || !TopExp_Explorer(op.Shape(), TopAbs_EDGE).More()) fail("they do not cross");
  return op.Shape();
}

/** The curves swept far both ways along `n`, to cut through whatever is in the way. */
TopoDS_Shape swept(const TopoDS_Shape &s, const gp_Vec &n) {
  gp_Trsf t;
  t.SetTranslation(n * -2000);
  return BRepPrimAPI_MakePrism(BRepBuilderAPI_Transform(s, t, Standard_True).Shape(), n * 4000).Shape();
}

/** Where the normal of the face makes `angle` with the plane across `dir`. */
TopoDS_Shape isocline(const TopoDS_Face &face, const gp_Dir &dir, double angle) {
  const Handle(Geom_Surface) s = BRep_Tool::Surface(face);
  double u0, u1, v0, v1;
  BRepTools::UVBounds(face, u0, u1, v0, v1);
  const bool reversed = face.Orientation() == TopAbs_REVERSED;
  const double want = std::sin(angle);
  const int N = 96;
  const auto value = [&](double u, double v) { return normal_at(s, u, v, reversed).Dot(dir) - want; };
  const auto cross = [&](gp_Pnt2d a, gp_Pnt2d b) {
    const bool low = value(a.X(), a.Y()) < 0;
    for (int i = 0; i < 40; i++) {
      const gp_Pnt2d m((a.X() + b.X()) / 2, (a.Y() + b.Y()) / 2);
      (value(m.X(), m.Y()) < 0) == low ? a = m : b = m;
    }
    return s->Value(a.X(), a.Y());
  };
  BRep_Builder build;
  TopoDS_Compound out;
  build.MakeCompound(out);
  for (int i = 0; i < N; i++)
    for (int j = 0; j < N; j++) {
      const auto corner = [&](int k) {
        return gp_Pnt2d(u0 + (u1 - u0) * (i + (k == 1 || k == 2)) / N, v0 + (v1 - v0) * (j + (k >= 2)) / N);
      };
      std::vector<gp_Pnt> found;
      for (int k = 0; k < 4; k++) {
        const gp_Pnt2d a = corner(k), b = corner((k + 1) % 4);
        if ((value(a.X(), a.Y()) < 0) != (value(b.X(), b.Y()) < 0)) found.push_back(cross(a, b));
      }
      if (found.size() >= 2 && found[0].Distance(found[1]) > 1e-4)
        build.Add(out, BRepBuilderAPI_MakeEdge(found[0], found[1]).Edge());
    }
  return out;
}

} // namespace

extern "C" double tc_area(const TopoDS_Shape *s);
#include "fab.inc"

namespace {

TopoDS_Shape make_geo(const std::string &op, const std::vector<TopoDS_Shape> &in, const double *d, size_t n) {
  BRep_Builder build;
  TopoDS_Compound many;
  build.MakeCompound(many);
  const auto need = [&](size_t count) {
    if (in.size() < count) fail("pick what it is made from");
  };
  if (op == "helix") {
    // origin, axis, start radius, end radius, turns, height, clockwise
    const gp_Ax3 axis(gp_Pnt(d[0], d[1], d[2]), gp_Dir(d[3], d[4], d[5]));
    const double r0 = d[6], r1 = d[7], turns = d[8], height = d[9], way = d[10] != 0 ? -1 : 1;
    if (r0 <= 0 || r1 <= 0 || turns <= 0 || height <= 0) fail("the radius, turns and height must be more than 0");
    if (turns > 500) fail("500 turns at most");
    const double slope = std::atan((r1 - r0) / height), slant = std::hypot(height, r1 - r0);
    Handle(Geom_Surface) surface;
    if (std::abs(r1 - r0) < 1e-9) surface = new Geom_CylindricalSurface(axis, r0);
    else surface = new Geom_ConicalSurface(axis, slope, r0);
    const gp_Vec2d run(way * 2 * M_PI * turns, slant);
    const Handle(Geom2d_Line) line = new Geom2d_Line(gp_Pnt2d(0, 0), gp_Dir2d(run));
    TopoDS_Edge edge = BRepBuilderAPI_MakeEdge(line, surface, 0.0, run.Magnitude());
    BRepLib::BuildCurves3d(edge, 1e-7, GeomAbs_C2, 14, 1000);
    return edge;
  }
  if (op == "spline") return spline_edge(points_from(d, 1, n), d[0] != 0);
  if (op == "routing") {
    // bend radius, points
    const std::vector<gp_Pnt> p = points_from(d, 1, n);
    if (p.size() < 2) fail("a route needs at least 2 points");
    BRepBuilderAPI_MakeWire wire;
    gp_Pnt at = p[0];
    for (size_t i = 1; i < p.size(); i++) {
      gp_Pnt to = p[i], after;
      bool bend = false;
      gp_Pnt start, middle, end;
      if (i + 1 < p.size() && d[0] > 0) {
        const gp_Vec a(p[i], p[i - 1]), b(p[i], p[i + 1]);
        const double angle = a.Angle(b);
        if (angle > 1e-3 && angle < M_PI - 1e-3) {
          const double back = d[0] / std::tan(angle / 2);
          if (back > a.Magnitude() / (i > 1 ? 2 : 1) + 1e-9 || back > b.Magnitude() / (i + 2 < p.size() ? 2 : 1) + 1e-9)
            fail("the bend radius does not fit between the points");
          start = p[i].Translated(a.Normalized() * back);
          end = p[i].Translated(b.Normalized() * back);
          const gp_Vec inward = (a.Normalized() + b.Normalized()).Normalized();
          middle = p[i].Translated(inward * (d[0] / std::sin(angle / 2) - d[0]));
          to = start;
          bend = true;
        }
      }
      if (at.Distance(to) > 1e-6) wire.Add(BRepBuilderAPI_MakeEdge(at, to).Edge());
      if (bend) wire.Add(BRepBuilderAPI_MakeEdge(GC_MakeArcOfCircle(start, middle, end).Value()).Edge());
      at = bend ? end : to;
    }
    if (!wire.IsDone()) fail("the route is broken");
    return wire.Wire();
  }
  if (op == "frame") return frame(d, n);
  need(1);
  if (op == "endcap") return endcaps(in[0], std::vector<TopoDS_Shape>(in.begin() + 1, in.end()), d[0]);
  if (op == "gusset") {
    need(3);
    return gusset(in[0], in[1], in[2], d[0], d[1]);
  }
  if (op == "flange") {
    // edge point, length, angle, radius
    const Fold f = fold_at(in[0], gp_Pnt(d[0], d[1], d[2]));
    return clean(united(in[0], flange(f, d[3], d[4], d[5])));
  }
  if (op == "jog") {
    // edge point, how far it steps, the length after, radius: two right angles, one each way
    const Fold f = fold_at(in[0], gp_Pnt(d[0], d[1], d[2]));
    const double radius = d[5], step = d[3] - f.thickness - 2 * radius;
    if (step < 0) fail("the offset is less than the two bends take");
    const TopoDS_Shape first = united(in[0], flange(f, step, M_PI / 2, radius));
    const Fold second = fold_at(first, tip(f, step, M_PI / 2, radius, true));
    return united(first, flange(second, d[4], M_PI / 2, radius));
  }
  if (op == "unfold") return unfold(in[0], d, n);
  if (op == "compound") {
    for (const auto &s : in) build.Add(many, s);
    return many;
  }
  if (op == "composite") {
    build.Add(many, in[0]);
    for (size_t i = 1; i < in.size(); i++) build.Add(many, in[i]);
    return wire_of(many);
  }
  if (op == "projected") {
    // mode (0 two sketches, 1 onto faces), normal of the first, normal of the second
    need(2);
    const TopoDS_Shape a = swept(in[0], gp_Vec(d[1], d[2], d[3]));
    return section(a, d[0] == 0 ? swept(in[1], gp_Vec(d[4], d[5], d[6])) : in[1]);
  }
  if (op == "intersection") {
    need(2);
    return section(in[0], in[1]);
  }
  if (op == "bridging") {
    // continuity at each end (0 position, 1 tangent, 2 curvature), magnitude
    need(2);
    const Handle(Geom_BSplineCurve) a = one_curve(in[0]), b = one_curve(in[1]);
    // The two ends that are closest.
    double ta = 0, tb = 0, best = 1e300;
    for (double x : {a->FirstParameter(), a->LastParameter()})
      for (double y : {b->FirstParameter(), b->LastParameter()})
        if (a->Value(x).Distance(b->Value(y)) < best) best = a->Value(x).Distance(b->Value(y)), ta = x, tb = y;
    if (best < 1e-6) fail("the two ends already touch");
    TColgp_Array1OfPnt poles(1, 6);
    const auto end = [&](const Handle(Geom_BSplineCurve) &c, double t, double other, int continuity, int from, int step) {
      gp_Pnt p;
      gp_Vec first, second;
      c->D2(t, p, first, second);
      const bool last = std::abs(t - c->LastParameter()) < 1e-12;
      gp_Vec out = (last ? first : -first).Normalized();
      const double reach = best * d[2] / 3;
      const gp_Vec along = continuity > 0 ? out * reach : gp_Vec(p, other == 0 ? b->Value(tb) : a->Value(ta)) / 5;
      poles.SetValue(from, p);
      poles.SetValue(from + step, p.Translated(along));
      gp_Vec bend(0, 0, 0);
      if (continuity > 1) {
        const gp_Vec unit = first.Normalized();
        bend = (second - unit * second.Dot(unit)) / first.SquareMagnitude() * (25 * reach * reach / 20);
      }
      poles.SetValue(from + 2 * step, p.Translated(along * 2 + bend));
    };
    end(a, ta, 0, static_cast<int>(d[0]), 1, 1);
    end(b, tb, 1, static_cast<int>(d[1]), 6, -1);
    return BRepBuilderAPI_MakeEdge(new Geom_BezierCurve(poles));
  }
  if (op == "trim") {
    // position from 0 to 1, keep the other side
    const Handle(Geom_BSplineCurve) c = one_curve(in[0]);
    if (d[0] <= 0 || d[0] >= 1) fail("the position is between 0 and 100 %");
    GeomAdaptor_Curve a(c);
    GCPnts_AbscissaPoint at(a, GCPnts_AbscissaPoint::Length(a) * d[0], c->FirstParameter());
    if (!at.IsDone()) fail("the curve could not be trimmed");
    return d[1] != 0 ? BRepBuilderAPI_MakeEdge(c, at.Parameter(), c->LastParameter())
                     : BRepBuilderAPI_MakeEdge(c, c->FirstParameter(), at.Parameter());
  }
  if (op == "isocline") {
    // direction, angle in radians
    for (const auto &s : in)
      for (TopExp_Explorer f(s, TopAbs_FACE); f.More(); f.Next())
        build.Add(many, isocline(TopoDS::Face(f.Current()), gp_Dir(d[0], d[1], d[2]), d[3]));
    return many;
  }
  if (op == "offsetCurve") {
    // distance (signed)
    need(2);
    const TopoDS_Face face = first_face(in[1]);
    const Handle(Geom_Surface) s = BRep_Tool::Surface(face);
    const Handle(Geom_BSplineCurve) c = one_curve(in[0]);
    std::vector<gp_Pnt> out;
    const int N = 80;
    for (int i = 0; i <= N; i++) {
      gp_Pnt p;
      gp_Vec t;
      c->D1(c->FirstParameter() + (c->LastParameter() - c->FirstParameter()) * i / N, p, t);
      GeomAPI_ProjectPointOnSurf on(p, s);
      if (!on.NbPoints()) fail("the curve is not on this face");
      double u, v;
      on.LowerDistanceParameters(u, v);
      if (on.LowerDistance() > 1e-2) fail("the curve is not on this face");
      const gp_Vec side = gp_Vec(normal_at(s, u, v, face.Orientation() == TopAbs_REVERSED)).Crossed(t).Normalized();
      GeomAPI_ProjectPointOnSurf back(p.Translated(side * d[0]), s);
      out.push_back(back.NbPoints() ? back.NearestPoint() : p.Translated(side * d[0]));
    }
    return spline_edge(out, false);
  }
  if (op == "isoparametric") {
    // direction (0 u, 1 v), position from 0 to 1, how many
    const TopoDS_Face face = first_face(in[0]);
    const Handle(Geom_Surface) s = BRep_Tool::Surface(face);
    double u0, u1, v0, v1;
    BRepTools::UVBounds(face, u0, u1, v0, v1);
    const int count = static_cast<int>(d[2]);
    if (count < 1 || count > 50) fail("1 to 50 curves");
    for (int i = 0; i < count; i++) {
      const double at = count == 1 ? d[1] : static_cast<double>(i) / (count - 1);
      const bool along_v = d[0] == 0;
      const gp_Pnt2d from = along_v ? gp_Pnt2d(u0 + (u1 - u0) * at, v0) : gp_Pnt2d(u0, v0 + (v1 - v0) * at);
      const Handle(Geom2d_Line) line = new Geom2d_Line(from, along_v ? gp::DY2d() : gp::DX2d());
      TopoDS_Edge e = BRepBuilderAPI_MakeEdge(line, s, 0.0, along_v ? v1 - v0 : u1 - u0);
      BRepLib::BuildCurves3d(e);
      build.Add(many, e);
    }
    return many;
  }
  if (op == "editCurve") {
    // control point from 1, its move, degree (0 keeps it)
    Handle(Geom_BSplineCurve) c = one_curve(in[0]);
    const int degree = static_cast<int>(d[4]);
    if (degree > c->Degree()) c->IncreaseDegree(std::min(degree, Geom_BSplineCurve::MaxDegree()));
    const int i = static_cast<int>(d[0]);
    if (i < 1 || i > c->NbPoles()) fail("there is no such control point");
    c->SetPole(i, c->Pole(i).Translated(gp_Vec(d[1], d[2], d[3])));
    return BRepBuilderAPI_MakeEdge(c);
  }
  if (op == "offsetSurface") {
    // distance
    for (const auto &s : in) {
      if (std::abs(d[0]) < 1e-9) {
        build.Add(many, BRepBuilderAPI_Copy(s).Shape());
        continue;
      }
      BRepOffsetAPI_MakeOffsetShape offset;
      offset.PerformBySimple(s, d[0]);
      if (!offset.IsDone()) fail("the surface cannot be offset that far");
      build.Add(many, offset.Shape());
    }
    return many;
  }
  if (op == "loft") {
    BRepOffsetAPI_ThruSections through(Standard_False, Standard_False);
    for (const auto &s : in) through.AddWire(wire_of(s));
    if (in.size() < 2) fail("pick at least 2 curves");
    through.Build();
    if (!through.IsDone()) fail("no surface goes through these curves");
    return through.Shape();
  }
  if (op == "filling") {
    // continuity: 0 position, 1 tangent, 2 curvature. `in` is pairs of an edge and the face beside it, or itself.
    BRepOffsetAPI_MakeFilling fill;
    int count = 0;
    for (size_t i = 0; i + 1 < in.size(); i += 2) {
      const bool beside = TopExp_Explorer(in[i + 1], TopAbs_FACE).More();
      const GeomAbs_Shape how = !beside || d[0] == 0 ? GeomAbs_C0 : d[0] == 1 ? GeomAbs_G1 : GeomAbs_G2;
      for (const auto &e : edges_in(in[i])) {
        if (how == GeomAbs_C0) fill.Add(e, how);
        else fill.Add(e, first_face(in[i + 1]), how);
        count++;
      }
    }
    if (count < 2) fail("pick at least 2 boundary curves or edges");
    fill.Build();
    if (!fill.IsDone()) fail("no surface fits these boundaries");
    return fill.Shape();
  }
  if (op == "ruled") {
    // type (0 normal, 1 tangent, 2 along a vector, 3 at an angle from it), distance, angle, vector
    need(2);
    const TopoDS_Face face = first_face(in[1]);
    const Handle(Geom_Surface) s = BRep_Tool::Surface(face);
    const gp_Vec vector(d[3], d[4], d[5]);
    for (const auto &e : edges_in(in[0])) {
      double a, b;
      const Handle(Geom_Curve) c = BRep_Tool::Curve(e, a, b);
      std::vector<gp_Pnt> from, to;
      for (int i = 0; i <= 60; i++) {
        gp_Pnt p;
        gp_Vec t;
        c->D1(a + (b - a) * i / 60, p, t);
        GeomAPI_ProjectPointOnSurf on(p, s);
        double u = 0, v = 0;
        if (on.NbPoints()) on.LowerDistanceParameters(u, v);
        const gp_Vec normal(normal_at(s, u, v, face.Orientation() == TopAbs_REVERSED));
        gp_Vec way = normal;
        if (d[0] == 1) way = t.Crossed(normal).Normalized() * (e.Orientation() == TopAbs_REVERSED ? -1 : 1);
        if (d[0] == 2) way = vector;
        if (d[0] == 3) way = vector.Rotated(gp_Ax1(p, gp_Dir(t)), d[2]);
        from.push_back(p);
        to.push_back(p.Translated(way * d[1]));
      }
      if (std::abs(d[1]) < 1e-9) fail("the distance must not be 0");
      const bool closed = from.front().Distance(from.back()) < 1e-6;
      if (closed) from.pop_back(), to.pop_back();
      build.Add(many, BRepFill::Face(spline_edge(from, closed), spline_edge(to, closed)));
    }
    return many;
  }
  if (op == "constrained") {
    // tolerance, points
    const std::vector<gp_Pnt> p = points_from(d, 1, n);
    if (p.size() < 3) fail("a surface needs at least 3 points");
    GeomPlate_BuildPlateSurface plate(3, 15, 2, 1e-5, d[0]);
    for (const auto &q : p) plate.Add(new GeomPlate_PointConstraint(q, 0, d[0]));
    plate.Perform();
    if (!plate.IsDone()) fail("no surface fits these points");
    GeomPlate_MakeApprox approx(plate.Surface(), std::max(d[0], 1e-4), 30, 8, std::max(d[0], 1e-4) * 10, 0);
    double u0, u1, v0, v1;
    plate.Surface()->Bounds(u0, u1, v0, v1);
    return BRepBuilderAPI_MakeFace(approx.Surface(), 1e-6);
  }
  if (op == "moveBoundary") {
    // extend (positive) or trim (negative) by this length, natural, a point on the edge to move
    const TopoDS_Face face = first_face(in[0]);
    double u0, u1, v0, v1;
    BRepTools::UVBounds(face, u0, u1, v0, v1);
    Handle(Geom_Surface) s = BRep_Tool::Surface(face);
    GeomAPI_ProjectPointOnSurf on(gp_Pnt(d[2], d[3], d[4]), s);
    if (!on.NbPoints()) fail("pick an edge of the surface");
    double u, v;
    on.LowerDistanceParameters(u, v);
    const double gaps[4] = {std::abs(u - u0) / (u1 - u0), std::abs(u - u1) / (u1 - u0), std::abs(v - v0) / (v1 - v0),
                            std::abs(v - v1) / (v1 - v0)};
    const int side = static_cast<int>(std::min_element(gaps, gaps + 4) - gaps);
    const bool in_u = side < 2, after = side % 2 == 1;
    if (d[0] == 0) fail("the distance must not be 0");
    // How much length one step of the parameter is, in the middle of that edge.
    gp_Pnt p;
    gp_Vec du, dv;
    s->D1(in_u ? (after ? u1 : u0) : (u0 + u1) / 2, in_u ? (v0 + v1) / 2 : (after ? v1 : v0), p, du, dv);
    const double speed = (in_u ? du : dv).Magnitude();
    if (d[0] < 0 || d[1] != 0) {
      const double step = d[0] / speed;
      double &edge = side == 0 ? u0 : side == 1 ? u1 : side == 2 ? v0 : v1;
      edge += after ? step : -step;
      if (u1 - u0 <= 1e-9 || v1 - v0 <= 1e-9) fail("nothing is left of the surface");
      return BRepBuilderAPI_MakeFace(s, u0, u1, v0, v1, 1e-6);
    }
    Handle(Geom_BoundedSurface) bounded =
        GeomConvert::SurfaceToBSplineSurface(new Geom_RectangularTrimmedSurface(s, u0, u1, v0, v1));
    GeomLib::ExtendSurfByLength(bounded, d[0], 1, in_u, after);
    return BRepBuilderAPI_MakeFace(bounded, 1e-6);
  }
  if (op == "mutualTrim") {
    // which piece of each to keep: 0 the one behind the other surface, 1 the one in front
    need(2);
    for (int k = 0; k < 2; k++) {
      BRepAlgoAPI_Splitter split;
      TopTools_ListOfShape arguments, tools;
      arguments.Append(in[k]);
      tools.Append(in[1 - k]);
      split.SetArguments(arguments);
      split.SetTools(tools);
      split.Build();
      if (!split.IsDone()) fail("the surfaces could not be trimmed");
      const TopoDS_Face other = first_face(in[1 - k]);
      const Handle(Geom_Surface) s = BRep_Tool::Surface(other);
      TopoDS_Shape kept;
      double best = -1e300;
      int pieces = 0;
      for (TopExp_Explorer f(split.Shape(), TopAbs_FACE); f.More(); f.Next(), pieces++) {
        GProp_GProps props;
        BRepGProp::SurfaceProperties(f.Current(), props);
        GeomAPI_ProjectPointOnSurf on(props.CentreOfMass(), s);
        double u, v;
        on.LowerDistanceParameters(u, v);
        double height = gp_Vec(on.NearestPoint(), props.CentreOfMass())
                            .Dot(gp_Vec(normal_at(s, u, v, other.Orientation() == TopAbs_REVERSED)));
        if (d[k] == 0) height = -height;
        if (height > best) best = height, kept = f.Current();
      }
      if (pieces < 2) fail("the surfaces do not cross all the way");
      build.Add(many, kept);
    }
    return many;
  }
  fail("this Tierra cannot make that");
}

} // namespace

extern "C" {
TopoDS_Shape *tc_geo(const char *op, const TopoDS_Shape *const *shapes, size_t n_shapes, const double *nums, size_t n) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    std::vector<TopoDS_Shape> in;
    for (size_t i = 0; i < n_shapes; i++) in.push_back(*shapes[i]);
    return keep_geo(make_geo(op, in, nums, n));
  });
}

/** The curves of a sketch, where they are in space. */
TopoDS_Shape *tc_wires(const double *data, size_t n, const double *frame) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    BRep_Builder build;
    TopoDS_Compound all;
    build.MakeCompound(all);
    for (size_t i = 0; i + 2 <= n;) {
      const size_t count = static_cast<size_t>(data[i + 1]);
      if (i + 2 + count > n) fail("the outline is cut short");
      build.Add(all, edge_of(static_cast<int>(data[i]), data + i + 2, count, 0));
      i += 2 + count;
    }
    const gp_Vec o(frame[0], frame[1], frame[2]), x(frame[3], frame[4], frame[5]), up(frame[6], frame[7], frame[8]);
    const gp_Vec y = up.Crossed(x);
    gp_Trsf t;
    t.SetValues(x.X(), y.X(), up.X(), o.X(), x.Y(), y.Y(), up.Y(), o.Y(), x.Z(), y.Z(), up.Z(), o.Z());
    return keep_geo(BRepBuilderAPI_Transform(all, t, Standard_True).Shape());
  });
}

/** The face or the edge of s that is nearest to the point, and how far it is. */
TopoDS_Shape *tc_sub(const TopoDS_Shape *s, const double *at, bool face) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    const TopoDS_Vertex point = BRepBuilderAPI_MakeVertex(gp_Pnt(at[0], at[1], at[2]));
    TopoDS_Shape best;
    double near = 1e-1;
    for (TopExp_Explorer x(*s, face ? TopAbs_FACE : TopAbs_EDGE); x.More(); x.Next()) {
      if (!face && BRep_Tool::Degenerated(TopoDS::Edge(x.Current()))) continue;
      BRepExtrema_DistShapeShape d(point, x.Current());
      if (d.IsDone() && d.Value() < near) near = d.Value(), best = x.Current();
    }
    if (best.IsNull()) fail(face ? "a picked face is no longer there" : "a picked edge is no longer there");
    return new TopoDS_Shape(best);
  });
}

/** The faces around an edge of s: the first of them, or the edge itself. */
TopoDS_Shape *tc_beside(const TopoDS_Shape *s, const TopoDS_Shape *edge) {
  return guard<TopoDS_Shape *>(nullptr, [&] {
    TopTools_IndexedDataMapOfShapeListOfShape around;
    TopExp::MapShapesAndAncestors(*s, TopAbs_EDGE, TopAbs_FACE, around);
    if (around.Contains(*edge) && !around.FindFromKey(*edge).IsEmpty())
      return new TopoDS_Shape(around.FindFromKey(*edge).First());
    return new TopoDS_Shape(*edge);
  });
}

double tc_length(const TopoDS_Shape *s) {
  GProp_GProps props;
  BRepGProp::LinearProperties(*s, props);
  return props.Mass();
}

double tc_area(const TopoDS_Shape *s) {
  GProp_GProps props;
  BRepGProp::SurfaceProperties(*s, props);
  return props.Mass();
}
}
