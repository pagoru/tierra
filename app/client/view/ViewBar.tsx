/** The bar under the 3D view: standard views, projection, style, orbit and fit. */
import { useEffect, useState, type ReactNode } from "react";
import type { Viewport } from "../scene";
import { Dropdown } from "../ui";
import { prefs, VIEWS, type Side } from "./camera";
import { ORBIT_ICONS, PROJECTION_ICONS, SIDE_ICONS, STYLE_ICONS, VIEWS_ICON } from "./viewIcons";

const glyph = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const ICONS = {
  dimensions: glyph("M2 4v8M14 4v8M2 8h12M4.5 5.5 2 8l2.5 2.5M11.5 5.5 14 8l-2.5 2.5"),
  fit: glyph("M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4M6 6h4v4H6z"),
};
const CHOICE_ICONS: Record<keyof typeof CHOICES, Record<string, ReactNode>> = { projection: PROJECTION_ICONS, style: STYLE_ICONS, orbit: ORBIT_ICONS };

const CHOICES = {
  projection: { title: "Projection", options: [["orthographic", "Orthographic"], ["perspective", "Perspective"]] },
  style: { title: "Style", options: [["edges", "Shaded with edges"], ["shaded", "Shaded"], ["hidden", "Hidden edges visible"], ["translucent", "Translucent"]] },
  orbit: { title: "Orbit", options: [["screen", "Follow screen"], ["upright", "Keep Z up"]] },
} as const;

const name = (side: string) => side[0].toUpperCase() + side.slice(1);

type Props = { /** The view, once it is there. */ viewport?: Viewport; onSide: (side: Side) => void; onChange: (changed: keyof typeof CHOICES) => void; onFit: () => void; /** Set where the model has sizes to show. */ onDimensions?: () => void };

export function ViewBar({ viewport, onSide, onChange, onFit, onDimensions }: Props) {
  // The choices live outside React, in `prefs`: this only redraws the bar.
  const [, redraw] = useState(0);
  // The standard view that is looked at now; none once it is turned by hand.
  const [side, setSide] = useState<Side>();
  useEffect(() => {
    if (!viewport) return;
    setSide(viewport.side());
    return viewport.drawn(() => setSide(viewport.side()));
  }, [viewport]);
  const pill = (icon: ReactNode, text: string) => <>{icon}<span>{text}</span></>;
  return (
    <div className="over viewbar">
      <Dropdown title="Views" label={pill(side ? SIDE_ICONS[side] : VIEWS_ICON, side ? name(side) : "Views")}>
        {(close) =>
          (Object.keys(VIEWS) as Side[]).map((each, i) => (
            <button key={each} role="menuitemradio" aria-checked={side === each} onClick={() => (close(), onSide(each))}>
              {SIDE_ICONS[each]}
              <span className="grow">{name(each)}</span>
              {i < 7 && <kbd>⇧{i + 1}</kbd>}
            </button>
          ))
        }
      </Dropdown>
      {(Object.keys(CHOICES) as (keyof typeof CHOICES)[]).map((key) => {
        const { title, options } = CHOICES[key];
        return (
          <Dropdown key={key} title={title} label={pill(CHOICE_ICONS[key][prefs[key]], options.find(([value]) => value === prefs[key])![1])}>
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
                  {CHOICE_ICONS[key][value]}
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
