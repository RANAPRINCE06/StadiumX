import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

if (typeof globalThis.FileReader === 'undefined') {
  class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onload: (() => void) | null = null;
    onloadend: (() => void) | null = null;

    readAsArrayBuffer(blob: Blob): void {
      void blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onload?.();
        this.onloadend?.();
      });
    }

    readAsDataURL(blob: Blob): void {
      void blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        this.onload?.();
        this.onloadend?.();
      });
    }
  }
  (globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader;
}

interface SectorSpec {
  code: string;
  label: string;
  angleCenterDeg: number;
  lowerColorHex: number;
  upperColorHex: number;
  estimatedStandNote: string;
}

/**
 * 12 radial sectors (30 deg each) in Three.js Y-up coordinates:
 *  0 deg = +X (East), -90 deg = -Z (North / Jio End), +90 deg = +Z (South / Adani Pavilion End), 180 deg = -X (West).
 * Colors reflect visual inspection of NMS-AHM (saffron/orange, royal blue, and ochre yellow tiers).
 */
const SECTOR_SPECS: readonly SectorSpec[] = [
  {
    code: 'N',
    label: 'North End (Estimated Sector)',
    angleCenterDeg: -90,
    lowerColorHex: 0x1d4ed8,
    upperColorHex: 0xe8631a,
    estimatedStandNote: 'North plaza arrival & Jio End alignment (visual estimate)',
  },
  {
    code: 'NNE',
    label: 'North-Northeast Sector (Estimated)',
    angleCenterDeg: -60,
    lowerColorHex: 0xe8631a,
    upperColorHex: 0x1d4ed8,
    estimatedStandNote: 'Estimated northeast bowl curve',
  },
  {
    code: 'ENE',
    label: 'East-Northeast Sector (Estimated)',
    angleCenterDeg: -30,
    lowerColorHex: 0xeab308,
    upperColorHex: 0xe8631a,
    estimatedStandNote: 'Estimated east curve transition',
  },
  {
    code: 'E',
    label: 'East Stand (Estimated Sector)',
    angleCenterDeg: 0,
    lowerColorHex: 0x1d4ed8,
    upperColorHex: 0xeab308,
    estimatedStandNote: 'East Stand square-of-wicket viewing arc (visual estimate)',
  },
  {
    code: 'ESE',
    label: 'East-Southeast Sector (Estimated)',
    angleCenterDeg: 30,
    lowerColorHex: 0xe8631a,
    upperColorHex: 0x1d4ed8,
    estimatedStandNote: 'Estimated southeast bowl curve',
  },
  {
    code: 'SSE',
    label: 'South-Southeast Sector (Estimated)',
    angleCenterDeg: 60,
    lowerColorHex: 0xeab308,
    upperColorHex: 0xe8631a,
    estimatedStandNote: 'Estimated south curve transition',
  },
  {
    code: 'S',
    label: 'South End / Adani Pavilion Zone (Estimated)',
    angleCenterDeg: 90,
    lowerColorHex: 0x1d4ed8,
    upperColorHex: 0xe8631a,
    estimatedStandNote: 'South Adani Pavilion End boundary zone (visual estimate)',
  },
  {
    code: 'SSW',
    label: 'South-Southwest Sector (Estimated)',
    angleCenterDeg: 120,
    lowerColorHex: 0xe8631a,
    upperColorHex: 0x1d4ed8,
    estimatedStandNote: 'Estimated southwest bowl curve',
  },
  {
    code: 'WSW',
    label: 'West-Southwest Sector (Estimated)',
    angleCenterDeg: 150,
    lowerColorHex: 0xeab308,
    upperColorHex: 0xe8631a,
    estimatedStandNote: 'Estimated west-south pavilion flank',
  },
  {
    code: 'W',
    label: 'West / Club Pavilion Flank (Estimated)',
    angleCenterDeg: 180,
    lowerColorHex: 0x1d4ed8,
    upperColorHex: 0x1e3a8a,
    estimatedStandNote: 'West Club Pavilion & corporate hospitality alignment (visual estimate)',
  },
  {
    code: 'WNW',
    label: 'West-Northwest Sector (Estimated)',
    angleCenterDeg: 210,
    lowerColorHex: 0xe8631a,
    upperColorHex: 0xeab308,
    estimatedStandNote: 'Estimated west-north pavilion flank',
  },
  {
    code: 'NNW',
    label: 'North-Northwest Sector (Estimated)',
    angleCenterDeg: 240,
    lowerColorHex: 0xeab308,
    upperColorHex: 0x1d4ed8,
    estimatedStandNote: 'Estimated northwest bowl curve',
  },
];

function ovalPt(rx: number, rz: number, rad: number, y: number): [number, number, number] {
  return [rx * Math.cos(rad), y, rz * Math.sin(rad)];
}

/**
 * Progressive sightline C-value curve matching modern large cricket stadia:
 * flatter front viewing rake transitioning smoothly into steeper rear risers.
 */
function progressiveRake(t: number, powerBlend: number): number {
  return (1 - powerBlend) * t + powerBlend * Math.pow(t, 1.65);
}

/**
 * Creates a clean terraced stadium bowl wedge geometry between `startDeg` and `endDeg`
 * using parabolic progressive rake and vertex colors distinguishing dark precast concrete
 * risers from seat-tier treads so concrete step geometry reads crisply at any distance.
 */
