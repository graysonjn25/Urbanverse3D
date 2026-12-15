# World scale: vector tile transition plan

## Current prototype

The application streams live OSM data from community Overpass instances. This is appropriate for development and modest interactive use, not sustained global traffic. Public instances have fair-use limits and availability is outside Urbanverse's control.

## Proposed production source

Build regional extracts from OpenStreetMap or Overture Maps buildings, convert them to vector tiles, package as PMTiles, and host on object storage behind a CDN. OSM data is ODbL and requires attribution and share-alike handling for derivative databases. Overture data has its own release-specific terms; review those terms before each build. Keep provenance and source date in tile metadata.

Costs depend on geographic coverage, update frequency, tile detail, storage, and CDN egress. No cost estimate is asserted here: benchmark an actual regional extract and expected traffic before selecting a provider. Data preparation needs scheduled extract downloads, validation, tile generation, versioned publication, and rollback.

## Code seam

`src/data/building-source.ts` defines `BuildingSource.load(bbox)`. The first implementation delegates to the existing Overpass client. A future PMTiles implementation can satisfy the same interface and return normalized OSM-like elements, leaving UI and analysis code independent of transport. PMTiles is not integrated yet.
