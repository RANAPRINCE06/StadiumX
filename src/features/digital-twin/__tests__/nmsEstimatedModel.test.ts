import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import DigitalTwinViewer from '../components/DigitalTwinViewer';
import {
  DEFAULT_DIGITAL_TWIN_LAYER_VISIBILITY,
  NMS_ESTIMATED_REFERENCE_MANIFEST,
  NMS_ESTIMATED_SECTORS,
  applyLayerVisibilityToScene,
  applySectorHighlightToScene,
  findEstimatedSectorByMeshName,
} from '../models/nmsEstimatedReference';
import { validateDigitalTwinAsset } from '../utils/digitalTwinModelValidation';
import type { StadiumDto } from '@/shared/types/venue';

const NMS_STADIUM: StadiumDto = {
  id: '018f0000-0000-7000-8000-000000000001',
  code: 'NMS-AHM',
  slug: 'narendra-modi-stadium-ahmedabad',
  name: 'Narendra Modi Stadium',
  description: 'Motera cricket stadium in Ahmedabad.',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  address: 'Stadium Rd, Motera, Ahmedabad',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  totalCapacity: 132000,
  latitude: 23.0917,
  longitude: 72.5975,
  model3dManifestUrl: null,
  model3dDracoVersion: null,
  createdAt: '2026-12-01T00:00:00Z',
};

