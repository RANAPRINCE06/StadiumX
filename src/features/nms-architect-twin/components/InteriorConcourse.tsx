import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  NMS_ARCHITECTURAL_SPEC,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';
import type { NmsLodTier } from '../utils/lodUtils';

interface InteriorConcourseProps {
  visible: boolean;
  lightingMode: NmsLightingPresetId;
  lodTier: NmsLodTier;
  textures: NmsProceduralTextureSet;
  selectedZoneId: NmsArchitecturalZoneId | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
}

/**
 * Renders 3D operational spectator infrastructure across Narendra Modi Stadium's
 * perimeter podium and mid-tier concourses:
 * - Covered concourse circulation arcade & illuminated ceiling guide strips
 * - 12 3D Food & Beverage concession outlet pavilions with menu fascias
 * - 12 Restroom & facility access portals + green Emergency Exit signs
 * - 8 Panoramic glazed elevator shafts & external switchback stair core towers
 * - 4 Cardinal ticket-scanning turnstile gate arrays (Gates 1-4)
 */
export function InteriorConcourse({
  visible,
  lightingMode,
  lodTier,
  textures,
  selectedZoneId,
  onSelectZone,
}: InteriorConcourseProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;
  const isHighlighted = selectedZoneId === 'concourse_amenities';
  const isNight = lightingMode !== 'daylight';

  const concourseColumnRef = useRef<THREE.InstancedMesh | null>(null);
  const kioskBodyRef = useRef<THREE.InstancedMesh | null>(null);
  const kioskSignRef = useRef<THREE.InstancedMesh | null>(null);
  const servingCounterRef = useRef<THREE.InstancedMesh | null>(null);
  const restroomPortalRef = useRef<THREE.InstancedMesh | null>(null);
  const restroomSignRef = useRef<THREE.InstancedMesh | null>(null);
  const exitSignRef = useRef<THREE.InstancedMesh | null>(null);
  const turnstilePedestalRef = useRef<THREE.InstancedMesh | null>(null);
  const turnstileArmRef = useRef<THREE.InstancedMesh | null>(null);
  const turnstileBannerRef = useRef<THREE.InstancedMesh | null>(null);
  const luminairePodRef = useRef<THREE.InstancedMesh | null>(null);
  const stanchionRef = useRef<THREE.InstancedMesh | null>(null);

  const concourseCeilingGeom = useMemo(() => {
    const geom = new THREE.RingGeometry(
      g.upperBowlOuterRadiusX - 8,
      g.yColumnBaseRadiusX + 1.5,
      96,
      1,
    );
    geom.rotateX(-Math.PI / 2);
    geom.scale(1, 1, g.bowlAspectZ);
    return geom;
  }, [g]);

  useEffect(() => {
    return () => {
      concourseCeilingGeom.dispose();
    };
  }, [concourseCeilingGeom]);

  // 8 Panoramic elevator & switchback stair circulation towers linking Podium (8.5m) to Upper Concourse (24.8m)
  const coreTowerAngles = useMemo(
    () => [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (deg * Math.PI) / 180),
    [],
  );

  // Cardinal Gate positions (North Gate 1, East Gate 2, South Gate 3, West Gate 4)
  const gateCoords = useMemo(() => {
    const rx = g.yColumnBaseRadiusX + 11.5;
    const rz = rx * g.bowlAspectZ;
    return [
      { id: 'GATE 1 (NORTH)', x: 0, z: -rz, rotY: 0 },
      { id: 'GATE 2 (EAST)', x: rx, z: 0, rotY: -Math.PI / 2 },
      { id: 'GATE 3 (SOUTH)', x: 0, z: rz, rotY: Math.PI },
      { id: 'GATE 4 (WEST)', x: -rx, z: 0, rotY: Math.PI / 2 },
    ];
  }, [g]);

  useEffect(() => {
    if (!visible) return;
    const dummy = new THREE.Object3D();

    // 48 Interior Arcade Concourse Support Columns & Soffit Luminaire Strips
    if (concourseColumnRef.current) {
      const rx = g.upperBowlOuterRadiusX - 2.5;
      for (let i = 0; i < 48; i++) {
        const theta = ((i + 0.5) / 48) * Math.PI * 2;
        dummy.position.set(
          Math.cos(theta) * rx,
          g.podiumDeckY + 4.4,
          Math.sin(theta) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        concourseColumnRef.current.setMatrixAt(i, dummy.matrix);

        if (luminairePodRef.current) {
          const lx = Math.cos(theta) * (rx + 4.2);
          const lz = Math.sin(theta) * (rx + 4.2) * g.bowlAspectZ;
          dummy.position.set(lx, g.podiumDeckY + 8.32, lz);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          luminairePodRef.current.setMatrixAt(i, dummy.matrix);
        }
      }
      concourseColumnRef.current.instanceMatrix.needsUpdate = true;
      if (luminairePodRef.current) luminairePodRef.current.instanceMatrix.needsUpdate = true;
    }

    // 12 Food & Beverage Outlet Kiosks spaced evenly around podium concourse promenade
    if (kioskBodyRef.current && kioskSignRef.current) {
      const rx = g.upperBowlOuterRadiusX - 4.5;
      for (let i = 0; i < 12; i++) {
        const theta = ((i + 0.25) / 12) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const x = cos * rx;
        const z = sin * rx * g.bowlAspectZ;
        dummy.position.set(x, g.podiumDeckY + 1.85, z);
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        kioskBodyRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, g.podiumDeckY + 3.85, z);
        dummy.updateMatrix();
        kioskSignRef.current.setMatrixAt(i, dummy.matrix);

        if (lodTier === 1 && servingCounterRef.current) {
          const cx = cos * (rx + 2.7);
          const cz = sin * (rx + 2.7) * g.bowlAspectZ;
          dummy.position.set(cx, g.podiumDeckY + 0.56, cz);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          servingCounterRef.current.setMatrixAt(i, dummy.matrix);

          if (stanchionRef.current) {
            for (let s = 0; s < 4; s++) {
              const lateral = (s - 1.5) * 2.2;
              const sx = cos * (rx + 4.4) - sin * lateral;
              const sz = sin * (rx + 4.4) * g.bowlAspectZ + cos * lateral;
              dummy.position.set(sx, g.podiumDeckY + 0.52, sz);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              stanchionRef.current.setMatrixAt(i * 4 + s, dummy.matrix);
            }
          }
        }
      }
      kioskBodyRef.current.instanceMatrix.needsUpdate = true;
      kioskSignRef.current.instanceMatrix.needsUpdate = true;
      if (servingCounterRef.current) servingCounterRef.current.instanceMatrix.needsUpdate = true;
      if (stanchionRef.current) stanchionRef.current.instanceMatrix.needsUpdate = true;
    }

    // 12 Restroom & Facility Service Blocks + Illuminated Exit Signs interleaved between F&B outlets
    if (restroomPortalRef.current && restroomSignRef.current && exitSignRef.current) {
      const rx = g.upperBowlOuterRadiusX - 4.5;
      for (let i = 0; i < 12; i++) {
        const theta = ((i + 0.75) / 12) * Math.PI * 2;
        const x = Math.cos(theta) * rx;
        const z = Math.sin(theta) * rx * g.bowlAspectZ;
        dummy.position.set(x, g.podiumDeckY + 1.9, z);
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        restroomPortalRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, g.podiumDeckY + 3.85, z);
        dummy.updateMatrix();
        restroomSignRef.current.setMatrixAt(i, dummy.matrix);

        // Emergency exit green sign mounted outward toward circulation walkway
        dummy.position.set(
          Math.cos(theta) * (rx + 4.2),
          g.podiumDeckY + 3.6,
          Math.sin(theta) * (rx + 4.2) * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        dummy.updateMatrix();
        exitSignRef.current.setMatrixAt(i, dummy.matrix);
      }
      restroomPortalRef.current.instanceMatrix.needsUpdate = true;
      restroomSignRef.current.instanceMatrix.needsUpdate = true;
      exitSignRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4 Cardinal Entry Gates: 8 turnstile pedestals per gate (32 total) + 4 Overhead Gate Scan Banners
    if (turnstilePedestalRef.current && turnstileBannerRef.current) {
      let idx = 0;
      gateCoords.forEach((gate, gIdx) => {
        for (let lane = -3.5; lane <= 3.5; lane += 1) {
          const offset = new THREE.Vector3(lane * 3.4, 0, 0).applyAxisAngle(
            new THREE.Vector3(0, 1, 0),
            gate.rotY,
          );
          dummy.position.set(
            gate.x + offset.x,
            g.podiumDeckY + 0.65,
            gate.z + offset.z,
          );
          dummy.rotation.set(0, gate.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          turnstilePedestalRef.current?.setMatrixAt(idx, dummy.matrix);

          if (lodTier === 1 && turnstileArmRef.current) {
            dummy.position.set(
              gate.x + offset.x,
              g.podiumDeckY + 0.92,
              gate.z + offset.z,
            );
            dummy.rotation.set(0, gate.rotY, 0.35);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            turnstileArmRef.current.setMatrixAt(idx, dummy.matrix);
          }
          idx++;
        }

        dummy.position.set(gate.x, g.podiumDeckY + 3.9, gate.z);
        dummy.rotation.set(0, gate.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        turnstileBannerRef.current?.setMatrixAt(gIdx, dummy.matrix);
      });
      turnstilePedestalRef.current.instanceMatrix.needsUpdate = true;
      if (turnstileArmRef.current) turnstileArmRef.current.instanceMatrix.needsUpdate = true;
      turnstileBannerRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [g, gateCoords, lodTier, visible]);

  if (!visible) return null;

  return (
    <group
      name="NMS_Interior_Concourse_And_Amenities"
      onClick={(e) => {
        e.stopPropagation();
        onSelectZone('concourse_amenities');
      }}
    >
      {/* Internal Concourse Corridor Soffit Ceiling */}
      <mesh
        position={[0, g.podiumDeckY + 8.6, 0]}
        geometry={concourseCeilingGeom}
        receiveShadow
      >
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.7}
          emissive={isHighlighted ? '#10b981' : '#334155'}
          emissiveIntensity={isNight ? 0.25 : 0.08}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Arcade Support Pillars & Soffit LED Luminaires */}
      <instancedMesh ref={concourseColumnRef} args={[undefined, undefined, 48]} castShadow>
        <cylinderGeometry args={[0.48, 0.54, 8.6, 8]} />
        <meshStandardMaterial
          color="#94a3b8"
          bumpMap={textures.concreteBumpTexture ?? undefined}
          bumpScale={0.03}
          roughness={0.68}
          metalness={0.22}
        />
      </instancedMesh>
      <instancedMesh ref={luminairePodRef} args={[undefined, undefined, 48]}>
        <boxGeometry args={[4.8, 0.16, 0.45]} />
        <meshStandardMaterial
          color="#e2e8f0"
          emissive="#f8fafc"
          emissiveIntensity={isNight ? 1.15 : 0.35}
        />
      </instancedMesh>

      {/* 12 Food & Beverage Concession Kiosks */}
      <instancedMesh ref={kioskBodyRef} args={[undefined, undefined, 12]} castShadow receiveShadow>
        <boxGeometry args={[9.2, 3.5, 4.4]} />
        <meshStandardMaterial
          color="#1f2937"
          roughness={0.45}
          metalness={0.35}
          emissive={isHighlighted ? '#10b981' : '#f59e0b'}
          emissiveIntensity={isNight ? 0.28 : 0.08}
        />
      </instancedMesh>
      <instancedMesh ref={kioskSignRef} args={[undefined, undefined, 12]}>
        <boxGeometry args={[8.8, 1.15, 0.35]} />
        <meshStandardMaterial
          map={textures.concourseSignConcessionTexture ?? undefined}
          color="#ffffff"
          emissive="#10b981"
          emissiveMap={textures.concourseSignConcessionTexture ?? undefined}
          emissiveIntensity={isNight ? 1.1 : 0.55}
        />
      </instancedMesh>
      {lodTier === 1 && (
        <>
          <instancedMesh ref={servingCounterRef} args={[undefined, undefined, 12]} castShadow>
            <boxGeometry args={[8.6, 1.08, 0.85]} />
            <meshStandardMaterial
              color="#cbd5e1"
              bumpMap={textures.brushedSteelBumpTexture ?? undefined}
              bumpScale={0.02}
              metalness={0.78}
              roughness={0.28}
            />
          </instancedMesh>
          <instancedMesh ref={stanchionRef} args={[undefined, undefined, 48]}>
            <cylinderGeometry args={[0.05, 0.16, 1.02, 8]} />
            <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.24} />
          </instancedMesh>
        </>
      )}

      {/* 12 Restroom & Access Blocks + Emergency Exit Illuminated Signs */}
      <instancedMesh ref={restroomPortalRef} args={[undefined, undefined, 12]} castShadow receiveShadow>
        <boxGeometry args={[8.4, 3.6, 4.4]} />
        <meshStandardMaterial color="#273244" roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={restroomSignRef} args={[undefined, undefined, 12]}>
        <boxGeometry args={[7.8, 1.05, 0.35]} />
        <meshStandardMaterial
          map={textures.concourseSignRestroomTexture ?? undefined}
          color="#ffffff"
          emissive="#38bdf8"
          emissiveMap={textures.concourseSignRestroomTexture ?? undefined}
          emissiveIntensity={isNight ? 0.95 : 0.45}
        />
      </instancedMesh>
      <instancedMesh ref={exitSignRef} args={[undefined, undefined, 12]}>
        <boxGeometry args={[2.8, 0.85, 0.25]} />
        <meshStandardMaterial
          map={textures.exitSignTexture ?? undefined}
          color="#ffffff"
          emissive="#22c55e"
          emissiveMap={textures.exitSignTexture ?? undefined}
          emissiveIntensity={isNight ? 1.25 : 0.65}
        />
      </instancedMesh>

      {/* 32 Biometric / QR Gate Turnstile Pedestals & 4 Gate Scan Banners */}
      <instancedMesh ref={turnstilePedestalRef} args={[undefined, undefined, 32]} castShadow>
        <boxGeometry args={[0.42, 1.25, 1.5]} />
        <meshStandardMaterial
          color="#cbd5e1"
          bumpMap={textures.brushedSteelBumpTexture ?? undefined}
          bumpScale={0.02}
          metalness={0.78}
          roughness={0.28}
          emissive="#10b981"
          emissiveIntensity={0.22}
        />
      </instancedMesh>
      {lodTier === 1 && (
        <instancedMesh ref={turnstileArmRef} args={[undefined, undefined, 32]}>
          <cylinderGeometry args={[0.035, 0.035, 1.15, 6]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.2} />
        </instancedMesh>
      )}
      <instancedMesh ref={turnstileBannerRef} args={[undefined, undefined, 4]}>
        <boxGeometry args={[28, 1.85, 0.6]} />
        <meshStandardMaterial
          map={textures.gateBannerTexture ?? undefined}
          color="#ffffff"
          emissive="#f59e0b"
          emissiveMap={textures.gateBannerTexture ?? undefined}
          emissiveIntensity={isNight ? 1.05 : 0.48}
        />
      </instancedMesh>

      {/* 8 Vertical Glazed Elevator & External Staircase Circulation Towers */}
      {coreTowerAngles.map((theta, idx) => {
        const rx = g.upperBowlOuterRadiusX + 1.5;
        const tx = Math.cos(theta) * rx;
        const tz = Math.sin(theta) * rx * g.bowlAspectZ;
        return (
          <group
            key={`core-tower-${idx}`}
            position={[tx, g.podiumDeckY + 8.5, tz]}
            rotation={[0, -theta, 0]}
          >
            {/* Glazed Panoramic Elevator Shaft */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[4.2, 17.5, 4.2]} />
              <meshPhysicalMaterial
                color="#0f172a"
                transparent
                opacity={0.62}
                roughness={0.14}
                metalness={0.78}
                emissive="#34d399"
                emissiveIntensity={isNight ? 0.35 : 0.08}
              />
            </mesh>
            {/* Elevator Steel Frame Cap & External Stair Flight Slab */}
            <mesh position={[0, 8.9, 0]}>
              <boxGeometry args={[4.8, 0.6, 4.8]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.3} />
            </mesh>
            <mesh position={[0, -2.5, 3.6]} rotation={[0.45, 0, 0]} castShadow>
              <boxGeometry args={[3.4, 0.55, 11.5]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.75} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
