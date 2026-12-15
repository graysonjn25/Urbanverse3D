import { useEffect, useState } from "react";
import type { City } from "../config/cities";
import { groupSearchResults, type SearchResult } from "../data/geocode";
import type { SearchPoi } from "../data/overpass";

interface Props {
  cities: City[];
  city: City;
  onCity: (id: string) => void;
  mode: "explore" | "plan" | "studio";
  onMode: (m: "explore" | "plan" | "studio") => void;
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
  const [poiFilter, setPoiFilter] = useState("All");
  const [poiQuery, setPoiQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("urbanverse.poi-favorites") ?? "[]") as string[]; } catch { return []; } });
  const categories = ["All", "Food & shops", "Civic", "Culture", "Green", "Transit"];
  const categoryOf = (poi: SearchPoi) => poi.tags.shop || poi.tags.amenity === "restaurant" || poi.tags.amenity === "cafe" ? "Food & shops" : ["school","hospital","clinic","place_of_worship","library","townhall"].includes(poi.tags.amenity ?? "") ? "Civic" : ["museum","theatre","cinema","arts_centre"].includes(poi.tags.amenity ?? "") || !!poi.tags.tourism ? "Culture" : !!poi.tags.leisure ? "Green" : poi.tags.public_transport || poi.tags.railway || poi.tags.amenity === "bus_station" ? "Transit" : "Other";
  const visiblePois = (pois ?? []).filter(poi => (poiFilter === "All" || categoryOf(poi) === poiFilter) && (!favoritesOnly || favorites.includes(`${poi.type}/${poi.id}`)) && `${poi.tags.name ?? ""} ${Object.values(poi.tags).join(" ")}`.toLowerCase().includes(poiQuery.toLowerCase()));
  const toggleFavorite = (poi: SearchPoi) => { const id=`${poi.type}/${poi.id}`; setFavorites(old=>{const next=old.includes(id)?old.filter(x=>x!==id):[...old,id];localStorage.setItem("urbanverse.poi-favorites",JSON.stringify(next));return next;}); };
  async function openDiscover() {
    setPoiBusy(true); setPoiError(null); setSelectedPoi(null);
    try { setPois(await p.onSearchArea()); } catch(e) { setPois([]); setPoiError((e as Error).message); }
    finally { setPoiBusy(false); }
  }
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
      {pois && <div className="results poi-results" aria-label="Places in this map area"><header className="discovery-head"><div><span className="eyebrow">URBANVERSE · DISCOVER</span><h2>Places around you</h2><p>{visiblePois.length} of {pois.length} mapped places · OSM</p></div><button className="close" onClick={() => {setPois(null);setSelectedPoi(null);}} aria-label="Close discovery">×</button></header><input className="poi-filter-input" placeholder="Search names and OSM tags" value={poiQuery} onChange={e=>setPoiQuery(e.target.value)} aria-label="Filter mapped places"/><div className="poi-filter-row">{categories.map(c=><button key={c} className={poiFilter===c?"active":""} onClick={()=>setPoiFilter(c)}>{c}</button>)}<button className={favoritesOnly?"active":""} onClick={()=>setFavoritesOnly(!favoritesOnly)}>♥ Saved</button></div>{poiError && <div className="result-msg err">{poiError}</div>}<div className="poi-layout"><div className="poi-list">{visiblePois.map((poi) => {const id=`${poi.type}/${poi.id}`;return <article className={`poi-card ${selectedPoi===poi?"selected":""}`} key={id}><button className="poi-card-main" onClick={() => {setSelectedPoi(poi);p.onPick({ label: poi.tags.name ?? poi.tags.amenity ?? poi.tags.shop ?? "OSM place", lon: poi.lon, lat: poi.lat, source: "Coordinates", category: "POI" });}}><small>{categoryOf(poi)} · OpenStreetMap</small><b>{poi.tags.name ?? poi.tags.amenity ?? poi.tags.shop ?? poi.tags.tourism ?? "Unnamed mapped place"}</b><span>{[poi.tags["addr:street"],poi.tags["addr:suburb"],poi.tags.opening_hours].filter(Boolean).join(" · ")||`${poi.lat.toFixed(4)}, ${poi.lon.toFixed(4)}`}</span></button><button className={`poi-fav ${favorites.includes(id)?"saved":""}`} onClick={()=>toggleFavorite(poi)} aria-label={favorites.includes(id)?"Remove saved place":"Save place"}>{favorites.includes(id)?"♥":"♡"}</button></article>;})}{!visiblePois.length&&<p className="result-msg">No mapped places match these filters.</p>}</div>{selectedPoi&&<section className="poi-inspector"><span className="eyebrow">MAPPED FACTS · OSM</span><h3>{selectedPoi.tags.name ?? "Unnamed OSM feature"}</h3><div className="poi-detail-type">{categoryOf(selectedPoi)} · {selectedPoi.type} {selectedPoi.id}</div>{["addr:full","addr:housenumber","addr:street","addr:suburb","opening_hours","phone","website"].filter(k=>selectedPoi.tags[k]).map(k=><div className="poi-highlight" key={k}><b>{k.replace("addr:","Address · ")}</b><span>{selectedPoi.tags[k]}</span></div>)}<div className="result-src">All mapped OSM tags</div>{Object.entries(selectedPoi.tags).map(([k,v])=><div className="poi-tag" key={k}><b>{k}</b><span>{v}</span></div>)}<a href={`https://www.openstreetmap.org/${selectedPoi.type}/${selectedPoi.id}`} target="_blank" rel="noreferrer">View source feature ↗</a></section>}</div><footer className="discovery-foot">© OpenStreetMap contributors · ODbL · Map pins show mapped places only</footer></div>}

      <nav className="modes" aria-label="Workspace">
        <button className="discover-open" onClick={() => void openDiscover()} disabled={poiBusy} aria-label="Discover mapped places in this area">{poiBusy ? "Loading…" : "Discover"}</button>
        <button className={p.mode === "explore" ? "on" : ""} onClick={() => p.onMode("explore")}>Explore</button>
        <button className={p.mode === "plan" ? "on" : ""} onClick={() => p.onMode("plan")}>Plan</button>
        <button className={p.mode === "studio" ? "on" : ""} onClick={() => p.onMode("studio")}>Studio</button>
      </nav>
      <div className="top-actions">
        <button className="icon-btn" onClick={p.onAbout} title="Data sources & licences" aria-label="Data sources">ⓘ</button>
        <button className="icon-btn" onClick={p.onSettings} title="Settings & API keys" aria-label="Settings">⚙</button>
      </div>
    </header>
  );
}
