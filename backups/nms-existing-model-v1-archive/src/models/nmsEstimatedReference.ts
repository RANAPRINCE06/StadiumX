import * as THREE from 'three';
import type { StadiumDto } from '@/shared/types/venue';
import type { SelectedSeatTarget } from '../types/seatExploration';

export interface DigitalTwinLayerVisibility {
  groundAndPitch: boolean;
  lowerTier: boolean;
  upperTier: boolean;
  facadeAndPodium: boolean;
  roofCanopy: boolean;
}

export const DEFAULT_DIGITAL_TWIN_LAYER_VISIBILITY: DigitalTwinLayerVisibility = {
  groundAndPitch: true,
  lowerTier: true,
  upperTier: true,
  facadeAndPodium: true,
  roofCanopy: true,
};

export interface EstimatedStandSectorInfo {
  code: string;
  label: string;
  angleCenterDeg: number;
  lowerMeshName: string;
  upperMeshName: string;
  estimatedStandNote: string;
  provenanceStatus: 'ESTIMATED';
}

export const NMS_ESTIMATED_REFERENCE_MANIFEST = {
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  modelName: 'Narendra Modi Stadium — Approximate Visual Reference',
  modelVersion: '2.0.0-estimated',
  assetUrl: '/models/nms-ahm-estimated-v1.glb',
  manifestPath: '/models/nms-ahm-estimated-v1.manifest.json',
  format: 'glb' as const,
  provenanceStatus: 'ESTIMATED' as const,
  referenceOnly: true,
  verifiedOperationalDigitalTwin: false,
  coordinateFrame: 'THREE_JS_Y_UP' as const,
  coordinateUnits: 'METERS' as const,
  checksumSha256:
    '0f7dc4e4519619bee65c2505b6fbc0125709174f2ed9d9991d8878abd6e7db36',
  fileSizeBytes: 4427992,
  meshCount: 53,
  triangleCount: 40308,
  instancedSeatUnits: { lower: 4752, upper: 8064, total: 12816 },
  boundsMeters: { x: 392, y: 43.98, z: 490 },
} as const;

