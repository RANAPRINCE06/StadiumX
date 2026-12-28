import * as THREE from 'three';
import type { StadiumStandSpec } from '../registry/stadiumRegistryTypes';

/**
 * High-detail architectural geometry builders upgrading the 4 priority venues
 * (Eden Gardens, Wankhede, M. Chinnaswamy, HPCA Dharamshala) toward the
 * NMS v2 engineering standard — WITHOUT modifying any NMS v1/v2/v3/v3.1 files.
 */

export type VenueRoofProfile =
  | 'cantilever_steel'
  | 'folded_teflon'
  | 'tensile_solar'
  | 'tibetan_sloping';

/**
 * High-resolution anticlastic / scalloped / folded / double-hipped roof canopy mesh
 * (`radialRings = 10`, high angular resolution per bay), replacing the flat 2-vertex ribbon.
 */
export function buildScallopedVenueCanopyGeometry(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  startAngleRad: number;
  endAngleRad: number;
  innerY: number;
  outerY: number;
  roofStyle: VenueRoofProfile;
  bays: number;
}): THREE.BufferGeometry {
  const {
    innerRadiusX,
    outerRadiusX,
    aspectZ,
    startAngleRad,
    endAngleRad,
    innerY,
    outerY,
    roofStyle,
    bays,
  } = params;

  const subPerBay = 5;
  const angularSegs = Math.max(20, bays * subPerBay);
  const radialRings = 10;
  const sweep = endAngleRad - startAngleRad;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let a = 0; a <= angularSegs; a++) {
    const u = a / angularSegs;
    const theta = startAngleRad + sweep * u;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const bayPhase = ((a % subPerBay) / subPerBay) * Math.PI * 2;
    const valleyDip = Math.sin(bayPhase * 0.5);

    for (let r = 0; r <= radialRings; r++) {
      const rt = r / radialRings; // 0 = outer column edge, 1 = inner pitch-facing cantilever lip
      const rx = outerRadiusX + (innerRadiusX - outerRadiusX) * rt;

      let effectiveRx = rx;
      let y = outerY + (innerY - outerY) * rt;

      if (roofStyle === 'folded_teflon') {
        // Wankhede: crisp high-frequency folded white PTFE tension waves + slight edge scallop
        const fold = Math.sin(u * Math.PI * bays * 2) * 1.45 * (0.35 + 0.65 * Math.sin(rt * Math.PI));
        const edgeScallop = rt > 0.72 ? Math.pow((rt - 0.72) / 0.28, 1.3) * valleyDip * 1.4 : 0;
        effectiveRx = rx + edgeScallop;
        y += fold + Math.sin(rt * Math.PI) * 1.35;
      } else if (roofStyle === 'cantilever_steel') {
        // Eden Gardens: heritage curved space-frame arch with gentle bay scallops
        const arch = Math.sin(rt * Math.PI) * 2.1;
        const scallop = valleyDip * 0.72 * Math.sin(rt * Math.PI);
        y += arch - scallop;
      } else if (roofStyle === 'tensile_solar') {
        // Chinnaswamy: straight tilted PV slope on outer 70% transitioning into clean lip curve
        y += Math.sin(rt * Math.PI) * 0.65 - valleyDip * 0.28 * rt;
      } else {
        // HPCA Dharamshala: distinctive Tibetan/Himachali double-sloping concave eave sweep
        const concave = Math.pow(rt, 1.65) * -1.45 + Math.sin(u * Math.PI * 6) * 0.14;
        y += concave;
      }

      positions.push(cos * effectiveRx, y, sin * effectiveRx * aspectZ);
      uvs.push(u * Math.max(2, bays * 0.5), rt);
    }
  }

  const stride = radialRings + 1;
  for (let a = 0; a < angularSegs; a++) {
    for (let r = 0; r < radialRings; r++) {
      const i0 = a * stride + r;
      const i1 = (a + 1) * stride + r;
      const i2 = (a + 1) * stride + (r + 1);
      const i3 = a * stride + (r + 1);
      indices.push(i0, i1, i3, i1, i2, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates radial underside steel cantilever truss chords & diagonal web bracing
 * visible beneath every roofed stand (matching NMS v2 structural underside fidelity).
 */
export function buildRoofUndersideTrussGeometry(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  startAngleRad: number;
  endAngleRad: number;
  innerY: number;
  outerY: number;
  bays: number;
}): THREE.BufferGeometry {
  const {
    innerRadiusX,
    outerRadiusX,
    aspectZ,
    startAngleRad,
    endAngleRad,
    innerY,
    outerY,
    bays,
  } = params;

  const verts: number[] = [];
  const sweep = endAngleRad - startAngleRad;
  const segments = 4;

  for (let b = 0; b <= bays; b++) {
    const theta = startAngleRad + (b / bays) * sweep;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let s = 0; s < segments; s++) {
      const t0 = s / segments;
      const t1 = (s + 1) / segments;
      const r0 = outerRadiusX + (innerRadiusX - outerRadiusX) * t0;
      const r1 = outerRadiusX + (innerRadiusX - outerRadiusX) * t1;
      const topY0 = outerY + (innerY - outerY) * t0 + Math.sin(t0 * Math.PI) * 0.9;
      const topY1 = outerY + (innerY - outerY) * t1 + Math.sin(t1 * Math.PI) * 0.9;
      const trussDepth0 = 2.6 * (1 - t0 * 0.65);
      const trussDepth1 = 2.6 * (1 - t1 * 0.65);
      const botY0 = topY0 - trussDepth0;
      const botY1 = topY1 - trussDepth1;

      const x0 = cos * r0;
      const z0 = sin * r0 * aspectZ;
      const x1 = cos * r1;
      const z1 = sin * r1 * aspectZ;

      // Top chord
      verts.push(x0, topY0, z0, x1, topY1, z1);
      // Bottom chord
      verts.push(x0, botY0, z0, x1, botY1, z1);
      // Vertical post
      verts.push(x0, topY0, z0, x0, botY0, z0);
      // Diagonal web brace
      verts.push(x0, botY0, z0, x1, topY1, z1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

/**
 * Generates radial inner & outer ring steel edge tubes for canopy framing.
 */
export function buildCanopyArcTubeGeometry(params: {
  radiusX: number;
  aspectZ: number;
  startAngleRad: number;
  endAngleRad: number;
  y: number;
  tubeRadius: number;
}): THREE.TubeGeometry {
  const { radiusX, aspectZ, startAngleRad, endAngleRad, y, tubeRadius } = params;
  const pts: THREE.Vector3[] = [];
  const segs = 28;
  const sweep = endAngleRad - startAngleRad;
  for (let i = 0; i <= segs; i++) {
    const theta = startAngleRad + (i / segs) * sweep;
    pts.push(new THREE.Vector3(Math.cos(theta) * radiusX, y, Math.sin(theta) * radiusX * aspectZ));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false), segs, tubeRadius, 8, false);
}

/**
 * Generates radial stepped concrete aisle ribbons slicing each stand into distinct seating blocks.
 */
export function buildStandAisleLinesGeometry(
  stand: StadiumStandSpec,
  aspectZ: number,
  aisleCount = 4,
): THREE.BufferGeometry {
  const verts: number[] = [];
  const sweep = stand.endAngleRad - stand.startAngleRad;
  const steps = Math.max(4, Math.min(10, Math.floor(stand.rows * 0.5)));

  for (let a = 1; a <= aisleCount; a++) {
    const theta = stand.startAngleRad + (a / (aisleCount + 1)) * sweep;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const r0 = stand.innerRadiusX + (stand.outerRadiusX - stand.innerRadiusX) * t0;
      const r1 = stand.innerRadiusX + (stand.outerRadiusX - stand.innerRadiusX) * t1;
      const y0 = stand.baseElevationY + (stand.topElevationY - stand.baseElevationY) * t0 + 0.14;
      const y1 = stand.baseElevationY + (stand.topElevationY - stand.baseElevationY) * t1 + 0.14;

      verts.push(
        cos * r0,
        y0,
        sin * r0 * aspectZ,
        cos * r1,
        y1,
        sin * r1 * aspectZ,
      );
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

/**
 * Generates a 3-band parallax snow-capped Dhauladhar Himalayan range silhouette.
 * STRICTLY reserved for HPCA Cricket Stadium, Dharamshala.
 */
export function buildLayeredDhauladharRangeGeometries(): {
  nearFoothills: THREE.BufferGeometry;
  midRidges: THREE.BufferGeometry;
  farSnowPeaks: THREE.BufferGeometry;
} {
  const buildBand = (
    arcRadius: number,
    baseY: number,
    peakMaxY: number,
    seed: number,
    lowHex: string,
    midHex: string,
    highHex: string,
    snowStart: number,
  ) => {
    const segs = 104;
    const rows = 5;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cLow = new THREE.Color(lowHex);
    const cMid = new THREE.Color(midHex);
    const cHigh = new THREE.Color(highHex);
    const tmp = new THREE.Color();

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const rad = arcRadius - v * 32;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const theta = Math.PI * 0.04 + u * Math.PI * 0.92;
        const ridge =
          (Math.sin(u * Math.PI) * 0.65 + 0.35) *
          (0.58 +
            0.24 * Math.sin(u * 19 + seed) +
            0.14 * Math.cos(u * 37 + seed * 1.7) +
            0.09 * Math.sin(u * 61 + seed * 2.3));
        const y = baseY + v * peakMaxY * ridge;
        positions.push(Math.cos(theta) * rad, y, Math.sin(theta) * rad);

        if (v >= snowStart) {
          tmp.copy(cMid).lerp(cHigh, (v - snowStart) / Math.max(0.01, 1 - snowStart));
        } else {
          tmp.copy(cLow).lerp(cMid, v / Math.max(0.01, snowStart));
        }
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    const stride = segs + 1;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < segs; i++) {
        const a = r * stride + i;
        const b = (r + 1) * stride + i;
        const c = (r + 1) * stride + (i + 1);
        const d = r * stride + (i + 1);
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  return {
    nearFoothills: buildBand(320, -10, 62, 0.4, '#1B3A2A', '#2B4C3B', '#476A59', 0.85),
    midRidges: buildBand(430, -14, 128, 1.9, '#334155', '#475569', '#CBD5E1', 0.72),
    farSnowPeaks: buildBand(560, -18, 205, 3.1, '#475569', '#94A3B8', '#F8FAFC', 0.56),
  };
}

/**
 * Generates an open 4-chord tapered steel lattice floodlight mast line wireframe.
 */
export function buildLatticeMastGeometry(
  baseWidth: number,
  topWidth: number,
  height: number,
  bays = 10,
): THREE.BufferGeometry {
  const verts: number[] = [];
  const corners = (w: number, y: number): [number, number, number][] => {
    const h = w * 0.5;
    return [
      [-h, y, -h],
      [h, y, -h],
      [h, y, h],
      [-h, y, h],
    ];
  };

  for (let b = 0; b < bays; b++) {
    const t0 = b / bays;
    const t1 = (b + 1) / bays;
    const c0 = corners(baseWidth + (topWidth - baseWidth) * t0, height * t0);
    const c1 = corners(baseWidth + (topWidth - baseWidth) * t1, height * t1);

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      // Vertical corner chord
      verts.push(...c0[i], ...c1[i]);
      // Horizontal girt ring
      verts.push(...c1[i], ...c1[next]);
      // Cross-diagonal brace
      verts.push(...c0[i], ...c1[next]);
      verts.push(...c0[next], ...c1[i]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}
