import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CityEngine, type Annotation, type BaseMap, type EngineStatus, type LayerId, type Measurement, type Selection, type Stats, type Tool, type Zone } from "./cesium/engine";
import type { BuildingColorMode, ZoneClass } from "./cesium/styles";
import { cities, defaultCity } from "./config/cities";
import { clearConfig, loadConfig, saveConfig } from "./config/env";
import { searchGoogle, searchNominatim, type SearchResult } from "./data/geocode";
import { formatArea, polygonArea, type LonLat } from "./lib/geo";
import { TopBar } from "./components/TopBar";
import { ExplorePanel } from "./components/ExplorePanel";
import { PlanPanel } from "./components/PlanPanel";
import { Inspector } from "./components/Inspector";
import { StatusBar } from "./components/StatusBar";
import { AboutDialog, AnnotationDialog, PhotorealConsent, SettingsDialog, ZoneDialog } from "./components/Dialogs";
import type { SunState } from "./components/SunControl";

const isMobile = () => matchMedia("(max-width: 760px)").matches;

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<CityEngine | null>(null);
  const config = useMemo(loadConfig, []);
  const [city, setCity] = useState(defaultCity);
  const [mode, setMode] = useState<"explore" | "plan">("explore");
  const [panelOpen, setPanelOpen] = useState(!isMobile());

  const [status, setStatus] = useState<EngineStatus>({ osm: "idle", photoreal: "off", terrain: "ellipsoid", ionBuildings: "off" });
  const [selection, setSelection] = useState<Selection>(null);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [cursor, setCursor] = useState<{ lon: number; lat: number; h: number | null } | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);

  const [baseMap, setBaseMap] = useState<BaseMap>("satellite");
  const [photoreal, setPhotoreal] = useState(false);
  const [osmBuildings, setOsmBuildings] = useState(true);
  const [ionBuildings, setIonBuildings] = useState(false);
  const [terrain, setTerrain] = useState(false);
  const [contours, setContours] = useState(false);
  const [colorMode, setColorMode] = useState<BuildingColorMode>("massing");
  const [facade, setFacade] = useState(true);
  const [floorCut, setFloorCut] = useState<number | null>(null);
  const [isolated, setIsolated] = useState(false);
  const [layers, setLayers] = useState<Record<LayerId, boolean> | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [densityMetric, setDensityMetric] = useState<"coverage" | "far">("coverage");
  const [densityCell, setDensityCell] = useState(100);
  const [sun, setSun] = useState<SunState>({ shadows: !isMobile(), date: new Date().toISOString().slice(0, 10), hour: 14 });

  const [imageryNote, setImageryNote] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "settings" | "about" | "consent">(null);
  const [annReq, setAnnReq] = useState<{ lon: number; lat: number; h: number } | null>(null);
  const [zoneReq, setZoneReq] = useState<{ ring: LonLat[] } | null>(null);

  // ── engine lifecycle ──
  useEffect(() => {
    if (!host.current) return;
    const e = new CityEngine(host.current, config, { mobile: isMobile() });
    const offs = [
      e.on("status", setStatus),
      e.on("selection", (s) => {
        setSelection(s);
        setIsolated(false);
        if (s && isMobile()) setPanelOpen(false);
      }),
      e.on("measurement", setMeasurement),
      e.on("stats", setStats),
      e.on("cursor", setCursor),
      e.on("annotations", setAnnotations),
      e.on("zones", setZones),
      e.on("annotationRequest", setAnnReq),
      e.on("zoneRequest", setZoneReq),
      e.on("imageryError", (k) => {
        if (k === "satellite") setBaseMap("streets");
        setImageryNote(`${k === "satellite" ? "Satellite (Esri)" : k === "streets" ? "OSM street" : "CARTO"} imagery could not be reached${k === "satellite" ? " — switched to streets" : ""}.`);
      }),
    ];
    e.setColorMode("massing");
    setLayers(e.getLayers());
    setAnnotations(e.getAnnotations());
    setZones(e.getZones());
    e.flyTo(defaultCity.home, 0);
    if (import.meta.env.DEV) (window as unknown as { __uv: CityEngine }).__uv = e;
    setEngine(e);
    return () => {
      offs.forEach((o) => o());
      e.destroy();
    };
  }, [config]);

  // ── handlers ──
  const onCity = (id: string) => {
    const c = cities.find((x) => x.id === id)!;
    setCity(c);
    engine?.flyTo(c.home);
  };

  const onSearch = useCallback(
    async (q: string): Promise<SearchResult[]> => {
      if (photoreal && config.googleMapsApiKey) return searchGoogle(config.googleMapsApiKey, q, city.bbox);
      return searchNominatim(config.nominatimUrl, q, city.bbox);
    },
    [photoreal, config, city],
  );

  const onPick = (r: SearchResult) => {
    if (!engine) return;
    if (r.bbox && Math.abs(r.bbox[2] - r.bbox[0]) < 0.05) engine.flyToBBox(r.bbox);
    else engine.flyTo({ name: r.label, lon: r.lon, lat: r.lat, height: 900, pitch: -45 });
  };

  const onPhotoreal = (v: boolean) => {
    if (v) setDialog("consent");
    else {
      setPhotoreal(false);
      engine?.setPhotoreal(false);
    }
  };

  const setLayer = (id: LayerId, v: boolean) => {
    engine?.setLayer(id, v);
    setLayers((l) => (l ? { ...l, [id]: v } : l));
    if (id === "buildings") setOsmBuildings(v);
  };

  const onTool = (t: Tool) => {
    setTool(t);
    engine?.setTool(t);
    if (t !== "select") setSelection(null);
  };

  useEffect(() => {
    if (!engine) return;
    engine.setShadows(sun.shadows);
    engine.setSunTime(new Date(`${sun.date}T00:00:00Z`), sun.hour);
  }, [engine, sun]);

  const exportGeoJSON = () => {
    if (!engine) return;
    const blob = new Blob([engine.exportGeoJSON()], { type: "application/geo+json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `urbanverse-planning-${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const searchSource = photoreal && config.googleMapsApiKey ? "Google Geocoding" : "OpenStreetMap Nominatim";

  return (
    <div className={`app mode-${mode} ${panelOpen ? "panel-open" : ""} ${selection || measurement ? "has-inspector" : ""}`}>
      <div ref={host} className="viewport" />

      <TopBar
        cities={cities} city={city} onCity={onCity} mode={mode}
        onMode={(m) => {
          setMode(m);
          setPanelOpen(true);
          if (m === "explore" && tool !== "select") onTool("select");
        }}
        onSearch={onSearch} onPick={onPick} searchSource={searchSource}
        onSettings={() => setDialog("settings")} onAbout={() => setDialog("about")}
      />

      <aside className="panel" aria-label={mode === "explore" ? "Explore" : "Plan"}>
        <div className="panel-grip" onClick={() => setPanelOpen((o) => !o)} />
        <div className="panel-scroll">
          {mode === "explore" ? (
            <ExplorePanel
              city={city} status={status}
              hasGoogleKey={!!config.googleMapsApiKey} hasIonToken={!!config.cesiumIonToken}
              baseMap={baseMap} onBaseMap={(b) => { setBaseMap(b); setImageryNote(null); engine?.setBaseMap(b); }}
              photoreal={photoreal} onPhotoreal={onPhotoreal}
              osmBuildings={osmBuildings} onOsmBuildings={(v) => setLayer("buildings", v)}
              ionBuildings={ionBuildings} onIonBuildings={(v) => { setIonBuildings(v); engine?.setIonBuildings(v); }}
              terrain={terrain} onTerrain={async (v) => { setTerrain(v); const ok = await engine?.setTerrain(v); if (!ok) setTerrain(false); }}
              colorMode={colorMode} onColorMode={(m) => { setColorMode(m); engine?.setColorMode(m); }}
              facade={facade} onFacade={(v) => { setFacade(v); engine?.setFacade(v); }}
              onBookmark={(i) => { engine?.flyTo(city.bookmarks[i]); if (isMobile()) setPanelOpen(false); }}
              sun={sun} onSun={setSun}
              onOpenSettings={() => setDialog("settings")}
            />
          ) : (
            layers && (
              <PlanPanel
                layers={layers} onLayer={setLayer}
                colorMode={colorMode} onColorMode={(m) => { setColorMode(m); engine?.setColorMode(m); }}
                facade={facade} onFacade={(v) => { setFacade(v); engine?.setFacade(v); }}
                floorCut={floorCut} onFloorCut={(n) => { setFloorCut(n); engine?.setFloorCut(n); }}
                floorSelected={selection?.kind === "floor"}
                isolated={isolated} onIsolate={(v) => { setIsolated(v); engine?.isolateFloor(v); }}
                stats={stats}
                densityMetric={densityMetric} densityCell={densityCell}
                onDensity={(m, c) => { setDensityMetric(m); setDensityCell(c); engine?.setDensityOptions(m, c); }}
                tool={tool} onTool={onTool}
                terrainOn={status.terrain === "world-terrain"}
                contours={contours} onContours={(v) => { setContours(v); engine?.setContours(v); }}
                annotations={annotations} zones={zones}
                onRemoveAnnotation={(id) => engine?.removeAnnotation(id)}
                onRemoveZone={(id) => engine?.removeZone(id)}
                onExport={exportGeoJSON}
                sun={sun} onSun={setSun}
              />
            )
          )}
        </div>
      </aside>

      <button className="panel-toggle" onClick={() => setPanelOpen((o) => !o)} aria-label="Toggle panel">
        {panelOpen ? "✕" : mode === "explore" ? "☰ Layers" : "☰ Plan"}
      </button>

      <Inspector
        selection={selection} measurement={measurement}
        onClose={() => engine?.clearSelection()}
        onFinish={() => engine?.finishTool()}
        onClearMeasure={() => engine?.clearTool()}
        onRemoveZone={(id) => engine?.removeZone(id)}
      />

      <div className="camera-ctrls" role="toolbar" aria-label="Camera">
        <button onClick={() => engine?.zoom(2)} aria-label="Zoom in">+</button>
        <button onClick={() => engine?.zoom(0.5)} aria-label="Zoom out">−</button>
        <button onClick={() => engine?.setTopDown(true)} title="Top-down 2D view">2D</button>
        <button onClick={() => engine?.setTopDown(false)} title="Tilted 3D view">3D</button>
        <button onClick={() => engine?.northUp()} title="North up">N</button>
        <button onClick={() => engine?.flyTo(city.home)} title="Home">⌂</button>
        <button onClick={() => engine?.locate()} title="My location">◎</button>
      </div>

      {imageryNote && (
        <div className="toast" role="status" onClick={() => setImageryNote(null)}>{imageryNote} <b>×</b></div>
      )}
      <StatusBar status={status} cursor={cursor} />

      {dialog === "settings" && (
        <SettingsDialog
          config={config}
          onSave={(c) => { saveConfig(c); location.reload(); }}
          onReset={() => { clearConfig(); location.reload(); }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "about" && <AboutDialog onClose={() => setDialog(null)} />}
      {dialog === "consent" && (
        <PhotorealConsent
          onAccept={() => { setDialog(null); setPhotoreal(true); engine?.setPhotoreal(true); }}
          onCancel={() => setDialog(null)}
        />
      )}
      {annReq && (
        <AnnotationDialog
          onSave={(text) => { engine?.addAnnotation({ ...annReq, text }); setAnnReq(null); }}
          onCancel={() => setAnnReq(null)}
        />
      )}
      {zoneReq && (
        <ZoneDialog
          areaText={formatArea(polygonArea([zoneReq.ring]))}
          onSave={(cls: ZoneClass, name) => { engine?.addZone({ cls, name, ring: zoneReq.ring }); setZoneReq(null); }}
          onCancel={() => setZoneReq(null)}
        />
      )}
    </div>
  );
}
