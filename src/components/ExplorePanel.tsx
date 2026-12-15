import type { City } from "../config/cities";
import type { BaseMap, EngineStatus } from "../cesium/engine";
import type { BuildingColorMode } from "../cesium/styles";
import { BuildingLegend } from "./Legend";
import { Section, Segmented, Toggle } from "./ui";
import { SunControl, type SunState } from "./SunControl";

interface Props {
  city: City;
  status: EngineStatus;
  hasGoogleKey: boolean;
  hasIonToken: boolean;
  baseMap: BaseMap;
  onBaseMap: (b: BaseMap) => void;
  photoreal: boolean;
  onPhotoreal: (v: boolean) => void;
  osmBuildings: boolean;
  onOsmBuildings: (v: boolean) => void;
  ionBuildings: boolean;
  onIonBuildings: (v: boolean) => void;
  terrain: boolean;
  onTerrain: (v: boolean) => void;
  colorMode: BuildingColorMode;
  onColorMode: (m: BuildingColorMode) => void;
  facade: boolean;
  onFacade: (v: boolean) => void;
  onBookmark: (i: number) => void;
  sun: SunState;
  onSun: (s: SunState) => void;
  onOpenSettings: () => void;
}

export function ExplorePanel(p: Props) {
  const pr = p.status.photoreal;
  return (
    <>
      <Section title="Photorealistic 3D">
        <Toggle
          label="Google Photorealistic 3D Tiles"
          checked={p.photoreal}
          onChange={p.onPhotoreal}
          disabled={!p.hasGoogleKey}
          badge="photoreal"
          hint="Textured photogrammetry mesh from Google Map Tiles API (billed)."
        />
        {!p.hasGoogleKey && (
          <p className="note">
            Not configured. Add a Google Map Tiles API key in <button className="link" onClick={p.onOpenSettings}>Settings</button>. Paid
            service — nothing is requested until you switch it on.
          </p>
        )}
        {pr === "loading" && <p className="note">Connecting to Google 3D Tiles…</p>}
        {p.status.photorealMessage && pr !== "off" && <p className={`note ${pr === "error" ? "err" : ""}`}>{p.status.photorealMessage}</p>}
      </Section>

      <Section title="Buildings & terrain">
        <Toggle label="OpenStreetMap footprints (LOD1)" checked={p.osmBuildings} onChange={p.onOsmBuildings} badge="mapped"
          hint="Real footprints from OSM, extruded by tagged height/levels. Not textured." />
        <Toggle label="Cesium OSM Buildings (ion)" checked={p.ionBuildings} onChange={p.onIonBuildings} disabled={!p.hasIonToken} badge="mapped"
          hint="Global OSM-based 3D tileset hosted by Cesium; some heights are estimated by Cesium." />
        <Toggle label="Real terrain (Cesium World Terrain)" checked={p.terrain} onChange={p.onTerrain} disabled={!p.hasIonToken} badge="mapped" />
        {!p.hasIonToken && <p className="note">Terrain and Cesium OSM Buildings need a free Cesium ion token (Settings).</p>}
        {p.photoreal && p.osmBuildings && (
          <p className="note">OSM extrusions are hidden under the photoreal mesh but still used to identify the building you tap.</p>
        )}
      </Section>

      <Section title="Building colour">
        <Segmented
          value={p.colorMode}
          onChange={p.onColorMode}
          options={[
            { id: "massing", label: "Massing" },
            { id: "neutral", label: "Plain" },
            { id: "source", label: "Source" },
            { id: "height", label: "Height" },
            { id: "use", label: "Use" },
          ]}
        />
        {p.colorMode === "massing" && (
          <Toggle label="Show generic façade texture" checked={p.facade} onChange={p.onFacade} badge="illustrative"
            hint="Procedural windows per storey — not the real building's appearance." />
        )}
        <BuildingLegend mode={p.colorMode} facade={p.facade} />
      </Section>

      <Section title="Base imagery">
        <Segmented
          value={p.baseMap}
          onChange={p.onBaseMap}
          options={[
            { id: "satellite", label: "Satellite" },
            { id: "streets", label: "Streets" },
            { id: "dark", label: "Dark" },
          ]}
        />
      </Section>

      <Section title={`Places in ${p.city.name}`}>
        <div className="chips">
          {p.city.bookmarks.length ? (
            p.city.bookmarks.map((b, i) => (
              <button key={b.name} className="chip" onClick={() => p.onBookmark(i)}>{b.name}</button>
            ))
          ) : (
            <p className="note">No preset viewpoints yet — use search.</p>
          )}
        </div>
      </Section>

      <Section title="Sun & shadows">
        <SunControl value={p.sun} onChange={p.onSun} />
      </Section>
    </>
  );
}
