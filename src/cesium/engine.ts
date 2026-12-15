/**
 * CityEngine — owns the Cesium viewer and every 3D layer.
 * React talks to it through methods and a tiny event emitter (no Cesium objects in React state).
 */
import {
  ArcGisMapServerImageryProvider, Cartesian2, Cartesian3, Cartographic, Cesium3DTileset,
  Cesium3DTileStyle, Cesium3DTileFeature, Color, ColorGeometryInstanceAttribute, CustomDataSource,
  EllipsoidTerrainProvider, Entity, GeometryInstance, GroundPolylineGeometry, GroundPolylinePrimitive,
  GroundPrimitive, HeightReference, HorizontalOrigin, ImageryLayer, Ion, JulianDate, LabelStyle, Material,
  Math as CMath, NearFarScalar, OpenStreetMapImageryProvider, PerInstanceColorAppearance,
  PolygonGeometry, PolygonHierarchy, PolylineColorAppearance, PolylineDashMaterialProperty, Primitive,
  Rectangle, RectangleGeometry, ScreenSpaceEventHandler, ScreenSpaceEventType, ShadowMode,
  ShowGeometryInstanceAttribute, UrlTemplateImageryProvider, VerticalOrigin, Viewer, ClassificationType,
  createGooglePhotorealistic3DTileset, createOsmBuildingsAsync, createWorldTerrainAsync,
  sampleTerrainMostDetailed, defined, ConstantProperty, CallbackProperty, PolygonHierarchy as PH,
  type TerrainProvider,
} from "cesium";
import type { AppConfig } from "../config/env";
import type { Bookmark } from "../config/cities";
import { fetchOverpass } from "../data/overpass";
import type { SearchPoi } from "../data/overpass";
import { parseOverpass, type AreaFeature, type BuildingFeature, type LineFeature, type AreaLayer } from "../data/osm";
import {
  densityGrid, haversine, lineLength, pointInPolygon, polygonArea, ringBBox,
  type DensityCell, type LonLat,
} from "../lib/geo";
import { buildMassingInstances, massingAppearance, type MassingItem } from "./massing";
import { floorsFor, floorsSource, parseFloorId, STOREY_PITCH_M, SLAB_HEIGHT_M } from "../lib/massing";
import {
  AREA_COLORS, PED_COLORS, ROAD_COLORS, ROAD_WIDTH, ZONE_CLASSES, buildingColor, densityColor,
  type BuildingColorMode, type ZoneClass,
} from "./styles";

export type BaseMap = "satellite" | "streets" | "dark";
export type Tool = "select" | "distance" | "area" | "height" | "annotate" | "zone" | "select-area";
export type LayerId =
  | "buildings" | "roads" | "pedestrian" | "landuse" | "green" | "public" | "water"
  | "density" | "zones" | "annotations";

export interface Annotation { id: string; lon: number; lat: number; h: number; text: string; created: string }
export interface Zone { id: string; cls: ZoneClass; name: string; ring: LonLat[]; created: string }

export type Selection =
  | { kind: "building"; building: BuildingFeature; groundElevation: number | null; onPhotoreal: boolean }
  | {
      kind: "floor"; building: BuildingFeature; groundElevation: number | null; onPhotoreal: boolean;
      floor: number; totalFloors: number; floorsSource: "osm-levels" | "derived-from-height";
    }
  | { kind: "ion-building"; properties: Record<string, unknown> }
  | { kind: "photoreal-only"; lon: number; lat: number; h: number }
  | { kind: "density"; cell: DensityCell; metric: "coverage" | "far" }
  | { kind: "area"; area: AreaFeature }
  | { kind: "zone"; zone: Zone }
  | null;

export interface Measurement {
  tool: "distance" | "area" | "height";
  points: number;
  distanceM?: number;
  areaM2?: number;
  verticalM?: number;
  horizontalM?: number;
  slopeM?: number;
  done: boolean;
}

export interface Stats {
  buildings: number;
  heightKnown: number;
  levelsDerived: number;
  unknown: number;
  meanKnownHeight: number | null;
  maxHeight: number | null;
  histogram: { label: string; count: number }[];
  roadKm: Record<string, number>;
  pedKm: number;
  greenHa: number;
  publicHa: number;
  tilesLoaded: number;
  maxFloors: number;
}

export interface EngineStatus {
  osm: "idle" | "loading" | "error" | "zoom-in";
  osmMessage?: string;
  photoreal: "off" | "loading" | "on" | "error" | "no-key";
  photorealMessage?: string;
  terrain: "ellipsoid" | "world-terrain" | "error";
  ionBuildings: "off" | "on" | "error" | "no-token";
}

type Events = {
  status: EngineStatus;
  selection: Selection;
  measurement: Measurement | null;
  stats: Stats;
  cursor: { lon: number; lat: number; h: number | null } | null;
  annotationRequest: { lon: number; lat: number; h: number };
  zoneRequest: { ring: LonLat[] };
  areaSelection: { ring: LonLat[]; bbox: [number, number, number, number]; areaM2: number; perimeterM: number } | null;
  annotations: Annotation[];
  zones: Zone[];
  imageryError: BaseMap;
};

const TILE_DEG = 0.01; // ≈1.1 km at Dar es Salaam's latitude
const MAX_TILES = 30;
const LS_ANN = "urbanverse.annotations.v1";
const LS_ZONES = "urbanverse.zones.v1";

interface OsmTile {
  key: string;
  buildings: BuildingFeature[];
  lines: LineFeature[];
  areas: AreaFeature[];
  buildingPrim?: Primitive;
  /** set when buildingPrim was built in massing (storey-slab) style */
  massingItems?: MassingItem[];
  roadPrim?: GroundPolylinePrimitive;
  pedPrim?: GroundPolylinePrimitive;
  areaPrims: Partial<Record<AreaLayer, GroundPrimitive>>;
  baseHeights: Map<string, number>;
  terrainMode: string;
}

export class CityEngine {
  readonly viewer: Viewer;
  private config: AppConfig;
  private listeners: { [K in keyof Events]?: Set<(v: Events[K]) => void> } = {};
  private status: EngineStatus = { osm: "idle", photoreal: "off", terrain: "ellipsoid", ionBuildings: "off" };

  private tiles = new Map<string, OsmTile>();
  private loadingTiles = new Set<string>();
  private failedTiles = new Map<string, number>();
  private queue: string[] = [];
  private buildingIndex = new Map<string, { b: BuildingFeature; tile: string }>();
  private areaIndex = new Map<string, AreaFeature>();
  private abort?: AbortController;
  private retryDelay = 10_000;
  private retryTimer?: number;

  private colorMode: BuildingColorMode = "neutral";
  private facade = true;
  private floorCut: number | null = null;
  private isolated: { key: string; index: number } | null = null;
  private visible: Record<LayerId, boolean> = {
    buildings: true, roads: false, pedestrian: false, landuse: false, green: false, public: false,
    water: false, density: false, zones: true, annotations: true,
  };
  private photoreal?: Cesium3DTileset;
  private ionBuildings?: Cesium3DTileset;
  private terrainOn = false;
  private contours = false;
  private baseLayer?: ImageryLayer;

