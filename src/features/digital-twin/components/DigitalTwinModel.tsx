import { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  applyLayerVisibilityToScene,
  applySectorHighlightToScene,
  isSelectableStandBlockName,
  type DigitalTwinLayerVisibility,
} from '../models/nmsEstimatedReference';
import type { SelectedSeatTarget } from '../types/seatExploration';
import { isSeatInstancesMeshName } from '../utils/seatExplorationUtils';

export interface DigitalTwinModelProps {
  scene: THREE.Group;
  visible?: boolean;
  wireframe?: boolean;
  layerVisibility?: DigitalTwinLayerVisibility;
  selectedBlockName?: string | null;
  onSelectBlock?: (meshName: string | null) => void;
  selectedSeatTarget?: SelectedSeatTarget | null;
  onSelectSeat?: (target: SelectedSeatTarget) => void;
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
  selectedSeatTarget = null,
  onSelectSeat,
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
    applySectorHighlightToScene(
      scene,
      selectedBlockName ?? null,
      selectedSeatTarget ?? null,
    );
    return () => {
      applySectorHighlightToScene(scene, null, null);
    };
  }, [scene, selectedBlockName, selectedSeatTarget]);

  const isInteractiveSelectionEnabled = Boolean(onSelectSeat || onSelectBlock);
  const previousCursorRef = useRef<string | null>(null);
  const isHoveringRef = useRef(false);

  const restoreBodyCursor = useCallback(() => {
    if (typeof document === 'undefined' || !isHoveringRef.current) {
      return;
    }
    document.body.style.cursor = previousCursorRef.current ?? '';
    previousCursorRef.current = null;
    isHoveringRef.current = false;
  }, []);

  const applyHoverPointerCursor = useCallback(() => {
    if (typeof document === 'undefined') {
      return;
    }
    if (!isHoveringRef.current) {
      previousCursorRef.current = document.body.style.cursor;
      isHoveringRef.current = true;
    }
    document.body.style.cursor = 'pointer';
  }, []);

  // Ensure hover cursor never remains stuck if component unmounts, viewer disables/hides, or scene changes.
  useEffect(() => {
    if (!visible || !isInteractiveSelectionEnabled) {
      restoreBodyCursor();
    }
    return () => {
      restoreBodyCursor();
    };
  }, [scene, visible, isInteractiveSelectionEnabled, restoreBodyCursor]);

  return (
    <primitive
      object={scene}
      dispose={null}
      onPointerOver={
        isInteractiveSelectionEnabled && visible
          ? (event: { object?: THREE.Object3D; stopPropagation: () => void }) => {
              const name = event.object?.name ?? '';
              if (
                (isSeatInstancesMeshName(name) && onSelectSeat) ||
                (isSelectableStandBlockName(name) && onSelectBlock)
              ) {
                event.stopPropagation();
                applyHoverPointerCursor();
              }
            }
          : undefined
      }
      onPointerOut={
        isInteractiveSelectionEnabled
          ? () => {
              restoreBodyCursor();
            }
          : undefined
      }
      onClick={
        isInteractiveSelectionEnabled
          ? (event: {
              object?: THREE.Object3D;
              instanceId?: number;
              delta?: number;
              stopPropagation: () => void;
            }) => {
              if ((event.delta ?? 0) > 6) {
                return;
              }
              const obj = event.object;
              const name = obj?.name ?? '';

              if (
                obj instanceof THREE.InstancedMesh &&
                isSeatInstancesMeshName(name) &&
                typeof event.instanceId === 'number' &&
                onSelectSeat
              ) {
                event.stopPropagation();
                onSelectSeat({ meshName: name, instanceId: event.instanceId });
                return;
              }

              if (isSelectableStandBlockName(name) && onSelectBlock) {
                event.stopPropagation();
                onSelectBlock(name);
              }
            }
          : undefined
      }
    />
  );
}
