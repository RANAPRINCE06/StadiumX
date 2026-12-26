import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NMS_V3_CAMERA_PRESETS,
  NMS_V3_SPEC,
} from '../nmsV3Spec';
import {
  NMS_V3_CAPACITY_DISCREPANCY,
  NMS_V3_PRIMARY_SOURCES,
  NMS_V3_UNAVAILABLE_DATA,
} from '../manifests/nmsV3ReferenceManifest';
import {
  NMS_V3_MEASUREMENT_MANIFEST,
  NMS_V3_SUMMARY_COUNTS,
} from '../manifests/nmsV3MeasurementManifest';
import { buildV3PtfeTensileMembraneGeometry } from '../components/NmsV3RoofAndYColumns';
import { buildOpenCenterPodiumGeometry } from '../components/NmsV3BowlAndFacade';
import { NmsV3DigitalTwinViewer } from '../components/NmsV3DigitalTwinViewer';

describe('NMS Architectural Digital Twin v3 — Specifications & Manifests', () => {
  it('enforces primary-source geometric invariants', () => {
    const g = NMS_V3_SPEC.geometry;

    expect(g.structuralBayCount).toBe(42);
    expect(g.corporateBoxCount).toBe(76);
    expect(g.mainEntryPointCount).toBe(4);
    expect(g.centralStripCount).toBe(11);
    expect(g.podiumDeckY).toBe(12.0);
    expect(g.stumpToStumpMeters).toBeCloseTo(20.12, 2); // 22 yd
    expect(g.fieldRadiusX).toBeCloseTo(68.58, 2); // 150 yd / 2
    expect(g.fieldRadiusZ).toBeCloseTo(82.30, 2); // 180 yd / 2
    expect(g.roofOuterCompressionRadiusX - g.roofInnerTensionRadiusX).toBeCloseTo(30.0, 2);
    expect(g.roofCantileverMeters).toBe(30.0);
    expect(g.seismicIsolationGapMeters).toBeGreaterThan(1.5);
  });

  it('documents capacity discrepancy transparently without conflating procedural chairs', () => {
    expect(NMS_V3_SPEC.officialCapacity).toBe(132_000);
    expect(NMS_V3_SPEC.historicalDesignCapacity).toBe(110_000);
    expect(NMS_V3_SPEC.proceduralChairCount).toBe(47_904);
    expect(NMS_V3_CAPACITY_DISCREPANCY.currentListedCapacity).toBe(132_000);
    expect(NMS_V3_CAPACITY_DISCREPANCY.historicalDesignCapacity).toBe(110_000);
    expect(NMS_V3_CAPACITY_DISCREPANCY.proceduralGeometryChairCount).toBe(47_904);
  });

  it('retains all 7 primary architectural & engineering sources and all 4 confidence classes', () => {
    expect(NMS_V3_PRIMARY_SOURCES).toHaveLength(7);
    const sourceIds = new Set(NMS_V3_PRIMARY_SOURCES.map((s) => s.id));
    expect(sourceIds.has('SRC-GCA-OFFICIAL')).toBe(true);
    expect(sourceIds.has('SRC-POPULOUS')).toBe(true);
    expect(sourceIds.has('SRC-WPM-ROOF')).toBe(true);
    expect(sourceIds.has('SRC-WPM-DESIGN')).toBe(true);
    expect(sourceIds.has('SRC-PIB-1700231')).toBe(true);
    expect(sourceIds.has('SRC-SEI-2023')).toBe(true);
    expect(sourceIds.has('SRC-FIELD-BOUNDARY')).toBe(true);

    expect(NMS_V3_SUMMARY_COUNTS.verified).toBeGreaterThan(0);
    expect(NMS_V3_SUMMARY_COUNTS.referenceDerived).toBeGreaterThan(0);
    expect(NMS_V3_SUMMARY_COUNTS.estimated).toBeGreaterThan(0);
    expect(NMS_V3_SUMMARY_COUNTS.unavailable).toBeGreaterThan(0);
    expect(NMS_V3_SUMMARY_COUNTS.correctedInV3).toBeGreaterThan(0);
    expect(NMS_V3_SUMMARY_COUNTS.totalComponents).toBe(NMS_V3_MEASUREMENT_MANIFEST.length);
    expect(NMS_V3_UNAVAILABLE_DATA.length).toBeGreaterThanOrEqual(4);
  });

  it('includes all 5 required reference comparison camera presets plus structural views', () => {
    expect(NMS_V3_CAMERA_PRESETS).toHaveLength(8);
    const presetIds = new Set(NMS_V3_CAMERA_PRESETS.map((p) => p.id));
    expect(presetIds.has('aerial_comparison')).toBe(true);
    expect(presetIds.has('exterior_reference')).toBe(true);
    expect(presetIds.has('interior_bowl_comparison')).toBe(true);
    expect(presetIds.has('roof_profile_comparison')).toBe(true);
    expect(presetIds.has('seat_level_comparison')).toBe(true);
  });
});

