import { memo } from 'react';
import * as THREE from 'three';

export interface FanOverlayFacilityPin {
  id: string;
  name: string;
  category: string;
  position: [number, number, number];
  accessible: boolean;
  dataOrigin: string;
}

export interface FanOverlayMeetingPointPin {
  id: string;
  label: string;
  groupName: string;
  position: [number, number, number];
  dataOrigin: string;
}

export interface FanOverlayLayerProps {
  visible: boolean;
  facilities?: readonly FanOverlayFacilityPin[];
  meetingPoints?: readonly FanOverlayMeetingPointPin[];
  onSelectFacility?: (facility: FanOverlayFacilityPin) => void;
  onSelectMeetingPoint?: (mp: FanOverlayMeetingPointPin) => void;
}

/**
 * Isolated Phase 10 fan-facing 3D overlay layer (verified facilities + authorized group meeting points).
 * Strictly separated from architectural bowl, roof, textures, 47,904 spectator chairs, LOD, and raycasting.
 * Only renders pins that carry persisted finite coordinates — never invents positions.
 */
function FanOverlayLayerComponent({
  visible,
  facilities = [],
  meetingPoints = [],
  onSelectFacility,
  onSelectMeetingPoint,
}: FanOverlayLayerProps) {
  if (!visible || (facilities.length === 0 && meetingPoints.length === 0)) {
    return null;
  }

  return (
    <group name="phase10-fan-overlay-layer">
      {facilities.map((fac) => (
        <group
          key={`fac-${fac.id}`}
          position={fac.position}
          name={`fan-facility-${fac.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectFacility?.(fac);
          }}
        >
          <mesh position={[0, 5.5, 0]}>
            <octahedronGeometry args={[2.4, 0]} />
            <meshStandardMaterial
              color={fac.accessible ? '#38BDF8' : '#10B981'}
              emissive={fac.accessible ? '#38BDF8' : '#10B981'}
              emissiveIntensity={0.8}
              transparent
              opacity={0.9}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4, 0]}>
            <ringGeometry args={[2.6, 3.6, 20]} />
            <meshBasicMaterial
              color={fac.accessible ? '#38BDF8' : '#10B981'}
              transparent
              opacity={0.65}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {meetingPoints.map((mp) => (
        <group
          key={`mp-${mp.id}`}
          position={mp.position}
          name={`fan-meeting-point-${mp.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectMeetingPoint?.(mp);
          }}
        >
          <mesh position={[0, 9, 0]}>
            <coneGeometry args={[2.8, 6.2, 8]} />
            <meshStandardMaterial
              color="#A855F7"
              emissive="#A855F7"
              emissiveIntensity={0.9}
              transparent
              opacity={0.92}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.45, 0]}>
            <ringGeometry args={[3.8, 4.8, 24]} />
            <meshBasicMaterial
              color="#C084FC"
              transparent
              opacity={0.8}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export const FanOverlayLayer = memo(FanOverlayLayerComponent);
