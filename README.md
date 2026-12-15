# URBANVERSE 3D

3D city exploration and urban-planning platform. First city: **Dar es Salaam, Tanzania**.
Built with **React + TypeScript + Vite + CesiumJS**, using real OpenStreetMap data and (optionally)
Google Photorealistic 3D Tiles for textured, photogrammetric buildings.

> Rule of the platform: **nothing is invented.** Every building, road and area comes from a named data
> source. Derived numbers are labelled *Derived*; user sketches are labelled *Illustrative*.

---

## Quick start (Windows, macOS, Linux)

Requirements: **Node.js 20+** (22 recommended). In this workspace, dependencies are already provisioned locally. Do not run `npm ci` or `npm install`; start the existing environment with `npm run dev`.

```bash
cd Urbanverse
npm run dev          # http://localhost:5173
```

Production build:

```bash
npm run build        # outputs dist/
npm run preview      # serve dist/ locally on http://localhost:4173
npm test             # unit tests (geometry, OSM parsing, height provenance)
```

A pre-built copy is already in `dist/` — it can be opened through any static server
(e.g. `npx serve dist`). It will not work by double-clicking `index.html` because CesiumJS loads web workers.

## Enabling photorealistic buildings and terrain

The app runs with **no keys** (OSM buildings, flat terrain, satellite base imagery).
Two optional services upgrade it:

