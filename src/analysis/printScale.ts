export function metresToMillimetresAtScale(metres:number, denominator:number):number { if(metres<0||denominator<=0)throw new Error("Invalid length or scale");return metres*1000/denominator; }
export function millimetresToMetresAtScale(mm:number, denominator:number):number { if(mm<0||denominator<=0)throw new Error("Invalid length or scale");return mm*denominator/1000; }
export const PAPER_MM:Record<string,[number,number]>={A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],A0:[841,1189]};
export function sheetSizeMm(paper:string,orientation:"portrait"|"landscape"): [number,number] {
  const size=PAPER_MM[paper];if(!size)throw new Error(`Unknown paper size: ${paper}`);
  return orientation==="landscape"?[size[1],size[0]]:[...size];
}
/** Scale denominator that fits a projected metre extent within a paper frame. */
export function fitScaleDenominator(widthM:number,heightM:number,paper:string,orientation:"portrait"|"landscape",marginMm=20):number {
  if(widthM<=0||heightM<=0||marginMm<0)throw new Error("Invalid site extent or margin");
  const [w,h]=sheetSizeMm(paper,orientation),availableW=w-marginMm*2,availableH=h-marginMm*2;
  if(availableW<=0||availableH<=0)throw new Error("Margins exceed the paper dimensions");
  return Math.ceil(Math.max(widthM*1000/availableW,heightM*1000/availableH));
}
export function scaleForSheet(widthM:number,heightM:number,paper:string,orientation:"portrait"|"landscape",requested:string,viewWidth=1200,viewHeight=850,contentWidth=1100,contentHeight=750):{denominator:number;widthMm:number;heightMm:number;fits:boolean}{
  const [paperW,paperH]=sheetSizeMm(paper,orientation),fit=Math.ceil(Math.max(widthM*1000/(paperW*contentWidth/viewWidth),heightM*1000/(paperH*contentHeight/viewHeight))),match=requested.match(/^1\s*:\s*(\d+)$/),denominator=match?Number(match[1]):fit;
  if(!Number.isFinite(denominator)||denominator<=0)throw new Error("Invalid print scale");
  const widthMm=viewWidth*widthM*1000/(contentWidth*denominator),heightMm=viewHeight*heightM*1000/(contentHeight*denominator);
  return {denominator,widthMm,heightMm,fits:widthMm<=paperW+0.01&&heightMm<=paperH+0.01};
}
