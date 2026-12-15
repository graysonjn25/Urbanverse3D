import { useEffect, useState } from "react";
import type { City } from "../config/cities";
import { groupSearchResults, type SearchResult } from "../data/geocode";
import type { SearchPoi } from "../data/overpass";

interface Props {
  cities: City[];
  city: City;
  onCity: (id: string) => void;
  mode: "explore" | "plan";
  onMode: (m: "explore" | "plan") => void;
  onSearch: (q: string) => Promise<SearchResult[]>;
  onSuggest: (q: string, signal: AbortSignal) => Promise<SearchResult[]>;
  onSearchArea: () => Promise<SearchPoi[]>;
  onPick: (r: SearchResult) => void;
  searchSource: string;
  onSettings: () => void;
  onAbout: () => void;
}

const RECENT_KEY = "urbanverse.recent-searches.v2";
function loadRecent(): SearchResult[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as SearchResult[];
    return Array.isArray(v) ? v.filter((r) => r && typeof r.lat === "number" && typeof r.lon === "number" && !(r.lat === 0 && r.lon === 0)) : [];
  } catch { return []; }
}
function saveRecent(r: SearchResult) {
  try {
    const keep = { label: r.label, lon: r.lon, lat: r.lat, bbox: r.bbox, source: r.source };
    localStorage.setItem(RECENT_KEY, JSON.stringify([keep, ...loadRecent().filter((x) => x.label !== r.label)].slice(0, 8)));
  } catch { /* storage unavailable */ }
}

export function TopBar(p: Props) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [pois, setPois] = useState<SearchPoi[] | null>(null);
  const [poiError, setPoiError] = useState<string | null>(null);
  const [poiBusy, setPoiBusy] = useState(false);
  const [selectedPoi, setSelectedPoi] = useState<SearchPoi | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setSuggestions([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try { setSuggestions(await p.onSuggest(q.trim(), controller.signal)); } catch { /* autocomplete is best effort */ }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [q, p.onSuggest]);
  const recent = loadRecent();
  const grouped = results ? groupSearchResults(results) : {};

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      setResults(await p.onSearch(q.trim()));
    } catch (ex) {
      setErr((ex as Error).message);
      setResults([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="topbar">
      <div className="brand" aria-label="Urbanverse 3D">
        <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden>
          <path d="M14 46V26l8-5v25M26 46V16l10-6v36M40 46V24l10 4v18" fill="none" stroke="#d7b46a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M10 48h44" stroke="#e8edf2" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
        <span className="brand-word">URBANVERSE<em>3D</em></span>
      </div>

      <select className="city" value={p.city.id} onChange={(e) => p.onCity(e.target.value)} aria-label="City">
        {p.cities.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>

      <span className="row-break" aria-hidden />
      <form className="search" onSubmit={submit} role="search">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${p.city.name}…`}
          aria-label="Search places, streets, buildings, POIs or coordinates"
          onFocus={() => { if (!q && recent.length) setResults(recent.map((r) => ({ ...r, category: "Recent" }))); }}
        />
        <button type="submit" disabled={busy} aria-label="Search">
          {busy ? "…" : <><span className="search-icon" aria-hidden>⌕</span><span className="search-text">Search</span></>}
        </button>
        <button type="button" className="area-search" disabled={poiBusy} onClick={async () => { setPoiBusy(true); setPoiError(null); try { setPois(await p.onSearchArea()); } catch (e) { setPoiError((e as Error).message); } finally { setPoiBusy(false); } }}>{poiBusy ? "…" : "Search this area"}</button>
        {(results || (suggestions.length > 0 && q.length >= 2)) && (
          <div className="results" role="listbox">
            {err && <div className="result-msg err">{err}</div>}
            {!err && results && !results.length && <div className="result-msg">No results.</div>}
            {Object.entries(grouped).map(([group, rows]) => <div key={group}><div className="result-src">{group}</div>{rows?.map((r, i) => (
              <button
                type="button"
                key={i}
                className="result"
                onClick={() => {
                  p.onPick(r);
                  saveRecent(r);
                  setResults(null);
                }}
              >
                {r.label}
              </button>
            ))}</div>)}
            {!results && suggestions.map((r, i) => <button type="button" key={i} className="result" onClick={() => { p.onPick(r); saveRecent(r); setQ(r.label); setSuggestions([]); setResults(null); }}>{r.category}: {r.label}</button>)}
            <div className="result-src">Results: {p.searchSource}</div>
          </div>
        )}
      </form>
      {pois && <div className="results poi-results"><button className="close" onClick={() => {setPois(null);setSelectedPoi(null);}} aria-label="Close POI results">×</button><div className="result-src">OpenStreetMap places · {pois.length} mapped results</div>{poiError && <div className="result-msg err">{poiError}</div>}{pois.map((poi) => <button className="result" key={`${poi.type}/${poi.id}`} onClick={() => {setSelectedPoi(poi);p.onPick({ label: poi.tags.name ?? poi.tags.amenity ?? poi.tags.shop ?? "OSM place", lon: poi.lon, lat: poi.lat, source: "Coordinates", category: "POI" });}}>{poi.tags.name ?? poi.tags.amenity ?? poi.tags.shop ?? poi.tags.tourism ?? "Unnamed OSM place"}<small> · {Object.entries(poi.tags).slice(0, 3).map(([k,v]) => `${k}=${v}`).join(" · ")}</small></button>)}{selectedPoi && <section className="poi-inspector"><h3>{selectedPoi.tags.name ?? "Unnamed OSM feature"}</h3><div className="result-src">Mapped OSM tags</div>{Object.entries(selectedPoi.tags).map(([k,v])=><div className="poi-tag" key={k}><b>{k}</b><span>{v}</span></div>)}<a href={`https://www.openstreetmap.org/${selectedPoi.type}/${selectedPoi.id}`} target="_blank" rel="noreferrer">Open in OpenStreetMap ↗</a></section>}</div>}

      <nav className="modes" aria-label="Workspace">
        <button className={p.mode === "explore" ? "on" : ""} onClick={() => p.onMode("explore")}>Explore</button>
        <button className={p.mode === "plan" ? "on" : ""} onClick={() => p.onMode("plan")}>Plan</button>
      </nav>
      <div className="top-actions">
        <button className="icon-btn" onClick={p.onAbout} title="Data sources & licences" aria-label="Data sources">ⓘ</button>
        <button className="icon-btn" onClick={p.onSettings} title="Settings & API keys" aria-label="Settings">⚙</button>
      </div>
    </header>
  );
}
