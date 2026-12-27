import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  get3DReadyStadiums,
  getStadiumByPrioritySlug,
  getUniqueStatesAndUTs,
  INDIA_STADIUM_REGISTRY,
} from '../registry/indiaStadiumRegistry';
import {
  DEFAULT_INDIA_STADIUM_FILTER,
  filterIndiaStadiums,
  projectIndiaLatLng,
} from '../registry/indiaStadiumFilters';
import {
  CHINNASWAMY_SPEC,
  EDEN_GARDENS_SPEC,
  HPCA_DHARAMSHALA_SPEC,
  PRIORITY_VENUE_SPECS,
  WANKHEDE_SPEC,
} from '../stadiums/priorityVenues';
import {
  buildSeatCatalogForStadium,
  pickSharedSeatByInstanceId,
} from '../seating/sharedSeatEngine';
import { computeViewFromSeatRig } from '../seat-view/viewFromSeatEngine';
import { buildCameraPresetsForStadium } from '../camera/stadiumCameraPresets';
import {
  buildCantileverCanopyArcGeometry,
  buildDhauladharRangeGeometry,
  buildTerracedStandArcGeometry,
} from '../geometry/multiStadiumGeometry';
import { validateIndiaStadiumEcosystem } from '../validation/stadiumValidation';
import { IndiaStadiumExplorer } from '../viewers/IndiaStadiumExplorer';
import { MultiStadiumDigitalTwinViewer } from '../viewers/MultiStadiumDigitalTwinViewer';

describe('India Cricket Stadium Registry (Milestone 1)', () => {
  it('contains all 31 required venues plus additional researched Indian domestic grounds', () => {
    expect(INDIA_STADIUM_REGISTRY.length).toBeGreaterThanOrEqual(40);
    const states = getUniqueStatesAndUTs();
    expect(states.length).toBeGreaterThanOrEqual(18);

    const validation = validateIndiaStadiumEcosystem();
    expect(validation.passed).toBe(true);
    expect(validation.issues).toEqual([]);
    expect(validation.ready3DCount).toBe(5);
  });

  it('marks only the 5 reconstructed priority stadiums as 3D_READY', () => {
    const ready = get3DReadyStadiums();
    expect(ready.map((s) => s.code).sort()).toEqual([
      'CHINNASWAMY-BLR',
      'EDEN-CCU',
      'HPCA-DHM',
      'NMS-AHM',
      'WANKHEDE-BOM',
    ]);
  });

  it('filters accurately by search, state, classification, and 3D_READY status', () => {
    const gujarat = filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
      ...DEFAULT_INDIA_STADIUM_FILTER,
      stateOrUT: 'Gujarat',
    });
    expect(gujarat.length).toBeGreaterThanOrEqual(4);

    const domestic = filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
      ...DEFAULT_INDIA_STADIUM_FILTER,
      classification: 'ACTIVE_DOMESTIC',
    });
    expect(domestic.length).toBeGreaterThanOrEqual(8);

    const dharamshala = filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
      ...DEFAULT_INDIA_STADIUM_FILTER,
      query: 'dharamshala',
    });
    expect(dharamshala).toHaveLength(1);
    expect(dharamshala[0].code).toBe('HPCA-DHM');

    const proj = projectIndiaLatLng(23.0917, 72.5975);
    expect(proj.x).toBeGreaterThan(28);
    expect(proj.x).toBeLessThan(392);
    expect(proj.y).toBeGreaterThan(28);
    expect(proj.y).toBeLessThan(452);
  });
});

