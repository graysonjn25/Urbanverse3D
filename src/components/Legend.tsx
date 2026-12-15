import type { BuildingColorMode } from "../cesium/styles";
import { HEIGHT_STOPS, MASSING_COLORS, SOURCE_COLORS, USE_COLORS } from "../cesium/styles";
import { FACADE_LABEL } from "../lib/massing";
import { Swatch } from "./ui";

export function BuildingLegend({ mode, facade = true }: { mode: BuildingColorMode; facade?: boolean }) {
  if (mode === "massing")
    return (
      <div className="legend">
        <Swatch color={MASSING_COLORS.wall} label="Storeys: OSM floors, or height ÷ 3 m" />
        <Swatch color={MASSING_COLORS.roof} label="Roof slab (closes at real height)" />
        <Swatch color={MASSING_COLORS.unknown} label="Height unknown — plain 3 m block, no storeys" />
        {facade && <p className="note">{FACADE_LABEL}.</p>}
      </div>
    );
  if (mode === "source")
    return (
      <div className="legend">
        <Swatch color={SOURCE_COLORS["osm-height"]} label="Height tagged in OSM (high)" />
        <Swatch color={SOURCE_COLORS["osm-levels"]} label="Derived: levels × 3 m (medium)" />
        <Swatch color={SOURCE_COLORS.unknown} label="Height unknown — nominal 3 m (low)" />
      </div>
    );
  if (mode === "height")
    return (
      <div className="legend">
        {HEIGHT_STOPS.map(([h, c], i) => (
          <Swatch key={h} color={c} label={i < HEIGHT_STOPS.length - 1 ? `${h}–${HEIGHT_STOPS[i + 1][0]} m` : `${h}+ m`} />
        ))}
        <Swatch color={SOURCE_COLORS.unknown} label="Unknown height" />
      </div>
    );
  if (mode === "use")
    return (
      <div className="legend">
        {Object.entries(USE_COLORS).map(([k, c]) => (
          <Swatch key={k} color={c} label={k === "unknown" ? "Not tagged" : k[0].toUpperCase() + k.slice(1)} />
        ))}
      </div>
    );
  return (
    <div className="legend">
      <Swatch color="#d8d0c2" label="Footprint with mapped/derived height" />
      <Swatch color="#6a7078" label="Height unknown — shown at nominal 3 m" />
    </div>
  );
}