  private densityPrim?: GroundPrimitive;
  private densityCells: DensityCell[] = [];
  private densityMetric: "coverage" | "far" = "coverage";
  private densityCellM = 100;

  private tool: Tool = "select";
  private toolPoints: Cartesian3[] = [];
  private toolDs = new CustomDataSource("tools");
  private selectionDs = new CustomDataSource("selection");
  private searchPoiDs = new CustomDataSource("search-pois");
  private annotationDs = new CustomDataSource("annotations");
  private zoneDs = new CustomDataSource("zones");
  private annotations: Annotation[] = [];
  private zones: Zone[] = [];
  private handler: ScreenSpaceEventHandler;
  private moveTimer?: number;
  private lastCursor = 0;

  constructor(container: HTMLElement, config: AppConfig, opts: { mobile: boolean }) {
    this.config = config;
    // Never fall back to Cesium's shared demo token.
    Ion.defaultAccessToken = config.cesiumIonToken || "";

    this.viewer = new Viewer(container, {
      animation: false, timeline: false, baseLayerPicker: false, geocoder: false,
      homeButton: false, sceneModePicker: false, navigationHelpButton: false,
      fullscreenButton: false, infoBox: false, selectionIndicator: false,
      baseLayer: false, terrainProvider: new EllipsoidTerrainProvider(),
      requestRenderMode: true, maximumRenderTimeChange: Infinity,
      shadows: !opts.mobile, msaaSamples: opts.mobile ? 1 : 4,
    });
    const scene = this.viewer.scene;
    scene.globe.depthTestAgainstTerrain = true;
    scene.globe.baseColor = Color.fromCssColorString("#11161c");
    scene.globe.enableLighting = true;
    scene.globe.showGroundAtmosphere = true;
    scene.fog.enabled = true;
    scene.highDynamicRange = false;
    scene.postProcessStages.fxaa.enabled = true;
    scene.screenSpaceCameraController.enableCollisionDetection = true;
    scene.screenSpaceCameraController.minimumZoomDistance = 15;
    this.viewer.shadowMap.softShadows = true;
    this.viewer.shadowMap.maximumDistance = 2500;
    this.viewer.shadowMap.darkness = 0.45;
    this.viewer.clock.shouldAnimate = false;
    this.setSunTime(new Date(), 14);

    this.viewer.dataSources.add(this.zoneDs);
    this.viewer.dataSources.add(this.annotationDs);
    this.viewer.dataSources.add(this.toolDs);
    this.viewer.dataSources.add(this.selectionDs);
    this.viewer.dataSources.add(this.searchPoiDs);

    this.setBaseMap("satellite");
    this.loadSaved();

    this.handler = new ScreenSpaceEventHandler(scene.canvas);
    this.handler.setInputAction((e: ScreenSpaceEventHandler.PositionedEvent) => this.onClick(e.position), ScreenSpaceEventType.LEFT_CLICK);
    this.handler.setInputAction(() => this.finishTool(), ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
    this.handler.setInputAction((e: ScreenSpaceEventHandler.MotionEvent) => this.onMove(e.endPosition), ScreenSpaceEventType.MOUSE_MOVE);
    // Disable Cesium's default double-click "track entity" behaviour.
    this.viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

    this.viewer.camera.moveEnd.addEventListener(() => this.scheduleViewportLoad());
    this.viewer.camera.percentageChanged = 0.2;
  }

  // ───────────────────────── events ─────────────────────────
  on<K extends keyof Events>(ev: K, fn: (v: Events[K]) => void): () => void {
    const set = (this.listeners[ev] ??= new Set() as never) as Set<(v: Events[K]) => void>;
    set.add(fn);
    return () => set.delete(fn);
  }
  private emit<K extends keyof Events>(ev: K, v: Events[K]) {
    (this.listeners[ev] as Set<(v: Events[K]) => void> | undefined)?.forEach((fn) => fn(v));
  }
  private setStatus(p: Partial<EngineStatus>) {
    this.status = { ...this.status, ...p };
    this.emit("status", this.status);
  }
  getStatus() { return this.status; }
  private get dead() { return this.viewer.isDestroyed(); }
  private render() { if (!this.dead) this.viewer.scene.requestRender(); }

  destroy() {
    this.abort?.abort();
    this.handler.destroy();
    if (!this.viewer.isDestroyed()) this.viewer.destroy();
  }

  // ───────────────────────── base layers ─────────────────────────
  async setBaseMap(kind: BaseMap) {
    if (this.dead) return;
    const layers = this.viewer.imageryLayers;
    let layer: ImageryLayer;
    if (kind === "satellite") {
      layer = ImageryLayer.fromProviderAsync(
        ArcGisMapServerImageryProvider.fromUrl(
          "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer",
          { enablePickFeatures: false },
        ),
        {},
      );
    } else if (kind === "streets") {
      layer = new ImageryLayer(new OpenStreetMapImageryProvider({ url: "https://tile.openstreetmap.org/" }));
    } else {
      layer = new ImageryLayer(
        new UrlTemplateImageryProvider({
          url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
          subdomains: ["a", "b", "c", "d"],
          credit: "© OpenStreetMap contributors © CARTO",
          maximumLevel: 19,
        }),
      );
    }
    if (this.baseLayer) layers.remove(this.baseLayer, true);
    layers.add(layer, 0);
    this.baseLayer = layer;
    // If an imagery service is unreachable the globe would wait for it forever:
    // drop the layer and fall back (satellite → streets → plain globe).
    layer.errorEvent.addEventListener(() => {
      if (this.baseLayer !== layer) return;
      layers.remove(layer, true);
      this.baseLayer = undefined;
      this.emit("imageryError", kind);
      if (kind === "satellite") this.setBaseMap("streets");
      this.render();
    });
    this.render();
  }

  async setTerrain(on: boolean) {
    if (on && !this.config.cesiumIonToken) {
      this.setStatus({ terrain: "ellipsoid" });
      return false;
    }
    try {
      let tp: TerrainProvider = new EllipsoidTerrainProvider();
      if (on) tp = await createWorldTerrainAsync({ requestVertexNormals: true, requestWaterMask: true });
      this.viewer.terrainProvider = tp;
      this.terrainOn = on;
      this.setStatus({ terrain: on ? "world-terrain" : "ellipsoid" });
      this.applyContours();
      // Rebuild building bases on new terrain
      for (const t of this.tiles.values()) this.renderTile(t, true);
      return true;
    } catch (e) {
      this.setStatus({ terrain: "error" });
      console.error(e);
      return false;
    }
  }

  setContours(on: boolean) {
    this.contours = on;
    this.applyContours();
  }
  private applyContours() {
    const globe = this.viewer.scene.globe;
    if (this.contours && this.terrainOn) {
      const m = Material.fromType("ElevationContour");
      m.uniforms.width = 1.5;
      m.uniforms.spacing = 5.0;
      m.uniforms.color = Color.fromCssColorString("#ffd27a").withAlpha(0.85);
      globe.material = m;
    } else {
      globe.material = undefined as unknown as Material;
    }
    this.render();
  }

  /** Google Photorealistic 3D Tiles (Map Tiles API). Billed — the UI asks for consent first. */
  async setPhotoreal(on: boolean) {
    const scene = this.viewer.scene;
    if (!on) {
      if (this.photoreal) {
        scene.primitives.remove(this.photoreal);
        this.photoreal = undefined;
      }
      scene.globe.show = true;
      this.setStatus({ photoreal: "off", photorealMessage: undefined });
      this.applyVisibility();
      return;
    }
    if (!this.config.googleMapsApiKey) {
      this.setStatus({ photoreal: "no-key", photorealMessage: "Add a Google Map Tiles API key in Settings." });
      return;
    }
    this.setStatus({ photoreal: "loading" });
    try {
      const ts = await createGooglePhotorealistic3DTileset(
        { key: this.config.googleMapsApiKey, onlyUsingWithGoogleGeocoder: true },
        { maximumScreenSpaceError: matchMedia("(max-width: 760px)").matches ? 24 : 16, showCreditsOnScreen: true },
      );
      ts.shadows = ShadowMode.ENABLED;
      this.photoreal = scene.primitives.add(ts);
      // Google's mesh already contains terrain; hide our globe to avoid z-fighting.
      scene.globe.show = false;
      this.setStatus({
        photoreal: "on",
        photorealMessage:
          "Photorealistic mesh streaming. Textured buildings appear only where Google has 3D surface coverage — elsewhere you will see terrain draped with imagery.",
      });
      this.applyVisibility();
    } catch (e) {
      this.setStatus({ photoreal: "error", photorealMessage: `Google 3D Tiles failed: ${(e as Error).message}` });
      scene.globe.show = true;
    }
    this.render();
  }

  /** Cesium OSM Buildings via Cesium ion (global, styled). */
  async setIonBuildings(on: boolean) {
    if (!on) {
      if (this.ionBuildings) this.viewer.scene.primitives.remove(this.ionBuildings);
      this.ionBuildings = undefined;
      this.setStatus({ ionBuildings: "off" });
      this.applyVisibility();
      return;
    }
    if (!this.config.cesiumIonToken) {
      this.setStatus({ ionBuildings: "no-token" });
      return;
    }
    try {
      const ts = await createOsmBuildingsAsync();
      ts.style = new Cesium3DTileStyle({ color: "color('#d8d0c2')" });
      ts.shadows = ShadowMode.ENABLED;
      this.ionBuildings = this.viewer.scene.primitives.add(ts);
      this.setStatus({ ionBuildings: "on" });
      this.applyVisibility();
    } catch {
      this.setStatus({ ionBuildings: "error" });
    }
  }

  // ───────────────────────── camera ─────────────────────────
  flyTo(b: Bookmark, duration = 2) {
    this.viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(b.lon, b.lat, b.height),
      orientation: { heading: CMath.toRadians(b.heading ?? 0), pitch: CMath.toRadians(b.pitch ?? -40), roll: 0 },
      duration,
    });
  }
  flyToBBox(bbox: [number, number, number, number]) {
    const [w, s, e, n] = bbox;
    const pad = 0.002;
    this.viewer.camera.flyTo({
      destination: Rectangle.fromDegrees(w - pad, s - pad, e + pad, n + pad),
      orientation: { heading: 0, pitch: CMath.toRadians(-50), roll: 0 },
      duration: 2,
    });
  }
  zoom(factor: number) {
    const h = this.viewer.camera.positionCartographic.height;
    if (factor > 1) this.viewer.camera.zoomIn(h * 0.4);
    else this.viewer.camera.zoomOut(h * 0.6);
  }
  northUp() {
    const c = this.viewCenter();
    if (!c) return;
    const cam = this.viewer.camera;
    const range = Cartesian3.distance(cam.positionWC, Cartesian3.fromDegrees(c[0], c[1], 0));
    cam.flyToBoundingSphere(
      { center: Cartesian3.fromDegrees(c[0], c[1], 0), radius: 1 } as never,
      { offset: { heading: 0, pitch: cam.pitch, range } as never, duration: 0.8 },
    );
  }
  setTopDown(top: boolean) {
    const c = this.viewCenter();
    if (!c) return;
    const cam = this.viewer.camera;
    const range = Cartesian3.distance(cam.positionWC, Cartesian3.fromDegrees(c[0], c[1], 0));
    cam.flyToBoundingSphere(
      { center: Cartesian3.fromDegrees(c[0], c[1], 0), radius: 1 } as never,
      { offset: { heading: cam.heading, pitch: CMath.toRadians(top ? -89.5 : -38), range } as never, duration: 0.8 },
    );
  }
  locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) =>
      this.flyTo({ name: "You", lon: p.coords.longitude, lat: p.coords.latitude, height: 700, pitch: -45 }),
    );
  }
  private viewCenter(): LonLat | null {
    if (this.dead) return null;
    const scene = this.viewer.scene;
    const c = new Cartesian2(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2);
    const p = this.viewer.camera.pickEllipsoid(c);
    if (!p) return null;
    const g = Cartographic.fromCartesian(p);
    return [CMath.toDegrees(g.longitude), CMath.toDegrees(g.latitude)];
  }
  getViewBounds(): { s: number; w: number; n: number; e: number } {
    const center = this.viewCenter() ?? [0, 0];
    const height = Math.max(500, this.viewer.camera.positionCartographic.height);
    const latSpan = Math.min(1, height / 111_000);
    const lonSpan = Math.min(1, height / (111_000 * Math.max(0.15, Math.cos(center[1] * Math.PI / 180))));
    return { s: center[1] - latSpan / 2, n: center[1] + latSpan / 2, w: center[0] - lonSpan / 2, e: center[0] + lonSpan / 2 };
  }
  showSearchPois(pois: SearchPoi[]) {
    this.searchPoiDs.entities.removeAll();
    for (const poi of pois) this.searchPoiDs.entities.add({
      position: Cartesian3.fromDegrees(poi.lon,poi.lat,0),
      point: { pixelSize: 8, color: Color.fromCssColorString("#f0c66e"), outlineColor: Color.fromCssColorString("#10151b"), outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
      label: poi.tags.name ? { text: poi.tags.name, font: "11px sans-serif", fillColor: Color.WHITE, outlineColor: Color.BLACK, outlineWidth: 2, style: LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cartesian2(0,-12), scaleByDistance: new NearFarScalar(1000,1,20000,0.2), disableDepthTestDistance: Number.POSITIVE_INFINITY } : undefined,
      properties: { osmType: poi.type, osmId: poi.id, tags: poi.tags },
    });
    this.render();
  }

  // ───────────────────────── sun & shadows ─────────────────────────
  /** hour in East Africa Time (UTC+3) */
  setSunTime(date: Date, hourEAT: number) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0));
    d.setUTCMinutes(Math.round((hourEAT - 3) * 60));
    this.viewer.clock.currentTime = JulianDate.fromDate(d);
    this.render();
  }
  setShadows(on: boolean) {
    this.viewer.shadows = on;
    this.render();
  }

  // ───────────────────────── OSM streaming ─────────────────────────
  private scheduleViewportLoad() {
    window.clearTimeout(this.moveTimer);
    this.moveTimer = window.setTimeout(() => this.loadViewport(), 350);
  }

  private tileKey(ix: number, iy: number) { return `${ix}:${iy}`; }

  loadViewport() {
    const h = this.viewer.camera.positionCartographic.height;
    const c = this.viewCenter();
    if (!c || h > 6000) {
      if (this.status.osm !== "loading") this.setStatus({ osm: "zoom-in", osmMessage: "Zoom in below ~6 km to stream OpenStreetMap buildings." });
      return;
    }
    const radius = h < 1800 ? 1 : 2;
    const cx = Math.floor(c[0] / TILE_DEG);
    const cy = Math.floor(c[1] / TILE_DEG);
    const wanted: { k: string; d: number }[] = [];
    for (let dx = -radius; dx <= radius; dx++)
      for (let dy = -radius; dy <= radius; dy++) {
        const k = this.tileKey(cx + dx, cy + dy);
        if (this.tiles.has(k) || this.loadingTiles.has(k)) continue;
        const failedAt = this.failedTiles.get(k);
        if (failedAt && Date.now() - failedAt < 60_000) continue;
        wanted.push({ k, d: Math.abs(dx) + Math.abs(dy) });
      }
    wanted.sort((a, b) => a.d - b.d);
    this.queue = wanted.map((w) => w.k);
    this.evict(cx, cy);
    if (!this.queue.length && this.status.osm !== "loading") this.setStatus({ osm: "idle", osmMessage: undefined });
    this.pump();
  }

  private evict(cx: number, cy: number) {
    if (this.tiles.size <= MAX_TILES) return;
    const sorted = [...this.tiles.values()]
      .map((t) => {
        const [x, y] = t.key.split(":").map(Number);
        return { t, d: Math.hypot(x - cx, y - cy) };
      })
      .sort((a, b) => b.d - a.d);
    while (this.tiles.size > MAX_TILES && sorted.length) this.removeTile(sorted.shift()!.t);
  }

  private removeTile(t: OsmTile) {
    const p = this.viewer.scene.primitives;
    if (t.buildingPrim) p.remove(t.buildingPrim);
    if (t.roadPrim) p.remove(t.roadPrim);
    if (t.pedPrim) p.remove(t.pedPrim);
    for (const g of Object.values(t.areaPrims)) if (g) p.remove(g);
    for (const b of t.buildings) this.buildingIndex.delete(b.key);
    for (const a of t.areas) this.areaIndex.delete(a.key);
    this.tiles.delete(t.key);
  }

  private async pump() {
    if (this.loadingTiles.size >= 1) return;
    const k = this.queue.shift();
    if (!k) return;
    this.loadingTiles.add(k);
    this.setStatus({ osm: "loading", osmMessage: `Loading OpenStreetMap data… (${this.queue.length + 1} area${this.queue.length ? "s" : ""} queued)` });
    const [ix, iy] = k.split(":").map(Number);
    const bbox = { w: ix * TILE_DEG, s: iy * TILE_DEG, e: (ix + 1) * TILE_DEG, n: (iy + 1) * TILE_DEG };
    this.abort = new AbortController();
    try {
      const { elements } = await fetchOverpass(this.config.overpassUrl, bbox, this.abort.signal);
      if (this.dead) return;
      const parsed = parseOverpass({ elements }, new Set(this.buildingIndex.keys()));
      const tile: OsmTile = { key: k, ...parsed, areaPrims: {}, baseHeights: new Map(), terrainMode: "" };
      // de-duplicate areas/lines already rendered by neighbouring tiles
      tile.areas = tile.areas.filter((a) => !this.areaIndex.has(a.key));
      for (const b of tile.buildings) this.buildingIndex.set(b.key, { b, tile: k });
      for (const a of tile.areas) this.areaIndex.set(a.key, a);
      this.tiles.set(k, tile);
      await this.renderTile(tile, false);
      this.failedTiles.delete(k);
      this.retryDelay = 10_000;
      this.setStatus({ osm: "idle", osmMessage: undefined });
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        this.failedTiles.set(k, Date.now());
        this.retryDelay = Math.min(120_000, this.retryDelay * 2);
        this.setStatus({
          osm: "error",
          osmMessage: `OpenStreetMap servers are busy (${(e as Error).message}). Retrying in ${Math.round(this.retryDelay / 1000)} s…`,
        });
        window.clearTimeout(this.retryTimer);
        this.retryTimer = window.setTimeout(() => {
          this.failedTiles.clear();
          this.loadViewport();
        }, this.retryDelay);
      }
    } finally {
      this.loadingTiles.delete(k);
      this.emitStats();
      if (this.queue.length && this.status.osm !== "error") this.pump();
    }
  }

  private async groundHeights(tile: OsmTile) {
    const mode = this.terrainOn ? "terrain" : "ellipsoid";
    if (tile.terrainMode === mode) return;
    tile.baseHeights.clear();
    if (this.terrainOn && tile.buildings.length) {
      const carto = tile.buildings.map((b) => Cartographic.fromDegrees(b.centroid[0], b.centroid[1]));
      try {
        const res = await sampleTerrainMostDetailed(this.viewer.terrainProvider, carto);
        res.forEach((c, i) => tile.baseHeights.set(tile.buildings[i].key, Number.isFinite(c.height) ? c.height : 0));
      } catch {
        /* keep 0 */
      }
    }
    tile.terrainMode = mode;
  }

  private async renderTile(tile: OsmTile, rebuild: boolean) {
    if (this.dead) return;
    const prims = this.viewer.scene.primitives;
    if (rebuild && tile.buildingPrim) {
      prims.remove(tile.buildingPrim);
      tile.buildingPrim = undefined;
    }
    await this.groundHeights(tile);
    if (this.dead) return;

    if (!tile.buildingPrim && tile.buildings.length) {
      if (this.colorMode === "massing") {
        const { instances, items } = buildMassingInstances(tile.buildings, tile.baseHeights);
        tile.massingItems = items;
        tile.buildingPrim = prims.add(
          new Primitive({
            geometryInstances: instances,
            appearance: massingAppearance(this.facade),
            shadows: ShadowMode.ENABLED,
            asynchronous: true,
            releaseGeometryInstances: true,
          }),
        );
        if (this.floorCut != null || this.isolated) this.whenReady(tile.buildingPrim, () => this.applyFloorVisibility(tile));
      } else {
        tile.massingItems = undefined;
        const instances: GeometryInstance[] = [];
        for (const b of tile.buildings) {
          const base = tile.baseHeights.get(b.key) ?? 0;
          try {
            const [outer, ...holes] = b.rings;
            const hierarchy = new PolygonHierarchy(
              Cartesian3.fromDegreesArray(outer.slice(0, -1).flat()),
              holes.map((h) => new PolygonHierarchy(Cartesian3.fromDegreesArray(h.slice(0, -1).flat()))),
            );
            instances.push(
              new GeometryInstance({
                id: `b:${b.key}`,
                geometry: new PolygonGeometry({
                  polygonHierarchy: hierarchy,
                  height: base + b.minHeight,
                  extrudedHeight: base + b.displayHeight,
                  vertexFormat: PerInstanceColorAppearance.VERTEX_FORMAT,
                }),
                attributes: {
                  color: ColorGeometryInstanceAttribute.fromColor(buildingColor(b, this.colorMode)),
                  show: new ShowGeometryInstanceAttribute(true),
                },
              }),
            );
          } catch {
            /* skip degenerate footprint */
          }
        }
        tile.buildingPrim = prims.add(
          new Primitive({
            geometryInstances: instances,
            appearance: new PerInstanceColorAppearance({ translucent: false, closed: true }),
            shadows: ShadowMode.ENABLED,
            asynchronous: true,
            releaseGeometryInstances: true,
          }),
        );
      }
    }

    if (!rebuild) {
      const roads = tile.lines.filter((l) => l.kind === "road");
      const peds = tile.lines.filter((l) => l.kind === "pedestrian");
      if (roads.length)
        tile.roadPrim = prims.add(
          new GroundPolylinePrimitive({
            geometryInstances: roads.map(
              (l) =>
                new GeometryInstance({
                  id: `l:${l.key}`,
                  geometry: new GroundPolylineGeometry({ positions: Cartesian3.fromDegreesArray(l.points.flat()), width: ROAD_WIDTH[l.roadClass!] }),
                  attributes: { color: ColorGeometryInstanceAttribute.fromColor(Color.fromCssColorString(ROAD_COLORS[l.roadClass!]).withAlpha(0.95)) },
                }),
            ),
            appearance: new PolylineColorAppearance(),
            classificationType: ClassificationType.BOTH,
            asynchronous: true,
          }),
        );
      if (peds.length)
        tile.pedPrim = prims.add(
          new GroundPolylinePrimitive({
            geometryInstances: peds.map(
              (l) =>
                new GeometryInstance({
                  id: `l:${l.key}`,
                  geometry: new GroundPolylineGeometry({ positions: Cartesian3.fromDegreesArray(l.points.flat()), width: 2.5 }),
                  attributes: { color: ColorGeometryInstanceAttribute.fromColor(Color.fromCssColorString(PED_COLORS[l.pedClass!])) },
                }),
            ),
            appearance: new PolylineColorAppearance(),
            classificationType: ClassificationType.BOTH,
            asynchronous: true,
          }),
        );
      const byLayer = new Map<AreaLayer, AreaFeature[]>();
      for (const a of tile.areas) byLayer.set(a.layer, [...(byLayer.get(a.layer) ?? []), a]);
      for (const [layer, list] of byLayer) {
        const inst: GeometryInstance[] = [];
        for (const a of list) {
          try {
            const [outer, ...holes] = a.rings;
            inst.push(
              new GeometryInstance({
                id: `a:${a.key}`,
                geometry: new PolygonGeometry({
                  polygonHierarchy: new PolygonHierarchy(
                    Cartesian3.fromDegreesArray(outer.slice(0, -1).flat()),
                    holes.map((h) => new PolygonHierarchy(Cartesian3.fromDegreesArray(h.slice(0, -1).flat()))),
                  ),
                }),
                attributes: {
                  color: ColorGeometryInstanceAttribute.fromColor(
                    Color.fromCssColorString(AREA_COLORS[a.category] ?? AREA_COLORS.default).withAlpha(layer === "landuse" ? 0.38 : 0.5),
                  ),
                },
              }),
            );
          } catch {
            /* skip */
          }
        }
        if (inst.length)
          tile.areaPrims[layer] = prims.add(
            new GroundPrimitive({
              geometryInstances: inst,
              appearance: new PerInstanceColorAppearance({ flat: true, translucent: true }),
              classificationType: ClassificationType.BOTH,
              asynchronous: true,
            }),
          );
      }
    }
    this.applyVisibility();
  }

  // ───────────────────────── visibility & styling ─────────────────────────
  setLayer(id: LayerId, on: boolean) {
    this.visible[id] = on;
    if (id === "density") {
      if (on) this.computeDensity();
      else this.clearDensity();
    }
    this.applyVisibility();
  }
  getLayers() { return { ...this.visible }; }

  private applyVisibility() {
    if (this.dead) return;
    const photorealOn = !!this.photoreal;
    for (const t of this.tiles.values()) {
      // OSM extrusions stay loaded for picking/analysis but are hidden under the photoreal mesh.
      if (t.buildingPrim) t.buildingPrim.show = this.visible.buildings && !photorealOn && !this.ionBuildings;
      if (t.roadPrim) t.roadPrim.show = this.visible.roads;
      if (t.pedPrim) t.pedPrim.show = this.visible.pedestrian;
      for (const [layer, prim] of Object.entries(t.areaPrims)) if (prim) prim.show = this.visible[layer as AreaLayer];
    }
    if (this.ionBuildings) this.ionBuildings.show = this.visible.buildings && !photorealOn;
    if (this.densityPrim) this.densityPrim.show = this.visible.density;
    this.zoneDs.show = this.visible.zones;
    this.annotationDs.show = this.visible.annotations;
    this.render();
  }

  setColorMode(mode: BuildingColorMode) {
    const wasMassing = this.colorMode === "massing";
    this.colorMode = mode;
    if (wasMassing !== (mode === "massing")) {
      // Geometry differs (storey slabs vs one block): rebuild the building primitives.
      if (mode !== "massing") this.isolated = null;
      for (const t of this.tiles.values()) this.renderTile(t, true);
      this.render();
      return;
    }
    if (mode === "massing") return;
    for (const t of this.tiles.values()) {
      const prim = t.buildingPrim;
      if (!prim) continue;
      const apply = () => {
        for (const b of t.buildings) {
          const attrs = prim.getGeometryInstanceAttributes(`b:${b.key}`);
          if (attrs) attrs.color = ColorGeometryInstanceAttribute.toValue(buildingColor(b, mode));
        }
        this.render();
      };
      if (prim.ready) apply();
      else {
        const off = this.viewer.scene.postRender.addEventListener(() => {
          if (prim.ready) {
            off();
            apply();
          }
        });
      }
    }
    if (this.ionBuildings) {
      this.ionBuildings.style = new Cesium3DTileStyle(
        mode === "height"
          ? { color: { conditions: [["${feature['cesium#estimatedHeight']} >= 45", "color('#f0a24b')"], ["${feature['cesium#estimatedHeight']} >= 24", "color('#c9d46a')"], ["${feature['cesium#estimatedHeight']} >= 12", "color('#62c2a2')"], ["true", "color('#3f8fa6')"]] } }
          : { color: "color('#d8d0c2')" },
      );
    }
    this.render();
  }

  // ───────────────────────── massing: façade, cut, isolate ─────────────────────────
  private whenReady(prim: Primitive, fn: () => void) {
    if (prim.ready) return fn();
    if (this.dead) return;
    const off = this.viewer.scene.postRender.addEventListener(() => {
      if (prim.isDestroyed()) return off();
      if (prim.ready) {
        off();
        fn();
      }
    });
  }

  setFacade(on: boolean) {
    this.facade = on;
    for (const t of this.tiles.values()) if (t.buildingPrim && t.massingItems) t.buildingPrim.appearance = massingAppearance(on);
    this.render();
  }

  /** Hide storeys at or above floor index `n` (null = show all). */
  setFloorCut(n: number | null) {
    this.floorCut = n;
    this.refreshFloorVisibility();
  }

  isolateFloor(on: boolean) {
    const s = this.currentSelection;
    this.isolated = on && s && s.kind === "floor" ? { key: s.building.key, index: s.floor } : null;
    this.refreshFloorVisibility();
  }

  private refreshFloorVisibility() {
    for (const t of this.tiles.values()) if (t.buildingPrim && t.massingItems) this.whenReady(t.buildingPrim, () => this.applyFloorVisibility(t));
    this.render();
  }

  private applyFloorVisibility(t: OsmTile) {
    const prim = t.buildingPrim;
    if (!prim || !t.massingItems || prim.isDestroyed()) return;
    const cut = this.floorCut;
    const iso = this.isolated;
    for (const it of t.massingItems) {
      let show = true;
      if (iso && it.key === iso.key) show = it.kind === "slab" && it.floor === iso.index;
      else if (cut != null) {
        if (it.kind === "slab") show = it.floor < cut;
        else if (it.kind === "roof") show = it.drawn <= cut;
      }
      if (show === it.shown) continue;
      const attrs = prim.getGeometryInstanceAttributes(it.id);
      if (attrs) {
        attrs.show = ShowGeometryInstanceAttribute.toValue(show);
        it.shown = show;
      }
    }
    this.render();
  }

  /** Highest storey count among loaded buildings (for the cut slider). */
  maxFloors(): number {
    let m = 0;
    for (const { b } of this.buildingIndex.values()) m = Math.max(m, floorsFor(b) ?? 0);
    return m;
  }

  // ───────────────────────── analysis ─────────────────────────
  private allBuildings(): BuildingFeature[] {
    return [...this.buildingIndex.values()].map((v) => v.b);
  }

  private emitStats() {
    if (this.dead) return;
    const bs = this.allBuildings();
    const known = bs.filter((b) => b.heightSource !== "unknown");
    const bins = [[0, 6], [6, 12], [12, 24], [24, 45], [45, 80], [80, Infinity]] as const;
    const roadKm: Record<string, number> = {};
    let pedKm = 0;
    const seen = new Set<string>();
    let greenHa = 0, publicHa = 0;
    for (const t of this.tiles.values()) {
      for (const l of t.lines) {
        if (seen.has(l.key)) continue;
        seen.add(l.key);
        const km = lineLength(l.points) / 1000;
        if (l.kind === "road") roadKm[l.roadClass!] = (roadKm[l.roadClass!] ?? 0) + km;
        else pedKm += km;
      }
      for (const a of t.areas) {
        if (a.layer === "green") greenHa += a.areaM2 / 10000;
        if (a.layer === "public") publicHa += a.areaM2 / 10000;
      }
    }
    this.emit("stats", {
      buildings: bs.length,
      heightKnown: bs.filter((b) => b.heightSource === "osm-height").length,
      levelsDerived: bs.filter((b) => b.heightSource === "osm-levels").length,
      unknown: bs.filter((b) => b.heightSource === "unknown").length,
      meanKnownHeight: known.length ? known.reduce((s, b) => s + b.displayHeight, 0) / known.length : null,
      maxHeight: known.length ? Math.max(...known.map((b) => b.displayHeight)) : null,
      histogram: bins.map(([a, z]) => ({
        label: z === Infinity ? `${a}+ m` : `${a}–${z} m`,
        count: known.filter((b) => b.displayHeight >= a && b.displayHeight < z).length,
      })),
      roadKm, pedKm, greenHa, publicHa,
      tilesLoaded: this.tiles.size,
      maxFloors: this.maxFloors(),
    });
    if (this.visible.density) this.computeDensity();
  }

  setDensityOptions(metric: "coverage" | "far", cellM: number) {
    this.densityMetric = metric;
    this.densityCellM = cellM;
    if (this.visible.density) this.computeDensity();
  }

  private clearDensity() {
    if (this.densityPrim) this.viewer.scene.primitives.remove(this.densityPrim);
    this.densityPrim = undefined;
    this.densityCells = [];
  }

  computeDensity() {
    this.clearDensity();
    const bs = this.allBuildings();
    if (!bs.length) return;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const t of this.tiles.values()) {
      const [x, y] = t.key.split(":").map(Number);
      w = Math.min(w, x * TILE_DEG); s = Math.min(s, y * TILE_DEG);
      e = Math.max(e, (x + 1) * TILE_DEG); n = Math.max(n, (y + 1) * TILE_DEG);
    }
    try {
      this.densityCells = densityGrid(
        bs.map((b) => ({ centroid: b.centroid, areaM2: b.areaM2, levels: b.levels })),
        [w, s, e, n],
        this.densityCellM,
      );
    } catch {
      return;
    }
    const inst = this.densityCells.map(
      (c, i) =>
        new GeometryInstance({
          id: `d:${i}`,
          geometry: new RectangleGeometry({ rectangle: Rectangle.fromDegrees(...c.bbox) }),
          attributes: {
            color: ColorGeometryInstanceAttribute.fromColor(
              densityColor(this.densityMetric === "coverage" ? c.coverage : c.far, this.densityMetric),
            ),
          },
        }),
    );
    if (!inst.length) return;
    this.densityPrim = this.viewer.scene.primitives.add(
      new GroundPrimitive({
        geometryInstances: inst,
        appearance: new PerInstanceColorAppearance({ flat: true, translucent: true }),
        classificationType: ClassificationType.BOTH,
        asynchronous: true,
      }),
    );
    this.applyVisibility();
  }

  // ───────────────────────── picking & selection ─────────────────────────
  private pickCartesian(pos: Cartesian2): Cartesian3 | undefined {
    const scene = this.viewer.scene;
    if (scene.pickPositionSupported) {
      const p = scene.pickPosition(pos);
      if (defined(p)) return p;
    }
    const ray = this.viewer.camera.getPickRay(pos);
    if (ray && scene.globe.show) {
      const g = scene.globe.pick(ray, scene);
      if (g) return g;
    }
    return this.viewer.camera.pickEllipsoid(pos) ?? undefined;
  }

  private onMove(pos: Cartesian2) {
    if (this.tool !== "select" && this.toolPoints.length && !this.toolDone) {
      this.updateToolPreview(pos);
    }
    const now = performance.now();
    if (now - this.lastCursor < 120) return;
    this.lastCursor = now;
    const c = this.pickCartesian(pos);
    if (!c) return this.emit("cursor", null);
    const g = Cartographic.fromCartesian(c);
    this.emit("cursor", {
      lon: CMath.toDegrees(g.longitude),
      lat: CMath.toDegrees(g.latitude),
      h: this.terrainOn || this.photoreal ? g.height : null,
    });
  }

  private onClick(pos: Cartesian2) {
    if (this.tool !== "select") return this.addToolPoint(pos);
    const scene = this.viewer.scene;
    const picked = scene.pick(pos);
    const id: unknown = picked?.id;

    if (typeof id === "string") {
      if (id.startsWith("b:") || id.startsWith("r:")) return this.selectBuilding(id.slice(2), false);
      const fl = parseFloorId(id);
      if (fl) return this.selectFloor(fl.key, fl.index);
      if (id.startsWith("d:")) {
        const cell = this.densityCells[+id.slice(2)];
        if (cell) return this.select({ kind: "density", cell, metric: this.densityMetric });
      }
      if (id.startsWith("a:")) {
        const area = this.areaIndex.get(id.slice(2));
        if (area) {
          this.highlightRings(area.rings, 0);
          return this.select({ kind: "area", area });
        }
      }
    }
    if (id instanceof Entity && id.properties?.zoneId) {
      const z = this.zones.find((zz) => zz.id === id.properties!.zoneId.getValue());
      if (z) return this.select({ kind: "zone", zone: z });
    }
    if (picked instanceof Cesium3DTileFeature && this.ionBuildings && picked.tileset === this.ionBuildings) {
      const props: Record<string, unknown> = {};
      for (const name of picked.getPropertyIds()) props[name] = picked.getProperty(name);
      return this.select({ kind: "ion-building", properties: props });
    }
    // Photoreal mesh (or ground): resolve to the OSM footprint under the clicked point.
    const c = this.pickCartesian(pos);
    if (c) {
      const g = Cartographic.fromCartesian(c);
      const pt: LonLat = [CMath.toDegrees(g.longitude), CMath.toDegrees(g.latitude)];
      const hit = this.findBuildingAt(pt);
      if (hit) return this.selectBuilding(hit.key, !!this.photoreal);
      if (this.photoreal && picked) return this.select({ kind: "photoreal-only", lon: pt[0], lat: pt[1], h: g.height });
    }
    this.select(null);
  }

  private findBuildingAt(pt: LonLat): BuildingFeature | undefined {
    for (const { b } of this.buildingIndex.values()) {
      const [w, s, e, n] = ringBBox(b.rings[0]);
      if (pt[0] < w || pt[0] > e || pt[1] < s || pt[1] > n) continue;
      if (pointInPolygon(pt, b.rings)) return b;
    }
    return undefined;
  }

  private async selectBuilding(key: string, onPhotoreal: boolean) {
    const entry = this.buildingIndex.get(key);
    if (!entry) return;
    const tile = this.tiles.get(entry.tile);
    const b = entry.b;
    const ground = this.terrainOn ? tile?.baseHeights.get(b.key) ?? null : null;
    this.highlightRings(b.rings, onPhotoreal ? null : (ground ?? 0) + b.displayHeight);
    this.select({ kind: "building", building: b, groundElevation: ground, onPhotoreal });
  }

  private selectFloor(key: string, index: number) {
    const entry = this.buildingIndex.get(key);
    if (!entry) return;
    const b = entry.b;
    const total = floorsFor(b);
    const src = floorsSource(b);
    if (total == null || src == null) return this.selectBuilding(key, false);
    const ground = this.tiles.get(entry.tile)?.baseHeights.get(b.key) ?? 0;
    const bottom = ground + b.minHeight + index * STOREY_PITCH_M;
    this.selectionDs.entities.removeAll();
    const color = Color.fromCssColorString("#ffd36b");
    for (const h of [bottom + 0.05, bottom + SLAB_HEIGHT_M + 0.05])
      this.selectionDs.entities.add({
        polyline: { positions: Cartesian3.fromDegreesArrayHeights(b.rings[0].flatMap((p) => [p[0], p[1], h])), width: 3.5, material: color },
      });
    this.render();
    this.select({
      kind: "floor", building: b, groundElevation: this.terrainOn ? ground : null, onPhotoreal: false,
      floor: index, totalFloors: total, floorsSource: src,
    });
  }

  private highlightRings(rings: LonLat[][], roofHeight: number | null) {
    this.selectionDs.entities.removeAll();
    const outer = rings[0];
    const color = Color.fromCssColorString("#ffd36b");
    if (roofHeight == null) {
      this.selectionDs.entities.add({
        polyline: { positions: Cartesian3.fromDegreesArray(outer.flat()), width: 4, clampToGround: true, material: color, classificationType: ClassificationType.BOTH },
      });
    } else {
      this.selectionDs.entities.add({
        polyline: { positions: Cartesian3.fromDegreesArrayHeights(outer.flatMap((p) => [p[0], p[1], roofHeight + 0.3])), width: 3, material: color },
      });
      this.selectionDs.entities.add({
        polyline: { positions: Cartesian3.fromDegreesArray(outer.flat()), width: 3, clampToGround: true, material: color },
      });
    }
    this.render();
  }

  private currentSelection: Selection = null;
  private select(s: Selection) {
    this.currentSelection = s;
    if (!s) this.selectionDs.entities.removeAll();
    if (this.isolated && (!s || s.kind !== "floor" || s.building.key !== this.isolated.key || s.floor !== this.isolated.index)) {
      this.isolated = null;
      this.refreshFloorVisibility();
    }
    this.emit("selection", s);
    this.render();
  }
  clearSelection() { this.select(null); }

  // ───────────────────────── tools ─────────────────────────
  setTool(t: Tool) {
    this.tool = t;
    this.toolDone = false;
    this.previewPos = undefined;
    this.toolPoints = [];
    this.toolDs.entities.removeAll();
    this.emit("measurement", null);
    this.viewer.scene.canvas.style.cursor = t === "select" ? "default" : "crosshair";
    this.render();
  }
  getTool() { return this.tool; }

  private previewPos?: Cartesian3;
  private toolDone = false;

  private addToolPoint(pos: Cartesian2) {
    const c = this.pickCartesian(pos);
    if (!c) return;
    if (this.tool === "annotate") {
      const g = Cartographic.fromCartesian(c);
      this.emit("annotationRequest", { lon: CMath.toDegrees(g.longitude), lat: CMath.toDegrees(g.latitude), h: g.height });
      return;
    }
    if (this.toolDone) {
      // a finished measurement: next tap starts a new one
      this.toolDone = false;
      this.toolPoints = [];
      this.toolDs.entities.removeAll();
    }
    this.toolPoints.push(c);
    this.toolDs.entities.add({
      position: c,
      point: { pixelSize: 9, color: Color.fromCssColorString("#ffd36b"), outlineColor: Color.BLACK, outlineWidth: 1, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    });
    if (this.toolPoints.length === 1) this.createToolShape();
    if (this.tool === "height" && this.toolPoints.length === 2) this.finishTool();
    else this.emitMeasurement(false);
    this.render();
  }

  private createToolShape() {
    const pts = () => (this.previewPos ? [...this.toolPoints, this.previewPos] : this.toolPoints);
    const yellow = Color.fromCssColorString("#ffd36b");
    if (this.tool === "distance" || this.tool === "height") {
      this.toolDs.entities.add({
        polyline: { positions: new CallbackProperty(pts, false), width: 3, material: yellow, depthFailMaterial: new PolylineDashMaterialProperty({ color: yellow }) },
      });
    } else {
      this.toolDs.entities.add({
        polygon: { hierarchy: new CallbackProperty(() => new PH(pts()), false), material: yellow.withAlpha(0.28), perPositionHeight: !!this.photoreal, classificationType: ClassificationType.BOTH },
      });
      this.toolDs.entities.add({
        polyline: { positions: new CallbackProperty(() => { const p = pts(); return p.length > 1 ? [...p, p[0]] : p; }, false), width: 2.5, material: yellow, clampToGround: !this.photoreal },
      });
    }
  }

  private updateToolPreview(pos: Cartesian2) {
    const c = this.pickCartesian(pos);
    if (!c) return;
    this.previewPos = c;
    this.render();
  }

  private toLonLat(c: Cartesian3): [number, number, number] {
    const g = Cartographic.fromCartesian(c);
    return [CMath.toDegrees(g.longitude), CMath.toDegrees(g.latitude), g.height];
  }

  private emitMeasurement(done: boolean) {
    const ll = this.toolPoints.map((p) => this.toLonLat(p));
    const m: Measurement = { tool: this.tool as Measurement["tool"], points: ll.length, done };
    if (this.tool === "distance") m.distanceM = lineLength(ll.map((p) => [p[0], p[1]] as LonLat));
    if (this.tool === "area" || this.tool === "zone" || this.tool === "select-area") {
      m.tool = "area";
      m.areaM2 = ll.length >= 3 ? polygonArea([[...ll.map((p) => [p[0], p[1]] as LonLat), [ll[0][0], ll[0][1]]]]) : 0;
      m.distanceM = ll.length >= 2 ? lineLength([...ll, ll[0]].map((p) => [p[0], p[1]] as LonLat)) : 0;
    }
    if (this.tool === "height" && ll.length === 2) {
      m.verticalM = Math.abs(ll[1][2] - ll[0][2]);
      m.horizontalM = haversine([ll[0][0], ll[0][1]], [ll[1][0], ll[1][1]]);
      m.slopeM = Cartesian3.distance(this.toolPoints[0], this.toolPoints[1]);
    }
    this.emit("measurement", m);
  }

  finishTool() {
    if (this.tool === "select" || this.tool === "annotate") return;
    this.previewPos = undefined;
    if (this.tool === "zone") {
      if (this.toolPoints.length >= 3) {
        const ring = this.toolPoints.map((p) => this.toLonLat(p)).map((p) => [p[0], p[1]] as LonLat);
        this.emit("zoneRequest", { ring: [...ring, ring[0]] });
      }
      this.toolPoints = [];
      this.toolDs.entities.removeAll();
      return;
    }
    if (this.tool === "select-area") {
      if (this.toolPoints.length >= 3) {
        const ring = this.toolPoints.map((p) => this.toLonLat(p)).map((p) => [p[0], p[1]] as LonLat);
        const closed = [...ring, ring[0]];
        this.emit("areaSelection", { ring: closed, bbox: ringBBox(closed), areaM2: polygonArea([closed]), perimeterM: lineLength(closed) });
      }
      this.toolDone = true;
      this.emitMeasurement(true);
      this.render();
      return;
    }
    this.toolDone = true;
    this.emitMeasurement(true);
    this.render();
  }

  clearTool() { this.setTool(this.tool); }

  // ───────────────────────── annotations & illustrative zones ─────────────────────────
  private loadSaved() {
    try {
      this.annotations = JSON.parse(localStorage.getItem(LS_ANN) ?? "[]");
      this.zones = JSON.parse(localStorage.getItem(LS_ZONES) ?? "[]");
    } catch {
      this.annotations = [];
      this.zones = [];
    }
    this.drawAnnotations();
    this.drawZones();
  }
  private persist() {
    try {
      localStorage.setItem(LS_ANN, JSON.stringify(this.annotations));
      localStorage.setItem(LS_ZONES, JSON.stringify(this.zones));
    } catch {
      /* ignore */
    }
    this.emit("annotations", this.annotations);
    this.emit("zones", this.zones);
  }
  getAnnotations() { return this.annotations; }
  getZones() { return this.zones; }

  addAnnotation(a: Omit<Annotation, "id" | "created">) {
    this.annotations = [...this.annotations, { ...a, id: crypto.randomUUID(), created: new Date().toISOString() }];
    this.drawAnnotations();
    this.persist();
  }
  removeAnnotation(id: string) {
    this.annotations = this.annotations.filter((a) => a.id !== id);
    this.drawAnnotations();
    this.persist();
  }
  addZone(z: Omit<Zone, "id" | "created">) {
    this.zones = [...this.zones, { ...z, id: crypto.randomUUID(), created: new Date().toISOString() }];
    this.drawZones();
    this.persist();
  }
  removeZone(id: string) {
    this.zones = this.zones.filter((z) => z.id !== id);
    this.drawZones();
    this.persist();
    this.select(null);
  }

  private drawAnnotations() {
    this.annotationDs.entities.removeAll();
    for (const a of this.annotations) {
      this.annotationDs.entities.add({
        position: Cartesian3.fromDegrees(a.lon, a.lat, a.h),
        point: { pixelSize: 10, color: Color.fromCssColorString("#4fd1c5"), outlineColor: Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        label: {
          text: a.text, font: "600 13px Inter, system-ui, sans-serif", fillColor: Color.WHITE,
          showBackground: true, backgroundColor: Color.fromCssColorString("#0b0f14").withAlpha(0.85),
          backgroundPadding: new Cartesian2(8, 5), style: LabelStyle.FILL,
          verticalOrigin: VerticalOrigin.BOTTOM, horizontalOrigin: HorizontalOrigin.CENTER,
          pixelOffset: new Cartesian2(0, -14), disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new NearFarScalar(300, 1, 8000, 0.6),
        },
      });
    }
    this.render();
  }

  private drawZones() {
    this.zoneDs.entities.removeAll();
    for (const z of this.zones) {
      const cls = ZONE_CLASSES.find((c) => c.id === z.cls) ?? ZONE_CLASSES[0];
      const col = Color.fromCssColorString(cls.color);
      const e = this.zoneDs.entities.add({
        polygon: { hierarchy: new PolygonHierarchy(Cartesian3.fromDegreesArray(z.ring.slice(0, -1).flat())), material: col.withAlpha(0.35), classificationType: ClassificationType.BOTH },
        polyline: { positions: Cartesian3.fromDegreesArray(z.ring.flat()), width: 2.5, material: new PolylineDashMaterialProperty({ color: col, dashLength: 14 }), clampToGround: true },
      });
      e.properties = { zoneId: new ConstantProperty(z.id) } as never;
      const lon = z.ring.reduce((s, p) => s + p[0], 0) / z.ring.length;
      const lat = z.ring.reduce((s, p) => s + p[1], 0) / z.ring.length;
      this.zoneDs.entities.add({
        position: Cartesian3.fromDegrees(lon, lat),
        label: {
          text: `ILLUSTRATIVE · ${cls.label}${z.name ? `\n${z.name}` : ""}`, font: "700 12px Inter, system-ui, sans-serif",
          fillColor: Color.WHITE, showBackground: true, backgroundColor: col.withAlpha(0.8),
          heightReference: HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new NearFarScalar(300, 1, 8000, 0.55),
        },
      });
    }
    this.render();
  }

  exportGeoJSON(): string {
    return JSON.stringify(
      {
        type: "FeatureCollection",
        name: "urbanverse-planning-layer",
        features: [
          ...this.zones.map((z) => ({
            type: "Feature",
            properties: { kind: "illustrative-zone", class: z.cls, name: z.name, created: z.created, status: "ILLUSTRATIVE — not official zoning", areaM2: Math.round(polygonArea([z.ring])) },
            geometry: { type: "Polygon", coordinates: [z.ring] },
          })),
          ...this.annotations.map((a) => ({
            type: "Feature",
            properties: { kind: "annotation", text: a.text, created: a.created },
            geometry: { type: "Point", coordinates: [a.lon, a.lat, a.h] },
          })),
        ],
      },
      null,
      2,
    );
  }
}
