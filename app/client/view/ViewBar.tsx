/** The bar under the 3D view: standard views, projection, style, orbit and fit. */
import { useState, type ReactNode } from "react";
import { Dropdown } from "../ui";
import { prefs, VIEWS, type Side } from "./camera";

const glyph = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const ICONS = {
  views: glyph("M8 2 14 5v6l-6 3-6-3V5zM2 5l6 3 6-3M8 8v6"),
  projection: glyph("M2 5h12l-2 8H4zM5 2h6"),
  style: glyph("M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 2v12M8 5l4 1M8 9l5 0"),
  orbit: glyph("M8 3c-4 0-6 2-6 3.5s2 3 6 3 6-1.5 6-3-2-3.500-6-3.500zM9 7.500l-2 2 2 2"),
  dimensions: glyph("M2 4v8M14 4v8M2 8h12M4.5 5.5 2 8l2.5 2.5M11.5 5.5 14 8l-2.5 2.5"),
  fit: glyph("M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4M6 6h4v4H6z"),
};

const CHOICES = {
  projection: { title: "Projection", options: [["orthographic", "Orthographic"], ["perspective", "Perspective"]] },
  style: { title: "Style", options: [["edges", "Shaded with edges"], ["shaded", "Shaded"], ["hidden", "Hidden edges visible"], ["translucent", "Translucent"]] },
  orbit: { title: "Orbit", options: [["screen", "Follow screen"], ["upright", "Keep Z up"]] },
} as const;

const name = (side: string) => side[0].toUpperCase() + side.slice(1);

type Props = { onSide: (side: Side) => void; onChange: (changed: keyof typeof CHOICES) => void; onFit: () => void; /** Set where the model has sizes to show. */ onDimensions?: () => void };

export function ViewBar({ onSide, onChange, onFit, onDimensions }: Props) {
  // The choices live outside React, in `prefs`: this only redraws the bar.
  const [, redraw] = useState(0);
  const pill = (icon: ReactNode, text: string) => <>{icon}<span>{text}</span></>;
  return (
    <div className="over viewbar">
      <Dropdown title="Views" label={pill(ICONS.views, "Views")}>
        {(close) =>
          (Object.keys(VIEWS) as Side[]).map((side, i) => (
            <button key={side} role="menuitem" onClick={() => (close(), onSide(side))}>
              <span className="grow">{name(side)}</span>
              {i < 7 && <kbd>⇧{i + 1}</kbd>}
            </button>
          ))
        }
      </Dropdown>
      {(Object.keys(CHOICES) as (keyof typeof CHOICES)[]).map((key) => {
        const { title, options } = CHOICES[key];
        return (
          <Dropdown key={key} title={title} label={pill(ICONS[key], options.find(([value]) => value === prefs[key])![1])}>
            {(close) =>
              options.map(([value, label]) => (
                <button
                  key={value}
                  role="menuitemradio"
                  aria-checked={prefs[key] === value}
                  onClick={() => {
                    Object.assign(prefs, { [key]: value });
                    close();
                    redraw((n) => n + 1);
                    onChange(key);
                  }}
                >
                  <span className="check-mark">{prefs[key] === value ? "✓" : ""}</span>
                  {label}
                </button>
              ))
            }
          </Dropdown>
        );
      })}
      {onDimensions && (
        <button
          className="toggle"
          title="Show or hide dimensions"
          aria-pressed={prefs.dimensions}
          onClick={() => {
            prefs.dimensions = !prefs.dimensions;
            redraw((n) => n + 1);
            onDimensions();
          }}
        >
          {pill(ICONS.dimensions, "Dimensions")}
        </button>
      )}
      <button title="Fit (F)" aria-label="Fit" onClick={onFit}>{ICONS.fit}</button>
    </div>
  );
}