function buildTerracedBowlSectorGeometry(params: {
  startDeg: number;
  endDeg: number;
  innerRx: number;
  innerRz: number;
  outerRx: number;
  outerRz: number;
  yStart: number;
  yEnd: number;
  steps: number;
  arcSegments: number;
  rakeBlend: number;
  sectorHex: number;
}): THREE.BufferGeometry {
  const {
    startDeg,
    endDeg,
    innerRx,
    innerRz,
    outerRx,
    outerRz,
    yStart,
    yEnd,
    steps,
    arcSegments,
    rakeBlend,
    sectorHex,
  } = params;

  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;

  const treadColor = new THREE.Color(sectorHex).lerp(new THREE.Color(0x334155), 0.35);
  const aisleColor = new THREE.Color(0x526071);
  const riserColor = new THREE.Color(0x334155);

  // Build non-indexed quads cleanly so riser & tread faces have crisp flat shading & distinct vertex colors
  const positions: number[] = [];
  const colors: number[] = [];

  const profileVerts: Array<{ t: number; y: number; faceType: 'riser' | 'tread' }> = [];
  profileVerts.push({ t: 0, y: yStart - 0.85, faceType: 'riser' });
  profileVerts.push({ t: 0, y: yStart, faceType: 'tread' });
  for (let s = 0; s < steps; s++) {
    const t1 = (s + 1) / steps;
    const y1 = yStart + (yEnd - yStart) * progressiveRake(t1, rakeBlend);
    const yCurr = yStart + (yEnd - yStart) * progressiveRake(s / steps, rakeBlend);
    // Horizontal seat tread
    profileVerts.push({ t: t1, y: yCurr, faceType: 'tread' });
    // Vertical riser to next row
    profileVerts.push({ t: t1, y: y1, faceType: 'riser' });
  }
  profileVerts.push({ t: 1, y: yStart - 1.0, faceType: 'riser' });

  for (let a = 0; a < arcSegments; a++) {
    const u0 = a / arcSegments;
    const u1 = (a + 1) / arcSegments;
    const th0 = startRad + (endRad - startRad) * u0;
    const th1 = startRad + (endRad - startRad) * u1;

    // Outer edge strips of a wedge act as clean concrete aisle margins
    const isEdgeStrip = a === 0 || a === arcSegments - 1;

    for (let p = 0; p < profileVerts.length - 1; p++) {
      const p0 = profileVerts[p];
      const p1 = profileVerts[p + 1];

      const rx0 = innerRx + (outerRx - innerRx) * p0.t;
      const rz0 = innerRz + (outerRz - innerRz) * p0.t;
      const rx1 = innerRx + (outerRx - innerRx) * p1.t;
      const rz1 = innerRz + (outerRz - innerRz) * p1.t;

      const [ax, ay, az] = ovalPt(rx0, rz0, th0, p0.y);
      const [bx, by, bz] = ovalPt(rx1, rz1, th0, p1.y);
      const [cx, cy, cz] = ovalPt(rx1, rz1, th1, p1.y);
      const [dx, dy, dz] = ovalPt(rx0, rz0, th1, p0.y);

      const isTread = Math.abs(p1.y - p0.y) < 0.05;
      const c = isTread ? (isEdgeStrip ? aisleColor : treadColor) : riserColor;

      // Two triangles per quad: (a, c, b) and (a, d, c) keeping consistent outward winding
      positions.push(ax, ay, az, cx, cy, cz, bx, by, bz);
      positions.push(ax, ay, az, dx, dy, dz, cx, cy, cz);

      for (let k = 0; k < 6; k++) {
        colors.push(c.r, c.g, c.b);
      }
    }
  }

  const uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    uvs.push(positions[i] * 0.01, positions[i + 2] * 0.01);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth closed elliptical ring lofted across a radial cross-section profile.
 */
function buildClosedOvalProfileGeometry(
  arcSegments: number,
  profile: ReadonlyArray<{ rx: number; rz: number; y: number }>,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringLen = profile.length;

  for (let a = 0; a <= arcSegments; a++) {
    const u = a / arcSegments;
    const theta = u * Math.PI * 2;
    for (let p = 0; p < ringLen; p++) {
      const pt = profile[p];
      const [x, py, z] = ovalPt(pt.rx, pt.rz, theta, pt.y);
      positions.push(x, py, z);
      uvs.push(u, p / Math.max(1, ringLen - 1));
    }
  }

  for (let a = 0; a < arcSegments; a++) {
    for (let p = 0; p < ringLen - 1; p++) {
      const v00 = a * ringLen + p;
      const v01 = a * ringLen + (p + 1);
      const v10 = (a + 1) * ringLen + p;
      const v11 = (a + 1) * ringLen + (p + 1);
      indices.push(v00, v10, v11);
      indices.push(v00, v11, v01);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function safeMergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!nonIdx.attributes.normal) {
      nonIdx.computeVertexNormals();
    }
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  if (!merged) {
    throw new Error('Failed to merge buffer geometries');
  }
  return merged;
}

/**
 * Builds the signature 42-bay Walter P Moore hyperbolic paraboloid (hypar) PTFE membrane canopy
 * with smooth 4-substep azimuthal saddle curvature per bay and vertex-color ridge/valley depth.
 */
function buildScallopedPtfeCanopyGeometry(bays = 42, subStepsPerBay = 4): THREE.BufferGeometry {
  const totalSegs = bays * subStepsPerBay;
  const radialSegs = 6;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const ridgeColor = new THREE.Color(0xf8fafc);
  const valleyColor = new THREE.Color(0xdbe3ee);

  for (let a = 0; a <= totalSegs; a++) {
    const theta = (a / totalSegs) * Math.PI * 2;
    const bayPhase = ((a % subStepsPerBay) / subStepsPerBay) * Math.PI; // 0 & PI at radial truss ridges
    const valleyCurve = Math.sin(bayPhase); // Smooth sinusoidal saddle curve between structural ridges

    for (let r = 0; r <= radialSegs; r++) {
      const u = r / radialSegs; // 0 inner eye -> 1 outer compression ring
      const rx = 103.5 + (147.5 - 103.5) * u;
      const rz = 116.5 + (162.5 - 116.5) * u;

      // Membrane rises cleanly from ~37.6m inner tension eye to ~42.4m outer perimeter truss,
      // with subtle smooth downward hypar valley curve (max ~1.2m at mid-span valley)
      const baseElevation = 37.6 + 4.8 * (0.85 * u + 0.15 * u * u);
      const valleyDepth = -1.25 * valleyCurve * Math.sin(u * Math.PI * 0.92 + 0.12);
      const y = baseElevation + valleyDepth;

      const [x, py, z] = ovalPt(rx, rz, theta, y);
      positions.push(x, py, z);

      const c = ridgeColor.clone().lerp(valleyColor, valleyCurve * 0.85);
      colors.push(c.r, c.g, c.b);
    }
  }

  const ringLen = radialSegs + 1;
  for (let a = 0; a < totalSegs; a++) {
    for (let r = 0; r < radialSegs; r++) {
      const v00 = a * ringLen + r;
      const v01 = a * ringLen + (r + 1);
      const v10 = (a + 1) * ringLen + r;
      const v11 = (a + 1) * ringLen + (r + 1);
      indices.push(v00, v10, v11);
      indices.push(v00, v11, v01);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds concentric mowed-turf cricket outfield geometry with subtle vertex-colored lawn stripes.
 */
function buildMowedTurfGeometry(rx: number, rz: number, segments = 84, rings = 7): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const darkGrass = new THREE.Color(0x1f6b2b);
  const lightGrass = new THREE.Color(0x2d8a3a);

  // Center vertex
  positions.push(0, 0, 0);
  colors.push(lightGrass.r, lightGrass.g, lightGrass.b);

  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const [x, , z] = ovalPt(rx * f, rz * f, theta, 0);
      positions.push(x, 0, z);

      // Subtle concentric + alternating linear mow shading characteristic of Motera turf
      const stripeBand = Math.floor((x + 80) / 10) % 2 === 0;
      const radialBand = r % 2 === 0;
      const mix = stripeBand && radialBand ? 0.85 : stripeBand || radialBand ? 0.45 : 0.1;
      const c = darkGrass.clone().lerp(lightGrass, mix);
      colors.push(c.r, c.g, c.b);
    }
  }

  const stride = segments + 1;
  // Inner fan
  for (let s = 0; s < segments; s++) {
    indices.push(0, 1 + s + 1, 1 + s);
  }
  // Concentric rings
  for (let r = 1; r < rings; r++) {
    const row0 = 1 + (r - 1) * stride;
    const row1 = 1 + r * stride;
    for (let s = 0; s < segments; s++) {
      const v00 = row0 + s;
      const v01 = row0 + s + 1;
      const v10 = row1 + s;
      const v11 = row1 + s + 1;
      indices.push(v00, v11, v10);
      indices.push(v00, v01, v11);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeTransformedBeam(
  from: THREE.Vector3,
  to: THREE.Vector3,
  radiusTop: number,
  radiusBottom = radiusTop,
  radialSegs = 6,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(dir.length(), 0.01);
  const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);

  const cyl = new THREE.CylinderGeometry(radiusTop, radiusBottom, len, radialSegs, 1);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize(),
  );
  const matrix = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  cyl.applyMatrix4(matrix);
  return cyl;
}

function makeBoxAt(
  size: [number, number, number],
  pos: [number, number, number],
  rotY = 0,
  rotX = 0,
): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(size[0], size[1], size[2]);
  if (rotX !== 0) box.rotateX(rotX);
  if (rotY !== 0) box.rotateY(rotY);
  box.translate(pos[0], pos[1], pos[2]);
  return box;
}

/**
 * Low-poly contoured stadium seat shell (~24 triangles): horizontal seat pan + angled backrest.
 * Used as shared geometry across `Lower_Seat_Instances` and `Upper_Seat_Instances` via EXT_mesh_gpu_instancing.
 */
function buildContouredSeatUnitGeometry(): THREE.BufferGeometry {
  const pan = new THREE.BoxGeometry(0.95, 0.14, 0.56);
  pan.translate(0, 0.12, 0.08);

  const back = new THREE.BoxGeometry(0.92, 0.56, 0.13);
  back.rotateX(-0.14);
  back.translate(0, 0.42, -0.2);

  const merged = mergeGeometries([pan, back], false);
  merged.computeVertexNormals();
  return merged;
}

interface SeatInstancePlacement {
  matrix: THREE.Matrix4;
  color: THREE.Color;
  sectorCode: string;
}

function generateTierSeatInstances(params: {
  tier: 'LOWER' | 'UPPER';
  innerRx: number;
  innerRz: number;
  outerRx: number;
  outerRz: number;
  yStart: number;
  yEnd: number;
  rows: number;
  rakeBlend: number;
}): {
  mesh: THREE.InstancedMesh;
  count: number;
  sectorRanges: Record<string, [number, number]>;
} {
  const {
    tier,
    innerRx,
    innerRz,
    outerRx,
    outerRz,
    yStart,
    yEnd,
    rows,
    rakeBlend,
  } = params;

  const placements: SeatInstancePlacement[] = [];
  const sectorRanges: Record<string, [number, number]> = {};
  const dummy = new THREE.Object3D();
  const scaleVec = new THREE.Vector3(1.12, 1.0, 1.0);

  for (const sector of SECTOR_SPECS) {
    const blockStartIndex = placements.length;
    const baseHex = tier === 'LOWER' ? sector.lowerColorHex : sector.upperColorHex;
    const baseColor = new THREE.Color(baseHex);
    const accentColor = baseColor.clone().offsetHSL(0, 0.02, -0.06);

    // Leave clean 1.6 deg concrete aisle margins on block boundaries + split a 1.1 deg mid-block aisle
    const usableStartDeg = sector.angleCenterDeg - 13.4;
    const usableEndDeg = sector.angleCenterDeg + 13.4;
    const midDeg = sector.angleCenterDeg;

    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const y = yStart + (yEnd - yStart) * progressiveRake(t, rakeBlend) + 0.05;
      const rx = innerRx + (outerRx - innerRx) * t;
      const rz = innerRz + (outerRz - innerRz) * t;

      // Vomitory portal exclusion zones in mid rows around +/- 6.5 deg of each sector
      const isVomitoryRowBand = r >= Math.floor(rows * 0.42) && r <= Math.floor(rows * 0.54);

      const arcPerimeterApprox = (27 / 360) * Math.PI * (rx + rz);
      const seatCountAlongArc = Math.max(12, Math.floor(arcPerimeterApprox / 1.42));

      for (let s = 0; s < seatCountAlongArc; s++) {
        const u = (s + 0.5) / seatCountAlongArc;
        const deg = usableStartDeg + (usableEndDeg - usableStartDeg) * u;

        // Clear central concrete stairway aisle
        if (Math.abs(deg - midDeg) < 0.72) continue;
        // Clear mid-row vomitory tunnel entry bays
        if (isVomitoryRowBand && Math.abs(Math.abs(deg - midDeg) - 6.7) < 1.35) continue;

        const theta = (deg * Math.PI) / 180;
        const [px, py, pz] = ovalPt(rx, rz, theta, y);

        // Inward tangent normal toward pitch (0, 0, 0)
        dummy.position.set(px, py, pz);
        dummy.lookAt(0, py, 0);
        dummy.scale.copy(scaleVec);
        dummy.updateMatrix();

        const useAlt = (r + s) % 5 === 0;
        placements.push({
          matrix: dummy.matrix.clone(),
          color: useAlt ? accentColor : baseColor,
          sectorCode: sector.code,
        });
      }
    }

    const blockKey = `BLOCK_${tier}_${sector.code}`;
    sectorRanges[blockKey] = [blockStartIndex, placements.length - blockStartIndex];
  }

  const seatGeo = buildContouredSeatUnitGeometry();
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.06,
  });

  const instMesh = new THREE.InstancedMesh(seatGeo, seatMat, placements.length);
  instMesh.name = tier === 'LOWER' ? 'Lower_Seat_Instances' : 'Upper_Seat_Instances';
  instMesh.userData = {
    tier,
    provenanceStatus: 'ESTIMATED',
    instanceCount: placements.length,
    sectorBlockRanges: sectorRanges,
    note: 'Representative instanced seating visualization — not actual seat count or bookable inventory',
  };

  for (let i = 0; i < placements.length; i++) {
    instMesh.setMatrixAt(i, placements[i].matrix);
    instMesh.setColorAt(i, placements[i].color);
  }
  instMesh.instanceMatrix.needsUpdate = true;
  if (instMesh.instanceColor) {
    instMesh.instanceColor.needsUpdate = true;
  }
  instMesh.computeBoundingBox();
  instMesh.computeBoundingSphere();

  return { mesh: instMesh, count: placements.length, sectorRanges };
}

