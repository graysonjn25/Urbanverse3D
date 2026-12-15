import { marchingSquares, stitchContours, slopeGrid, type Grid } from "../analysis/contours";
self.onmessage=(event:MessageEvent<{grid:Grid;interval:number;operation?:"contours"|"slope"}>)=>{
  try { if(event.data.operation==="slope"){self.postMessage({ok:true,grid:slopeGrid(event.data.grid)});return;}const segments=marchingSquares(event.data.grid,event.data.interval);self.postMessage({ok:true,lines:stitchContours(segments)}); }
  catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
