import { useEffect } from 'react';
import * as THREE from 'three';
import {
  applyLayerVisibilityToScene,
  applySectorHighlightToScene,
  isSelectableStandBlockName,
  type DigitalTwinLayerVisibility,
} from '../models/nmsEstimatedReference';

export interface DigitalTwinModelProps {
  scene: THREE.Group;
  visible?: boolean;
  wireframe?: boolean;
  layerVisibility?: DigitalTwinLayerVisibility;
  selectedBlockName?: string | null;
  onSelectBlock?: (meshName: string | null) => void;
}

const originalWireframeFlags = new WeakMap<THREE.Material, boolean>();

function applyWireframeToScene(root: THREE.Group, wireframe: boolean): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        const wireframeCapable = mat as THREE.Material & { wireframe?: boolean };
        if (typeof wireframeCapable.wireframe === 'boolean') {
          if (!originalWireframeFlags.has(mat)) {
            originalWireframeFlags.set(mat, wireframeCapable.wireframe);
          }
          wireframeCapable.wireframe = wireframe
            ? true
            : (originalWireframeFlags.get(mat) ?? false);
          mat.needsUpdate = true;
        }
      }
    }
  });
}

export function DigitalTwinModel({
  scene,
  visible = true,
  wireframe = false,
  layerVisibility,
  selectedBlockName = null,
  onSelectBlock,
}: DigitalTwinModelProps) {
  useEffect(() => {
    scene.visible = visible;
  }, [scene, visible]);

  useEffect(() => {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.receiveShadow = obj.name !== 'PTFE_Tensile_Membrane_Canopy';
        obj.castShadow = !(obj instanceof THREE.InstancedMesh) && obj.name !== 'Turf_Outfield_Oval' && obj.name !== 'Exterior_Site_Plaza_Base';
      }
    });
  }, [scene]);

  useEffect(() => {
    applyWireframeToScene(scene, wireframe);
    return () => {
      applyWireframeToScene(scene, false);
    };
  }, [scene, wireframe]);

  useEffect(() => {
    if (!layerVisibility) {
      return;
    }
    applyLayerVisibilityToScene(scene, layerVisibility);
  }, [scene, layerVisibility]);

  useEffect(() => {
    applySectorHighlightToScene(scene, selectedBlockName ?? null);
    return () => {
      applySectorHighlightToScene(scene, null);
    };
  }, [scene, selectedBlockName]);

  return (
    <primitive
      object={scene}
      dispose={null}
      onClick={
        onSelectBlock
          ? (event: { object?: THREE.Object3D; stopPropagation: () => void }) => {
              const name = event.object?.name ?? '';
              if (isSelectableStandBlockName(name)) {
                event.stopPropagation();
                onSelectBlock(name);
              }
            }
          : undefined
      }
    />
  );
}
