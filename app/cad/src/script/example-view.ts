import { action, dimension, label, panel, toggle, view } from "tierra";

const count = action({
  name: "Count the parts",
  run({ parts, ui }) {
    ui.message(`${parts.length} parts`);
  },
});

export default view({
  name: "Sizes",
  state: { names: false },
  show({ parts, selection, state }) {
    const picked = selection.parts();
    return [
      panel({
        title: "Sizes",
        items: [toggle({ label: "Names", value: state.names, onChange: (on) => void (state.names = on) }), count],
      }),
      ...picked.map((part) => {
        const { min, max } = part.box;
        return dimension({ from: min, to: [max[0], min[1], min[2]] });
      }),
      ...(state.names ? parts.map((part) => label({ at: part, text: part.name })) : []),
    ];
  },
});
