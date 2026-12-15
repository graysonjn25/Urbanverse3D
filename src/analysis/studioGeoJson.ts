import type { AreaData } from "./areaExport";
import type { ContourLine } from "./contours";
import { classifyNolli, type NolliClass } from "./nolli";
import type { Grid } from "./contours";
import { densityGrid, landUseMixGrid, pointInRing, ringBBox, ringCentroid } from "../lib/geo";

export interface StudioFeature { type:"Feature"; geometry:{type:string;coordinates:unknown}; properties:Record<string,unknown> }
export function areaToStudioGeoJson(area:AreaData,contours:ContourLine[]=[],overrides:Record<string,NolliClass>={},reaches:{minutes:number;ring:[number,number][]}[]=[],slope:Grid|null=null):string {
  const features:StudioFeature[]=[];
  for(const b of area.buildings)features.push({type:"Feature",geometry:{type:"MultiPolygon",coordinates:[b.rings]},properties:{layer:"buildings",nolli_layer:Object.keys(overrides).length?(classifyNolli(b.tags,overrides[b.key])==="public"?"NOLLI_PUBLIC":"NOLLI_PRIVATE"):null,osm_key:b.key,name:b.name,use:b.useCategory,height_m:b.height,height_source:b.heightSource,levels:b.levels,area_m2:b.areaM2,tags:b.tags}});
  for(const l of area.lines)features.push({type:"Feature",geometry:{type:"LineString",coordinates:l.points},properties:{layer:l.kind,osm_key:l.key,name:l.name,road_class:l.roadClass??null,pedestrian_class:l.pedClass??null,tags:l.tags}});
  for(const a of area.areas)features.push({type:"Feature",geometry:{type:"MultiPolygon",coordinates:[a.rings]},properties:{layer:a.layer,osm_key:a.key,name:a.name,category:a.category,area_m2:a.areaM2,tags:a.tags}});
  features.push({type:"Feature",geometry:{type:"Polygon",coordinates:[area.ring]},properties:{layer:"site-boundary",derived:true}});
  for(const c of contours)features.push({type:"Feature",geometry:{type:"LineString",coordinates:c.points},properties:{layer:"contours",elevation_m:c.elevation,source:"AWS Terrarium approximate DEM"}});
  for(const r of reaches)features.push({type:"Feature",geometry:{type:"Polygon",coordinates:[[...r.ring,r.ring[0]]]},properties:{layer:`isochrone-${r.minutes}-minutes`,minutes:r.minutes,speed_kmh:4.8,geometry_method:"buffered network convex hull approximation"}});
  const bbox=ringBBox(area.ring);for(const c of densityGrid(area.buildings.map(b=>({centroid:b.centroid,areaM2:b.areaM2,levels:b.levels})),bbox,100)){const [w,s,e,n]=c.bbox,cx=(w+e)/2,cy=(s+n)/2;if(!pointInRing([cx,cy],area.ring))continue;const ww=Math.max(w,bbox[0]),ss=Math.max(s,bbox[1]),ee=Math.min(e,bbox[2]),nn=Math.min(n,bbox[3]);features.push({type:"Feature",geometry:{type:"Polygon",coordinates:[[[ww,ss],[ee,ss],[ee,nn],[ww,nn],[ww,ss]]]},properties:{layer:"density-grid",cell_size_m:100,building_coverage_ratio:c.coverage,floor_area_ratio:c.far,building_count:c.buildings,known_storey_share:c.floorsKnownShare,derived:true}});}
  for(const c of landUseMixGrid(area.areas.map(a=>({centroid:ringCentroid(a.rings[0]),category:a.category})),bbox,250)){const [w,s,e,n]=c.bbox,cx=(w+e)/2,cy=(s+n)/2;if(!pointInRing([cx,cy],area.ring))continue;features.push({type:"Feature",geometry:{type:"Polygon",coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]},properties:{layer:"landuse-mix-grid",cell_size_m:250,entropy:c.entropy,classes:c.counts,mapped_feature_count:c.total,derived:true}});}
  if(slope){const stride=4;for(let y=0;y<slope.height-stride;y+=stride)for(let x=0;x<slope.width-stride;x+=stride){const i=y*slope.width+x,v=slope.values[i],west=slope.origin[0]+x*slope.step[0],east=slope.origin[0]+(x+stride)*slope.step[0],north=slope.origin[1]+y*slope.step[1],south=slope.origin[1]+(y+stride)*slope.step[1];if(!Number.isFinite(v)||!pointInRing([(west+east)/2,(north+south)/2],area.ring))continue;features.push({type:"Feature",geometry:{type:"Polygon",coordinates:[[[west,north],[east,north],[east,south],[west,south],[west,north]]]},properties:{layer:"terrain-slope",slope_degrees:v,cell_resolution_m:30,source:"AWS Terrarium approximate DEM",derived:true}});}}
  return JSON.stringify({type:"FeatureCollection",name:"Urbanverse Studio layers",features},null,2);
}
