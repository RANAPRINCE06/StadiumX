import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { NmsV3BowlAndFacade } from './components/NmsV3BowlAndFacade';
import { NmsV3RoofAndYColumns } from './components/NmsV3RoofAndYColumns';
import { RoofAndFacade } from '../nms-architect-twin/components/RoofAndFacade';
import { CricketGround } from '../nms-architect-twin/components/CricketGround';
import { NmsV3CricketField } from './components/NmsV3CricketField';
import { NMS_V3_CAMERA_PRESETS } from './nmsV3Spec';
import { NMS_ARCHITECTURAL_SPEC, type NmsLightingPresetId } from '../nms-architect-twin/nmsArchitectData';
import { createNmsProceduralTextures, type NmsProceduralTextureSet } from '../nms-architect-twin/utils/proceduralTextures';
import { buildSpectatorChairShellGeometry, SeatingBowl } from '../nms-architect-twin/components/SeatingBowl';
import { resolveLodFromDistance, type NmsLodTier } from '../nms-architect-twin/utils/lodUtils';
import {
  buildSeatSpatialIndex, computeSpectatorCameraFromSeat, generateNmsSeatCatalog,
  NMS_QUADRANT_IDS, NMS_QUADRANT_CENTER_POINTS, partitionSeatCatalogByQuadrant, raycastQuadrantSeatsAccelerated,
  type NmsQuadrantId,
  type NmsSeatSelectionRecord,
} from '../nms-architect-twin/utils/seatSelectionUtils';

/**
 * Independent visualization model. All coordinates are in metres, Y up.
 * The seat catalog and field are reused for compatibility. No surveyed BIM is implied.
 * Mount NmsV31Scene inside a Canvas, or use NmsV31ArchitecturalTwin for a self-contained viewer.
 */
export const NMS_V31_GEOMETRY_MANIFEST = [
  { component: 'Bowl plan and tiers', source: 'https://populous.com/showcases/narendra-modi-stadium', dimensions: 'Two tiers; radii and slopes retained from v2', confidence: 'REFERENCE_DERIVED', status: 'Procedural', assumptions: 'Near circular ellipse; no surveyed plan or section available.' },
  { component: 'Roof membrane and rings', source: 'https://www.walterpmoore.com/news/howzat-for-worlds-largest-cricket-stadium', dimensions: 'Approximately 30 m cantilever', confidence: 'VERIFIED', status: 'Concept verified', assumptions: 'Ring elevations, cable spacing, sag and cross sections are estimates. Drainage falls outward.' },
  { component: 'Roof supports', source: 'https://www.walterpmoore.com/news/howzat-for-worlds-largest-cricket-stadium', dimensions: 'Steel V supports on RC columns at concourse', confidence: 'REFERENCE_DERIVED', status: 'Concept verified', assumptions: 'Support spacing and member sizes are estimated; roof and bowl are separately represented.' },
  { component: 'Concrete Y columns', source: 'https://worldsteel.org/media/steel-stories/construction-building/narendra-modi-stadium-construction/', dimensions: 'Section sizes unavailable', confidence: 'REFERENCE_DERIVED', status: 'Procedural', assumptions: 'Illustrative bifurcated concrete supports; actual positions require structural drawings.' },
  { component: 'Podium and north approach', source: 'https://populous.com/showcases/narendra-modi-stadium', dimensions: '12 m ascent', confidence: 'VERIFIED', status: 'Concept verified', assumptions: 'Ramp alignment, width and plan extent are estimated.' },
  { component: 'Facade and entrances', source: 'https://populous.com/showcases/narendra-modi-stadium', dimensions: 'Unavailable', confidence: 'ESTIMATED', status: 'Visual interpretation', assumptions: 'Panel depth and portal locations are illustrative.' },
  { component: 'Seats and aisles', source: 'Existing v2 seat catalog', dimensions: 'Procedural catalog', confidence: 'ESTIMATED', status: 'Compatible IDs', assumptions: 'Visualization seats are not official ticket inventory. Aisle and tunnel cutouts follow catalog rules.' },
  { component: 'Field and pitch', source: 'https://gujaratcricketassociation.com/', dimensions: '22 yd between wickets; field outline inherited from v3', confidence: 'REFERENCE_DERIVED', status: 'Inherited', assumptions: 'Boundary rope and playing surface are separate; match rope positions vary.' },
  { component: 'Practice grounds and internal rooms', source: 'https://populous.com/showcases/narendra-modi-stadium', dimensions: 'Unavailable', confidence: 'UNAVAILABLE', status: 'Not reconstructed', assumptions: 'Surveyed site and interior plans required for placement.' },
] as const;

