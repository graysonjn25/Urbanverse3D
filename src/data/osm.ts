/**
 * OpenStreetMap (Overpass JSON) → typed features with explicit data provenance.
 * Rule: nothing here invents attributes. Missing values stay null and are labelled.
 */
import {
  joinWays, polygonArea, ringCentroid, ringPerimeter, ringSignedArea,
  type LonLat, type Ring,
} from "../lib/geo";

/** Assumed storey height used ONLY to derive height from building:levels. Documented in UI. */
export const STOREY_HEIGHT_M = 3.0;
/** Display-only height for buildings with no height or levels in OSM. Flagged as unknown. */
export const NOMINAL_UNKNOWN_HEIGHT_M = 3.0;

export type HeightSource = "osm-height" | "osm-levels" | "unknown";
export type Confidence = "high" | "medium" | "low";

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

export interface BuildingFeature {
  key: string; // "way/123"
  osmType: "way" | "relation";
  osmId: number;
  rings: Ring[]; // [outer, ...holes]
  tags: Record<string, string>;
  name: string | null;
  /** building=* value as mapped (null if just "yes") */
  buildingType: string | null;
  useCategory: UseCategory;
  levels: number | null;
  levelsSource: "osm" | "derived-from-height" | "unknown";
  height: number | null;
  minHeight: number;
  heightSource: HeightSource;
  /** height actually used to draw — equals height when known, nominal otherwise */
  displayHeight: number;
  confidence: Confidence;
  areaM2: number;
  perimeterM: number;
  centroid: LonLat;
  address: string | null;
}

export type UseCategory =
  | "residential" | "commercial" | "industrial" | "institutional"
  | "religious" | "transport" | "other" | "unknown";

export type RoadClass = "trunk" | "primary" | "secondary" | "tertiary" | "local" | "service" | "track";
export type PedClass = "footway" | "path" | "pedestrian" | "steps" | "cycleway";

export interface LineFeature {
  key: string;
  points: LonLat[];
  tags: Record<string, string>;
  name: string | null;
  kind: "road" | "pedestrian";
  roadClass?: RoadClass;
  pedClass?: PedClass;
}

export type AreaLayer = "landuse" | "green" | "public" | "water";
export interface AreaFeature {
  key: string;
  rings: Ring[];
  tags: Record<string, string>;
  name: string | null;
  layer: AreaLayer;
  category: string; // e.g. "residential", "park", "wood"
  areaM2: number;
}

export interface ParsedOsm {
  buildings: BuildingFeature[];
  lines: LineFeature[];
  areas: AreaFeature[];
}

/** Parse "12", "12 m", "12.5m", "40'", "40 ft", "12;14" → metres. */
export function parseLength(v: string | undefined): number | null {
  if (!v) return null;
  const first = v.split(";")[0].trim().toLowerCase().replace(",", ".");
  const ft = first.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)$/);
  if (ft) return +ft[1] * 0.3048;
  const ftin = first.match(/^(\d+)'\s*(\d+)"$/);
  if (ftin) return +ftin[1] * 0.3048 + +ftin[2] * 0.0254;
  const m = first.match(/^(-?\d+(?:\.\d+)?)\s*(?:m|metres|meters)?$/);
  if (m) {
    const n = +m[1];
    return Number.isFinite(n) && n >= 0 && n < 1000 ? n : null;
  }
  return null;
}

