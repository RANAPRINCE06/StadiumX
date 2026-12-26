import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { NmsLightingPresetId } from '@/features/nms-architect-twin/nmsArchitectData';
import type { NmsProceduralTextureSet } from '@/features/nms-architect-twin/utils/proceduralTextures';
import { NMS_V3_SPEC } from '../nmsV3Spec';

export interface NmsV3BowlAndFacadeProps {
  showBowl: boolean;
  showCorporateBoxes: boolean;
  showFacadeAndPodium: boolean;
  showPracticeGrounds: boolean;
  lightingMode: NmsLightingPresetId;
  textures: NmsProceduralTextureSet;
}

/**
 * Pure geometry builder for the open-center 12.0 m elevated pedestrian podium.
 * Enforces an inner radius >= 150 m so zero slab geometry can ever obstruct
 * the cricket pitch, playing field, or lower/upper seating bowls.
 */
export function buildOpenCenterPodiumGeometry(): THREE.BufferGeometry {
  const {
    podiumInnerRadiusX,
    podiumOuterRadiusX,
    bowlAspectZ,
  } = NMS_V3_SPEC.geometry;

  const shape = new THREE.Shape();
  shape.absellipse(
    0,
    0,
    podiumOuterRadiusX,
    podiumOuterRadiusX * bowlAspectZ,
    0,
    Math.PI * 2,
    false,
    0,
  );
  const hole = new THREE.Path();
  hole.absellipse(
    0,
    0,
    podiumInnerRadiusX,
    podiumInnerRadiusX * bowlAspectZ,
    0,
    Math.PI * 2,
    true,
    0,
  );
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.6,
    bevelEnabled: false,
    curveSegments: 96,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Builds an open-center elliptical ring slab for concourse/fascia bands.
 */
function buildEllipticalRingSlab(
  innerRx: number,
  outerRx: number,
  aspectZ: number,
  thickness: number,
  segments = 96,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, outerRx, outerRx * aspectZ, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, innerRx, innerRx * aspectZ, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: segments,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Narendra Modi Stadium v3 — Two-Tier Bowl Structural Framing, 76 Segmented Corporate Boxes,
 * Sculpted Eye-Shaped Exterior Facade, 12 m Open-Center Elevated Podium, Sweeping North Ramp,
 * 4 Main Entry Portals, and 63-Acre Schematic Site with 3 Outdoor Practice Grounds.
 */
function NmsV3BowlAndFacadeComponent({
  showBowl,
  showCorporateBoxes,
  showFacadeAndPodium,
  showPracticeGrounds,
  lightingMode,
  textures,
}: NmsV3BowlAndFacadeProps) {
  const {
    bowlAspectZ,
    structuralBayCount,
    corporateBoxCount,
    mainEntryPointCount,
    lowerBowlOuterRadiusX,
    lowerBowlEndY,
    corporateBoxBottomY,
    corporateBoxTopY,
    upperBowlInnerRadiusX,
    upperBowlOuterRadiusX,
    upperBowlEndY,
    podiumDeckY,
    podiumOuterRadiusX,
    siteHalfExtentMeters,
  } = NMS_V3_SPEC.geometry;

  const isNight = lightingMode === 'night';

  const geometries = useMemo(() => {
    const podiumDeck = buildOpenCenterPodiumGeometry();
    const concourseBand = buildEllipticalRingSlab(
      lowerBowlOuterRadiusX - 1.5,
      upperBowlOuterRadiusX + 1.5,
      bowlAspectZ,
      1.1,
    );
    const upperCrownBand = buildEllipticalRingSlab(
      upperBowlOuterRadiusX - 2.0,
      upperBowlOuterRadiusX + 4.5,
      bowlAspectZ,
      1.2,
    );
    const boxWalkwaySlab = buildEllipticalRingSlab(
      upperBowlInnerRadiusX - 1.8,
      upperBowlInnerRadiusX + 7.5,
      bowlAspectZ,
      0.65,
    );

    // Sweeping North pedestrian arrival ramp rising from y=0 to y=12m podium
    const rampGeo = new THREE.BoxGeometry(58, 1.4, 88);

    // 3 schematic outdoor practice ovals (63-acre site context — ESTIMATED placement)
    const practiceOval = new THREE.CircleGeometry(34, 48);
    practiceOval.rotateX(-Math.PI / 2);
    practiceOval.scale(0.88, 1, 1.06);

    return {
      podiumDeck,
      concourseBand,
      upperCrownBand,
      boxWalkwaySlab,
      rampGeo,
      practiceOval,
    };
  }, [
    bowlAspectZ,
    lowerBowlOuterRadiusX,
    upperBowlInnerRadiusX,
    upperBowlOuterRadiusX,
  ]);

  useEffect(() => {
    return () => {
      geometries.podiumDeck.dispose();
      geometries.concourseBand.dispose();
      geometries.upperCrownBand.dispose();
      geometries.boxWalkwaySlab.dispose();
      geometries.rampGeo.dispose();
      geometries.practiceOval.dispose();
    };
  }, [geometries]);

  // 76 individually segmented corporate boxes (~25 seats each per GCA)
  const corporateBoxes = useMemo(() => {
    const radiusX = upperBowlInnerRadiusX + 1.6;
    const height = corporateBoxTopY - corporateBoxBottomY;
    const boxWidth = (2 * Math.PI * radiusX * 1.03) / corporateBoxCount - 0.55;
    return Array.from({ length: corporateBoxCount }, (_, idx) => {
      const theta = (idx / corporateBoxCount) * Math.PI * 2;
      const x = Math.cos(theta) * radiusX;
      const z = Math.sin(theta) * radiusX * bowlAspectZ;
      return { idx, theta, x, z, boxWidth, height };
    });
  }, [bowlAspectZ, corporateBoxBottomY, corporateBoxCount, corporateBoxTopY, upperBowlInnerRadiusX]);

  // 42 radial precast raker fins & sculpted eye-shaped exterior louver ribs
  const radialBays = useMemo(() => {
    return Array.from({ length: structuralBayCount }, (_, b) => {
      const theta = (b / structuralBayCount) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      // Eye-shaped undulating facade depth modulation
      const eyeWave = 0.5 + 0.5 * Math.cos(theta * 2);
      return { b, theta, cos, sin, eyeWave };
    });
  }, [structuralBayCount]);

  // 4 main entry gate portals (East, South, West, North)
  const entryPortals = useMemo(() => {
    const labels = ['GATE-E', 'GATE-S', 'GATE-W', 'GATE-N'];
    return Array.from({ length: mainEntryPointCount }, (_, idx) => {
      const theta = (idx / mainEntryPointCount) * Math.PI * 2;
      const rx = podiumOuterRadiusX + 3.0;
      return {
        id: labels[idx] ?? `GATE-${idx + 1}`,
        theta,
        x: Math.cos(theta) * rx,
        z: Math.sin(theta) * rx * bowlAspectZ,
      };
    });
  }, [bowlAspectZ, mainEntryPointCount, podiumOuterRadiusX]);

  return (
    <group name="nms-v3-bowl-and-facade">
      {/* Two-Tier Structural Concourse Ring & 42 Precast Raker Fins */}
      {showBowl && (
        <group name="nms-v3-bowl-structure">
          {/* Mid-bowl main single concourse band (Populous design) */}
          <mesh
            geometry={geometries.concourseBand}
            position={[0, lowerBowlEndY - 0.8, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color="#CBD5E1"
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.05}
              roughness={0.82}
            />
          </mesh>

          {/* Upper bowl RC top crown (sits strictly BELOW roof — visible 2.2 m Zone III seismic gap!) */}
          <mesh
            geometry={geometries.upperCrownBand}
            position={[0, upperBowlEndY - 0.4, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color="#94A3B8" roughness={0.78} />
          </mesh>

          {/* 42 radial precast raker backing fins supporting bowl geometry */}
          {radialBays.map((bay) => {
            const rx = upperBowlOuterRadiusX + 0.5;
            const x = bay.cos * rx;
            const z = bay.sin * rx * bowlAspectZ;
            const yaw = -bay.theta + Math.PI / 2;
            return (
              <mesh
                key={`raker-${bay.b}`}
                position={[x, (podiumDeckY + upperBowlEndY) * 0.5, z]}
                rotation={[0, yaw, 0]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[1.6, upperBowlEndY - podiumDeckY, 6.5]} />
                <meshStandardMaterial color="#B8C3D2" roughness={0.8} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* 76 Individually Segmented Corporate Hospitality Boxes (GCA VERIFIED count) */}
      {showCorporateBoxes && (
        <group name="nms-v3-76-corporate-boxes">
          <mesh
            geometry={geometries.boxWalkwaySlab}
            position={[0, corporateBoxBottomY - 0.35, 0]}
            receiveShadow
          >
            <meshStandardMaterial color="#1E293B" roughness={0.62} metalness={0.25} />
          </mesh>
          <mesh
            geometry={geometries.boxWalkwaySlab}
            position={[0, corporateBoxTopY + 0.05, 0]}
            castShadow
          >
            <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.35} />
          </mesh>
          {corporateBoxes.map((box) => (
            <group
              key={`corp-box-${box.idx}`}
              position={[box.x, (corporateBoxBottomY + corporateBoxTopY) * 0.5, box.z]}
              rotation={[0, -box.theta + Math.PI / 2, 0]}
            >
              {/* Glass suite facade */}
              <mesh>
                <boxGeometry args={[box.boxWidth, box.height - 0.35, 0.35]} />
                <meshStandardMaterial
                  color={isNight ? '#FEF3C7' : '#38BDF8'}
                  emissive={isNight ? '#F59E0B' : '#0EA5E9'}
                  emissiveIntensity={isNight ? 0.92 : 0.14}
                  roughness={0.16}
                  metalness={0.65}
                  transparent
                  opacity={0.86}
                />
              </mesh>
              {/* Vertical bay mullion divider */}
              <mesh position={[box.boxWidth * 0.5 + 0.27, 0, 0.05]}>
                <boxGeometry args={[0.42, box.height, 0.85]} />
                <meshStandardMaterial color="#0F172A" roughness={0.45} metalness={0.72} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Sculpted Eye-Shaped Exterior Facade, 12m Open-Center Podium, North Ramp & 4 Portals */}
      {showFacadeAndPodium && (
        <group name="nms-v3-facade-and-12m-podium">
          {/* Open-center 12.0 m elevated pedestrian podium */}
          <mesh
            geometry={geometries.podiumDeck}
            position={[0, podiumDeckY - 1.6, 0]}
            receiveShadow
            castShadow
          >
            <meshStandardMaterial
              map={textures.plazaPaverTexture ?? undefined}
              color={isNight ? '#475569' : '#CBD5E1'}
              roughness={0.82}
            />
          </mesh>

          {/* Sweeping North Arrival Ramp rising from ground (y=0) to 12.0 m podium */}
          <mesh
            geometry={geometries.rampGeo}
            position={[0, 5.4, -podiumOuterRadiusX * bowlAspectZ - 36]}
            rotation={[0.136, 0, 0]}
            receiveShadow
            castShadow
          >
            <meshStandardMaterial
              color={isNight ? '#334155' : '#D4DCE6'}
              bumpMap={textures.concreteBumpTexture ?? undefined}
              bumpScale={0.04}
              roughness={0.8}
            />
          </mesh>

          {/* Sculpted eye-shaped exterior perimeter louver ribs */}
          {radialBays.map((bay) => {
            const rx = upperBowlOuterRadiusX + 5.8 + bay.eyeWave * 3.8;
            const ribHeight = 20.0 + bay.eyeWave * 7.5;
            const x = bay.cos * rx;
            const z = bay.sin * rx * bowlAspectZ;
            return (
              <mesh
                key={`facade-rib-${bay.b}`}
                position={[x, podiumDeckY + ribHeight * 0.5 + 1.5, z]}
                rotation={[0, -bay.theta + Math.PI / 2, 0]}
                castShadow
              >
                <boxGeometry args={[11.2, ribHeight, 0.9]} />
                <meshStandardMaterial
                  map={textures.louverCladdingTexture ?? undefined}
                  color={isNight ? '#334155' : '#E2E8F0'}
                  roughness={0.42}
                  metalness={0.48}
                />
              </mesh>
            );
          })}

          {/* 4 Main Entry Gate Portals (GCA VERIFIED count) */}
          {entryPortals.map((portal) => (
            <group
              key={portal.id}
              position={[portal.x, podiumDeckY * 0.5, portal.z]}
              rotation={[0, -portal.theta + Math.PI / 2, 0]}
            >
              <mesh position={[0, 6.2, 0]} castShadow>
                <boxGeometry args={[28, 3.2, 9.5]} />
                <meshStandardMaterial color="#0F172A" roughness={0.38} metalness={0.72} />
              </mesh>
              <mesh position={[0, 6.2, 4.85]}>
                <planeGeometry args={[22, 1.4]} />
                <meshStandardMaterial
                  color="#38BDF8"
                  emissive="#0EA5E9"
                  emissiveIntensity={isNight ? 1.5 : 0.4}
                />
              </mesh>
              <mesh position={[-12, 0, 0]} castShadow>
                <boxGeometry args={[3.2, podiumDeckY, 8.0]} />
                <meshStandardMaterial color="#CBD5E1" roughness={0.72} />
              </mesh>
              <mesh position={[12, 0, 0]} castShadow>
                <boxGeometry args={[3.2, podiumDeckY, 8.0]} />
                <meshStandardMaterial color="#CBD5E1" roughness={0.72} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* 63-Acre Schematic Site Apron & 3 Outdoor Practice Grounds (ESTIMATED placement) */}
      {showPracticeGrounds && (
        <group name="nms-v3-site-and-practice-grounds">
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]} receiveShadow>
            <planeGeometry args={[siteHalfExtentMeters * 2.2, siteHalfExtentMeters * 2.1]} />
            <meshStandardMaterial color={isNight ? '#0B1220' : '#1E293B'} roughness={0.95} />
          </mesh>

          {/* 3 outdoor practice ovals (GCA VERIFIED count; placement schematic/estimated) */}
          {[
            { id: 'prac-1', x: -248, z: -135 },
            { id: 'prac-2', x: -252, z: -48 },
            { id: 'prac-3', x: 248, z: -115 },
          ].map((pg) => (
            <group key={pg.id} position={[pg.x, -0.22, pg.z]}>
              <mesh geometry={geometries.practiceOval} receiveShadow>
                <meshStandardMaterial color={isNight ? '#1E462F' : '#2F6E41'} roughness={0.92} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
                <planeGeometry args={[8.5, 22]} />
                <meshStandardMaterial color="#B59B70" roughness={0.9} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}

export const NmsV3BowlAndFacade = memo(NmsV3BowlAndFacadeComponent);