| Service | What it unlocks | Cost | Where |
|---|---|---|---|
| **Google Maps Platform – Map Tiles API** | Photorealistic 3D Tiles (textured façades, roofs, trees) | **Paid** — billing account required; monthly free allowance, then per-request billing | console.cloud.google.com → enable *Map Tiles API* |
| Google **Geocoding API** (same key) | Search while photoreal mode is on (required by Google's terms) | **Paid** per request | same console |
| **Cesium ion** token | Cesium World Terrain (real elevation, 5 m contours) + Cesium OSM Buildings | Free Community tier (non-commercial / limited use); commercial plans paid | ion.cesium.com |

Two ways to provide them:

1. **Per device, no rebuild:** ⚙ Settings in the app → paste key/token → *Save & reload*. Stored only in that
   browser's localStorage.
2. **For a deployment:** copy `.env.example` to `.env.local` (or set Netlify environment variables) and fill
   `VITE_GOOGLE_MAPS_API_KEY` and/or `VITE_CESIUM_ION_TOKEN`, then `npm run build`.

**Security note.** Both services are designed to be called *from the browser*, so the key necessarily reaches the
client. They are not server secrets; they must be protected by restrictions instead:

- Google key: *Application restriction → Websites* (your domain + `localhost`), *API restriction → Map Tiles API
  (+ Geocoding API)*, and set a **daily quota cap** in the console to bound cost.
- Cesium ion token: restrict *Allowed URLs* to your domains; scope `assets:read` only.
- Never put an unrestricted or server-side key in a `VITE_*` variable. `.env.local` is git-ignored.

Photoreal mode is **off by default** and asks for confirmation before the first billed request.

## Features

### Explore
- Smooth Cesium 3D navigation: drag, scroll/pinch zoom, right-drag / two-finger tilt & rotate; 2D/3D, north-up,
  home, zoom, my-location buttons.
- Google Photorealistic 3D Tiles (textured mesh) where Google has coverage — see *Coverage* below.
- Live **OpenStreetMap building footprints** streamed for the area in view (≈1 km² tiles, ≤30 cached), extruded as
  LOD1 blocks. Colour modes: Neutral · Data source · Height · Use.
- Optional Cesium OSM Buildings and Cesium World Terrain (ion).
- Base imagery: Esri satellite, OSM streets, CARTO dark — auto-fallback if a service is unreachable.
- World search with 300 ms Photon autocomplete, category-grouped results, decimal/DMS coordinates, recent searches, Nominatim submit fallback, and Google Geocoding when photoreal is on. Search-this-view lists mapped OSM POIs and tags. Preset viewpoints for Dar es Salaam.
- Sun & shadow study: any date, 06:00–19:00 East Africa Time.

### Plan
- Layers: land use, green infrastructure, public spaces, water, road hierarchy (trunk→track), pedestrian network,
  building density grid, illustrative zones, annotations, elevation contours (with terrain).
- Height analysis: distribution histogram, coverage of height data, mean/max of *known* heights.
- Density analysis: building coverage ratio (BCR) or floor-area ratio (FAR) on a 50/100/250 m grid.
- Network & open-space totals for loaded areas.
- Tools: distance, area/perimeter, height difference, planning notes, illustrative zone drawing.
- Export notes + zones as **GeoJSON**. Saved per device (localStorage).
- Select-area polygon sketch with derived area, perimeter, bounds and clipped OSM feature loading; basic GeoJSON/DXF and SVG export foundations; local JSON project saves; analysis helpers include Nolli tag classification, UTM projection, walking-network travel times and DEM contour segments.

### Studio
- Map Studio workspace with a step rail, coordinate polygon or radius site entry, buffered OSM loading and IndexedDB cache, current Plan selection reuse, editable SVG layers, 150/300 dpi PNG, print setup, multi-map sheets, presets, project save/restore and JSON import/export. OBJ and GLB export known-height massing footprints. Terrarium contours use a multi-tile mosaic (up to 16 tiles; ~30 m source resolution). Walking reach envelopes run in a worker at an assumed 4.8 km/h and are labelled as buffered convex-hull approximations. Studio exports OSM site features and contours to GeoJSON and contour lines/labels to DXF. **Studio is incomplete**: slope, shadow and axonometric analysis, Nolli overrides, rectangle drawing, complete per-layer controls, and some map themes still need work; see `URBANVERSE-STATUS.md`.

### Massing & storey layers (default style)
- Buildings with known floors are drawn as stacked storey slabs (3.0 m floor-to-floor, assumed), capped at the building's real height.
- An optional **generic** façade texture draws procedural windows per storey. It is clearly labelled as not the real appearance.
- Tap a storey to inspect it. In Plan mode you can cut the city at any floor or isolate one floor.
- Buildings with no height data stay plain grey 3 m blocks. They never get invented storeys.

### Building inspection
Click/tap any building (on OSM extrusions **or** on the Google photoreal mesh — the clicked point is matched to the
OSM footprint underneath) to see: footprint area, perimeter, courtyards, centroid, ground elevation (with terrain),
height and how it was obtained, floors, roof/wall materials if tagged, building type, use, address, 3D
representation, source, confidence, all OSM tags and a link to the feature on openstreetmap.org.

Height rules (`src/data/osm.ts`):

| Case | Shown height | Confidence |
|---|---|---|
| `height=*` tagged | as tagged | High |
| only `building:levels=*` | levels × 3.0 m (+ roof levels) | Medium — labelled *Derived* |
| neither | **Unknown**, drawn grey at a nominal 3 m so the footprint is visible | Low |

Unknown heights are excluded from all height statistics.

## Coverage — what was verified

- **Google Photorealistic 3D Tiles:** Google publishes coverage only as an interactive map
  (developers.google.com/maps/documentation/javascript/3d/coverage). Terrain is global; *textured 3D surface data
  (buildings)* is limited to the areas shown in blue. During this build I could not reach Google's tile service from
  the build environment, so **coverage of Dar es Salaam is not confirmed.** Check it yourself: open that page and
  search "Dar es Salaam", or enable photoreal mode in the app — where coverage is absent you will see terrain draped
  with imagery rather than buildings.
- **OpenStreetMap:** Dar es Salaam has had extensive community mapping (e.g. the Ramani Huria project community
  mapping), so footprints are generally dense; height/levels tagging is much sparser. Use *Data source* colour mode
  to see exactly where heights are real.
- **Other textured datasets:** commercial city models (e.g. on CGTrader/3DOcean) exist but are paid, offline and of
  unverified provenance; not integrated.

## Architecture

```
src/
  App.tsx                 UI shell & state wiring
  cesium/engine.ts        CityEngine — Cesium viewer, OSM tile streaming, layers, picking, tools
  cesium/styles.ts        colour palettes and legends
  data/osm.ts             Overpass JSON → typed features with provenance (height, use, confidence)
  data/overpass.ts        Overpass client (mirror fallback)
  data/geocode.ts         Nominatim / Google geocoding
  lib/geo.ts              pure geometry: area, centroid, point-in-polygon, density grid
  config/cities.ts        city registry — add a Tanzanian city here
  config/env.ts           keys from VITE_* or per-device Settings
  components/             panels, inspector, dialogs
tests/                    Vitest unit tests
```

Why CesiumJS (not MapLibre or Three.js) as the single engine: it is the only open-source option that renders
**Google Photorealistic 3D Tiles**, global terrain, ground-clamped GIS overlays, geodesic measurement and shadows
in one WGS84 scene. MapLibre (used by the previous prototype) cannot render textured 3D Tiles; Three.js would
require rebuilding geospatial foundations. One engine keeps mobile memory use down.

**PostGIS (future):** the data layer is already isolated in `data/`. The next step is a small API
(e.g. Node + PostGIS + pg_tileserv / Martin) serving vetted datasets — official zoning, cadastral plots, surveyed
heights — as vector tiles or GeoJSON, replacing live Overpass calls for production traffic.

### Adding a city
Add an entry to `src/config/cities.ts` (bbox, home view, bookmarks). OSM streaming works anywhere.
Dodoma, Arusha, Mwanza and Zanzibar are pre-registered.

## Deployment

### GitHub Pages (live)
Repository: `graysonjn25/Urbanverse3D` → https://graysonjn25.github.io/Urbanverse3D/
Every push to `main` runs `.github/workflows/pages.yml` (tests → build with `BASE_PATH=/Urbanverse3D/` → publish to the
`gh-pages` branch). One-time setting: *Settings → Pages → Deploy from a branch → gh-pages / (root)*.
Browser keys for photoreal/terrain can be added as repository secrets `VITE_GOOGLE_MAPS_API_KEY` / `VITE_CESIUM_ION_TOKEN`
— they end up in the public site's JavaScript, so restrict them to `graysonjn25.github.io` first.

### Netlify (alternative, not performed)

Nothing was deployed. When you approve: connect the folder to Netlify (or `netlify deploy --prod`).
`netlify.toml` builds with `npm ci && npm run build`, publishes `dist/`, adds caching and security headers.
Set the `VITE_*` variables in *Site settings → Environment variables* before building.

Before production traffic: public Overpass and Nominatim servers are shared community resources with usage
policies — host your own instances or a PostGIS backend for heavy use.

## Licences & attribution

See `docs/DATA-SOURCES.md`. Attribution is displayed in-app (Cesium credit bar + ⓘ dialog).
