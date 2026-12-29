// Frames and sheet metal: solids made for fabrication. Included at the end of geo.inc.

namespace {

gp_Vec unit(const gp_Vec &v) {
  if (v.Magnitude() < 1e-9) fail("two points are on top of each other");
  return v.Normalized();
}

TopoDS_Shape moved_by(const TopoDS_Shape &s, const gp_Trsf &t) { return BRepBuilderAPI_Transform(s, t, Standard_True).Shape(); }

TopoDS_Shape united(const TopoDS_Shape &a, const TopoDS_Shape &b) {
  if (a.IsNull()) return b;
  BRepAlgoAPI_Fuse op(a, b);
  if (!op.IsDone()) fail("the pieces could not be joined");
  return clean(op.Shape());
}

/** The cross section of a frame around the origin: 0 square tube, 1 round tube, 2 angle. It lies across z. */
TopoDS_Face profile(int kind, double size, double wall) {
  const double h = size / 2;
  const auto loop = [](const std::vector<gp_Pnt> &p) {
    BRepBuilderAPI_MakeWire wire;
    for (size_t i = 0; i < p.size(); i++) wire.Add(BRepBuilderAPI_MakeEdge(p[i], p[(i + 1) % p.size()]).Edge());
    return wire.Wire();
  };
  const auto square = [&](double r) { return loop({{-r, -r, 0}, {r, -r, 0}, {r, r, 0}, {-r, r, 0}}); };
  const auto ring = [](double r) {
    return BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(gp_Circ(gp_Ax2(gp::Origin(), gp::DZ(), gp::DX()), r)).Edge()).Wire();
  };
  if (kind == 2)
    return BRepBuilderAPI_MakeFace(loop({{-h, -h, 0}, {h, -h, 0}, {h, -h + wall, 0}, {-h + wall, -h + wall, 0}, {-h + wall, h, 0}, {-h, h, 0}}));
  BRepBuilderAPI_MakeFace face(kind == 1 ? ring(h) : square(h));
  // A wall of half the size or more makes it solid.
  if (wall < h - 1e-6) face.Add(TopoDS::Wire((kind == 1 ? ring(h - wall) : square(h - wall)).Reversed()));
  return face;
}

/** profile, size, wall, corner (0 miter, 1 butt), normal of the sketch, then the two ends of each line. */
TopoDS_Shape frame(const double *d, size_t n) {
  const int kind = static_cast<int>(d[0]), corner = static_cast<int>(d[3]);
  const double size = d[1], wall = d[2];
  if (size <= 0 || wall <= 0) fail("the size and the wall must be more than 0");
  const gp_Vec up(d[4], d[5], d[6]);
  std::vector<std::pair<gp_Pnt, gp_Pnt>> lines;
  for (size_t i = 7; i + 6 <= n; i += 6) lines.push_back({{d[i], d[i + 1], d[i + 2]}, {d[i + 3], d[i + 4], d[i + 5]}});
  if (lines.empty()) fail("the sketch has no lines");
  if (lines.size() > 200) fail("200 lines at most");
  const TopoDS_Face section = profile(kind, size, wall);
  TopoDS_Shape all;
  for (size_t i = 0; i < lines.size(); i++) {
    const gp_Vec along = unit(gp_Vec(lines[i].first, lines[i].second));
    double start = 0, stop = lines[i].first.Distance(lines[i].second);
    std::vector<gp_Pln> cuts;
    std::vector<gp_Pnt> keep_side;
    for (int end = 0; end < 2; end++) {
      const gp_Pnt at = end ? lines[i].second : lines[i].first;
      const gp_Vec inward = end ? -along : along;
      size_t found = 0, other = 0;
      gp_Vec away;
      for (size_t k = 0; k < lines.size(); k++) {
        if (k == i) continue;
        for (int e = 0; e < 2; e++)
          if ((e ? lines[k].second : lines[k].first).Distance(at) < 1e-4)
            found++, other = k, away = unit(gp_Vec(at, e ? lines[k].first : lines[k].second));
      }
      // Where more than two meet, or only one ends, it stops at the point.
      if (found != 1) continue;
      const double angle = inward.Angle(away);
      if (angle < 0.2 || angle > M_PI - 1e-3) continue;
      if (corner == 0) {
        const double extra = size / 2 / std::tan(angle / 2);
        (end ? stop : start) += end ? extra : -extra;
        // The plane that halves the corner.
        cuts.emplace_back(at, gp_Dir(inward - away));
        keep_side.push_back(at.Translated(inward * (size * 2) + (inward - away) * 0.01));
      } else {
        const double side = size / 2 / std::sin(angle), lean = size / 2 / std::tan(angle);
        // The first of the two runs on past the other, which stops at its side.
        const double extra = i < other ? side + lean : -(side - lean);
        (end ? stop : start) += end ? extra : -extra;
      }
    }
    if (stop - start <= 1e-6) fail("a line is too short for this size");
    const gp_Pnt from = lines[i].first.Translated(along * start);
    gp_Trsf t;
    t.SetDisplacement(gp_Ax3(gp::Origin(), gp::DZ(), gp::DX()), gp_Ax3(from, gp_Dir(along), gp_Dir(up)));
    TopoDS_Shape bar = BRepPrimAPI_MakePrism(moved_by(section, t), along * (stop - start)).Shape();
    for (size_t c = 0; c < cuts.size(); c++) {
      const TopoDS_Face plane = BRepBuilderAPI_MakeFace(cuts[c]);
      const gp_Pnt inside = lines[i].first.Translated(along * ((lines[i].first.Distance(lines[i].second)) / 2));
      BRepAlgoAPI_Common half(bar, BRepPrimAPI_MakeHalfSpace(plane, inside).Solid());
      if (!half.IsDone()) fail("a corner could not be cut");
      bar = half.Shape();
    }
    all = united(all, bar);
  }
  return all;
}

