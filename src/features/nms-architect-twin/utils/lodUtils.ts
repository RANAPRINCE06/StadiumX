/**
 * Discrete 3-tier Level-of-Detail (LOD) utility for the Narendra Modi Stadium
 * Architectural 3D Digital Twin (v2).
 *
 * - LOD 1 (<= 135m from origin): Close-up engineering joints, fasteners, seat armrests/pedestals,
 *   concourse turnstile rotors, and turf boundary rope braids.
 * - LOD 2 (135m .. 265m): Balanced mid-range architectural & seating exploration.
 * - LOD 3 (> 265m): Aerial & site-context silhouette view with high-polygon micro-fasteners culled.
 */

export type NmsLodTier = 1 | 2 | 3;
export type NmsLodMode = 'auto' | NmsLodTier;

export const NMS_LOD_THRESHOLDS = {
  lod1MaxDistance: 135,
  lod2MaxDistance: 265,
  hysteresisMeters: 6,
} as const;

export function resolveLodFromDistance(
  distanceMeters: number,
  previousTier: NmsLodTier = 2,
): NmsLodTier {
  const { lod1MaxDistance, lod2MaxDistance, hysteresisMeters } = NMS_LOD_THRESHOLDS;

  if (previousTier === 1) {
    if (distanceMeters > lod2MaxDistance + hysteresisMeters) return 3;
    if (distanceMeters > lod1MaxDistance + hysteresisMeters) return 2;
    return 1;
  }

  if (previousTier === 2) {
    if (distanceMeters <= lod1MaxDistance - hysteresisMeters) return 1;
    if (distanceMeters > lod2MaxDistance + hysteresisMeters) return 3;
    return 2;
  }

  // previousTier === 3
  if (distanceMeters <= lod1MaxDistance - hysteresisMeters) return 1;
  if (distanceMeters <= lod2MaxDistance - hysteresisMeters) return 2;
  return 3;
}

export function getLodBadgeLabel(tier: NmsLodTier): string {
  if (tier === 1) return 'LOD 1 • Close-Up Engineering';
  if (tier === 2) return 'LOD 2 • Mid-Range Bowl';
  return 'LOD 3 • Aerial Context';
}
