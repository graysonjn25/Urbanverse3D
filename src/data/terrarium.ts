import { decodeTerrariumImageData, type ElevationTileSamples } from "../lib/geo";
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