/**
 * Builds merged radial concrete stairway aisles + dark recessed vomitory tunnel frames +
 * perimeter parapet railing band for one seating tier.
 */
function buildTierConcreteDetailsGeometry(params: {
  innerRx: number;
  innerRz: number;
  outerRx: number;
  outerRz: number;
  yStart: number;
  yEnd: number;
  rakeBlend: number;
}): { concrete: THREE.BufferGeometry; portals: THREE.BufferGeometry } {
  const { innerRx, innerRz, outerRx, outerRz, yStart, yEnd, rakeBlend } = params;
  const concreteParts: THREE.BufferGeometry[] = [];
  const portalParts: THREE.BufferGeometry[] = [];

  for (const sector of SECTOR_SPECS) {
    // 2 stair aisles per sector (at boundary edge and block centerline)
    const stairAngles = [sector.angleCenterDeg - 14.3, sector.angleCenterDeg];
    for (const deg of stairAngles) {
      const theta = (deg * Math.PI) / 180;
      const segments = 5;
      for (let i = 0; i < segments; i++) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const y0 = yStart + (yEnd - yStart) * progressiveRake(t0, rakeBlend) + 0.12;
        const y1 = yStart + (yEnd - yStart) * progressiveRake(t1, rakeBlend) + 0.12;
        const rx0 = innerRx + (outerRx - innerRx) * t0;
        const rz0 = innerRz + (outerRz - innerRz) * t0;
        const rx1 = innerRx + (outerRx - innerRx) * t1;
        const rz1 = innerRz + (outerRz - innerRz) * t1;
        const [x0, , z0] = ovalPt(rx0, rz0, theta, y0);
        const [x1, , z1] = ovalPt(rx1, rz1, theta, y1);
        concreteParts.push(
          makeTransformedBeam(
            new THREE.Vector3(x0, y0, z0),
            new THREE.Vector3(x1, y1, z1),
            0.52,
            0.52,
            4,
          ),
        );
      }
    }

    // 2 recessed vomitory tunnel portals per sector (~mid-tier height)
    const vomitoryAngles = [sector.angleCenterDeg - 6.7, sector.angleCenterDeg + 6.7];
    for (const deg of vomitoryAngles) {
      const theta = (deg * Math.PI) / 180;
      const tV = 0.48;
      const rx = innerRx + (outerRx - innerRx) * tV;
      const rz = innerRz + (outerRz - innerRz) * tV;
      const yV = yStart + (yEnd - yStart) * progressiveRake(tV, rakeBlend) + 1.05;
      const [vx, , vz] = ovalPt(rx, rz, theta, yV);
      const yaw = Math.atan2(-vx, -vz);

      // Portal dark recess + overhead concrete hood lintel
      portalParts.push(makeBoxAt([3.1, 2.2, 1.9], [vx, yV, vz], yaw));
      concreteParts.push(makeBoxAt([3.7, 0.45, 2.3], [vx, yV + 1.25, vz], yaw));
    }
  }

  return {
    concrete: safeMergeGeometries(concreteParts),
    portals: safeMergeGeometries(portalParts),
  };
}

