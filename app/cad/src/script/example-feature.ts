import { count, feature, length } from "tierra";

export default feature({
  name: "Bolt circle",
  params: { holes: count(4), radius: length(3), size: length(1.5) },
  build({ part, value }, p) {
    for (let i = 0; i < p.holes; i++) {
      const angle = (i / p.holes) * 2 * Math.PI;
      part.hole({ x: value(p.radius) * Math.cos(angle), y: value(p.radius) * Math.sin(angle), diameter: p.size });
    }
  },
});
