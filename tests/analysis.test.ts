import { describe, expect, it } from "vitest";
import { classifyNolli } from "../src/analysis/nolli";
import { projectUtm, utmZone } from "../src/analysis/utm";
import { writeDxf } from "../src/analysis/dxf";
import { walkingTimes } from "../src/analysis/network";
import { marchingSquares, slopeGrid, clipContoursToRing } from "../src/analysis/contours";
import { parseProject } from "../src/analysis/project";
import { renderAnalysisSvg } from "../src/analysis/svg";
import { landUseEntropy, landUseMixGrid, blockAreaStats } from "../src/lib/geo";
import { lonLatToTile } from "../src/data/terrarium";
import { metresToMillimetresAtScale, millimetresToMetresAtScale, fitScaleDenominator, sheetSizeMm, scaleForSheet } from "../src/analysis/printScale";
import { placeLabels } from "../src/analysis/labels";
import { areaToSvg } from "../src/analysis/areaExport";
import { stitchContours } from "../src/analysis/contours";
import { buildWalkingGraph, snapWalkingNode, walkingReachEnvelope, roadIntersections, polygonizeRoadBlocks } from "../src/analysis/network";
import { writeGlb, writeObj, writeTerrainGlb, writeTerrainObj } from "../src/analysis/meshExport";
import { areaToStudioGeoJson } from "../src/analysis/studioGeoJson";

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
  it("builds walkable OSM line graphs, excludes motorways without sidewalks, and snaps",()=>{
    const {graph,nodes}=buildWalkingGraph([
      {kind:"road",roadClass:"primary",points:[[0,0],[10,0]]},
      {kind:"road",roadClass:"motorway",points:[[10,0],[20,0]]},
      {kind:"road",roadClass:"trunk",tags:{sidewalk:"both"},points:[[20,0],[30,0]]},
      {kind:"pedestrian",points:[[10,0],[10,10]]},
    ],p=>p);
    expect(Object.keys(graph)).toHaveLength(5);expect(graph["0,0"][0].metres).toBe(10);expect(graph["10,0"]).toHaveLength(2);expect(snapWalkingNode(nodes,[9,1])?.id).toBe("10,0");
    expect(walkingReachEnvelope(graph,nodes,"0,0",[0.1])[0].reachableNodes).toBe(1);
    expect(walkingReachEnvelope(graph,nodes,"0,0",[1])[0].reachableNodes).toBe(3);
  });
  it("finds junctions and polygonizes enclosed road blocks from mapped vertices",()=>{
    const site:[[number,number],[number,number],[number,number],[number,number],[number,number]]=[[0,0],[.01,0],[.01,.01],[0,.01],[0,0]],roads=[
      {kind:"road",points:[[.002,.002],[.005,.002],[.008,.002]] as [number,number][]},{kind:"road",points:[[.008,.002],[.008,.008]] as [number,number][]},
      {kind:"road",points:[[.008,.008],[.005,.008],[.002,.008]] as [number,number][]},{kind:"road",points:[[.002,.008],[.002,.002]] as [number,number][]},
      {kind:"road",points:[[.005,.002],[.005,.008]] as [number,number][]},
    ];
    expect(roadIntersections(roads).length).toBe(2);expect(polygonizeRoadBlocks(roads,site).length).toBe(2);
  });
  it("extracts contour segments from a small elevation grid", () => {
    const lines = marchingSquares({ width:2,height:2,values:[0,2,0,2],origin:[0,0],step:[1,1] },1);
    expect(lines.length).toBeGreaterThan(0); expect(lines.every(l=>l.points.length===2)).toBe(true);
  });
  it("derives a finite slope-angle grid from Terrarium elevations",()=>{
    const flat=slopeGrid({width:2,height:2,values:[8,8,8,8],origin:[39,-7],step:[0.0001,-0.0001]});expect(flat.values.every(v=>v===0)).toBe(true);
    const incline=slopeGrid({width:3,height:3,values:[0,1,2,0,1,2,0,1,2],origin:[39,-7],step:[0.0001,-0.0001]});expect(incline.values[4]).toBeGreaterThan(0);
  });
  it("clips terrain isolines to a site polygon at exact boundary crossings",()=>{
    const clipped=clipContoursToRing([{elevation:5,points:[[-1,0.5],[2,0.5]]}],[[0,0],[1,0],[1,1],[0,1],[0,0]]);
    expect(clipped).toHaveLength(1);expect(clipped[0].points[0][0]).toBeCloseTo(0);expect(clipped[0].points.at(-1)?.[0]).toBeCloseTo(1);
  });
  it("migrates v1 projects to v2 and validates imports", () => {
    const p={version:1,savedAt:"2026-12-15",name:"test",layers:{roads:true},annotations:[],zones:[]};
    expect(parseProject(JSON.stringify(p)).version).toBe(2); expect(parseProject(JSON.stringify(p)).studio).toEqual({});
  });
  it("renders an SVG with title, attribution, north arrow and map polygon",()=>{
    const svg=renderAnalysisSvg([{ring:[[0,0],[1,0],[1,1],[0,0]],fill:"#000"}],300,200,"Figure ground");
    expect(svg).toContain("Figure ground"); expect(svg).toContain("Source: OpenStreetMap"); expect(svg).toContain("<polygon");
  });
  it("calculates land-use entropy and block summary without inventing inputs",()=>{
    expect(landUseEntropy({residential:5})).toBeCloseTo(0); expect(landUseEntropy({a:1,b:1})).toBeCloseTo(Math.log(2));
    expect(blockAreaStats([10,20,30]).medianM2).toBe(20);
    const mix=landUseMixGrid([{centroid:[39.270,-6.820],category:"residential"},{centroid:[39.2702,-6.820],category:"commercial"}], [39.269,-6.821,39.272,-6.819],250);
    expect(mix.length).toBeGreaterThan(0);expect(mix.some(c=>c.entropy>0)).toBe(true);
  });
  it("maps Dar es Salaam to the expected world tile column",()=>{
    expect(lonLatToTile(39.27,-6.82,10)[0]).toBe(623);
  });
  it("converts print scale lengths and avoids overlapping labels",()=>{
    expect(metresToMillimetresAtScale(100,1000)).toBe(100);
    expect(millimetresToMetresAtScale(100,1000)).toBe(100);
    expect(sheetSizeMm("A3","landscape")).toEqual([420,297]);expect(fitScaleDenominator(100,50,"A3","landscape")).toBe(264);
    expect(scaleForSheet(100,50,"A3","landscape","1:500").widthMm).toBeCloseTo(218.18,1);expect(scaleForSheet(100,50,"A3","landscape","1:100").fits).toBe(false);
    expect(placeLabels([{x:0,y:0,width:20,height:8,text:"a"},{x:5,y:2,width:20,height:8,text:"b"}])).toHaveLength(1);
  });
  it("writes editable Inkscape layer groups for the area SVG",()=>{
    const svg=areaToSvg({buildings:[],lines:[],areas:[],ring:[[39,-7],[39.001,-7],[39.001,-6.999],[39,-7]]},"figure-ground");
    expect(svg).toContain('id="layer-buildings"');expect(svg).toContain('inkscape:groupmode="layer"');expect(svg).toContain('id="layer-site-boundary"');
  });
  it("stitches marching-square segments into continuous contour lines",()=>{
    const lines=stitchContours([{elevation:5,points:[[0,0],[1,0]]},{elevation:5,points:[[2,0],[1,0]]},{elevation:10,points:[[1,0],[1,1]]}]);
    expect(lines).toHaveLength(2);expect(lines.find(l=>l.elevation===5)?.points).toEqual([[0,0],[1,0],[2,0]]);
  });
  it("writes OBJ faces and binary glTF with valid headers and vertex counts",()=>{
    const buildings=[{id:"b1",ring:[[0,0],[10,0],[10,10],[0,10],[0,0]] as [number,number][],heightM:9}];
    const obj=writeObj(buildings);expect(obj.match(/^v /gm)).toHaveLength(8);expect(obj).toContain("\nf ");
    const glb=writeGlb(buildings),view=new DataView(glb);expect(view.getUint32(0,true)).toBe(0x46546c67);expect(view.getUint32(4,true)).toBe(2);expect(view.getUint32(8,true)).toBe(glb.byteLength);
    const jsonLength=view.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,jsonLength)).trim());expect(json.accessors[0].count).toBe(8);expect(json.accessors[1].count).toBeGreaterThan(0);
  });
  it("exports terrain grids as sampled OBJ and binary glTF meshes",()=>{
    const grid={width:3,height:3,values:[1,2,3,2,3,4,3,4,5],origin:[39,-7] as [number,number],step:[0.001,-0.001] as [number,number]};
    const obj=writeTerrainObj(grid,1);expect(obj.match(/^v /gm)).toHaveLength(9);expect(obj.match(/^f /gm)).toHaveLength(8);
    const glb=writeTerrainGlb(grid,1),view=new DataView(glb);expect(view.getUint32(0,true)).toBe(0x46546c67);expect(view.getUint32(8,true)).toBe(glb.byteLength);
  });
  it("exports OSM area layers and elevation-tagged contours to GeoJSON and DXF",()=>{
    const sample=parseOverpass({elements:[{type:"way",id:1,tags:{highway:"primary"},geometry:[{lon:39.269,lat:-6.82},{lon:39.27,lat:-6.82}]}]});
    const sampleArea={...sample,ring:[[39.268,-6.822],[39.275,-6.822],[39.275,-6.818],[39.268,-6.818],[39.268,-6.822]] as [number,number][]};
    const contours=[{elevation:10,points:[[39.269,-6.82],[39.27,-6.82]] as [number,number][]}];
    const reach=[{minutes:5,ring:[[39.269,-6.82],[39.27,-6.82],[39.269,-6.82]] as [number,number][]}];
    const geo=JSON.parse(areaToStudioGeoJson(sampleArea,contours,{},reach));expect(geo.type).toBe("FeatureCollection");expect(geo.features.some((f:{properties:{layer:string}})=>f.properties.layer==="contours")).toBe(true);expect(geo.features.some((f:{properties:{layer:string}})=>f.properties.layer==="isochrone-5-minutes")).toBe(true);
    const dxf=areaToDxf(sampleArea,contours,{},reach).dxf;expect(dxf).toContain("CONTOURS_INDEX");expect(dxf).toContain("CONTOUR_LABELS");expect(dxf).toContain("ISOCHRONE_5_MIN");expect(dxf).toContain("10 m");
  });
});

import { areaToDxf } from "../src/analysis/areaExport";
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
    const overridden=areaToSvg(area,"nolli",{"way/2":"public"});expect(overridden).toContain('id="layer-nolli-public"');expect(overridden).toContain('id="layer-nolli-private"');
  });
});
