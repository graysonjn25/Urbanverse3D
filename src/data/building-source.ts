import type { OsmElement } from "./osm";
export interface BuildingSource {
  readonly id: string;
  load(bbox: { s: number; w: number; n: number; e: number }, signal?: AbortSignal): Promise<OsmElement[]>;
}
export class OverpassBuildingSource implements BuildingSource {
  readonly id = "overpass";
  constructor(private readonly url: string) {}
  async load(bbox: { s: number; w: number; n: number; e: number }, signal?: AbortSignal): Promise<OsmElement[]> {
    const { fetchOverpass } = await import("./overpass");
    return (await fetchOverpass(this.url, bbox, signal)).elements;
  }
}