describe('Narendra Modi Stadium (NMS-AHM) Approximate 3D Reconstruction & Validation', () => {
  it('verifies public/models/nms-ahm-estimated-v1.glb binary header, size, SHA-256, and manifest parity', () => {
    const glbPath = resolve(process.cwd(), 'public/models/nms-ahm-estimated-v1.glb');
    const manifestPath = resolve(
      process.cwd(),
      'public/models/nms-ahm-estimated-v1.manifest.json',
    );

    const glbBytes = readFileSync(glbPath);
    const manifestJson = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      provenanceStatus: string;
      referenceOnly: boolean;
      verifiedOperationalDigitalTwin: boolean;
      checksumSha256: string;
      fileSizeBytes: number;
      triangleCount: number;
      meshCount: number;
    };

    // glTF binary magic header ('glTF' = 0x46546C67) and version 2
    expect(glbBytes.readUInt32LE(0)).toBe(0x46546c67);
    expect(glbBytes.readUInt32LE(4)).toBe(2);
    expect(glbBytes.byteLength).toBe(NMS_ESTIMATED_REFERENCE_MANIFEST.fileSizeBytes);
    expect(glbBytes.byteLength).toBe(manifestJson.fileSizeBytes);

    const actualSha256 = createHash('sha256').update(glbBytes).digest('hex');
    expect(actualSha256).toBe(NMS_ESTIMATED_REFERENCE_MANIFEST.checksumSha256);
    expect(actualSha256).toBe(manifestJson.checksumSha256);

    expect(manifestJson.provenanceStatus).toBe('ESTIMATED');
    expect(manifestJson.referenceOnly).toBe(true);
    expect(manifestJson.verifiedOperationalDigitalTwin).toBe(false);
    expect(manifestJson.meshCount).toBe(53);
    expect(manifestJson.triangleCount).toBeLessThan(45000);
  });

  it('parses the binary GLB with Three.js GLTFLoader and verifies architectural groups, layer visibility, and section highlighting', async () => {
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

    const names = new Set<string>();
    let meshCount = 0;
    gltf.scene.traverse((obj) => {
      if (obj.name) names.add(obj.name);
      if (obj instanceof THREE.Mesh) meshCount += 1;
    });

    expect(meshCount).toBe(53);
    expect(names.has('Ground_And_Pitch')).toBe(true);
    expect(names.has('Lower_Tier_Bowl')).toBe(true);
    expect(names.has('Upper_Tier_Bowl')).toBe(true);
    expect(names.has('Hospitality_And_Facade')).toBe(true);
    expect(names.has('Roof_Canopy')).toBe(true);
    expect(names.has('PTFE_Tensile_Membrane_Canopy')).toBe(true);
    expect(names.has('Roof_Inner_Tension_Ring')).toBe(true);
    expect(names.has('Corporate_Box_Mullions_76')).toBe(true);
    expect(names.has('Lower_Bowl_Vomitories')).toBe(true);
    expect(names.has('Upper_Bowl_Vomitories')).toBe(true);
    expect(names.has('Exterior_YColumns_42Bays')).toBe(true);
    expect(names.has('Exterior_Roof_PipePiers_42Bays')).toBe(true);
    expect(names.has('North_South_Sightscreens')).toBe(true);
    expect(names.has('West_Pavilion_Clubhouse')).toBe(true);

    const lowerSeats = gltf.scene.getObjectByName('Lower_Seat_Instances');
    const upperSeats = gltf.scene.getObjectByName('Upper_Seat_Instances');
    expect(lowerSeats).toBeInstanceOf(THREE.InstancedMesh);
    expect(upperSeats).toBeInstanceOf(THREE.InstancedMesh);
    expect((lowerSeats as THREE.InstancedMesh).count).toBe(4752);
    expect((upperSeats as THREE.InstancedMesh).count).toBe(8064);

    for (const sector of NMS_ESTIMATED_SECTORS) {
      expect(names.has(sector.lowerMeshName)).toBe(true);
      expect(names.has(sector.upperMeshName)).toBe(true);
    }

    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const size = new THREE.Vector3();
    bounds.getSize(size);
    expect(size.x).toBeGreaterThan(280);
    expect(size.y).toBeGreaterThan(38);
    expect(size.z).toBeGreaterThan(340);

    // Layer visibility toggles
    applyLayerVisibilityToScene(gltf.scene, {
      ...DEFAULT_DIGITAL_TWIN_LAYER_VISIBILITY,
      roofCanopy: false,
      upperTier: false,
    });
    expect(gltf.scene.getObjectByName('Roof_Canopy')?.visible).toBe(false);
    expect(gltf.scene.getObjectByName('Upper_Tier_Bowl')?.visible).toBe(false);
    expect(gltf.scene.getObjectByName('Lower_Tier_Bowl')?.visible).toBe(true);
    expect(gltf.scene.getObjectByName('Ground_And_Pitch')?.visible).toBe(true);

    // Approximate sector highlight & clear (isolated per block + instanced seat ranges)
    const lowerInstMesh = lowerSeats as THREE.InstancedMesh;
    const origColor = new THREE.Color();
    lowerInstMesh.getColorAt(0, origColor);
    const origHexBeforeHighlight = origColor.getHex();

    applySectorHighlightToScene(gltf.scene, 'BLOCK_LOWER_N');
    const northBlock = gltf.scene.getObjectByName('BLOCK_LOWER_N') as THREE.Mesh;
    const southBlock = gltf.scene.getObjectByName('BLOCK_LOWER_S') as THREE.Mesh;
    expect((northBlock.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(
      0x22d3ee,
    );
    expect((northBlock.material as THREE.MeshStandardMaterial).emissiveIntensity).toBeCloseTo(
      0.6,
      2,
    );
    expect((southBlock.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(0x000000);

    const highlightedColor = new THREE.Color();
    lowerInstMesh.getColorAt(0, highlightedColor);
    expect(highlightedColor.getHex()).toBe(0x22d3ee);

    applySectorHighlightToScene(gltf.scene, null);
    expect((northBlock.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(0x000000);
    lowerInstMesh.getColorAt(0, highlightedColor);
    expect(highlightedColor.getHex()).toBe(origHexBeforeHighlight);
    expect(findEstimatedSectorByMeshName('BLOCK_UPPER_E')?.tier).toBe('UPPER');
  });

  it('never promotes ESTIMATED NMS model to verified public status and preserves honest empty state by default', () => {
    const publicValidation = validateDigitalTwinAsset({
      readiness3D: null,
      explicitAsset: {
        assetUrl: NMS_ESTIMATED_REFERENCE_MANIFEST.assetUrl,
        format: NMS_ESTIMATED_REFERENCE_MANIFEST.format,
        provenanceStatus: NMS_ESTIMATED_REFERENCE_MANIFEST.provenanceStatus,
        checksumSha256: NMS_ESTIMATED_REFERENCE_MANIFEST.checksumSha256,
      },
      allowOperatorPreview: false,
    });
    expect(publicValidation.canRenderPublicVerified).toBe(false);
    expect(publicValidation.canRenderCanvas).toBe(false);
    expect(publicValidation.status).toBe('unverified_blocked');

    const html = renderToStaticMarkup(
      createElement(DigitalTwinViewer, {
        stadium: NMS_STADIUM,
        levels: [],
        selectedLevelId: null,
        readiness3D: null,
        coordinateReferenceState: null,
        webglSupportedOverride: true,
      }),
    );
    expect(html).toContain('3D Digital Twin Not Yet Published');
    expect(html).toContain('Launch Reference 3D Model (ESTIMATED)');
    expect(html).not.toContain('digital-twin-canvas-container');
  });
});
