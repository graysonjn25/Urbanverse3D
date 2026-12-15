import type { Annotation, LayerId, Stats, Tool, Zone } from "../cesium/engine";
import { AREA_COLORS, PED_COLORS, ROAD_COLORS, ZONE_CLASSES, type BuildingColorMode } from "../cesium/styles";
import { BuildingLegend } from "./Legend";
import { SunControl, type SunState } from "./SunControl";
import { Badge, Row, Section, Segmented, Swatch, Toggle } from "./ui";

interface Props {
  layers: Record<LayerId, boolean>;
  onLayer: (id: LayerId, v: boolean) => void;
  colorMode: BuildingColorMode;
  onColorMode: (m: BuildingColorMode) => void;
  facade: boolean;
  onFacade: (v: boolean) => void;
  floorCut: number | null;
  onFloorCut: (n: number | null) => void;
  floorSelected: boolean;
  isolated: boolean;
  onIsolate: (v: boolean) => void;
  stats: Stats | null;
  densityMetric: "coverage" | "far";
  densityCell: number;
  onDensity: (m: "coverage" | "far", cell: number) => void;
  tool: Tool;
  onTool: (t: Tool) => void;
  terrainOn: boolean;
  contours: boolean;
  onContours: (v: boolean) => void;
  annotations: Annotation[];
  zones: Zone[];
  onRemoveAnnotation: (id: string) => void;
  onRemoveZone: (id: string) => void;
  onExport: () => void;
  onExportDxf: () => void;
  onExportSvg: (kind: "figure-ground" | "figure-ground-inverse" | "nolli") => void;
  areaReady: boolean;
  onSaveProject: () => void;
  onExportProject: () => void;
  onImportProject: (file: File) => void;
  sun: SunState;
  onSun: (s: SunState) => void;
}

const TOOLS: { id: Tool; label: string; icon: string }[] = [
  { id: "select-area", label: "Select area", icon: "⬚" },
  { id: "select", label: "Inspect", icon: "⌖" },
  { id: "distance", label: "Distance", icon: "↔" },
  { id: "area", label: "Area", icon: "▱" },
  { id: "height", label: "Height", icon: "↕" },
  { id: "annotate", label: "Note", icon: "✎" },
  { id: "zone", label: "Zone", icon: "▦" },
];

