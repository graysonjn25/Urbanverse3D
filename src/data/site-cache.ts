import type { OsmElement } from "./osm";
const DB="urbanverse-studio", STORE="sites";
function openDb():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:"key"});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export function siteHash(ring:[number,number][]):string {let h=2166136261;for(const n of ring.flat()){const s=n.toFixed(6);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}}return (h>>>0).toString(16);}
export async function getCachedSite(key:string):Promise<OsmElement[]|null>{const db=await openDb();return new Promise((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).get(key);req.onsuccess=()=>resolve(req.result?.elements??null);req.onerror=()=>reject(req.error);});}
export async function cacheSite(key:string,elements:OsmElement[]):Promise<void>{const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put({key,elements,savedAt:Date.now()});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
