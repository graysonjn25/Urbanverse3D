/**
 * Massing style for the batched per-tile building Primitive.
 *
 * Geometry: every known-height building becomes N storey slabs (+ a darker roof slab), all GeometryInstances in the
 * SAME per-tile Primitive (ids "f:<osmKey>:<floorIndex>", roof "r:<osmKey>"). Unknown-height buildings stay a single
 * plain grey 3 m block ("b:<osmKey>") — they never get storeys or a façade.
 *
 * Façade texture (generic, procedural — NOT the real building's appearance):
 *   Extruded PolygonGeometry walls only receive the top face's planar `st` (verified in Cesium 1.148:
 *   PolygonGeometryLibrary.computeWallGeometry copies the same texcoord to the top and bottom vertex of a wall), so
 *   UVs cannot be used. Instead each slab carries two per-instance attributes and the shader works in eye space:
 *     winAnchor = ECEF position (float32) of the building centroid, identical for all storeys of a building
 *     winInfo   = [enabled, slabBottomOffsetAlongUp, 0, 0]
 *   Height inside the storey = dot(positionEC − anchorEC, upEC) − offset; the distance along the wall = dot(·, tangentEC)
 *   with tangent = up × normal. Everything is camera-relative, so there is no float precision loss and no per-building
 *   material, texture or Entity.
 */
import {
  Cartesian3, Color, ColorGeometryInstanceAttribute, ComponentDatatype, GeometryInstance, GeometryInstanceAttribute,
  PerInstanceColorAppearance, PolygonGeometry, PolygonHierarchy, ShowGeometryInstanceAttribute,
} from "cesium";
import type { BuildingFeature } from "../data/osm";
import { NOMINAL_UNKNOWN_HEIGHT_M } from "../data/osm";
import { floorId, massingLayout, roofId } from "../lib/massing";
import { MASSING_COLORS, slabColor } from "./styles";

export interface MassingItem {
  /** GeometryInstance id */
  id: string;
  /** building key ("way/123") */
  key: string;
  kind: "slab" | "roof" | "block";
  /** storey index (slab) — 0 for ground; -1 otherwise */
  floor: number;
  /** storeys actually drawn for this building (0 for unknown-height blocks) */
  drawn: number;
  /** absolute top of this instance (m above the ellipsoid) */
  top: number;
  /** current show state (avoids redundant attribute writes) */
  shown: boolean;
}

export interface MassingBuild {
  instances: GeometryInstance[];
  items: MassingItem[];
}

const VERTEX_FORMAT = PerInstanceColorAppearance.VERTEX_FORMAT;
const ROOF_COLOR = Color.fromCssColorString(MASSING_COLORS.roof);
const UNKNOWN_COLOR = Color.fromCssColorString(MASSING_COLORS.unknown);

function floatAttr(n: 3 | 4, v: number[]) {
  return new GeometryInstanceAttribute({
    componentDatatype: ComponentDatatype.FLOAT,
    componentsPerAttribute: n,
    value: Array.from(new Float32Array(v)),
  });
}

