export interface WalkEdge { to: string; metres: number }
export type WalkLine = { points: [number, number][]; kind: "road" | "pedestrian"; roadClass?: string; tags?: Record<string, string> };
export type WalkGraph = Record<string, WalkEdge[]>;
export interface WalkNode { id: string; point: [number, number] }
export interface MappedLine { points:[number,number][]; kind?:string }
export interface RoadIntersection { point:[number,number];degree:number }
export interface BlockPolygon {ring:[number,number][];areaM2:number}

/** Build a metre-based walking graph from mapped OSM linework. The coordinate callback
 * should project longitude/latitude to a local metric CRS (for example UTM). */
export function buildWalkingGraph(lines: WalkLine[], project: (point: [number, number]) => [number, number], precision = 1): { graph: WalkGraph; nodes: WalkNode[] } {
  const graph: WalkGraph = {}, points = new Map<string, [number, number]>();
  const idFor = (p: [number, number]) => `${Math.round(p[0] / precision)},${Math.round(p[1] / precision)}`;
  for (const line of lines) {
    if (line.kind !== "pedestrian" && !walkableRoad(line)) continue;
    const projected = line.points.map(project);
    for (let i = 1; i < projected.length; i++) {
      const a = projected[i - 1], b = projected[i], metres = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!Number.isFinite(metres) || metres <= 0) continue;
      const from = idFor(a), to = idFor(b);
      points.set(from, a); points.set(to, b);
      (graph[from] ??= []).push({ to, metres }); (graph[to] ??= []).push({ to: from, metres });
    }
  }
  return { graph, nodes: [...points].map(([id, point]) => ({ id, point })) };
}

function walkableRoad(line: WalkLine): boolean {
  const tags = line.tags ?? {};
  const highway = line.roadClass ?? tags.highway ?? "";
  if (highway === "motorway" || highway === "trunk") return Boolean(tags.sidewalk && tags.sidewalk !== "no");
  return !["motorway_link", "trunk_link"].includes(highway);
}

/** Return the closest graph node to a projected metre coordinate. */
export function snapWalkingNode(nodes: WalkNode[], point: [number, number]): WalkNode | null {
  let best: WalkNode | null = null, bestDistance = Infinity;
  for (const node of nodes) {
    const distance = Math.hypot(node.point[0] - point[0], node.point[1] - point[1]);
    if (distance < bestDistance) { best = node; bestDistance = distance; }
  }
  return best;
}

