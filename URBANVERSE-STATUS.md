# URBANVERSE 3D — Status report
**Date:** 15 December 2026 · **Version:** 0.4.0 · **Location:** `Documents\Urbanverse`

## Summary
Update 15 December: implemented Phase 1 search groundwork and initial code foundations across Phases 2–7. The active app offers Photon suggestions, coordinate search, recent searches, search-this-view OSM POI list/tag panel, polygon selection metrics with clipped OSM counts, project JSON import/export/local save, SVG and basic DXF/GeoJSON export. Analysis algorithms and DEM retrieval exist as foundations; they are not all connected to live map layers or print layouts.
Phase 1 search work is in progress in the local folder. Photon autocomplete is wired with a 300 ms debounce and map-centre bias; decimal/DMS coordinates, category labels and local recent-search storage are included. Build verification remains blocked because npm dependencies could not be installed in this environment.
The old one-page MapLibre prototype has been rebuilt as a React + TypeScript + CesiumJS platform. The platform
streams real OpenStreetMap buildings for Dar es Salaam, can show Google's photorealistic textured city mesh once you
add a key, and has a full planning workspace. Nothing was deployed and no paid API was called.

## Stage results
| # | Stage | Result |
|---|---|---|
| 1 | Project audit | Only existing source: `urbanverse-mobile/index.html` (7 KB, MapLibre 4.7, OpenFreeMap tiles, flat-colour extrusions, 2 hard-coded demo zones, Nominatim search). No Urbanverse folder was found on the PC. The prototype is kept in `legacy/`. |
| 2 | Data & coverage check | Google 3D Tiles: integrated, but **Dar es Salaam surface coverage is NOT verified**. Google only publishes coverage as an interactive map, and the build environment could not reach Google's tiles. OSM: footprints are generally dense; height tags are sparse. |
| 3 | Architecture | Single CesiumJS engine (the only open-source engine that renders Google 3D Tiles together with terrain and GIS overlays). React UI. Isolated data layer ready for PostGIS. |
| 4 | 3D city | Done: navigation, imagery with fallback, shadows, sun study, search, viewpoints. |
| 5 | Real building data | Done: live OSM streaming, height provenance, Google photoreal hook, Cesium ion terrain/buildings. |
| 6 | Planning interface | Done: 10 layers, height/density/network analysis, measurement, notes, illustrative zones, GeoJSON export. |
| 7 | Building inspection | Done. Works on OSM blocks and on the Google mesh. |
| 8 | Mobile | Done: bottom-sheet panels, touch controls, 16 px inputs, reduced rendering load (no shadows or MSAA by default). |
| 9 | Testing | `tsc` strict: clean. 20/20 unit tests pass. A headless-Chrome functional test (desktop 1440×900 and phone 393×852) used mock OSM data: rendering, colour modes, inspector, layers, density, measurement and stats all passed, with no JavaScript errors. |
| 10 | Production prep | `dist/` built (13 MB, Cesium 1.1 MB gzipped). `netlify.toml`, `.env.example`, README, data-source and licence document, and changelog are all included. **Not deployed.** |

## Live verification (done on your PC's built-in browser, 14 Dec, ~23:00)
The app was run in the Claude desktop app's browser on your PC, using real internet data:
- ✅ Esri satellite imagery of Dar es Salaam loads.
- ✅ Real OpenStreetMap buildings stream in. City centre and Kariakoo: **10,390 buildings** in the loaded area.
  Of these, **67%** have a floor count, **33%** have no height data, and only **2** have an explicit height tag. The tallest known building is 72 m.
- ✅ Inspector on a real building: a 21-floor apartment tower (OSM way 873509503), ≈ 66 m derived from its floor count.
- ✅ Plan mode: road hierarchy, height colouring and statistics. The phone layout works after the header fix.
- ⚠️ The public Overpass servers were overloaded that night (502 "at capacity"; one mirror had a database error). This exposed a hang bug, now fixed in 0.2.1 with timeouts and automatic retry. For production, run your own Overpass instance or a PostGIS backend.
- ❓ Google photorealistic coverage of Dar es Salaam is still **unverified**. It needs your Map Tiles API key.

Screenshots: `docs/screenshots/`.

## Keys (all optional)
- `VITE_GOOGLE_MAPS_API_KEY`: Map Tiles API and Geocoding API. **Paid**, so set a daily quota cap.
- `VITE_CESIUM_ION_TOKEN`: free tier. Adds real terrain, contours and Cesium OSM Buildings.

## Known limitations
- Phase 1 is partial: submit fallback still uses Nominatim, but Nominatim search result detail/address fields and robust retry UX are not yet integrated. “Search this area” POI querying, clustering, map pins and tag-rich search inspector remain to be implemented.
- Search Phase 1 changes have not passed tests/typecheck/build because `vitest` and `tsc` are unavailable after `npm ci` failed and npm registry DNS resolution failed.
- OSM buildings are LOD1 blocks with no façade textures. Textured façades come only from Google's mesh.
- Heights derived from levels assume 3.0 m per storey.
- `building:part` features are not yet rendered separately, so complex towers appear as one block.
- The public Overpass and Nominatim servers have fair-use limits. Production use needs your own instance or a PostGIS backend.
- Zones and notes are saved only in this browser on this device. Export them as GeoJSON to share.
- No official zoning or cadastral data is available or integrated.

## Recommended next steps
1. Verify Google coverage (step 3 above), then decide whether to use photoreal mode.
2. Get a free Cesium ion token to add terrain.
3. Build a PostGIS backend for vetted datasets (zoning, plots, surveyed heights).
4. Deploy to Netlify **after your approval**.
