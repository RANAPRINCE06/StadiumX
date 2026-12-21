import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  NMS_ARCHITECTURAL_SPEC,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';
import type { NmsLodTier } from '../utils/lodUtils';

interface CricketGroundProps {
  visible: boolean;
  lodTier: NmsLodTier;
  textures: NmsProceduralTextureSet;
  lightingMode: NmsLightingPresetId;
  selectedZoneId: NmsArchitecturalZoneId | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
}

/**
 * Renders Narendra Modi Stadium's playing oval (~164m x 148m):
 * - Dual-cut concentric + North-South mowed turf outfield
 * - 30-yard fielding oval + 15-yard close-in circle markings
 * - Official 11-strip central pitch square (red/black soil rotation pitches + center strip)
 * - Oak 3D wickets (stumps + bails) at both ends
 * - Padded boundary cushions (InstancedMesh), drainage apron, and 360° perimeter LED boards
 * - Rail-mounted wind-louvered Sight Screens at North & South ends + South Player Dugouts
 */
function CricketGroundComponent({
  visible,
  lodTier,
  textures,
  lightingMode,
  selectedZoneId,
  onSelectZone,
}: CricketGroundProps) {
  const { fieldRadiusX, fieldRadiusZ, squareWidthMeters, squareLengthMeters } =
    NMS_ARCHITECTURAL_SPEC.geometry;

  const isHighlighted = selectedZoneId === 'cricket_square';
  const cushionMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const thirtyYardGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(27.3, 27.68, 96, 1);
    geom.rotateX(-Math.PI / 2);
    geom.scale(0.96, 1, 1.09);
    return geom;
  }, []);

  const innerCircleGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(13.6, 13.86, 72, 1);
    geom.rotateX(-Math.PI / 2);
    geom.scale(0.92, 1, 1.08);
    return geom;
  }, []);

  const drainageTrackGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(1.0, 1.032, 128, 1);
    geom.rotateX(-Math.PI / 2);
    geom.scale(fieldRadiusX, 1, fieldRadiusZ);
    return geom;
  }, [fieldRadiusX, fieldRadiusZ]);

  const warningTrackGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(1.032, 1.135, 128, 1);
    geom.rotateX(-Math.PI / 2);
    geom.scale(fieldRadiusX, 1, fieldRadiusZ);
    return geom;
  }, [fieldRadiusX, fieldRadiusZ]);

  const boundaryRibbonGeometry = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 128;
    const rx = fieldRadiusX + 1.9;
    const rz = fieldRadiusZ + 1.9;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rx, 0, Math.sin(a) * rz));
    }
    const shapePts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const h = 1.15;
    for (let i = 0; i <= segs; i++) {
      const p = pts[i];
      shapePts.push(p.x, 0.1, p.z);
      shapePts.push(p.x, 0.1 + h, p.z);
      uvs.push(i / segs, 0, i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(shapePts, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }, [fieldRadiusX, fieldRadiusZ]);

  const boundaryRopeGeometry = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 96;
    const rx = fieldRadiusX - 1.35;
    const rz = fieldRadiusZ - 1.35;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rx, 0.145, Math.sin(a) * rz));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    return new THREE.TubeGeometry(curve, 128, 0.055, 6, true);
  }, [fieldRadiusX, fieldRadiusZ]);

  useEffect(() => {
    return () => {
      thirtyYardGeometry.dispose();
      innerCircleGeometry.dispose();
      drainageTrackGeometry.dispose();
      warningTrackGeometry.dispose();
      boundaryRibbonGeometry.dispose();
      boundaryRopeGeometry.dispose();
    };
  }, [
    thirtyYardGeometry,
    innerCircleGeometry,
    drainageTrackGeometry,
    warningTrackGeometry,
    boundaryRibbonGeometry,
    boundaryRopeGeometry,
  ]);

  // Populate segmented boundary cushions along field oval
  const cushionCount = 96;
  useEffect(() => {
    const mesh = cushionMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const c1 = new THREE.Color('#10b981');
    const c2 = new THREE.Color('#ea580c');
    const rx = fieldRadiusX - 0.8;
    const rz = fieldRadiusZ - 0.8;
    for (let i = 0; i < cushionCount; i++) {
      const angle = (i / cushionCount) * Math.PI * 2;
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz;
      const tx = -Math.sin(angle) * rx;
      const tz = Math.cos(angle) * rz;
      dummy.position.set(x, 0.24, z);
      dummy.rotation.set(0, Math.atan2(tx, tz), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, i % 2 === 0 ? c1 : c2);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fieldRadiusX, fieldRadiusZ]);

  if (!visible) return null;

  const isFloodlit = lightingMode !== 'daylight';

  return (
    <group
      name="NMS_Cricket_Ground"
      onClick={(e) => {
        e.stopPropagation();
        onSelectZone('cricket_square');
      }}
    >
      {/* Main Outfield Turf Oval */}
      <mesh
        receiveShadow
        position={[0, 0, 0]}
        scale={[fieldRadiusX, 1, fieldRadiusZ]}
      >
        <cylinderGeometry args={[1, 1, 0.2, 96]} />
        <meshStandardMaterial
          map={textures.outfieldGrassTexture ?? undefined}
          bumpMap={textures.turfBumpTexture ?? undefined}
          bumpScale={0.045}
          color={textures.outfieldGrassTexture ? '#ffffff' : '#1f7c3b'}
          roughness={0.86}
          metalness={0.02}
          emissive={isHighlighted ? '#10b981' : '#000000'}
          emissiveIntensity={isHighlighted ? 0.14 : 0}
        />
      </mesh>

      {/* Perimeter Storm Drainage Channel + Ground Apron Track */}
      <mesh receiveShadow position={[0, 0.085, 0]} geometry={drainageTrackGeometry}>
        <meshStandardMaterial color="#1e293b" roughness={0.68} metalness={0.35} />
      </mesh>
      <mesh receiveShadow position={[0, 0.08, 0]} geometry={warningTrackGeometry}>
        <meshStandardMaterial color="#2a3542" roughness={0.92} metalness={0.05} />
      </mesh>

      {/* 30-Yard & 15-Yard Fielding Restriction Ovals */}
      <mesh position={[0, 0.125, 0]} geometry={thirtyYardGeometry}>
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.124, 0]} geometry={innerCircleGeometry}>
        <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
      </mesh>

      {/* Official 11-Pitch Central Square */}
      <mesh receiveShadow position={[0, 0.13, 0]}>
        <boxGeometry args={[squareWidthMeters, 0.06, squareLengthMeters]} />
        <meshStandardMaterial
          map={textures.pitchSquareTexture ?? undefined}
          color={textures.pitchSquareTexture ? '#ffffff' : '#b79f78'}
          roughness={0.9}
          metalness={0.02}
          emissive={isHighlighted ? '#f59e0b' : '#000000'}
          emissiveIntensity={isHighlighted ? 0.18 : 0}
        />
      </mesh>

      {/* Center Match Wickets: 3 Stumps + Zing LED Bails at Both Crease Ends (±10.06m Z) */}
      {[-10.06, 10.06].map((zPos) => (
        <group key={`wicket-${zPos}`} position={[0, 0.16, zPos]}>
          {[-0.105, 0, 0.105].map((xOffset) => (
            <mesh key={`stump-${xOffset}`} position={[xOffset, 0.36, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.72, 8]} />
              <meshStandardMaterial color="#f5e6c8" roughness={0.45} />
            </mesh>
          ))}
          {lodTier === 1 ? (
            <>
              {[-0.055, 0.055].map((bx) => (
                <mesh key={`bail-${bx}`} position={[bx, 0.735, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.014, 0.014, 0.105, 6]} />
                  <meshStandardMaterial
                    color="#fbbf24"
                    emissive="#ef4444"
                    emissiveIntensity={0.45}
                    roughness={0.3}
                  />
                </mesh>
              ))}
              {/* Stump-Cam Micro-Housing at Center Stump Base */}
              <mesh position={[0, 0.05, zPos > 0 ? 0.03 : -0.03]}>
                <boxGeometry args={[0.06, 0.08, 0.06]} />
                <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.6} />
              </mesh>
            </>
          ) : (
            <mesh position={[0, 0.73, 0]}>
              <boxGeometry args={[0.25, 0.025, 0.03]} />
              <meshStandardMaterial color="#fde68a" roughness={0.4} />
            </mesh>
          )}
        </group>
      ))}

      {/* Padded Boundary Cushions (Instanced) & Inner Boundary Rope */}
      <instancedMesh
        ref={cushionMeshRef}
        args={[undefined, undefined, cushionCount]}
        receiveShadow
      >
        <boxGeometry args={[0.52, 0.28, 3.8]} />
        <meshStandardMaterial roughness={0.55} metalness={0.05} />
      </instancedMesh>
      <mesh geometry={boundaryRopeGeometry}>
        <meshStandardMaterial color="#f8fafc" roughness={0.7} />
      </mesh>

      {/* Perimeter LED Advertising Ribbon */}
      <mesh position={[0, 0.05, 0]} geometry={boundaryRibbonGeometry}>
        <meshStandardMaterial
          map={textures.perimeterLedTexture ?? undefined}
          color={textures.perimeterLedTexture ? '#ffffff' : '#10b981'}
          emissive="#10b981"
          emissiveMap={textures.perimeterLedTexture ?? undefined}
          emissiveIntensity={isFloodlit ? 1.15 : 0.45}
          side={THREE.DoubleSide}
          roughness={0.35}
        />
      </mesh>

      {/* North (Reliance End) & South (Adani Pavilion End) Track-Mounted Louvered Sight Screens */}
      {[
        { z: -fieldRadiusZ - 6.8, rotY: 0, label: 'North Sight Screen' },
        { z: fieldRadiusZ + 6.8, rotY: Math.PI, label: 'South Sight Screen' },
      ].map((screen) => (
        <group
          key={screen.label}
          name={screen.label}
          position={[0, 4.4, screen.z]}
          rotation={[0, screen.rotY, 0]}
        >
          {/* Steel Sight Rail Track Base & Support Struts */}
          <mesh position={[0, -4.15, 0]}>
            <boxGeometry args={[26, 0.25, 2.2]} />
            <meshStandardMaterial color="#475569" metalness={0.78} roughness={0.35} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[19.5, 8.2, 1.3]} />
            <meshStandardMaterial color="#181e28" metalness={0.75} roughness={0.35} />
          </mesh>
          {[-7.5, 0, 7.5].map((sx) => (
            <mesh key={`strut-${sx}`} position={[sx, -1.6, -1.35]} rotation={[0.45, 0, 0]} castShadow>
              <boxGeometry args={[0.45, 5.2, 0.45]} />
              <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.35} />
            </mesh>
          ))}
          {/* Matte Non-Glare Cricket Sight Board Face */}
          <mesh position={[0, 0.1, 0.7]}>
            <planeGeometry args={[18.2, 7.3]} />
            <meshStandardMaterial
              color="#f1f5f9"
              emissive="#e2e8f0"
              emissiveIntensity={isFloodlit ? 0.26 : 0.06}
              roughness={0.82}
            />
          </mesh>
          {lodTier === 1 &&
            [-8.4, -3.2, 3.2, 8.4].map((wx) => (
              <mesh key={`wheel-${wx}`} position={[wx, -4.02, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.28, 0.28, 0.35, 10]} />
                <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.35} />
              </mesh>
            ))}
        </group>
      ))}

      {/* South Adani Players Ground-Access Tunnel Portal & Parked Ground-Staff Rain Hover-Cover Trolley */}
      <group position={[-12, 1.35, fieldRadiusZ + 6.4]}>
        <mesh castShadow>
          <boxGeometry args={[4.8, 2.7, 3.2]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0, -1.52]}>
          <planeGeometry args={[3.4, 2.1]} />
          <meshStandardMaterial color="#020617" roughness={0.95} />
        </mesh>
      </group>
      <group position={[-fieldRadiusX + 1.4, 0.45, -24]} rotation={[0, 0.18, 0]}>
        <mesh castShadow>
          <boxGeometry args={[2.1, 0.72, 12.5]} />
          <meshStandardMaterial color="#0284c7" roughness={0.42} metalness={0.25} />
        </mesh>
      </group>

      {/* Twin Home & Away Players Boundary Dugout Canopies Flanking South Adani End */}
      {[-22, 22].map((dx) => (
        <group
          key={`dugout-${dx}`}
          position={[dx, 1.15, fieldRadiusZ + 5.8]}
          rotation={[0, Math.PI, 0]}
        >
          <mesh castShadow receiveShadow>
            <boxGeometry args={[11.5, 2.3, 2.6]} />
            <meshPhysicalMaterial
              color="#0f172a"
              transparent
              opacity={0.72}
              roughness={0.18}
              metalness={0.6}
            />
          </mesh>
          <mesh position={[0, 1.25, 0.2]} castShadow>
            <boxGeometry args={[12.2, 0.24, 3.0]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.28} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export const CricketGround = memo(CricketGroundComponent);
