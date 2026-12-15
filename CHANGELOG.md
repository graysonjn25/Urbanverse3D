# Changelog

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
