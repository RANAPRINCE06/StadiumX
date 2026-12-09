import { useEffect } from 'react';
import * as THREE from 'three';

export interface DigitalTwinModelProps {
  scene: THREE.Group;
  visible?: boolean;
  wireframe?: boolean;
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
}: DigitalTwinModelProps) {
  useEffect(() => {
    scene.visible = visible;
  }, [scene, visible]);

  useEffect(() => {
    applyWireframeToScene(scene, wireframe);
    return () => {
      applyWireframeToScene(scene, false);
    };
  }, [scene, wireframe]);

  return <primitive object={scene} dispose={null} />;
}