function buildNmsEstimatedScene(): {
  root: THREE.Group;
  seatInstanceStats: { lower: number; upper: number; total: number };
} {
  const root = new THREE.Group();
  root.name = 'NMS_AHM_ESTIMATED_ROOT';
  root.userData = {
    stadiumCode: 'NMS-AHM',
    modelVersion: '2.0.0-estimated',
    provenanceStatus: 'ESTIMATED',
    referenceOnly: true,
    frame: 'THREE_JS_Y_UP',
  };

  // ---------------------------------------------------------------------------
  // 1. Ground_And_Pitch
  // ---------------------------------------------------------------------------
  const groundGroup = new THREE.Group();
  groundGroup.name = 'Ground_And_Pitch';
  root.add(groundGroup);

  const turfMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  const turfMesh = new THREE.Mesh(buildMowedTurfGeometry(70.5, 80.5, 84, 8), turfMat);
  turfMesh.name = 'Turf_Outfield_Oval';
  groundGroup.add(turfMesh);

  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.86,
    metalness: 0.1,
  });
  const apronMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 69.8, rz: 79.8, y: -0.05 },
      { rx: 75.5, rz: 85.5, y: -0.05 },
      { rx: 75.8, rz: 85.8, y: 2.2 },
      { rx: 74.6, rz: 84.6, y: 2.2 },
      { rx: 74.2, rz: 84.2, y: 0.02 },
      { rx: 69.8, rz: 79.8, y: 0.02 },
    ]),
    apronMat,
  );
  apronMesh.name = 'Boundary_Skirt_Apron';
  groundGroup.add(apronMesh);

  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.25,
    roughness: 0.45,
  });
  const boundaryRope = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 67.6, rz: 77.6, y: 0.02 },
      { rx: 68.3, rz: 78.3, y: 0.02 },
      { rx: 68.3, rz: 78.3, y: 0.45 },
      { rx: 67.6, rz: 77.6, y: 0.45 },
    ]),
    cushionMat,
  );
  boundaryRope.name = 'Boundary_Cushion_Ring';
  groundGroup.add(boundaryRope);

  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xcbd5e1,
    emissiveIntensity: 0.12,
    roughness: 0.55,
  });
  const innerCircleMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(72, [
      { rx: 27.15, rz: 36.15, y: 0.03 },
      { rx: 27.6, rz: 36.6, y: 0.03 },
      { rx: 27.6, rz: 36.6, y: 0.07 },
      { rx: 27.15, rz: 36.15, y: 0.07 },
    ]),
    lineMat,
  );
  innerCircleMesh.name = 'Inner_30Yard_Circle';
  groundGroup.add(innerCircleMesh);

  // Multi-pitch square (9 subtle clay practice/match strips + active central strip + crease marks)
  const pitchTableParts: THREE.BufferGeometry[] = [];
  for (let i = -4; i <= 4; i++) {
    pitchTableParts.push(makeBoxAt([2.85, 0.06, 22.5], [i * 3.05, 0.03, 0]));
  }
  const pitchSquare = new THREE.Mesh(
    safeMergeGeometries(pitchTableParts),
    new THREE.MeshStandardMaterial({
      color: 0xbda375,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  pitchSquare.name = 'Central_Pitch_Square';
  groundGroup.add(pitchSquare);

  const activeStrip = new THREE.Mesh(
    new THREE.BoxGeometry(3.05, 0.08, 20.12),
    new THREE.MeshStandardMaterial({
      color: 0xdcc499,
      roughness: 0.86,
    }),
  );
  activeStrip.position.set(0, 0.045, 0);
  activeStrip.name = 'Active_Wicket_Strip';
  groundGroup.add(activeStrip);

  const creaseParts: THREE.BufferGeometry[] = [
    makeBoxAt([3.66, 0.03, 0.12], [0, 0.09, 10.06]),
    makeBoxAt([3.66, 0.03, 0.12], [0, 0.09, -10.06]),
    makeBoxAt([2.64, 0.03, 0.12], [0, 0.09, 8.84]),
    makeBoxAt([2.64, 0.03, 0.12], [0, 0.09, -8.84]),
  ];
  const creaseMesh = new THREE.Mesh(safeMergeGeometries(creaseParts), lineMat);
  creaseMesh.name = 'Pitch_Crease_Markings';
  groundGroup.add(creaseMesh);

  const sightscreenParts: THREE.BufferGeometry[] = [
    // North (Jio End) and South (Adani Pavilion End) Sightscreens on the outer apron
    makeBoxAt([24.0, 5.2, 0.9], [0, 2.8, -85.0]),
    makeBoxAt([24.0, 5.2, 0.9], [0, 2.8, 85.0]),
  ];
  const sightscreensMesh = new THREE.Mesh(
    safeMergeGeometries(sightscreenParts),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.72,
      metalness: 0.18,
    }),
  );
  sightscreensMesh.name = 'North_South_Sightscreens';
  groundGroup.add(sightscreensMesh);

  // ---------------------------------------------------------------------------
  // 2. Lower_Tier_Bowl (12 selectable sectors + vomitories + instanced seats)
  // ---------------------------------------------------------------------------
  const lowerGroup = new THREE.Group();
  lowerGroup.name = 'Lower_Tier_Bowl';
  root.add(lowerGroup);

  for (const sector of SECTOR_SPECS) {
    const geo = buildTerracedBowlSectorGeometry({
      startDeg: sector.angleCenterDeg - 14.3,
      endDeg: sector.angleCenterDeg + 14.3,
      innerRx: 75.5,
      innerRz: 85.5,
      outerRx: 104.5,
      outerRz: 117.0,
      yStart: 2.2,
      yEnd: 15.6,
      steps: 14,
      arcSegments: 8,
      rakeBlend: 0.25,
      sectorHex: sector.lowerColorHex,
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.08,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `BLOCK_LOWER_${sector.code}`;
    mesh.userData = {
      tier: 'LOWER',
      sectorCode: sector.code,
      label: `${sector.label} — Lower Tier`,
      provenanceStatus: 'ESTIMATED',
      note: sector.estimatedStandNote,
    };
    lowerGroup.add(mesh);
  }

  const lowerDetails = buildTierConcreteDetailsGeometry({
    innerRx: 75.5,
    innerRz: 85.5,
    outerRx: 104.5,
    outerRz: 117.0,
    yStart: 2.2,
    yEnd: 15.6,
    rakeBlend: 0.25,
  });
  const lowerStairMesh = new THREE.Mesh(
    lowerDetails.concrete,
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.08 }),
  );
  lowerStairMesh.name = 'Lower_Bowl_Concrete_Aisles';
  lowerGroup.add(lowerStairMesh);

  const lowerVomitoryMesh = new THREE.Mesh(
    lowerDetails.portals,
    new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.92 }),
  );
  lowerVomitoryMesh.name = 'Lower_Bowl_Vomitories';
  lowerGroup.add(lowerVomitoryMesh);

  const lowerSeats = generateTierSeatInstances({
    tier: 'LOWER',
    innerRx: 76.6,
    innerRz: 86.7,
    outerRx: 103.5,
    outerRz: 115.9,
    yStart: 2.2,
    yEnd: 15.6,
    rows: 14,
    rakeBlend: 0.25,
  });
  lowerGroup.add(lowerSeats.mesh);

  // ---------------------------------------------------------------------------
  // 3. Upper_Tier_Bowl (12 selectable sectors + vomitories + instanced seats)
  // ---------------------------------------------------------------------------
  const upperGroup = new THREE.Group();
  upperGroup.name = 'Upper_Tier_Bowl';
  root.add(upperGroup);

  for (const sector of SECTOR_SPECS) {
    const geo = buildTerracedBowlSectorGeometry({
      startDeg: sector.angleCenterDeg - 14.3,
      endDeg: sector.angleCenterDeg + 14.3,
      innerRx: 109.5,
      innerRz: 122.0,
      outerRx: 141.5,
      outerRz: 157.5,
      yStart: 20.4,
      yEnd: 36.2,
      steps: 17,
      arcSegments: 8,
      rakeBlend: 0.35,
      sectorHex: sector.upperColorHex,
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.08,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `BLOCK_UPPER_${sector.code}`;
    mesh.userData = {
      tier: 'UPPER',
      sectorCode: sector.code,
      label: `${sector.label} — Upper Tier`,
      provenanceStatus: 'ESTIMATED',
      note: sector.estimatedStandNote,
    };
    upperGroup.add(mesh);
  }

  const upperDetails = buildTierConcreteDetailsGeometry({
    innerRx: 109.5,
    innerRz: 122.0,
    outerRx: 141.5,
    outerRz: 157.5,
    yStart: 20.4,
    yEnd: 36.2,
    rakeBlend: 0.35,
  });
  const upperStairMesh = new THREE.Mesh(
    upperDetails.concrete,
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.08 }),
  );
  upperStairMesh.name = 'Upper_Bowl_Concrete_Aisles';
  upperGroup.add(upperStairMesh);

  const upperVomitoryMesh = new THREE.Mesh(
    upperDetails.portals,
    new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.92 }),
  );
  upperVomitoryMesh.name = 'Upper_Bowl_Vomitories';
  upperGroup.add(upperVomitoryMesh);

  const upperSeats = generateTierSeatInstances({
    tier: 'UPPER',
    innerRx: 110.5,
    innerRz: 123.1,
    outerRx: 140.4,
    outerRz: 156.3,
    yStart: 20.4,
    yEnd: 36.2,
    rows: 17,
    rakeBlend: 0.35,
  });
  upperGroup.add(upperSeats.mesh);

  // ---------------------------------------------------------------------------
  // 4. Hospitality_And_Facade (Corporate Boxes, Podium, North Ramp, West Pavilion, 42 Y-Columns & Pipe Piers)
  // ---------------------------------------------------------------------------
  const facadeGroup = new THREE.Group();
  facadeGroup.name = 'Hospitality_And_Facade';
  root.add(facadeGroup);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.84,
    metalness: 0.12,
  });

  // Recessed glazed corporate hospitality arcade (76 corporate boxes visual rhythm)
  const glassFacadeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.18,
    metalness: 0.82,
  });
  const clubFascia = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 104.2, rz: 116.7, y: 15.6 },
      { rx: 111.0, rz: 123.5, y: 15.6 },
      { rx: 111.0, rz: 123.5, y: 20.4 },
      { rx: 104.2, rz: 116.7, y: 20.4 },
      { rx: 104.2, rz: 116.7, y: 15.6 },
    ]),
    glassFacadeMat,
  );
  clubFascia.name = 'MidTier_Club_Fascia';
  facadeGroup.add(clubFascia);

  // 76 architectural mullions + continuous slab ledges framing corporate box bays
  const mullionParts: THREE.BufferGeometry[] = [];
  for (let m = 0; m < 76; m++) {
    const theta = (m / 76) * Math.PI * 2;
    const [mx, , mz] = ovalPt(104.0, 116.5, theta, 18.0);
    const yaw = Math.atan2(-mx, -mz);
    mullionParts.push(makeBoxAt([0.28, 3.6, 0.5], [mx, 18.0, mz], yaw));
  }
  const mullionRingMesh = new THREE.Mesh(
    safeMergeGeometries(mullionParts),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.55 }),
  );
  mullionRingMesh.name = 'Corporate_Box_Mullions_76';
  facadeGroup.add(mullionRingMesh);

  // Mid-tier perimeter LED display ribbon (balanced brightness, zero excessive bloom)
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const ledRibbon = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 103.6, rz: 116.1, y: 15.8 },
      { rx: 103.9, rz: 116.4, y: 15.8 },
      { rx: 103.9, rz: 116.4, y: 16.9 },
      { rx: 103.6, rz: 116.1, y: 16.9 },
    ]),
    ribbonMat,
  );
  ledRibbon.name = 'MidTier_LED_Ribbon';
  facadeGroup.add(ledRibbon);

  // Sculpted Multi-Tiered West Pavilion & GCA Clubhouse (-X flank)
  const westPavilionParts: THREE.BufferGeometry[] = [];
  for (let level = 0; level < 3; level++) {
    const yLvl = 17.5 + level * 5.6;
    const widthArc = 11 + level;
    for (let s = -widthArc; s <= widthArc; s += 2) {
      const deg = 180 + s * 2.1;
      const theta = (deg * Math.PI) / 180;
      const [px, , pz] = ovalPt(132.0 + level * 2.2, 146.0 + level * 2.2, theta, yLvl);
      const yaw = Math.atan2(-px, -pz);
      // Glazed suite module + overhanging horizontal sunshade deck
      westPavilionParts.push(makeBoxAt([9.0, 4.2, 10.5], [px, yLvl, pz], yaw));
      westPavilionParts.push(makeBoxAt([9.4, 0.5, 13.0], [px, yLvl + 2.35, pz], yaw));
    }
  }
  const westPavilion = new THREE.Mesh(
    safeMergeGeometries(westPavilionParts),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0f172a,
      emissiveIntensity: 0.2,
      roughness: 0.25,
      metalness: 0.72,
    }),
  );
  westPavilion.name = 'West_Pavilion_Clubhouse';
  facadeGroup.add(westPavilion);

  // Elevated 360-degree Podium Deck (~11.0m concourse separating pedestrian & vehicle levels)
  const podiumMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 118.0, rz: 130.0, y: 0.0 },
      { rx: 156.5, rz: 171.5, y: 0.0 },
      { rx: 156.5, rz: 171.5, y: 11.0 },
      { rx: 155.0, rz: 170.0, y: 11.8 },
      { rx: 153.5, rz: 168.5, y: 11.0 },
      { rx: 118.0, rz: 130.0, y: 11.0 },
      { rx: 118.0, rz: 130.0, y: 0.0 },
    ]),
    new THREE.MeshStandardMaterial({
      color: 0x526072,
      roughness: 0.84,
      metalness: 0.08,
    }),
  );
  podiumMesh.name = 'Elevated_Podium_Deck';
  facadeGroup.add(podiumMesh);

  // Continuous outer concourse facade drum behind the 42 Y-columns (eliminates inter-sector exterior slits)
  const outerDrumMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 141.0, rz: 156.5, y: 11.0 },
      { rx: 143.2, rz: 158.7, y: 11.0 },
      { rx: 143.2, rz: 158.7, y: 35.6 },
      { rx: 141.0, rz: 156.5, y: 35.6 },
      { rx: 141.0, rz: 156.5, y: 11.0 },
    ]),
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.22,
    }),
  );
  outerDrumMesh.name = 'Exterior_Concourse_Facade_Drum';
  facadeGroup.add(outerDrumMesh);

  // Grounded circular site plaza plinth framing the podium and North pedestrian arrival ramp
  const sitePlazaMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 118.0, rz: 130.0, y: -0.25 },
      { rx: 196.0, rz: 245.0, y: -0.25 },
      { rx: 196.0, rz: 245.0, y: -0.04 },
      { rx: 118.0, rz: 130.0, y: -0.04 },
    ]),
    new THREE.MeshStandardMaterial({
      color: 0x1a2433,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  sitePlazaMesh.name = 'Exterior_Site_Plaza_Base';
  facadeGroup.add(sitePlazaMesh);

  // Ceremonial North Pedestrian Approach Ramp (-Z) + Side Parapet Walls descending 11m -> 0m
  const rampParts: THREE.BufferGeometry[] = [
    makeBoxAt([56, 1.4, 62], [0, 5.4, -198], 0, 0.178),
    makeBoxAt([1.6, 2.2, 62], [-27.8, 6.2, -198], 0, 0.178),
    makeBoxAt([1.6, 2.2, 62], [27.8, 6.2, -198], 0, 0.178),
    makeBoxAt([2.2, 1.8, 62], [0, 5.9, -198], 0, 0.178),
  ];
  const rampMesh = new THREE.Mesh(safeMergeGeometries(rampParts), concreteMat);
  rampMesh.name = 'North_Approach_Ramp';
  facadeGroup.add(rampMesh);

  // Merged 42 structural Precast Y-Columns + Under-Podium Colonade Piers
  const yColParts: THREE.BufferGeometry[] = [];
  const pipePierParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 42; i++) {
    const theta = (i / 42) * Math.PI * 2;
    const [bx, , bz] = ovalPt(148.0, 163.0, theta, 0.0);
    const [mx, , mz] = ovalPt(147.0, 162.0, theta, 14.8);
    const [ix, , iz] = ovalPt(141.0, 156.5, theta, 36.0);
    const [ox, , oz] = ovalPt(151.0, 166.0, theta, 37.8);

    const base = new THREE.Vector3(bx, 0.0, bz);
    const fork = new THREE.Vector3(mx, 14.8, mz);
    const innerTop = new THREE.Vector3(ix, 36.0, iz);
    const outerTop = new THREE.Vector3(ox, 37.8, oz);

    // Precast Concrete Y-column supporting the upper concrete seating bowl
    yColParts.push(makeTransformedBeam(base, fork, 1.05, 1.25, 6));
    yColParts.push(makeTransformedBeam(fork, innerTop, 0.72, 0.9, 6));
    yColParts.push(makeTransformedBeam(fork, outerTop, 0.72, 0.9, 6));

    // Decoupled outer inclined structural steel V-pipe piers carrying the Walter P Moore perimeter truss
    const thetaLeft = ((i - 0.35) / 42) * Math.PI * 2;
    const thetaRight = ((i + 0.35) / 42) * Math.PI * 2;
    const [plx, , plz] = ovalPt(156.0, 171.0, thetaLeft, 10.8);
    const [prx, , prz] = ovalPt(156.0, 171.0, thetaRight, 10.8);
    const [ptx, , ptz] = ovalPt(150.5, 165.5, theta, 40.4);
    pipePierParts.push(
      makeTransformedBeam(new THREE.Vector3(plx, 10.8, plz), new THREE.Vector3(ptx, 40.4, ptz), 0.45, 0.55, 6),
      makeTransformedBeam(new THREE.Vector3(prx, 10.8, prz), new THREE.Vector3(ptx, 40.4, ptz), 0.45, 0.55, 6),
    );
  }
  const yColsMesh = new THREE.Mesh(
    safeMergeGeometries(yColParts),
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.76,
      metalness: 0.12,
    }),
  );
  yColsMesh.name = 'Exterior_YColumns_42Bays';
  facadeGroup.add(yColsMesh);

  const outerPipePiersMesh = new THREE.Mesh(
    safeMergeGeometries(pipePierParts),
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.38,
      metalness: 0.65,
    }),
  );
  outerPipePiersMesh.name = 'Exterior_Roof_PipePiers_42Bays';
  facadeGroup.add(outerPipePiersMesh);

  // ---------------------------------------------------------------------------
  // 5. Roof_Canopy (30m hypar PTFE membrane + bi-chord planar truss + cables + LED ring)
  // ---------------------------------------------------------------------------
  const roofGroup = new THREE.Group();
  roofGroup.name = 'Roof_Canopy';
  root.add(roofGroup);

  const ptfeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: 0x334155,
    emissiveIntensity: 0.45,
    roughness: 0.34,
    metalness: 0.04,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const canopyMesh = new THREE.Mesh(buildScallopedPtfeCanopyGeometry(42, 4), ptfeMat);
  canopyMesh.name = 'PTFE_Tensile_Membrane_Canopy';
  roofGroup.add(canopyMesh);

  const steelTrussMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.38,
    metalness: 0.68,
  });

  // Bi-chord planar perimeter compression/tension ring truss (~10m structural width & web struts)
  const trussParts: THREE.BufferGeometry[] = [];
  trussParts.push(
    buildClosedOvalProfileGeometry(84, [
      { rx: 147.0, rz: 162.0, y: 40.4 },
      { rx: 148.2, rz: 163.2, y: 40.4 },
      { rx: 148.2, rz: 163.2, y: 43.2 },
      { rx: 147.0, rz: 162.0, y: 43.2 },
      { rx: 147.0, rz: 162.0, y: 40.4 },
    ]),
    buildClosedOvalProfileGeometry(84, [
      { rx: 152.5, rz: 167.5, y: 39.8 },
      { rx: 153.7, rz: 168.7, y: 39.8 },
      { rx: 153.7, rz: 168.7, y: 41.2 },
      { rx: 152.5, rz: 167.5, y: 41.2 },
      { rx: 152.5, rz: 167.5, y: 39.8 },
    ]),
  );
  for (let i = 0; i < 42; i++) {
    const th0 = (i / 42) * Math.PI * 2;
    const thMid = ((i + 0.5) / 42) * Math.PI * 2;
    const [ix, , iz] = ovalPt(147.6, 162.6, th0, 42.6);
    const [ox, , oz] = ovalPt(153.1, 168.1, th0, 40.5);
    const [mx, , mz] = ovalPt(153.1, 168.1, thMid, 40.5);
    trussParts.push(
      makeTransformedBeam(new THREE.Vector3(ix, 42.6, iz), new THREE.Vector3(ox, 40.5, oz), 0.28, 0.28, 5),
      makeTransformedBeam(new THREE.Vector3(ix, 42.6, iz), new THREE.Vector3(mx, 40.5, mz), 0.22, 0.22, 5),
    );
  }
  const outerTrussRing = new THREE.Mesh(safeMergeGeometries(trussParts), steelTrussMat);
  outerTrussRing.name = 'Roof_Outer_Truss_Ring';
  roofGroup.add(outerTrussRing);

  // Inner tension cable collar around the open "eye"
  const innerTensionRing = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 103.0, rz: 116.0, y: 37.3 },
      { rx: 103.8, rz: 116.8, y: 37.3 },
      { rx: 103.8, rz: 116.8, y: 37.9 },
      { rx: 103.0, rz: 116.0, y: 37.9 },
      { rx: 103.0, rz: 116.0, y: 37.3 },
    ]),
    steelTrussMat,
  );
  innerTensionRing.name = 'Roof_Inner_Tension_Ring';
  roofGroup.add(innerTensionRing);

  // 42 Radial Steel Ridge Arms + Underside Radial Tension Tie Cables + Secondary Purlin Rings
  const radialRibParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 42; i++) {
    const theta = (i / 42) * Math.PI * 2;
    const [ix, , iz] = ovalPt(103.5, 116.5, theta, 37.6);
    const [oxTop, , ozTop] = ovalPt(147.6, 162.6, theta, 42.8);
    const [oxBot, , ozBot] = ovalPt(147.6, 162.6, theta, 40.4);
    radialRibParts.push(
      makeTransformedBeam(new THREE.Vector3(ix, 37.6, iz), new THREE.Vector3(oxTop, 42.8, ozTop), 0.3, 0.34, 5),
      makeTransformedBeam(new THREE.Vector3(ix, 37.4, iz), new THREE.Vector3(oxBot, 40.4, ozBot), 0.16, 0.18, 5),
    );
  }
  // Mid-span circumferential tension cable ring for roof underside realism
  radialRibParts.push(
    buildClosedOvalProfileGeometry(84, [
      { rx: 124.8, rz: 138.8, y: 38.8 },
      { rx: 125.2, rz: 139.2, y: 38.8 },
      { rx: 125.2, rz: 139.2, y: 39.2 },
      { rx: 124.8, rz: 138.8, y: 39.2 },
      { rx: 124.8, rz: 138.8, y: 38.8 },
    ]),
  );
  const radialRibsMesh = new THREE.Mesh(safeMergeGeometries(radialRibParts), steelTrussMat);
  radialRibsMesh.name = 'Roof_Radial_Ribs_42';
  roofGroup.add(radialRibsMesh);

  // Integrated Inner-Rim LED Floodlight Clusters (42 bay pods + continuous luminaire bar)
  const ledPodParts: THREE.BufferGeometry[] = [
    buildClosedOvalProfileGeometry(84, [
      { rx: 102.9, rz: 115.9, y: 36.9 },
      { rx: 103.7, rz: 116.7, y: 36.9 },
      { rx: 103.7, rz: 116.7, y: 37.3 },
      { rx: 102.9, rz: 115.9, y: 37.3 },
    ]),
  ];
  for (let i = 0; i < 42; i++) {
    const theta = (i / 42) * Math.PI * 2;
    const [lx, , lz] = ovalPt(103.2, 116.2, theta, 36.9);
    const yaw = Math.atan2(-lx, -lz);
    ledPodParts.push(makeBoxAt([2.8, 0.65, 1.1], [lx, 36.9, lz], yaw, 0.35));
  }
  const ledHaloMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.95,
    roughness: 0.22,
  });
  const ledHaloMesh = new THREE.Mesh(safeMergeGeometries(ledPodParts), ledHaloMat);
  ledHaloMesh.name = 'Roof_Inner_LED_Lighting_Ring';
  roofGroup.add(ledHaloMesh);

  return {
    root,
    seatInstanceStats: {
      lower: lowerSeats.count,
      upper: upperSeats.count,
      total: lowerSeats.count + upperSeats.count,
    },
  };
}

