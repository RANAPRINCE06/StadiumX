import { useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import type { DigitalTwinSpatialOverlayItem } from '../types/digitalTwin';

export interface DigitalTwinOverlayMarkersProps {
  markers: readonly DigitalTwinSpatialOverlayItem[];
  selectedOverlayId: string | null;
  onSelectOverlay?: (overlayId: string) => void;
}

/**
 * Renders distinct geometric beacon pins for VERIFIED / PUBLISHED gates & facilities
 * in Three.js Y-up coordinates, intentionally visually separate from architectural meshes.
 */
export function DigitalTwinOverlayMarkers({
  markers,
  selectedOverlayId,
  onSelectOverlay,
}: DigitalTwinOverlayMarkersProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (markers.length === 0) {
    return null;
  }

  return (
    <group name="verified-spatial-overlays">
      {markers.map((marker) => {
        if (!marker.threeJsCoordinates) {
          return null;
        }
        const { x, y, z } = marker.threeJsCoordinates;
        const isSelected = selectedOverlayId === marker.id;
        const isHovered = hoveredId === marker.id;
        const pinScale = isSelected ? 1.45 : isHovered ? 1.2 : 1;
        const color =
          isSelected
            ? '#34d399'
            : marker.category === 'gates'
              ? '#00d2ff'
              : '#f59e0b';

        const handleClick = (event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          onSelectOverlay?.(marker.id);
        };

        return (
          <group
            key={marker.id}
            position={[x, y + 1.5, z]}
            scale={[pinScale, pinScale, pinScale]}
            onClick={handleClick}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredId(marker.id);
              if (typeof document !== 'undefined') {
                document.body.style.cursor = 'pointer';
              }
            }}
            onPointerOut={() => {
              setHoveredId((prev) => (prev === marker.id ? null : prev));
              if (typeof document !== 'undefined') {
                document.body.style.cursor = 'auto';
              }
            }}
          >
            {marker.category === 'gates' ? (
              <mesh>
                <octahedronGeometry args={[1.35, 0]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={isSelected ? 0.55 : 0.25}
                />
              </mesh>
            ) : (
              <mesh>
                <boxGeometry args={[2.1, 2.1, 2.1]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={isSelected ? 0.55 : 0.25}
                />
              </mesh>
            )}

            {isSelected && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.2, 0]}>
                <ringGeometry args={[1.9, 2.6, 24]} />
                <meshBasicMaterial color="#34d399" />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
