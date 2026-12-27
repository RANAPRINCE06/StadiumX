import * as THREE from 'three';

/**
 * Pure reusable Three.js geometry builders shared across StadiumX's
 * multi-stadium Digital Twin ecosystem. All outputs are pure BufferGeometries
 * safe to inspect in unit tests and explicitly disposable in React hooks.
 */

export function buildTerracedStandArcGeometry(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  startAngleRad: number;
  endAngleRad: number;
  baseY: number;
  topY: number;
  steps: number;
  angularSegs?: number;
}): THREE.BufferGeometry {
  const {
    innerRadiusX,
    outerRadiusX,
    aspectZ,
    startAngleRad,
    endAngleRad,
    baseY,
    topY,
    steps,
    angularSegs = 28,
  } = params;

  const profile: Array<[number, number]> = [
    [innerRadiusX, Math.max(0, baseY - 1.2)],
    [innerRadiusX, baseY],
  ];

  for (let s = 0; s < steps; s++) {
    const t0 = s / steps;
    const t1 = (s + 1) / steps;
    const r0 = innerRadiusX + (outerRadiusX - innerRadiusX) * t0;
    const r1 = innerRadiusX + (outerRadiusX - innerRadiusX) * t1;
    const y1 = baseY + (topY - baseY) * t1;
    profile.push([r0, y1]);
    profile.push([r1, y1]);
  }
  profile.push([outerRadiusX + 1.8, topY + 0.5]);
  profile.push([outerRadiusX + 2.2, Math.max(0, baseY - 1.4)]);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pLen = profile.length;
  const sweep = endAngleRad - startAngleRad;

  for (let i = 0; i <= angularSegs; i++) {
    const u = i / angularSegs;
    const theta = startAngleRad + sweep * u;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    for (let j = 0; j < pLen; j++) {
      const [rx, y] = profile[j];
      positions.push(cos * rx, y, sin * rx * aspectZ);
      uvs.push(u * 8, j / pLen);
    }
  }

  for (let i = 0; i < angularSegs; i++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = i * pLen + j;
      const b = (i + 1) * pLen + j;
      const c = (i + 1) * pLen + (j + 1);
      const d = i * pLen + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildCantileverCanopyArcGeometry(params: {
  innerRadiusX: number;
  outerRadiusX: number;
  aspectZ: number;
  startAngleRad: number;
  endAngleRad: number;
  innerY: number;
  outerY: number;
  waveAmpY?: number;
  waveFreq?: number;
  angularSegs?: number;
}): THREE.BufferGeometry {
  const {
    innerRadiusX,
    outerRadiusX,
    aspectZ,
    startAngleRad,
    endAngleRad,
    innerY,
    outerY,
    waveAmpY = 0,
    waveFreq = 6,
    angularSegs = 32,
  } = params;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sweep = endAngleRad - startAngleRad;

  for (let i = 0; i <= angularSegs; i++) {
    const u = i / angularSegs;
    const theta = startAngleRad + sweep * u;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const wave = waveAmpY !== 0 ? Math.sin(u * Math.PI * waveFreq) * waveAmpY : 0;

    positions.push(
      cos * innerRadiusX,
      innerY + wave * 0.4,
      sin * innerRadiusX * aspectZ,
      cos * outerRadiusX,
      outerY + wave,
      sin * outerRadiusX * aspectZ,
    );
    uvs.push(u * 4, 0, u * 4, 1);
  }

  for (let i = 0; i < angularSegs; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, c, b, c, d, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an undulating snow-capped Dhauladhar Himalayan mountain range backdrop.
 * STRICTLY reserved for HPCA Stadium Dharamshala — never applied to unrelated venues!
 */
export function buildDhauladharRangeGeometry(
  arcRadius = 430,
  baseY = -12,
  peakMaxY = 148,
): THREE.BufferGeometry {
  const segs = 96;
  const rows = 4;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const rockColor = new THREE.Color('#475569');
  const midColor = new THREE.Color('#64748B');
  const snowColor = new THREE.Color('#F1F5F9');
  const tmpColor = new THREE.Color();

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = foot, 1 = ridge crest
    const rad = arcRadius - v * 28;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const theta = Math.PI * 0.08 + u * Math.PI * 0.84; // frames northern horizon
      const ridgeH =
        (Math.sin(u * Math.PI * 1.0) * 0.65 + 0.35) *
        (0.62 +
          0.22 * Math.sin(u * 23.0) +
          0.14 * Math.cos(u * 41.0 + 1.1) +
          0.09 * Math.sin(u * 67.0));
      const y = baseY + v * peakMaxY * ridgeH;

      positions.push(Math.cos(theta) * rad, y, Math.sin(theta) * rad);

      if (v > 0.72) {
        tmpColor.copy(midColor).lerp(snowColor, (v - 0.72) / 0.28);
      } else {
        tmpColor.copy(rockColor).lerp(midColor, v / 0.72);
      }
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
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
}
