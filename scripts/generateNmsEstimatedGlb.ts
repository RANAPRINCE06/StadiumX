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
 *  0 deg = +X (East), -90 deg = -Z (North / Pavilion End), +90 deg = +Z (South), 180 deg = -X (West).
 * Colors reflect visual inspection of NMS-AHM (saffron/orange, royal blue, and ochre yellow tiers).
 */
const SECTOR_SPECS: readonly SectorSpec[] = [
  { code: 'N', label: 'North End (Estimated Sector)', angleCenterDeg: -90, lowerColorHex: 0x1d4ed8, upperColorHex: 0xe8631a, estimatedStandNote: 'North plaza arrival & reliance-side visual zone' },
  { code: 'NNE', label: 'North-Northeast Sector (Estimated)', angleCenterDeg: -60, lowerColorHex: 0xe8631a, upperColorHex: 0x1d4ed8, estimatedStandNote: 'Estimated northeast bowl curve' },
  { code: 'ENE', label: 'East-Northeast Sector (Estimated)', angleCenterDeg: -30, lowerColorHex: 0xeab308, upperColorHex: 0xe8631a, estimatedStandNote: 'Estimated east curve transition' },
  { code: 'E', label: 'East Stand (Estimated Sector)', angleCenterDeg: 0, lowerColorHex: 0x1d4ed8, upperColorHex: 0xeab308, estimatedStandNote: 'Square-of-wicket East viewing arc' },
  { code: 'ESE', label: 'East-Southeast Sector (Estimated)', angleCenterDeg: 30, lowerColorHex: 0xe8631a, upperColorHex: 0x1d4ed8, estimatedStandNote: 'Estimated southeast bowl curve' },
  { code: 'SSE', label: 'South-Southeast Sector (Estimated)', angleCenterDeg: 60, lowerColorHex: 0xeab308, upperColorHex: 0xe8631a, estimatedStandNote: 'Estimated south curve transition' },
  { code: 'S', label: 'South End (Estimated Sector)', angleCenterDeg: 90, lowerColorHex: 0x1d4ed8, upperColorHex: 0xe8631a, estimatedStandNote: 'Straight South boundary visual zone' },
  { code: 'SSW', label: 'South-Southwest Sector (Estimated)', angleCenterDeg: 120, lowerColorHex: 0xe8631a, upperColorHex: 0x1d4ed8, estimatedStandNote: 'Estimated southwest bowl curve' },
  { code: 'WSW', label: 'West-Southwest Sector (Estimated)', angleCenterDeg: 150, lowerColorHex: 0xeab308, upperColorHex: 0xe8631a, estimatedStandNote: 'Estimated west-south pavilion flank' },
  { code: 'W', label: 'West Clubhouse Flank (Estimated)', angleCenterDeg: 180, lowerColorHex: 0x1d4ed8, upperColorHex: 0x1e3a8a, estimatedStandNote: 'Clubhouse & corporate box pavilion alignment' },
  { code: 'WNW', label: 'West-Northwest Sector (Estimated)', angleCenterDeg: 210, lowerColorHex: 0xe8631a, upperColorHex: 0xeab308, estimatedStandNote: 'Estimated west-north pavilion flank' },
  { code: 'NNW', label: 'North-Northwest Sector (Estimated)', angleCenterDeg: 240, lowerColorHex: 0xeab308, upperColorHex: 0x1d4ed8, estimatedStandNote: 'Estimated northwest bowl curve' },
];

function ovalPt(rx: number, rz: number, rad: number, y: number): [number, number, number] {
  return [rx * Math.cos(rad), y, rz * Math.sin(rad)];
}

/**
 * Creates a clean terraced stadium bowl wedge geometry between `startDeg` and `endDeg`
 * using stepped radial profile rings so all 132,000-capacity tiers render in just 24 draw calls.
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
  } = params;

  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;

  // Profile cross-section: stepped tread + riser along normalized t in [0..1]
  const profile: Array<{ t: number; y: number }> = [];
  profile.push({ t: 0, y: yStart - 0.6 });
  for (let s = 0; s < steps; s++) {
    const t0 = s / steps;
    const t1 = (s + 1) / steps;
    const y0 = yStart + (yEnd - yStart) * t0;
    const y1 = yStart + (yEnd - yStart) * t1;
    profile.push({ t: t0, y: y0 });
    profile.push({ t: t1, y: y0 });
    profile.push({ t: t1, y: y1 });
  }
  profile.push({ t: 1, y: yStart - 0.8 });

  const positions: number[] = [];
  const indices: number[] = [];
  const ringLen = profile.length;

  for (let a = 0; a <= arcSegments; a++) {
    const u = a / arcSegments;
    const theta = startRad + (endRad - startRad) * u;
    for (let p = 0; p < ringLen; p++) {
      const { t, y } = profile[p];
      const rx = innerRx + (outerRx - innerRx) * t;
      const rz = innerRz + (outerRz - innerRz) * t;
      const [x, py, z] = ovalPt(rx, rz, theta, y);
      positions.push(x, py, z);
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth closed elliptical ring lofted across a radial cross-section profile.
 */
