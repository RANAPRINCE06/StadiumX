import * as THREE from 'three';
import {
  NMS_ESTIMATED_SECTORS,
  findEstimatedSectorByMeshName,
} from '../models/nmsEstimatedReference';
import type { DigitalTwinCameraPreset, DigitalTwinModelBounds } from '../types/digitalTwin';
import type {
  SelectedSeatTarget,
  VisualSeatSelection,
  VisualSeatTicketingAssessment,
} from '../types/seatExploration';
import type { ProvenanceStatus } from '@/shared/types/venue';

const TIER_ROW_METRICS = {
  LOWER: {
    rows: 14,
    yStart: 2.2,
    yEnd: 15.6,
    innerRx: 76.6,
    outerRx: 103.5,
  },
  UPPER: {
    rows: 17,
    yStart: 20.4,
    yEnd: 36.2,
    innerRx: 110.5,
    outerRx: 140.4,
  },
} as const;

export function isSeatInstancesMeshName(
  name: string,
): name is 'Lower_Seat_Instances' | 'Upper_Seat_Instances' {
  return name === 'Lower_Seat_Instances' || name === 'Upper_Seat_Instances';
}

/**
 * Resolves compass viewing direction from a stadium bowl coordinate looking across the pitch toward (0,0,0).
 * Coordinate frame: +X East, -Z North, +Z South, -X West.
 */
export function describePitchViewingDirection(x: number, z: number): string {
  // Direction vector from spectator toward pitch center (0, 0)
  const vx = -x;
  const vz = -z;
  const angleDeg = (Math.atan2(vz, vx) * 180) / Math.PI; // 0 = East, 90 = South, -90 = North, 180 = West
  const normalized = ((angleDeg % 360) + 360) % 360;

  if (normalized >= 337.5 || normalized < 22.5) return 'Looking East across square of wicket';
  if (normalized < 67.5) return 'Looking Southeast toward center wicket';
  if (normalized < 112.5) return 'Looking South straight down the pitch';
  if (normalized < 157.5) return 'Looking Southwest toward center wicket';
  if (normalized < 202.5) return 'Looking West across square of wicket';
  if (normalized < 247.5) return 'Looking Northwest toward center wicket';
  if (normalized < 292.5) return 'Looking North straight down the pitch';
  return 'Looking Northeast toward center wicket';
}

/**
 * Resolves the enclosing block name for a specific `InstancedMesh` instance index using
 * exported `userData.sectorBlockRanges`, falling back to azimuthal angle if ranges are absent.
 */
export function resolveBlockNameForInstance(
  instMesh: THREE.InstancedMesh,
  instanceId: number,
  worldPos: THREE.Vector3,
): string {
  const ranges = instMesh.userData?.sectorBlockRanges as
    | Record<string, [number, number]>
    | undefined;
  if (ranges) {
    for (const [blockName, [start, count]] of Object.entries(ranges)) {
      if (instanceId >= start && instanceId < start + count) {
        return blockName;
      }
    }
  }

  const tierPrefix = instMesh.name === 'Upper_Seat_Instances' ? 'BLOCK_UPPER_' : 'BLOCK_LOWER_';
  const deg = (Math.atan2(worldPos.z, worldPos.x) * 180) / Math.PI;
  let bestSector = NMS_ESTIMATED_SECTORS[0];
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const sector of NMS_ESTIMATED_SECTORS) {
    let diff = Math.abs(deg - sector.angleCenterDeg) % 360;
    if (diff > 180) diff = 360 - diff;
    if (diff < bestDelta) {
      bestDelta = diff;
      bestSector = sector;
    }
  }
  return `${tierPrefix}${bestSector.code}`;
}

/**
 * Extracts deterministic visual-preview metadata directly from an instanced seat's actual 3D
 * transform inside the loaded GLB scene without inventing official seat inventory numbers.
 */
