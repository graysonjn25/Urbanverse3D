import type { EngineStatus } from "../cesium/engine";

export function StatusBar({ status, cursor }: { status: EngineStatus; cursor: { lon: number; lat: number; h: number | null } | null }) {
  return (
    <footer className="statusbar">
      <span className={`dot ${status.osm}`} />
      <span className="st-msg">
        {status.osm === "loading" || status.osm === "error" || status.osm === "zoom-in" ? status.osmMessage : "OpenStreetMap data ready"}
      </span>
      <span className="st-sep" />
      <span className="st-chip">{status.photoreal === "on" ? "Google 3D" : "OSM LOD1"}</span>
      <span className="st-chip">{status.terrain === "world-terrain" ? "Terrain" : "Flat terrain"}</span>
      {cursor && (
        <span className="st-coords">
          {cursor.lat.toFixed(5)}, {cursor.lon.toFixed(5)}
          {cursor.h != null ? ` · ${cursor.h.toFixed(1)} m` : ""}
        </span>
      )}
    </footer>
  );
}
