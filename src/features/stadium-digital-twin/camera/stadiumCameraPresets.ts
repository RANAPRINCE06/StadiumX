import type { StadiumArchitecturalSpec } from '../registry/stadiumRegistryTypes';

export type MultiStadiumCameraPresetId =
  | 'overview'
  | 'exterior'
  | 'interior'
  | 'pavilion'
  | 'pitch_level'
  | 'roof_profile';

export interface MultiStadiumCameraPreset {
  readonly id: MultiStadiumCameraPresetId;
  readonly label: string;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fov: number;
}

/**
 * Generates stadium-specific camera presets derived from each venue's own
 * radii, tier heights, and environment (never one identical hard-coded camera).
 */
export function buildCameraPresetsForStadium(
  spec: StadiumArchitecturalSpec,
): readonly MultiStadiumCameraPreset[] {
  const maxOuter = Math.max(...spec.stands.map((s) => s.outerRadiusX), 95);
  const maxTopY = Math.max(...spec.stands.map((s) => s.topElevationY), 22);
  const isMountain = spec.environmentStyle === 'himalayan_dhauladhar';

  return [
    {
      id: 'overview',
      label: 'Aerial Overview',
      position: [-maxOuter * 1.45, maxTopY * 3.1 + (isMountain ? 28 : 18), -maxOuter * 1.55],
      target: [0, maxTopY * 0.25, isMountain ? 20 : 0],
      fov: 42,
    },
    {
      id: 'exterior',
      label: 'Exterior',
      position: [maxOuter * 1.55, maxTopY * 1.45, -maxOuter * 1.35],
      target: [0, maxTopY * 0.45, 0],
      fov: 40,
    },
    {
      id: 'interior',
      label: 'Interior Bowl',
      position: [-spec.fieldRadiusX * 0.92, maxTopY * 0.85, -spec.fieldRadiusZ * 0.72],
      target: [spec.fieldRadiusX * 0.28, maxTopY * 0.28, spec.fieldRadiusZ * 0.3],
      fov: 52,
    },
    {
      id: 'pavilion',
      label: isMountain ? 'Mountain Pavilion' : 'Main Pavilion',
      position: isMountain ? [0, maxTopY * 0.95, -spec.fieldRadiusZ * 1.1] : [maxOuter * 0.45, maxTopY * 0.72, spec.fieldRadiusZ * 0.95],
      target: isMountain ? [0, 14, spec.fieldRadiusZ * 1.45] : [-maxOuter * 0.4, maxTopY * 0.38, -spec.fieldRadiusZ * 0.35],
      fov: 48,
    },
    {
      id: 'pitch_level',
      label: 'Pitch Level',
      position: [12, 3.8, -18],
      target: [0, 1.5, isMountain ? 90 : 35],
      fov: 50,
    },
    {
      id: 'roof_profile',
      label: 'Roof Profile',
      position: [maxOuter * 1.25, maxTopY * 1.18, maxOuter * 0.6],
      target: [maxOuter * 0.55, maxTopY * 0.82, 0],
      fov: 44,
    },
  ];
}
