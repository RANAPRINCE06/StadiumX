import { memo, useMemo } from 'react';
import * as THREE from 'three';
import type { IntelligenceOverlayLayers } from '@/features/analytics/analyticsTypes';
import type { CrowdDensityLevel, CrowdOverlayZoneMarker } from '@/features/operations/operationsTypes';

const DENSITY_COLORS: Record<CrowdDensityLevel, string> = {
  LOW: '#10B981',
  MODERATE: '#F59E0B',
  HIGH: '#F97316',
  CRITICAL: '#EF4444',
  UNAVAILABLE: '#64748B',
};

export interface IntelligenceMarkerPoint {
  id: string;
  label: string;
  position: [number, number, number];
  kind: 'predicted' | 'hotspot' | 'incident' | 'alert';
  valuePct?: number;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'INFO' | 'WARNING';
}

export interface CrowdFlowOverlayProps {
  visible: boolean;
  zones: readonly CrowdOverlayZoneMarker[];
  selectedZoneCode?: string | null;
  evacuationRoutePoints?: readonly [number, number, number][];
  isSimulatedEvacuation?: boolean;
  intelligenceLayers?: Partial<IntelligenceOverlayLayers>;
  intelligenceMarkers?: readonly IntelligenceMarkerPoint[];
  onSelectZone?: (zone: CrowdOverlayZoneMarker) => void;
}

/**
 * Isolated 3D operational crowd-flow & Phase 9 predictive intelligence overlay layer for NMS Digital Twin v2.
 * Renders completely independently from architectural bowl/chair/roof geometry
 * so the 47,904 instanced seats, PBR textures, LOD, and raycasting remain untouched.
 */
function CrowdFlowOverlayComponent({
  visible,
  zones,
  selectedZoneCode = null,
  evacuationRoutePoints = [],
  isSimulatedEvacuation = true,
  intelligenceLayers,
  intelligenceMarkers = [],
  onSelectZone,
}: CrowdFlowOverlayProps) {
  const layers: IntelligenceOverlayLayers = {
    historicalDensity: intelligenceLayers?.historicalDensity ?? true,
    predictedDensity: intelligenceLayers?.predictedDensity ?? false,
    congestionHotspots: intelligenceLayers?.congestionHotspots ?? false,
    gatePerformance: intelligenceLayers?.gatePerformance ?? true,
    incidentDistribution: intelligenceLayers?.incidentDistribution ?? false,
    alertLocations: intelligenceLayers?.alertLocations ?? false,
  };

  const routeCurveGeometry = useMemo(() => {
    if (!visible || evacuationRoutePoints.length < 2) return null;
    const vectors = evacuationRoutePoints.map(([x, y, z]) => new THREE.Vector3(x, y + 1.2, z));
    const curve = new THREE.CatmullRomCurve3(vectors);
    return new THREE.TubeGeometry(curve, Math.max(24, evacuationRoutePoints.length * 10), 0.75, 8, false);
  }, [visible, evacuationRoutePoints]);

  if (!visible) {
    return null;
  }

  const hasAnyLayer =
    zones.length > 0 || intelligenceMarkers.length > 0 || Boolean(routeCurveGeometry);
  if (!hasAnyLayer) {
    return null;
  }

  return (
    <group name="phase8-crowd-flow-overlay">
      {zones.map((zone) => {
        if (zone.isGate && !layers.gatePerformance) return null;
        if (!zone.isGate && !layers.historicalDensity) return null;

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

      {/* Phase 9 optional intelligence sub-layers (strictly separated from architectural geometry) */}
      {intelligenceMarkers.map((marker) => {
        if (marker.kind === 'predicted' && !layers.predictedDensity) return null;
        if (marker.kind === 'hotspot' && !layers.congestionHotspots) return null;
        if (marker.kind === 'incident' && !layers.incidentDistribution) return null;
        if (marker.kind === 'alert' && !layers.alertLocations) return null;

        const color =
          marker.kind === 'predicted'
            ? '#38BDF8'
            : marker.kind === 'hotspot'
              ? '#FB923C'
              : marker.kind === 'incident'
                ? '#F43F5E'
                : '#FACC15';

        return (
          <group
            key={marker.id}
            position={marker.position}
            name={`phase9-intel-${marker.kind}-${marker.id}`}
          >
            {marker.kind === 'predicted' ? (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.2, 0]}>
                <ringGeometry args={[12, 14.5, 32]} />
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={0.78}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
            ) : (
              <mesh position={[0, marker.kind === 'hotspot' ? 14 : 10, 0]}>
                <octahedronGeometry args={[marker.kind === 'hotspot' ? 4.2 : 2.8, 0]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={0.85}
                  transparent
                  opacity={0.88}
                  depthWrite={false}
                />
              </mesh>
            )}
          </group>
        );
      })}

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
