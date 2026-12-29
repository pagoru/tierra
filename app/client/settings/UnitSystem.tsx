/** Settings > Units: sets the units of one system at once. */
import type { Values } from "./schema";
import { update } from "./store";

/** Metric is the defaults, so choosing it resets them. */
const IMPERIAL = { "units.length": "in", "units.mass": "oz", "units.temperature": "fahrenheit" } as const;
const KEYS = Object.keys(IMPERIAL) as (keyof typeof IMPERIAL)[];
const METRIC = { "units.length": "mm", "units.mass": "g", "units.temperature": "celsius" } as const;

export function UnitSystem({ used }: { used: Values }) {
  const system = KEYS.every((k) => used[k] === METRIC[k]) ? "metric" : KEYS.every((k) => used[k] === IMPERIAL[k]) ? "imperial" : "custom";
  const choose = (to: string) => {
    for (const k of KEYS) {
      const value = to === "imperial" ? IMPERIAL[k] : METRIC[k];
      if (used[k] !== value) update(k, to === "imperial" ? value : undefined);
    }
  };
  return (
    <div className="group">
      <div className="option">
        <div className="about">
          <div className="title">System</div>
          <p>Sets length, mass and temperature at once.</p>
        </div>
        <select aria-label="System" value={system} onChange={(e) => choose(e.target.value)}>
          <option value="metric">Metric</option>
          <option value="imperial">Imperial</option>
          <option value="custom" disabled>Custom</option>
        </select>
      </div>
    </div>
  );
}
