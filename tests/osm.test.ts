import { describe, expect, it } from "vitest";
import { classifyArea, classifyUse, deriveHeight, parseLength, parseOverpass, type OsmElement } from "../src/data/osm";
import { buildQuery } from "../src/data/overpass";

const sq = (x: number, y: number, d = 0.0005) => [
  { lon: x, lat: y }, { lon: x + d, lat: y }, { lon: x + d, lat: y + d }, { lon: x, lat: y + d }, { lon: x, lat: y },
];

describe("height parsing", () => {
  it("parses metres, feet and lists", () => {
    expect(parseLength("12")).toBe(12);
    expect(parseLength("12.5 m")).toBe(12.5);
    expect(parseLength("40'")).toBeCloseTo(12.19, 2);
    expect(parseLength("12;14")).toBe(12);
    expect(parseLength("tall")).toBeNull();
    expect(parseLength(undefined)).toBeNull();
  });
  it("explicit height = high confidence", () => {
    const h = deriveHeight({ building: "yes", height: "35" });
    expect(h).toMatchObject({ height: 35, heightSource: "osm-height", confidence: "high" });
  });
  it("levels-derived = medium confidence, 3 m per storey", () => {
    const h = deriveHeight({ building: "apartments", "building:levels": "8" });
    expect(h).toMatchObject({ height: 24, heightSource: "osm-levels", levels: 8, confidence: "medium" });
  });
  it("no data = unknown, never invented", () => {
    const h = deriveHeight({ building: "yes" });
    expect(h.height).toBeNull();
    expect(h.levels).toBeNull();
    expect(h.heightSource).toBe("unknown");
    expect(h.confidence).toBe("low");
  });
});

describe("classification", () => {
  it("uses only mapped tags", () => {
    expect(classifyUse({ building: "yes" })).toBe("unknown");
    expect(classifyUse({ building: "apartments" })).toBe("residential");
    expect(classifyUse({ building: "yes", shop: "supermarket" })).toBe("commercial");
    expect(classifyUse({ building: "mosque" })).toBe("religious");
    expect(classifyUse({ building: "yes", amenity: "hospital" })).toBe("institutional");
  });
  it("areas map to planning layers", () => {
    expect(classifyArea({ leisure: "park" })).toEqual({ layer: "green", category: "park" });
    expect(classifyArea({ amenity: "marketplace" })).toEqual({ layer: "public", category: "marketplace" });
    expect(classifyArea({ landuse: "commercial" })).toEqual({ layer: "landuse", category: "commercial" });
    expect(classifyArea({ natural: "water" })?.layer).toBe("water");
    expect(classifyArea({ highway: "residential" })).toBeNull();
  });
});

describe("parseOverpass", () => {
  const elements: OsmElement[] = [
    { type: "way", id: 1, tags: { building: "yes", "building:levels": "4", name: "Test House" }, geometry: sq(39.27, -6.82) },
    { type: "way", id: 2, tags: { building: "yes" }, geometry: sq(39.271, -6.82) },
    { type: "way", id: 3, tags: { highway: "primary", name: "Morogoro Road" }, geometry: [{ lon: 39.27, lat: -6.82 }, { lon: 39.28, lat: -6.82 }] },
    { type: "way", id: 4, tags: { highway: "footway" }, geometry: [{ lon: 39.27, lat: -6.821 }, { lon: 39.271, lat: -6.821 }] },
    { type: "way", id: 5, tags: { leisure: "park" }, geometry: sq(39.272, -6.82, 0.002) },
    { type: "way", id: 6, tags: { building: "yes" }, geometry: [{ lon: 39.27, lat: -6.82 }, { lon: 39.271, lat: -6.82 }] }, // not closed
    {
      type: "relation", id: 7, tags: { building: "yes", type: "multipolygon", height: "20" },
      members: [
        { type: "way", role: "outer", geometry: sq(39.275, -6.82, 0.001).slice(0, 3) },
        { type: "way", role: "outer", geometry: sq(39.275, -6.82, 0.001).slice(2) },
        { type: "way", role: "inner", geometry: sq(39.2753, -6.8197, 0.0003) },
      ],
    },
  ];
  const out = parseOverpass({ elements });

  it("extracts closed building footprints only", () => {
    expect(out.buildings.map((b) => b.key).sort()).toEqual(["relation/7", "way/1", "way/2"]);
  });
  it("keeps provenance", () => {
    const b1 = out.buildings.find((b) => b.osmId === 1)!;
    expect(b1.name).toBe("Test House");
    expect(b1.heightSource).toBe("osm-levels");
    expect(b1.areaM2).toBeGreaterThan(2500);
    const b2 = out.buildings.find((b) => b.osmId === 2)!;
    expect(b2.heightSource).toBe("unknown");
    expect(b2.buildingType).toBeNull();
  });
  it("assembles multipolygon with courtyard", () => {
    const r = out.buildings.find((b) => b.osmId === 7)!;
    expect(r.rings).toHaveLength(2);
    expect(r.height).toBe(20);
  });
  it("splits roads and pedestrian ways", () => {
    expect(out.lines.find((l) => l.key === "way/3")).toMatchObject({ kind: "road", roadClass: "primary" });
    expect(out.lines.find((l) => l.key === "way/4")).toMatchObject({ kind: "pedestrian", pedClass: "footway" });
  });
  it("captures green areas", () => {
    expect(out.areas).toHaveLength(1);
    expect(out.areas[0].layer).toBe("green");
  });
  it("skips already-loaded keys", () => {
    expect(parseOverpass({ elements }, new Set(["way/1"])).buildings.some((b) => b.key === "way/1")).toBe(false);
  });
});

describe("overpass query", () => {
  it("builds a bbox query (s,w,n,e)", () => {
    const q = buildQuery(-6.83, 39.27, -6.82, 39.28);
    expect(q).toContain('way["building"](-6.83000,39.27000,-6.82000,39.28000)');
    expect(q).toContain("out tags geom;");
  });
});