/** Builds the instances for one tile. `baseHeights` = terrain elevation per building key (empty on the ellipsoid). */
export function buildMassingInstances(buildings: BuildingFeature[], baseHeights: Map<string, number>): MassingBuild {
  const instances: GeometryInstance[] = [];
  const items: MassingItem[] = [];
  const up = new Cartesian3();
  const slabPoint = new Cartesian3();
  const delta = new Cartesian3();

  for (const b of buildings) {
    const ground = baseHeights.get(b.key) ?? 0;
    const base = ground + b.minHeight;
    try {
      const [outer, ...holes] = b.rings;
      const hierarchy = new PolygonHierarchy(
        Cartesian3.fromDegreesArray(outer.slice(0, -1).flat()),
        holes.map((h) => new PolygonHierarchy(Cartesian3.fromDegreesArray(h.slice(0, -1).flat()))),
      );
      const layout = massingLayout(b, base);

      // One anchor per building (float32 ECEF of the centroid) so window columns line up across storeys.
      const anchorTrue = Cartesian3.fromDegrees(b.centroid[0], b.centroid[1], base);
      const f32 = new Float32Array([anchorTrue.x, anchorTrue.y, anchorTrue.z]);
      const anchor32 = new Cartesian3(f32[0], f32[1], f32[2]);
      Cartesian3.normalize(anchor32, up);
      const anchorArr = [anchor32.x, anchor32.y, anchor32.z];
      const attrs = (color: Color, windows: boolean, offset: number) => ({
        color: ColorGeometryInstanceAttribute.fromColor(color),
        show: new ShowGeometryInstanceAttribute(true),
        winAnchor: floatAttr(3, anchorArr),
        winInfo: floatAttr(4, [windows ? 1 : 0, offset, 0, 0]),
      });

      if (layout.floors == null) {
        // Unknown height: plain grey nominal block, never storeys or façade.
        const id = `b:${b.key}`;
        instances.push(
          new GeometryInstance({
            id,
            geometry: new PolygonGeometry({
              polygonHierarchy: hierarchy,
              height: base,
              extrudedHeight: ground + NOMINAL_UNKNOWN_HEIGHT_M,
              vertexFormat: VERTEX_FORMAT,
            }),
            attributes: attrs(UNKNOWN_COLOR, false, 0),
          }),
        );
        items.push({ id, key: b.key, kind: "block", floor: -1, drawn: 0, top: ground + NOMINAL_UNKNOWN_HEIGHT_M, shown: true });
        continue;
      }

      const drawn = layout.slabs.length;
      for (const s of layout.slabs) {
        const id = floorId(b.key, s.index);
        Cartesian3.fromDegrees(b.centroid[0], b.centroid[1], s.bottom, undefined, slabPoint);
        Cartesian3.subtract(slabPoint, anchor32, delta);
        const offset = Cartesian3.dot(delta, up);
        instances.push(
          new GeometryInstance({
            id,
            geometry: new PolygonGeometry({
              polygonHierarchy: hierarchy,
              height: s.bottom,
              extrudedHeight: s.top,
              vertexFormat: VERTEX_FORMAT,
            }),
            attributes: attrs(slabColor(s.index), true, offset),
          }),
        );
        items.push({ id, key: b.key, kind: "slab", floor: s.index, drawn, top: s.top, shown: true });
      }
      if (layout.roof) {
        const id = roofId(b.key);
        instances.push(
          new GeometryInstance({
            id,
            geometry: new PolygonGeometry({
              polygonHierarchy: hierarchy,
              height: layout.roof.bottom,
              extrudedHeight: layout.roof.top,
              closeBottom: false,
              vertexFormat: VERTEX_FORMAT,
            }),
            attributes: attrs(ROOF_COLOR, false, 0),
          }),
        );
        items.push({ id, key: b.key, kind: "roof", floor: -1, drawn, top: layout.roof.top, shown: true });
      }
    } catch {
      /* skip degenerate footprint */
    }
  }
  return { instances, items };
}

// ───────────────────────── shaders ─────────────────────────
// NB: the Primitive rewrites every bare word "color" in the vertex shader, so the word is avoided in comments there.
const VS = `
in vec3 position3DHigh;
in vec3 position3DLow;
in vec3 normal;
in vec4 color;
in float batchId;

out vec3 v_positionEC;
out vec3 v_normalEC;
out vec4 v_color;
out vec3 v_anchorEC;
out vec3 v_upEC;
out vec2 v_slab;

void main()
{
    vec4 p = czm_computePosition();

    v_positionEC = (czm_modelViewRelativeToEye * p).xyz;      // position in eye coordinates
    v_normalEC = czm_normal * normal;                         // normal in eye coordinates
    v_color = color;

    // per-building anchor (eye-relative) and local "up", for the procedural storey/window coordinates
    vec3 anchorMC = czm_batchTable_winAnchor(batchId).xyz;
    vec4 anchorRTE = czm_translateRelativeToEye(anchorMC, vec3(0.0));
    v_anchorEC = (czm_modelViewRelativeToEye * anchorRTE).xyz;
    v_upEC = normalize(czm_normal * normalize(anchorMC));
    v_slab = czm_batchTable_winInfo(batchId).xy;

    gl_Position = czm_modelViewProjectionRelativeToEye * p;
}
`;

