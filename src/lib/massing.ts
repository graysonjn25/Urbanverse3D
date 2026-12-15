/**
 * Storey massing — pure functions (no Cesium, no DOM) so they can be unit-tested.
 *
 * Data rules (never invent data):
 *  - Floor count comes from OSM `building:levels` first; otherwise round(height / 3 m) where
 *    `height` is the OSM-tagged height (or levels × 3 m, which is itself derived).
 *  - Buildings with unknown height have NO storeys: floorsFor() → null and floorSlabs() → [].
 *  - The 3.0 m floor-to-floor pitch is an ASSUMPTION (same one the height derivation already uses).
 */
import type { HeightInfo } from "../data/osm";
import { STOREY_HEIGHT_M } from "../data/osm";

/** Floor-to-floor pitch (assumed). */
export const STOREY_PITCH_M = STOREY_HEIGHT_M;
/** Height of one storey slab. */
export const SLAB_HEIGHT_M = 2.8;
/** Dark recess left between two slabs so the storey lines read clearly. */
export const RECESS_M = +(STOREY_PITCH_M - SLAB_HEIGHT_M).toFixed(3);
/** Thinnest roof slab we draw (also the roof slab thickness when the last storey is clipped). */
export const ROOF_MIN_M = 0.2;

export const FACADE_LABEL = "Generic façade texture — not the real building's appearance";

type FloorInput = Pick<HeightInfo, "levels" | "height" | "heightSource">;
type LayoutInput = FloorInput & Pick<HeightInfo, "displayHeight" | "minHeight">;

export interface Slab {
  /** 0 = ground floor */
  index: number;
  bottom: number;
  top: number;
}

export interface RoofSlab {
  bottom: number;
  top: number;
}

/**
 * Number of storeys, or null when the height is unknown.
 * levels first; else round(height / 3 m). A known-height building always has at least one storey.
 */
export function floorsFor(b: FloorInput): number | null {
  if (b.heightSource === "unknown") return null;
  if (b.levels != null && b.levels > 0) return Math.max(1, Math.round(b.levels));
  if (b.height != null && b.height > 0) return Math.max(1, Math.round(b.height / STOREY_PITCH_M));
  return null;
}

/** Whether the floor count came from the OSM levels tag or was derived from height. */
export function floorsSource(b: FloorInput): "osm-levels" | "derived-from-height" | null {
  if (floorsFor(b) == null) return null;
  return b.levels != null && b.levels > 0 ? "osm-levels" : "derived-from-height";
}

/**
 * Storey slabs for a building whose first floor starts at `base` (metres).
 * Floor i spans base + i×3.0 → base + i×3.0 + 2.8, leaving a 0.2 m recess below floor i+1.
 * Unknown height → [].
 */
export function floorSlabs(b: FloorInput, base: number): Slab[] {
  const n = floorsFor(b);
  if (n == null) return [];
  const out: Slab[] = [];
  for (let i = 0; i < n; i++) {
    const bottom = base + i * STOREY_PITCH_M;
    out.push({ index: i, bottom, top: bottom + SLAB_HEIGHT_M });
  }
  return out;
}

export interface MassingLayout {
  /** storeys per OSM / derivation (null = unknown height) */
  floors: number | null;
  /** slabs actually drawn (clipped so the silhouette never exceeds the real height) */
  slabs: Slab[];
  /** darker roof slab closing the building at its real top, if there is room for one */
  roof: RoofSlab | null;
}

/**
 * Slabs + roof slab for drawing. `base` = ground elevation + min_height.
 * The building envelope top is base + (displayHeight − minHeight), i.e. exactly what the plain LOD1 block uses,
 * so switching to massing never changes a building's real height:
 *  - the last slab is clipped when 3 m × floors would overshoot the real height;
 *  - the gap between the last slab and the real top becomes the (darker) roof slab.
 */
export function massingLayout(b: LayoutInput, base: number): MassingLayout {
  const floors = floorsFor(b);
  if (floors == null) return { floors: null, slabs: [], roof: null };
  const envelopeTop = base + Math.max(0, b.displayHeight - b.minHeight);
  const raw = floorSlabs(b, base);
  const lastTop = raw.length ? raw[raw.length - 1].top : base;
  const roofBottom = Math.max(base, Math.min(lastTop, envelopeTop - ROOF_MIN_M));
  const slabs: Slab[] = [];
  for (const s of raw) {
    // Storeys that would start above the real envelope (conflicting OSM tags) are not drawn.
    if (s.bottom >= roofBottom - 0.05) break;
    slabs.push({ index: s.index, bottom: s.bottom, top: Math.min(s.top, roofBottom) });
  }
  const roof = envelopeTop - roofBottom >= 0.05 ? { bottom: roofBottom, top: envelopeTop } : null;
  return { floors, slabs, roof };
}

// ── instance ids ──
export const floorId = (key: string, index: number) => `f:${key}:${index}`;
export const roofId = (key: string) => `r:${key}`;

/** "f:way/123:4" → { key: "way/123", index: 4 }; anything else → null. */
export function parseFloorId(id: string): { key: string; index: number } | null {
  if (!id.startsWith("f:")) return null;
  const cut = id.lastIndexOf(":");
  if (cut <= 1) return null;
  const index = Number(id.slice(cut + 1));
  if (!Number.isInteger(index) || index < 0) return null;
  return { key: id.slice(2, cut), index };
}