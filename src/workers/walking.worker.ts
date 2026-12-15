import { walkingReachEnvelope, type WalkNode, type WalkGraph } from "../analysis/network";
self.onmessage=(event:MessageEvent<{graph:WalkGraph;nodes:WalkNode[];start:string}>)=>{
  try{self.postMessage({ok:true,result:walkingReachEnvelope(event.data.graph,event.data.nodes,event.data.start,[5,10,15])});}
  catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