describe('NMS v3 Pure Geometry Safety Invariants', () => {
  it('enforces an open-center 12 m podium with zero slab vertices over the bowl or pitch', () => {
    const geo = buildOpenCenterPodiumGeometry();
    const pos = geo.getAttribute('position');
    expect(pos.count).toBeGreaterThan(100);

    const aspectZ = NMS_V3_SPEC.geometry.bowlAspectZ;
    let minNormalizedRadius = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) / aspectZ;
      const r = Math.hypot(x, z);
      if (r < minNormalizedRadius) minNormalizedRadius = r;
    }

    expect(minNormalizedRadius).toBeGreaterThanOrEqual(
      NMS_V3_SPEC.geometry.podiumInnerRadiusX - 0.5,
    );
    geo.dispose();
  });

  it('builds a valid 30 m cantilevered sinusoidal PTFE tensile roof membrane', () => {
    const geo = buildV3PtfeTensileMembraneGeometry();
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    expect(pos.count).toBeGreaterThan(500);
    expect(norm.count).toBe(pos.count);

    const aspectZ = NMS_V3_SPEC.geometry.bowlAspectZ;
    let minR = Infinity;
    let maxR = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i) / aspectZ;
      expect(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)).toBe(true);
      const r = Math.hypot(x, z);
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    expect(minR).toBeGreaterThanOrEqual(NMS_V3_SPEC.geometry.roofInnerTensionRadiusX - 0.2);
    expect(maxR).toBeLessThanOrEqual(NMS_V3_SPEC.geometry.roofOuterCompressionRadiusX + 0.2);
    expect(maxR - minR).toBeCloseTo(30.0, 0);
    // Ridge/valley sinusoidal articulation creates vertical height relief
    expect(maxY - minY).toBeGreaterThan(2.5);
    geo.dispose();
  });
});

describe('NmsV3DigitalTwinViewer SSR Rendering', () => {
  it('renders provenance badges, capacity discrepancy notice, and v1/v2 switcher actions', () => {
    const html = renderToStaticMarkup(
      <NmsV3DigitalTwinViewer
        onSwitchToV2={() => {}}
        onSwitchToLegacyV1={() => {}}
        onClose={() => {}}
      />,
    );

    expect(html).toContain('ARCHITECTURE v3 — REFERENCE-BASED (ESTIMATED)');
    expect(html).toContain('132,000');
    expect(html).toContain('110,000');
    expect(html).toContain('47,904');
    expect(html).toContain('Switch to v2');
    expect(html).toContain('Switch to v1 GLB');
    expect(html).toContain('Validation &amp; Compare');
    expect(html).toContain('Top Aerial');
    expect(html).toContain('Exterior');
    expect(html).toContain('Interior Bowl');
    expect(html).toContain('Roof Profile');
    expect(html).toContain('Seat-Level');
    expect(html).toContain('WebGL Unavailable in This Environment');
  });
});
