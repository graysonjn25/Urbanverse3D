# Data sources, licences and paid services

| Source | Used for | Licence / terms | Key? | Cost |
|---|---|---|---|---|
| OpenStreetMap via Overpass API (overpass-api.de, mirrors overpass.private.coffee, overpass.kumi.systems) | Building footprints, heights/levels, use, roads, footpaths, land use, parks, water | Data © OpenStreetMap contributors, **ODbL 1.0** — attribution required; derived databases share-alike. Overpass public instances: fair-use, no heavy automated load | No | Free |
| OSM Nominatim | Place search (default) | ODbL data; **usage policy**: ≤1 req/s, no autocomplete, identify app via Referer | No | Free |
| Photon (photon.komoot.io) | OSM-backed place autocomplete | ODbL data; public service fair use | No | Free |
| OpenStreetMap via Overpass API | Search-this-view places (amenities, shops, tourism, offices, leisure, transit) | ODbL 1.0; public instances are shared and fair-use only | No | Free |
| Photon (photon.komoot.io) | Debounced place, street, building and POI autocomplete; OSM based, map-centre biased | OSM ODbL data; public service fair use; autocomplete is provided by Photon, not Nominatim | No | Free |
| Esri World Imagery (services.arcgisonline.com) | Satellite base imagery | Esri Master License / ArcGIS terms; attribution "Esri, Maxar, Earthstar Geographics, and the GIS User Community". Production/commercial use may require an ArcGIS account | No | Free for limited/dev use |
| OpenStreetMap standard tiles (tile.openstreetmap.org) | Streets base map | OSMF **Tile Usage Policy** — not for heavy traffic; attribution required | No | Free (light use) |
| CARTO basemaps (basemaps.cartocdn.com) | Dark base map | CARTO attribution; free tier limits for non-enterprise use | No | Free (limited) |
| **Google Photorealistic 3D Tiles** (Map Tiles API) | Textured photogrammetric buildings & terrain | Google Maps Platform Terms + Map Tiles API Policies: on-screen Google attribution/logo, **use only with Google geocoder**, no caching/export of tiles, not with non-Google base maps | **Yes** | **Paid** (billing account; monthly free allowance then per-request) |
| Google Geocoding API | Search while photoreal on | Google Maps Platform Terms | Yes (same key) | **Paid** per request |
| Cesium World Terrain (Cesium ion) | Real elevation, contours | Cesium ion Terms of Service; attribution shown | Yes (ion token) | Free Community tier; paid commercial |
| Cesium OSM Buildings (Cesium ion) | Alternative global 3D buildings | ODbL data © OSM; Cesium ion ToS; some heights estimated by Cesium | Yes (ion token) | Free Community tier |
| CesiumJS 1.148 | 3D engine | Apache 2.0 | — | Free |
| AWS Terrain Tiles (Terrarium) | Optional elevation tile fetch/decoder foundation for terrain analysis | Mixed upstream elevation sources; attribution and upstream terms apply; approximate ~30 m source resolution in Tanzania | No | Free public bucket (shared service) |
| React 19, Vite 7 | UI / build | MIT | — | Free |

## Required vs optional keys

- **Required to run:** none.
- `VITE_GOOGLE_MAPS_API_KEY` — optional, paid. Enable *Map Tiles API* (+ *Geocoding API*). Restrict by HTTP referrer and API; set quota caps.
- `VITE_CESIUM_ION_TOKEN` — optional, free tier. Restrict allowed URLs; `assets:read` scope.

## Operational vs simulated

| Item | Status |
|---|---|
| OSM footprints, roads, paths, land use, green/public spaces | **Operational** — live real data |
| Height from OSM `height` | **Operational** — real (as mapped) |
| Height from `building:levels` × 3 m | **Derived** — labelled, medium confidence |
| Buildings with no height data | Shown grey at nominal 3 m, labelled *Unknown* — never given a fake height |
| Google photoreal buildings | **Operational once a key is added**; Dar es Salaam coverage **not yet verified** |
| Terrain, contours, Cesium OSM Buildings | **Operational once an ion token is added** |
| Density grid, statistics, network totals | **Derived** in-browser from OSM |
| Planning zones | **Illustrative** user sketches — not official zoning |
| Storey count in massing | **Operational** (OSM `building:levels`) / **Derived** (height ÷ 3 m) |
| Façade texture (windows) | **Simulated** — generic procedural pattern, not the real façade |
| Official zoning, cadastre, permits | **Not available** — no open official dataset integrated |
| PostGIS backend | **Not built** — architecture prepared (see README) |
