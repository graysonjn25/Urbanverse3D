# Changelog

## 0.6.9 — 2026-12-15 — Metric sheets and terrain mesh export
### Fixed (review before publishing)
- The Plan "Selected area" pop-up no longer covers the Studio export toolbar.

### Added
- Sheet SVGs now carry physical dimensions derived from the selected paper scale; layout reports the requested scale and fit status.
- Added north arrow, graphic scale, automatic visible-layer legend, author/date title block, and OSM attribution to standard map sheets.
- Added terrain OBJ and GLB downloads from the Terrarium elevation grid, sampled at a practical stride.
- Added preliminary road-junction markers and enclosed block polygonization from shared mapped vertices.
- Tests cover sheet dimensions, road-block faces and terrain mesh exports.

### Limitations
- Road face generation requires shared OSM junction vertices and does not split arbitrary geometric crossings. Axonometric scale remains approximate.
- Browser printing and mobile layouts have not been manually checked in this environment.

## 0.6.8 — 2026-12-15 — Studio drawing, terrain and print tools
### Added
- Rectangle, polygon and circle-radius site drawing from the Studio preview, plus a current Plan selection shortcut.
- Worker-derived slope angle grid, clipped contour polylines, and clipped slope preview cells from Terrarium DEM tiles.
- Derived BCR/FAR and land-use entropy grid features in GeoJSON, plus slope and isochrone features.
- Per-layer fill, visibility, opacity and ordering controls, persisted in Studio projects.
- Author field and site-fit scale estimate for the selected paper and orientation.
- Tests cover slope derivation, contour clipping, metric land-use mix, and print sheet maths.

## 0.6.7 — 2026-12-15 — Studio layer tools and drawing details
### Added
- Added a direct “Use current Plan selection” action in Studio site setup.
- Added a 2D oblique massing theme, a date/time shadow study for known heights, and layer visibility toggles saved in projects.
- Added collision-avoiding elevation labels to every fifth topographic contour.
- Isochrone polygons now export to DXF and GeoJSON, with method and walking-speed metadata.

## 0.6.6 — 2026-12-15 — Studio analysis completion pass
### Added
- Approximate solar shadow drawing controls for date/time, calculated only from buildings with mapped or levels-derived heights.
- 2D oblique massing preview with visible unknown-height footprints and no invented extrusion.
- Layer visibility controls in Style, saved/restored with the project; road and path themes render as open linework.
- Isochrone polygons are included in Studio DXF and GeoJSON with speed and approximation metadata.

## 0.6.5 — 2026-12-15 — Nolli overrides and mobile Studio layout
### Added
- Per-building illustrative public/private overrides in the Nolli theme; project saves retain overrides, and SVG separates public/private layers. Nolli DXF/GeoJSON exports expose corresponding categories.
- Studio steps now sit in a mobile bottom rail with the properties panel as a second bottom sheet.
- Nolli SVG layer assertions added to automated analysis tests.

## 0.6.4 — 2026-12-15 — Studio network and GIS exports
### Added
- Click a point in the selected Walking isochrones theme to calculate 5 / 10 / 15 minute envelopes in a Web Worker, using OSM walkable lines, 4.8 km/h and a clearly marked buffered convex-hull approximation.
- Terrarium DEM mosaic fetch across up to 16 tiles; oversized sites now report a clear limit error.
- Studio GeoJSON export for OSM buildings, paths/roads, mapped areas, site boundary and available contours.
- Studio DXF export includes contour polylines, every-fifth indexed contour layer, and elevation TEXT labels.
- 46 analysis and geometry tests pass with typecheck and production build.

## 0.6.3 — 2026-12-15 — Studio project restore and interchange
### Added
- Studio can list and restore saved IndexedDB projects, import project JSON, and export the current Studio state as JSON.
- Automated checks pass: strict typecheck, 45 tests, and production build.