/** WINDOWS_ENABLED is substituted with 1.0 / 0.0 */
const FS = `
in vec3 v_positionEC;
in vec3 v_normalEC;
in vec4 v_color;
in vec3 v_anchorEC;
in vec3 v_upEC;
in vec2 v_slab;

const float WINDOWS_ENABLED = __WINDOWS__;
const float PITCH_X = 3.0;        // window every ~3 m along the wall
const float STOREY_H = 2.8;       // slab height
const float WIN_HALF_W = 0.6;     // 1.2 m wide window (frame included)
const float WIN_SILL = 0.8;       // window band: 0.8 m .. 2.0 m above the slab bottom (middle of the storey)
const float WIN_HEAD = 2.0;
const float FRAME = 0.07;         // light frame width

float rectMask(float a, float b, float halfA, float halfB, float aaA, float aaB)
{
    float ma = 1.0 - smoothstep(halfA - aaA, halfA + aaA, a);
    float mb = 1.0 - smoothstep(halfB - aaB, halfB + aaB, b);
    return ma * mb;
}

void main()
{
    vec3 positionToEyeEC = -v_positionEC;

    vec3 normalEC = normalize(v_normalEC);
    vec3 upEC = normalize(v_upEC);
    vec3 albedo = czm_gammaCorrect(v_color).rgb;

    float isSlab = step(0.5, v_slab.x);
    float nUp = dot(normalEC, upEC);
    float isWall = step(0.9, sqrt(max(0.0, 1.0 - nUp * nUp)));   // vertical faces only

    // Slab tops/bottoms are only seen through the 0.2 m recess (or on a cut storey): keep them dark.
    albedo *= mix(1.0, 0.55, isSlab * (1.0 - isWall));

    if (WINDOWS_ENABLED > 0.5 && isSlab * isWall > 0.5)
    {
        vec3 tangentEC = cross(upEC, normalEC);
        float tl = length(tangentEC);
        if (tl > 0.5)
        {
            tangentEC /= tl;
            vec3 d = v_positionEC - v_anchorEC;
            float u = dot(d, tangentEC);                 // metres along the wall
            float y = dot(d, upEC) - v_slab.y;           // metres above the slab bottom

            float au = fwidth(u);
            float ay = fwidth(y);
            float cu = (fract(u / PITCH_X) - 0.5) * PITCH_X;   // -1.5 .. 1.5 around the window centre line
            float cy = y - 0.5 * (WIN_SILL + WIN_HEAD);
            float halfH = 0.5 * (WIN_HEAD - WIN_SILL);

            float outer = rectMask(abs(cu), abs(cy), WIN_HALF_W, halfH, au, ay);
            float glass = rectMask(abs(cu), abs(cy), WIN_HALF_W - FRAME, halfH - FRAME, au, ay);

            // Far away the 3 m pattern is sub-pixel: fade to its average tone instead of shimmering.
            float fade = 1.0 - smoothstep(0.18, 0.4, max(au, ay));   // windows fade out before they turn into moiré

            vec3 frameCol = czm_gammaCorrect(vec3(0.91, 0.89, 0.85));
            vec3 glassCol = czm_gammaCorrect(vec3(0.17, 0.22, 0.29));
            vec3 withWindows = mix(albedo, frameCol, outer);
            withWindows = mix(withWindows, glassCol, glass);
            vec3 averaged = mix(albedo, glassCol, 0.17);
            albedo = mix(averaged, withWindows, fade);
        }
    }

    czm_materialInput materialInput;
    materialInput.normalEC = normalEC;
    materialInput.positionToEyeEC = positionToEyeEC;
    czm_material material = czm_getDefaultMaterial(materialInput);
    material.diffuse = albedo;
    material.alpha = 1.0;

    out_FragColor = czm_phong(normalize(positionToEyeEC), material, czm_lightDirectionEC);
}
`;

const appearances: Record<"on" | "off", PerInstanceColorAppearance | undefined> = { on: undefined, off: undefined };

/** Shared appearance for massing tiles. `facade` switches the generic window texture on or off. */
export function massingAppearance(facade: boolean): PerInstanceColorAppearance {
  const k = facade ? "on" : "off";
  appearances[k] ??= new PerInstanceColorAppearance({
    translucent: false,
    closed: true,
    vertexShaderSource: VS,
    fragmentShaderSource: FS.replace("__WINDOWS__", facade ? "1.0" : "0.0"),
  });
  return appearances[k]!;
}