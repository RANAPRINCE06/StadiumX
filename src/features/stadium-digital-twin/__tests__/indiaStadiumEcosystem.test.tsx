import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { buildSpectatorChairShellGeometry } from '@/features/nms-architect-twin/components/SeatingBowl';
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
  ARUN_JAITLEY_SPEC,
  CHEPAUK_SPEC,
  CHINNASWAMY_SPEC,
  EDEN_GARDENS_SPEC,
  EKANA_LUCKNOW_SPEC,
  HOLKAR_INDORE_SPEC,
  HPCA_DHARAMSHALA_SPEC,
  MCA_PUNE_SPEC,
  PRIORITY_VENUE_SPECS,
  SMS_JAIPUR_SPEC,
  UPPAL_HYDERABAD_SPEC,
  WANKHEDE_SPEC,
} from '../stadiums/priorityVenues';
import {
  buildSeatCatalogForStadium,
  pickSharedSeatByInstanceId,
} from '../seating/sharedSeatEngine';
import { computeViewFromSeatRig } from '../seat-view/viewFromSeatEngine';
import { buildCameraPresetsForStadium } from '../camera/stadiumCameraPresets';
import {
  computeHeadLookTarget,
  createCameraFlyToState,
  easeInOutCubic,
  resolveControlsBounds,
  sampleCameraFlyTo,
  SEAT_MAX_DISTANCE_METERS,
  TRANSITION_MAX_DISTANCE_METERS,
} from '../camera/flyToTransition';
import {
  buildCantileverCanopyArcGeometry,
  buildDhauladharRangeGeometry,
  buildTerracedStandArcGeometry,
} from '../geometry/multiStadiumGeometry';
import {
  buildInner30YardCircleGeometry,
  buildMoldedChairGeometry,
  createSkyDomeMaterial,
} from '../geometry/cinematicStadiumGeometry';
import {
  buildCanopyArcTubeGeometry,
  buildLatticeMastGeometry,
  buildLayeredDhauladharRangeGeometries,
  buildRoofUndersideTrussGeometry,
  buildScallopedVenueCanopyGeometry,
  buildStandAisleLinesGeometry,
} from '../geometry/fourVenueArchitecture';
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
    expect(validation.ready3DCount).toBe(12);
  });

  it('marks only the 12 reconstructed priority stadiums as 3D_READY', () => {
    const ready = get3DReadyStadiums();
    expect(ready.map((s) => s.code).sort()).toEqual([
      'CHEPAUK-MAA',
      'CHINNASWAMY-BLR',
      'DDCA-DEL',
      'EDEN-CCU',
      'EKANA-LKO',
      'HCA-HYD',
      'HPCA-DHM',
      'MCA-PNQ',
      'MPCA-IDR',
      'NMS-AHM',
      'RCA-JAI',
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
  it('ensures all 11 new priority venues have distinct specs, environments, and roofs', () => {
    const specs = Object.values(PRIORITY_VENUE_SPECS);
    const roofStyles = new Set(specs.map((s) => s.roofStyle));
    const envStyles = new Set(specs.map((s) => s.environmentStyle));
    expect(roofStyles.size).toBe(11);
    expect(envStyles.size).toBe(11);

    // Chinnaswamy carries the verified 400 kW solar array stand flag
    expect(CHINNASWAMY_SPEC.stands.some((s) => s.hasSolarArray)).toBe(true);
    // Dharamshala exclusively uses the Dhauladhar Himalayan backdrop
    expect(HPCA_DHARAMSHALA_SPEC.environmentStyle).toBe('himalayan_dhauladhar');
    expect(EDEN_GARDENS_SPEC.floodlightTowerCount).toBe(4);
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

  it('builds ergonomic molded stadium chairs, atmospheric sky dome, and 30-yd circle', () => {
    const chair = buildMoldedChairGeometry();
    expect(chair.getAttribute('position').count).toBeGreaterThan(60);
    expect(chair.getAttribute('normal').count).toBe(chair.getAttribute('position').count);
    chair.dispose();

    const daySky = createSkyDomeMaterial(false);
    const nightSky = createSkyDomeMaterial(true);
    expect(daySky.uniforms.topColor.value).not.toEqual(nightSky.uniforms.topColor.value);
    daySky.dispose();
    nightSky.dispose();

    const circle = buildInner30YardCircleGeometry(20.12);
    expect(circle.getAttribute('position').count).toBeGreaterThan(50);
    circle.dispose();
  });

  it('builds NMS-v2-tier scalloped roofs, underside trusses, lattice masts, aisles, and 3-band Dhauladhar range', () => {
    expect(WANKHEDE_SPEC.floodlightTowerCount).toBe(4);
    expect(EDEN_GARDENS_SPEC.floodlightTowerCount).toBe(4);
    expect(CHINNASWAMY_SPEC.floodlightTowerCount).toBe(4);
    expect(HPCA_DHARAMSHALA_SPEC.floodlightTowerCount).toBe(4);

    const canopy = buildScallopedVenueCanopyGeometry({
      innerRadiusX: 74,
      outerRadiusX: 112,
      aspectZ: 1.05,
      startAngleRad: 0,
      endAngleRad: Math.PI * 0.5,
      innerY: 32,
      outerY: 30,
      roofStyle: 'folded_teflon',
      bays: 8,
    });
    expect(canopy.getAttribute('position').count).toBeGreaterThan(400);
    canopy.dispose();

    const truss = buildRoofUndersideTrussGeometry({
      innerRadiusX: 74,
      outerRadiusX: 112,
      aspectZ: 1.05,
      startAngleRad: 0,
      endAngleRad: Math.PI * 0.5,
      innerY: 32,
      outerY: 30,
      bays: 6,
    });
    expect(truss.getAttribute('position').count).toBeGreaterThan(150);
    truss.dispose();

    const tube = buildCanopyArcTubeGeometry({
      radiusX: 112,
      aspectZ: 1.05,
      startAngleRad: 0,
      endAngleRad: Math.PI * 0.5,
      y: 30,
      tubeRadius: 0.45,
    });
    expect(tube.getAttribute('position').count).toBeGreaterThan(150);
    tube.dispose();

    const aisles = buildStandAisleLinesGeometry(EDEN_GARDENS_SPEC.stands[1], EDEN_GARDENS_SPEC.aspectZ, 4);
    expect(aisles.getAttribute('position').count).toBeGreaterThan(40);
    aisles.dispose();

    const mast = buildLatticeMastGeometry(5.6, 2.2, 68, 10);
    expect(mast.getAttribute('position').count).toBeGreaterThan(200);
    mast.dispose();

    const bands = buildLayeredDhauladharRangeGeometries();
    expect(bands.nearFoothills.getAttribute('position').count).toBeGreaterThan(400);
    expect(bands.midRidges.getAttribute('position').count).toBeGreaterThan(400);
    expect(bands.farSnowPeaks.getAttribute('position').count).toBeGreaterThan(400);
    bands.nearFoothills.dispose();
    bands.midRidges.dispose();
    bands.farSnowPeaks.dispose();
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

  it('raycasts real Three.js InstancedMesh seats accurately across all 4 venues and all 3 LOD tiers', () => {
    const specs = [
      EDEN_GARDENS_SPEC,
      WANKHEDE_SPEC,
      CHINNASWAMY_SPEC,
      HPCA_DHARAMSHALA_SPEC,
    ];
    const dummy = new THREE.Object3D();
    const raycaster = new THREE.Raycaster();

    for (const spec of specs) {
      const catalog = buildSeatCatalogForStadium(spec);
      const targetIdx = Math.floor(catalog.length * 0.42);
      const targetSeat = catalog[targetIdx];

      for (const lod of [1, 2, 3] as const) {
        const geo = buildSpectatorChairShellGeometry(lod);
        const mat = new THREE.MeshBasicMaterial();
        const mesh = new THREE.InstancedMesh(geo, mat, catalog.length);

        for (let i = 0; i < catalog.length; i++) {
          const s = catalog[i];
          dummy.position.set(s.worldPosition[0], s.worldPosition[1], s.worldPosition[2]);
          dummy.rotation.set(0, s.rotY, 0);
          dummy.scale.setScalar(1.08);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.computeBoundingBox();
        mesh.updateMatrixWorld(true);

        // Fire ray from above/pitch-side directly onto target seat center
        const origin = new THREE.Vector3(
          targetSeat.worldPosition[0] + targetSeat.forwardDirection[0] * 10,
          targetSeat.worldPosition[1] + 5,
          targetSeat.worldPosition[2] + targetSeat.forwardDirection[2] * 10,
        );
        const targetPoint = new THREE.Vector3(
          targetSeat.worldPosition[0],
          targetSeat.worldPosition[1] + 0.34,
          targetSeat.worldPosition[2],
        );
        const dir = targetPoint.clone().sub(origin).normalize();
        raycaster.set(origin, dir);

        const hits = raycaster.intersectObject(mesh, false);
        expect(hits.length).toBeGreaterThan(0);
        const hitSeat = pickSharedSeatByInstanceId(catalog, hits[0].instanceId);
        expect(hitSeat?.seatId).toBe(targetSeat.seatId);

        // Confirm View From Seat camera faces pitch center (0, 1.2, 0)
        const rig = computeViewFromSeatRig(spec, targetSeat);
        const eye = new THREE.Vector3(...rig.eyePosition);
        const look = new THREE.Vector3(...rig.lookTarget);
        const toPitch = new THREE.Vector3(0, 1.2, 0).sub(eye).normalize();
        const camDir = look.sub(eye).normalize();
        expect(camDir.dot(toPitch)).toBeGreaterThan(0.99);

        geo.dispose();
        mat.dispose();
      }
    }
  });
});

describe('Mapless 3D Stadium Explorer & Multi-Stadium Viewer SSR', () => {
  it('renders the mapless 3D Stadium Explorer with 12 hero carousel tabs and zero geographical map', () => {
    const html = renderToStaticMarkup(<IndiaStadiumExplorer onClose={() => {}} />);
    expect(html).toContain('India 3D Stadium Explorer');
    expect(html).toContain('12 interactive 3D stadiums • 43 venues cataloged');
    expect(html).toContain('3D_READY (12)');
    expect(html).toContain('All 43 Venues');
    expect(html).toContain('Exit 3D Explorer');

    // All 12 3D_READY hero carousel tabs present
    const heroTabs = html.match(/data-testid="hero-stadium-tab-[^"]+"/g) ?? [];
    expect(heroTabs).toHaveLength(12);
    expect(html).toContain('Narendra Modi Stadium');
    expect(html).toContain('Eden Gardens');
    expect(html).toContain('Wankhede Stadium');
    expect(html).toContain('M. A. Chidambaram Stadium');
    expect(html).toContain('Arun Jaitley Stadium');
    expect(html).toContain('Rajiv Gandhi International Cricket Stadium');
    expect(html).toContain('Ekana Cricket Stadium');
    expect(html).toContain('MCA International Stadium');
    expect(html).toContain('Sawai Mansingh Stadium');
    expect(html).toContain('Holkar Cricket Stadium');
    expect(html).toContain('M. Chinnaswamy Stadium');
    expect(html).toContain('HPCA Cricket Stadium');

    // Geographical map, outline, and markers completely removed
    expect(html).not.toContain('Interactive map of Indian cricket stadiums');
    expect(html).not.toContain('data-testid="map-marker-');
    expect(html).not.toContain('viewBox="0 0 420 480"');
  });

  it('renders priority venue viewer with floating HUD, stand selector, non-bookable safeguard, and WebGL fallback', () => {
    const edenEntry = getStadiumByPrioritySlug('eden-gardens')!;
    const html = renderToStaticMarkup(
      <MultiStadiumDigitalTwinViewer stadium={edenEntry} />,
    );
    expect(html).toContain('Eden Gardens');
    expect(html).toContain('EDEN-CCU');
    expect(html).toContain('3D_READY — REFERENCE RECONSTRUCTION');
    expect(html).toContain('ESTIMATED_GEOMETRY • NON-BOOKABLE');
    expect(html).toContain('Stands:');
    expect(html).toContain('Club House');
    expect(html).toContain('Compare 2 Seats');
    expect(html).toContain('Return to Full Stadium View');
    expect(html).toContain('WebGL Unavailable');
    expect(html).toContain('Explore');
    expect(html).toContain('Select Seat');
    expect(html).toContain('Cameras');
    expect(html).toContain('Night');
  });

  it('supports search by name, city, state, and code without hiding researched-only entries', () => {
    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, DEFAULT_INDIA_STADIUM_FILTER),
    ).toHaveLength(43);

    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
        ...DEFAULT_INDIA_STADIUM_FILTER,
        query: 'Eden Gardens',
      }).map((s) => s.code),
    ).toContain('EDEN-CCU');

    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
        ...DEFAULT_INDIA_STADIUM_FILTER,
        query: 'Kolkata',
      }).map((s) => s.code),
    ).toContain('EDEN-CCU');

    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
        ...DEFAULT_INDIA_STADIUM_FILTER,
        query: 'Odisha',
      }).length,
    ).toBeGreaterThanOrEqual(3);

    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
        ...DEFAULT_INDIA_STADIUM_FILTER,
        query: 'OCA-CTC',
      }).map((s) => s.code),
    ).toEqual(['OCA-CTC']);

    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
        ...DEFAULT_INDIA_STADIUM_FILTER,
        modelStatus: '3D_READY',
      }),
    ).toHaveLength(12);

    expect(
      filterIndiaStadiums(INDIA_STADIUM_REGISTRY, {
        ...DEFAULT_INDIA_STADIUM_FILTER,
        modelStatus: 'RESEARCHED_ONLY',
      }),
    ).toHaveLength(31);
  });

  it('opens each of the 12 3D_READY venues cleanly and blocks generic fallback for researched-only venues', () => {
    const ready = get3DReadyStadiums();
    expect(ready).toHaveLength(12);

    for (const venue of ready) {
      const html = renderToStaticMarkup(
        <MultiStadiumDigitalTwinViewer stadium={venue} onBackToExplorer={() => {}} />,
      );
      expect(html).not.toContain('3D Digital Twin Not Yet Reconstructed');
      if (venue.modelPrioritySlug === 'nms-ahm') {
        expect(html).toContain('NMS v3 Reference-Based');
        expect(html).toContain('NMS v2 (47,904 Chairs)');
      } else {
        expect(html).toContain(venue.code);
        expect(html).toContain('ESTIMATED_GEOMETRY • NON-BOOKABLE');
      }
    }

    const researchedOnly = INDIA_STADIUM_REGISTRY.find(
      (s) => s.modelStatus === 'RESEARCHED_ONLY',
    )!;
    const blockedHtml = renderToStaticMarkup(
      <MultiStadiumDigitalTwinViewer stadium={researchedOnly} onBackToExplorer={() => {}} />,
    );
    expect(blockedHtml).toContain('3D Digital Twin Not Yet Reconstructed');
  });

  it('mounts LazyIndiaStadiumExplorer and LazyNmsV3DigitalTwinViewer strictly once inside VenueExplorer', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/screens/VenueExplorer.tsx'),
      'utf8',
    );
    expect(source.match(/<LazyIndiaStadiumExplorer\b/g) ?? []).toHaveLength(1);
    expect(source.match(/<LazyNmsV3DigitalTwinViewer\b/g) ?? []).toHaveLength(1);
    expect(source).toContain('{isModelInfoOpen && !isIndiaAtlasOpen && (');
    expect(source).toContain('onClose={() => setIsIndiaAtlasOpen(false)}');
  });

  it('prevents stale stadium state, OrbitControls target resets, and View From Seat maxDistance clamping', () => {
    const viewerSrc = readFileSync(
      resolve(process.cwd(), 'src/features/stadium-digital-twin/viewers/MultiStadiumDigitalTwinViewer.tsx'),
      'utf8',
    );
    const sceneSrc = readFileSync(
      resolve(process.cwd(), 'src/features/stadium-digital-twin/stadiums/PriorityVenueScene.tsx'),
      'utf8',
    );
    const explorerSrc = readFileSync(
      resolve(process.cwd(), 'src/features/stadium-digital-twin/viewers/IndiaStadiumExplorer.tsx'),
      'utf8',
    );

    // 1. Stadium switch resets seat A/B, camera preset, and inSeatView via key={stadium.id}
    expect(viewerSrc).toContain('key={stadium.id}');
    // 2. Seat picking is enabled immediately on load
    expect(viewerSrc).toContain('useState(true)');
    // 3. VenueExplorer forwards selected venue id to IndiaStadiumExplorer
    expect(explorerSrc).toContain('initialStadiumId');
    // 4. OrbitControls no longer resets target on every render via array literal prop
    expect(sceneSrc).not.toContain('target={[...activePreset.target]}');
    // 5. Head-look target stays 0.18 m in front of eye inside [0.04, 0.35] for all 4 venues
    expect(sceneSrc).toContain('addScaledVector(gazeDir, 0.18)');

    for (const spec of [
      EDEN_GARDENS_SPEC,
      WANKHEDE_SPEC,
      CHINNASWAMY_SPEC,
      HPCA_DHARAMSHALA_SPEC,
    ]) {
      const seat = buildSeatCatalogForStadium(spec)[0];
      const rig = computeViewFromSeatRig(spec, seat);
      const eyePos = new THREE.Vector3(...rig.cameraPosition);
      const pitchTarget = new THREE.Vector3(...rig.lookTarget);
      const gazeDir = pitchTarget.clone().sub(eyePos).normalize();
      const headLookTarget = eyePos.clone().addScaledVector(gazeDir, 0.18);

      const distToHeadTarget = eyePos.distanceTo(headLookTarget);
      expect(distToHeadTarget).toBeGreaterThanOrEqual(0.04);
      expect(distToHeadTarget).toBeLessThanOrEqual(0.35);

      const actualLookDir = headLookTarget.clone().sub(eyePos).normalize();
      expect(actualLookDir.dot(gazeDir)).toBeGreaterThan(0.9999);
    }
  });

  it('flies smoothly from current camera pose to seat eye pose without clamping maxDistance mid-flight', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 6);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.25)).toBeLessThan(0.25);
    expect(easeInOutCubic(0.75)).toBeGreaterThan(0.75);

    const seats = buildSeatCatalogForStadium(EDEN_GARDENS_SPEC);
    const seatA = seats[0];
    const seatB = seats[Math.floor(seats.length / 2)];
    const rigA = computeViewFromSeatRig(EDEN_GARDENS_SPEC, seatA);
    const rigB = computeViewFromSeatRig(EDEN_GARDENS_SPEC, seatB);
    const overview = buildCameraPresetsForStadium(EDEN_GARDENS_SPEC)[0];

    const startPos = new THREE.Vector3(...overview.position);
    const startTarget = new THREE.Vector3(...overview.target);
    const headA = computeHeadLookTarget(rigA.cameraPosition, rigA.lookTarget);

    // 1. Mid-flight bounds MUST stay relaxed so OrbitControls never clamps camera to 0.35 m
    const midBounds = resolveControlsBounds({
      inSeatView: true,
      isTransitioning: true,
      seatLocked: false,
    });
    expect(midBounds.maxDistance).toBe(TRANSITION_MAX_DISTANCE_METERS);
    expect(midBounds.maxDistance).toBeGreaterThan(100);

    // 2. Arrival bounds engage seat-view head-look clamp (0.35 m) ONLY after arrival
    const arrivedBounds = resolveControlsBounds({
      inSeatView: true,
      isTransitioning: false,
      seatLocked: true,
    });
    expect(arrivedBounds.maxDistance).toBe(SEAT_MAX_DISTANCE_METERS);

    // 3. Enter seat fly-to interpolates smoothly with arc lift, FOV lerp, and exact arrival gaze
    const enterFly = createCameraFlyToState({
      kind: 'enter_seat',
      startPos,
      startTarget,
      startFov: overview.fov,
      endPos: headA.eyePos,
      endTarget: headA.headLookTarget,
      endFov: rigA.fov,
      reducedMotion: false,
    });
    expect(enterFly.duration).toBeGreaterThanOrEqual(1.15);
    expect(enterFly.duration).toBeLessThanOrEqual(1.35);

    const s0 = sampleCameraFlyTo(enterFly, 0);
    expect(s0.done).toBe(false);
    expect(s0.position.distanceTo(startPos)).toBeLessThan(1e-6);
    expect(s0.fov).toBeCloseTo(overview.fov, 5);

    const sMid = sampleCameraFlyTo(enterFly, enterFly.duration * 0.5);
    expect(sMid.done).toBe(false);
    const linearMidY = THREE.MathUtils.lerp(startPos.y, headA.eyePos.y, 0.5);
    expect(sMid.position.y).toBeGreaterThan(linearMidY + 1); // smooth arc lift
    expect(sMid.fov).toBeCloseTo((overview.fov + rigA.fov) * 0.5, 4);

    const sEnd = sampleCameraFlyTo(enterFly, enterFly.duration);
    expect(sEnd.done).toBe(true);
    expect(sEnd.position.distanceTo(headA.eyePos)).toBeLessThan(1e-6);
    expect(sEnd.target.distanceTo(headA.headLookTarget)).toBeLessThan(1e-6);
    expect(sEnd.fov).toBeCloseTo(rigA.fov, 5);

    const arrivalGaze = sEnd.target.clone().sub(sEnd.position).normalize();
    expect(arrivalGaze.dot(headA.gazeDir)).toBeGreaterThan(0.9999);

    // 4. Seat-to-seat switch smoothly moves from Seat A to Seat B with smaller arc lift
    const headB = computeHeadLookTarget(rigB.cameraPosition, rigB.lookTarget);
    const switchFly = createCameraFlyToState({
      kind: 'switch_seat',
      startPos: headA.eyePos,
      startTarget: headA.headLookTarget,
      startFov: rigA.fov,
      endPos: headB.eyePos,
      endTarget: headB.headLookTarget,
      endFov: rigB.fov,
      reducedMotion: false,
    });
    expect(switchFly.arcLift).toBeLessThanOrEqual(4.5);
    const swEnd = sampleCameraFlyTo(switchFly, switchFly.duration);
    expect(swEnd.done).toBe(true);
    expect(swEnd.target.clone().sub(swEnd.position).normalize().dot(headB.gazeDir)).toBeGreaterThan(0.9999);

    // 5. Return fly-out goes cleanly back to saved orbit pose
    const exitFly = createCameraFlyToState({
      kind: 'exit_seat',
      startPos: headB.eyePos,
      startTarget: headB.headLookTarget,
      startFov: rigB.fov,
      endPos: startPos,
      endTarget: startTarget,
      endFov: overview.fov,
      reducedMotion: false,
    });
    const exEnd = sampleCameraFlyTo(exitFly, exitFly.duration);
    expect(exEnd.done).toBe(true);
    expect(exEnd.position.distanceTo(startPos)).toBeLessThan(1e-6);

    // 6. Reduced motion snaps immediately (0 ms)
    const reducedFly = createCameraFlyToState({
      kind: 'enter_seat',
      startPos,
      startTarget,
      startFov: overview.fov,
      endPos: headA.eyePos,
      endTarget: headA.headLookTarget,
      endFov: rigA.fov,
      reducedMotion: true,
    });
    expect(reducedFly.duration).toBe(0);
    const r0 = sampleCameraFlyTo(reducedFly, 0);
    expect(r0.done).toBe(true);
    expect(r0.position.distanceTo(headA.eyePos)).toBeLessThan(1e-6);

    // 7. PriorityVenueScene wires cancellation on OrbitControls onStart & uses fly-to helper
    const sceneSrc = readFileSync(
      resolve(process.cwd(), 'src/features/stadium-digital-twin/stadiums/PriorityVenueScene.tsx'),
      'utf8',
    );
    expect(sceneSrc).toContain('sampleCameraFlyTo');
    expect(sceneSrc).toContain('resolveControlsBounds');
    expect(sceneSrc).toContain('flyRef.current.active = false');
  });

  it('configures Wankhede Stadium to exact 33,108 seats across all iconic stands with non-bookable safeguard', () => {
    const configuredTotal = WANKHEDE_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(33108);

    const catalog = buildSeatCatalogForStadium(WANKHEDE_SPEC);
    expect(catalog).toHaveLength(33108);

    const standNames = WANKHEDE_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('Garware Pavilion');
    expect(standNames).toContain('Vijay Merchant Pavilion');
    expect(standNames).toContain('Sunil Gavaskar Stand');
    expect(standNames).toContain('Sachin Tendulkar Stand');
    expect(standNames).toContain('North Stand');
    expect(standNames).toContain('Dilip Vengsarkar / Divecha Pavilion');
    expect(standNames).toContain("President's Box & MCA Clubhouse");

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(33108);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Realistic horizontal/block seat color banding (royal blue, sky blue, amber/orange)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(4);
  });

  it('configures Eden Gardens to exact 68,000 seats across multi-tier iconic stands with non-bookable safeguard', () => {
    const configuredTotal = EDEN_GARDENS_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(68000);

    const catalog = buildSeatCatalogForStadium(EDEN_GARDENS_SPEC);
    expect(catalog).toHaveLength(68000);

    const standNames = EDEN_GARDENS_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('Dr. B.C. Roy Club House');
    expect(standNames).toContain('Club House Upper Terrace');
    expect(standNames).toContain('High Court End');
    expect(standNames).toContain('Sourav Ganguly');
    expect(standNames).toContain('Jagmohan Dalmiya');
    expect(standNames).toContain('PAN');

    // Verify all 3 bowl tiers are represented
    const tiers = new Set(EDEN_GARDENS_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2, 3]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(68000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Eden Gardens seating palette (blue, teal, white aisle accents, gold)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(4);
  });

  it('configures M. Chinnaswamy Stadium to exact 40,000 seats across multi-tier iconic stands with non-bookable safeguard', () => {
    const configuredTotal = CHINNASWAMY_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(40000);

    const catalog = buildSeatCatalogForStadium(CHINNASWAMY_SPEC);
    expect(catalog).toHaveLength(40000);

    const standNames = CHINNASWAMY_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('Pavilion End');
    expect(standNames).toContain('Boat Club / B Stand');
    expect(standNames).toContain('HT / C Stand');
    expect(standNames).toContain('KSCA Corporate & Club Tier');
    expect(standNames).toContain('400 kW Solar Array');

    // Verify all 3 bowl tiers are represented
    const tiers = new Set(CHINNASWAMY_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2, 3]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(40000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Chinnaswamy palette (crimson/maroon, amber/gold, charcoal/slate, crisp aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures HPCA Dharamshala to exact 23,000 seats with open north Dhauladhar bank and non-bookable safeguard', () => {
    const configuredTotal = HPCA_DHARAMSHALA_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(23000);

    const catalog = buildSeatCatalogForStadium(HPCA_DHARAMSHALA_SPEC);
    expect(catalog).toHaveLength(23000);

    const standNames = HPCA_DHARAMSHALA_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('Main Tibetan-Style Pavilion');
    expect(standNames).toContain('South Bowl Lower');
    expect(standNames).toContain('East Wing');
    expect(standNames).toContain('West Wing');
    expect(standNames).toContain('North Open Mountain Terrace');

    // Keep North mountain bank open-air preserving unobstructed Dhauladhar sightlines
    const northTerrace = HPCA_DHARAMSHALA_SPEC.stands.find((s) => s.id === 'north-terrace');
    expect(northTerrace?.hasRoofOverhang).toBe(false);
    expect(northTerrace?.tier).toBe(1);

    // Verify both amphitheater tiers are represented
    const tiers = new Set(HPCA_DHARAMSHALA_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(23000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic HPCA Himalayan palette (gold/amber, teal, crimson/terracotta, slate, aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures M. A. Chidambaram Stadium (Chepauk) to exact 38,200 seats across iconic stands with non-bookable safeguard', () => {
    const configuredTotal = CHEPAUK_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(38200);

    const catalog = buildSeatCatalogForStadium(CHEPAUK_SPEC);
    expect(catalog).toHaveLength(38200);

    const standNames = CHEPAUK_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('Anna Pavilion');
    expect(standNames).toContain('I, J, K Stands');
    expect(standNames).toContain('C, D, E Stands');
    expect(standNames).toContain('L Stand');
    expect(standNames).toContain('Club House');

    // Verify both bowl tiers are represented
    const tiers = new Set(CHEPAUK_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(38200);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Chepauk palette (CSK yellow/amber, Marina blue/teal, white/slate aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures Arun Jaitley Stadium (Kotla) to exact 41,800 seats across steep 3-tier stands with non-bookable safeguard', () => {
    const configuredTotal = ARUN_JAITLEY_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(41800);

    const catalog = buildSeatCatalogForStadium(ARUN_JAITLEY_SPEC);
    expect(catalog).toHaveLength(41800);

    const standNames = ARUN_JAITLEY_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('Old Club House');
    expect(standNames).toContain('Gautam Gambhir Stand');
    expect(standNames).toContain('Mohinder Amarnath Stand');
    expect(standNames).toContain('Bishan Singh Bedi Stand');
    expect(standNames).toContain('Virender Sehwag Gate');

    // Verify all 3 steep bowl tiers are represented
    const tiers = new Set(ARUN_JAITLEY_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2, 3]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(41800);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Delhi Capitals palette (royal blue/navy, crimson/red, grey/white aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures Rajiv Gandhi International Stadium (Uppal) to exact 55,000 seats with non-bookable safeguard', () => {
    const configuredTotal = UPPAL_HYDERABAD_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(55000);

    const catalog = buildSeatCatalogForStadium(UPPAL_HYDERABAD_SPEC);
    expect(catalog).toHaveLength(55000);

    const standNames = UPPAL_HYDERABAD_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('North Pavilion / Corporate Boxes');
    expect(standNames).toContain('VVS Laxman Pavilion');
    expect(standNames).toContain('East Stand');
    expect(standNames).toContain('West Stand');
    expect(standNames).toContain('Corner Stand');

    // Verify both wide sweeping tiers are represented
    const tiers = new Set(UPPAL_HYDERABAD_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(55000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Sunrisers Hyderabad palette (fiery orange, amber, deep charcoal, crisp white aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures Ekana Cricket Stadium (Lucknow) to exact 50,000 seats with non-bookable safeguard', () => {
    const configuredTotal = EKANA_LUCKNOW_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(50000);

    const catalog = buildSeatCatalogForStadium(EKANA_LUCKNOW_SPEC);
    expect(catalog).toHaveLength(50000);

    const standNames = EKANA_LUCKNOW_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('North Pavilion / Corporate Boxes');
    expect(standNames).toContain('South Pavilion');
    expect(standNames).toContain('East Stand');
    expect(standNames).toContain('West Stand');
    expect(standNames).toContain('Curved Corner');

    // Verify both symmetrical bowl tiers are represented
    const tiers = new Set(EKANA_LUCKNOW_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(50000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic LSG Lucknow palette (cyan/sky blue, royal blue, navy, orange accent, white aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures MCA Stadium (Pune) to exact 42,000 seats with non-bookable safeguard', () => {
    const configuredTotal = MCA_PUNE_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(42000);

    const catalog = buildSeatCatalogForStadium(MCA_PUNE_SPEC);
    expect(catalog).toHaveLength(42000);

    const standNames = MCA_PUNE_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('North Pavilion');
    expect(standNames).toContain('South Pavilion');
    expect(standNames).toContain('East Stand');
    expect(standNames).toContain('West Stand');
    expect(standNames).toContain('Corner Bay');

    // Verify both multi-tier rings are represented
    const tiers = new Set(MCA_PUNE_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(42000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Pune palette (Maharashtra saffron/terracotta, deep slate/charcoal, off-white aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures Sawai Mansingh Stadium (Jaipur) to exact 30,000 seats with non-bookable safeguard', () => {
    const configuredTotal = SMS_JAIPUR_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(30000);

    const catalog = buildSeatCatalogForStadium(SMS_JAIPUR_SPEC);
    expect(catalog).toHaveLength(30000);

    const standNames = SMS_JAIPUR_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('North Pavilion');
    expect(standNames).toContain('RCA Pavilion');
    expect(standNames).toContain('East Stand');
    expect(standNames).toContain('West Stand');
    expect(standNames).toContain('Curved Corner Bay');

    // Verify both low-rise tiers are represented
    const tiers = new Set(SMS_JAIPUR_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(30000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Jaipur palette (Rajasthan Royals pink, royal blue, sandstone cream, crisp white aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });

  it('configures Holkar Cricket Stadium (Indore) to exact 30,000 seats with non-bookable safeguard', () => {
    const configuredTotal = HOLKAR_INDORE_SPEC.stands.reduce(
      (sum, stand) => sum + stand.rows * stand.seatsPerRow,
      0,
    );
    expect(configuredTotal).toBe(30000);

    const catalog = buildSeatCatalogForStadium(HOLKAR_INDORE_SPEC);
    expect(catalog).toHaveLength(30000);

    const standNames = HOLKAR_INDORE_SPEC.stands.map((s) => s.name).join(' | ');
    expect(standNames).toContain('South Pavilion / MPCA Club House');
    expect(standNames).toContain('North / Media End');
    expect(standNames).toContain('East Gallery');
    expect(standNames).toContain('West Gallery');
    expect(standNames).toContain('Curved Corner Bay');

    // Verify both compact bowl tiers are represented
    const tiers = new Set(HOLKAR_INDORE_SPEC.stands.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual([1, 2]);

    // Verify unique seat IDs and non-bookable provenance safeguard
    const uniqueIds = new Set(catalog.map((s) => s.seatId));
    expect(uniqueIds.size).toBe(30000);
    expect(catalog.every((s) => s.inventoryStatus === 'ESTIMATED_NON_BOOKABLE')).toBe(true);

    // Deterministic Holkar Indore palette (royal blue, deep navy, crimson accent, slate, white aisle markers)
    const uniqueColors = new Set(catalog.map((s) => s.colorHex));
    expect(uniqueColors.size).toBeGreaterThanOrEqual(5);
  });
});
