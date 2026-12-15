import { decodeTerrariumImageData, type ElevationTileSamples } from "../lib/geo";
import type { Grid } from "../analysis/contours";
export function lonLatToTile(lon:number,lat:number,zoom:number):[number,number]{const n=2**zoom;const x=Math.floor((lon+180)/360*n);const r=lat*Math.PI/180;const y=Math.floor((1-Math.asinh(Math.tan(r))/Math.PI)/2*n);return [Math.max(0,Math.min(n-1,x)),Math.max(0,Math.min(n-1,y))];}
/** Fetch one open Terrarium tile, respecting abort and reporting source failures. */
export async function fetchTerrariumTile(z:number,x:number,y:number,signal?:AbortSignal):Promise<ElevationTileSamples>{
  const res=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,{signal});
  if(!res.ok)throw new Error(`Terrarium tile unavailable (${res.status})`);
  const bitmap=await createImageBitmap(await res.blob());
  const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas is unavailable for DEM decoding");ctx.drawImage(bitmap,0,0);bitmap.close();
  return decodeTerrariumImageData(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
}

/** Fetch a small tile mosaic covering a site's bounding box and stitch shared edge pixels. */
export async function fetchTerrariumGrid(ring:[number,number][],z=13,signal?:AbortSignal):Promise<Grid>{
  if(ring.length<3)throw new Error("A site ring is required to load terrain");
  const xs=ring.map(p=>lonLatToTile(p[0],p[1],z)[0]),ys=ring.map(p=>lonLatToTile(p[0],p[1],z)[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),count=(x1-x0+1)*(y1-y0+1);
  if(count>16)throw new Error(`Terrain site spans ${count} tiles; split the site into smaller areas (maximum 16 tiles)`);
  const entries=await Promise.all(Array.from({length:count},(_,i)=>{const x=x0+i%(x1-x0+1),y=y0+Math.floor(i/(x1-x0+1));return fetchTerrariumTile(z,x,y,signal).then(tile=>({x,y,tile}));}));
  const tileW=entries[0].tile.width,tileH=entries[0].tile.height;
  if(entries.some(e=>e.tile.width!==tileW||e.tile.height!==tileH))throw new Error("Terrain tiles have inconsistent dimensions");
  const width=(x1-x0)*(tileW-1)+tileW,height=(y1-y0)*(tileH-1)+tileH,values=new Array<number>(width*height).fill(Number.NaN);
  for(const {x,y,tile} of entries){const ox=(x-x0)*(tileW-1),oy=(y-y0)*(tileH-1);for(let py=0;py<tileH;py++)for(let px=0;px<tileW;px++)values[(oy+py)*width+ox+px]=tile.values[py*tileW+px];}
  const n=2**z,west=x0/n*360-180,east=(x1+1)/n*360-180,north=Math.atan(Math.sinh(Math.PI*(1-2*y0/n)))*180/Math.PI,south=Math.atan(Math.sinh(Math.PI*(1-2*(y1+1)/n)))*180/Math.PI;
  return {width,height,values,origin:[west,north],step:[(east-west)/(width-1),(south-north)/(height-1)]};
}