## 0.6.2 — 2026-12-15 — Studio verification and massing exports
### Added
- Dependency-free walking-network graph builder and projected-coordinate snapping, excluding motorway/trunk segments unless an explicit sidewalk tag exists.
- OBJ and binary GLB massing writers for buildings with known mapped heights, with tests for geometry counts and GLB headers; unknown-height buildings are omitted.
- Studio OBJ / GLB download actions and site centroid, perimeter and UTM centroid reporting.
- Expanded automated analysis tests from 43 to 45 and rewrote the status report to distinguish implemented work from remaining phase gaps.

### Verified
- `npm run typecheck`, `npm test` (45 tests), and `npm run build` pass.
- Browser testing of the local preview remains blocked in the available desktop browser context.

## 0.6.1 — 2026-12-15 — Studio site and drawing workflow
### Added
- Studio polygon coordinate and radius site entry, 10% context-buffered Overpass fetch, progress/error/retry states and polygon-hash IndexedDB cache.
- Version 2 IndexedDB projects with v1 JSON migration; site selection, annotations, zones and layer state import/export foundations.
- Editable SVG groups, PNG export at 150/300 dpi, selectable paper/orientation/scale, and 2–6 map sheet composition.
- Six drawing presets, line-weight control, density, green/blue, public-space, amenity, land-use entropy and additional network themes.
- AWS Terrarium contour preview using a worker and stitched marching-square segments.

### Known limits
- Terrarium topography currently loads one zoom-13 tile around the site centre; it is not mosaicked for large sites. DEM-derived slope, spot heights and full contour clipping/labeling remain incomplete.
- Some later-phase drawing themes remain approximate or unimplemented; see status report.

## 0.6.0 — 2026-12-15 — Map Studio Phase A foundation
### Added
- New Studio workspace alongside Explore and Plan, with a four-step rail, live site metrics, drawing theme grid, SVG preview, properties panel, and print action.
- Nine initial drawing themes: figure-ground, inverse, approximate Nolli, site plan, road hierarchy, pedestrian network, land use, building use and known height/storey mapping.
- Studio reuses the current Plan area selection and parsed OSM site features.

### Limitations recorded
- Studio site setup currently requires an existing Plan polygon selection; rectangle/circle drawing, 10% buffer and IndexedDB site caching are not yet available.
- Studio preview currently has no pan/zoom and SVG output is not yet grouped as editable vector layers. Theme previews are initial 2D drawings; style controls and print scale controls are still in progress.

## 0.5.1 — 2026-12-15 — Review fixes (Claude) on top of Codex's 0.4/0.5 work
### Fixed
- DXF/SVG exports were built only from user zones and notes. They now use the **real OSM features loaded for the selected area**.
- New `src/analysis/areaExport.ts`:
  - **DXF for CAD:** local UTM metres, origin at the south-west corner.
  - **DXF layers:** BUILDINGS carries 3D thickness from the OSM height or floors × 3 m. BUILDINGS_HEIGHT_UNKNOWN stays flat. Also ROADS_<class>, PATHS_<type>, land-use/green/water layers and SELECTION_BOUNDARY.
  - **SVG maps:** figure-ground, inverse figure-ground and **approximate Nolli map**, each with scale bar, north arrow, caveat and attribution.
- DXF writer:
  - Adds the R12 POLYLINE dummy point and `$ACADVER`.
  - Supports open polylines (roads), thickness (group 39) and rounded coordinates.
- Recent searches no longer fly to 0,0: they now store coordinates.
- The Select-area tool now reports area and perimeter while drawing.
- New Plan panel section "Selected area — maps & CAD".
- 2 new tests (40 total).

## 0.4.0 — 2026-12-15 — World search
### Added
- Photon autocomplete, debounced by 300 ms and biased to the selected map centre.
- Decimal and DMS coordinate searches, categorized search results, and locally saved recent searches.
- Photon data-source and attribution/usage notes.
- Search-this-view OSM POI list with mapped tags and camera-centred view bounds.

## 0.5.0 — 2026-12-15 — Analysis and export foundations
### Added
- Polygon area selection tool with derived area, perimeter and bounds summary.
- Pure analysis modules for Nolli tag inference, UTM projection, DXF R12 output, walking graph shortest times and marching-squares contour segments.
- DXF export action for polygon features in the current GeoJSON export, projected to local UTM metres.
- Terrarium DEM pixel decoder and a BuildingSource interface with Overpass adapter; world-scale transition notes.
- Polygon selection now loads OSM buildings, roads, areas and mapped point POIs through Overpass; local project save and SVG renderer foundations added.
- Added Terrarium tile retrieval, land-use entropy and block summary helpers; project JSON import and SVG export controls.

