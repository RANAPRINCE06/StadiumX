import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import EventCatalog from '@/features/events/EventCatalog';
import { DigitalTwinSeatInfoPanel } from '../components/DigitalTwinSeatInfoPanel';
import {
  applySectorHighlightToScene,
  findEstimatedSectorByMeshName,
} from '../models/nmsEstimatedReference';
import {
  computeSeatPerspectiveCameraPreset,
  computeSectorFocusCameraPreset,
  describePitchViewingDirection,
  extractVisualSeatSelection,
  findRepresentativeSeatInBlock,
  resolveVisualSeatTicketingAssessment,
} from '../utils/seatExplorationUtils';
import type { DigitalTwinModelBounds } from '../types/digitalTwin';

const NMS_BOUNDS: DigitalTwinModelBounds = {
  min: { x: -196, y: -0.78, z: -245, frame: 'THREE_JS_Y_UP' },
  max: { x: 196, y: 43.2, z: 245, frame: 'THREE_JS_Y_UP' },
  center: { x: 0, y: 21.2, z: 0, frame: 'THREE_JS_Y_UP' },
  size: { x: 392, y: 43.98, z: 490, frame: 'THREE_JS_Y_UP' },
  boundingSphereRadius: 315,
};

async function loadNmsGlbScene(): Promise<THREE.Group> {
  const glbPath = resolve(process.cwd(), 'public/models/nms-ahm-estimated-v1.glb');
  const fileBytes = readFileSync(glbPath);
  const arrayBuffer = fileBytes.buffer.slice(
    fileBytes.byteOffset,
    fileBytes.byteOffset + fileBytes.byteLength,
  );
  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group }>((resolveGltf, rejectGltf) => {
    loader.parse(
      arrayBuffer,
      '',
      (loaded) => resolveGltf(loaded),
      (err) => rejectGltf(err),
    );
  });
  return gltf.scene;
}