const TAU = Math.PI * 2;
const G = NMS_ARCHITECTURAL_SPEC.geometry;
const ASPECT = G.bowlAspectZ;
// These are visualization parameters, except the documented roof projection and podium ascent.
const ROOF = { rx: 162, y: 47.4, rise: 2, span: 30, bays: G.structuralBayCount, ridge: 1.25 };
const point = (theta: number, rx: number, y: number) =>
  new THREE.Vector3(Math.cos(theta) * rx, y, Math.sin(theta) * rx * ASPECT);

function outward(theta: number) {
  return new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta) / ASPECT).normalize();
}

// A true normal offset keeps the horizontal projection 30 m around the ellipse.
export function nmsV31RoofPoint(theta: number, t: number, wave = true) {
  const p = point(theta, ROOF.rx, ROOF.y).addScaledVector(outward(theta), -ROOF.span * (1 - t));
  const envelope = Math.sin(Math.PI * t);
  p.y += ROOF.rise * (1 - t) - 0.55 * envelope;
  if (wave) p.y += ROOF.ridge * Math.cos(theta * ROOF.bays) * envelope;
  return p;
}

export function buildNmsV31Membrane() {
  const angular = ROOF.bays * 8;
  const radial = 12;
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i = 0; i <= angular; i++) {
    for (let j = 0; j <= radial; j++) {
      const p = nmsV31RoofPoint(TAU * i / angular, j / radial);
      positions.push(p.x, p.y, p.z);
      uv.push(i / angular * ROOF.bays, j / radial);
      if (i < angular && j < radial) {
        const a = i * (radial + 1) + j, b = a + radial + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

type Member = { a: THREE.Vector3; b: THREE.Vector3; radius: number };
function addMember(list: Member[], a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  if (a.distanceToSquared(b) > 1e-8) list.push({ a, b, radius });
}

function roofMembers() {
  const steel: Member[] = [], columns: Member[] = [];
  const count = ROOF.bays, samples = count * 4;
  for (let i = 0; i < samples; i++) {
    const t = TAU * i / samples, u = TAU * (i + 1) / samples;
    for (const dy of [0, 2.5]) {
      addMember(steel, point(t, ROOF.rx + (dy ? 1 : 0), ROOF.y + dy),
        point(u, ROOF.rx + (dy ? 1 : 0), ROOF.y + dy), dy ? 0.36 : 0.44);
    }
    addMember(steel, point(t, ROOF.rx, ROOF.y - 0.5), point(u, ROOF.rx, ROOF.y - 0.5), 0.22);
    const a = nmsV31RoofPoint(t, 0), b = nmsV31RoofPoint(u, 0);
    addMember(steel, a, b, 0.24);
    addMember(steel, a, a.clone().add(new THREE.Vector3(0, -0.75, 0)), 0.11);
  }
  for (let i = 0; i < count; i++) {
    const t = TAU * i / count, next = TAU * (i + 1) / count;
    addMember(steel, point(t, ROOF.rx, ROOF.y), point(t, ROOF.rx + 1, ROOF.y + 2.5), 0.23);
    addMember(steel, point(t, ROOF.rx + 1, ROOF.y + 2.5), point(next, ROOF.rx, ROOF.y), 0.23);
    for (const phase of [0, 0.5]) {
      const angle = TAU * (i + phase) / count;
      for (let j = 0; j < 12; j++) {
        addMember(steel, nmsV31RoofPoint(angle, j / 12), nmsV31RoofPoint(angle, (j + 1) / 12), 0.075);
      }
    }
    const tangent = new THREE.Vector3(-Math.sin(t), 0, Math.cos(t) * ASPECT).normalize();
    const base = point(t, 166, 0), fork = point(t, 165, 12);
    addMember(columns, base, fork, 1.25);
    for (const sign of [-1, 1]) {
      const cap = point(t, 165, 23.2).addScaledVector(tangent, sign * 4.2);
      addMember(columns, fork, cap, 0.86);
    }
    // The roof's steel V rests on its own bearing at concourse level.
    const bearing = point(t, 165, 24.2);
    addMember(columns, point(t, 165, 23.2).addScaledVector(tangent, -4.2),
      point(t, 165, 23.2).addScaledVector(tangent, 4.2), 0.7);
    for (const sign of [-1, 1]) {
      addMember(steel, bearing, point(t + sign * 0.019, ROOF.rx, ROOF.y), 0.53);
    }
  }
  return { steel, columns };
}

function MemberBatch({ members, color, metalness = 0, concrete = false }: { members: Member[]; color: string; metalness?: number; concrete?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    members.forEach(({ a, b, radius }, i) => {
      dir.subVectors(b, a);
      const length = dir.length();
      dummy.position.copy(a).addScaledVector(dir, 0.5);
      dummy.quaternion.setFromUnitVectors(up, dir.normalize());
      dummy.scale.set(radius, length, radius);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [members]);
  return <instancedMesh ref={ref} args={[undefined, undefined, members.length]} castShadow receiveShadow>
    {concrete ? <boxGeometry args={[2, 1, 2]} /> : <cylinderGeometry args={[1, 1, 1, 8]} />}
    <meshStandardMaterial color={color} metalness={metalness} roughness={0.68} />
  </instancedMesh>;
}

type Tier = { inner: number; outer: number; bottom: number; top: number; steps: number; upper: boolean };
const TIERS: Tier[] = [
  { inner: G.lowerBowlInnerRadiusX, outer: G.lowerBowlOuterRadiusX, bottom: G.lowerBowlStartY,
    top: G.lowerBowlEndY, steps: G.lowerBowlStepCount, upper: false },
  { inner: G.upperBowlInnerRadiusX, outer: G.upperBowlOuterRadiusX, bottom: G.upperBowlStartY,
    top: G.upperBowlEndY, steps: G.upperBowlStepCount, upper: true },
];

// Match the v2 catalog's row elevations and access openings.
export function buildNmsV31Tier(tier: Tier) {
  const pos: number[] = [], idx: number[] = [];
  const bays = G.structuralBayCount;
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const k = pos.length / 3;
    for (const p of [a, b, c, d]) pos.push(p.x, p.y, p.z);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const dr = (tier.outer - tier.inner) / tier.steps;
  const dy = (tier.top - tier.bottom) / tier.steps;
  for (let bay = 0; bay < bays; bay++) {
    for (let row = 0; row < tier.steps; row++) {
      const r0 = tier.inner + dr * row, r1 = r0 + dr;
      const y = tier.bottom + dy * (row + 1), prev = y - dy;
      const vom = tier.upper ? bay % 2 === 1 && row >= 7 && row <= 9
        : bay % 2 === 0 && row >= 14 && row <= 16;
      const arc = Math.PI * ((r0 + r1) / 2) * (1 + ASPECT) / bays;
      const margin = Math.min(0.18, (tier.upper ? 0.66 : 0.64) / arc);
      const cuts = [0, margin, 0.36, 0.64, 1 - margin, 1];
      // Split at the same north/south angular limits used by the seat catalog.
      if (!tier.upper && row < 14) {
        for (const deg of [83, 97, 263, 277]) {
          const f = deg / 360 * bays - bay;
          if (f > 0 && f < 1) cuts.push(f);
        }
      }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c < cuts.length - 1; c++) {
        const f0 = cuts[c], f1 = cuts[c + 1], mid = (f0 + f1) / 2;
        const deg = (bay + mid) / bays * 360;
        const opening = vom && mid > 0.36 && mid < 0.64;
        if (opening) continue;
        const subdivisions = Math.max(1, Math.ceil((f1 - f0) * 6));
        for (let s = 0; s < subdivisions; s++) {
          const a = TAU * (bay + f0 + (f1 - f0) * s / subdivisions) / bays;
          const b = TAU * (bay + f0 + (f1 - f0) * (s + 1) / subdivisions) / bays;
          quad(point(a, r0, y), point(b, r0, y), point(b, r1, y), point(a, r1, y));
          const isAisle = f0 === 0 && s === 0 || f1 === 1 && s === subdivisions - 1 ||
            !tier.upper && row < 14 && ((deg > 83 && deg < 97) || (deg > 263 && deg < 277));
          if (isAisle) {
            const rm = (r0 + r1) / 2, half = y + dy / 2;
            quad(point(a, rm, half), point(b, rm, half), point(b, r1, half), point(a, r1, half));
            quad(point(a, rm, y), point(b, rm, y), point(b, rm, half), point(a, rm, half));
            quad(point(a, r1, y), point(b, r1, y), point(b, r1, half), point(a, r1, half));
          }
          quad(point(a, r0, prev), point(b, r0, prev), point(b, r0, y), point(a, r0, y));
          const under0 = tier.bottom + dy * row - 1.15;
          const under1 = tier.bottom + dy * (row + 1) - 1.15;
          quad(point(a, r1, under1), point(b, r1, under1), point(b, r0, under0), point(a, r0, under0));
        }
        // Return faces at the edges of access openings.
        if (vom && f0 === 0.64) {
          const a = TAU * (bay + f0) / bays;
          quad(point(a, r0, prev - 1.15), point(a, r1, y - 1.15), point(a, r1, y), point(a, r0, y));
        }
        if (vom && f1 === 0.36) {
          const a = TAU * (bay + f1) / bays;
          quad(point(a, r1, y - 1.15), point(a, r0, prev - 1.15), point(a, r0, y), point(a, r1, y));
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv: number[] = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / 8, pos[i + 2] / 8);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function ringSlab(inner: number, outer: number, bottom: number, top: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const profile = [[inner, bottom], [inner, top], [outer, top], [outer, bottom], [inner, bottom]];
  for (let i = 0; i <= 192; i++) {
    for (const [r, y] of profile) {
      const p = point(TAU * i / 192, r, y);
      pos.push(p.x, p.y, p.z);
      uv.push(p.x / 12, p.z / 12);
    }
    if (i < 192) for (let j = 0; j < 4; j++) {
      const a = i * 5 + j, b = a + 5;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function BowlAndExterior({ textures }: { textures: NmsProceduralTextureSet }) {
  const geos = useMemo(() => ({
    tiers: TIERS.map(buildNmsV31Tier),
    concourse: ringSlab(118, 126, 17.1, 18.1),
    podium: ringSlab(160, 200, 11.1, 12),
  }), []);
  const rakers = useMemo(() => {
    const members: Member[] = [];
    for (let i = 0; i < G.structuralBayCount; i++) {
      const t = TAU * i / G.structuralBayCount;
      for (const tier of TIERS) {
        addMember(members, point(t, tier.inner + 1, tier.bottom - 1.3),
          point(t, tier.outer, tier.top - 1.3), 0.62);
      }
    }
    return members;
  }, []);
  useEffect(() => () => {
    geos.tiers.forEach(g => g.dispose()); geos.concourse.dispose(); geos.podium.dispose();
  }, [geos]);
  return <group>
    {geos.tiers.map((geo, i) => <mesh key={i} geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={i ? '#a8a29e' : '#b8b2a8'} roughness={0.9}
        bumpMap={textures.concreteBumpTexture ?? undefined} bumpScale={0.035} side={THREE.DoubleSide} />
    </mesh>)}
    <MemberBatch members={rakers} color="#a8a29e" concrete />
    <mesh geometry={geos.concourse} castShadow receiveShadow>
      <meshStandardMaterial color="#a8a29e" side={THREE.DoubleSide} />
    </mesh>
    <mesh geometry={geos.podium} castShadow receiveShadow>
      <meshStandardMaterial color="#bdb5a7"
        roughness={0.87} side={THREE.DoubleSide} />
    </mesh>
    {/* Segmented screens leave the column line and ground circulation visible. */}
    {Array.from({ length: G.structuralBayCount }, (_, i) => {
      const theta = TAU * i / G.structuralBayCount;
      const nearNorth = Math.abs(Math.atan2(Math.sin(theta + Math.PI / 2), Math.cos(theta + Math.PI / 2))) < 0.19;
      const p = point(theta, 174 + 2.5 * Math.cos(2 * theta), 17.8);
      const yaw = Math.atan2(Math.cos(theta), Math.sin(theta) / ASPECT);
      return nearNorth ? null : <group key={i} position={p} rotation={[0, yaw, 0]}>
        {[-6, -4, -2, 0, 2, 4, 6].map((x, n) => <mesh key={n} position={[x, 0, 0]} rotation={[0, 0, 0.09]} castShadow>
          <boxGeometry args={[0.38, 9.5, 1.15]} />
          <meshStandardMaterial color="#a9906e" metalness={0.35} roughness={0.58} />
        </mesh>)}
      </group>;
    })}
    {/* Hospitality frontage between the two seating tiers. */}
    {Array.from({ length: 76 }, (_, i) => {
      const theta = TAU * i / 76, p = point(theta, 120, 21.3);
      const yaw = Math.atan2(Math.cos(theta), Math.sin(theta) / ASPECT);
      return <group key={'suite-' + i} position={p} rotation={[0, yaw, 0]}>
        <mesh><boxGeometry args={[8.5, 5.3, 0.24]} />
          <meshStandardMaterial color="#657c83" metalness={0.55} roughness={0.24} /></mesh>
        <mesh position={[4.3, 0, 0]}><boxGeometry args={[0.3, 5.5, 0.6]} />
          <meshStandardMaterial color="#514c46" metalness={0.5} /></mesh>
      </group>;
    })}
    {/* Open ground-level portals under the podium edge. Locations are illustrative. */}
    {Array.from({ length: 4 }, (_, i) => {
      const theta = TAU * i / 4, p = point(theta, 199, 0);
      const yaw = Math.atan2(Math.cos(theta), Math.sin(theta) / ASPECT);
      return <group key={'entry-' + i} position={p} rotation={[0, yaw, 0]}>
        {[-8, 8].map(x => <mesh key={x} position={[x, 5.55, 0]} castShadow>
          <boxGeometry args={[1.8, 11.1, 3.2]} />
          <meshStandardMaterial color="#a9a195" /></mesh>)}
        <mesh position={[0, 10.6, 0]} castShadow><boxGeometry args={[18, 1, 3.2]} />
          <meshStandardMaterial color="#a9a195" /></mesh>
      </group>;
    })}
    {/* North approach rises to the podium. Dimensions beyond the ascent are estimated. */}
    <mesh position={[0, 5.55, -258]} rotation={[-Math.atan2(12, 83), 0, 0]} castShadow receiveShadow>
      <boxGeometry args={[24, 0.85, Math.hypot(83, 12)]} />
      <meshStandardMaterial color="#bdb5a7" roughness={0.85} />
    </mesh>
    <mesh position={[0, -0.35, 0]} receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[900, 900]} />
      <meshStandardMaterial color="#a6a08f" roughness={1} />
    </mesh>
  </group>;
}

function RoofAndSupports() {
  const membrane = useMemo(buildNmsV31Membrane, []);
  const members = useMemo(roofMembers, []);
  useEffect(() => () => membrane.dispose(), [membrane]);
  return <group>
    <MemberBatch members={members.columns} color="#b9b3a9" concrete />
    <MemberBatch members={members.steel} color="#78838c" metalness={0.6} />
    {Array.from({ length: ROOF.bays }, (_, i) => {
      const theta = TAU * i / ROOF.bays, p = nmsV31RoofPoint(theta, 0);
      const yaw = Math.atan2(Math.cos(theta), Math.sin(theta) / ASPECT);
      return <mesh key={'light-' + i} position={[p.x, p.y - 0.65, p.z]} rotation={[0.3, yaw, 0]}>
        <boxGeometry args={[3.8, 0.55, 0.45]} />
        <meshStandardMaterial color="#e9e5d9" emissive="#fff0cd" emissiveIntensity={0.12} />
      </mesh>;
    })}
    <mesh geometry={membrane} castShadow receiveShadow>
      <meshPhysicalMaterial color="#f2eee5" roughness={0.63} metalness={0.02}
        side={THREE.DoubleSide} />
    </mesh>
  </group>;
}

export const NMS_V31_AUDIT = [
  { component: 'Bowl', v2: 'Terraces and seats share a near-circular ellipse.',
    v3: 'Reuses v2 terraces; added ring slabs do not define new tiers.',
    v31: 'Catalog-aligned stepped surfaces with access cutouts and separate rakers.' },
  { component: 'Roof', v2: '109–165 m X radii imply 56 m projection along X.',
    v3: '30 m along X; wave height also changes at ring anchors.',
    v31: '30 m normal offset with fixed ring anchors and matching cable paths.' },
  { component: 'Supports', v2: 'Procedural perimeter columns.',
    v3: 'Concrete fork directly reaches the roof ring.',
    v31: 'Separate concrete forks and steel V roof supports at the concourse.' },
  { component: 'Exterior', v2: 'Procedural facade and portals.',
    v3: 'Repeated fins and a sloped box ramp.',
    v31: 'Segmented screens, open undercroft and a 12 m north approach. Locations estimated.' },
  { component: 'Field', v2: 'Field radii 74 × 82 m.',
    v3: 'Field radii 68.58 × 82.30 m with separate rope.',
    v31: 'Retains v3 field geometry. Surveyed boundary unavailable.' },
] as const;

function SeatBatch({ seats, quadrant, prototypes, onSelect, onHover }: {
  seats: readonly NmsSeatSelectionRecord[];
  quadrant: NmsQuadrantId;
  prototypes: THREE.BufferGeometry[];
  onSelect?: (seat: NmsSeatSelectionRecord) => void;
  onHover?: (seat: NmsSeatSelectionRecord | null) => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree(s => s.invalidate);
  const [lod, setLod] = useState<NmsLodTier>(2);
  const index = useMemo(() => buildSeatSpatialIndex(seats), [seats]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7 }), []);
  const proxy = useMemo(() => new THREE.Mesh(prototypes[2], material), [prototypes, material]);
  const lastCheck = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lodRef = useRef<NmsLodTier>(2);
  useFrame(({ camera }) => {
    if (camera.position.distanceToSquared(lastCheck.current) < 0.5625) return;
    lastCheck.current.copy(camera.position);
    const center = NMS_QUADRANT_CENTER_POINTS[quadrant];
    const next = resolveLodFromDistance(camera.position.distanceTo(new THREE.Vector3(...center)), lodRef.current);
    if (next !== lodRef.current) { lodRef.current = next; setLod(next); }
  });
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    seats.forEach((seat, i) => {
      dummy.position.set(...seat.worldPosition);
      dummy.rotation.set(0, seat.rotY, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.setHex(seat.colorHex));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.raycast = (raycaster, hits) => {
      if (onSelect || onHover) raycastQuadrantSeatsAccelerated(mesh, index, proxy, raycaster, hits);
    };
    invalidate();
  }, [seats, index, proxy, lod, onSelect, onHover, invalidate]);
  const getSeat = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
    e.instanceId === undefined ? undefined : seats[e.instanceId];
  return <instancedMesh key={lod} ref={ref} args={[prototypes[lod - 1], material, seats.length]}
    receiveShadow
    onClick={onSelect ? e => { const seat = getSeat(e); if (seat) { e.stopPropagation(); onSelect(seat); } } : undefined}
    onPointerMove={onHover ? e => { const seat = getSeat(e); if (seat) { e.stopPropagation(); onHover(seat); } } : undefined}
    onPointerOut={onHover ? () => onHover(null) : undefined} />;
}

export interface NmsV31SceneProps {
  textures: NmsProceduralTextureSet;
  lightingMode?: NmsLightingPresetId;
  onSelectSeat?: (seat: NmsSeatSelectionRecord) => void;
  onHoverSeat?: (seat: NmsSeatSelectionRecord | null) => void;
  selectedSeat?: NmsSeatSelectionRecord | null;
  showRoof?: boolean;
  showBowl?: boolean;
  showField?: boolean;
}

/** Scene contents only. The caller owns textures and the Canvas. */
export const NmsV31Scene = memo(function NmsV31Scene({
  textures, lightingMode = 'daylight', onSelectSeat, onHoverSeat, selectedSeat,
  showRoof = true, showBowl = true, showField = true,
}: NmsV31SceneProps) {
  const catalogs = useMemo(() => partitionSeatCatalogByQuadrant([
    ...generateNmsSeatCatalog('LOWER'), ...generateNmsSeatCatalog('UPPER'),
  ]), []);
  const prototypes = useMemo(() => [1, 2, 3].map(lod =>
    buildSpectatorChairShellGeometry(lod as NmsLodTier)), []);
  useEffect(() => () => prototypes.forEach(g => g.dispose()), [prototypes]);
  return <group name="NMS architectural twin v3.1">
    <NmsV3CricketField visible={showField} lightingMode={lightingMode} textures={textures} />
    {showBowl && <>
      <BowlAndExterior textures={textures} />
      {NMS_QUADRANT_IDS.map(q => <SeatBatch key={q} quadrant={q} seats={catalogs[q]}
        prototypes={prototypes} onSelect={onSelectSeat} onHover={onHoverSeat} />)}
    </>}
    {showRoof && <RoofAndSupports />}
    {selectedSeat && showBowl && <mesh position={[...selectedSeat.worldPosition]}
      rotation={[0, selectedSeat.rotY, 0]} raycast={() => null}>
      <boxGeometry args={[0.52, 0.05, 0.5]} />
      <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={0.5} />
    </mesh>}
  </group>;
});

type Version = 'v2' | 'v3' | 'v3.1';

function ComparisonScene({ version, textures, selectedSeat, onSelectSeat }: {
  version: Version; textures: NmsProceduralTextureSet;
  selectedSeat: NmsSeatSelectionRecord | null;
  onSelectSeat: (seat: NmsSeatSelectionRecord) => void;
}) {
  if (version === 'v3.1') return <NmsV31Scene textures={textures} selectedSeat={selectedSeat} onSelectSeat={onSelectSeat} />;
  return <>
    {version === 'v3'
      ? <NmsV3CricketField visible lightingMode="daylight" textures={textures} />
      : <CricketGround visible lightingMode="daylight" lodTier={2} textures={textures}
          selectedZoneId={null} onSelectZone={() => {}} />}
    <SeatingBowl showLowerBowl showUpperBowl lightingMode="daylight" lodTier={2}
      textures={textures} selectedZoneId={null} selectedSeat={selectedSeat}
      selectionEnabled onSelectZone={() => {}} onSelectSeat={onSelectSeat} />
    {version === 'v3'
      ? <>
        <NmsV3BowlAndFacade showBowl showCorporateBoxes showFacadeAndPodium showPracticeGrounds
          lightingMode="daylight" textures={textures} />
        <NmsV3RoofAndYColumns showRoof showYColumns lightingMode="daylight" textures={textures} />
      </>
      : <RoofAndFacade showFacade showRoof lightingMode="daylight" lodTier={2}
          textures={textures} selectedZoneId={null} onSelectZone={() => {}} />}
  </>;
}

const REVIEW_VIEWS = [
  ...NMS_V3_CAMERA_PRESETS,
  { id: 'side_elevation', label: 'Side elevation', position: [600, 34, 0] as const,
    target: [0, 22, 0] as const, fov: 42 },
];

type CameraView = { position: readonly [number, number, number]; target: readonly [number, number, number]; fov: number };

function CameraRig({ view }: { view: CameraView }) {
  const { camera, invalidate } = useThree();
  const controls = useRef<React.ElementRef<typeof OrbitControls>>(null);
  useEffect(() => {
    camera.position.set(...view.position);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = view.fov;
      camera.near = Math.hypot(...view.position) > 400 ? 4 : 0.1;
      camera.updateProjectionMatrix();
    }
    controls.current?.target.set(...view.target);
    controls.current?.update();
    invalidate();
  }, [camera, invalidate, view]);
  return <OrbitControls ref={controls} makeDefault enableDamping minDistance={0.04}
    maxDistance={850} target={[...view.target]} />;
}

/** Standalone comparison viewer. Screenshots capture the current rendered view. */
export function NmsV31ArchitecturalTwin() {
  const [version, setVersion] = useState<Version>('v3.1');
  const [preset, setPreset] = useState<string>(REVIEW_VIEWS[0].id);
  const [selectedSeat, setSelectedSeat] = useState<NmsSeatSelectionRecord | null>(null);
  const [seatView, setSeatView] = useState(false);
  const textures = useMemo(createNmsProceduralTextures, []);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => () => textures.dispose(), [textures]);
  const view = useMemo<CameraView>(() => {
    if (seatView && selectedSeat) {
      const rig = computeSpectatorCameraFromSeat(selectedSeat);
      return { position: rig.initialCameraPosition, target: rig.headPivotTarget, fov: rig.fov };
    }
    if (preset === 'aerial_comparison') return { position: [0, 650, 0.01], target: [0, 0, 0], fov: 42 };
    return REVIEW_VIEWS.find(p => p.id === preset) ?? REVIEW_VIEWS[0];
  }, [preset, seatView, selectedSeat]);
  function capture() {
    const canvas = viewport.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = 'NMS-' + version + '-' + (seatView ? 'seat' : preset) + '.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  }
  return <section style={{ display: 'grid', gap: 12 }}>
    <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
      <strong>Narendra Modi Stadium · Architecture comparison</strong>
      <select aria-label="Model version" value={version} onChange={e => setVersion(e.target.value as Version)}>
        {(['v2', 'v3', 'v3.1'] as const).map(v => <option key={v} value={v}>{v}</option>)}
      </select>
      <select aria-label="Camera view" value={preset} onChange={e => {
        setPreset(e.target.value); setSeatView(false);
      }}>
        {REVIEW_VIEWS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <button disabled={!selectedSeat} onClick={() => setSeatView(true)}>View from seat</button>
      <button onClick={capture}>Save view</button>
    </header>
    <div ref={viewport} style={{ height: 620, background: '#c6d8e7' }}>
      <Canvas shadows frameloop="demand" dpr={[1, 1.5]}
        camera={{ position: [...view.position], fov: view.fov, near: 0.1, far: 2200 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <color attach="background" args={['#c6d8e7']} />
        <ambientLight intensity={0.85} />
        <directionalLight position={[100, 230, 100]} intensity={2} castShadow
          shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.18} shadow-camera-left={-220} shadow-camera-right={220}
          shadow-camera-top={220} shadow-camera-bottom={-220} shadow-camera-far={700} />
        <CameraRig view={view} />
        <ComparisonScene version={version} textures={textures} selectedSeat={selectedSeat}
          onSelectSeat={seat => { setSelectedSeat(seat); setSeatView(false); }} />
      </Canvas>
    </div>
    <p>Estimated architectural visualization. Select a chair for a seat-level view.
      {selectedSeat && ' Selected ' + selectedSeat.seatId}</p>
    <details><summary>Geometry audit and provenance</summary>
      <ul>{NMS_V31_AUDIT.map(a => <li key={a.component}><strong>{a.component}</strong>
        <div>v2 · {a.v2}</div><div>v3 · {a.v3}</div><div>v3.1 · {a.v31}</div>
      </li>)}</ul>
      <ul>{NMS_V31_GEOMETRY_MANIFEST.map(m => <li key={m.component}>
        <a href={m.source} target="_blank" rel="noreferrer">{m.component}</a>
        {' · ' + m.confidence + ' · ' + m.dimensions + ' · ' + m.assumptions}
      </li>)}</ul>
    </details>
  </section>;
}

export default NmsV31ArchitecturalTwin;