describe('Distinct Priority Venue Architectures (Milestone 3)', () => {
  it('ensures all 4 new priority venues have distinct specs, environments, and roofs', () => {
    const specs = Object.values(PRIORITY_VENUE_SPECS);
    const roofStyles = new Set(specs.map((s) => s.roofStyle));
    const envStyles = new Set(specs.map((s) => s.environmentStyle));
    expect(roofStyles.size).toBe(4);
    expect(envStyles.size).toBe(4);

    // Chinnaswamy carries the verified 400 kW solar array stand flag
    expect(CHINNASWAMY_SPEC.stands.some((s) => s.hasSolarArray)).toBe(true);
    // Dharamshala exclusively uses the Dhauladhar Himalayan backdrop
    expect(HPCA_DHARAMSHALA_SPEC.environmentStyle).toBe('himalayan_dhauladhar');
    expect(EDEN_GARDENS_SPEC.floodlightTowerCount).toBe(6);
    expect(WANKHEDE_SPEC.roofStyle).toBe('folded_teflon');
  });

  it('builds valid pure Three.js stand, canopy, and Dhauladhar mountain geometries', () => {
    const stand = buildTerracedStandArcGeometry({
      innerRadiusX: 78,
      outerRadiusX: 102,
      aspectZ: 1.07,
      startAngleRad: 0,
      endAngleRad: Math.PI * 0.5,
      baseY: 1.5,
      topY: 14,
      steps: 8,
    });
    expect(stand.getAttribute('position').count).toBeGreaterThan(100);
    stand.dispose();

    const canopy = buildCantileverCanopyArcGeometry({
      innerRadiusX: 76,
      outerRadiusX: 105,
      aspectZ: 1.04,
      startAngleRad: 0,
      endAngleRad: Math.PI * 0.6,
      innerY: 20,
      outerY: 18,
      waveAmpY: 1.5,
    });
    expect(canopy.getAttribute('position').count).toBeGreaterThan(40);
    canopy.dispose();

    const mtn = buildDhauladharRangeGeometry();
    expect(mtn.getAttribute('color').count).toBe(mtn.getAttribute('position').count);
    mtn.dispose();
  });
});

describe('Shared Seat Selection & View From Seat Engine (Milestone 4)', () => {
  it('generates unique non-bookable seat IDs and stadium-specific eye-level camera rigs', () => {
    const edenSeats = buildSeatCatalogForStadium(EDEN_GARDENS_SPEC);
    const dhmSeats = buildSeatCatalogForStadium(HPCA_DHARAMSHALA_SPEC);

    expect(edenSeats.length).toBeGreaterThan(1000);
    expect(dhmSeats.length).toBeGreaterThan(500);
    expect(edenSeats[0].seatId.startsWith('EDEN-CCU:')).toBe(true);
    expect(dhmSeats[0].seatId.startsWith('HPCA-DHM:')).toBe(true);
    expect(edenSeats[0].inventoryStatus).toBe('ESTIMATED_NON_BOOKABLE');

    const picked = pickSharedSeatByInstanceId(edenSeats, 42);
    expect(picked?.instanceIndex).toBe(42);
    expect(pickSharedSeatByInstanceId(edenSeats, 999999)).toBeNull();

    const edenRig = computeViewFromSeatRig(EDEN_GARDENS_SPEC, edenSeats[0]);
    const dhmRig = computeViewFromSeatRig(HPCA_DHARAMSHALA_SPEC, dhmSeats[0]);
    expect(edenRig.sightline.distanceToPitchMeters).toBeGreaterThan(60);
    expect(edenRig.eyePosition[1]).toBeGreaterThan(edenSeats[0].worldPosition[1]);
    expect(dhmRig.sightline.disclaimer).toContain('Estimated sightline');

    const presets = buildCameraPresetsForStadium(WANKHEDE_SPEC);
    expect(presets).toHaveLength(6);
  });
});

describe('India Stadium Explorer & Multi-Stadium Viewer SSR', () => {
  it('renders the interactive India map, counts, and 3D_READY filters cleanly', () => {
    const html = renderToStaticMarkup(<IndiaStadiumExplorer />);
    expect(html).toContain('India Cricket Stadium Digital Twin Atlas');
    expect(html).toContain('5 Venues 3D_READY');
    expect(html).toContain(`${INDIA_STADIUM_REGISTRY.length} Indian Venues Cataloged`);
    expect(html).toContain('Interactive map of Indian cricket stadiums');
    expect(html).toContain('Narendra Modi Stadium');
  });

  it('renders priority venue viewer with non-bookable safeguard and WebGL fallback', () => {
    const edenEntry = getStadiumByPrioritySlug('eden-gardens')!;
    const html = renderToStaticMarkup(
      <MultiStadiumDigitalTwinViewer stadium={edenEntry} />,
    );
    expect(html).toContain('Eden Gardens');
    expect(html).toContain('EDEN-CCU');
    expect(html).toContain('3D_READY — REFERENCE RECONSTRUCTION');
    expect(html).toContain('ESTIMATED_GEOMETRY • NON-BOOKABLE');
    expect(html).toContain('Compare 2 Seats');
    expect(html).toContain('WebGL Unavailable');
  });
});
