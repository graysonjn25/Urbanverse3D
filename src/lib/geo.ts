/** Pure geometry helpers (lon/lat degrees in, metres out). No Cesium dependency — unit tested. */
export type LonLat = [number, number];
export type Ring = LonLat[];

const R = 6371008.8; // mean Earth radius (m)
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: LonLat, b: LonLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function lineLength(points: LonLat[]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) d += haversine(points[i - 1], points[i]);
  return d;
}

/** Project to a local tangent plane (metres) around a reference — accurate for city-scale shapes. */
function project(ref: LonLat) {
  const kx = R * Math.cos(toRad(ref[1])) * (Math.PI / 180);
  const ky = R * (Math.PI / 180);
  return (p: LonLat): [number, number] => [(p[0] - ref[0]) * kx, (p[1] - ref[1]) * ky];
}

function openRing(ring: Ring): Ring {
  if (ring.length > 1) {
    const f = ring[0];
    const l = ring[ring.length - 1];
    if (f[0] === l[0] && f[1] === l[1]) return ring.slice(0, -1);
  }
  return ring;
}

/** Signed area in m² (positive = counter-clockwise). */
export function ringSignedArea(ring: Ring): number {
  const pts = openRing(ring);
  if (pts.length < 3) return 0;
  const p = project(pts[0]);
  const xy = pts.map(p);
  let a = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export function ringArea(ring: Ring): number {
  return Math.abs(ringSignedArea(ring));
}

/** Polygon = [outer, ...holes] */
export function polygonArea(rings: Ring[]): number {
  if (!rings.length) return 0;
  return Math.max(0, ringArea(rings[0]) - rings.slice(1).reduce((s, h) => s + ringArea(h), 0));
}

export function ringPerimeter(ring: Ring): number {
  const pts = openRing(ring);
  if (pts.length < 2) return 0;
  return lineLength([...pts, pts[0]]);
}

export function ringCentroid(ring: Ring): LonLat {
  const pts = openRing(ring);
  if (!pts.length) return [0, 0];
  // area-weighted centroid in projected space, fallback to vertex mean
  const ref = pts[0];
  const p = project(ref);
  const xy = pts.map(p);
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    const f = x1 * y2 - x2 * y1;
    a += f;
    cx += (x1 + x2) * f;
    cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const s = pts.reduce((acc, q) => [acc[0] + q[0], acc[1] + q[1]] as LonLat, [0, 0] as LonLat);
    return [s[0] / pts.length, s[1] / pts.length];
  }
  a /= 2;
  cx /= 6 * a;
  cy /= 6 * a;
  const kx = R * Math.cos(toRad(ref[1])) * (Math.PI / 180);
  const ky = R * (Math.PI / 180);
  return [ref[0] + cx / kx, ref[1] + cy / ky];
}

