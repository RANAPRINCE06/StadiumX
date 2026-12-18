import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import NmsArchitectTwinViewer from '../components/NmsArchitectTwinViewer';
import {
  LIGHTING_PRESET_CONFIG,
  NMS_ARCHITECTURAL_SPEC,
  NMS_ARCHITECTURAL_ZONES,
  NMS_CAMERA_PRESETS,
  resolveNmsSeatColorHex,
} from '../nmsArchitectData';

describe('Narendra Modi Stadium Architectural 3D Digital Twin (v2)', () => {
  it('preserves original v1 GLB model and verified backup archive unchanged', () => {
    const verificationPath = resolve(
      process.cwd(),
      'backups/nms-existing-model-v1-archive/BACKUP_VERIFICATION.json',
    );
    expect(existsSync(verificationPath)).toBe(true);

    const records = JSON.parse(readFileSync(verificationPath, 'utf8')) as Array<{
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

  it('defines Populous / Walter P Moore architectural geometry and zero-mast LED halo specs honestly', () => {
    expect(NMS_ARCHITECTURAL_SPEC.stadiumCode).toBe('NMS-AHM');
    expect(NMS_ARCHITECTURAL_SPEC.overallProvenanceStatus).toBe('ESTIMATED');
    expect(NMS_ARCHITECTURAL_SPEC.geometry.structuralBayCount).toBe(48);
    expect(NMS_ARCHITECTURAL_SPEC.geometry.roofCanopySpanMeters).toBe(30);

    // Explicitly separates Verified Facts vs Approximate Dimensions vs Estimated Geometry
    const provClasses = new Set(
      NMS_ARCHITECTURAL_ZONES.flatMap((z) => z.details.map((d) => d.provenance)),
    );
    expect(provClasses.has('VERIFIED_FACT')).toBe(true);
    expect(provClasses.has('APPROXIMATE')).toBe(true);
    expect(provClasses.has('ESTIMATED_GEOMETRY')).toBe(true);
  });

  it('provides aerial, exterior north-ramp, bowl, pitch-level, and upper spectator camera perspectives', () => {
    expect(NMS_CAMERA_PRESETS.map((p) => p.id)).toEqual([
      'hero_aerial',
      'north_ramp',
      'top_plan',
      'interior_bowl',
      'bowler_runup',
      'upper_spectator',
    ]);
    expect(Object.keys(LIGHTING_PRESET_CONFIG)).toEqual([
      'daylight',
      'sunset',
      'night',
    ]);
  });

  it('generates dual saffron-orange and royal-blue stadium seat palette waves', () => {
    const colors = new Set<number>();
    for (let bay = 0; bay < 12; bay++) {
      for (let row = 0; row < 14; row += 3) {
        colors.add(resolveNmsSeatColorHex(bay, row, false));
        colors.add(resolveNmsSeatColorHex(bay, row, true));
      }
    }
    expect(colors.has(0x1e40af)).toBe(true);
    expect(colors.has(0xe85d1a)).toBe(true);
    expect(colors.has(0xf59e0b)).toBe(true);
  });

  it('renders NmsArchitectTwinViewer cleanly with provenance disclaimers, camera presets, layer toggles, and legacy switcher', () => {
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
    expect(html).toContain('Pitch Level');
    expect(html).toContain('Spectator View');
    expect(html).toContain('48 Y-Columns &amp; Facade');
    expect(html).toContain('PTFE Canopy &amp; LED Halo');
    expect(html).toContain('Cantilevered PTFE Tensile Membrane Roof');
  });
});
