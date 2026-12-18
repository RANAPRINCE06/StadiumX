import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  NMS_ARCHITECTURAL_SPEC,
  resolveNmsSeatColorHex,
  type NmsArchitecturalZoneId,
  type NmsLightingPresetId,
} from '../nmsArchitectData';
import type { NmsProceduralTextureSet } from '../utils/proceduralTextures';

interface SeatingBowlProps {
  showLowerBowl: boolean;
  showUpperBowl: boolean;
  lightingMode: NmsLightingPresetId;
  textures: NmsProceduralTextureSet;
  selectedZoneId: NmsArchitecturalZoneId | null;
  onSelectZone: (zone: NmsArchitecturalZoneId) => void;
}

/**
 * Generates an elliptical concrete terraced tier geometry with radial stair risers
 * and a clean exterior raker backing shell.
 */
function buildEllipticalTerracedTier(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  startY: number;
  endY: number;
  steps: number;
  radialSegments: number;
}): THREE.BufferGeometry {
  const {
    innerRadiusX,
    outerRadiusX,
    aspectZ,
    startY,
    endY,
    steps,
    radialSegments,
  } = params;

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  // Construct profile points: inner balustrade wall -> stepped treads -> outer concrete shell back -> soffit underside
  const profile: Array<[number, number]> = [];
  profile.push([innerRadiusX, 0]);
  profile.push([innerRadiusX, startY]);

  for (let s = 0; s < steps; s++) {
    const t0 = s / steps;
    const t1 = (s + 1) / steps;
    const r0 = innerRadiusX + (outerRadiusX - innerRadiusX) * t0;
    const r1 = innerRadiusX + (outerRadiusX - innerRadiusX) * t1;
    const y0 = startY + (endY - startY) * t0;
    const y1 = startY + (endY - startY) * t1;
    profile.push([r0, y1]);
    profile.push([r1, y1]);
    if (s === steps - 1) {
      profile.push([outerRadiusX + 2.2, y1 + 0.6]);
      profile.push([outerRadiusX + 2.8, startY - 1.2]);
      profile.push([innerRadiusX, 0]);
    }
  }

  const pLen = profile.length;
  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let j = 0; j < pLen; j++) {
      const [rx, y] = profile[j];
      const x = cos * rx;
      const z = sin * (rx * aspectZ);
      positions.push(x, y, z);
      normals.push(cos, 0.35, sin);
    }
  }

  for (let i = 0; i < radialSegments; i++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = i * pLen + j;
      const b = (i + 1) * pLen + j;
      const c = (i + 1) * pLen + (j + 1);
      const d = i * pLen + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a smooth ring ribbon geometry between inner & outer elliptical curves at constant elevation Y.
 */
function buildEllipticalRingBelt(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  bottomY: number;
  topY: number;
  radialSegments: number;
}): THREE.BufferGeometry {
  const { innerRadiusX, outerRadiusX, aspectZ, bottomY, topY, radialSegments } = params;
  const profile: Array<[number, number]> = [
    [innerRadiusX, bottomY],
    [outerRadiusX, bottomY],
    [outerRadiusX, topY],
    [innerRadiusX, topY],
    [innerRadiusX, bottomY],
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  const pLen = profile.length;

  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    for (let j = 0; j < pLen; j++) {
      const [r, y] = profile[j];
      positions.push(cos * r, y, sin * r * aspectZ);
    }
  }
  for (let i = 0; i < radialSegments; i++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = i * pLen + j;
      const b = (i + 1) * pLen + j;
      const c = (i + 1) * pLen + (j + 1);
      const d = i * pLen + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates an ergonomic two-part bucket seat prototype geometry (seat cushion + reclined backrest)
 * merged once so thousands of instances render crisply in 2 GPU draw calls.
 */
function buildErgonomicSeatPrototype(): THREE.BufferGeometry {
  const pan = new THREE.BoxGeometry(0.68, 0.14, 0.56);
  pan.translate(0, 0.12, 0.08);
  const back = new THREE.BoxGeometry(0.68, 0.56, 0.14);
  back.rotateX(-0.14);
  back.translate(0, 0.42, -0.18);
  const merged = mergeGeometries([pan, back], false);
  pan.dispose();
  back.dispose();
  return merged ?? new THREE.BoxGeometry(0.68, 0.58, 0.56);
}

/**
 * Renders Narendra Modi Stadium's massive 2-tier continuous precast concrete bowl,
 * 76 glazed corporate suites + Adani Pavilion hospitality ring, mid-tier 360° LED fascia,
 * radial stair vomitories, and 28,000+ contoured GPU-instanced seats.
 */
export function SeatingBowl({
  showLowerBowl,
  showUpperBowl,
  lightingMode,
  textures,
  selectedZoneId,
  onSelectZone,
}: SeatingBowlProps) {
  const g = NMS_ARCHITECTURAL_SPEC.geometry;

  const lowerSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const upperSeatsRef = useRef<THREE.InstancedMesh | null>(null);
  const rakerFinsRef = useRef<THREE.InstancedMesh | null>(null);
  const mullionRef = useRef<THREE.InstancedMesh | null>(null);

  const isBowlHighlighted = selectedZoneId === 'seating_bowl';
  const isSuiteHighlighted = selectedZoneId === 'pavilion_suites';

  const geometries = useMemo(() => {
    const lowerBowlGeom = buildEllipticalTerracedTier({
      innerRadiusX: g.lowerBowlInnerRadiusX,
      outerRadiusX: g.lowerBowlOuterRadiusX,
      aspectZ: g.bowlAspectZ,
      startY: g.lowerBowlStartY,
      endY: g.lowerBowlEndY,
      steps: g.lowerBowlStepCount,
      radialSegments: 144,
    });

    const upperBowlGeom = buildEllipticalTerracedTier({
      innerRadiusX: g.upperBowlInnerRadiusX,
      outerRadiusX: g.upperBowlOuterRadiusX,
      aspectZ: g.bowlAspectZ,
      startY: g.upperBowlStartY,
      endY: g.upperBowlEndY,
      steps: g.upperBowlStepCount,
      radialSegments: 144,
    });

    const midConcourseGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlOuterRadiusX - 1.5,
      outerRadiusX: g.upperBowlOuterRadiusX + 1.5,
      aspectZ: g.bowlAspectZ,
      bottomY: g.concourseDeckY - 0.8,
      topY: g.concourseDeckY + 0.5,
      radialSegments: 144,
    });

    const corporateGlassGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlOuterRadiusX - 0.6,
      outerRadiusX: g.lowerBowlOuterRadiusX + 12.5,
      aspectZ: g.bowlAspectZ,
      bottomY: g.corporateBoxBottomY,
      topY: g.corporateBoxTopY,
      radialSegments: 144,
    });

    // Continuous 360-degree LED ribbon along the upper tier front fascia
    const ledFasciaGeom = buildEllipticalRingBelt({
      innerRadiusX: g.upperBowlInnerRadiusX - 0.8,
      outerRadiusX: g.upperBowlInnerRadiusX,
      aspectZ: g.bowlAspectZ,
      bottomY: g.upperBowlStartY - 1.4,
      topY: g.upperBowlStartY + 0.1,
      radialSegments: 144,
    });

    // Translucent front bowl balustrade glass around lower bowl
    const balustradeGeom = buildEllipticalRingBelt({
      innerRadiusX: g.lowerBowlInnerRadiusX - 0.35,
      outerRadiusX: g.lowerBowlInnerRadiusX + 0.1,
      aspectZ: g.bowlAspectZ,
      bottomY: g.lowerBowlStartY,
      topY: g.lowerBowlStartY + 1.25,
      radialSegments: 144,
    });

    const seatProto = buildErgonomicSeatPrototype();

    return {
      lowerBowlGeom,
      upperBowlGeom,
      midConcourseGeom,
      corporateGlassGeom,
      ledFasciaGeom,
      balustradeGeom,
      seatProto,
    };
  }, [g]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((geom) => geom.dispose());
    };
  }, [geometries]);

  // Pre-compute deterministic seat transforms + saffron/royal-blue wave colors
  const lowerSeatTransforms = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      rotY: number;
      colorHex: number;
    }> = [];
    const bays = g.structuralBayCount;
    const rows = 14;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const rx = g.lowerBowlInnerRadiusX + 2.0 + (g.lowerBowlOuterRadiusX - g.lowerBowlInnerRadiusX - 3.5) * t;
      const y = g.lowerBowlStartY + 0.3 + (g.lowerBowlEndY - g.lowerBowlStartY - 0.3) * t;
      const colsPerBay = Math.max(8, Math.round((rx * Math.PI * 2) / bays / 1.45));

      for (let b = 0; b < bays; b++) {
        // Leave radial concrete aisle gaps between bays
        for (let c = 1; c < colsPerBay - 1; c++) {
          const theta = ((b + c / colsPerBay) / bays) * Math.PI * 2;
          const x = Math.cos(theta) * rx;
          const z = Math.sin(theta) * rx * g.bowlAspectZ;
          // Slight opening for North/South sight-screen breaks on first 3 rows
          const deg = ((theta * 180) / Math.PI + 360) % 360;
          if (r < 5 && ((deg > 84 && deg < 96) || (deg > 264 && deg < 276))) {
            continue;
          }
          items.push({
            x,
            y,
            z,
            rotY: Math.atan2(-x, -z),
            colorHex: resolveNmsSeatColorHex(b, r, false),
          });
        }
      }
    }
    return items;
  }, [g]);

  const upperSeatTransforms = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      rotY: number;
      colorHex: number;
    }> = [];
    const bays = g.structuralBayCount;
    const rows = 16;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const rx = g.upperBowlInnerRadiusX + 2.2 + (g.upperBowlOuterRadiusX - g.upperBowlInnerRadiusX - 4.0) * t;
      const y = g.upperBowlStartY + 0.3 + (g.upperBowlEndY - g.upperBowlStartY - 0.4) * t;
      const colsPerBay = Math.max(10, Math.round((rx * Math.PI * 2) / bays / 1.55));

      for (let b = 0; b < bays; b++) {
        for (let c = 1; c < colsPerBay - 1; c++) {
          const theta = ((b + c / colsPerBay) / bays) * Math.PI * 2;
          const x = Math.cos(theta) * rx;
          const z = Math.sin(theta) * rx * g.bowlAspectZ;
          items.push({
            x,
            y,
            z,
            rotY: Math.atan2(-x, -z),
            colorHex: resolveNmsSeatColorHex(b, r, true),
          });
        }
      }
    }
    return items;
  }, [g]);

  useEffect(() => {
    const populate = (
      mesh: THREE.InstancedMesh | null,
      items: readonly { x: number; y: number; z: number; rotY: number; colorHex: number }[],
    ) => {
      if (!mesh) return;
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, item.rotY, 0);
        dummy.scale.set(1.18, 1.18, 1.18);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.setHex(item.colorHex);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    populate(lowerSeatsRef.current, lowerSeatTransforms);
    populate(upperSeatsRef.current, upperSeatTransforms);
  }, [lowerSeatTransforms, upperSeatTransforms, showLowerBowl, showUpperBowl]);

  // Populate 48 exterior concrete raker beams + 96 hospitality suite mullions
  useEffect(() => {
    const rakers = rakerFinsRef.current;
    if (rakers) {
      const dummy = new THREE.Object3D();
      for (let i = 0; i < g.structuralBayCount; i++) {
        const theta = (i / g.structuralBayCount) * Math.PI * 2;
        const rx = g.upperBowlOuterRadiusX - 8;
        const x = Math.cos(theta) * rx;
        const z = Math.sin(theta) * rx * g.bowlAspectZ;
        dummy.position.set(x, 26.5, z);
        dummy.rotation.set(0, -theta, -0.58);
        dummy.updateMatrix();
        rakers.setMatrixAt(i, dummy.matrix);
      }
      rakers.instanceMatrix.needsUpdate = true;
    }

    const mullions = mullionRef.current;
    if (mullions) {
      const dummy = new THREE.Object3D();
      const mullionCount = 96;
      for (let i = 0; i < mullionCount; i++) {
        const theta = (i / mullionCount) * Math.PI * 2;
        const rx = g.lowerBowlOuterRadiusX + 0.2;
        const x = Math.cos(theta) * rx;
        const z = Math.sin(theta) * rx * g.bowlAspectZ;
        dummy.position.set(x, (g.corporateBoxBottomY + g.corporateBoxTopY) * 0.5, z);
        dummy.rotation.set(0, -theta, 0);
        dummy.updateMatrix();
        mullions.setMatrixAt(i, dummy.matrix);
      }
      mullions.instanceMatrix.needsUpdate = true;
    }
  }, [g, showLowerBowl, showUpperBowl]);

  const isFloodlit = lightingMode !== 'daylight';
  const suiteGlow =
    lightingMode === 'night' ? 1.25 : lightingMode === 'sunset' ? 0.78 : 0.16;

  return (
    <group name="NMS_Seating_Bowl">
      {/* Lower Precast Concrete Bowl + Hospitality Corporate Ring */}
      {showLowerBowl && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelectZone('seating_bowl');
          }}
        >
          <mesh receiveShadow castShadow geometry={geometries.lowerBowlGeom}>
            <meshStandardMaterial
              color="#7b8494"
              roughness={0.86}
              metalness={0.08}
              emissive={isBowlHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={isBowlHighlighted ? 0.16 : 0}
            />
          </mesh>

          {/* Translucent Front Balustrade Guardrail */}
          <mesh geometry={geometries.balustradeGeom}>
            <meshStandardMaterial
              color="#93c5fd"
              transparent
              opacity={0.34}
              roughness={0.2}
              metalness={0.5}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Lower Tier Instanced Contoured Seats */}
          <instancedMesh
            ref={lowerSeatsRef}
            args={[geometries.seatProto, undefined, lowerSeatTransforms.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.48} metalness={0.08} />
          </instancedMesh>

          {/* Mid-Tier Hospitality / Corporate Boxes & Adani Pavilion Suites */}
          <group
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone('pavilion_suites');
            }}
          >
            <mesh receiveShadow castShadow geometry={geometries.midConcourseGeom}>
              <meshStandardMaterial color="#475569" roughness={0.82} metalness={0.14} />
            </mesh>

            {/* 76 Corporate Boxes Illuminated Architectural Glass Ribbon */}
            <mesh geometry={geometries.corporateGlassGeom}>
              <meshStandardMaterial
                color="#1e293b"
                emissive={isSuiteHighlighted ? '#34d399' : '#fbbf24'}
                emissiveIntensity={isSuiteHighlighted ? 0.55 : suiteGlow}
                roughness={0.18}
                metalness={0.78}
              />
            </mesh>

            {/* Suite Vertical Steel Mullions */}
            <instancedMesh
              ref={mullionRef}
              args={[undefined, undefined, 96]}
              castShadow
            >
              <boxGeometry args={[0.38, g.corporateBoxTopY - g.corporateBoxBottomY + 0.3, 0.7]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.3} />
            </instancedMesh>

            {/* South End Adani Pavilion Multi-Level Hospitality Cantilever Box (+Z) */}
            <group position={[0, 21.8, g.lowerBowlOuterRadiusX * g.bowlAspectZ + 5]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[48, 8.2, 14]} />
                <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.38} />
              </mesh>
              <mesh position={[0, 0.4, -7.1]}>
                <planeGeometry args={[45, 6.4]} />
                <meshStandardMaterial
                  color="#0f172a"
                  emissive="#fcd34d"
                  emissiveIntensity={suiteGlow * 1.1}
                  roughness={0.15}
                  metalness={0.85}
                />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {/* Upper Precast Concrete Bowl & 360° Mid-Tier LED Fascia */}
      {showUpperBowl && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelectZone('seating_bowl');
          }}
        >
          <mesh receiveShadow castShadow geometry={geometries.upperBowlGeom}>
            <meshStandardMaterial
              color="#687283"
              roughness={0.86}
              metalness={0.08}
              emissive={isBowlHighlighted ? '#10b981' : '#000000'}
              emissiveIntensity={isBowlHighlighted ? 0.16 : 0}
            />
          </mesh>

          {/* Mid-Tier 360° LED Scoreboard/Fascia Ring */}
          <mesh geometry={geometries.ledFasciaGeom}>
            <meshStandardMaterial
              map={textures.perimeterLedTexture ?? undefined}
              color="#e2e8f0"
              emissive="#34d399"
              emissiveMap={textures.perimeterLedTexture ?? undefined}
              emissiveIntensity={isFloodlit ? 1.25 : 0.48}
              roughness={0.3}
            />
          </mesh>

          {/* Exterior Sculptural Precast Raker Fins Supporting Upper Bowl */}
          <instancedMesh
            ref={rakerFinsRef}
            args={[undefined, undefined, g.structuralBayCount]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.6, 34, 4.2]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.76} metalness={0.18} />
          </instancedMesh>

          {/* Upper Tier Instanced Contoured Seats */}
          <instancedMesh
            ref={upperSeatsRef}
            args={[geometries.seatProto, undefined, upperSeatTransforms.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.48} metalness={0.08} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
}
