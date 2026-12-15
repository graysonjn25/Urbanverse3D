import { useState, type ReactNode } from "react";
import type { AppConfig } from "../config/env";
import { ZONE_CLASSES, type ZoneClass } from "../cesium/styles";

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function SettingsDialog({ config, onSave, onReset, onClose }: {
  config: AppConfig; onSave: (c: Partial<AppConfig>) => void; onReset: () => void; onClose: () => void;
}) {
  const [g, setG] = useState(config.googleMapsApiKey);
  const [ion, setIon] = useState(config.cesiumIonToken);
  const [ov, setOv] = useState(config.overpassUrl);
  return (
    <Modal title="Settings & data connections" onClose={onClose}>
      <p className="note">
        Keys entered here are stored only in this browser (localStorage) and used directly by the browser — that is how Google 3D
        Tiles and Cesium ion work. Use <b>browser keys restricted to your site’s URLs</b>. For deployments, set them as
        <code> VITE_*</code> build variables instead (see README).
      </p>
      <label className="field">
        <span>Google Maps Platform key — Map Tiles API <em>(paid)</em></span>
        <input type="password" autoComplete="off" value={g} onChange={(e) => setG(e.target.value)} placeholder="AIza…" />
      </label>
      <label className="field">
        <span>Cesium ion access token <em>(free tier)</em></span>
        <input type="password" autoComplete="off" value={ion} onChange={(e) => setIon(e.target.value)} placeholder="eyJ…" />
      </label>
      <label className="field">
        <span>Overpass API endpoint</span>
        <input value={ov} onChange={(e) => setOv(e.target.value)} />
      </label>
      <div className="btn-row">
        <button className="btn" onClick={() => onSave({ googleMapsApiKey: g.trim(), cesiumIonToken: ion.trim(), overpassUrl: ov.trim() })}>
          Save & reload
        </button>
        <button className="btn ghost" onClick={onReset}>Reset to defaults</button>
      </div>
    </Modal>
  );
}

export function PhotorealConsent({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  return (
    <Modal title="Enable Google Photorealistic 3D Tiles?" onClose={onCancel}>
      <p>
        This streams Google’s textured 3D mesh through the <b>Map Tiles API</b> using your key. Google bills Map Tiles API usage
        to the key’s billing account beyond its monthly free allowance; check current pricing in your Google Cloud console.
      </p>
      <ul className="bullets">
        <li>Textured buildings exist only where Google has 3D surface coverage. Elsewhere you see terrain draped with imagery.</li>
        <li>While enabled, search uses Google Geocoding (required by Google’s terms; also billed).</li>
        <li>Google attribution and logo stay visible on screen.</li>
      </ul>
      <div className="btn-row">
        <button className="btn" onClick={onAccept}>Enable for this session</button>
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </Modal>
  );
}

export function AnnotationDialog({ onSave, onCancel }: { onSave: (t: string) => void; onCancel: () => void }) {
  const [t, setT] = useState("");
  return (
    <Modal title="Add planning note" onClose={onCancel}>
      <label className="field">
        <span>Note</span>
        <input autoFocus value={t} maxLength={120} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && t.trim() && onSave(t.trim())} />
      </label>
      <div className="btn-row">
        <button className="btn" disabled={!t.trim()} onClick={() => onSave(t.trim())}>Save note</button>
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </Modal>
  );
}

export function ZoneDialog({ areaText, onSave, onCancel }: { areaText: string; onSave: (cls: ZoneClass, name: string) => void; onCancel: () => void }) {
  const [cls, setCls] = useState<ZoneClass>("mixed");
  const [name, setName] = useState("");
  return (
    <Modal title="Illustrative zone" onClose={onCancel}>
      <p className="note">Area {areaText}. This zone is a planning sketch and will be labelled ILLUSTRATIVE everywhere.</p>
      <div className="zone-grid">
        {ZONE_CLASSES.map((z) => (
          <button key={z.id} className={`zone-opt ${cls === z.id ? "on" : ""}`} onClick={() => setCls(z.id)}>
            <i style={{ background: z.color }} />
            {z.label}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Name (optional)</span>
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="btn-row">
        <button className="btn" onClick={() => onSave(cls, name.trim())}>Save zone</button>
        <button className="btn ghost" onClick={onCancel}>Discard</button>
      </div>
    </Modal>
  );
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Data sources, licences & status" onClose={onClose}>
      <h3>What is real, what is derived, what is illustrative</h3>
      <table className="tbl">
        <thead><tr><th>Element</th><th>Status</th><th>Source</th></tr></thead>
        <tbody>
          <tr><td>Building footprints</td><td><span className="badge badge-mapped">Real</span></td><td>OpenStreetMap, live via Overpass API</td></tr>
          <tr><td>Building heights</td><td><span className="badge badge-mapped">Real</span> / <span className="badge badge-derived">Derived</span></td><td>OSM <code>height</code>; else <code>building:levels</code> × 3 m; else unknown (grey, nominal 3 m)</td></tr>
          <tr><td>Textured photoreal buildings</td><td><span className="badge badge-photoreal">Real (if covered)</span></td><td>Google Photorealistic 3D Tiles — needs key; coverage set by Google</td></tr>
          <tr><td>Roads, paths, land use, parks, water</td><td><span className="badge badge-mapped">Real</span></td><td>OpenStreetMap</td></tr>
          <tr><td>Terrain / elevation</td><td><span className="badge badge-mapped">Real</span></td><td>Cesium World Terrain (needs ion token); flat ellipsoid otherwise</td></tr>
          <tr><td>Density grid, statistics</td><td><span className="badge badge-derived">Derived</span></td><td>Computed in-browser from OSM footprints</td></tr>
          <tr><td>Planning zones</td><td><span className="badge badge-illustrative">Illustrative</span></td><td>Drawn by users; not official zoning</td></tr>
          <tr><td>Official zoning / cadastre</td><td>Not available</td><td>No open official dataset integrated yet</td></tr>
        </tbody>
      </table>
      <h3>Licences & attribution</h3>
      <ul className="bullets">
        <li>Map data © OpenStreetMap contributors, Open Database Licence (ODbL).</li>
        <li>Satellite imagery: Esri World Imagery — Esri, Maxar, Earthstar Geographics and the GIS user community. Subject to Esri terms.</li>
        <li>Street tiles © OpenStreetMap (tile usage policy applies); dark tiles © CARTO.</li>
        <li>Google Photorealistic 3D Tiles © Google and data providers — Map Tiles API terms.</li>
        <li>Terrain & Cesium OSM Buildings © Cesium (ion terms).</li>
        <li>Search: Nominatim (OSM, usage policy ≤1 request/second) or Google Geocoding when photoreal is on.</li>
        <li>CesiumJS — Apache 2.0.</li>
      </ul>
      <p className="note">Planning outputs are for study and communication. Verify against official sources (e.g. Ministry of Lands, municipal councils) before decisions.</p>
    </Modal>
  );
}