export function extractVisualSeatSelection(params: {
  stadiumCode: string;
  stadiumName: string;
  scene: THREE.Group;
  target: SelectedSeatTarget;
}): VisualSeatSelection | null {
  const { stadiumCode, stadiumName, scene, target } = params;
  const obj = scene.getObjectByName(target.meshName);
  if (!(obj instanceof THREE.InstancedMesh)) {
    return null;
  }
  if (target.instanceId < 0 || target.instanceId >= obj.count) {
    return null;
  }

  const instanceMat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  obj.getMatrixAt(target.instanceId, instanceMat);
  instanceMat.decompose(pos, quat, scale);

  const blockName = resolveBlockNameForInstance(obj, target.instanceId, pos);
  const sectorMeta = findEstimatedSectorByMeshName(blockName);
  const tier: 'LOWER' | 'UPPER' =
    target.meshName === 'Upper_Seat_Instances' ? 'UPPER' : 'LOWER';
  const tierSpec = TIER_ROW_METRICS[tier];

  // Derive normalized elevation rank inside tier [1 .. rows]
  const yNorm = THREE.MathUtils.clamp(
    (pos.y - tierSpec.yStart) / Math.max(0.1, tierSpec.yEnd - tierSpec.yStart),
    0,
    1,
  );
  const visualRowNumber = THREE.MathUtils.clamp(
    Math.round(yNorm * (tierSpec.rows - 1)) + 1,
    1,
    tierSpec.rows,
  );

  // Derive local seat order within block range for deterministic preview badge
  const ranges = obj.userData?.sectorBlockRanges as
    | Record<string, [number, number]>
    | undefined;
  const range = ranges?.[blockName];
  const offsetInBlock = range ? Math.max(0, target.instanceId - range[0]) : target.instanceId;
  const estimatedPerRow = range ? Math.max(1, Math.round(range[1] / tierSpec.rows)) : 28;
  const visualSeatIndex = (offsetInBlock % estimatedPerRow) + 1;

  const sectorCode = sectorMeta?.sector.code ?? 'SEC';
  const tierCode = tier === 'LOWER' ? 'L' : 'U';
  const rowPadded = String(visualRowNumber).padStart(2, '0');
  const seatPadded = String(visualSeatIndex).padStart(2, '0');
  const visualSeatId = `PREVIEW-${stadiumCode}-${tierCode}-${sectorCode}-R${rowPadded}-S${seatPadded}`;

  return {
    stadiumCode,
    stadiumName,
    meshName: target.meshName,
    instanceId: target.instanceId,
    blockName,
    sectorCode,
    sectorLabel: sectorMeta?.sector.label ?? `Sector ${sectorCode}`,
    tier,
    visualRowNumber,
    totalRowsInTier: tierSpec.rows,
    visualSeatIndex,
    visualSeatId,
    position3D: {
      x: Math.round(pos.x * 100) / 100,
      y: Math.round(pos.y * 100) / 100,
      z: Math.round(pos.z * 100) / 100,
    },
    viewingDirectionLabel: describePitchViewingDirection(pos.x, pos.z),
    estimatedStandNote:
      sectorMeta?.sector.estimatedStandNote ?? 'Estimated stadium sector (reference only)',
    provenanceStatus: 'ESTIMATED',
    isOfficialInventorySeat: false,
  };
}

/**
 * Picks the representative middle instanced seat inside an estimated sector block so keyboard
 * and mobile users can inspect spectator sightlines from any sector without pixel-precision clicking.
 */
export function findRepresentativeSeatInBlock(
  scene: THREE.Group,
  blockName: string,
): SelectedSeatTarget | null {
  const meshName: SelectedSeatTarget['meshName'] = blockName.startsWith('BLOCK_UPPER_')
    ? 'Upper_Seat_Instances'
    : 'Lower_Seat_Instances';
  const obj = scene.getObjectByName(meshName);
  if (!(obj instanceof THREE.InstancedMesh)) {
    return null;
  }
  const ranges = obj.userData?.sectorBlockRanges as
    | Record<string, [number, number]>
    | undefined;
  const range = ranges?.[blockName];
  if (!range || range[1] <= 0) {
    return null;
  }
  const midInstanceId = range[0] + Math.floor(range[1] * 0.45);
  return { meshName, instanceId: midInstanceId };
}

/**
 * Computes a smooth camera preset framed toward the selected stand sector across the oval bowl.
 */