/** A plate over the outline of each picked end face. thickness. */
TopoDS_Shape endcaps(const TopoDS_Shape &part, const std::vector<TopoDS_Shape> &faces, double thickness) {
  TopoDS_Shape out = part;
  for (const auto &s : faces) {
    const TopoDS_Face f = first_face(s);
    gp_Dir n;
    double offset;
    if (!flat_face(f, n, offset)) fail("an end cap goes on a flat face");
    const TopoDS_Face full = BRepBuilderAPI_MakeFace(BRepTools::OuterWire(f), Standard_True);
    out = united(out, BRepPrimAPI_MakePrism(full, gp_Vec(n) * thickness).Shape());
  }
  return out;
}

/** A triangle in the corner between two picked faces. size, thickness. */
TopoDS_Shape gusset(const TopoDS_Shape &part, const TopoDS_Shape &a, const TopoDS_Shape &b, double size, double thickness) {
  const TopoDS_Face faces[2] = {first_face(a), first_face(b)};
  gp_Dir n[2];
  double offset[2];
  gp_Pnt middle[2];
  for (int i = 0; i < 2; i++) {
    if (!flat_face(faces[i], n[i], offset[i])) fail("a gusset goes between flat faces");
    GProp_GProps props;
    BRepGProp::SurfaceProperties(faces[i], props);
    middle[i] = props.CentreOfMass();
  }
  const gp_Vec a_n(n[0]), b_n(n[1]);
  const double dot = a_n.Dot(b_n), det = 1 - dot * dot;
  if (det < 1e-6) fail("the two faces are parallel");
  const gp_Vec along = unit(a_n.Crossed(b_n));
  // A point on the line where the two planes meet, level with the faces.
  const double p = (offset[0] - offset[1] * dot) / det, q = (offset[1] - offset[0] * dot) / det;
  gp_Pnt corner((a_n * p + b_n * q).XYZ());
  const double level = (gp_Vec(corner, middle[0]).Dot(along) + gp_Vec(corner, middle[1]).Dot(along)) / 2;
  corner.Translate(along * level);
  gp_Pnt tips[2];
  for (int i = 0; i < 2; i++) {
    gp_Vec way = unit(along.Crossed(gp_Vec(n[i])));
    if (way.Dot(gp_Vec(corner, middle[i])) < 0) way.Reverse();
    tips[i] = corner.Translated(way * size);
  }
  BRepBuilderAPI_MakeWire wire;
  wire.Add(BRepBuilderAPI_MakeEdge(corner, tips[0]).Edge());
  wire.Add(BRepBuilderAPI_MakeEdge(tips[0], tips[1]).Edge());
  wire.Add(BRepBuilderAPI_MakeEdge(tips[1], corner).Edge());
  gp_Trsf t;
  t.SetTranslation(along * (-thickness / 2));
  const TopoDS_Shape plate = BRepPrimAPI_MakePrism(moved_by(BRepBuilderAPI_MakeFace(wire.Wire()).Face(), t), along * thickness).Shape();
  return united(part, plate);
}

/** What a bend of the edge at `at` is made of: the end face of the plate, and which way it goes and turns. */
struct Fold {
  TopoDS_Face end;
  gp_Vec out, up;
  gp_Pnt corner;
  gp_Dir edge;
  double thickness;
};

