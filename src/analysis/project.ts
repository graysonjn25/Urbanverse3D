export interface UrbanverseProject { version: 2; savedAt: string; name: string; selection?: unknown; layers: Record<string, boolean>; annotations: unknown[]; zones: unknown[]; studio?: { site?: unknown; theme?: string; style?: unknown; sheet?: unknown; overrides?: Record<string,string>; notes?: string[] } }
const DB="urbanverse-projects", STORE="projects", LEGACY_KEY="urbanverse.projects.v1";
function migrate(v:Record<string,unknown>):UrbanverseProject {
  if(v.version===2)return v as unknown as UrbanverseProject;
  if(v.version===1)return {version:2,savedAt:String(v.savedAt??new Date().toISOString()),name:String(v.name??"Imported project"),selection:v.selection,layers:(v.layers??{}) as Record<string,boolean>,annotations:Array.isArray(v.annotations)?v.annotations:[],zones:Array.isArray(v.zones)?v.zones:[],studio:{}};
  throw new Error("Unsupported Urbanverse project version");
}
export function parseProject(text:string):UrbanverseProject {
  const raw=JSON.parse(text) as Record<string,unknown>;
  if(!raw.layers||!Array.isArray(raw.annotations)||!Array.isArray(raw.zones))throw new Error("Invalid Urbanverse project file");
  return migrate(raw);
}
function openDb():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:"name"});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export async function saveProject(project:UrbanverseProject):Promise<void>{const db=await openDb();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(project);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
export async function loadProjects():Promise<Record<string,UrbanverseProject>>{
  const db=await openDb();const all=await new Promise<UrbanverseProject[]>((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).getAll();req.onsuccess=()=>resolve(req.result as UrbanverseProject[]);req.onerror=()=>reject(req.error);});
  let projects=all;
  if(!all.length){try{const legacy=JSON.parse(localStorage.getItem(LEGACY_KEY)??"{}");for(const [,p] of Object.entries(legacy))await saveProject(migrate(p as Record<string,unknown>));const req=db.transaction(STORE).objectStore(STORE).getAll();projects=await new Promise<UrbanverseProject[]>((resolve,reject)=>{req.onsuccess=()=>resolve(req.result as UrbanverseProject[]);req.onerror=()=>reject(req.error);});}catch{/* legacy store is optional */}}
  return Object.fromEntries(projects.map(p=>[p.name,p]));
}
