import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CityEngine, type Annotation, type BaseMap, type EngineStatus, type LayerId, type Measurement, type Selection, type Stats, type Tool, type Zone } from "./cesium/engine";
import type { BuildingColorMode, ZoneClass } from "./cesium/styles";
import { cities, defaultCity } from "./config/cities";
import { clearConfig, loadConfig, saveConfig } from "./config/env";
import { parseCoordinates, searchGoogle, searchNominatim, searchPhoton, type SearchResult } from "./data/geocode";
import { fetchAreaElements, searchPois } from "./data/overpass";
import { parseOverpass } from "./data/osm";
import { areaToDxf, areaToSvg, type AreaData, type MapKind } from "./analysis/areaExport";
import { parseProject, saveProject, type UrbanverseProject } from "./analysis/project";
import { areaSelectionMetrics, formatArea, polygonArea, ringCentroid, type LonLat } from "./lib/geo";
import { cacheSite, getCachedSite, siteHash } from "./data/site-cache";
import { TopBar } from "./components/TopBar";
import { Studio } from "./components/Studio";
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
  const [mode, setMode] = useState<"explore" | "plan" | "studio">("explore");
  const [panelOpen, setPanelOpen] = useState(!isMobile());

  const [status, setStatus] = useState<EngineStatus>({ osm: "idle", photoreal: "off", terrain: "ellipsoid", ionBuildings: "off" });
  const [selection, setSelection] = useState<Selection>(null);
  const [areaSelection, setAreaSelection] = useState<{ ring: LonLat[]; bbox: [number, number, number, number]; areaM2: number; perimeterM: number } | null>(null);
  const [areaData, setAreaData] = useState<AreaData | null>(null);
  const [areaLoad, setAreaLoad] = useState<{ buildings: number; roads: number; areas: number; pois: number; busy: boolean; error?: string } | null>(null);
  const [studioArea, setStudioArea] = useState<AreaData | null>(null);
  const [studioLoadState, setStudioLoadState] = useState<{busy:boolean;error?:string}|null>(null);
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
      e.on("areaSelection", (a) => {
        if (!a) { setAreaSelection(null); setAreaLoad(null); setAreaData(null); return; }
        setAreaSelection(a); setAreaData(null); setAreaLoad({buildings:0,roads:0,areas:0,pois:0,busy:true});
        const task = async () => {
          const key=siteHash(a.ring);
          let elements=await getCachedSite(key);
          if(!elements){const c=ringCentroid(a.ring);const buffered=a.ring.map(([x,y])=>[c[0]+(x-c[0])*1.1,c[1]+(y-c[1])*1.1] as LonLat);elements=await fetchAreaElements(config.overpassUrl,buffered);await cacheSite(key,elements);}
          const parsed=parseOverpass({elements});
          setStudioArea({...parsed,ring:a.ring});
          setAreaData({ ...parsed, ring: a.ring });
          const pois=elements.filter(el=>el.type==="node" && el.tags && ["amenity","shop","tourism","office","leisure","public_transport"].some(k=>el.tags?.[k])).length;
          setAreaLoad({buildings:parsed.buildings.length,roads:parsed.lines.filter(l=>l.kind==="road").length,areas:parsed.areas.length,pois,busy:false});
        };
        void task().catch(err=>setAreaLoad({buildings:0,roads:0,areas:0,pois:0,busy:false,error:(err as Error).message}));
      }),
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
      const coords = parseCoordinates(q);
      if (coords) return [coords];
      if (photoreal && config.googleMapsApiKey) return searchGoogle(config.googleMapsApiKey, q, city.bbox);
      return searchNominatim(config.nominatimUrl, q, city.bbox);
    },
    [photoreal, config, city],
  );
  const onSuggest = useCallback(async (q: string, signal: AbortSignal) => {
    const coords = parseCoordinates(q);
    return coords ? [coords] : searchPhoton(q, [city.home.lon, city.home.lat], signal);
  }, [city]);
  const onSearchArea = useCallback(async () => {
    if(!engine)return [];
    const pois=await searchPois(config.overpassUrl,engine.getViewBounds());
    engine.showSearchPois(pois);
    return pois;
  }, [engine, config]);
  const onStudioSite = useCallback(async (ring:LonLat[])=>{
    const metrics=areaSelectionMetrics(ring); const sel={ring,bbox:metrics.bbox,areaM2:metrics.areaM2,perimeterM:metrics.perimeterM};
    setAreaSelection(sel);setStudioLoadState({busy:true});
    try {
      const key=siteHash(ring);let elements=await getCachedSite(key);
      if(!elements){const c=ringCentroid(ring);const buffered=ring.map(([x,y])=>[c[0]+(x-c[0])*1.1,c[1]+(y-c[1])*1.1] as LonLat);elements=await fetchAreaElements(config.overpassUrl,buffered);await cacheSite(key,elements);}
      const parsed=parseOverpass({elements});const data={...parsed,ring};setStudioArea(data);setAreaData(data);setStudioLoadState({busy:false});
    } catch(e) {setStudioLoadState({busy:false,error:(e as Error).message});throw e;}
  },[config]);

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

  const download = (text: string, type: string, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const needArea = () => {
    if (areaData) return true;
    setImageryNote("Select an area first: Plan → Tools → Select area, tap the boundary, double-click to finish.");
    return false;
  };
  const stamp = () => new Date().toISOString().slice(0, 10);
  const exportDxf = () => {
    if (!needArea()) return;
    const { dxf, zone } = areaToDxf(areaData!);
    download(dxf, "application/dxf", `urbanverse_${city.id}_${stamp()}_${zone.replace(" ", "")}.dxf`);
  };
  const exportSvg = (kind: MapKind = "figure-ground") => {
    if (!needArea()) return;
    download(areaToSvg(areaData!, kind, {}, `Urbanverse · ${city.name}`), "image/svg+xml", `urbanverse_${city.id}_${stamp()}_${kind}.svg`);
  };
  const projectSnapshot = (): UrbanverseProject => ({ version:2,savedAt:new Date().toISOString(),name:`Urbanverse ${city.name}`,layers:layers ?? {},annotations,zones,selection:areaSelection,studio:{site:areaSelection,theme:"figure-ground",overrides:{}} });
  const saveLocalProject = () => { void saveProject(projectSnapshot()).catch(e=>setImageryNote(`Project save failed: ${(e as Error).message}`)); };
  const exportProject = () => { const blob=new Blob([JSON.stringify(projectSnapshot(),null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`urbanverse_${city.id}_project.json`;a.click();URL.revokeObjectURL(a.href); };
  const importProject = (file: File) => { void file.text().then(text=>{ const p=parseProject(text); for(const [key,value] of Object.entries(p.layers)) engine?.setLayer(key as LayerId,value); setLayers(p.layers as Record<LayerId,boolean>); setAnnotations(p.annotations as Annotation[]); setZones(p.zones as Zone[]); p.annotations.forEach(a=>engine?.addAnnotation(a as Omit<Annotation,"id"|"created">)); p.zones.forEach(z=>engine?.addZone(z as Omit<Zone,"id"|"created">)); }); };

  const searchSource = photoreal && config.googleMapsApiKey ? "Google Geocoding" : "OpenStreetMap Nominatim";

  return (
      <div className={`app mode-${mode} ${panelOpen ? "panel-open" : ""} ${selection || measurement ? "has-inspector" : ""}`}>
      <div ref={host} className="viewport" />

      <TopBar
        cities={cities} city={city} onCity={onCity} mode={mode}
        onMode={(m) => {
          setMode(m);
          setPanelOpen(true);
          if ((m === "explore" || m === "studio") && tool !== "select") onTool("select");
        }}
        onSearch={onSearch} onSuggest={onSuggest} onSearchArea={onSearchArea} onPick={onPick} searchSource={searchSource}
        onSettings={() => setDialog("settings")} onAbout={() => setDialog("about")}
      />

      {mode === "studio" ? <Studio area={studioArea} planSelection={areaSelection?.ring ?? null} loadState={studioLoadState} onBack={() => setMode("plan")} onLoadSite={onStudioSite} onSaveStudio={studio=>saveProject({...projectSnapshot(),studio})} /> : <aside className="panel" aria-label={mode === "explore" ? "Explore" : "Plan"}>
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
                onExportDxf={exportDxf}
                onExportSvg={exportSvg}
                areaReady={!!areaData}
                onSaveProject={saveLocalProject}
                onExportProject={exportProject}
                onImportProject={importProject}
                sun={sun} onSun={setSun}
              />
            )
          )}
        </div>
      </aside>}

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
      {areaSelection && mode !== "studio" && <div className="toast area-summary" role="status"><button className="close" onClick={() => {setAreaSelection(null);setAreaLoad(null);setAreaData(null);}} aria-label="Clear area selection">×</button><b>Selected area · Derived</b><div>{(areaSelection.areaM2 / 10_000).toFixed(2)} ha · {(areaSelection.perimeterM / 1000).toFixed(2)} km perimeter</div><small>Bounds: {areaSelection.bbox.map(n => n.toFixed(5)).join(", ")}</small>{areaLoad?.busy ? <div>Loading OSM selection…</div> : areaLoad?.error ? <div className="err">{areaLoad.error}</div> : areaLoad && <small>{areaLoad.buildings} buildings · {areaLoad.roads} roads · {areaLoad.areas} areas · {areaLoad.pois} POIs</small>}</div>}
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
