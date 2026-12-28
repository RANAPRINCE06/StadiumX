import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Pure cinematic stadium geometry builders shared across StadiumX's
 * 4 newly upgraded priority venues (Eden Gardens, Wankhede, M. Chinnaswamy,
 * HPCA Dharamshala). Safe for Node/Vitest inspection and GPU disposal.
 */

/**
 * Builds an ergonomic, molded polypropylene cricket stadium spectator chair
 * (seat pan + gently reclined backrest + twin base brackets), merged into
 * one BufferGeometry so thousands of chairs render in a single InstancedMesh draw call.
 */
export function buildMoldedChairGeometry(): THREE.BufferGeometry {
  const pan = new THREE.BoxGeometry(0.46, 0.06, 0.40);
  pan.translate(0, 0.22, 0.02);

  const backrest = new THREE.BoxGeometry(0.46, 0.36, 0.055);
  backrest.rotateX(-0.18);
  backrest.translate(0, 0.41, -0.17);

  const leftLeg = new THREE.BoxGeometry(0.05, 0.22, 0.28);
  leftLeg.translate(-0.17, 0.11, -0.02);

  const rightLeg = new THREE.BoxGeometry(0.05, 0.22, 0.28);
  rightLeg.translate(0.17, 0.11, -0.02);

  const merged = mergeGeometries([pan, backrest, leftLeg, rightLeg], false);
  pan.dispose();
  backrest.dispose();
  leftLeg.dispose();
  rightLeg.dispose();

  if (!merged) {
    return new THREE.BoxGeometry(0.46, 0.54, 0.42);
  }
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds a smooth atmospheric gradient sky dome ShaderMaterial.
 * - Daylight: natural cerulean zenith blending smoothly into warm atmospheric haze.
 * - Night: deep stadium-night navy zenith with subtle horizon city/floodlight bounce.
 */
export function createSkyDomeMaterial(isNight: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(isNight ? '#030712' : '#1E4C80') },
      midColor: { value: new THREE.Color(isNight ? '#0A1629' : '#4C82B5') },
      horizonColor: { value: new THREE.Color(isNight ? '#16243D' : '#CBE0F2') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t1 = smoothstep(-0.08, 0.22, h);
        float t2 = smoothstep(0.18, 0.85, h);
        vec3 col = mix(horizonColor, midColor, t1);
        col = mix(col, topColor, t2);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Builds a subtle radial 30-yard cricket fielding inner circle.
 */
export function buildInner30YardCircleGeometry(stumpToStumpMeters = 20.12): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const r = 27.43;
  const half = stumpToStumpMeters / 2;
  for (let i = 0; i <= 32; i++) {
    const a = Math.PI + (i / 32) * Math.PI;
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0.06, -half + Math.sin(a) * r));
  }
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI;
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0.06, half + Math.sin(a) * r));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}
