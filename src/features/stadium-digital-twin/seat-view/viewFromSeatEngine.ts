import * as THREE from 'three';
import type { StadiumArchitecturalSpec } from '../registry/stadiumRegistryTypes';
import type { SharedSeatRecord } from '../seating/sharedSeatEngine';

export interface SeatSightlineReport {
  readonly distanceToPitchMeters: number;
  readonly elevationAngleDeg: number;
  readonly viewingAzimuthDeg: number;
  readonly pitchVisibility: 'UNOBSTRUCTED_EST' | 'PARTIAL_OBSTRUCTION_RISK';
  readonly boundaryVisibility: 'FULL_EST' | 'NEAR_CORNER_CUTOFF_RISK';
  readonly roofCoverageStatus: 'COVERED_OVERHANG' | 'OPEN_SKY';
  readonly obstructionSummary: string;
  readonly disclaimer: string;
}

export interface StadiumSpectatorCameraRig {
  readonly eyePosition: readonly [number, number, number];
  readonly cameraPosition: readonly [number, number, number];
  readonly lookTarget: readonly [number, number, number];
  readonly forwardDirection: readonly [number, number, number];
  readonly fov: number;
  readonly sightline: SeatSightlineReport;
}

/**
 * Realistic Stadium-Specific View From Seat Engine (Milestone 4).
 *
 * Computes camera position using each stadium's own `seatPanHeightMeters` and
 * `eyeHeightAboveSeatMeters`, along with honest estimated sightline metrics.
 * Never claims certified surveyed sightlines.
 */
export function computeViewFromSeatRig(
  spec: StadiumArchitecturalSpec,
  seat: SharedSeatRecord,
): StadiumSpectatorCameraRig {
  const [sx, sy, sz] = seat.worldPosition;
  const [fx, , fz] = seat.forwardDirection;

  const forwardClearance = 0.22;
  const eyeX = sx + fx * forwardClearance;
  const eyeY = sy + spec.seatPanHeightMeters + spec.eyeHeightAboveSeatMeters;
  const eyeZ = sz + fz * forwardClearance;

  const pitchFocus: readonly [number, number, number] = [0, 1.2, 0];
  const distanceToPitchMeters = Math.hypot(eyeX - pitchFocus[0], eyeZ - pitchFocus[2]);
  const dy = eyeY - pitchFocus[1];
  const elevationAngleDeg = (Math.atan2(dy, Math.max(1, distanceToPitchMeters)) * 180) / Math.PI;
  const viewingAzimuthDeg = ((Math.atan2(eyeX, eyeZ) * 180) / Math.PI + 360) % 360;

  // Compact FOV balances wide boundary context with natural human central vision
  const fov = seat.tier === 3 ? 52 : seat.tier === 2 ? 54 : 56;

  // Position camera slightly forward of backrest so head-pivot look never clips chair geometry
  const gaze = new THREE.Vector3(
    pitchFocus[0] - eyeX,
    pitchFocus[1] - eyeY,
    pitchFocus[2] - eyeZ,
  ).normalize();
  const pivotOffset = 0.08;
  const cameraPosition: readonly [number, number, number] = [
    eyeX - gaze.x * pivotOffset,
    eyeY - gaze.y * pivotOffset,
    eyeZ - gaze.z * pivotOffset,
  ];

  const pitchVisibility = seat.obstructionNote
    ? 'PARTIAL_OBSTRUCTION_RISK'
    : 'UNOBSTRUCTED_EST';
  const boundaryVisibility =
    seat.tier === 3 && seat.rowNumber > 4 ? 'NEAR_CORNER_CUTOFF_RISK' : 'FULL_EST';

  const obstructionSummary = seat.obstructionNote
    ? seat.obstructionNote
    : seat.hasRoofOverhang
      ? 'Estimated clear pitch sightline beneath cantilevered roof overhang.'
      : 'Estimated unobstructed open-sky sightline toward pitch square.';

  return {
    eyePosition: [eyeX, eyeY, eyeZ],
    cameraPosition,
    lookTarget: pitchFocus,
    forwardDirection: seat.forwardDirection,
    fov,
    sightline: {
      distanceToPitchMeters: Math.round(distanceToPitchMeters * 10) / 10,
      elevationAngleDeg: Math.round(elevationAngleDeg * 10) / 10,
      viewingAzimuthDeg: Math.round(viewingAzimuthDeg),
      pitchVisibility,
      boundaryVisibility,
      roofCoverageStatus: seat.hasRoofOverhang ? 'COVERED_OVERHANG' : 'OPEN_SKY',
      obstructionSummary,
      disclaimer:
        'Estimated sightline derived from reference geometry — requires surveyed CAD data for certified accuracy.',
    },
  };
}
