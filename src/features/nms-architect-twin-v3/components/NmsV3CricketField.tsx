import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { NmsLightingPresetId } from '@/features/nms-architect-twin/nmsArchitectData';
import type { NmsProceduralTextureSet } from '@/features/nms-architect-twin/utils/proceduralTextures';
import { NMS_V3_SPEC } from '../nmsV3Spec';

export interface NmsV3CricketFieldProps {
  visible: boolean;
  lightingMode: NmsLightingPresetId;
  textures: NmsProceduralTextureSet;
}

/**
 * Narendra Modi Stadium v3 — Primary-Source Playing Field Oval & 11-Strip Square.
 *
 * - VERIFIED oval playing surface: GCA 150 yd × 180 yd = 137.16 m × 164.59 m (r=68.58 × 82.30 m).
 * - REFERENCE_DERIVED match boundary rope (center strip): ~70.0 m square × ~75.5 m straight.
 * - VERIFIED 11 alternating red/black soil pitches (PIB PRID 1700231), exact 20.12 m (22 yd) stumps.
 */
function NmsV3CricketFieldComponent({
  visible,
  lightingMode,
  textures,
}: NmsV3CricketFieldProps) {
  const {
    fieldRadiusX,
    fieldRadiusZ,
    boundaryRopeRadiusX,
    boundaryRopeRadiusZ,
    stumpToStumpMeters,
    pitchStripLengthMeters,
    pitchStripWidthMeters,
    centralStripCount,
    bowlAspectZ,
    lowerBowlInnerRadiusX,
  } = NMS_V3_SPEC.geometry;

  const isNight = lightingMode === 'night';

  const geometries = useMemo(() => {
    // Exact 150 yd × 180 yd playing oval
    const outfieldGeo = new THREE.CircleGeometry(1, 96);
    outfieldGeo.rotateX(-Math.PI / 2);
    outfieldGeo.scale(fieldRadiusX, 1, fieldRadiusZ);

    // Outer perimeter turf apron connecting exact playing oval to lower bowl wall
    const apronShape = new THREE.Shape();
    apronShape.absellipse(
      0,
      0,
      lowerBowlInnerRadiusX + 0.4,
      lowerBowlInnerRadiusX * bowlAspectZ + 0.4,
      0,
      Math.PI * 2,
      false,
      0,
    );
    const apronHole = new THREE.Path();
    apronHole.absellipse(0, 0, fieldRadiusX - 0.5, fieldRadiusZ - 0.5, 0, Math.PI * 2, true, 0);
    apronShape.holes.push(apronHole);
    const apronGeo = new THREE.ShapeGeometry(apronShape, 96);
    apronGeo.rotateX(-Math.PI / 2);

    // Distinct match boundary rope tube (~70.0 m square × ~75.5 m straight)
    const ropePts: THREE.Vector3[] = [];
    const ropeSegs = 128;
    for (let i = 0; i <= ropeSegs; i++) {
      const theta = (i / ropeSegs) * Math.PI * 2;
      ropePts.push(
        new THREE.Vector3(
          Math.cos(theta) * boundaryRopeRadiusX,
          0.16,
          Math.sin(theta) * boundaryRopeRadiusZ,
        ),
      );
    }
    const boundaryRopeGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ropePts, true),
      128,
      0.22,
      8,
      true,
    );

    // 30-yard (27.43 m) fielding inner circle (two semi-circles + straights)
    const circlePts: THREE.Vector3[] = [];
    const r30 = 27.43;
    const halfStump = stumpToStumpMeters / 2;
    for (let i = 0; i <= 32; i++) {
      const a = Math.PI + (i / 32) * Math.PI;
      circlePts.push(new THREE.Vector3(Math.cos(a) * r30, 0.08, -halfStump + Math.sin(a) * r30));
    }
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI;
      circlePts.push(new THREE.Vector3(Math.cos(a) * r30, 0.08, halfStump + Math.sin(a) * r30));
    }
    const innerCircleGeo = new THREE.BufferGeometry().setFromPoints(circlePts);

    // Sub-soil perimeter drainage grating ring around exact field oval edge
    const drainShape = new THREE.Shape();
    drainShape.absellipse(0, 0, fieldRadiusX + 1.4, fieldRadiusZ + 1.4, 0, Math.PI * 2, false, 0);
    const drainHole = new THREE.Path();
    drainHole.absellipse(0, 0, fieldRadiusX - 0.1, fieldRadiusZ - 0.1, 0, Math.PI * 2, true, 0);
    drainShape.holes.push(drainHole);
    const drainRingGeo = new THREE.ShapeGeometry(drainShape, 96);
    drainRingGeo.rotateX(-Math.PI / 2);

    // Perimeter LED advertising board ring hugging bowl toe
    const ledPoints: THREE.Vector3[] = [];
    const ledRadiusX = lowerBowlInnerRadiusX - 1.2;
    const ledRadiusZ = lowerBowlInnerRadiusX * bowlAspectZ - 1.2;
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ledPoints.push(new THREE.Vector3(Math.cos(a) * ledRadiusX, 0.85, Math.sin(a) * ledRadiusZ));
    }
    const ledCurve = new THREE.CatmullRomCurve3(ledPoints, true);
    const ledGeo = new THREE.TubeGeometry(ledCurve, 96, 0.42, 6, true);

    return {
      outfieldGeo,
      apronGeo,
      boundaryRopeGeo,
      innerCircleGeo,
      drainRingGeo,
      ledGeo,
    };
  }, [
    bowlAspectZ,
    boundaryRopeRadiusX,
    boundaryRopeRadiusZ,
    fieldRadiusX,
    fieldRadiusZ,
    lowerBowlInnerRadiusX,
    stumpToStumpMeters,
  ]);

  useEffect(() => {
    return () => {
      geometries.outfieldGeo.dispose();
      geometries.apronGeo.dispose();
      geometries.boundaryRopeGeo.dispose();
      geometries.innerCircleGeo.dispose();
      geometries.drainRingGeo.dispose();
      geometries.ledGeo.dispose();
    };
  }, [geometries]);

  // 11 alternating red/black soil cricket strips centered on (0,0,0)
  const strips = useMemo(() => {
    const pitchSpacing = 3.25;
    const half = (centralStripCount - 1) / 2;
    return Array.from({ length: centralStripCount }, (_, idx) => {
      const offsetX = (idx - half) * pitchSpacing;
      const isCenter = idx === Math.floor(centralStripCount / 2);
      const isRedSoil = idx % 2 === 0;
      return {
        idx,
        offsetX,
        isCenter,
        color: isCenter ? '#C9AE7E' : isRedSoil ? '#A86E4E' : '#7D7465',
      };
    });
  }, [centralStripCount]);

  if (!visible) return null;

  const halfStump = stumpToStumpMeters / 2; // exact 10.06 m

  return (
    <group name="nms-v3-cricket-field">
      {/* Main 150 yd × 180 yd outfield oval */}
      <mesh geometry={geometries.outfieldGeo} receiveShadow position={[0, 0.02, 0]}>
        <meshStandardMaterial
          map={textures.outfieldGrassTexture ?? undefined}
          bumpMap={textures.turfBumpTexture ?? undefined}
          bumpScale={0.04}
          color={isNight ? '#336D3E' : '#3C8142'}
          roughness={0.86}
          metalness={0.02}
        />
      </mesh>

      {/* Outer turf apron up to lower bowl toe */}
      <mesh geometry={geometries.apronGeo} receiveShadow position={[0, 0.01, 0]}>
        <meshStandardMaterial color={isNight ? '#1E342B' : '#2C5139'} roughness={0.92} />
      </mesh>

      {/* Sub-soil perimeter drainage grating collar (30-min drainage ref.) */}
      <mesh geometry={geometries.drainRingGeo} position={[0, 0.05, 0]}>
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.45} />
      </mesh>

      {/* Distinct match boundary rope (~70 m square × ~75.5 m straight) */}
      <mesh geometry={geometries.boundaryRopeGeo} castShadow={false}>
        <meshStandardMaterial
          color="#F8FAFC"
          emissive={isNight ? '#CBD5E1' : '#000000'}
          emissiveIntensity={isNight ? 0.25 : 0}
          roughness={0.4}
        />
      </mesh>

      {/* 30-yard fielding circle line */}
      <lineLoop geometry={geometries.innerCircleGeo}>
        <lineBasicMaterial color="#FFFFFF" transparent opacity={0.72} />
      </lineLoop>

      {/* Central square base pad */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow>
        <planeGeometry args={[centralStripCount * 3.35 + 2.4, pitchStripLengthMeters + 5.0]} />
        <meshStandardMaterial color={isNight ? '#5C6D46' : '#7C8C57'} roughness={0.92} />
      </mesh>

      {/* 11 alternating red/black soil pitches */}
      {strips.map((strip) => (
        <group key={`pitch-strip-${strip.idx}`} position={[strip.offsetX, 0.06, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[pitchStripWidthMeters, pitchStripLengthMeters]} />
            <meshStandardMaterial
              color={strip.color}
              roughness={0.88}
              metalness={0.01}
            />
          </mesh>

          {/* Popping & bowling creases at exact 20.12 m (22 yd) stump-to-stump distance */}
          {[-halfStump, halfStump].map((zPos, endIdx) => (
            <group key={`end-${strip.idx}-${endIdx}`} position={[0, 0.01, zPos]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.64, 0.07]} />
                <meshBasicMaterial color="#F8FAFC" />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, endIdx === 0 ? 1.22 : -1.22]}>
                <planeGeometry args={[3.66, 0.07]} />
                <meshBasicMaterial color="#F8FAFC" />
              </mesh>
              {/* Three wooden stumps on center match strip */}
              {strip.isCenter &&
                [-0.114, 0, 0.114].map((sx, stumpIdx) => (
                  <mesh key={`stump-${stumpIdx}`} position={[sx, 0.36, 0]} castShadow>
                    <cylinderGeometry args={[0.022, 0.022, 0.72, 6]} />
                    <meshStandardMaterial color="#E5D3B3" roughness={0.65} />
                  </mesh>
                ))}
            </group>
          ))}
        </group>
      ))}

      {/* Perimeter LED advertising ring */}
      <mesh geometry={geometries.ledGeo}>
        <meshStandardMaterial
          map={textures.perimeterLedTexture ?? undefined}
          color="#0284C7"
          emissive={isNight ? '#0EA5E9' : '#0369A1'}
          emissiveIntensity={isNight ? 1.25 : 0.35}
          roughness={0.28}
        />
      </mesh>
    </group>
  );
}

export const NmsV3CricketField = memo(NmsV3CricketFieldComponent);
