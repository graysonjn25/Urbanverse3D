/**
 * Exports for a selected area, built from REAL OSM features loaded for that polygon (CADMapper-style).
 * Heights: only OSM-tagged or levels-derived heights become DXF thickness; unknown-height buildings go on their own
 * layer with zero thickness — nothing is invented.
 */
import type { ParsedOsm } from "../data/osm";
import type { LonLat, Ring } from "../lib/geo";
import { writeDxf, type DxfPolyline, type DxfText } from "./dxf";
import type { ContourLine } from "./contours";
import { classifyNolli, NOLLI_CAVEAT, type NolliClass } from "./nolli";
import { projectUtm, utmZone } from "./utm";

export interface AreaData extends ParsedOsm { ring: LonLat[] }

function projector(ring: LonLat[]) {
  const lon = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const zone = utmZone(lon);
  const pts = ring.map((p) => projectUtm(p, zone));
  const ox = Math.min(...pts.map((p) => p[0]));
  const oy = Math.min(...pts.map((p) => p[1]));
  const south = ring[0][1] < 0;
  return { zone, south, ox, oy, xy: (p: LonLat): [number, number] => { const [x, y] = projectUtm(p, zone); return [x - ox, y - oy]; } };
}

export function areaToDxf(a: AreaData, contours: ContourLine[] = [], overrides:Record<string,NolliClass> = {}, reaches:{minutes:number;ring:LonLat[]}[]=[]): { dxf: string; zone: string; counts: Record<string, number> } {
  const P = projector(a.ring);
  const lines: DxfPolyline[] = [];
  const counts: Record<string, number> = {};
  const add = (l: DxfPolyline) => { lines.push(l); counts[l.layer] = (counts[l.layer] ?? 0) + 1; };
  add({ layer: "SELECTION_BOUNDARY", points: a.ring.map(P.xy) });
  for (const b of a.buildings) {
    const known = b.heightSource !== "unknown" && b.height != null;
    b.rings.forEach((r: Ring, i) => add({
      layer: i > 0 ? "BUILDINGS_COURTYARDS" : Object.keys(overrides).length ? classifyNolli(b.tags,overrides[b.key])==="public"?"NOLLI_PUBLIC":"NOLLI_PRIVATE" : known ? "BUILDINGS" : "BUILDINGS_HEIGHT_UNKNOWN",
      points: r.map(P.xy),
      elevation: known ? b.minHeight : 0,
      thickness: known && i === 0 ? Math.max(0, (b.height ?? 0) - b.minHeight) : undefined,
    }));
  }
  for (const l of a.lines) add({
    layer: l.kind === "road" ? `ROADS_${(l.roadClass ?? "other").toUpperCase()}` : `PATHS_${(l.pedClass ?? "path").toUpperCase()}`,
    points: l.points.map(P.xy), closed: false,
  });
  for (const ar of a.areas) ar.rings.forEach((r) => add({ layer: `${ar.layer.toUpperCase()}_${ar.category.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`.slice(0, 31), points: r.map(P.xy) }));
  const texts:DxfText[]=[];
  contours.forEach((c,i)=>{const pts=c.points.map(P.xy);add({layer:i%5===0?"CONTOURS_INDEX":"CONTOURS",points:pts,closed:false,elevation:c.elevation});if(i%5===0&&pts.length){const p=pts[Math.floor(pts.length/2)];texts.push({layer:"CONTOUR_LABELS",text:`${c.elevation} m`,position:p,elevation:c.elevation,height:2.5});}});
  reaches.forEach(r=>{const pts=r.ring.map(P.xy);add({layer:`ISOCHRONE_${r.minutes}_MIN`,points:pts});if(pts.length){const p=pts[Math.floor(pts.length/2)];texts.push({layer:"ISOCHRONE_LABELS",text:`${r.minutes} min walk · approx.`,position:p,height:2.5});}});
  return { dxf: writeDxf(lines,texts), zone: `UTM ${P.zone}${P.south ? "S" : "N"}`, counts };
}

export type MapKind = "figure-ground" | "figure-ground-inverse" | "nolli";