export function computeSectorFocusCameraPreset(
  blockName: string,
  bounds: DigitalTwinModelBounds | null,
): DigitalTwinCameraPreset {
  const sectorMeta = findEstimatedSectorByMeshName(blockName);
  const angleDeg = sectorMeta?.sector.angleCenterDeg ?? 0;
  const tier = sectorMeta?.tier ?? 'LOWER';
  const theta = (angleDeg * Math.PI) / 180;

  // Place camera cleanly inside opposite half of the stadium bowl looking directly at selected sector
  const camRadius = tier === 'UPPER' ? 92 : 76;
  const camY = tier === 'UPPER' ? 42 : 28;
  const targetRadius = tier === 'UPPER' ? 124 : 90;
  const targetY = tier === 'UPPER' ? 25 : 9;

  const camX = -Math.cos(theta) * camRadius;
  const camZ = -Math.sin(theta) * camRadius;
  const tgtX = Math.cos(theta) * targetRadius;
  const tgtZ = Math.sin(theta) * targetRadius;

  const maxSphere = Math.max(bounds?.boundingSphereRadius ?? 250, 120);

  return {
    position: [
      Math.round(camX * 100) / 100,
      camY,
      Math.round(camZ * 100) / 100,
    ],
    target: [
      Math.round(tgtX * 100) / 100,
      targetY,
      Math.round(tgtZ * 100) / 100,
    ],
    near: 0.4,
    far: Math.max(maxSphere * 12, 2400),
    minDistance: 4,
    maxDistance: Math.max(maxSphere * 4, 650),
  };
}

/**
 * Computes an approximate first-person spectator eye camera oriented cleanly toward the cricket pitch.
 * Positions the camera slightly forward of the seat backrest along the pitch radial so geometry does not occlude the lens.
 */
export function computeSeatPerspectiveCameraPreset(
  seat: VisualSeatSelection,
  bounds: DigitalTwinModelBounds | null,
): DigitalTwinCameraPreset {
  const pos = new THREE.Vector3(seat.position3D.x, seat.position3D.y, seat.position3D.z);
  const inward = new THREE.Vector3(-pos.x, 0, -pos.z);
  if (inward.lengthSq() > 0.001) {
    inward.normalize();
  } else {
    inward.set(0, 0, 1);
  }

  // Offset 1.25m forward + 1.22m eye height above terrace seat pan
  const eyePos = pos
    .clone()
    .addScaledVector(inward, 1.25)
    .add(new THREE.Vector3(0, 1.22, 0));

  const maxSphere = Math.max(bounds?.boundingSphereRadius ?? 250, 120);

  return {
    position: [
      Math.round(eyePos.x * 100) / 100,
      Math.round(eyePos.y * 100) / 100,
      Math.round(eyePos.z * 100) / 100,
    ],
    target: [0, 1.4, 0],
    near: 0.35,
    far: Math.max(maxSphere * 12, 2400),
    minDistance: 2,
    maxDistance: Math.max(maxSphere * 4, 600),
  };
}

/**
 * Strict integration boundary separating 3D visual seat exploration from official verified ticket inventory.
 * Never authorizes ticket checkout from ESTIMATED reference geometry.
 */
export function resolveVisualSeatTicketingAssessment(params: {
  stadiumCode: string;
  provenanceStatus: ProvenanceStatus | string;
  hasVerifiedSeatInventory?: boolean;
}): VisualSeatTicketingAssessment {
  const normalizedProv = String(params.provenanceStatus || 'ESTIMATED').toUpperCase();
  const isVerifiedModel = normalizedProv === 'VERIFIED' || normalizedProv === 'PUBLISHED';

  if (isVerifiedModel && params.hasVerifiedSeatInventory === true) {
    return {
      status: 'verified_inventory_ready',
      canProceedToCheckout: true,
      statusLabel: 'Verified Ticketing Connected',
      explanation: `Authoritative seat inventory is linked for ${params.stadiumCode}.`,
      provenanceStatus: normalizedProv as ProvenanceStatus,
    };
  }

  return {
    status: 'inventory_unavailable',
    canProceedToCheckout: false,
    statusLabel: 'Official Seat Inventory Not Connected',
    explanation: `Visual seat selection in the 3D ${normalizedProv} model is strictly for preview exploration. Official bookable seat IDs, pricing, and Stripe/Firestore ticket checkout remain disabled until verified venue seat inventory is connected for ${params.stadiumCode}.`,
    provenanceStatus: 'ESTIMATED',
  };
}
