import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  NMS_ARCHITECTURAL_SPEC,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';

interface CricketGroundProps {
  visible: boolean;
  textures: NmsProceduralTextureSet;
  lightingMode: NmsLightingPresetId;
  selectedZoneId: NmsArchitecturalZoneId | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
}

/**
 * Renders the Narendra Modi Stadium playing oval (~164m x 148m),
 * 11-strip central pitch square (red/black soil & active center match strip),
 * 3D wickets, 30-yard fielding restriction line, padded boundary cushions,
 * LED perimeter ribbon boards, and North/South sight screens.
 */
export function CricketGround({
  visible,
  textures,
  lightingMode,
  selectedZoneId,
  onSelectZone,
}: CricketGroundProps) {
  const { fieldRadiusX, fieldRadiusZ, squareWidthMeters, squareLengthMeters } =
    NMS_ARCHITECTURAL_SPEC.geometry;

  const isHighlighted = selectedZoneId === 'cricket_square';
  const cushionMeshRef = useRef<THREE.InstancedMesh | null>(null);

  // Build smooth elliptical 30-yard fielding ring + outer warning apron
  const thirtyYardGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(27.3, 27.7, 96, 1);
    geom.rotateX(-Math.PI / 2);
    geom.scale(0.96, 1, 1.09); // Oval offset around both bowling ends
    return geom;
  }, []);

  const warningTrackGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(1.0, 1.135, 128, 1);
    geom.rotateX(-Math.PI / 2);
    geom.scale(fieldRadiusX, 1, fieldRadiusZ);
    return geom;
  }, [fieldRadiusX, fieldRadiusZ]);

  const boundaryRibbonGeometry = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 128;
    const rx = fieldRadiusX + 1.8;
    const rz = fieldRadiusZ + 1.8;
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

  useEffect(() => {
    return () => {
      thirtyYardGeometry.dispose();
      warningTrackGeometry.dispose();
      boundaryRibbonGeometry.dispose();
    };
  }, [thirtyYardGeometry, warningTrackGeometry, boundaryRibbonGeometry]);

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
          color={textures.outfieldGrassTexture ? '#ffffff' : '#1f7c3b'}
          roughness={0.86}
          metalness={0.02}
          emissive={isHighlighted ? '#10b981' : '#000000'}
          emissiveIntensity={isHighlighted ? 0.14 : 0}
        />
      </mesh>

      {/* Perimeter Slate/Turf Track Apron */}
      <mesh receiveShadow position={[0, 0.08, 0]} geometry={warningTrackGeometry}>
        <meshStandardMaterial color="#2a3542" roughness={0.92} metalness={0.05} />
      </mesh>

      {/* 30-Yard Inner Fielding Restriction Ring */}
      <mesh position={[0, 0.125, 0]} geometry={thirtyYardGeometry}>
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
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

      {/* Center Match Wickets: 3 Stumps + 2 Bails at Both Crease Ends (±10.06m Z) */}
      {[-10.06, 10.06].map((zPos) => (
        <group key={`wicket-${zPos}`} position={[0, 0.16, zPos]}>
          {[-0.105, 0, 0.105].map((xOffset) => (
            <mesh key={`stump-${xOffset}`} castShadow position={[xOffset, 0.36, 0]}>
              <cylinderGeometry args={[0.02, 0.02, 0.72, 8]} />
              <meshStandardMaterial color="#f5e6c8" roughness={0.45} />
            </mesh>
          ))}
          <mesh position={[0, 0.73, 0]}>
            <boxGeometry args={[0.24, 0.025, 0.03]} />
            <meshStandardMaterial color="#fde68a" roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Padded Boundary Cushions (Instanced) */}
      <instancedMesh
        ref={cushionMeshRef}
        args={[undefined, undefined, cushionCount]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[0.52, 0.28, 3.8]} />
        <meshStandardMaterial roughness={0.55} metalness={0.05} />
      </instancedMesh>

      {/* Perimeter LED Advertising Ribbon */}
      <mesh position={[0, 0.05, 0]} geometry={boundaryRibbonGeometry}>
        <meshStandardMaterial
          map={textures.perimeterLedTexture ?? undefined}
          color={textures.perimeterLedTexture ? '#ffffff' : '#10b981'}
          emissive="#10b981"
          emissiveMap={textures.perimeterLedTexture ?? undefined}
          emissiveIntensity={isFloodlit ? 1.1 : 0.45}
          side={THREE.DoubleSide}
          roughness={0.35}
        />
      </mesh>

      {/* North (Reliance End) & South (Adani Pavilion End) Electronic Sight Screens */}
      {[
        { z: -fieldRadiusZ - 6.5, rotY: 0, label: 'North Sight Screen' },
        { z: fieldRadiusZ + 6.5, rotY: Math.PI, label: 'South Sight Screen' },
      ].map((screen) => (
        <group
          key={screen.label}
          name={screen.label}
          position={[0, 4.2, screen.z]}
          rotation={[0, screen.rotY, 0]}
        >
          {/* Steel Frame */}
          <mesh castShadow>
            <boxGeometry args={[18.5, 8.2, 1.2]} />
            <meshStandardMaterial color="#181e28" metalness={0.75} roughness={0.35} />
          </mesh>
          {/* Matte White/Off-White Cricket Sight Board Face */}
          <mesh position={[0, 0.1, 0.65]}>
            <planeGeometry args={[17.2, 7.2]} />
            <meshStandardMaterial
              color="#f1f5f9"
              emissive="#e2e8f0"
              emissiveIntensity={isFloodlit ? 0.28 : 0.08}
              roughness={0.75}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