export function pointInRing(pt: LonLat, ring: Ring): boolean {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInPolygon(pt: LonLat, rings: Ring[]): boolean {
  if (!rings.length || !pointInRing(pt, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(pt, rings[i])) return false;
  return true;
}

export function ringBBox(ring: Ring): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

export interface AreaSelectionMetrics {
  areaM2: number;
  perimeterM: number;
  bbox: [number, number, number, number];
  centroid: LonLat;
}

/** Derived metrics for a user-drawn area boundary. */
export function areaSelectionMetrics(ring: Ring): AreaSelectionMetrics {
  if (ring.length < 3) throw new Error("Select at least three points");
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    ? ring : [...ring, ring[0]];
  return { areaM2: ringArea(closed), perimeterM: ringPerimeter(closed), bbox: ringBBox(closed), centroid: ringCentroid(closed) };
}

/** Approximate a geodesic circle with a closed ring for display and area queries. */
export function radiusRing(center: LonLat, radiusM: number, steps = 64): Ring {
  if (!Number.isFinite(radiusM) || radiusM <= 0) throw new Error("Radius must be greater than zero");
  const out: Ring = [];
  const latRad = toRad(center[1]);
  for (let i = 0; i < steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const d = radiusM / R;
    const lat = Math.asin(Math.sin(latRad) * Math.cos(d) + Math.cos(latRad) * Math.sin(d) * Math.cos(bearing));
    const lon = toRad(center[0]) + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(latRad), Math.cos(d) - Math.sin(latRad) * Math.sin(lat));
    out.push([((lon * 180 / Math.PI + 540) % 360) - 180, lat * 180 / Math.PI]);
  }
  out.push(out[0]);
  return out;
}

/** AWS Terrain Tiles Terrarium RGB encoding, in metres above sea level. */
export function terrariumElevation(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

export interface ElevationTileSamples { width: number; height: number; values: number[] }
export function decodeTerrariumImageData(data: Uint8ClampedArray, width: number, height: number): ElevationTileSamples {
  const values: number[] = [];
  for (let i = 0; i < width * height; i++) values.push(terrariumElevation(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
  return { width, height, values };
}

/** Shannon entropy of mapped land-use shares; 0 means one class dominates. */
export function landUseEntropy(counts: Record<string, number>): number {
  const values=Object.values(counts).filter(v=>Number.isFinite(v)&&v>0), total=values.reduce((a,b)=>a+b,0);
  return total ? -values.reduce((sum,v)=>{const p=v/total;return sum+p*Math.log(p);},0) : 0;
}

export interface LandUseMixCell { bbox:[number,number,number,number]; counts:Record<string,number>; entropy:number; total:number }
/** Shannon land-use class mix by regular metric cells, assigning mapped polygon centroids. */
export function landUseMixGrid(areas:{centroid:LonLat;category:string}[],bbox:[number,number,number,number],cellSizeM=250):LandUseMixCell[]{
  const [w,s,e,n]=bbox,mid=(s+n)/2,dLat=cellSizeM/((R*Math.PI)/180),dLon=cellSizeM/((R*Math.cos(toRad(mid))*Math.PI)/180),cols=Math.max(1,Math.ceil((e-w)/dLon)),rows=Math.max(1,Math.ceil((n-s)/dLat));
  if(cols*rows>40000)throw new Error("Land-use grid too large; increase cell size");
  const counts=new Map<number,Record<string,number>>();for(const a of areas){const [lon,lat]=a.centroid;if(lon<w||lon>=e||lat<s||lat>=n)continue;const x=Math.floor((lon-w)/dLon),y=Math.floor((lat-s)/dLat),i=y*cols+x,c=counts.get(i)??{};c[a.category]=(c[a.category]??0)+1;counts.set(i,c);}
  return [...counts].map(([i,c])=>{const x=i%cols,y=Math.floor(i/cols);return {bbox:[w+x*dLon,s+y*dLat,Math.min(e,w+(x+1)*dLon),Math.min(n,s+(y+1)*dLat)] as [number,number,number,number],counts:c,entropy:landUseEntropy(c),total:Object.values(c).reduce((a,b)=>a+b,0)};});
}

export function blockAreaStats(areasM2: number[]): { count:number; meanM2:number; medianM2:number; minM2:number; maxM2:number } {
  const v=areasM2.filter(a=>Number.isFinite(a)&&a>0).sort((a,b)=>a-b);
  if(!v.length)return {count:0,meanM2:0,medianM2:0,minM2:0,maxM2:0};
  return {count:v.length,meanM2:v.reduce((a,b)=>a+b,0)/v.length,medianM2:v[Math.floor(v.length/2)],minM2:v[0],maxM2:v[v.length-1]};
}

/** Join open way segments (e.g. multipolygon members) into closed rings. */
export function joinWays(ways: LonLat[][]): Ring[] {
  const eq = (a: LonLat, b: LonLat) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  const pool = ways.filter((w) => w.length >= 2).map((w) => w.slice());
  const rings: Ring[] = [];
  while (pool.length) {
    let cur = pool.shift()!;
    let guard = 0;
    while (!eq(cur[0], cur[cur.length - 1]) && guard++ < 10000) {
      const end = cur[cur.length - 1];
      const idx = pool.findIndex((w) => eq(w[0], end) || eq(w[w.length - 1], end));
      if (idx < 0) break;
      const next = pool.splice(idx, 1)[0];
      cur = eq(next[0], end) ? cur.concat(next.slice(1)) : cur.concat(next.reverse().slice(1));
    }
    if (eq(cur[0], cur[cur.length - 1]) && cur.length >= 4) rings.push(cur);
  }
  return rings;
}

export interface DensityCell {
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  cellAreaM2: number;
  footprintM2: number;
  /** building coverage ratio 0..1 (footprint / cell area) */
  coverage: number;
  /** floor-area ratio from buildings with known or derived floor counts */
  far: number;
  buildings: number;
  /** share of buildings in the cell whose floor count is known/derived */
  floorsKnownShare: number;
}

/**
 * Grid density analysis. Buildings are assigned to the cell containing their centroid
 * (a standard approximation that slightly misattributes buildings straddling cell edges).
 */
export function densityGrid(
  buildings: { centroid: LonLat; areaM2: number; levels: number | null }[],
  bbox: [number, number, number, number],
  cellSizeM: number,
): DensityCell[] {
  const [w, s, e, n] = bbox;
  const midLat = (s + n) / 2;
  const dLat = cellSizeM / ((R * Math.PI) / 180);
  const dLon = cellSizeM / ((R * Math.cos(toRad(midLat)) * Math.PI) / 180);
  const cols = Math.max(1, Math.ceil((e - w) / dLon));
  const rows = Math.max(1, Math.ceil((n - s) / dLat));
  if (cols * rows > 40000) throw new Error("Density grid too large; zoom in or increase cell size");
  const acc = new Map<number, { fp: number; gfa: number; count: number; known: number }>();
  for (const b of buildings) {
    const [x, y] = b.centroid;
    if (x < w || x >= e || y < s || y >= n) continue;
    const c = Math.floor((x - w) / dLon);
    const r = Math.floor((y - s) / dLat);
    const k = r * cols + c;
    const a = acc.get(k) ?? { fp: 0, gfa: 0, count: 0, known: 0 };
    a.fp += b.areaM2;
    a.count += 1;
    if (b.levels != null) {
      a.gfa += b.areaM2 * b.levels;
      a.known += 1;
    }
    acc.set(k, a);
  }
  const cells: DensityCell[] = [];
  for (const [k, a] of acc) {
    const r = Math.floor(k / cols);
    const c = k % cols;
    const cw = w + c * dLon;
    const cs = s + r * dLat;
    const cb: [number, number, number, number] = [cw, cs, cw + dLon, cs + dLat];
    const cellArea = ringArea([
      [cb[0], cb[1]], [cb[2], cb[1]], [cb[2], cb[3]], [cb[0], cb[3]],
    ]);
    cells.push({
      bbox: cb,
      cellAreaM2: cellArea,
      footprintM2: a.fp,
      coverage: Math.min(1, a.fp / cellArea),
      far: a.gfa / cellArea,
      buildings: a.count,
      floorsKnownShare: a.count ? a.known / a.count : 0,
    });
  }
  return cells;
}

export function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(1)} m`;
}

export function formatArea(m2: number): string {
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(3)} km²`;
  if (m2 >= 10_000) return `${(m2 / 10_000).toFixed(2)} ha (${Math.round(m2).toLocaleString()} m²)`;
  return `${m2.toFixed(1)} m²`;
}
