import { memo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import type {
  NmsResolvedGateMarker,
  NmsResolvedSectionOverlay,
} from '../utils/spatialMappingUtils';

interface GateAndSectionOverlayProps {
  visible: boolean;
  gates: readonly NmsResolvedGateMarker[];
  selectedGateCode: string | null;
  selectedSection: NmsResolvedSectionOverlay | null;
  highlightedSeatWorldPos?: readonly [number, number, number] | null;
  isSeatVerified?: boolean;
  onSelectGate: (gate: NmsResolvedGateMarker) => void;
}

const CATEGORY_HEX: Record<NmsResolvedGateMarker['category'], string> = {
  spectator: '#10B981',
  vip: '#F59E0B',
  staff: '#38BDF8',
  emergency: '#F43F5E',
};

function GateAndSectionOverlayComponent({
  visible,
  gates,
  selectedGateCode,
  selectedSection,
  highlightedSeatWorldPos = null,
  isSeatVerified = false,
  onSelectGate,
}: GateAndSectionOverlayProps) {
  if (!visible) return null;

  return (
    <group name="nms-spatial-mapping-overlay">
      {gates.map((gate) => {
        const isSelected = selectedGateCode === gate.gateCode;
        const isLinkedToSelectedSection =
          selectedSection !== null &&
          (selectedSection.associatedGateCodes.includes(gate.gateCode) ||
            gate.associatedSectionCodes.some(
              (c) =>
                c.toUpperCase() === selectedSection.sectionCode.toUpperCase() ||
                (selectedSection.sectorId !== null &&
                  c.toUpperCase() === selectedSection.sectorId.toUpperCase()),
            ));
        const baseColor = CATEGORY_HEX[gate.category];
        const scale = isSelected ? 1.38 : isLinkedToSelectedSection ? 1.22 : 1.0;

        return (
          <group
            key={gate.id}
            position={[gate.worldPosition[0], gate.worldPosition[1], gate.worldPosition[2]]}
            scale={[scale, scale, scale]}
          >
            {/* Base beacon ring anchored onto podium promenade */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25, 0]}>
              <ringGeometry args={[2.1, 3.0, 24]} />
              <meshBasicMaterial
                color={isSelected ? '#FFFFFF' : baseColor}
                transparent
                opacity={isSelected ? 0.95 : isLinkedToSelectedSection ? 0.85 : 0.65}
              />
            </mesh>

            {/* Vertical architectural gate pylon marker */}
            <mesh
              position={[0, 3.6, 0]}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                onSelectGate(gate);
              }}
              onPointerOver={(e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                if (typeof document !== 'undefined') {
                  document.body.style.cursor = 'pointer';
                }
              }}
              onPointerOut={() => {
                if (typeof document !== 'undefined') {
                  document.body.style.cursor = 'auto';
                }
              }}
            >
              <cylinderGeometry args={[0.95, 1.35, 6.2, 12]} />
              <meshStandardMaterial
                color={baseColor}
                emissive={baseColor}
                emissiveIntensity={isSelected ? 1.45 : isLinkedToSelectedSection ? 1.05 : 0.55}
                roughness={0.3}
                metalness={0.25}
              />
            </mesh>

            {/* Top beacon cap */}
            <mesh position={[0, 7.6, 0]}>
              <octahedronGeometry args={[1.35, 0]} />
              <meshStandardMaterial
                color={isSelected ? '#F8FAFC' : baseColor}
                emissive={baseColor}
                emissiveIntensity={isSelected ? 1.8 : 0.9}
                roughness={0.2}
                metalness={0.35}
              />
            </mesh>
          </group>
        );
      })}

      {/* Section Spatial Center Beacon when a section overlay is focused */}
      {selectedSection && (
        <group
          position={[
            selectedSection.worldCenter[0],
            selectedSection.worldCenter[1],
            selectedSection.worldCenter[2],
          ]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.5, 0]}>
            <ringGeometry args={[3.4, 4.4, 32]} />
            <meshBasicMaterial
              color={selectedSection.isVerified ? '#10B981' : '#F59E0B'}
              transparent
              opacity={0.85}
            />
          </mesh>
        </group>
      )}

      {/* Linked Ticket Seat Marker Beacon */}
      {highlightedSeatWorldPos && (
        <group
          position={[
            highlightedSeatWorldPos[0],
            highlightedSeatWorldPos[1],
            highlightedSeatWorldPos[2],
          ]}
        >
          <mesh position={[0, 2.2, 0]}>
            <octahedronGeometry args={[1.1, 0]} />
            <meshStandardMaterial
              color={isSeatVerified ? '#10B981' : '#F59E0B'}
              emissive={isSeatVerified ? '#10B981' : '#F59E0B'}
              emissiveIntensity={1.6}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.35, 0]}>
            <ringGeometry args={[1.4, 2.1, 24]} />
            <meshBasicMaterial
              color={isSeatVerified ? '#34D399' : '#FBBF24'}
              transparent
              opacity={0.9}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

export const GateAndSectionOverlay = memo(GateAndSectionOverlayComponent);
