import { describe, expect, it } from "vitest";
import { floorsFor, floorSlabs, floorsSource, massingLayout, parseFloorId, floorId, RECESS_M } from "../src/lib/massing";
import { deriveHeight } from "../src/data/osm";

describe("floorsFor", () => {
  it("uses OSM levels first", () => {
    expect(floorsFor(deriveHeight({ building: "yes", "building:levels": "5", height: "20" }))).toBe(5);
  });
  it("derives from height when no levels", () => {
    expect(floorsFor(deriveHeight({ building: "yes", height: "31" }))).toBe(10);
    expect(floorsSource(deriveHeight({ building: "yes", height: "31" }))).toBe("derived-from-height");
  });
  it("unknown height → null, never invented", () => {
    expect(floorsFor(deriveHeight({ building: "yes" }))).toBeNull();
    expect(floorSlabs(deriveHeight({ building: "yes" }), 0)).toEqual([]);
  });
});

describe("floorSlabs", () => {
  it("3 m pitch with a 0.2 m recess", () => {
    const s = floorSlabs(deriveHeight({ building: "yes", "building:levels": "3" }), 10);
    expect(s).toHaveLength(3);
    expect(s[1].bottom).toBeCloseTo(13);
    expect(s[1].top).toBeCloseTo(15.8);
    expect(s[2].bottom - s[1].top).toBeCloseTo(RECESS_M);
  });
});

describe("massingLayout", () => {
  it("never exceeds the real height and closes with a roof slab", () => {
    const h = deriveHeight({ building: "yes", "building:levels": "4", height: "11" }); // 4 floors but only 11 m tall
    const l = massingLayout(h, 0);
    const top = Math.max(...l.slabs.map((x) => x.top), l.roof?.top ?? 0);
    expect(top).toBeCloseTo(11);
    expect(l.roof).not.toBeNull();
  });
  it("unknown height has no slabs and no roof", () => {
    expect(massingLayout(deriveHeight({ building: "yes" }), 0)).toEqual({ floors: null, slabs: [], roof: null });
  });
});

describe("ids", () => {
  it("round-trips floor ids, including relation keys with #", () => {
    expect(parseFloorId(floorId("way/123", 4))).toEqual({ key: "way/123", index: 4 });
    expect(parseFloorId(floorId("relation/9#1", 0))).toEqual({ key: "relation/9#1", index: 0 });
    expect(parseFloorId("b:way/1")).toBeNull();
  });
});