/** Approximate reach envelope from Dijkstra-reachable nodes and their buffered links. */
export function walkingReachEnvelope(graph:WalkGraph,nodes:WalkNode[],start:string,minutes:number[],bufferM=18):{minutes:number;ring:[number,number][];reachableNodes:number}[]{
  if(!minutes.length)return [];
  const max=Math.max(...minutes)*60,times=walkingTimes(graph,start,4.8,max),byId=new Map(nodes.map(n=>[n.id,n.point]));
  return [...minutes].sort((a,b)=>a-b).map(limit=>{const reachable=new Set([...times].filter(([,seconds])=>seconds<=limit*60).map(([id])=>id)),points:[number,number][]=[];
    for(const id of reachable){const p=byId.get(id);if(p)points.push(p);for(const edge of graph[id]??[]){if(!reachable.has(edge.to))continue;const q=byId.get(edge.to);if(!p||!q)continue;const dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy)||1,nx=-dy/length*bufferM,ny=dx/length*bufferM;points.push([p[0]+nx,p[1]+ny],[p[0]-nx,p[1]-ny],[q[0]+nx,q[1]+ny],[q[0]-nx,q[1]-ny]);}}
    return {minutes:limit,ring:convexHull(points),reachableNodes:reachable.size};});
}
function convexHull(points:[number,number][]):[number,number][]{const sorted=[...new Map(points.map(p=>[`${p[0]},${p[1]}`,p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(sorted.length<3)return sorted;
  const cross=(o:[number,number],a:[number,number],b:[number,number])=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const lower:[number,number][]=[],upper:[number,number][]=[];
  for(const p of sorted){while(lower.length>=2&&cross(lower.at(-2)!,lower.at(-1)!,p)<=0)lower.pop();lower.push(p);}for(const p of [...sorted].reverse()){while(upper.length>=2&&cross(upper.at(-2)!,upper.at(-1)!,p)<=0)upper.pop();upper.push(p);}lower.pop();upper.pop();return [...lower,...upper];}

/** Find mapped road vertices where at least three distinct road directions meet. */
export function roadIntersections(lines:MappedLine[],precisionM=2):RoadIntersection[]{const points=lines.flatMap(l=>l.points),cos=Math.cos((points.reduce((s,p)=>s+p[1],0)/Math.max(1,points.length))*Math.PI/180),nodes=new Map<string,{point:[number,number];dirs:Set<number>}>(),id=(p:[number,number])=>`${Math.round(p[0]*111320*cos/precisionM)},${Math.round(p[1]*110574/precisionM)}`;
  for(const line of lines){if(line.kind&&line.kind!=="road")continue;for(let i=0;i<line.points.length;i++){const p=line.points[i],k=id(p),entry=nodes.get(k)??{point:p,dirs:new Set<number>()};for(const j of [i-1,i+1])if(j>=0&&j<line.points.length){const q=line.points[j],angle=Math.atan2((q[1]-p[1])*110574,(q[0]-p[0])*111320*cos),sector=Math.round(angle/(Math.PI/12));entry.dirs.add(sector);}nodes.set(k,entry);}}
  return [...nodes.values()].filter(n=>n.dirs.size>=3).map(n=>({point:n.point,degree:n.dirs.size}));}

/** Polygonize bounded faces in mapped road linework; relies on shared OSM junction vertices. */
export function polygonizeRoadBlocks(lines:MappedLine[],site:[number,number][],precisionM=1):BlockPolygon[]{const pts=lines.flatMap(l=>l.points),midLat=pts.reduce((s,p)=>s+p[1],0)/Math.max(1,pts.length),cos=Math.cos(midLat*Math.PI/180),vertices=new Map<string,{xy:[number,number];ll:[number,number];edges:Set<string>}>(),key=(p:[number,number])=>`${Math.round(p[0]*111320*cos/precisionM)},${Math.round(p[1]*110574/precisionM)}`;
  const ensure=(p:[number,number])=>{const k=key(p);if(!vertices.has(k))vertices.set(k,{xy:[p[0]*111320*cos,p[1]*110574],ll:p,edges:new Set()});return k;};
  for(const line of lines){if(line.kind&&line.kind!=="road")continue;for(let i=1;i<line.points.length;i++){const a=ensure(line.points[i-1]),b=ensure(line.points[i]);if(a===b)continue;vertices.get(a)!.edges.add(b);vertices.get(b)!.edges.add(a);}}
  const ordered=new Map<string,string[]>();for(const [k,v] of vertices)ordered.set(k,[...v.edges].sort((a,b)=>Math.atan2(vertices.get(a)!.xy[1]-v.xy[1],vertices.get(a)!.xy[0]-v.xy[0])-Math.atan2(vertices.get(b)!.xy[1]-v.xy[1],vertices.get(b)!.xy[0]-v.xy[0])));
  const used=new Set<string>(),blocks:BlockPolygon[]=[];for(const [u,neighbors] of ordered)for(const v of neighbors){const directed=`${u}>${v}`;if(used.has(directed))continue;const cycle:string[]=[];let a=u,b=v,guard=0;while(guard++<vertices.size*4){const edge=`${a}>${b}`;if(used.has(edge))break;used.add(edge);cycle.push(a);const out=ordered.get(b)??[],reverse=out.indexOf(a);if(reverse<0||!out.length)break;const c=out[(reverse+out.length-1)%out.length];a=b;b=c;if(a===u&&b===v){cycle.push(a);break;}}
    if(cycle.length<4||cycle[0]!==cycle.at(-1))continue;const ring=cycle.map(k=>vertices.get(k)!.ll),signed=ring.slice(0,-1).reduce((sum,p,i)=>{const q=ring[i+1];return sum+(p[0]*q[1]-q[0]*p[1]);},0);if(signed<=0)continue;const center:[number,number]=[ring.slice(0,-1).reduce((s,p)=>s+p[0],0)/(ring.length-1),ring.slice(0,-1).reduce((s,p)=>s+p[1],0)/(ring.length-1)];if(!insideRing(center,site))continue;const area=Math.abs(signed)*0.5*111320*cos*110574;if(area>0)blocks.push({ring,areaM2:area});}
  return blocks;
}
function insideRing(p:[number,number],ring:[number,number][]):boolean{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}

/** Dijkstra travel times on a pedestrian graph; defaults to 4.8 km/h. */
export function walkingTimes(graph: Record<string, WalkEdge[]>, start: string, speedKmh = 4.8, maxSeconds = Infinity): Map<string, number> {
  const time = new Map<string, number>([[start, 0]]), pending = new Set([start]);
  const speed = speedKmh * 1000 / 3600;
  while (pending.size) {
    let u = "", best = Infinity;
    for (const id of pending) { const t = time.get(id)!; if (t < best) { u = id; best = t; } }
    pending.delete(u);
    for (const edge of graph[u] ?? []) {
      const next = best + edge.metres / speed;
      if (next <= maxSeconds && next < (time.get(edge.to) ?? Infinity)) { time.set(edge.to, next); pending.add(edge.to); }
    }
  }
  return time;
}
