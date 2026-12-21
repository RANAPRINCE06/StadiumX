import { renderToStaticMarkup } from 'react-dom/server';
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

  it('provides 10 camera perspectives covering aerial, exterior gates, concourses, roof/seating close-ups, bowl, pitch, and upper spectator eye-level', () => {
    expect(NMS_CAMERA_PRESETS.map((p) => p.id)).toEqual([
      'hero_aerial',
      'north_ramp',
      'top_plan',
      'interior_bowl',
      'bowler_runup',
      'upper_spectator',
      'facade_closeup',
      'concourse_interior',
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

  it('renders NmsArchitectTwinViewer cleanly with provenance disclaimers, camera presets, stand sections, concourse layers, and legacy switcher', () => {
    const html = renderToStaticMarkup(
      <NmsArchitectTwinViewer
        onClose={vi.fn()}
        onSwitchToLegacyReference={vi.fn()}
      />,
    );

    expect(html).toContain('Narendra Modi Stadium — Architectural Digital Twin');
    expect(html).toContain('ESTIMATED 3D GEOMETRY');
    expect(html).toContain('Architectural Visualization Preview — ESTIMATED 3D Geometry');
    expect(html).toContain('Open Legacy Seat Explorer (v1)');
    expect(html).toContain('Aerial Hero');
    expect(html).toContain('North Ramp');
    expect(html).toContain('Facade &amp; Joints');
    expect(html).toContain('Concourse Walk');
    expect(html).toContain('Roof Inspection');
    expect(html).toContain('Seating Detail');
    expect(html).toContain('LOD Auto');
    expect(html).toContain('LOD 1');
    expect(html).toContain('LOD 2');
    expect(html).toContain('LOD 3');
    expect(html).toContain('Pitch Level');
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
