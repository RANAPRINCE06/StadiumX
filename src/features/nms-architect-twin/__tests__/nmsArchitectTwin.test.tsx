import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import NmsArchitectTwinViewer from '../components/NmsArchitectTwinViewer';
import { buildEllipticalPodiumSlabGeometry } from '../components/PodiumAndCampus';
import {
  buildSeatRiserBracketGeometry,
  buildSpectatorChairShellGeometry,
  buildVipClubReclinerPrototype,
} from '../components/SeatingBowl';
import {
  DEFAULT_NMS_LAYER_VISIBILITY,
  LIGHTING_PRESET_CONFIG,
  NMS_ARCHITECTURAL_SPEC,
  NMS_ARCHITECTURAL_ZONES,
  NMS_CAMERA_PRESETS,
  NMS_STAND_SECTORS,
  resolveNmsSeatColorHex,
} from '../nmsArchitectData';
import {
  getLodBadgeLabel,
  NMS_LOD_THRESHOLDS,
  resolveLodFromDistance,
} from '../utils/lodUtils';
import {
  buildSeatSpatialIndex,
  clampSpectatorHeadLookOffset,
  computeSpectatorCameraFromSeat,
  generateNmsSeatCatalog,
  NMS_QUADRANT_IDS,
  partitionSeatCatalogByQuadrant,
  pickNmsSeatByInstanceId,
  raycastQuadrantSeatsAccelerated,
} from '../utils/seatSelectionUtils';