async function main() {
  const { root, seatInstanceStats } = buildNmsEstimatedScene();
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolveGlb, rejectGlb) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolveGlb(result);
        } else {
          rejectGlb(new Error('Expected binary ArrayBuffer from GLTFExporter'));
        }
      },
      (err) => rejectGlb(err),
      { binary: true },
    );
  });

  const outGlbPath = resolve(process.cwd(), 'public/models/nms-ahm-estimated-v1.glb');
  mkdirSync(dirname(outGlbPath), { recursive: true });
  const nodeBuf = Buffer.from(glbBuffer);
  writeFileSync(outGlbPath, nodeBuf);

  const sha256 = createHash('sha256').update(nodeBuf).digest('hex');

  let meshCount = 0;
  let triangleCount = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshCount += 1;
      const geo = obj.geometry;
      triangleCount += geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
    }
  });

  const metadata = {
    stadiumCode: 'NMS-AHM',
    stadiumName: 'Narendra Modi Stadium',
    modelName: 'Narendra Modi Stadium — Approximate Visual Reference',
    modelVersion: '2.0.0-estimated',
    assetPath: '/models/nms-ahm-estimated-v1.glb',
    assetFormat: 'GLB',
    provenanceStatus: 'ESTIMATED',
    referenceOnly: true,
    verifiedOperationalDigitalTwin: false,
    coordinateFrame: 'THREE_JS_Y_UP',
    localOriginFrame: 'SRID_0_LOCAL',
    coordinateUnits: 'METERS',
    checksumSha256: sha256,
    fileSizeBytes: nodeBuf.byteLength,
    meshCount,
    triangleCount: Math.round(triangleCount),
    instancedSeatUnits: seatInstanceStats,
    bounds: {
      min: { x: Number(box.min.x.toFixed(2)), y: Number(box.min.y.toFixed(2)), z: Number(box.min.z.toFixed(2)) },
      max: { x: Number(box.max.x.toFixed(2)), y: Number(box.max.y.toFixed(2)), z: Number(box.max.z.toFixed(2)) },
      size: { x: Number(size.x.toFixed(2)), y: Number(size.y.toFixed(2)), z: Number(size.z.toFixed(2)) },
    },
    layerGroups: {
      groundAndPitch: 'Ground_And_Pitch',
      lowerTier: 'Lower_Tier_Bowl',
      upperTier: 'Upper_Tier_Bowl',
      hospitalityAndFacade: 'Hospitality_And_Facade',
      roofCanopy: 'Roof_Canopy',
    },
    sectors: SECTOR_SPECS.map((s) => ({
      code: s.code,
      label: s.label,
      angleCenterDeg: s.angleCenterDeg,
      lowerMeshName: `BLOCK_LOWER_${s.code}`,
      upperMeshName: `BLOCK_UPPER_${s.code}`,
      estimatedStandNote: s.estimatedStandNote,
      provenanceStatus: 'ESTIMATED',
    })),
    limitations: [
      'Visually reconstructed from Populous, Walter P Moore, and Wikimedia Commons public references; NOT surveyed CAD, BIM, or LiDAR.',
      'Instanced seat rows and vomitory tunnels represent visual density patterns and must never be treated as actual seat counts, bookable inventory, or turnstile coordinates.',
      'Must never be promoted automatically to VERIFIED or PUBLISHED without authoritative engineering verification.',
    ],
  };

  const outManifestPath = resolve(
    process.cwd(),
    'public/models/nms-ahm-estimated-v1.manifest.json',
  );
  writeFileSync(outManifestPath, `${JSON.stringify(metadata, null, 2)}\n`);

  console.log(
    JSON.stringify(
      {
        status: 'generated',
        glbPath: 'public/models/nms-ahm-estimated-v1.glb',
        manifestPath: 'public/models/nms-ahm-estimated-v1.manifest.json',
        modelVersion: metadata.modelVersion,
        fileSizeBytes: nodeBuf.byteLength,
        checksumSha256: sha256,
        meshCount,
        triangleCount: Math.round(triangleCount),
        instancedSeatUnits: seatInstanceStats,
        size: metadata.bounds.size,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Failed to generate NMS estimated GLB:', err);
  process.exit(1);
});
