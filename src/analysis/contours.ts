export interface Grid { width: number; height: number; values: number[]; origin: [number, number]; step: [number, number] }
export interface ContourLine { elevation: number; points: [number, number][] }
/** Derive slope angle at each DEM pixel using geographic pixel spacing and central differences. */
export function slopeGrid(grid:Grid):Grid{
  if(grid.width<2||grid.height<2||grid.values.length!==grid.width*grid.height)throw new Error("Invalid slope grid");
  const values=new Array<number>(grid.values.length).fill(Number.NaN);
  for(let y=0;y<grid.height;y++)for(let x=0;x<grid.width;x++){const xm=Math.max(0,x-1),xp=Math.min(grid.width-1,x+1),ym=Math.max(0,y-1),yp=Math.min(grid.height-1,y+1),z=grid.values[y*grid.width+x],zl=grid.values[y*grid.width+xm],zr=grid.values[y*grid.width+xp],zu=grid.values[ym*grid.width+x],zd=grid.values[yp*grid.width+x];if(![z,zl,zr,zu,zd].every(Number.isFinite))continue;const lat=grid.origin[1]+y*grid.step[1],dx=Math.abs((xp-xm)*grid.step[0]*111320*Math.cos(lat*Math.PI/180)),dy=Math.abs((yp-ym)*grid.step[1]*110574);if(!dx||!dy)continue;const gx=(zr-zl)/dx,gy=(zd-zu)/dy;values[y*grid.width+x]=Math.atan(Math.hypot(gx,gy))*180/Math.PI;}
  return {...grid,values};
}
/** Clip contour polylines to a simple site boundary, splitting segments at boundary crossings. */
export function clipContoursToRing(lines:ContourLine[],ring:[number,number][]):ContourLine[]{
  const inside=(p:[number,number])=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
  const out:ContourLine[]=[];
  for(const line of lines)for(let i=1;i<line.points.length;i++){const a=line.points[i-1],b=line.points[i],dx=b[0]-a[0],dy=b[1]-a[1],ts=[0,1];for(let j=1;j<ring.length;j++){const c=ring[j-1],d=ring[j],ex=d[0]-c[0],ey=d[1]-c[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-15)continue;const t=((c[0]-a[0])*ey-(c[1]-a[1])*ex)/den,u=((c[0]-a[0])*dy-(c[1]-a[1])*dx)/den;if(t>0&&t<1&&u>=0&&u<=1)ts.push(t);}ts.sort((x,y)=>x-y);for(let k=1;k<ts.length;k++){const t0=ts[k-1],t1=ts[k],tm=(t0+t1)/2,p=[a[0]+dx*tm,a[1]+dy*tm] as [number,number];if(inside(p))out.push({elevation:line.elevation,points:[[a[0]+dx*t0,a[1]+dy*t0],[a[0]+dx*t1,a[1]+dy*t1]]});}}
  return stitchContours(out);
}
/** Marching-squares segment extraction. Output segments are intentionally not stitched. */
export function marchingSquares(grid: Grid, interval: number): ContourLine[] {
  if (interval <= 0 || grid.width < 2 || grid.height < 2 || grid.values.length !== grid.width * grid.height) throw new Error("Invalid contour grid or interval");
  const finite = grid.values.filter(Number.isFinite); if (!finite.length) return [];
  const lo = Math.ceil(Math.min(...finite) / interval) * interval, hi = Math.floor(Math.max(...finite) / interval) * interval;
  const lines: ContourLine[] = [];
  for (let level = lo; level <= hi; level += interval) {
    for (let y = 0; y < grid.height - 1; y++) for (let x = 0; x < grid.width - 1; x++) {
      const v = [grid.values[y*grid.width+x], grid.values[y*grid.width+x+1], grid.values[(y+1)*grid.width+x+1], grid.values[(y+1)*grid.width+x]];
      const p: [number,number][] = [[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
      const hits: [number,number][] = [];
      for (let i=0;i<4;i++) { const j=(i+1)%4; if ((v[i] < level) !== (v[j] < level)) { const t=(level-v[i])/(v[j]-v[i]); hits.push([p[i][0]+t*(p[j][0]-p[i][0]),p[i][1]+t*(p[j][1]-p[i][1])]); } }
      for (let i=0;i+1<hits.length;i+=2) lines.push({ elevation: level, points: hits.slice(i,i+2).map(([px,py])=>[grid.origin[0]+px*grid.step[0],grid.origin[1]+py*grid.step[1]]) });
    }
  }
  return lines;
}

/** Join marching-square segments at matching endpoints into continuous contour polylines. */
export function stitchContours(segments:ContourLine[],precision=1e-7):ContourLine[]{
  const key=(z:number,p:[number,number])=>`${z}|${Math.round(p[0]/precision)},${Math.round(p[1]/precision)}`;
  const at=new Map<string,number[]>();segments.forEach((s,i)=>{for(const p of [s.points[0],s.points[s.points.length-1]]){const k=key(s.elevation,p);at.set(k,[...(at.get(k)??[]),i]);}});
  const remaining=new Set(segments.map((_,i)=>i)),out:ContourLine[]=[];
  while(remaining.size){const first=remaining.values().next().value as number;remaining.delete(first);const line=segments[first];const points=[...line.points];
    for(const front of [false,true]){let changed=true;while(changed){changed=false;const end=front?points[0]:points[points.length-1];for(const i of at.get(key(line.elevation,end))??[]){if(!remaining.has(i))continue;const s=segments[i],a=s.points[0];if(key(line.elevation,end)===key(line.elevation,a)){if(front)points.unshift(...s.points.slice(1).reverse());else points.push(...s.points.slice(1));}else{if(front)points.unshift(...s.points.slice(0,-1));else points.push(...s.points.slice(0,-1).reverse());}remaining.delete(i);changed=true;break;}}}
    out.push({elevation:line.elevation,points});
  }
  return out;
}