Fold fold_at(const TopoDS_Shape &s, const gp_Pnt &at) {
  const double p[3] = {at.X(), at.Y(), at.Z()};
  const TopoDS_Edge edge = edge_at(s, p);
  BRepAdaptor_Curve curve(edge);
  if (curve.GetType() != GeomAbs_Line) fail("a bend starts at a straight edge");
  TopTools_IndexedDataMapOfShapeListOfShape around;
  TopExp::MapShapesAndAncestors(s, TopAbs_EDGE, TopAbs_FACE, around);
  if (!around.Contains(edge) || around.FindFromKey(edge).Extent() != 2) fail("pick an edge of a plate");
  TopoDS_Face faces[2] = {TopoDS::Face(around.FindFromKey(edge).First()), TopoDS::Face(around.FindFromKey(edge).Last())};
  const double area[2] = {tc_area(&faces[0]), tc_area(&faces[1])};
  if (area[0] > area[1]) std::swap(faces[0], faces[1]);
  gp_Dir end_n, wall_n;
  double offset;
  if (!flat_face(faces[0], end_n, offset) || !flat_face(faces[1], wall_n, offset)) fail("pick an edge of a flat plate");
  Fold f{faces[0], gp_Vec(end_n), gp_Vec(wall_n), curve.Value(curve.FirstParameter()), curve.Line().Direction(), 0};
  // How far the end face reaches below the picked side.
  for (TopExp_Explorer v(f.end, TopAbs_VERTEX); v.More(); v.Next())
    f.thickness = std::max(f.thickness, -gp_Vec(f.corner, BRep_Tool::Pnt(TopoDS::Vertex(v.Current()))).Dot(f.up));
  if (f.thickness <= 1e-6) fail("pick an edge of a flat plate");
  return f;
}

/** The turn around the bend's axis that takes the end face up by `angle`. */
gp_Trsf turn(const Fold &f, double radius, double angle) {
  const gp_Pnt center = f.corner.Translated(f.up * radius);
  gp_Vec axis = f.out.Crossed(f.up);
  gp_Trsf t;
  t.SetRotation(gp_Ax1(center, gp_Dir(axis)), angle);
  return t;
}

/** The bend and the flange after it. */
TopoDS_Shape flange(const Fold &f, double length, double angle, double radius) {
  if (radius < 0.01) fail("the bend radius is too small");
  if (angle <= 0 || angle > 1.5 * M_PI + 1e-9) fail("the bend angle is between 0 and 270°");
  if (length < 0) fail("the length must not be negative");
  const gp_Trsf t = turn(f, radius, angle);
  const gp_Pnt center = f.corner.Translated(f.up * radius);
  TopoDS_Shape out = BRepPrimAPI_MakeRevol(f.end, gp_Ax1(center, gp_Dir(f.out.Crossed(f.up))), angle).Shape();
  if (length > 1e-6) out = united(out, BRepPrimAPI_MakePrism(moved_by(f.end, t), f.out.Transformed(t) * length).Shape());
  return out;
}

/** The point in the middle of an edge of the flange's end: on the side the bend went to, or the other. */
gp_Pnt tip(const Fold &f, double length, double angle, double radius, bool far) {
  const gp_Trsf t = turn(f, radius, angle);
  GProp_GProps props;
  BRepGProp::SurfaceProperties(f.end, props);
  const gp_Pnt middle = props.CentreOfMass().Translated(f.up * (far ? -f.thickness / 2 : f.thickness / 2));
  return middle.Transformed(t).Translated(f.out.Transformed(t) * length);
}

/**
 * The plate laid flat. `in` is the plate before any bend; numbers are k, then for each bend its edge point,
 * length, angle and radius.
 */
TopoDS_Shape unfold(const TopoDS_Shape &base, const double *d, size_t n) {
  const double k = d[0];
  TopoDS_Shape folded = base, flat = base;
  struct Panel {
    TopoDS_Shape folded;
    gp_Trsf back;
  };
  std::vector<Panel> panels{{base, gp_Trsf()}};
  for (size_t i = 1; i + 6 <= n; i += 6) {
    const gp_Pnt at(d[i], d[i + 1], d[i + 2]);
    const double length = d[i + 3], angle = d[i + 4], radius = d[i + 5];
    const Fold f = fold_at(folded, at);
    const TopoDS_Vertex point = BRepBuilderAPI_MakeVertex(at);
    size_t on = 0;
    double near = 1e300;
    for (size_t p = 0; p < panels.size(); p++) {
      BRepExtrema_DistShapeShape dist(point, panels[p].folded);
      if (dist.IsDone() && dist.Value() < near - 1e-9) near = dist.Value(), on = p;
    }
    const gp_Trsf back = panels[on].back;
    const double allowance = angle * (radius + k * f.thickness);
    flat = united(flat, BRepPrimAPI_MakePrism(moved_by(f.end, back), f.out.Transformed(back) * (allowance + length)).Shape());
    gp_Trsf shift;
    shift.SetTranslation(f.out * allowance);
    gp_Trsf next = back;
    next.Multiply(shift);
    next.Multiply(turn(f, radius, angle).Inverted());
    const TopoDS_Shape made = flange(f, length, angle, radius);
    panels.push_back({made, next});
    folded = united(folded, made);
  }
  return flat;
}

} // namespace