/** Figure-ground / Nolli SVG at true metric proportions with scale bar, north arrow and attribution. */
export function areaToSvg(a: AreaData, kind: MapKind, overrides: Record<string, NolliClass> = {}, title = "Urbanverse"): string {
  const P = projector(a.ring);
  const all = a.ring.map(P.xy);
  const w = Math.max(...all.map((p) => p[0])), h = Math.max(...all.map((p) => p[1]));
  const W = 1400, pad = 70, foot = 90;
  const s = (W - 2 * pad) / Math.max(w, 1);
  const H = Math.round(h * s + 2 * pad + foot);
  const pt = (p: LonLat) => { const [x, y] = P.xy(p); return `${(pad + x * s).toFixed(1)},${(H - foot - pad - y * s + pad).toFixed(1)}`; };
  const path = (rings: Ring[]) => rings.map((r) => `M${r.map(pt).join("L")}Z`).join("");
  const ink = kind === "figure-ground-inverse" ? "#fff" : "#111";
  const paper = kind === "figure-ground-inverse" ? "#111" : "#fff";
  let body = `<clipPath id="sel"><path d="${path([a.ring])}"/></clipPath>`;
  if (kind === "figure-ground-inverse") body += `<path d="${path([a.ring])}" fill="${paper}"/>`;
  let pub = 0;
  const publicShapes:string[]=[],privateShapes:string[]=[];
  a.buildings.forEach((b) => {
    const cls = kind === "nolli" ? classifyNolli(b.tags, overrides[b.key]) : "private";
    const shape=cls==="public"?`<path d="${path(b.rings)}" fill="#fff" stroke="#111" stroke-width="0.8" fill-rule="evenodd"/>`:`<path d="${path(b.rings)}" fill="${ink}" fill-rule="evenodd"/>`;
    if(cls==="public"){pub++;publicShapes.push(shape);}else privateShapes.push(shape);
  });
  if(kind==="nolli")body+=`<g id="layer-nolli-public" inkscape:groupmode="layer" inkscape:label="Nolli public · illustrative"><g clip-path="url(#sel)">${publicShapes.join("")}</g></g><g id="layer-nolli-private" inkscape:groupmode="layer" inkscape:label="Nolli private · inferred"><g clip-path="url(#sel)">${privateShapes.join("")}</g></g>`;
  else body+=`<g id="layer-buildings" inkscape:groupmode="layer" inkscape:label="Buildings"><g clip-path="url(#sel)">${privateShapes.join("")}</g></g>`;
  body+=`<g id="layer-site-boundary" inkscape:groupmode="layer" inkscape:label="Site boundary"><path d="${path([a.ring])}" fill="none" stroke="#888" stroke-width="1" stroke-dasharray="6 4"/></g>`;
  // scale bar: nice round length ≈ 1/5 of width
  const target = w / 5, nice = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].reduce((best, v) => Math.abs(v - target) < Math.abs(best - target) ? v : best, 100);
  const sbx = pad, sby = H - 40, sbw = nice * s;
  const txt = kind === "figure-ground-inverse" ? "#ddd" : "#222";
  const label = kind === "nolli" ? "Nolli map (approximate)" : kind === "figure-ground" ? "Figure-ground" : "Figure-ground (inverse)";
  const note = kind === "nolli" ? `${NOLLI_CAVEAT}. ${pub} building(s) shown as public.` : "Buildings from OpenStreetMap footprints.";
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="${kind === "figure-ground-inverse" ? "#222" : "#fff"}"/>
<text x="${pad}" y="40" font-family="Helvetica,Arial,sans-serif" font-size="22" font-weight="700" fill="${txt}">${esc(title)} — ${label}</text>
${body}
<g fill="${txt}" font-family="Helvetica,Arial,sans-serif" font-size="12">
<rect x="${sbx}" y="${sby}" width="${sbw / 2}" height="6" fill="${txt}"/><rect x="${sbx + sbw / 2}" y="${sby}" width="${sbw / 2}" height="6" fill="none" stroke="${txt}"/>
<text x="${sbx}" y="${sby - 6}">0</text><text x="${sbx + sbw - 20}" y="${sby - 6}">${nice} m</text>
<path d="M${W - pad} ${pad + 10} l-10 26 h20 z" fill="${txt}"/><text x="${W - pad - 4}" y="${pad + 52}">N</text>
<text x="${pad + sbw + 30}" y="${sby + 6}" font-size="11">${esc(note)} Data © OpenStreetMap contributors (ODbL). ${P.south ? "UTM " + P.zone + "S" : "UTM " + P.zone + "N"} · ${new Date().toISOString().slice(0, 10)}</text>
</g></svg>`;
}
function esc(s: string) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]!)); }