export function parseLevels(v: string | undefined): number | null {
  if (!v) return null;
  const n = parseFloat(v.split(";")[0].replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n < 300 ? n : null;
}

export interface HeightInfo {
  height: number | null;
  minHeight: number;
  heightSource: HeightSource;
  levels: number | null;
  levelsSource: BuildingFeature["levelsSource"];
  displayHeight: number;
  confidence: Confidence;
}

export function deriveHeight(tags: Record<string, string>): HeightInfo {
  const h = parseLength(tags.height) ?? parseLength(tags["building:height"]);
  const lv = parseLevels(tags["building:levels"]);
  const roofLv = parseLevels(tags["roof:levels"]) ?? 0;
  const minH =
    parseLength(tags.min_height) ??
    (parseLevels(tags["building:min_level"]) != null
      ? parseLevels(tags["building:min_level"])! * STOREY_HEIGHT_M
      : 0);

  if (h != null && h > 0) {
    return {
      height: h, minHeight: Math.min(minH, h), heightSource: "osm-height",
      levels: lv, levelsSource: lv != null ? "osm" : "unknown",
      displayHeight: h, confidence: "high",
    };
  }
  if (lv != null && lv > 0) {
    const dh = (lv + roofLv) * STOREY_HEIGHT_M;
    return {
      height: dh, minHeight: Math.min(minH, dh), heightSource: "osm-levels",
      levels: lv, levelsSource: "osm", displayHeight: dh, confidence: "medium",
    };
  }
  return {
    height: null, minHeight: 0, heightSource: "unknown",
    levels: null, levelsSource: "unknown",
    displayHeight: NOMINAL_UNKNOWN_HEIGHT_M, confidence: "low",
  };
}

const RESIDENTIAL = new Set(["residential", "house", "apartments", "detached", "semidetached_house", "terrace", "bungalow", "dormitory", "hut", "flats"]);
const COMMERCIAL = new Set(["commercial", "retail", "office", "hotel", "supermarket", "kiosk", "shop", "mall", "warehouse_retail"]);
const INDUSTRIAL = new Set(["industrial", "warehouse", "factory", "manufacture", "storage_tank", "hangar"]);
const INSTITUTIONAL = new Set(["school", "university", "college", "hospital", "clinic", "government", "public", "civic", "kindergarten", "fire_station", "police", "courthouse", "library"]);
const RELIGIOUS = new Set(["church", "mosque", "cathedral", "chapel", "temple", "religious", "shrine", "synagogue"]);
const TRANSPORT = new Set(["train_station", "transportation", "parking", "garage", "garages", "carport", "service"]);

/** Classify ONLY from mapped tags; "building=yes" with no other hint → unknown. */
export function classifyUse(tags: Record<string, string>): UseCategory {
  const b = tags.building ?? "";
  if (RESIDENTIAL.has(b)) return "residential";
  if (COMMERCIAL.has(b)) return "commercial";
  if (INDUSTRIAL.has(b)) return "industrial";
  if (INSTITUTIONAL.has(b)) return "institutional";
  if (RELIGIOUS.has(b)) return "religious";
  if (TRANSPORT.has(b)) return "transport";
  if (tags.amenity && /school|college|university|hospital|clinic|townhall|police|courthouse|library|fire_station/.test(tags.amenity)) return "institutional";
  if (tags.amenity === "place_of_worship") return "religious";
  if (tags.shop || tags.office || tags.tourism === "hotel" || tags.amenity === "bank" || tags.amenity === "restaurant") return "commercial";
  if (tags.craft || tags.industrial || tags.man_made === "works") return "industrial";
  if (b && b !== "yes") return "other";
  return "unknown";
}

function toLonLat(g: { lat: number; lon: number }[]): LonLat[] {
  return g.map((p) => [p.lon, p.lat] as LonLat);
}

function isClosed(pts: LonLat[]) {
  return pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
}

/** Ensure outer ring CCW and holes CW (consistent winding for triangulation). */
function normalise(rings: Ring[]): Ring[] {
  return rings.map((r, i) => {
    const ccw = ringSignedArea(r) > 0;
    return (i === 0) === ccw ? r : r.slice().reverse();
  });
}

function polygonsOf(el: OsmElement): Ring[][] {
  if (el.type === "way" && el.geometry) {
    const pts = toLonLat(el.geometry);
    return isClosed(pts) ? [normalise([pts])] : [];
  }
  if (el.type === "relation" && el.members) {
    const outers = joinWays(el.members.filter((m) => m.role === "outer" && m.geometry).map((m) => toLonLat(m.geometry!)));
    const inners = joinWays(el.members.filter((m) => m.role === "inner" && m.geometry).map((m) => toLonLat(m.geometry!)));
    // assign each inner ring to the first outer that contains its first vertex
    return outers.map((o) => {
      const holes = inners.filter((h) => pointInside(h[0], o));
      return normalise([o, ...holes]);
    });
  }
  return [];
}

function pointInside(pt: LonLat, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function addressOf(t: Record<string, string>): string | null {
  const parts = [
    [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "),
    t["addr:suburb"] ?? t["addr:district"],
    t["addr:city"],
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

const ROAD: Record<string, RoadClass> = {
  motorway: "trunk", motorway_link: "trunk", trunk: "trunk", trunk_link: "trunk",
  primary: "primary", primary_link: "primary",
  secondary: "secondary", secondary_link: "secondary",
  tertiary: "tertiary", tertiary_link: "tertiary",
  residential: "local", unclassified: "local", living_street: "local", road: "local",
  service: "service", track: "track",
};
const PED: Record<string, PedClass> = {
  footway: "footway", path: "path", pedestrian: "pedestrian", steps: "steps", cycleway: "cycleway", bridleway: "path",
};

const GREEN_LEISURE = new Set(["park", "garden", "nature_reserve", "recreation_ground"]);
const PUBLIC_LEISURE = new Set(["playground", "pitch", "sports_centre", "stadium"]);
const GREEN_NATURAL = new Set(["wood", "scrub", "grassland", "heath", "wetland"]);
const GREEN_LANDUSE = new Set(["forest", "grass", "meadow", "recreation_ground", "village_green", "cemetery", "orchard", "farmland", "allotments"]);

export function classifyArea(t: Record<string, string>): { layer: AreaLayer; category: string } | null {
  if (t.natural === "water" || t.landuse === "reservoir" || t.landuse === "basin") return { layer: "water", category: "water" };
  if (t.leisure && GREEN_LEISURE.has(t.leisure)) return { layer: "green", category: t.leisure };
  if (t.leisure && PUBLIC_LEISURE.has(t.leisure)) return { layer: "public", category: t.leisure };
  if (t.amenity === "marketplace") return { layer: "public", category: "marketplace" };
  if (t.place === "square" || (t.highway === "pedestrian" && t.area === "yes")) return { layer: "public", category: "square" };
  if (t.natural && GREEN_NATURAL.has(t.natural)) return { layer: "green", category: t.natural };
  if (t.natural === "beach") return { layer: "public", category: "beach" };
  if (t.landuse && GREEN_LANDUSE.has(t.landuse)) return { layer: "green", category: t.landuse };
  if (t.landuse) return { layer: "landuse", category: t.landuse };
  return null;
}

export function parseOverpass(json: { elements?: OsmElement[] }, skip?: Set<string>): ParsedOsm {
  const out: ParsedOsm = { buildings: [], lines: [], areas: [] };
  for (const el of json.elements ?? []) {
    const tags = el.tags ?? {};
    const key = `${el.type}/${el.id}`;
    if (skip?.has(key)) continue;

    if (tags.building && tags.building !== "no" && (el.type === "way" || el.type === "relation")) {
      const polys = polygonsOf(el);
      polys.forEach((rings, i) => {
        if (!rings.length) return;
        const h = deriveHeight(tags);
        const areaM2 = polygonArea(rings);
        if (areaM2 < 1) return;
        out.buildings.push({
          key: polys.length > 1 ? `${key}#${i}` : key,
          osmType: el.type as "way" | "relation",
          osmId: el.id,
          rings,
          tags,
          name: tags.name ?? null,
          buildingType: tags.building === "yes" ? null : tags.building,
          useCategory: classifyUse(tags),
          ...h,
          areaM2,
          perimeterM: ringPerimeter(rings[0]),
          centroid: ringCentroid(rings[0]),
          address: addressOf(tags),
        });
      });
      continue;
    }

    if (el.type === "way" && tags.highway && el.geometry && !(tags.area === "yes")) {
      const pts = toLonLat(el.geometry);
      if (pts.length < 2) continue;
      const rc = ROAD[tags.highway];
      const pc = PED[tags.highway];
      if (rc) out.lines.push({ key, points: pts, tags, name: tags.name ?? null, kind: "road", roadClass: rc });
      else if (pc) out.lines.push({ key, points: pts, tags, name: tags.name ?? null, kind: "pedestrian", pedClass: pc });
      continue;
    }

    const cls = classifyArea(tags);
    if (cls) {
      for (const rings of polygonsOf(el)) {
        if (!rings.length) continue;
        out.areas.push({ key, rings, tags, name: tags.name ?? null, ...cls, areaM2: polygonArea(rings) });
      }
    }
  }
  return out;
}
