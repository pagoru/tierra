import { motion } from "tierra";

/** Lifts each part a little higher than the one before, like an exploded view. */
export default motion({
  name: "Lift apart",
  seconds: 2,
  frame(t, { parts }) {
    return parts.flatMap((part, i) =>
      [part, ...part.copies].map((thing) => {
        const [x, y, z] = thing.at;
        return [thing, [x, y, z + i * 10 * Math.sin((t / 2) * Math.PI)]];
      }),
    );
  },
});