## 0.3.0 — 2026-12-15 — Storey massing
### Added
- **Massing style (now the default):** every building with known floors is drawn as stacked 3 m storey slabs with a 0.2 m recess, closed by a roof slab at the building's real height. Buildings with no height data stay a plain grey 3 m block, with no storeys and no façade.
- **Generic façade texture (toggle):** procedural windows per storey, computed in the shader. There is no per-building material, so 10,000+ buildings stay one batched primitive per tile. It fades out with distance to avoid moiré, and is labelled "Generic façade texture — not the real building's appearance".
- **Clickable floors:** tap any storey to open a Floor inspector (index, assumed 3.0 m floor-to-floor, approximate floor area and GFA, where the floor count came from).
- **Plan → Massing & storey layers:** "Cut at floor N" slider and "Isolate selected floor".
- `src/lib/massing.ts` (pure, unit-tested) and `src/cesium/massing.ts` (instances and shaders).
- 7 new unit tests (27 total).

### Fixed
- Async tile work no longer touches a destroyed viewer.

## 0.2.1 — 2026-12-14 — Fixes from the first live run on real Dar es Salaam data
### Fixed
- Overpass: each server now gets a 45 s timeout, busy/HTML error pages count as failures, the last working server is tried first, and a third mirror was added. Failed areas retry automatically with backoff (10 s → 2 min); before, loading could hang or stop until the map was moved.
- Phone header: the search box was squeezed out of the header on narrow screens (a hidden line-break element). It now sits on its own row.
- Page scrolling locked (`overflow: hidden` on html/body) so the top bar can't scroll out of view.

### Verified live (desktop + 393 px phone, real data)
- Esri satellite imagery, live OSM buildings in the city centre and Kariakoo (10,000+ buildings), height-source colouring, building inspector, road hierarchy, height statistics and the phone bottom-sheet layout.

## 0.2.0 — 2026-12-14 — Platform rebuild
Replaces the single-file MapLibre prototype (`urbanverse-mobile/index.html`, deployed at verdant-platypus-cee033.netlify.app).

### Added
- React 19 + TypeScript + Vite 7 + CesiumJS 1.148 project structure.
- Google Photorealistic 3D Tiles integration (key via env or Settings; consent dialog before billed use; globe hidden under mesh; Google attribution on screen).
- Live OpenStreetMap streaming via Overpass (≈1 km² tiles, mirror fallback, eviction) rendered as batched LOD1 extrusions with per-building height provenance (tagged / levels-derived / unknown).
- Cesium World Terrain, 5 m elevation contours and Cesium OSM Buildings (ion token).
- Building inspector: geometry, height + source + confidence, floors, use, materials, address, representation, OSM link and tags. Works on the photoreal mesh by matching the clicked point to the OSM footprint.
- Planning layers: land use, green infrastructure, public spaces, water, road hierarchy, pedestrian network.
- Height analysis (histogram, data coverage), density grid (BCR / FAR, 50–250 m), network & open-space totals.
- Tools: distance, area, height, planning notes, illustrative zones; GeoJSON export; local persistence.
- Sun & shadow study (date + time, EAT).
- Search: Nominatim (rate-limited) or Google Geocoding when photoreal is on.
- Multi-city registry (Dar es Salaam + Dodoma, Arusha, Mwanza, Zanzibar).
- Dark architectural UI; mobile bottom sheets; PWA manifest.
- Base-imagery auto-fallback (satellite → streets → plain globe) if a tile service is unreachable.
- Netlify config with caching/security headers; `.env.example`; unit tests (20).

### Carried over from prototype
- Dar es Salaam focus, dark visual identity, Nominatim search, 2D/3D/north/home controls.

### Removed
- Hard-coded "demo planning zones" (replaced by user-drawn zones explicitly labelled ILLUSTRATIVE).
