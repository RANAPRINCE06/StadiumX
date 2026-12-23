import { memo, useMemo } from 'react';
import * as THREE from 'three';
import type { CrowdDensityLevel, CrowdOverlayZoneMarker } from '@/features/operations/operationsTypes';

const DENSITY_COLORS: Record<CrowdDensityLevel, string> = {
  LOW: '#10B981',
  MODERATE: '#F59E0B',
  HIGH: '#F97316',
  CRITICAL: '#EF4444',
  UNAVAILABLE: '#64748B',
};

export interface CrowdFlowOverlayProps {
  visible: boolean;
  zones: readonly CrowdOverlayZoneMarker[];
  selectedZoneCode?: string | null;
  evacuationRoutePoints?: readonly [number, number, number][];
  isSimulatedEvacuation?: boolean;
  onSelectZone?: (zone: CrowdOverlayZoneMarker) => void;
}

/**
 * Isolated 3D operational crowd-flow overlay layer for NMS Digital Twin v2.
 * Renders completely independently from architectural bowl/chair/roof geometry
 * so the 47,904 instanced seats, PBR textures, LOD, and raycasting remain untouched.
 */
function CrowdFlowOverlayComponent({
  visible,
  zones,
  selectedZoneCode = null,
  evacuationRoutePoints = [],
  isSimulatedEvacuation = true,
  onSelectZone,
}: CrowdFlowOverlayProps) {
  const routeCurveGeometry = useMemo(() => {
    if (!visible || evacuationRoutePoints.length < 2) return null;
    const vectors = evacuationRoutePoints.map(([x, y, z]) => new THREE.Vector3(x, y + 1.2, z));
    const curve = new THREE.CatmullRomCurve3(vectors);
    return new THREE.TubeGeometry(curve, Math.max(24, evacuationRoutePoints.length * 10), 0.75, 8, false);
  }, [visible, evacuationRoutePoints]);

  if (!visible || zones.length === 0) {
    return null;
  }

  return (
    <group name="phase8-crowd-flow-overlay">
      {zones.map((zone) => {
        const isSelected = selectedZoneCode === zone.zoneCode;
        const color = zone.restricted
          ? '#A855F7'
          : zone.gateStatus === 'CLOSED'
            ? '#EF4444'
            : DENSITY_COLORS[zone.densityLevel];
        const radius = zone.isGate ? 6.5 : 16;
        const height = zone.isGate ? 5 : Math.max(4, Math.min(20, zone.densityPct * 0.2));

        return (
          <group
            key={zone.zoneCode}
            position={zone.position}
            name={`crowd-zone-${zone.zoneCode}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone?.(zone);
            }}
          >
            {/* Semi-transparent operational zone volume */}
            <mesh position={[0, height / 2, 0]}>
              <cylinderGeometry args={[radius * 0.72, radius, height, 24]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={isSelected ? 0.9 : 0.4}
                transparent
                opacity={isSelected ? 0.56 : 0.34}
                depthWrite={false}
              />
            </mesh>

            {/* Crisp outer operational boundary ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.35, 0]}>
              <ringGeometry args={[radius * 0.96, radius * 1.12, 32]} />
              <meshBasicMaterial
                color={isSelected ? '#FFFFFF' : color}
                transparent
                opacity={isSelected ? 0.95 : 0.7}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Emergency evacuation route ribbon (visually distinguishes simulated vs verified) */}
      {routeCurveGeometry && (
        <mesh geometry={routeCurveGeometry} name="phase8-evacuation-route-ribbon">
          <meshStandardMaterial
            color={isSimulatedEvacuation ? '#F59E0B' : '#06B6D4'}
            emissive={isSimulatedEvacuation ? '#F59E0B' : '#06B6D4'}
            emissiveIntensity={0.8}
            transparent
            opacity={0.78}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

export const CrowdFlowOverlay = memo(CrowdFlowOverlayComponent);
