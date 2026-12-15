import type { Ring } from "../lib/geo";
export interface SvgPolygon { ring: Ring; fill: string }
export function renderAnalysisSvg(polygons: SvgPolygon[], width=1200, height=900, title="Urbanverse analysis"): string {
  const pts=polygons.flatMap(p=>p.ring), minX=pts.length?Math.min(...pts.map(p=>p[0])):0,maxX=pts.length?Math.max(...pts.map(p=>p[0])):1,minY=pts.length?Math.min(...pts.map(p=>p[1])):0,maxY=pts.length?Math.max(...pts.map(p=>p[1])):1;
  const pad=40, scale=Math.min((width-2*pad)/(maxX-minX),(height-2*pad)/(maxY-minY));
  const shapes=polygons.map(p=>{const coords=p.ring.map(([x,y])=>`${pad+(x-minX)*scale},${height-pad-(y-minY)*scale}`).join(" ");return `<polygon points="${coords}" fill="${p.fill}" stroke="#222" stroke-width="0.7"/>`;}).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="white"/><text x="${pad}" y="28" font-family="sans-serif" font-size="18">${escapeXml(title)}</text><g id="layer-analysis" inkscape:groupmode="layer" inkscape:label="Analysis">${shapes}</g><g id="layer-north-arrow" inkscape:groupmode="layer" inkscape:label="North arrow"><path d="M ${width-60} 70 l-10 20 h20 z" fill="#222"/><text x="${width-63}" y="105" font-family="sans-serif" font-size="12">N</text></g><g id="layer-attribution" inkscape:groupmode="layer" inkscape:label="Attribution"><text x="${pad}" y="${height-12}" font-family="sans-serif" font-size="10">Source: OpenStreetMap contributors · Derived analysis · ${new Date().toISOString().slice(0,10)}</text></g></svg>`;
}
function escapeXml(s:string){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));}
