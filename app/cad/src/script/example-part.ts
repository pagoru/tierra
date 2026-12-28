import { action, length } from "tierra";

// Shows when you right-click a part in the list.
export default action({
  name: "Round vertical edges",
  where: "part",
  params: { radius: length(2) },
  run({ part, ui }, p) {
    if (!part) return;
    part.fillet({ edges: "vertical", radius: p.radius });
    ui.message(`Rounded ${part.name}`);
  },
});
