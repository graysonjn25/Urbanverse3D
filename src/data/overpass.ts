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