describe('3D Stadium Seat Exploration & Ticketing Integration Boundary', () => {
  it('extracts deterministic preview seat metadata from instanced GLB geometry and resolves sector + seat highlights with color restoration', async () => {
    const scene = await loadNmsGlbScene();
    const lowerMesh = scene.getObjectByName('Lower_Seat_Instances') as THREE.InstancedMesh;
    const upperMesh = scene.getObjectByName('Upper_Seat_Instances') as THREE.InstancedMesh;

    expect(lowerMesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(upperMesh).toBeInstanceOf(THREE.InstancedMesh);

    const northRep = findRepresentativeSeatInBlock(scene, 'BLOCK_LOWER_N');
    const eastUpperRep = findRepresentativeSeatInBlock(scene, 'BLOCK_UPPER_E');
    expect(northRep?.meshName).toBe('Lower_Seat_Instances');
    expect(eastUpperRep?.meshName).toBe('Upper_Seat_Instances');

    const northSeat = extractVisualSeatSelection({
      stadiumCode: 'NMS-AHM',
      stadiumName: 'Narendra Modi Stadium',
      scene,
      target: northRep!,
    });
    expect(northSeat).not.toBeNull();
    expect(northSeat?.tier).toBe('LOWER');
    expect(northSeat?.sectorCode).toBe('N');
    expect(northSeat?.visualSeatId).toMatch(/^PREVIEW-NMS-AHM-L-N-R\d{2}-S\d{2}$/);
    expect(northSeat?.isOfficialInventorySeat).toBe(false);
    expect(northSeat?.provenanceStatus).toBe('ESTIMATED');
    expect(northSeat?.viewingDirectionLabel).toContain('South');

    const eastUpperSeat = extractVisualSeatSelection({
      stadiumCode: 'NMS-AHM',
      stadiumName: 'Narendra Modi Stadium',
      scene,
      target: eastUpperRep!,
    });
    expect(eastUpperSeat?.tier).toBe('UPPER');
    expect(eastUpperSeat?.sectorCode).toBe('E');
    expect(eastUpperSeat?.viewingDirectionLabel).toContain('West');

    // Save baseline instance colors before selection
    const baselineNorth = new THREE.Color();
    const baselineNeighbor = new THREE.Color();
    lowerMesh.getColorAt(northRep!.instanceId, baselineNorth);
    lowerMesh.getColorAt(0, baselineNeighbor);

    // Highlight sector (cyan) + individual chosen seat (gold)
    applySectorHighlightToScene(scene, 'BLOCK_LOWER_N', northRep);

    const pickedColor = new THREE.Color();
    const sectorSiblingColor = new THREE.Color();
    lowerMesh.getColorAt(northRep!.instanceId, pickedColor);
    lowerMesh.getColorAt(0, sectorSiblingColor);
    expect(pickedColor.getHex()).toBe(0xfacc15);
    expect(sectorSiblingColor.getHex()).toBe(0x22d3ee);

    // Select another seat (upper East) -> lower colors restore cleanly & upper seat highlights gold
    applySectorHighlightToScene(scene, 'BLOCK_UPPER_E', eastUpperRep);
    const restoredLowerColor = new THREE.Color();
    lowerMesh.getColorAt(northRep!.instanceId, restoredLowerColor);
    expect(restoredLowerColor.getHex()).toBe(baselineNorth.getHex());

    const upperPickedColor = new THREE.Color();
    upperMesh.getColorAt(eastUpperRep!.instanceId, upperPickedColor);
    expect(upperPickedColor.getHex()).toBe(0xfacc15);

    // Clear completely -> restores baseline colors
    applySectorHighlightToScene(scene, null, null);
    lowerMesh.getColorAt(0, sectorSiblingColor);
    expect(sectorSiblingColor.getHex()).toBe(baselineNeighbor.getHex());
  });

  it('computes valid sector-focus and spectator seat-perspective camera presets facing the cricket pitch', async () => {
    const scene = await loadNmsGlbScene();
    const southUpperRep = findRepresentativeSeatInBlock(scene, 'BLOCK_UPPER_S');
    const southSeat = extractVisualSeatSelection({
      stadiumCode: 'NMS-AHM',
      stadiumName: 'Narendra Modi Stadium',
      scene,
      target: southUpperRep!,
    })!;

    const sectorCam = computeSectorFocusCameraPreset('BLOCK_UPPER_S', NMS_BOUNDS);
    expect(sectorCam.position[1]).toBeGreaterThan(25);
    expect(sectorCam.target[2]).toBeGreaterThan(0);

    const seatCam = computeSeatPerspectiveCameraPreset(southSeat, NMS_BOUNDS);
    // Spectator eye sits ~1.22m above seat pan and slightly inward toward pitch (0, 1.4, 0)
    expect(seatCam.position[1]).toBeCloseTo(southSeat.position3D.y + 1.22, 1);
    expect(Math.abs(seatCam.position[2])).toBeLessThan(Math.abs(southSeat.position3D.z));
    expect(seatCam.target).toEqual([0, 1.4, 0]);
    expect(seatCam.minDistance).toBe(2);

    expect(describePitchViewingDirection(0, -100)).toContain('South');
    expect(describePitchViewingDirection(100, 0)).toContain('West');
    expect(describePitchViewingDirection(-100, 0)).toContain('East');
    expect(describePitchViewingDirection(0, 100)).toContain('North');
  });

  it('enforces ticketing integration boundary and never allows checkout from ESTIMATED seats', () => {
    const blockedEstimated = resolveVisualSeatTicketingAssessment({
      stadiumCode: 'NMS-AHM',
      provenanceStatus: 'ESTIMATED',
      // Even if a caller mistakenly sets inventory true on ESTIMATED provenance, must remain disabled
      hasVerifiedSeatInventory: true,
    });
    expect(blockedEstimated.status).toBe('inventory_unavailable');
    expect(blockedEstimated.canProceedToCheckout).toBe(false);
    expect(blockedEstimated.statusLabel).toBe('Official Seat Inventory Not Connected');

    const verifiedReady = resolveVisualSeatTicketingAssessment({
      stadiumCode: 'VERIFIED-STADIUM',
      provenanceStatus: 'VERIFIED',
      hasVerifiedSeatInventory: true,
    });
    expect(verifiedReady.status).toBe('verified_inventory_ready');
    expect(verifiedReady.canProceedToCheckout).toBe(true);
  });

  it('renders DigitalTwinSeatInfoPanel with seat preview info, perspective controls, and disabled checkout', async () => {
    const scene = await loadNmsGlbScene();
    const northRep = findRepresentativeSeatInBlock(scene, 'BLOCK_LOWER_N')!;
    const northSeat = extractVisualSeatSelection({
      stadiumCode: 'NMS-AHM',
      stadiumName: 'Narendra Modi Stadium',
      scene,
      target: northRep,
    })!;
    const sectorInfo = findEstimatedSectorByMeshName('BLOCK_LOWER_N');

    const seatModeHtml = renderToStaticMarkup(
      <DigitalTwinSeatInfoPanel
        stadiumName="Narendra Modi Stadium"
        stadiumCode="NMS-AHM"
        selectedSectorInfo={sectorInfo}
        selectedSeat={northSeat}
        cameraFocusMode="seat"
        canInspectRepresentativeSeat={true}
        onInspectRepresentativeSeat={() => undefined}
        onEnterSeatPerspective={() => undefined}
        onReturnToSeatMap={() => undefined}
        onReturnToOverview={() => undefined}
        onClearSelection={() => undefined}
        onBrowseSampleEvents={() => undefined}
      />,
    );

    expect(seatModeHtml).toContain('Narendra Modi Stadium (NMS-AHM)');
    expect(seatModeHtml).toContain(northSeat.visualSeatId);
    expect(seatModeHtml).toContain('Preview ID only — not an official seat number');
    expect(seatModeHtml).toContain(`Preview Row ~${northSeat.visualRowNumber}`);
    expect(seatModeHtml).toContain(northSeat.viewingDirectionLabel);
    expect(seatModeHtml).toContain('Return to Seat Map');
    expect(seatModeHtml).toContain('Return to Stadium Overview');
    expect(seatModeHtml).toContain('Official Seat Inventory Not Connected');
    expect(seatModeHtml).toContain('Official Checkout Unavailable');
    expect(seatModeHtml).toContain('disabled=""');
    expect(seatModeHtml).toContain('ESTIMATED / REFERENCE ONLY');
  });

  it('preserves EventCatalog sample seat flow while exposing 3D Reference Bowl discovery for NMS-AHM', () => {
    const qc = new QueryClient();
    const catalogHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <EventCatalog onSelectEvent={() => undefined} />
      </QueryClientProvider>,
    );

    expect(catalogHtml).toContain('Explore 3D Reference Bowl (ESTIMATED)');
    expect(catalogHtml).toContain('Select Seats (Demo)');
  });
});