function buildClosedOvalProfileGeometry(
  arcSegments: number,
  profile: ReadonlyArray<{ rx: number; rz: number; y: number; ridgeDeltaY?: number }>,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const ringLen = profile.length;

  for (let a = 0; a <= arcSegments; a++) {
    const theta = (a / arcSegments) * Math.PI * 2;
    const isScallopMid = a % 2 === 1;
    for (let p = 0; p < ringLen; p++) {
      const pt = profile[p];
      const y = pt.y + (isScallopMid && pt.ridgeDeltaY ? pt.ridgeDeltaY : 0);
      const [x, py, z] = ovalPt(pt.rx, pt.rz, theta, y);
      positions.push(x, py, z);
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeTransformedBeam(
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  radialSegs = 6,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);

  const cyl = new THREE.CylinderGeometry(radius, radius * 1.05, len, radialSegs, 1);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize(),
  );
  const matrix = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  cyl.applyMatrix4(matrix);
  return cyl;
}

function buildOvalDiscGeometry(rx: number, rz: number, y: number, segments = 64): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  const geo = new THREE.ShapeGeometry(shape, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildNmsEstimatedScene(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'NMS_AHM_ESTIMATED_ROOT';
  root.userData = {
    stadiumCode: 'NMS-AHM',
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
    color: 0x267a32,
    roughness: 0.88,
    metalness: 0.02,
  });
  const turfMesh = new THREE.Mesh(buildOvalDiscGeometry(70, 80, 0, 72), turfMat);
  turfMesh.name = 'Turf_Outfield_Oval';
  groundGroup.add(turfMesh);

  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.9,
    metalness: 0.08,
  });
  const apronMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(72, [
      { rx: 69.5, rz: 79.5, y: -0.05 },
      { rx: 75.0, rz: 85.0, y: -0.05 },
      { rx: 75.5, rz: 85.5, y: 1.8 },
      { rx: 74.5, rz: 84.5, y: 1.8 },
      { rx: 74.0, rz: 84.0, y: -0.05 },
    ]),
    apronMat,
  );
  apronMesh.name = 'Boundary_Skirt_Apron';
  groundGroup.add(apronMesh);

  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x94a3b8,
    emissiveIntensity: 0.15,
    roughness: 0.6,
  });
  const innerCircleMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(64, [
      { rx: 27.15, rz: 36.15, y: 0.04 },
      { rx: 27.65, rz: 36.65, y: 0.04 },
      { rx: 27.65, rz: 36.65, y: 0.08 },
      { rx: 27.15, rz: 36.15, y: 0.08 },
    ]),
    lineMat,
  );
  innerCircleMesh.name = 'Inner_30Yard_Circle';
  groundGroup.add(innerCircleMesh);

  const pitchTableMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    roughness: 0.92,
    metalness: 0.02,
  });
  const pitchSquare = new THREE.Mesh(new THREE.BoxGeometry(28, 0.06, 22.5), pitchTableMat);
  pitchSquare.position.set(0, 0.03, 0);
  pitchSquare.name = 'Central_Pitch_Square';
  groundGroup.add(pitchSquare);

  const activeStripMat = new THREE.MeshStandardMaterial({
    color: 0xd9c298,
    roughness: 0.88,
  });
  const activeStrip = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.08, 20.12), activeStripMat);
  activeStrip.position.set(0, 0.045, 0);
  activeStrip.name = 'Active_Wicket_Strip';
  groundGroup.add(activeStrip);

  // ---------------------------------------------------------------------------
  // 2. Lower_Tier_Bowl (12 selectable blocks)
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
      outerRx: 103.5,
      outerRz: 115.0,
      yStart: 2.0,
      yEnd: 15.0,
      steps: 12,
      arcSegments: 6,
    });
    const mat = new THREE.MeshStandardMaterial({
      color: sector.lowerColorHex,
      roughness: 0.65,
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

  // ---------------------------------------------------------------------------
  // 3. Upper_Tier_Bowl (12 selectable blocks)
  // ---------------------------------------------------------------------------
  const upperGroup = new THREE.Group();
  upperGroup.name = 'Upper_Tier_Bowl';
  root.add(upperGroup);

  for (const sector of SECTOR_SPECS) {
    const geo = buildTerracedBowlSectorGeometry({
      startDeg: sector.angleCenterDeg - 14.3,
      endDeg: sector.angleCenterDeg + 14.3,
      innerRx: 110.0,
      innerRz: 122.0,
      outerRx: 138.0,
      outerRz: 152.0,
      yStart: 19.0,
      yEnd: 33.5,
      steps: 15,
      arcSegments: 6,
    });
    const mat = new THREE.MeshStandardMaterial({
      color: sector.upperColorHex,
      roughness: 0.62,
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

  // ---------------------------------------------------------------------------
  // 4. Hospitality_And_Facade (Mid-tier fascia, West Pavilion, Podium, N Ramp, 42 Y-Columns)
  // ---------------------------------------------------------------------------
  const facadeGroup = new THREE.Group();
  facadeGroup.name = 'Hospitality_And_Facade';
  root.add(facadeGroup);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.82,
    metalness: 0.14,
  });

  const clubFascia = new THREE.Mesh(
    buildClosedOvalProfileGeometry(72, [
      { rx: 103.5, rz: 115.0, y: 15.0 },
      { rx: 110.5, rz: 122.5, y: 15.0 },
      { rx: 110.5, rz: 122.5, y: 19.0 },
      { rx: 103.5, rz: 115.0, y: 19.0 },
      { rx: 103.5, rz: 115.0, y: 15.0 },
    ]),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.55,
    }),
  );
  clubFascia.name = 'MidTier_Club_Fascia';
  facadeGroup.add(clubFascia);

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const ledRibbon = new THREE.Mesh(
    buildClosedOvalProfileGeometry(72, [
      { rx: 103.1, rz: 114.6, y: 15.6 },
      { rx: 103.4, rz: 114.9, y: 15.6 },
      { rx: 103.4, rz: 114.9, y: 16.9 },
      { rx: 103.1, rz: 114.6, y: 16.9 },
    ]),
    ribbonMat,
  );
  ledRibbon.name = 'MidTier_LED_Ribbon';
  facadeGroup.add(ledRibbon);

  // West Pavilion & GCA Clubhouse glazed block (-X side)
  const pavilionMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.65,
  });
  const westPavilion = new THREE.Mesh(new THREE.BoxGeometry(24, 18, 56), pavilionMat);
  westPavilion.position.set(-124, 24, 0);
  westPavilion.name = 'West_Pavilion_Clubhouse';
  facadeGroup.add(westPavilion);

  // Elevated 360-degree Podium Deck (~10.5m concourse ring)
  const podiumMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(72, [
      { rx: 116.0, rz: 128.0, y: 0.0 },
      { rx: 148.0, rz: 162.0, y: 0.0 },
      { rx: 148.0, rz: 162.0, y: 10.5 },
      { rx: 116.0, rz: 128.0, y: 10.5 },
      { rx: 116.0, rz: 128.0, y: 0.0 },
    ]),
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  podiumMesh.name = 'Elevated_Podium_Deck';
  facadeGroup.add(podiumMesh);

  // Grand North Pedestrian Approach Ramp (-Z) descending 10.5m -> 0m
  const rampGeo = new THREE.BoxGeometry(58, 1.4, 56);
  rampGeo.rotateX(0.185);
  const rampMesh = new THREE.Mesh(rampGeo, concreteMat);
  rampMesh.position.set(0, 5.2, -184);
  rampMesh.name = 'North_Approach_Ramp';
  facadeGroup.add(rampMesh);

  // Merged 42 structural Precast Y-Columns around outer perimeter
  const yColParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 42; i++) {
    const theta = (i / 42) * Math.PI * 2;
    const [bx, , bz] = ovalPt(144.5, 158.5, theta, 0.5);
    const [mx, , mz] = ovalPt(144.0, 158.0, theta, 15.0);
    const [ix, , iz] = ovalPt(138.0, 152.0, theta, 34.8);
    const [ox, , oz] = ovalPt(147.0, 161.0, theta, 35.2);

    const base = new THREE.Vector3(bx, 0.5, bz);
    const fork = new THREE.Vector3(mx, 15.0, mz);
    const innerTop = new THREE.Vector3(ix, 34.8, iz);
    const outerTop = new THREE.Vector3(ox, 35.2, oz);

    yColParts.push(makeTransformedBeam(base, fork, 0.85, 6));
    yColParts.push(makeTransformedBeam(fork, innerTop, 0.65, 6));
    yColParts.push(makeTransformedBeam(fork, outerTop, 0.65, 6));
  }
  const mergedYCols = mergeGeometries(yColParts, false);
  const yColsMesh = new THREE.Mesh(
    mergedYCols,
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.72,
      metalness: 0.18,
    }),
  );
  yColsMesh.name = 'Exterior_YColumns_42Bays';
  facadeGroup.add(yColsMesh);

  // ---------------------------------------------------------------------------
  // 5. Roof_Canopy (30m cantilevered scalloped PTFE membrane + truss + LED rim)
  // ---------------------------------------------------------------------------
  const roofGroup = new THREE.Group();
  roofGroup.name = 'Roof_Canopy';
  root.add(roofGroup);

  const ptfeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.08,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  // 84 segments => 42 radial bay peaks + 42 mid-bay scalloped cable ridges
  const canopyMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 105.0, rz: 118.0, y: 35.8, ridgeDeltaY: -0.45 },
      { rx: 126.0, rz: 139.0, y: 38.6, ridgeDeltaY: -0.9 },
      { rx: 145.5, rz: 159.5, y: 40.4, ridgeDeltaY: -0.25 },
      { rx: 145.5, rz: 159.5, y: 39.7, ridgeDeltaY: -0.25 },
      { rx: 105.0, rz: 118.0, y: 35.3, ridgeDeltaY: -0.45 },
    ]),
    ptfeMat,
  );
  canopyMesh.name = 'PTFE_Tensile_Membrane_Canopy';
  roofGroup.add(canopyMesh);

  const steelTrussMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.4,
    metalness: 0.65,
  });
  const outerTrussRing = new THREE.Mesh(
    buildClosedOvalProfileGeometry(84, [
      { rx: 144.8, rz: 158.8, y: 38.4 },
      { rx: 147.2, rz: 161.2, y: 38.4 },
      { rx: 147.2, rz: 161.2, y: 40.8 },
      { rx: 144.8, rz: 158.8, y: 40.8 },
    ]),
    steelTrussMat,
  );
  outerTrussRing.name = 'Roof_Outer_Truss_Ring';
  roofGroup.add(outerTrussRing);

  const radialRibParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 42; i++) {
    const theta = (i / 42) * Math.PI * 2;
    const [ix, , iz] = ovalPt(105.0, 118.0, theta, 35.6);
    const [ox, , oz] = ovalPt(145.5, 159.5, theta, 40.3);
    radialRibParts.push(
      makeTransformedBeam(
        new THREE.Vector3(ix, 35.6, iz),
        new THREE.Vector3(ox, 40.3, oz),
        0.32,
        5,
      ),
    );
  }
  const radialRibsMesh = new THREE.Mesh(mergeGeometries(radialRibParts, false), steelTrussMat);
  radialRibsMesh.name = 'Roof_Radial_Ribs_42';
  roofGroup.add(radialRibsMesh);

  const ledHaloMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const ledHaloMesh = new THREE.Mesh(
    buildClosedOvalProfileGeometry(72, [
      { rx: 104.2, rz: 117.2, y: 34.9 },
      { rx: 105.3, rz: 118.3, y: 34.9 },
      { rx: 105.3, rz: 118.3, y: 35.4 },
      { rx: 104.2, rz: 117.2, y: 35.4 },
    ]),
    ledHaloMat,
  );
  ledHaloMesh.name = 'Roof_Inner_LED_Lighting_Ring';
  roofGroup.add(ledHaloMesh);

  return root;
}

async function main() {
  const root = buildNmsEstimatedScene();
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
    modelVersion: '1.0.0-estimated',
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
      'Visually reconstructed from public architectural & photographic references; NOT surveyed CAD, BIM, or LiDAR.',
      'Individual seat counts, exact row steps, turnstile gate coordinates, and interior vomitory geometry are not represented.',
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
        fileSizeBytes: nodeBuf.byteLength,
        checksumSha256: sha256,
        meshCount,
        triangleCount: Math.round(triangleCount),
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
