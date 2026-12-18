import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  NMS_ARCHITECTURAL_SPEC,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';

interface PodiumAndCampusProps {
  visible: boolean;
  lightingMode: NmsLightingPresetId;
  textures: NmsProceduralTextureSet;
  selectedZoneId: NmsArchitecturalZoneId | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
}

/**
 * Generates an accurate inclined pedestrian ramp geometry climbing smoothly
 * from ground campus plaza (y=0.15m) up to the 12m elevated podium deck.
 */
function buildArrivalRampGeometry(width: number, length: number, height: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const geom = new THREE.BufferGeometry();
  // Wedge ramp spanning z=0 (top podium) to z=-length (ground plaza)
  const vertices = new Float32Array([
    // Top inclined deck (2 triangles)
    -hw, height, 0,
     hw, height, 0,
    -hw, 0.12, -length,
     hw, height, 0,
     hw, 0.12, -length,
    -hw, 0.12, -length,
    // Left side wall
    -hw, 0, 0,
    -hw, height, 0,
    -hw, 0.12, -length,
    -hw, 0, 0,
    -hw, 0.12, -length,
    -hw, 0, -length,
    // Right side wall
     hw, 0, 0,
     hw, 0.12, -length,
     hw, height, 0,
     hw, 0, 0,
     hw, 0, -length,
     hw, 0.12, -length,
  ]);

  const uvs = new Float32Array([
    0, 0, 1, 0, 0, 1,
    1, 0, 1, 1, 0, 1,
    0, 0, 0, 1, 1, 0,
    0, 0, 1, 0, 1, 0,
    0, 0, 1, 0, 0, 1,
    0, 0, 1, 0, 1, 0,
  ]);

  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Renders Populous's 12m Elevated Pedestrian Podium Plaza, colonnade piers underneath,
 * sweeping North Arrival Plaza Ramp (-Z / Metro approach), perimeter gate portals,
 * campus ring road, practice cricket oval, and instanced landscape trees.
 */
export function PodiumAndCampus({
  visible,
  lightingMode,
  textures,
  selectedZoneId,
  onSelectZone,
}: PodiumAndCampusProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;
  const podiumPiersRef = useRef<THREE.InstancedMesh | null>(null);
  const treeCanopyRef = useRef<THREE.InstancedMesh | null>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh | null>(null);
  const lightPoleRef = useRef<THREE.InstancedMesh | null>(null);

  const rampGeom = useMemo(
    () => buildArrivalRampGeometry(94, 132, g.podiumDeckY),
    [g.podiumDeckY],
  );

  useEffect(() => {
    return () => {
      rampGeom.dispose();
    };
  }, [rampGeom]);

  const treePositions = useMemo(() => {
    const pts: Array<{ x: number; z: number; scale: number }> = [];
    // Campus tree ring + North promenade boulevard
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const rx = g.podiumOuterRadiusX + 26 + ((i % 3) * 10);
      const rz = rx * g.bowlAspectZ + 12;
      // Leave clearance for North ramp
      const deg = ((a * 180) / Math.PI + 360) % 360;
      if (deg > 250 && deg < 290) continue;
      pts.push({
        x: Math.cos(a) * rx,
        z: Math.sin(a) * rz,
        scale: 0.85 + ((i * 7) % 5) * 0.14,
      });
    }
    // Line North arrival boulevard edges
    for (let i = 0; i < 16; i++) {
      const z = -g.podiumOuterRadiusX * g.bowlAspectZ - 8 - i * 11;
      pts.push({ x: -56, z, scale: 1.08 });
      pts.push({ x: 56, z, scale: 1.08 });
    }
    return pts;
  }, [g]);

  useEffect(() => {
    if (!visible) return;
    const dummy = new THREE.Object3D();

    if (podiumPiersRef.current) {
      const pierCount = 72;
      for (let i = 0; i < pierCount; i++) {
        const a = (i / pierCount) * Math.PI * 2;
        const rx = g.podiumOuterRadiusX - 8;
        dummy.position.set(
          Math.cos(a) * rx,
          g.podiumDeckY * 0.5,
          Math.sin(a) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        podiumPiersRef.current.setMatrixAt(i, dummy.matrix);
      }
      podiumPiersRef.current.instanceMatrix.needsUpdate = true;
    }

    if (treeCanopyRef.current && treeTrunkRef.current) {
      const treeColor = new THREE.Color();
      for (let i = 0; i < treePositions.length; i++) {
        const t = treePositions[i];
        dummy.position.set(t.x, 3.2 * t.scale, t.z);
        dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        treeCanopyRef.current.setMatrixAt(i, dummy.matrix);
        treeColor.setHex(i % 3 === 0 ? 0x15803d : i % 3 === 1 ? 0x166534 : 0x1e7a41);
        treeCanopyRef.current.setColorAt(i, treeColor);

        dummy.position.set(t.x, 1.3 * t.scale, t.z);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        treeTrunkRef.current.setMatrixAt(i, dummy.matrix);
      }
      treeCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (treeCanopyRef.current.instanceColor) treeCanopyRef.current.instanceColor.needsUpdate = true;
      treeTrunkRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lightPoleRef.current) {
      const poleCount = 36;
      for (let i = 0; i < poleCount; i++) {
        const a = (i / poleCount) * Math.PI * 2;
        const rx = g.podiumOuterRadiusX - 3;
        dummy.position.set(
          Math.cos(a) * rx,
          g.podiumDeckY + 3.2,
          Math.sin(a) * rx * g.bowlAspectZ,
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lightPoleRef.current.setMatrixAt(i, dummy.matrix);
      }
      lightPoleRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [g, treePositions, visible]);

  if (!visible) return null;

  const isHighlighted = selectedZoneId === 'north_podium_ramp';
  const isNight = lightingMode !== 'daylight';

  return (
    <group
      name="NMS_Podium_And_Campus"
      onClick={(e) => {
        e.stopPropagation();
        onSelectZone('north_podium_ramp');
      }}
    >
      {/* Campus Ground Site Plane (63-Acre Sports Precinct Context) */}
      <mesh receiveShadow position={[0, -0.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[650, 96]} />
        <meshStandardMaterial color="#181f28" roughness={0.95} metalness={0.02} />
      </mesh>

      {/* Outer Vehicular Perimeter Ring Road */}
      <mesh
        receiveShadow
        position={[0, -0.22, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[1, g.bowlAspectZ, 1]}
      >
        <ringGeometry args={[g.podiumOuterRadiusX + 10, g.podiumOuterRadiusX + 32, 96]} />
        <meshStandardMaterial color="#252c37" roughness={0.92} />
      </mesh>

      {/* 12m High Elevated Circular Pedestrian Podium Deck */}
      <mesh
        receiveShadow
        castShadow
        position={[0, g.podiumDeckY - 0.6, 0]}
        scale={[g.podiumOuterRadiusX, 1, g.podiumOuterRadiusX * g.bowlAspectZ]}
      >
        <cylinderGeometry args={[1, 1.03, 1.2, 96]} />
        <meshStandardMaterial
          map={textures.plazaPaverTexture ?? undefined}
          color={textures.plazaPaverTexture ? '#ffffff' : '#475569'}
          roughness={0.84}
          metalness={0.08}
          emissive={isHighlighted ? '#10b981' : '#000000'}
          emissiveIntensity={isHighlighted ? 0.16 : 0}
        />
      </mesh>

      {/* Ground-to-Podium Structural Undercroft Colonnade Piers */}
      <instancedMesh
        ref={podiumPiersRef}
        args={[undefined, undefined, 72]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[1.05, 1.15, g.podiumDeckY, 10]} />
        <meshStandardMaterial color="#64748b" roughness={0.78} />
      </instancedMesh>

      {/* Signature North Pedestrian Arrival Ramp (-Z Metro Approach) */}
      <mesh
        receiveShadow
        castShadow
        geometry={rampGeom}
        position={[0, 0, -(g.podiumOuterRadiusX * g.bowlAspectZ - 2)]}
      >
        <meshStandardMaterial
          map={textures.plazaPaverTexture ?? undefined}
          color={textures.plazaPaverTexture ? '#ffffff' : '#4b5563'}
          roughness={0.82}
          emissive={isHighlighted ? '#10b981' : '#000000'}
          emissiveIntensity={isHighlighted ? 0.18 : 0}
        />
      </mesh>

      {/* North Arrival Ramp Terraced Planter Walls & Welcome Gate Arch */}
      {[-48, 48].map((xPos) => (
        <mesh
          key={`ramp-wall-${xPos}`}
          castShadow
          position={[xPos, g.podiumDeckY * 0.5, -(g.podiumOuterRadiusX * g.bowlAspectZ + 62)]}
          rotation={[0.064, 0, 0]}
        >
          <boxGeometry args={[2.4, 2.2, 134]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.65} />
        </mesh>
      ))}

      {/* Adjacent Practice Cricket Ground on East-Southeast Campus (1 of 3 campus practice ovals) */}
      <group position={[285, -0.1, 145]}>
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[52, 48]} />
          <meshStandardMaterial color="#1d6834" roughness={0.88} />
        </mesh>
        <mesh receiveShadow position={[0, 0.08, 0]}>
          <boxGeometry args={[9, 0.06, 20]} />
          <meshStandardMaterial color="#a68f68" roughness={0.9} />
        </mesh>
      </group>

      {/* Landscaped Campus Trees (Instanced) */}
      <instancedMesh
        ref={treeCanopyRef}
        args={[undefined, undefined, treePositions.length]}
        castShadow
      >
        <icosahedronGeometry args={[3.4, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh
        ref={treeTrunkRef}
        args={[undefined, undefined, treePositions.length]}
      >
        <cylinderGeometry args={[0.38, 0.52, 2.6, 6]} />
        <meshStandardMaterial color="#4b3621" roughness={0.92} />
      </instancedMesh>

      {/* Illuminated Podium Promenade Bollar Lights */}
      <instancedMesh ref={lightPoleRef} args={[undefined, undefined, 36]}>
        <cylinderGeometry args={[0.25, 0.25, 6.2, 6]} />
        <meshStandardMaterial
          color="#cbd5e1"
          emissive="#fef08a"
          emissiveIntensity={isNight ? 0.95 : 0.1}
        />
      </instancedMesh>
    </group>
  );
}
