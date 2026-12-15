import { useState } from "react";
import type { City } from "../config/cities";
import type { SearchResult } from "../data/geocode";

interface Props {
  cities: City[];
  city: City;
  onCity: (id: string) => void;
  mode: "explore" | "plan";
  onMode: (m: "explore" | "plan") => void;
  onSearch: (q: string) => Promise<SearchResult[]>;
  onPick: (r: SearchResult) => void;
  searchSource: string;
  onSettings: () => void;
  onAbout: () => void;
}

export function TopBar(p: Props) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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
          aria-label="Search places"
        />
        <button type="submit" disabled={busy} aria-label="Search">
          {busy ? "…" : <><span className="search-icon" aria-hidden>⌕</span><span className="search-text">Search</span></>}
        </button>
        {results && (
          <div className="results" role="listbox">
            {err && <div className="result-msg err">{err}</div>}
            {!err && !results.length && <div className="result-msg">No results.</div>}
            {results.map((r, i) => (
              <button
                type="button"
                key={i}
                className="result"
                onClick={() => {
                  p.onPick(r);
                  setResults(null);
                }}
              >
                {r.label}
              </button>
            ))}
            <div className="result-src">Results: {p.searchSource}</div>
          </div>
        )}
      </form>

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
