import type { LonLat } from "../lib/geo";
const A = 6378137, F = 1 / 298.257223563, K0 = 0.9996;
export function utmZone(lon: number): number { return Math.max(1, Math.min(60, Math.floor((lon + 180) / 6) + 1)); }
/** WGS84 geographic to UTM easting/northing (metres). */
export function projectUtm([lon, lat]: LonLat, zone = utmZone(lon)): [number, number] {
  const e2 = F * (2 - F), ep2 = e2 / (1 - e2), phi = lat * Math.PI / 180, lambda = lon * Math.PI / 180;
  const lambda0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const n = A / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), t = Math.tan(phi) ** 2, c = ep2 * Math.cos(phi) ** 2, aa = Math.cos(phi) * (lambda - lambda0);
  const m = A * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - 35 * e2 ** 3 / 3072 * Math.sin(6 * phi));
  const easting = K0 * n * (aa + (1 - t + c) * aa ** 3 / 6 + (5 - 18 * t + t ** 2 + 72 * c - 58 * ep2) * aa ** 5 / 120) + 500000;
  let northing = K0 * (m + n * Math.tan(phi) * (aa ** 2 / 2 + (5 - t + 9 * c + 4 * c ** 2) * aa ** 4 / 24 + (61 - 58 * t + t ** 2 + 600 * c - 330 * ep2) * aa ** 6 / 720));
  if (lat < 0) northing += 10000000;
  return [easting, northing];
}
