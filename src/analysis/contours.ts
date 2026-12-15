export interface Grid { width: number; height: number; values: number[]; origin: [number, number]; step: [number, number] }
export interface ContourLine { elevation: number; points: [number, number][] }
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