export const NMS_ESTIMATED_SECTORS: readonly EstimatedStandSectorInfo[] = [
  {
    code: 'N',
    label: 'North End (Estimated Sector)',
    angleCenterDeg: -90,
    lowerMeshName: 'BLOCK_LOWER_N',
    upperMeshName: 'BLOCK_UPPER_N',
    estimatedStandNote: 'North plaza arrival & reliance-side visual zone',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'NNE',
    label: 'North-Northeast Sector (Estimated)',
    angleCenterDeg: -60,
    lowerMeshName: 'BLOCK_LOWER_NNE',
    upperMeshName: 'BLOCK_UPPER_NNE',
    estimatedStandNote: 'Estimated northeast bowl curve',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'ENE',
    label: 'East-Northeast Sector (Estimated)',
    angleCenterDeg: -30,
    lowerMeshName: 'BLOCK_LOWER_ENE',
    upperMeshName: 'BLOCK_UPPER_ENE',
    estimatedStandNote: 'Estimated east curve transition',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'E',
    label: 'East Stand (Estimated Sector)',
    angleCenterDeg: 0,
    lowerMeshName: 'BLOCK_LOWER_E',
    upperMeshName: 'BLOCK_UPPER_E',
    estimatedStandNote: 'Square-of-wicket East viewing arc',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'ESE',
    label: 'East-Southeast Sector (Estimated)',
    angleCenterDeg: 30,
    lowerMeshName: 'BLOCK_LOWER_ESE',
    upperMeshName: 'BLOCK_UPPER_ESE',
    estimatedStandNote: 'Estimated southeast bowl curve',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'SSE',
    label: 'South-Southeast Sector (Estimated)',
    angleCenterDeg: 60,
    lowerMeshName: 'BLOCK_LOWER_SSE',
    upperMeshName: 'BLOCK_UPPER_SSE',
    estimatedStandNote: 'Estimated south curve transition',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'S',
    label: 'South End (Estimated Sector)',
    angleCenterDeg: 90,
    lowerMeshName: 'BLOCK_LOWER_S',
    upperMeshName: 'BLOCK_UPPER_S',
    estimatedStandNote: 'Straight South boundary visual zone',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'SSW',
    label: 'South-Southwest Sector (Estimated)',
    angleCenterDeg: 120,
    lowerMeshName: 'BLOCK_LOWER_SSW',
    upperMeshName: 'BLOCK_UPPER_SSW',
    estimatedStandNote: 'Estimated southwest bowl curve',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'WSW',
    label: 'West-Southwest Sector (Estimated)',
    angleCenterDeg: 150,
    lowerMeshName: 'BLOCK_LOWER_WSW',
    upperMeshName: 'BLOCK_UPPER_WSW',
    estimatedStandNote: 'Estimated west-south pavilion flank',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'W',
    label: 'West Clubhouse Flank (Estimated)',
    angleCenterDeg: 180,
    lowerMeshName: 'BLOCK_LOWER_W',
    upperMeshName: 'BLOCK_UPPER_W',
    estimatedStandNote: 'Clubhouse & corporate box pavilion alignment',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'WNW',
    label: 'West-Northwest Sector (Estimated)',
    angleCenterDeg: 210,
    lowerMeshName: 'BLOCK_LOWER_WNW',
    upperMeshName: 'BLOCK_UPPER_WNW',
    estimatedStandNote: 'Estimated west-north pavilion flank',
    provenanceStatus: 'ESTIMATED',
  },
  {
    code: 'NNW',
    label: 'North-Northwest Sector (Estimated)',
    angleCenterDeg: 240,
    lowerMeshName: 'BLOCK_LOWER_NNW',
    upperMeshName: 'BLOCK_UPPER_NNW',
    estimatedStandNote: 'Estimated northwest bowl curve',
    provenanceStatus: 'ESTIMATED',
  },
];

const LAYER_NODE_MAP: Readonly<Record<keyof DigitalTwinLayerVisibility, string>> = {
  groundAndPitch: 'Ground_And_Pitch',
  lowerTier: 'Lower_Tier_Bowl',
  upperTier: 'Upper_Tier_Bowl',
  facadeAndPodium: 'Hospitality_And_Facade',
  roofCanopy: 'Roof_Canopy',
};

export function findEstimatedSectorByMeshName(meshName: string | null | undefined): {
  sector: EstimatedStandSectorInfo;
  tier: 'LOWER' | 'UPPER';
} | null {
  if (!meshName) return null;
  for (const sector of NMS_ESTIMATED_SECTORS) {
    if (sector.lowerMeshName === meshName) {
      return { sector, tier: 'LOWER' };
    }
    if (sector.upperMeshName === meshName) {
      return { sector, tier: 'UPPER' };
    }
  }
  return null;
}

export function isSelectableStandBlockName(name: string): boolean {
  return name.startsWith('BLOCK_LOWER_') || name.startsWith('BLOCK_UPPER_');
}

export function applyLayerVisibilityToScene(
  root: THREE.Object3D,
  layers: DigitalTwinLayerVisibility,
): void {
  const nameToVisible = new Map<string, boolean>();
  (Object.keys(LAYER_NODE_MAP) as Array<keyof DigitalTwinLayerVisibility>).forEach(
    (key) => {
      nameToVisible.set(LAYER_NODE_MAP[key], layers[key]);
    },
  );

  root.traverse((obj) => {
    const mapped = nameToVisible.get(obj.name);
    if (typeof mapped === 'boolean') {
      obj.visible = mapped;
    }
  });
}

const isolatedBlockMeshes = new WeakSet<THREE.Mesh>();
const originalEmissiveColors = new WeakMap<THREE.Material, THREE.Color>();
const originalEmissiveIntensities = new WeakMap<THREE.Material, number>();
const originalInstanceColors = new WeakMap<THREE.InstancedMesh, Float32Array>();
const CYAN_SEAT_HIGHLIGHT = new THREE.Color(0x22d3ee);
const GOLD_SEAT_HIGHLIGHT = new THREE.Color(0xfacc15);

