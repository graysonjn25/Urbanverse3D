import { describe, expect, it } from "vitest";
import { areaSelectionMetrics, densityGrid, haversine, joinWays, pointInPolygon, polygonArea, radiusRing, ringArea, ringCentroid, type Ring } from "../src/lib/geo";

// ~100 m × 100 m square near Kariakoo
const lat = -6.8235, lon = 39.2735;
const dLat = 100 / 111_195;
const dLon = 100 / (111_195 * Math.cos((lat * Math.PI) / 180));
const square: Ring = [[lon, lat], [lon + dLon, lat], [lon + dLon, lat + dLat], [lon, lat + dLat], [lon, lat]];

describe("geo", () => {
  it("computes selection metrics from a closed polygon", () => {
    const m = areaSelectionMetrics(square);
    expect(m.areaM2).toBeCloseTo(10_000, -2);
    expect(m.perimeterM).toBeCloseTo(400, -1);
    expect(m.bbox[0]).toBe(lon);
    expect(m.centroid[1]).toBeCloseTo(lat + dLat / 2, 7);
  });
  it("builds a closed radius selection ring with the requested radius", () => {
    const ring = radiusRing([lon, lat], 500);
    expect(ring).toHaveLength(65);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(haversine([lon, lat], ring[0])).toBeCloseTo(500, 0);
  });
  it("haversine: 1° latitude ≈ 111 km", () => {
    expect(haversine([39, -6], [39, -7]) / 1000).toBeCloseTo(111.2, 0);
  });
  it("ring area of 100 m square ≈ 10 000 m²", () => {
    expect(ringArea(square)).toBeGreaterThan(9950);
    expect(ringArea(square)).toBeLessThan(10050);
  });
  it("holes are subtracted", () => {
    const hole: Ring = square.map(([x, y]) => [lon + (x - lon) * 0.5 + dLon * 0.25, lat + (y - lat) * 0.5 + dLat * 0.25]);
    expect(polygonArea([square, hole])).toBeCloseTo(7500, -2);
  });
  it("centroid is the middle", () => {
    const c = ringCentroid(square);
    expect(c[0]).toBeCloseTo(lon + dLon / 2, 7);
    expect(c[1]).toBeCloseTo(lat + dLat / 2, 7);
  });
  it("point in polygon respects holes", () => {
    const hole: Ring = [[lon + dLon * 0.4, lat + dLat * 0.4], [lon + dLon * 0.6, lat + dLat * 0.4], [lon + dLon * 0.6, lat + dLat * 0.6], [lon + dLon * 0.4, lat + dLat * 0.6], [lon + dLon * 0.4, lat + dLat * 0.4]];
    expect(pointInPolygon([lon + dLon * 0.1, lat + dLat * 0.1], [square, hole])).toBe(true);
    expect(pointInPolygon([lon + dLon * 0.5, lat + dLat * 0.5], [square, hole])).toBe(false);
    expect(pointInPolygon([lon - dLon, lat], [square])).toBe(false);
  });
  it("joins split multipolygon ways into a ring", () => {
    const rings = joinWays([[square[0], square[1], square[2]], [square[4], square[3], square[2]]]);
    expect(rings).toHaveLength(1);
    expect(ringArea(rings[0])).toBeCloseTo(ringArea(square), -1);
  });
  it("density grid: coverage and FAR use only known floors", () => {
    const cells = densityGrid(
      [
        { centroid: [lon + dLon * 0.2, lat + dLat * 0.2], areaM2: 2000, levels: 3 },
        { centroid: [lon + dLon * 0.7, lat + dLat * 0.7], areaM2: 1000, levels: null },
      ],
      [lon, lat, lon + dLon * 0.999, lat + dLat * 0.999],
      100,
    );
    expect(cells).toHaveLength(1);
    expect(cells[0].coverage).toBeCloseTo(0.3, 1);
    expect(cells[0].far).toBeCloseTo(0.6, 1);
    expect(cells[0].floorsKnownShare).toBe(0.5);
  });
});
