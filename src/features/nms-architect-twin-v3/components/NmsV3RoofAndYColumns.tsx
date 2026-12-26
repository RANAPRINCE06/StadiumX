import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { NmsLightingPresetId } from '@/features/nms-architect-twin/nmsArchitectData';
import type { NmsProceduralTextureSet } from '@/features/nms-architect-twin/utils/proceduralTextures';
import { NMS_V3_LIGHTING_THEMES, NMS_V3_SPEC } from '../nmsV3Spec';

export interface NmsV3RoofAndYColumnsProps {
  showRoof: boolean;
  showYColumns: boolean;
  lightingMode: NmsLightingPresetId;
  textures: NmsProceduralTextureSet;
}

/**
 * Pure geometry builder for the sinusoidal PTFE fiberglass tensile roof membrane.
 * Verified engineering basis (Walter P Moore / SEI 2023):
 * - Exact 30.0 m cantilever (162 m outer compression ring → 132 m inner tension cable ring)
 * - 42 radial structural bays with alternating ridge & valley pre-stretched cables
 */
export function buildV3PtfeTensileMembraneGeometry(): THREE.BufferGeometry {
  const {
    structuralBayCount,
    bowlAspectZ,
    roofOuterCompressionRadiusX,
    roofInnerTensionRadiusX,
    roofOuterEdgeY,
    roofInnerRingY,
    roofRidgeAmpY,
  } = NMS_V3_SPEC.geometry;

  const angularSegs = structuralBayCount * 4; // crisp peak/valley resolution
  const radialSegs = 10;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= angularSegs; i++) {
    const u = i / angularSegs;
    const theta = u * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Alternating ridge (+1) and valley (-1) across the 42 precast structural bays
    const wave = Math.cos(theta * structuralBayCount);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs; // 0 = inner tension cable ring, 1 = outer compression ring
      const rx =
        roofInnerTensionRadiusX +
        (roofOuterCompressionRadiusX - roofInnerTensionRadiusX) * v;
      const rz = rx * bowlAspectZ;

      // Subtle catenary sag + ridge/valley amplitude peaking mid-cantilever
      const waveEnvelope = Math.sin(v * Math.PI * 0.85 + 0.15);
      const baseLineY = roofInnerRingY + (roofOuterEdgeY - roofInnerRingY) * v;
      const catenaryDip = -Math.sin(v * Math.PI) * 0.9;
      const y = baseLineY + catenaryDip + wave * roofRidgeAmpY * waveEnvelope;

      positions.push(cos * rx, y, sin * rz);
      uvs.push(u * 21, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < angularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Narendra Modi Stadium v3 — 42 Precast Y-Columns, Seismic Zone III Isolation Gap,
 * Dual-Chord Outer Compression Ring + Gutter, Single Inner Tension Cable Ring,
 * 30 m Cantilever PTFE Tensile Membrane, and Shadowless Roof-Edge LED Halo.
 */
function NmsV3RoofAndYColumnsComponent({
  showRoof,
  showYColumns,
  lightingMode,
  textures,
}: NmsV3RoofAndYColumnsProps) {
  const {
    structuralBayCount,
    bowlAspectZ,
    yColumnBaseRadiusX,
    yColumnTopRadiusX,
    yColumnTopY,
    roofOuterCompressionRadiusX,
    roofInnerTensionRadiusX,
    roofOuterEdgeY,
    roofInnerRingY,
    roofRidgeAmpY,
    podiumDeckY,
  } = NMS_V3_SPEC.geometry;

  const theme = NMS_V3_LIGHTING_THEMES[lightingMode];

  const roofGeos = useMemo(() => {
    const membrane = buildV3PtfeTensileMembraneGeometry();

    // Dual-chord outer steel compression ring (upper chord + lower chord with gutter)
    const buildEllipseTube = (rx: number, y: number, tubeRadius: number, segs = 128) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * rx, y, Math.sin(theta) * rx * bowlAspectZ));
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), segs, tubeRadius, 8, true);
    };

    const outerUpperChord = buildEllipseTube(roofOuterCompressionRadiusX + 1.8, roofOuterEdgeY + 2.1, 0.78);
    const outerLowerChord = buildEllipseTube(roofOuterCompressionRadiusX + 0.2, roofOuterEdgeY - 0.6, 0.85);
    const rainwaterGutter = buildEllipseTube(roofOuterCompressionRadiusX + 0.8, roofOuterEdgeY - 1.3, 0.48);

    // Single-looped inner tension cable ring (exact 30.0 m cantilever inward)
    const innerTensionCable = buildEllipseTube(roofInnerTensionRadiusX, roofInnerRingY, 0.42);
    // Subtle inner fascia valence housing the shadowless LED halo
    const ledHousingRing = buildEllipseTube(roofInnerTensionRadiusX - 0.35, roofInnerRingY - 1.05, 0.38);

    // Alternating ridge & valley radial pre-stretched cable line segments
    const cablePositions: number[] = [];
    const trussPositions: number[] = [];
    for (let b = 0; b < structuralBayCount; b++) {
      const thetaRidge = (b / structuralBayCount) * Math.PI * 2;
      const thetaValley = ((b + 0.5) / structuralBayCount) * Math.PI * 2;

      const addRadialCable = (theta: number, isRidge: boolean) => {
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const amp = isRidge ? roofRidgeAmpY : -roofRidgeAmpY;
        const innerY = roofInnerRingY + amp * 0.25;
        const midRx = (roofInnerTensionRadiusX + roofOuterCompressionRadiusX) * 0.5;
        const midY = (roofInnerRingY + roofOuterEdgeY) * 0.5 - 0.75 + amp;
        const outerY = roofOuterEdgeY + (isRidge ? 2.1 : -0.5);

        cablePositions.push(
          cos * roofInnerTensionRadiusX,
          innerY,
          sin * roofInnerTensionRadiusX * bowlAspectZ,
          cos * midRx,
          midY,
          sin * midRx * bowlAspectZ,
          cos * midRx,
          midY,
          sin * midRx * bowlAspectZ,
          cos * (roofOuterCompressionRadiusX + (isRidge ? 1.8 : 0.2)),
          outerY,
          sin * (roofOuterCompressionRadiusX + (isRidge ? 1.8 : 0.2)) * bowlAspectZ,
        );
      };

      addRadialCable(thetaRidge, true);
      addRadialCable(thetaValley, false);

      // Dual-chord outer truss diagonals connecting upper & lower compression chords
      const cosA = Math.cos(thetaRidge);
      const sinA = Math.sin(thetaRidge);
      const cosB = Math.cos(thetaValley);
      const sinB = Math.sin(thetaValley);

      trussPositions.push(
        cosA * (roofOuterCompressionRadiusX + 1.8),
        roofOuterEdgeY + 2.1,
        sinA * (roofOuterCompressionRadiusX + 1.8) * bowlAspectZ,
        cosA * (roofOuterCompressionRadiusX + 0.2),
        roofOuterEdgeY - 0.6,
        sinA * (roofOuterCompressionRadiusX + 0.2) * bowlAspectZ,
        cosA * (roofOuterCompressionRadiusX + 1.8),
        roofOuterEdgeY + 2.1,
        sinA * (roofOuterCompressionRadiusX + 1.8) * bowlAspectZ,
        cosB * (roofOuterCompressionRadiusX + 0.2),
        roofOuterEdgeY - 0.6,
        sinB * (roofOuterCompressionRadiusX + 0.2) * bowlAspectZ,
      );
    }

    const radialCableGeo = new THREE.BufferGeometry();
    radialCableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePositions, 3));

    const outerTrussWebGeo = new THREE.BufferGeometry();
    outerTrussWebGeo.setAttribute('position', new THREE.Float32BufferAttribute(trussPositions, 3));

    return {
      membrane,
      outerUpperChord,
      outerLowerChord,
      rainwaterGutter,
      innerTensionCable,
      ledHousingRing,
      radialCableGeo,
      outerTrussWebGeo,
    };
  }, [
    bowlAspectZ,
    roofInnerRingY,
    roofInnerTensionRadiusX,
    roofOuterCompressionRadiusX,
    roofOuterEdgeY,
    roofRidgeAmpY,
    structuralBayCount,
  ]);

  useEffect(() => {
    return () => {
      roofGeos.membrane.dispose();
      roofGeos.outerUpperChord.dispose();
      roofGeos.outerLowerChord.dispose();
      roofGeos.rainwaterGutter.dispose();
      roofGeos.innerTensionCable.dispose();
      roofGeos.ledHousingRing.dispose();
      roofGeos.radialCableGeo.dispose();
      roofGeos.outerTrussWebGeo.dispose();
    };
  }, [roofGeos]);

  const bayTransforms = useMemo(() => {
    return Array.from({ length: structuralBayCount }, (_, b) => {
      const theta = (b / structuralBayCount) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const baseX = cos * yColumnBaseRadiusX;
      const baseZ = sin * yColumnBaseRadiusX * bowlAspectZ;
      const topX = cos * yColumnTopRadiusX;
      const topZ = sin * yColumnTopRadiusX * bowlAspectZ;

      const ledX = cos * (roofInnerTensionRadiusX - 0.55);
      const ledZ = sin * (roofInnerTensionRadiusX - 0.55) * bowlAspectZ;

      return { b, theta, cos, sin, baseX, baseZ, topX, topZ, ledX, ledZ };
    });
  }, [
    bowlAspectZ,
    roofInnerTensionRadiusX,
    structuralBayCount,
    yColumnBaseRadiusX,
    yColumnTopRadiusX,
  ]);

  const trunkHeight = yColumnTopY - podiumDeckY - 12.5;
  const armLength = 15.0;

  return (
    <group name="nms-v3-roof-and-y-columns">
      {/* 42 Precast Y-Columns with Elastomeric Seismic Isolation Bearings */}
      {showYColumns && (
        <group name="nms-v3-42-y-columns">
          {bayTransforms.map((bay) => {
            const yaw = -bay.theta + Math.PI / 2;
            const midX = (bay.baseX + bay.topX) * 0.5;
            const midZ = (bay.baseZ + bay.topZ) * 0.5;
            const splitY = podiumDeckY + trunkHeight;

            return (
              <group key={`ycol-${bay.b}`}>
                {/* Main inclined precast concrete pier rising from 12 m podium */}
                <mesh
                  position={[midX, podiumDeckY + trunkHeight * 0.5, midZ]}
                  rotation={[0, yaw, 0]}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry args={[2.1, trunkHeight, 2.7]} />
                  <meshStandardMaterial
                    color="#D6DCE5"
                    bumpMap={textures.concreteBumpTexture ?? undefined}
                    bumpScale={0.08}
                    roughness={0.78}
                    metalness={0.05}
                  />
                </mesh>

                {/* Twin V-arms flaring to support dual-chord compression ring */}
                <group position={[bay.topX, splitY, bay.topZ]} rotation={[0, yaw, 0]}>
                  <mesh position={[-3.3, 6.2, 0]} rotation={[0, 0, -0.44]} castShadow>
                    <boxGeometry args={[1.35, armLength, 1.9]} />
                    <meshStandardMaterial color="#E2E8F0" roughness={0.72} metalness={0.08} />
                  </mesh>
                  <mesh position={[3.3, 6.2, 0]} rotation={[0, 0, 0.44]} castShadow>
                    <boxGeometry args={[1.35, armLength, 1.9]} />
                    <meshStandardMaterial color="#E2E8F0" roughness={0.72} metalness={0.08} />
                  </mesh>

                  {/* Elastomeric Seismic Zone III Bearing Caps (visible isolation gap!) */}
                  <mesh position={[-6.1, 12.2, 0]}>
                    <cylinderGeometry args={[0.92, 1.05, 0.95, 10]} />
                    <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.75} />
                  </mesh>
                  <mesh position={[6.1, 12.2, 0]}>
                    <cylinderGeometry args={[0.92, 1.05, 0.95, 10]} />
                    <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.75} />
                  </mesh>
                </group>
              </group>
            );
          })}
        </group>
      )}

      {/* PTFE 30m Cantilever Tensile Roof & Shadowless LED Ring */}
      {showRoof && (
        <group name="nms-v3-ptfe-30m-roof">
          {/* Sinusoidal translucent PTFE fiberglass tensile membrane */}
          <mesh geometry={roofGeos.membrane} castShadow receiveShadow>
            <meshPhysicalMaterial
              map={textures.ptfeMembraneTexture ?? undefined}
              color="#F4F7FB"
              roughness={0.34}
              metalness={0.04}
              transmission={0.22}
              thickness={0.35}
              transparent
              opacity={0.94}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Dual-chord steel outer compression ring */}
          <mesh geometry={roofGeos.outerUpperChord} castShadow>
            <meshStandardMaterial color="#475569" roughness={0.36} metalness={0.78} />
          </mesh>
          <mesh geometry={roofGeos.outerLowerChord} castShadow>
            <meshStandardMaterial color="#334155" roughness={0.38} metalness={0.82} />
          </mesh>

          {/* Integrated lower-chord perimeter rainwater gutter */}
          <mesh geometry={roofGeos.rainwaterGutter}>
            <meshStandardMaterial color="#0F172A" roughness={0.42} metalness={0.68} />
          </mesh>

          {/* Single-looped inner tension cable ring */}
          <mesh geometry={roofGeos.innerTensionCable}>
            <meshStandardMaterial color="#94A3B8" roughness={0.3} metalness={0.88} />
          </mesh>

          {/* LED luminaire housing rail */}
          <mesh geometry={roofGeos.ledHousingRing}>
            <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.75} />
          </mesh>

          {/* Alternating radial ridge & valley pre-stretched cables */}
          <lineSegments geometry={roofGeos.radialCableGeo}>
            <lineBasicMaterial color="#CBD5E1" />
          </lineSegments>

          {/* Dual-chord outer truss diagonals */}
          <lineSegments geometry={roofGeos.outerTrussWebGeo}>
            <lineBasicMaterial color="#64748B" />
          </lineSegments>

          {/* 42 Shadowless Roof-Edge LED Floodlight Banks (ZERO high-mast poles) */}
          <group name="nms-v3-led-halo">
            {bayTransforms.map((bay) => (
              <mesh
                key={`led-${bay.b}`}
                position={[bay.ledX, roofInnerRingY - 1.15, bay.ledZ]}
                rotation={[0.42, -bay.theta + Math.PI / 2, 0]}
              >
                <boxGeometry args={[4.4, 0.9, 0.55]} />
                <meshStandardMaterial
                  color="#F8FAFC"
                  emissive="#E0F2FE"
                  emissiveIntensity={theme.ledEmissive}
                  roughness={0.18}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>
        </group>
      )}
    </group>
  );
}

export const NmsV3RoofAndYColumns = memo(NmsV3RoofAndYColumnsComponent);
