export interface DxfPolyline {
  layer: string;
  points: [number, number][];
  /** Z of the polyline (m). */
  elevation?: number;
  /** Extrusion height (DXF group 39) — CAD shows the polyline as a 3D wall/mass of this height. */
  thickness?: number;
  /** Closed polygon (default true). Roads and paths are open. */
  closed?: boolean;
}
export interface DxfText { layer: string; text: string; position: [number,number]; height?: number; rotation?: number; elevation?: number }
const n = (v: number) => (Math.round(v * 1000) / 1000).toString();
/** Small ASCII DXF R12 writer. Coordinates are metres in a caller-supplied local projection. */
export function writeDxf(polylines: DxfPolyline[], texts: DxfText[] = []): string {
  const layers = [...new Set([...polylines.map(p => p.layer), ...texts.map(t => t.layer)])];
  const out = ["0","SECTION","2","HEADER","9","$ACADVER","1","AC1009","9","$INSUNITS","70","6","0","ENDSEC","0","SECTION","2","TABLES","0","TABLE","2","LAYER","70",String(layers.length)];
  for (const layer of layers) out.push("0","LAYER","2",layer,"70","0","62","7","6","CONTINUOUS");
  out.push("0","ENDTAB","0","ENDSEC","0","SECTION","2","ENTITIES");
  for (const poly of polylines) {
    let pts = poly.points;
    const closed = poly.closed ?? true;
    if (pts.length < 2) continue;
    // closed polylines must not repeat the first vertex at the end
    if (closed && pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1);
    const z = n(poly.elevation ?? 0);
    out.push("0","POLYLINE","8",poly.layer,"66","1","10","0","20","0","30",z);
    if (poly.thickness) out.push("39", n(poly.thickness));
    out.push("70", closed ? "1" : "0");
    for (const [x,y] of pts) out.push("0","VERTEX","8",poly.layer,"10",n(x),"20",n(y),"30",z);
    out.push("0","SEQEND","8",poly.layer);
  }
  for(const t of texts)out.push("0","TEXT","8",t.layer,"10",n(t.position[0]),"20",n(t.position[1]),"30",n(t.elevation??0),"40",n(t.height??2.5),"1",t.text.replace(/[\r\n]/g," "),"50",n(t.rotation??0));
  out.push("0","ENDSEC","0","EOF"); return out.join("\r\n") + "\r\n";
}