export function PlanPanel(p: Props) {
  const s = p.stats;
  const L = (id: LayerId, label: string, badge: Parameters<typeof Badge>[0]["p"], hint?: string) => (
    <Toggle label={label} checked={p.layers[id]} onChange={(v) => p.onLayer(id, v)} badge={badge} hint={hint} />
  );
  return (
    <>
      <Section title="Tools">
        <div className="tools">
          {TOOLS.map((t) => (
            <button key={t.id} className={`tool ${p.tool === t.id ? "on" : ""}`} onClick={() => p.onTool(t.id)}>
              <span>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
        <p className="note">
          {p.tool === "distance" && "Tap points along a path. Double-click or press Finish to end."}
          {p.tool === "area" && "Tap polygon corners. Double-click or press Finish to close."}
          {p.tool === "height" && "Tap a base point, then a top point (e.g. ground then roof)."}
          {p.tool === "annotate" && "Tap the map to place a planning note."}
          {p.tool === "zone" && "Draw an illustrative zone polygon, then choose its class. Not official zoning."}
          {p.tool === "select" && "Tap a building, land-use area or density cell to inspect it."}
          {p.tool === "select-area" && "Tap at least three boundary points, then double-click to finish the selected area."}
        </p>
      </Section>

      <Section title="Selected area — maps & CAD" aside={<Badge p="derived" />}>
        {!p.areaReady ? (
          <p className="note">Use <b>Select area</b> above: tap the boundary points, double-click to finish. Real OSM buildings, roads,
          paths and land use inside it are loaded for export.</p>
        ) : (
          <>
            <div className="btn-row">
              <button className="btn small" onClick={p.onExportDxf}>DXF for CAD</button>
              <button className="btn ghost small" onClick={() => p.onExportSvg("figure-ground")}>Figure-ground SVG</button>
              <button className="btn ghost small" onClick={() => p.onExportSvg("figure-ground-inverse")}>Inverse SVG</button>
              <button className="btn ghost small" onClick={() => p.onExportSvg("nolli")}>Nolli SVG</button>
            </div>
            <p className="note">DXF: local UTM metres, origin at the area's south-west corner. Layers: BUILDINGS (3D thickness from OSM
            height or floors × 3 m), BUILDINGS_HEIGHT_UNKNOWN (flat), ROADS_*, PATHS_*, land-use/green/water. Nolli is approximate:
            public interiors are inferred from OSM tags.</p>
          </>
        )}
      </Section>

      <Section title="Layers">
        {L("buildings", "Buildings (OSM footprints)", "mapped")}
        {L("landuse", "Land use", "mapped", "OSM landuse=* polygons — mapped use, not legal zoning.")}
        {L("green", "Green infrastructure", "mapped")}
        {L("public", "Public spaces", "mapped")}
        {L("water", "Water bodies", "mapped")}
        {L("roads", "Road hierarchy", "mapped")}
        {L("pedestrian", "Pedestrian network", "mapped")}
        {L("density", "Building density grid", "derived")}
        {L("zones", "Planning zones", "illustrative")}
        {L("annotations", "Annotations", "user")}
        <Toggle label="Elevation contours (5 m)" checked={p.contours} onChange={p.onContours} disabled={!p.terrainOn} badge="mapped"
          hint="Requires real terrain (Cesium ion)." />
        {!p.terrainOn && <p className="note">Contours need real terrain — enable it in Explore (Cesium ion token).</p>}
        <div className="legend compact">
          {p.layers.roads && Object.entries(ROAD_COLORS).map(([k, c]) => <Swatch key={k} color={c} label={k} />)}
          {p.layers.pedestrian && Object.entries(PED_COLORS).map(([k, c]) => <Swatch key={k} color={c} label={k} />)}
          {p.layers.landuse && ["residential", "commercial", "retail", "industrial", "construction", "railway"].map((k) => <Swatch key={k} color={AREA_COLORS[k]} label={k} />)}
          {p.layers.green && ["park", "wood", "scrub", "grass", "cemetery"].map((k) => <Swatch key={k} color={AREA_COLORS[k]} label={k} />)}
          {p.layers.public && ["playground", "pitch", "stadium", "marketplace", "square", "beach"].map((k) => <Swatch key={k} color={AREA_COLORS[k]} label={k} />)}
        </div>
      </Section>

      <Section title="Massing & storey layers" aside={<Badge p="derived" />}>
        <Toggle label="Massing with storey slabs" checked={p.colorMode === "massing"}
          onChange={(v) => p.onColorMode(v ? "massing" : "height")} />
        {p.colorMode === "massing" ? (
          <>
            <Toggle label="Show generic façade texture" checked={p.facade} onChange={p.onFacade} badge="illustrative" />
            <div className="cut">
              <div className="cut-h">
                <span>Cut at floor</span>
                <b>{p.floorCut == null ? "All floors" : p.floorCut === 0 ? "Ground only footprints" : `Show floors 0–${p.floorCut - 1}`}</b>
              </div>
              <input
                type="range" min={0} max={Math.max(1, s?.maxFloors ?? 1)} step={1}
                value={p.floorCut ?? Math.max(1, s?.maxFloors ?? 1)}
                onChange={(e) => {
                  const n = +e.target.value;
                  p.onFloorCut(n >= (s?.maxFloors ?? 1) ? null : n);
                }}
                aria-label="Cut at floor"
              />
            </div>
            <button className="btn ghost small" disabled={!p.floorSelected} onClick={() => p.onIsolate(!p.isolated)}>
              {p.isolated ? "Show whole building" : "Isolate selected floor"}
            </button>
            <p className="note">
              Tap any storey to inspect it. Floors come from OSM <code>building:levels</code> (or height ÷ 3 m); floor-to-floor
              3.0 m is an assumption. Buildings with no height data stay a plain grey block.
            </p>
          </>
        ) : (
          <p className="note">Turn on to split buildings into clickable 3 m storeys, cut the city at any floor, and isolate a floor.</p>
        )}
      </Section>

      <Section title="Height analysis" aside={<Badge p="derived" />}>
        <Segmented
          value={p.colorMode}
          onChange={p.onColorMode}
          options={[
            { id: "height", label: "By height" },
            { id: "source", label: "By source" },
            { id: "use", label: "By use" },
            { id: "neutral", label: "Off" },
          ]}
        />
        <BuildingLegend mode={p.colorMode} />
        {s && s.buildings > 0 ? (
          <>
            <Row k="Buildings loaded" v={s.buildings.toLocaleString()} />
            <Row k="Height tagged" v={`${s.heightKnown.toLocaleString()} (${pct(s.heightKnown, s.buildings)})`} />
            <Row k="Levels only (×3 m)" v={`${s.levelsDerived.toLocaleString()} (${pct(s.levelsDerived, s.buildings)})`} />
            <Row k="No height data" v={`${s.unknown.toLocaleString()} (${pct(s.unknown, s.buildings)})`} />
            <Row k="Mean height (known)" v={s.meanKnownHeight != null ? `${s.meanKnownHeight.toFixed(1)} m` : "—"} />
            <Row k="Tallest (known)" v={s.maxHeight != null ? `${s.maxHeight.toFixed(0)} m` : "—"} />
            <Histogram data={s.histogram} />
            <p className="note">Statistics cover buildings with OSM height or levels only. Unknown heights are excluded, never guessed.</p>
          </>
        ) : (
          <p className="note">Zoom into the city to stream buildings.</p>
        )}
      </Section>

      <Section title="Density" aside={<Badge p="derived" />}>
        <Segmented
          value={p.densityMetric}
          onChange={(m) => p.onDensity(m, p.densityCell)}
          options={[
            { id: "coverage", label: "Coverage (BCR)" },
            { id: "far", label: "Floor-area ratio" },
          ]}
        />
        <Segmented
          value={String(p.densityCell) as "100"}
          onChange={(c) => p.onDensity(p.densityMetric, +c)}
          options={[
            { id: "50" as "100", label: "50 m" },
            { id: "100", label: "100 m" },
            { id: "250" as "100", label: "250 m" },
          ]}
        />
        <p className="note">
          Computed from loaded OSM footprints per grid cell. FAR counts only buildings with known floors, so it is a lower bound where
          OSM lacks levels. Turn on “Building density grid” above to display.
        </p>
      </Section>

      {s && (
        <Section title="Networks & open space" aside={<Badge p="derived" />}>
          {Object.entries(s.roadKm).sort((a, b) => b[1] - a[1]).map(([k, v]) => <Row key={k} k={`Roads · ${k}`} v={`${v.toFixed(1)} km`} />)}
          <Row k="Pedestrian ways" v={`${s.pedKm.toFixed(1)} km`} />
          <Row k="Green areas" v={`${s.greenHa.toFixed(1)} ha`} />
          <Row k="Public spaces" v={`${s.publicHa.toFixed(1)} ha`} />
          <p className="note">Totals for the {s.tilesLoaded} loaded ~1 km² areas, as mapped in OSM.</p>
        </Section>
      )}

      <Section title="Planning annotations" aside={<button className="link" onClick={p.onExport}>Export GeoJSON</button>}>
        <div className="btn-row"><button className="btn ghost small" onClick={p.onSaveProject}>Save project</button><button className="btn ghost small" onClick={p.onExportProject}>Export project JSON</button><label className="btn ghost small">Import<input type="file" accept="application/json,.json" hidden onChange={e=>{const f=e.target.files?.[0];if(f)p.onImportProject(f);e.currentTarget.value="";}} /></label></div>
        {!p.zones.length && !p.annotations.length && <p className="note">None yet. Use the Note and Zone tools. Saved on this device.</p>}
        <ul className="list">
          {p.zones.map((z) => (
            <li key={z.id}>
              <i style={{ background: ZONE_CLASSES.find((c) => c.id === z.cls)?.color }} />
              <span>{ZONE_CLASSES.find((c) => c.id === z.cls)?.label}{z.name ? ` · ${z.name}` : ""}</span>
              <Badge p="illustrative" />
              <button className="x" onClick={() => p.onRemoveZone(z.id)} aria-label="Delete zone">×</button>
            </li>
          ))}
          {p.annotations.map((a) => (
            <li key={a.id}>
              <i style={{ background: "#4fd1c5" }} />
              <span>{a.text}</span>
              <button className="x" onClick={() => p.onRemoveAnnotation(a.id)} aria-label="Delete note">×</button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Sun & shadow study">
        <SunControl value={p.sun} onChange={p.onSun} />
      </Section>
    </>
  );
}

function pct(a: number, b: number) {
  return b ? `${Math.round((a / b) * 100)}%` : "—";
}

function Histogram({ data }: { data: { label: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="hist" role="img" aria-label="Building height distribution">
      {data.map((d) => (
        <div key={d.label} className="hist-row">
          <span>{d.label}</span>
          <div className="hist-bar"><i style={{ width: `${(d.count / max) * 100}%` }} /></div>
          <b>{d.count}</b>
        </div>
      ))}
    </div>
  );
}
