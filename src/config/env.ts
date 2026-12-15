/**
 * Runtime configuration.
 * Values come from build-time VITE_* variables, and can be overridden per-device
 * from the in-app Settings dialog (stored in localStorage on that device only).
 */
export interface AppConfig {
  googleMapsApiKey: string;
  cesiumIonToken: string;
  overpassUrl: string;
  nominatimUrl: string;
}

const LS_KEY = "urbanverse.config.v1";

const env = import.meta.env;

export const defaults: AppConfig = {
  googleMapsApiKey: (env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? "",
  cesiumIonToken: (env.VITE_CESIUM_ION_TOKEN as string | undefined)?.trim() ?? "",
  overpassUrl:
    (env.VITE_OVERPASS_URL as string | undefined)?.trim() || "https://overpass-api.de/api/interpreter",
  nominatimUrl:
    (env.VITE_NOMINATIM_URL as string | undefined)?.trim() || "https://nominatim.openstreetmap.org",
};

/** Public fallback Overpass mirrors (tried in order if the primary fails). */
export const overpassMirrors = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

export function loadConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { ...defaults };
    const saved = JSON.parse(raw) as Partial<AppConfig>;
    return {
      googleMapsApiKey: saved.googleMapsApiKey || defaults.googleMapsApiKey,
      cesiumIonToken: saved.cesiumIonToken || defaults.cesiumIonToken,
      overpassUrl: saved.overpassUrl || defaults.overpassUrl,
      nominatimUrl: saved.nominatimUrl || defaults.nominatimUrl,
    };
  } catch {
    return { ...defaults };
  }
}

export function saveConfig(partial: Partial<AppConfig>): void {
  try {
    const raw = localStorage.getItem(LS_KEY);
    const current = raw ? (JSON.parse(raw) as Partial<AppConfig>) : {};
    localStorage.setItem(LS_KEY, JSON.stringify({ ...current, ...partial }));
  } catch {
    /* storage unavailable (private mode) — ignore */
  }
}

export function clearConfig(): void {
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* ignore */
  }
}
