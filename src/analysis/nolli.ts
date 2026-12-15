/** Tag-based approximation only; public access is inferred from mapped OSM tags. */
const PUBLIC_AMENITIES = new Set(["place_of_worship", "marketplace", "library", "townhall", "community_centre", "theatre", "cinema"]);
const PUBLIC_BUILDINGS = new Set(["church", "mosque", "cathedral", "train_station", "transportation", "public", "civic"]);
export type NolliClass = "public" | "private";
export function classifyNolli(tags: Record<string, string>, override?: NolliClass): NolliClass {
  if (override) return override;
  if (PUBLIC_AMENITIES.has(tags.amenity) || PUBLIC_BUILDINGS.has(tags.building) || tags.shop === "mall" || tags.public_transport === "station" || !!tags.leisure) return "public";
  return "private";
}
export const NOLLI_CAVEAT = "Approximate Nolli: public interiors inferred from OSM tags; interior layouts not mapped";