export function applySectorHighlightToScene(
  root: THREE.Object3D,
  selectedBlockName: string | null,
  selectedSeatTarget: SelectedSeatTarget | null = null,
): void {
  root.traverse((obj) => {
    // Highlight matching instanced seat units in Lower_Seat_Instances / Upper_Seat_Instances
    if (obj instanceof THREE.InstancedMesh && obj.instanceColor) {
      const ranges = obj.userData?.sectorBlockRanges as
        | Record<string, [number, number]>
        | undefined;
      if (!ranges) return;

      if (!originalInstanceColors.has(obj)) {
        originalInstanceColors.set(
          obj,
          new Float32Array(obj.instanceColor.array as Float32Array),
        );
      }
      const baseline = originalInstanceColors.get(obj)!;
      (obj.instanceColor.array as Float32Array).set(baseline);

      const matchRange = selectedBlockName ? ranges[selectedBlockName] : undefined;
      if (matchRange) {
        const [start, count] = matchRange;
        for (let i = start; i < start + count; i++) {
          obj.setColorAt(i, CYAN_SEAT_HIGHLIGHT);
        }
      }

      if (
        selectedSeatTarget &&
        selectedSeatTarget.meshName === obj.name &&
        selectedSeatTarget.instanceId >= 0 &&
        selectedSeatTarget.instanceId < obj.count
      ) {
        obj.setColorAt(selectedSeatTarget.instanceId, GOLD_SEAT_HIGHLIGHT);
      }

      obj.instanceColor.needsUpdate = true;
      return;
    }

    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    if (!isSelectableStandBlockName(obj.name)) return;

    // GLTFExporter deduplicates identical materials across blocks; clone per selectable block
    // once so highlighting one sector never leaks onto sibling same-color stands.
    if (!isolatedBlockMeshes.has(obj)) {
      obj.material = Array.isArray(obj.material)
        ? obj.material.map((m) => m.clone())
        : obj.material.clone();
      isolatedBlockMeshes.add(obj);
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isSelected = selectedBlockName !== null && obj.name === selectedBlockName;

    for (const mat of mats) {
      const stdMat = mat as THREE.MeshStandardMaterial;
      if (!stdMat.emissive) continue;

      if (!originalEmissiveColors.has(mat)) {
        originalEmissiveColors.set(mat, stdMat.emissive.clone());
        originalEmissiveIntensities.set(mat, stdMat.emissiveIntensity ?? 1);
      }

      if (isSelected) {
        stdMat.emissive.setHex(0x22d3ee);
        stdMat.emissiveIntensity = 0.6;
      } else {
        const origColor = originalEmissiveColors.get(mat);
        if (origColor) stdMat.emissive.copy(origColor);
        stdMat.emissiveIntensity = originalEmissiveIntensities.get(mat) ?? 1;
      }
      stdMat.needsUpdate = true;
    }
  });
}

/**
 * Builds an explicit reference-only stadium descriptor from the static NMS-AHM
 * reference manifest so the approximate 3D viewer can be launched independently
 * without fabricating verified Spring Boot catalog records or spatial coordinates.
 */
export function createNmsEstimatedReferenceStadiumDescriptor(): StadiumDto {
  return {
    id: 'reference-only:nms-ahm-estimated',
    code: NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode,
    slug: null,
    name: NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumName,
    description:
      'Approximate visual reference model (ESTIMATED provenance) reconstructed from public architectural & photographic references. Offline preview only — not a verified Spring Boot spatial catalog entry.',
    city: 'Ahmedabad',
    state: null,
    country: 'India',
    address: null,
    timezone: null,
    status: 'ESTIMATED_REFERENCE_ONLY',
    totalCapacity: 0,
    latitude: null,
    longitude: null,
    model3dManifestUrl: null,
    model3dDracoVersion: null,
    createdAt: '2026-12-01T00:00:00Z',
  };
}
