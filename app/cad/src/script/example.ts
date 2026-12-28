import { action, choice, count, length, menu } from "tierra";

const spacers = action({
  name: "Add spacers",
  params: { total: count(4), outer: length(10), hole: length(5.2), height: length(8), material: choice(["PLA", "PETG"]) },
  run({ studio, value }, p) {
    const step = value(p.outer) + 4;
    for (let i = 0; i < p.total; i++) {
      studio
        .cylinder(`Spacer ${i + 1}`, { diameter: p.outer, height: p.height, material: p.material, at: [i * step, -40, 0] })
        .hole({ diameter: p.hole });
    }
  },
});

export default menu({
  name: "My tools",
  items: [spacers],
});
