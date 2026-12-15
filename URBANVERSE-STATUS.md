# URBANVERSE 3D — Status report

**Date:** 15 December 2026 · **Version:** 0.6.9 · **Workspace:** `Documents\Urbanverse`

## Current state

Map Studio is wired alongside Explore and Plan. It accepts a coordinate polygon, radius, current Plan selection, or rectangle/polygon/circle drawing on a loaded site preview. OSM features load with a 10% centroid buffer and polygon-hash IndexedDB cache. Studio has analysis previews, SVG/PNG/DXF/GeoJSON and OBJ/GLB exports, browser print, multi-map sheets, project v2 save/restore/import/export, style controls and a mobile rail/properties sheet.

Walking reach areas run in a Web Worker at assumed 4.8 km/h. The outline is a buffered convex hull approximation. Terrain mosaics up to 16 Terrarium tiles feed worker contour/slope analysis and sampled OBJ/GLB terrain mesh exports; source resolution is approximately 30 m. Massing exports include buildings with known mapped or levels-derived heights; unknown-height buildings stay out of those exports.

## Phase checklist

| Phase | Status | Remaining work |
|---|---|---|
| A — site, themes 1–9, layered SVG/PNG/print | **Partial** | Initial site must be loaded by coordinates/radius/Plan before canvas drawing works. Browser print is available but not manually checked. Click-to-toggle Nolli remains. |
| B — themes 10–13 and 17–19, style and sheet | **Partial** | Cell-based density and land-use mix, layer visibility/fill/opacity/order, physical SVG sheet sizing, scale indication, automatic legend, author/date title block and OSM attribution are present. Junction/block analysis depends on shared OSM vertices; true intersection density and reliable point-POI symbolization remain. |
| C — topography, isochrones and DXF | **Partial** | Multi-tile contour/slope worker, site-clipped contours, elevation labels, sampled terrain OBJ/GLB, walking graph/reach worker, plus DXF contour/label/isochrone output are present. Reach uses convex hulls. Spot heights, metric DEM resampling, concave network polygons and DXF terrain surfaces remain. |
| D — axonometric, shadows, OBJ/GLB, projects and mobile | **Partial** | Approximate 2D oblique massing and solar shadows, building/terrain OBJ/GLB, v2 projects, Nolli overrides and mobile sheet styling are present. Solar/projection fidelity and hands-on mobile verification remain. |

## Implemented capabilities

- Themes include figure-ground, inverse, approximate Nolli, site plan, road hierarchy, pedestrian network, land use, building use, known heights, density grid, green/blue, public areas, amenity area features, preliminary block/connectivity views, cell entropy, contours, slope, walking reach, shadows and oblique massing.
- SVG groups use Inkscape layer metadata; PNG exports at 150/300 dpi. Sheet setup supports A4–A0, orientation, author and 2–6 map boards.
- Projects save and restore theme/style/sheet/site state in IndexedDB; JSON import/export and v1-to-v2 migration are wired.
- GeoJSON includes OSM site features, site boundary, contours, isochrone polygons, density/mix cells, and slope samples when available. DXF includes OSM geometry, contours, elevation text and reach outlines. Nolli public/private classification is available in SVG and attached to DXF/GeoJSON when exporting that theme.
- OBJ and GLB exports write known-height building footprints in local projected metres. Unknown heights are omitted. Terrain meshes are exported from sampled ~30 m Terrarium elevations as OBJ/GLB.

## Remaining limitations and blocked checks

- Per-layer settings currently include visibility, fill, opacity and order; stroke color remains shared and line weight is shared.
- Sheet scale is represented through SVG physical dimensions and a graphic scale, but browser print sizing has not been manually verified. Axonometric output does not represent a true metric 3D scale.
- Block faces and intersection markers rely on shared mapped road vertices; geometric crossings are not noded and intersection density is not calculated. Amenities only reflect mapped area features, not all OSM point features.
- GeoJSON/DXF exports include derived grids and available reach/contour data, but the visibility toggles do not filter exports; DXF does not include density, entropy or slope surfaces.
- Slope cells and contour segments are clipped approximately at cell/segment level; no spot heights or metric-resampled DEM are produced. Terrain mesh is a sampled surface with approximate ~30 m source elevation and no texture/material.
- Radius circle uses the preset radius list, not arbitrary custom metres. Nolli public/private overrides use the properties checklist, not clicking building polygons.
- Mobile bottom rail/properties sheets, exact browser print output, and real-data behavior have not been manually verified. Kariakoo, City Centre and Sinza checks at desktop and 393 px were blocked because the available desktop browser could not connect to the local Vite server.
- Work remains local. No commit or push was made; the user handles GitHub push.

## Automated verification

- `npm run typecheck` — passed.
- `npm test` — **50 tests passed** across 4 files.
- `npm run build` — passed.

Existing local dependencies only. Do not run `npm ci` or `npm install` in this workspace.
