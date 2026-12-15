export interface LabelBox { x:number;y:number;width:number;height:number;text:string }
/** Greedy stable placement: keep first labels and reject boxes that collide with accepted labels. */
export function placeLabels(candidates:LabelBox[], gap=2):LabelBox[]{const placed:LabelBox[]=[];for(const c of candidates){const hit=placed.some(p=>c.x<p.x+p.width+gap&&c.x+c.width+gap>p.x&&c.y<p.y+p.height+gap&&c.y+c.height+gap>p.y);if(!hit)placed.push(c);}return placed;}
