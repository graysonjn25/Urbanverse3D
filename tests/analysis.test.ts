import { describe, expect, it } from "vitest";
import { classifyNolli } from "../src/analysis/nolli";
import { projectUtm, utmZone } from "../src/analysis/utm";
import { writeDxf } from "../src/analysis/dxf";
import { walkingTimes } from "../src/analysis/network";
import { marchingSquares } from "../src/analysis/contours";
import { parseProject, saveProject, loadProjects } from "../src/analysis/project";
import { renderAnalysisSvg } from "../src/analysis/svg";
import { landUseEntropy, blockAreaStats } from "../src/lib/geo";
import { lonLatToTile } from "../src/data/terrarium";

describe("analysis helpers", () => {
  it("classifies public interiors from explicit mapped tags and respects overrides", () => {
    expect(classifyNolli({ amenity: "library" })).toBe("public");
    expect(classifyNolli({ building: "yes" })).toBe("private");
    expect(classifyNolli({ building: "mosque" }, "private")).toBe("private");
  });
  it("projects Dar es Salaam in UTM 37S", () => {
    expect(utmZone(39.27)).toBe(37);
    const [e,n] = projectUtm([39.27,-6.82]);
    expect(e).toBeGreaterThan(500000); expect(e).toBeLessThan(600000);
    expect(n).toBeGreaterThan(9_200_000); expect(n).toBeLessThan(9_300_000);
  });
  it("writes meter-unit DXF with named layers", () => {
    const dxf = writeDxf([{ layer: "BUILDINGS", points: [[0,0],[10,0],[10,10],[0,0]] }]);
    expect(dxf).toContain("$INSUNITS\r\n70\r\n6"); expect(dxf).toContain("BUILDINGS"); expect(dxf.endsWith("0\r\nEOF\r\n")).toBe(true);
  });
  it("computes walking travel times with Dijkstra", () => {
    const t = walkingTimes({ a: [{to:"b",metres:100},{to:"c",metres:500}], b: [{to:"c",metres:100}] }, "a");
    expect(t.get("c")).toBeCloseTo(150, 0);
  });
  it("extracts contour segments from a small elevation grid", () => {
    const lines = marchingSquares({ width:2,height:2,values:[0,2,0,2],origin:[0,0],step:[1,1] },1);
    expect(lines.length).toBeGreaterThan(0); expect(lines.every(l=>l.points.length===2)).toBe(true);
  });
  it("round trips saved local projects and validates imports", () => {
    const values: Record<string,string>={}; const storage={getItem:(k:string)=>values[k]??null,setItem:(k:string,v:string)=>{values[k]=v;}} as Storage;
    const p={version:1 as const,savedAt:"2026-12-15",name:"test",layers:{roads:true},annotations:[],zones:[]};
    saveProject(p,storage); expect(loadProjects(storage).test.layers.roads).toBe(true); expect(parseProject(JSON.stringify(p)).name).toBe("test");
  });
  it("renders an SVG with title, attribution, north arrow and map polygon",()=>{
    const svg=renderAnalysisSvg([{ring:[[0,0],[1,0],[1,1],[0,0]],fill:"#000"}],300,200,"Figure ground");
    expect(svg).toContain("Figure ground"); expect(svg).toContain("Source: OpenStreetMap"); expect(svg).toContain("<polygon");
  });
  it("calculates land-use entropy and block summary without inventing inputs",()=>{
    expect(landUseEntropy({residential:5})).toBeCloseTo(0); expect(landUseEntropy({a:1,b:1})).toBeCloseTo(Math.log(2));
    expect(blockAreaStats([10,20,30]).medianM2).toBe(20);
  });
  it("maps Dar es Salaam to the expected world tile column",()=>{
    expect(lonLatToTile(39.27,-6.82,10)[0]).toBe(623);
  });
});

import { areaToDxf, areaToSvg } from "../src/analysis/areaExport";
import { parseOverpass } from "../src/data/osm";
describe("area exports from real OSM features", () => {
  const sq = (x: number, y: number, d = 0.0003) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]].map(([lon, lat]) => ({ lon, lat }));
  const parsed = parseOverpass({ elements: [
    { type: "way", id: 1, tags: { building: "yes", "building:levels": "4" }, geometry: sq(39.27, -6.82) },
    { type: "way", id: 2, tags: { building: "yes" }, geometry: sq(39.271, -6.82) },
    { type: "way", id: 3, tags: { building: "mosque" }, geometry: sq(39.272, -6.82) },
    { type: "way", id: 4, tags: { highway: "primary" }, geometry: [{ lon: 39.269, lat: -6.8205 }, { lon: 39.274, lat: -6.8205 }] },
  ] });
  const area = { ...parsed, ring: [[39.268, -6.822], [39.275, -6.822], [39.275, -6.818], [39.268, -6.818], [39.268, -6.822]] as [number, number][] };
  it("DXF: known heights become thickness, unknown stay flat on their own layer, roads open", () => {
    const { dxf, zone, counts } = areaToDxf(area);
    expect(zone).toBe("UTM 37S");
    expect(counts.BUILDINGS).toBe(1);            // only the 4-floor building has height data
    expect(counts.BUILDINGS_HEIGHT_UNKNOWN).toBe(2); // untagged house + mosque stay flat
    expect(dxf).toContain("\r\n39\r\n12\r\n"); // 4 floors × 3 m
    expect(dxf).toMatch(/ROADS_PRIMARY\r\n66\r\n1\r\n10\r\n0\r\n20\r\n0\r\n30\r\n0\r\n70\r\n0/);
  });
  it("Nolli marks tagged public buildings white and states the caveat", () => {
    const svg = areaToSvg(area, "nolli");
    expect(svg).toContain("Approximate Nolli");
    expect(svg).toContain("1 building(s) shown as public");
    expect(svg).toContain(" m</text>");
  });
});
