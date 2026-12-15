/** Overpass API client — fetches real OSM features for a bbox, with mirror fallback. */
import { overpassMirrors } from "../config/env";
import type { OsmElement } from "./osm";

export function buildQuery(s: number, w: number, n: number, e: number): string {
  const b = `(${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)})`;
  return `[out:json][timeout:60];
(
  way["building"]${b};
  relation["building"]["type"="multipolygon"]${b};
  way["highway"]${b};
  way["landuse"]${b};
  way["leisure"~"^(park|garden|playground|pitch|sports_centre|stadium|recreation_ground|nature_reserve)$"]${b};
  way["natural"~"^(wood|scrub|grassland|wetland|beach|water|heath)$"]${b};
  way["amenity"="marketplace"]${b};
  way["place"="square"]${b};
);
out tags geom;`;
}

export interface SearchPoi { type: string; id: number; lat: number; lon: number; tags: Record<string, string> }

/** Load mapped urban features clipped to a drawn polygon (server selection is polygon-bounded). */
export async function fetchAreaElements(primaryUrl: string, ring: [number, number][], signal?: AbortSignal): Promise<OsmElement[]> {
  if (ring.length < 4) throw new Error("Area polygon needs at least three vertices");
  const poly = ring.map(([lon,lat])=>`${lat} ${lon}`).join(" ");
  const query = `[out:json][timeout:60];(way(poly:"${poly}")[building];relation(poly:"${poly}")[building][type=multipolygon];way(poly:"${poly}")[highway];way(poly:"${poly}")[landuse];way(poly:"${poly}")[leisure];way(poly:"${poly}")[natural];way(poly:"${poly}")[waterway];way(poly:"${poly}")[railway];node(poly:"${poly}")[amenity];node(poly:"${poly}")[shop];node(poly:"${poly}")[tourism];);out body geom;`;
  const urls = [primaryUrl, ...overpassMirrors]; let error: unknown;
  for (const url of urls) try {
    const res = await fetch(url,{method:"POST",body:new URLSearchParams({data:query}),signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(PER_ENDPOINT_TIMEOUT_MS)]) : AbortSignal.timeout(PER_ENDPOINT_TIMEOUT_MS)});
    const text=await res.text(); if(!res.ok||!text.trimStart().startsWith("{")) throw new Error(`Overpass busy (${res.status})`);
    return ((JSON.parse(text) as {elements?:OsmElement[]}).elements ?? []);
  } catch(e) { if(signal?.aborted) throw e; error=e; }
  throw error instanceof Error ? error : new Error("All Overpass endpoints failed");
}

/** Search mapped OSM amenities and points of interest in a view rectangle. */
export async function searchPois(primaryUrl: string, bbox: { s: number; w: number; n: number; e: number }, signal?: AbortSignal): Promise<SearchPoi[]> {
  const box = `(${bbox.s},${bbox.w},${bbox.n},${bbox.e})`;
  const query = `[out:json][timeout:25];(node[~"^(amenity|shop|tourism|office|leisure|public_transport)$"~"."]${box};way[~"^(amenity|shop|tourism|office|leisure|public_transport)$"~"."]${box};);out center tags;`;
  const urls = [primaryUrl, ...overpassMirrors];
  let error: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, { method: "POST", body: new URLSearchParams({ data: query }), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`Overpass busy (${res.status})`);
      const json = await res.json() as { elements?: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
      return (json.elements ?? []).flatMap(el => {
        const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
        return lat == null || lon == null ? [] : [{ type: el.type, id: el.id, lat, lon, tags: el.tags ?? {} }];
      });
    } catch (e) { if (signal?.aborted) throw e; error = e; }
  }
  throw error instanceof Error ? error : new Error("All Overpass endpoints failed");
}

let lastGood: string | null = null;
const PER_ENDPOINT_TIMEOUT_MS = 45_000;

function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const t = AbortSignal.timeout(ms);
  if (!signal) return t;
  const anyFn = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any;
  if (anyFn) return anyFn([signal, t]);
  return signal;
}

/**
 * Tries the last endpoint that worked, then the configured one, then mirrors.
 * Each endpoint gets its own timeout; HTML/XML error pages (busy servers) count as failures.
 */
export async function fetchOverpass(
  primaryUrl: string,
  bbox: { s: number; w: number; n: number; e: number },
  signal?: AbortSignal,
): Promise<{ elements: OsmElement[]; endpoint: string }> {
  const q = buildQuery(bbox.s, bbox.w, bbox.n, bbox.e);
  const urls = [...new Set([lastGood, primaryUrl, ...overpassMirrors].filter(Boolean) as string[])];
  let lastErr: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        body: new URLSearchParams({ data: q }),
        signal: withTimeout(signal, PER_ENDPOINT_TIMEOUT_MS),
      });
      const text = await res.text();
      if (!res.ok || !text.trimStart().startsWith("{"))
        throw new Error(`${new URL(url).host} busy (${res.status})`);
      const json = JSON.parse(text) as { elements?: OsmElement[]; remark?: string };
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark) && !json.elements?.length)
        throw new Error(`${new URL(url).host}: ${json.remark.slice(0, 80)}`);
      lastGood = url;
      return { elements: json.elements ?? [], endpoint: new URL(url).host };
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All Overpass endpoints failed");
}