describe('Narendra Modi Stadium Architectural 3D Digital Twin (v2)', () => {
  it('preserves original v1 GLB model and verified backup archive unchanged', () => {
    const verificationPath = resolve(
      process.cwd(),
      'backups/nms-existing-model-v1-archive/BACKUP_VERIFICATION.json',
    );
    expect(existsSync(verificationPath)).toBe(true);

    const raw = readFileSync(verificationPath, 'utf8').replace(/^\uFEFF/, '');
    const records = JSON.parse(raw) as Array<{
      source: string;
      backup: string;
      bytes: number;
      sha256: string;
      verifiedMatch: boolean;
    }>;

    expect(records.length).toBeGreaterThanOrEqual(4);
    for (const rec of records) {
      const sourcePath = resolve(process.cwd(), rec.source);
      const backupPath = resolve(process.cwd(), rec.backup);
      expect(existsSync(sourcePath)).toBe(true);
      expect(existsSync(backupPath)).toBe(true);
      const liveHash = createHash('sha256')
        .update(readFileSync(sourcePath))
        .digest('hex');
      const bakHash = createHash('sha256')
        .update(readFileSync(backupPath))
        .digest('hex');
      expect(liveHash).toBe(rec.sha256);
      expect(bakHash).toBe(rec.sha256);
    }
  });

  it('defines Populous / Walter P Moore architectural geometry, zero-mast LED halo, concourses, and campus specs honestly', () => {
    expect(NMS_ARCHITECTURAL_SPEC.stadiumCode).toBe('NMS-AHM');
    expect(NMS_ARCHITECTURAL_SPEC.overallProvenanceStatus).toBe('ESTIMATED');
    expect(NMS_ARCHITECTURAL_SPEC.geometry.structuralBayCount).toBe(48);
    expect(NMS_ARCHITECTURAL_SPEC.geometry.roofCanopySpanMeters).toBe(30);
    expect(DEFAULT_NMS_LAYER_VISIBILITY.concourseAndAmenities).toBe(true);
    expect(NMS_ARCHITECTURAL_ZONES.length).toBe(9);
    expect(NMS_STAND_SECTORS.length).toBe(8);

    const provClasses = new Set(
      NMS_ARCHITECTURAL_ZONES.flatMap((z) => z.details.map((d) => d.provenance)),
    );
    expect(provClasses.has('VERIFIED_FACT')).toBe(true);
    expect(provClasses.has('APPROXIMATE')).toBe(true);
    expect(provClasses.has('ESTIMATED_GEOMETRY')).toBe(true);
  });

  it('provides 15 camera perspectives covering stadium overview, ground/pitch, lower/upper tiers, concourses, vomitories, VIP lounge, roof underside, and close inspection', () => {
    expect(NMS_CAMERA_PRESETS.map((p) => p.id)).toEqual([
      'hero_aerial',
      'north_ramp',
      'top_plan',
      'interior_bowl',
      'bowler_runup',
      'pitch_inspection',
      'lower_tier_inspection',
      'upper_tier_inspection',
      'upper_spectator',
      'facade_closeup',
      'concourse_interior',
      'vomitory_entrance',
      'vip_club_interior',
      'roof_inspection',
      'seating_inspection',
    ]);
    expect(Object.keys(LIGHTING_PRESET_CONFIG)).toEqual([
      'daylight',
      'sunset',
      'night',
    ]);
  });

  it('resolves discrete 3-tier LOD with hysteresis to prevent detail flicker across camera zoom distances', () => {
    expect(resolveLodFromDistance(85)).toBe(1);
    expect(resolveLodFromDistance(200)).toBe(2);
    expect(resolveLodFromDistance(320)).toBe(3);

    // Hysteresis stays on current tier within buffer around threshold
    expect(resolveLodFromDistance(NMS_LOD_THRESHOLDS.lod1MaxDistance + 2, 1)).toBe(1);
    expect(resolveLodFromDistance(NMS_LOD_THRESHOLDS.lod1MaxDistance - 2, 2)).toBe(2);
    expect(resolveLodFromDistance(NMS_LOD_THRESHOLDS.lod2MaxDistance + 2, 2)).toBe(2);
    expect(resolveLodFromDistance(NMS_LOD_THRESHOLDS.lod2MaxDistance - 2, 3)).toBe(3);

    // Crossing beyond hysteresis buffer transitions cleanly
    expect(resolveLodFromDistance(NMS_LOD_THRESHOLDS.lod1MaxDistance + NMS_LOD_THRESHOLDS.hysteresisMeters + 1, 1)).toBe(2);
    expect(resolveLodFromDistance(NMS_LOD_THRESHOLDS.lod1MaxDistance - NMS_LOD_THRESHOLDS.hysteresisMeters - 1, 2)).toBe(1);

    expect(getLodBadgeLabel(1)).toContain('LOD 1');
    expect(getLodBadgeLabel(2)).toContain('LOD 2');
    expect(getLodBadgeLabel(3)).toContain('LOD 3');
  });

  it('generates authentic lower red-orange and upper chevron royal-blue/orange/marigold seating patterns', () => {
    const lowerColors = new Set<number>();
    const upperColors = new Set<number>();
    for (let bay = 0; bay < 12; bay++) {
      for (let row = 0; row < 20; row++) {
        lowerColors.add(resolveNmsSeatColorHex(bay, row, false, 0.5, 19));
        upperColors.add(resolveNmsSeatColorHex(bay, row, true, 0.5, 24));
      }
    }
    expect(lowerColors.has(0xe85d1a)).toBe(true);
    expect(lowerColors.has(0xe04a1b)).toBe(true);
    expect(lowerColors.has(0x1e40af)).toBe(false);

    expect(upperColors.has(0x1e40af)).toBe(true);
    expect(upperColors.has(0xe85d1a)).toBe(true);
    expect(upperColors.has(0xf59e0b)).toBe(true);
  });

  it('builds compact armless molded spectator chairs across 3 LODs with concrete-step riser brackets and distinct VIP armchairs', () => {
    const lod1 = buildSpectatorChairShellGeometry(1);
    const lod2 = buildSpectatorChairShellGeometry(2);
    const lod3 = buildSpectatorChairShellGeometry(3);
    const bracket = buildSeatRiserBracketGeometry();
    const vip = buildVipClubReclinerPrototype();

    lod1.computeBoundingBox();
    lod2.computeBoundingBox();
    lod3.computeBoundingBox();
    bracket.computeBoundingBox();
    vip.computeBoundingBox();

    const b1 = lod1.boundingBox!;
    const bb = bracket.boundingBox!;
    const bv = vip.boundingBox!;

    // Strictly ordered LOD vertex complexity
    expect(lod1.attributes.position.count).toBeGreaterThan(lod2.attributes.position.count);
    expect(lod2.attributes.position.count).toBeGreaterThan(lod3.attributes.position.count);

    // Compact stadium chair proportions (~0.48m wide, pan forward +Z, backrest reclined -Z)
    const chairWidth = b1.max.x - b1.min.x;
    const vipWidth = bv.max.x - bv.min.x;
    expect(chairWidth).toBeGreaterThan(0.42);
    expect(chairWidth).toBeLessThan(0.55);
    expect(vipWidth).toBeGreaterThan(chairWidth + 0.2);
    expect(b1.max.z).toBeGreaterThan(0.25);
    expect(b1.min.z).toBeLessThan(-0.12);

    // Riser brackets reach flush down to concrete tread (y=0)
    expect(bb.min.y).toBeCloseTo(0, 2);
    expect(bb.max.y).toBeGreaterThan(0.18);

    lod1.dispose();
    lod2.dispose();
    lod3.dispose();
    bracket.dispose();
    vip.dispose();
  });

  it('generates globally unique seat IDs and accurately maps Three.js InstancedMesh raycasts across LOD geometries', () => {
    const lowerCatalog = generateNmsSeatCatalog('LOWER');
    const upperCatalog = generateNmsSeatCatalog('UPPER');
    expect(lowerCatalog.length).toBeGreaterThan(10000);
    expect(upperCatalog.length).toBeGreaterThan(15000);

    const allIds = new Set([
      ...lowerCatalog.map((s) => s.seatId),
      ...upperCatalog.map((s) => s.seatId),
    ]);
    expect(allIds.size).toBe(lowerCatalog.length + upperCatalog.length);

    // Quadrant partitioning preserves every seat exactly once across E, S, W, N
    const lowerQuadrants = partitionSeatCatalogByQuadrant(lowerCatalog);
    const partitionedCount = NMS_QUADRANT_IDS.reduce(
      (sum, qId) => sum + lowerQuadrants[qId].length,
      0,
    );
    expect(partitionedCount).toBe(lowerCatalog.length);
    for (const qId of NMS_QUADRANT_IDS) {
      expect(lowerQuadrants[qId].length).toBeGreaterThan(2000);
    }

    // Raycast against an actual Three.js InstancedMesh populated with lowerCatalog seats across LODs
    const targetSeat = lowerCatalog[Math.floor(lowerCatalog.length / 2)];
    for (const lod of [1, 2, 3] as const) {
      const geom = buildSpectatorChairShellGeometry(lod);
      const mat = new THREE.MeshBasicMaterial();
      const mesh = new THREE.InstancedMesh(geom, mat, lowerCatalog.length);
      const dummy = new THREE.Object3D();

      for (let i = 0; i < lowerCatalog.length; i++) {
        const s = lowerCatalog[i];
        dummy.position.set(...s.worldPosition);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.updateMatrixWorld(true);

      const [sx, sy, sz] = targetSeat.worldPosition;
      const [fx, , fz] = targetSeat.forwardDirection;
      const rayOrigin = new THREE.Vector3(sx + fx * 1.4, sy + 0.42, sz + fz * 1.4);
      const rayDir = new THREE.Vector3(-fx, -0.05, -fz).normalize();
      const raycaster = new THREE.Raycaster(rayOrigin, rayDir, 0.1, 4);
      const hits = raycaster.intersectObject(mesh, false);

      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0].instanceId).toBe(targetSeat.instanceIndex);
      const picked = pickNmsSeatByInstanceId(lowerCatalog, hits[0].instanceId);
      expect(picked?.seatId).toBe(targetSeat.seatId);

      geom.dispose();
      mat.dispose();
      mesh.dispose();
    }

    // Spatial bay-bucket raycast matches exact seat instance within East quadrant
    const eastSeats = lowerQuadrants.E;
    const eastTargetIdx = Math.floor(eastSeats.length / 2);
    const eastTarget = eastSeats[eastTargetIdx];
    const proxyGeom = buildSpectatorChairShellGeometry(3);
    const matAcc = new THREE.MeshBasicMaterial();
    const proxyMesh = new THREE.Mesh(proxyGeom, matAcc);
    const instMesh = new THREE.InstancedMesh(proxyGeom, matAcc, eastSeats.length);
    const d2 = new THREE.Object3D();
    for (let i = 0; i < eastSeats.length; i++) {
      d2.position.set(...eastSeats[i].worldPosition);
      d2.rotation.set(0, eastSeats[i].rotY, 0);
      d2.updateMatrix();
      instMesh.setMatrixAt(i, d2.matrix);
    }
    instMesh.instanceMatrix.needsUpdate = true;
    instMesh.updateMatrixWorld(true);
    const spatialIdx = buildSeatSpatialIndex(eastSeats);
    const [ex, ey, ez] = eastTarget.worldPosition;
    const [efx, , efz] = eastTarget.forwardDirection;
    const accRay = new THREE.Raycaster(
      new THREE.Vector3(ex + efx * 1.4, ey + 0.42, ez + efz * 1.4),
      new THREE.Vector3(-efx, -0.05, -efz).normalize(),
      0.1,
      4,
    );
    const accHits: THREE.Intersection[] = [];
    raycastQuadrantSeatsAccelerated(instMesh, spatialIdx, proxyMesh, accRay, accHits);
    expect(accHits.length).toBeGreaterThan(0);
    expect(accHits[0].instanceId).toBe(eastTargetIdx);
    proxyGeom.dispose();
    matAcc.dispose();
    instMesh.dispose();
  });

  it('computes distinct eye-level spectator camera rigs oriented toward the pitch and clamps head-look rotation safely', () => {
    const lowerCatalog = generateNmsSeatCatalog('LOWER');
    const upperCatalog = generateNmsSeatCatalog('UPPER');

    const lowerSouthSeat =
      lowerCatalog.find((s) => s.sectionCode.startsWith('S') && s.rowNumber >= 8) ??
      lowerCatalog[0];
    const upperWestSeat =
      upperCatalog.find((s) => s.sectionCode.startsWith('W') && s.rowNumber >= 12) ??
      upperCatalog[0];

    const lowerRig = computeSpectatorCameraFromSeat(lowerSouthSeat);
    const upperRig = computeSpectatorCameraFromSeat(upperWestSeat);

    // Eye position sits ~1.20m above 0.23m seat pan = 1.43m above step tread, shifted forward along seat normal
    expect(lowerRig.eyePosition[1] - lowerSouthSeat.worldPosition[1]).toBeCloseTo(1.43, 2);
    expect(upperRig.eyePosition[1] - upperWestSeat.worldPosition[1]).toBeCloseTo(1.43, 2);

    // Initial camera sits 8cm behind eye pivot toward pitch aim, never inside backrest (-0.11m..0)
    const camToSeatBackDist =
      (lowerRig.initialCameraPosition[0] - lowerSouthSeat.worldPosition[0]) *
        lowerSouthSeat.forwardDirection[0] +
      (lowerRig.initialCameraPosition[2] - lowerSouthSeat.worldPosition[2]) *
        lowerSouthSeat.forwardDirection[2];
    expect(camToSeatBackDist).toBeGreaterThan(0.05);

    // Distinct seat locations & tiers produce meaningfully different positions and viewing elevations
    expect(Math.abs(upperRig.eyePosition[1] - lowerRig.eyePosition[1])).toBeGreaterThan(10);
    expect(
      Math.hypot(
        upperRig.eyePosition[0] - lowerRig.eyePosition[0],
        upperRig.eyePosition[2] - lowerRig.eyePosition[2],
      ),
    ).toBeGreaterThan(80);

    // Head-look offset clamping preserves 0.08m pivot radius and clamps extreme backward/upward drags
    const extremeOffset = new THREE.Vector3(0, -1, 0);
    clampSpectatorHeadLookOffset(extremeOffset, upperWestSeat.forwardDirection, 0.08);
    expect(extremeOffset.length()).toBeCloseTo(0.08, 4);
  });

  it('renders NmsArchitectTwinViewer cleanly with interaction modes, provenance disclaimers, camera presets, stand sections, concourse layers, and legacy switcher', () => {
    const html = renderToStaticMarkup(
      <NmsArchitectTwinViewer
        onClose={vi.fn()}
        onSwitchToLegacyReference={vi.fn()}
      />,
    );

    expect(html).toContain('Narendra Modi Stadium — Architectural Digital Twin');
    expect(html).toContain('ESTIMATED 3D GEOMETRY');
    expect(html).toContain('Architectural Visualization Preview — ESTIMATED 3D Geometry');
    expect(html).toContain('Explore Stadium');
    expect(html).toContain('Select Seat');
    expect(html).toContain('View From Seat');
    expect(html).toContain('Open Legacy Seat Explorer (v1)');
    expect(html).toContain('Stadium Overview');
    expect(html).toContain('North Ramp');
    expect(html).toContain('Facade &amp; Joints');
    expect(html).toContain('Interior Concourse');
    expect(html).toContain('Vomitory Access');
    expect(html).toContain('VIP Club Lounge');
    expect(html).toContain('Roof Underside');
    expect(html).toContain('Seating Detail');
    expect(html).toContain('LOD Auto');
    expect(html).toContain('LOD 1');
    expect(html).toContain('LOD 2');
    expect(html).toContain('LOD 3');
    expect(html).toContain('Ground Level');
    expect(html).toContain('Spectator View');
    expect(html).toContain('Explore Seating Sections (Estimated)');
    expect(html).toContain('North (Reliance)');
    expect(html).toContain('South (Adani)');
    expect(html).toContain('Concourses, Kiosks &amp; Gates');
    expect(html).toContain('Cantilevered PTFE Tensile Membrane Roof');
  });

  it('keeps the elevated podium deck strictly open over the cricket playing field and lower bowl', () => {
    const g = NMS_ARCHITECTURAL_SPEC.geometry;
    const slab = buildEllipticalPodiumSlabGeometry({
      innerRadiusX: g.upperBowlOuterRadiusX - 12,
      outerRadiusX: g.podiumOuterRadiusX,
      aspectZ: g.bowlAspectZ,
      topY: g.podiumDeckY,
      thickness: 1.2,
    });
    const pos = slab.getAttribute('position');
    expect(pos).toBeTruthy();

    let minNormalizedRadius = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      expect(Number.isFinite(z)).toBe(true);
      const ellipticalR = Math.hypot(x, z / g.bowlAspectZ);
      if (ellipticalR < minNormalizedRadius) {
        minNormalizedRadius = ellipticalR;
      }
    }

    // Entire playing oval (<= 82m) + lower bowl (<= 118m) must have zero podium vertices above or across them
    expect(minNormalizedRadius).toBeGreaterThanOrEqual(g.lowerBowlOuterRadiusX + 20);
    slab.dispose();
  });
});
