import { Color } from "cesium";
import type { BuildingFeature, RoadClass, PedClass, UseCategory } from "../data/osm";

export type BuildingColorMode = "neutral" | "source" | "height" | "use" | "massing";

export const SOURCE_COLORS = {
  "osm-height": "#e3b65c",
  "osm-levels": "#79b0d8",
  unknown: "#59616b",
} as const;

export const USE_COLORS: Record<UseCategory, string> = {
  residential: "#e2c58f",
  commercial: "#e0766a",
  industrial: "#9c8ad6",
  institutional: "#5fb7c9",
  religious: "#79c690",
  transport: "#b0b6bd",
  other: "#c9bfae",
  unknown: "#59616b",
};

export const HEIGHT_STOPS: [number, string][] = [
  [0, "#2d5a7b"],
  [6, "#3f8fa6"],
  [12, "#62c2a2"],
  [24, "#c9d46a"],
  [45, "#f0a24b"],
  [80, "#e2504c"],
];

export const ROAD_COLORS: Record<RoadClass, string> = {
  trunk: "#ff6b4a",
  primary: "#ffa04a",
  secondary: "#ffd166",
  tertiary: "#e8e2a0",
  local: "#c4ccd4",
  service: "#8b96a1",
  track: "#9a8468",
};
export const ROAD_WIDTH: Record<RoadClass, number> = {
  trunk: 7, primary: 6, secondary: 5, tertiary: 4, local: 2.5, service: 1.8, track: 1.8,
};
export const PED_COLORS: Record<PedClass, string> = {
  footway: "#ff7ad9", path: "#d58cff", pedestrian: "#ff4fbf", steps: "#ffffff", cycleway: "#4fd1ff",
};

export const AREA_COLORS: Record<string, string> = {
  residential: "#e8c37a",
  commercial: "#e46d5f",
  retail: "#f08a6b",
  industrial: "#9b7fd8",
  railway: "#8e8e8e",
  construction: "#c59a6a",
  military: "#6d7a5a",
  education: "#5ab4d6",
  institutional: "#5ab4d6",
  religious: "#7fc79a",
  brownfield: "#a68a64",
  quarry: "#a89f93",
  port: "#6fa3c7",
  default: "#b9a988",
  // green
  park: "#4caf6a", garden: "#5cc17a", nature_reserve: "#2e8b57", recreation_ground: "#6cc47f",
  wood: "#2f7d4a", forest: "#2f7d4a", scrub: "#6b9a4a", grassland: "#8cc56a", grass: "#8cc56a",
  heath: "#9bb06a", wetland: "#4fa39a", meadow: "#9fd06e", cemetery: "#7aa58a", orchard: "#88b15a",
  farmland: "#c6d38a", allotments: "#a7c46e", village_green: "#86c56a",
  // public
  playground: "#ffb347", pitch: "#7bd389", sports_centre: "#5ccfb0", stadium: "#47b39c",
  marketplace: "#ff8a5c", square: "#f2d27e", beach: "#f3e2a9",
  water: "#3b8fd6",
};

export const ZONE_CLASSES = [
  { id: "residential", label: "Residential", color: "#f2c14e" },
  { id: "mixed", label: "Mixed use", color: "#f28c4e" },
  { id: "commercial", label: "Commercial", color: "#e8505b" },
  { id: "industrial", label: "Industrial", color: "#8f6ed5" },
  { id: "institutional", label: "Institutional", color: "#3fa7d6" },
  { id: "open", label: "Open space / green", color: "#4caf6a" },
  { id: "transport", label: "Transport", color: "#9aa5b1" },
] as const;
export type ZoneClass = (typeof ZONE_CLASSES)[number]["id"];

export function heightColor(h: number): string {
  for (let i = HEIGHT_STOPS.length - 1; i >= 0; i--) if (h >= HEIGHT_STOPS[i][0]) return HEIGHT_STOPS[i][1];
  return HEIGHT_STOPS[0][1];
}

export function buildingColor(b: BuildingFeature, mode: BuildingColorMode): Color {
  let hex: string;
  switch (mode) {
    case "source":
      hex = SOURCE_COLORS[b.heightSource];
      break;
    case "height":
      hex = b.heightSource === "unknown" ? SOURCE_COLORS.unknown : heightColor(b.displayHeight);
      break;
    case "use":
      hex = USE_COLORS[b.useCategory];
      break;
    default:
      hex = b.heightSource === "unknown" ? "#6a7078" : "#d8d0c2";
  }
  return Color.fromCssColorString(hex);
}

export function densityColor(v: number, metric: "coverage" | "far"): Color {
  // coverage 0..0.8, FAR 0..3
  const t = Math.max(0, Math.min(1, metric === "coverage" ? v / 0.8 : v / 3));
  const stops = ["#1b3a4b", "#2f6f73", "#6fae63", "#e9c46a", "#e76f51", "#b5179e"];
  const idx = Math.min(stops.length - 1, Math.floor(t * (stops.length - 1) + 0.5));
  return Color.fromCssColorString(stops[idx]).withAlpha(0.55);
}

/** Massing style: warm stone walls, darker roof slab, grey unknown-height blocks. */
export const MASSING_COLORS = {
  wall: "#d9cfbf",
  wallLight: "#e1d8ca",
  wallDark: "#d0c5b4",
  roof: "#a89e90",
  unknown: "#6a7078",
} as const;

/** Very slight alternation between storeys so the layers read even without the recess. */
export function slabColor(index: number): Color {
  return Color.fromCssColorString(index % 2 === 0 ? MASSING_COLORS.wallLight : MASSING_COLORS.wallDark);
}
