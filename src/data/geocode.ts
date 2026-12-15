/**
 * Place search.
 * - Default: OSM Nominatim (free; usage policy: ≤1 request/second, no autocomplete).
 * - When Google Photorealistic 3D Tiles are displayed, Google's terms require Google's
 *   geocoder, so search switches to the Google Geocoding API (billed per request).
 */
export interface SearchResult {
  label: string;
  lon: number;
  lat: number;
  bbox?: [number, number, number, number];
  source: "OpenStreetMap Nominatim" | "Google Geocoding";
}

let lastNominatim = 0;

export async function searchNominatim(
  baseUrl: string,
  q: string,
  bbox: [number, number, number, number],
): Promise<SearchResult[]> {
  const wait = 1100 - (Date.now() - lastNominatim);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  const u = new URL("/search", baseUrl);
  u.search = new URLSearchParams({
    format: "jsonv2", q, limit: "8", countrycodes: "tz",
    viewbox: bbox.join(","), bounded: "0", addressdetails: "0",
  }).toString();
  const res = await fetch(u, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string; boundingbox?: string[] }[];
  return rows.map((r) => ({
    label: r.display_name,
    lon: +r.lon,
    lat: +r.lat,
    bbox: r.boundingbox ? [+r.boundingbox[2], +r.boundingbox[0], +r.boundingbox[3], +r.boundingbox[1]] : undefined,
    source: "OpenStreetMap Nominatim" as const,
  }));
}

export async function searchGoogle(
  key: string,
  q: string,
  bbox: [number, number, number, number],
): Promise<SearchResult[]> {
  const u = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  u.search = new URLSearchParams({
    address: q, key, region: "tz",
    bounds: `${bbox[1]},${bbox[0]}|${bbox[3]},${bbox[2]}`,
  }).toString();
  const res = await fetch(u);
  const json = (await res.json()) as {
    status: string; error_message?: string;
    results: { formatted_address: string; geometry: { location: { lat: number; lng: number }; viewport?: { northeast: { lat: number; lng: number }; southwest: { lat: number; lng: number } } } }[];
  };
  if (json.status !== "OK" && json.status !== "ZERO_RESULTS")
    throw new Error(`Google Geocoding: ${json.status}${json.error_message ? ` — ${json.error_message}` : ""}`);
  return (json.results ?? []).map((r) => {
    const v = r.geometry.viewport;
    return {
      label: r.formatted_address,
      lon: r.geometry.location.lng,
      lat: r.geometry.location.lat,
      bbox: v ? ([v.southwest.lng, v.southwest.lat, v.northeast.lng, v.northeast.lat] as [number, number, number, number]) : undefined,
      source: "Google Geocoding" as const,
    };
  });
}
