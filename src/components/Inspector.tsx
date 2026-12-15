import type { Measurement, Selection } from "../cesium/engine";
import { STOREY_HEIGHT_M, NOMINAL_UNKNOWN_HEIGHT_M } from "../data/osm";
import { formatArea, formatDistance } from "../lib/geo";
import { ZONE_CLASSES } from "../cesium/styles";
import { Badge, Row } from "./ui";

const CONF_LABEL = { high: "High — height tagged in OSM", medium: "Medium — derived from floor count", low: "Low — no height data in OSM" };

export function Inspector({
  selection, measurement, onClose, onFinish, onClearMeasure, onRemoveZone,
}: {
  selection: Selection;
  measurement: Measurement | null;
  onClose: () => void;
  onFinish: () => void;
  onClearMeasure: () => void;
  onRemoveZone: (id: string) => void;
}) {
  if (measurement) return <MeasurePanel m={measurement} onFinish={onFinish} onClear={onClearMeasure} />;
  if (!selection) return null;

  return (
    <aside className="inspector" aria-label="Inspector">
      <button className="close" onClick={onClose} aria-label="Close">×</button>
      {selection.kind === "building" && <BuildingInfo s={selection} />}
      {selection.kind === "floor" && (
        <>
          <div className="floor-card">
            <span className="floor-n">{selection.floor === 0 ? "G" : selection.floor}</span>
            <div>
              <b>{selection.floor === 0 ? "Ground floor" : `Floor ${selection.floor}`}</b>
              <small>of {selection.totalFloors} storey{selection.totalFloors === 1 ? "" : "s"}</small>
            </div>
          </div>
          <h4>Floor</h4>
          <Row k="Floor index" v={`${selection.floor} (ground = 0)`} />
          <Row k="Floor-to-floor height" v="3.0 m (assumed)" />
          <Row k="Floor area (approx.)" v={`${formatArea(selection.building.areaM2)} — footprint area`} />
          <Row k="Storeys in building" v={`${selection.totalFloors} — ${selection.floorsSource === "osm-levels" ? "OSM building:levels" : "derived from height ÷ 3 m"}`} />
          <Row k="Gross floor area (approx.)" v={formatArea(selection.building.areaM2 * selection.totalFloors)} />
          <p className="note">Floor areas assume every storey has the full footprint (no setbacks). Façade texture, if shown, is generic.</p>
          <BuildingInfo massing s={{ kind: "building", building: selection.building, groundElevation: selection.groundElevation, onPhotoreal: false }} />
        </>
      )}
      {selection.kind === "photoreal-only" && (
        <>
          <h2>Photorealistic surface</h2>
          <Badge p="photoreal" />
          <p className="note">
            No OpenStreetMap building footprint is mapped at this point, so no attributes are available. The visible mesh is Google
            photogrammetry — imagery only, with no building metadata.
          </p>
          <Row k="Location" v={`${selection.lat.toFixed(6)}, ${selection.lon.toFixed(6)}`} />
          <Row k="Mesh height" v={`${selection.h.toFixed(1)} m (ellipsoidal)`} />
          <a className="link" href={`https://www.openstreetmap.org/edit#map=20/${selection.lat}/${selection.lon}`} target="_blank" rel="noreferrer">
            Map this building in OSM ↗
          </a>
        </>
      )}
      {selection.kind === "ion-building" && (
        <>
          <h2>{String(selection.properties.name ?? "Building")}</h2>
          <Badge p="mapped" />
          <p className="note">Cesium OSM Buildings tileset. Where OSM has no height, Cesium estimates one (see “cesium#estimatedHeight”).</p>
          {Object.entries(selection.properties)
            .filter(([, v]) => v !== undefined && v !== null && v !== "")
            .slice(0, 30)
            .map(([k, v]) => <Row key={k} k={k} v={String(v)} />)}
        </>
      )}
      {selection.kind === "density" && (
        <>
          <h2>Density cell</h2>
          <Badge p="derived" />
          <Row k="Cell area" v={formatArea(selection.cell.cellAreaM2)} />
          <Row k="Buildings (by centroid)" v={selection.cell.buildings} />
          <Row k="Footprint area" v={formatArea(selection.cell.footprintM2)} />
          <Row k="Coverage ratio (BCR)" v={`${(selection.cell.coverage * 100).toFixed(1)}%`} />
          <Row k="Floor-area ratio (min.)" v={selection.cell.far.toFixed(2)} />
          <Row k="Floors known for" v={`${Math.round(selection.cell.floorsKnownShare * 100)}% of buildings`} />
          <p className="note">Derived from OSM footprints. Completeness of OSM mapping varies by neighbourhood.</p>
        </>
      )}
      {selection.kind === "area" && (
        <>
          <h2>{selection.area.name ?? cap(selection.area.category)}</h2>
          <Badge p="mapped" />
          <Row k="Layer" v={cap(selection.area.layer)} />
          <Row k="Category (OSM)" v={selection.area.category} />
          <Row k="Area" v={formatArea(selection.area.areaM2)} />
          <Tags tags={selection.area.tags} />
          <OsmLink k={selection.area.key} />
        </>
      )}
      {selection.kind === "zone" && (
        <>
          <h2>{ZONE_CLASSES.find((c) => c.id === selection.zone.cls)?.label}</h2>
          <Badge p="illustrative" />
          <p className="note">Illustrative planning zone drawn in Urbanverse. Not official zoning.</p>
          {selection.zone.name && <Row k="Name" v={selection.zone.name} />}
          <Row k="Created" v={new Date(selection.zone.created).toLocaleString()} />
          <button className="btn danger" onClick={() => onRemoveZone(selection.zone.id)}>Delete zone</button>
        </>
      )}
    </aside>
  );
}

function BuildingInfo({ s, massing }: { s: Extract<Selection, { kind: "building" }>; massing?: boolean }) {
  const b = s.building;
  const heightText =
    b.heightSource === "osm-height"
      ? `${b.height!.toFixed(1)} m`
      : b.heightSource === "osm-levels"
        ? `≈ ${b.height!.toFixed(1)} m (${b.levels} floors × ${STOREY_HEIGHT_M} m)`
        : `Unknown (drawn at nominal ${NOMINAL_UNKNOWN_HEIGHT_M} m)`;
  return (
    <>
      <h2>{b.name ?? (b.buildingType ? cap(b.buildingType.replace(/_/g, " ")) : "Building")}</h2>
      <div className="badges">
        <Badge p="mapped" />
        {b.heightSource === "osm-levels" && <Badge p="derived" />}
        {s.onPhotoreal && <Badge p="photoreal" />}
      </div>

      <h4>Geometry</h4>
      <Row k="Footprint area" v={formatArea(b.areaM2)} />
      <Row k="Perimeter" v={formatDistance(b.perimeterM)} />
      <Row k="Courtyards / holes" v={b.rings.length - 1} />
      <Row k="Centroid" v={`${b.centroid[1].toFixed(6)}, ${b.centroid[0].toFixed(6)}`} />
      {s.groundElevation != null && <Row k="Ground elevation" v={`${s.groundElevation.toFixed(1)} m (Cesium World Terrain)`} />}

      <h4>Height & floors</h4>
      <Row k="Height" v={heightText} />
      <Row k="Floors" v={b.levels != null ? `${b.levels} (OSM building:levels)` : "Not recorded"} />
      {b.minHeight > 0 && <Row k="Base height" v={`${b.minHeight.toFixed(1)} m`} />}
      {b.tags["roof:shape"] && <Row k="Roof shape" v={b.tags["roof:shape"]} />}
      {b.tags["roof:material"] && <Row k="Roof material" v={b.tags["roof:material"]} />}
      {b.tags["building:material"] && <Row k="Wall material" v={b.tags["building:material"]} />}

      <h4>Use</h4>
      <Row k="Building type" v={b.buildingType ?? "Not specified (building=yes)"} />
      <Row k="Use category" v={b.useCategory === "unknown" ? "Unknown" : cap(b.useCategory)} />
      {b.address && <Row k="Address" v={b.address} />}
      {b.tags.amenity && <Row k="Amenity" v={b.tags.amenity} />}
      {b.tags.shop && <Row k="Shop" v={b.tags.shop} />}
      {b.tags.office && <Row k="Office" v={b.tags.office} />}

      <h4>3D model & façade</h4>
      <Row
        k="Representation"
        v={s.onPhotoreal ? "Google photorealistic mesh (visual only)" : massing ? "Storey massing from OSM footprint + floors; façade texture is generic" : "LOD1 block extruded from OSM footprint — no façade texture"}
      />

      <h4>Source & confidence</h4>
      <Row k="Footprint" v="© OpenStreetMap contributors (ODbL)" />
      <Row k="Height confidence" v={CONF_LABEL[b.confidence]} />
      <OsmLink k={b.key} />
      <Tags tags={b.tags} />
    </>
  );
}

function OsmLink({ k }: { k: string }) {
  const [type, idPart] = k.split("/");
  const id = idPart.split("#")[0];
  return (
    <a className="link" href={`https://www.openstreetmap.org/${type}/${id}`} target="_blank" rel="noreferrer">
      View / edit in OpenStreetMap ({type} {id}) ↗
    </a>
  );
}

function Tags({ tags }: { tags: Record<string, string> }) {
  const entries = Object.entries(tags);
  if (!entries.length) return null;
  return (
    <details className="tags">
      <summary>All OSM tags ({entries.length})</summary>
      {entries.map(([k, v]) => <Row key={k} k={k} v={v} />)}
    </details>
  );
}

function MeasurePanel({ m, onFinish, onClear }: { m: Measurement; onFinish: () => void; onClear: () => void }) {
  return (
    <aside className="inspector measure" aria-label="Measurement">
      <h2>{m.tool === "distance" ? "Distance" : m.tool === "area" ? "Area" : "Height"}</h2>
      <Row k="Points" v={m.points} />
      {m.tool === "distance" && <Row k="Length" v={formatDistance(m.distanceM ?? 0)} />}
      {m.tool === "area" && (
        <>
          <Row k="Area" v={formatArea(m.areaM2 ?? 0)} />
          <Row k="Perimeter" v={formatDistance(m.distanceM ?? 0)} />
        </>
      )}
      {m.tool === "height" && m.verticalM != null && (
        <>
          <Row k="Vertical difference" v={`${m.verticalM.toFixed(2)} m`} />
          <Row k="Horizontal distance" v={formatDistance(m.horizontalM ?? 0)} />
          <Row k="Direct distance" v={formatDistance(m.slopeM ?? 0)} />
          <p className="note">Accurate on photoreal mesh or terrain. On flat (ellipsoid) mode heights come from OSM extrusions.</p>
        </>
      )}
      <div className="btn-row">
        {!m.done && m.tool !== "height" && <button className="btn" onClick={onFinish}>Finish</button>}
        <button className="btn ghost" onClick={onClear}>Clear</button>
      </div>
    </aside>
  );
}

function cap(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
