/** Small dependency-free OBJ and binary glTF writers for projected building footprints. */
import type { Grid } from "./contours";
import { projectUtm, utmZone } from "./utm";
export interface MassingPolygon { id: string; ring: [number, number][]; heightM: number | null }
interface MeshData { positions: number[]; indices: number[]; buildingCount: number }

function triangulate(points: [number, number][]): number[] {
  const area = points.reduce((s, p, i) => { const q = points[(i + 1) % points.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const remaining = points.map((_, i) => i); if (area < 0) remaining.reverse();
  const triangles: number[] = [];
  const cross = (a: number, b: number, c: number) => (points[b][0]-points[a][0])*(points[c][1]-points[a][1])-(points[b][1]-points[a][1])*(points[c][0]-points[a][0]);
  const inside = (p: [number,number], a: [number,number], b: [number,number], c: [number,number]) => {
    const sign = (u: [number,number], v: [number,number], w: [number,number]) => (u[0]-w[0])*(v[1]-w[1])-(v[0]-w[0])*(u[1]-w[1]);
    const d1=sign(p,a,b),d2=sign(p,b,c),d3=sign(p,c,a);return !(d1<0||d2<0||d3<0)&&!(d1>0||d2>0||d3>0);
  };
  let guard = points.length * points.length;
  while (remaining.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let j=0;j<remaining.length;j++) {
      const a=remaining[(j+remaining.length-1)%remaining.length],b=remaining[j],c=remaining[(j+1)%remaining.length];
      if (cross(a,b,c)<=1e-9) continue;
      if (remaining.some(k=>k!==a&&k!==b&&k!==c&&inside(points[k],points[a],points[b],points[c]))) continue;
      triangles.push(a,b,c);remaining.splice(j,1);clipped=true;break;
    }
    if(!clipped) break;
  }
  if(remaining.length===3)triangles.push(...remaining);
  return triangles;
}
function makeMesh(buildings: MassingPolygon[]): MeshData {
  const positions: number[]=[],indices: number[]=[];let buildingCount=0;
  for(const building of buildings){
    const ring=building.ring.length>1&&building.ring[0][0]===building.ring.at(-1)![0]&&building.ring[0][1]===building.ring.at(-1)![1]?building.ring.slice(0,-1):building.ring;
    if(ring.length<3||building.heightM==null||!Number.isFinite(building.heightM)||building.heightM<=0)continue;
    const base=positions.length/3, roof=triangulate(ring);if(roof.length<3)continue;
    for(const [x,y] of ring)positions.push(x,y,0);for(const [x,y] of ring)positions.push(x,y,building.heightM);
    for(let i=0;i<roof.length;i+=3){indices.push(base+roof[i]+ring.length,base+roof[i+1]+ring.length,base+roof[i+2]+ring.length);indices.push(base+roof[i+2],base+roof[i+1],base+roof[i]);}
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;indices.push(base+i,base+j,base+j+ring.length,base+i,base+j+ring.length,base+i+ring.length);}
    buildingCount++;
  }
  return {positions,indices,buildingCount};
}
export function writeObj(buildings:MassingPolygon[]):string {
  return meshToObj(makeMesh(buildings),"# Urbanverse 3D massing · metres · local projected coordinates");
}
function meshToObj(mesh:MeshData,header:string):string{
  const out=[header];
  for(let i=0;i<mesh.positions.length;i+=3)out.push(`v ${mesh.positions[i]} ${mesh.positions[i+1]} ${mesh.positions[i+2]}`);
  for(let i=0;i<mesh.indices.length;i+=3)out.push(`f ${mesh.indices[i]+1} ${mesh.indices[i+1]+1} ${mesh.indices[i+2]+1}`);
  return `${out.join("\n")}\n`;
}
export function writeGlb(buildings:MassingPolygon[]):ArrayBuffer {
  return meshToGlb(makeMesh(buildings));
}
function meshToGlb(mesh:MeshData):ArrayBuffer {
  if(mesh.positions.length/3>0xffffffff)throw new Error("GLB vertex limit exceeded");
  if(!mesh.positions.length){
    const json=new TextEncoder().encode(JSON.stringify({asset:{version:"2.0",generator:"Urbanverse"},scene:0,scenes:[{nodes:[]}]}));
    const jsonLength=(json.length+3)&~3,total=20+jsonLength,buffer=new ArrayBuffer(total),view=new DataView(buffer);
    view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);view.setUint32(12,jsonLength,true);view.setUint32(16,0x4e4f534a,true);
    new Uint8Array(buffer,20,json.length).set(json);new Uint8Array(buffer,20+json.length,jsonLength-json.length).fill(0x20);return buffer;
  }
  const use32=mesh.positions.length/3>65535;
  const posBytes=new Uint8Array(mesh.positions.length*4),posView=new DataView(posBytes.buffer);mesh.positions.forEach((v,i)=>posView.setFloat32(i*4,v,true));
  const indexBytes=new Uint8Array(mesh.indices.length*(use32?4:2)),indexView=new DataView(indexBytes.buffer);mesh.indices.forEach((v,i)=>use32?indexView.setUint32(i*4,v,true):indexView.setUint16(i*2,v,true));
  const binLength=(posBytes.length+3&~3)+(indexBytes.length+3&~3),bin=new Uint8Array(binLength);bin.set(posBytes);bin.set(indexBytes,(posBytes.length+3&~3));
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<mesh.positions.length;i+=3)for(let j=0;j<3;j++){min[j]=Math.min(min[j],mesh.positions[i+j]);max[j]=Math.max(max[j],mesh.positions[i+j]);}
  if(!mesh.positions.length){min.fill(0);max.fill(0);}
  const component=use32?5125:5123,indexOffset=(posBytes.length+3&~3);
  const json={asset:{version:"2.0",generator:"Urbanverse"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1,mode:4}]}],buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:posBytes.length,target:34962},{buffer:0,byteOffset:indexOffset,byteLength:indexBytes.length,target:34963}],accessors:[{bufferView:0,componentType:5126,count:mesh.positions.length/3,type:"VEC3",min,max},{bufferView:1,componentType:component,count:mesh.indices.length,type:"SCALAR"}]};
  const enc=new TextEncoder(),j=enc.encode(JSON.stringify(json)),jsonLen=(j.length+3)&~3,total=12+8+jsonLen+8+bin.length,buffer=new ArrayBuffer(total),view=new DataView(buffer);view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);view.setUint32(12,jsonLen,true);view.setUint32(16,0x4e4f534a,true);new Uint8Array(buffer,20,j.length).set(j);new Uint8Array(buffer,20+j.length,jsonLen-j.length).fill(0x20);const binHeader=20+jsonLen;view.setUint32(binHeader,bin.length,true);view.setUint32(binHeader+4,0x004e4942,true);new Uint8Array(buffer,binHeader+8).set(bin);return buffer;
}
function makeTerrainMesh(grid:Grid,stride:number):MeshData{if(grid.width<2||grid.height<2||grid.values.length!==grid.width*grid.height||stride<1)throw new Error("Invalid terrain mesh grid");const lon0=grid.origin[0],lat0=grid.origin[1],zone=utmZone(lon0),origin=projectUtm([lon0,lat0],zone),positions:number[]=[],indices:number[]=[],index=new Map<number,number>();for(let y=0;y<grid.height;y+=stride)for(let x=0;x<grid.width;x+=stride){const src=y*grid.width+x,z=grid.values[src];if(!Number.isFinite(z))continue;const lon=lon0+x*grid.step[0],lat=lat0+y*grid.step[1],[e,n]=projectUtm([lon,lat],zone);index.set(src,positions.length/3);positions.push(e-origin[0],n-origin[1],z);}
  for(let y=0;y+stride<grid.height;y+=stride)for(let x=0;x+stride<grid.width;x+=stride){const a=index.get(y*grid.width+x),b=index.get(y*grid.width+x+stride),c=index.get((y+stride)*grid.width+x+stride),d=index.get((y+stride)*grid.width+x);if(a==null||b==null||c==null||d==null)continue;indices.push(a,b,c,a,c,d);}
  return {positions,indices,buildingCount:0};}
export function writeTerrainObj(grid:Grid,stride=1):string{return meshToObj(makeTerrainMesh(grid,stride),"# Urbanverse Terrarium terrain · metres · local UTM coordinates; approximate ~30 m DEM");}
export function writeTerrainGlb(grid:Grid,stride=1):ArrayBuffer{return meshToGlb(makeTerrainMesh(grid,stride));}
