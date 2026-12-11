import * as THREE from 'three';
import type { StadiumDto } from '@/shared/types/venue';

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
  modelVersion: '1.0.0-estimated',
  assetUrl: '/models/nms-ahm-estimated-v1.glb',
  manifestPath: '/models/nms-ahm-estimated-v1.manifest.json',
  format: 'glb' as const,
  provenanceStatus: 'ESTIMATED' as const,
  referenceOnly: true,
  verifiedOperationalDigitalTwin: false,
  coordinateFrame: 'THREE_JS_Y_UP' as const,
  coordinateUnits: 'METERS' as const,
  checksumSha256:
    '4130a629c9ebb3e3dfc8216b28f0f9640aaabc9d618c847b5537ce10bb4c9dd0',
  fileSizeBytes: 615508,
  meshCount: 39,
  triangleCount: 20159,
  boundsMeters: { x: 296, y: 41.44, z: 373.65 },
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

export function applySectorHighlightToScene(
  root: THREE.Object3D,
  selectedBlockName: string | null,
): void {
  root.traverse((obj) => {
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
