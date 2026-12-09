import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getFirebaseIdToken } from '@/shared/lib/firebase';
import type {
  DigitalTwinLoadError,
  DigitalTwinLoadPhase,
  DigitalTwinModelBounds,
} from '../types/digitalTwin';

const TEXTURE_MATERIAL_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularMap',
] as const;

export function disposeMaterialResources(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_MATERIAL_KEYS) {
    const tex = record[key];
    if (tex && tex instanceof THREE.Texture) {
      tex.dispose();
    }
  }
  material.dispose();
}

/**
 * Releases all geometries, materials, and textures attached to a loaded Three.js object graph.
 */
export function disposeObject3DResources(root: THREE.Object3D | null | undefined): void {
  if (!root) {
    return;
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          disposeMaterialResources(mat);
        }
      } else if (obj.material) {
        disposeMaterialResources(obj.material);
      }
    }
  });
}

export function computeObject3DBounds(root: THREE.Object3D): DigitalTwinModelBounds | null {
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) {
    return null;
  }

  const centerVec = new THREE.Vector3();
  const sizeVec = new THREE.Vector3();
  const sphere = new THREE.Sphere();

  box.getCenter(centerVec);
  box.getSize(sizeVec);
  box.getBoundingSphere(sphere);

  return {
    min: { x: box.min.x, y: box.min.y, z: box.min.z, frame: 'THREE_JS_Y_UP' },
    max: { x: box.max.x, y: box.max.y, z: box.max.z, frame: 'THREE_JS_Y_UP' },
    center: { x: centerVec.x, y: centerVec.y, z: centerVec.z, frame: 'THREE_JS_Y_UP' },
    size: { x: sizeVec.x, y: sizeVec.y, z: sizeVec.z, frame: 'THREE_JS_Y_UP' },
    boundingSphereRadius: Number.isFinite(sphere.radius) ? sphere.radius : 1,
  };
}

function classifyLoadFailure(err: unknown): DigitalTwinLoadError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  if (/checksum|integrity|sha-256/i.test(rawMessage)) {
    return {
      code: 'ASSET_INVALID',
      message: rawMessage,
    };
  }
  const isParseError = /parse|gltf|json|magic|unexpected token|buffer/i.test(rawMessage);
  return {
    code: isParseError ? 'MODEL_PARSE_FAILED' : 'MODEL_LOAD_FAILED',
    message: rawMessage || 'Unable to load 3D model asset.',
  };
}

export async function verifyArrayBufferSha256(
  buffer: ArrayBuffer,
  expectedSha256: string,
): Promise<{ valid: boolean; actualSha256: string | null }> {
  const normalizedExpected = expectedSha256.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalizedExpected)) {
    return { valid: false, actualSha256: null };
  }
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    return { valid: true, actualSha256: null };
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  const actualSha256 = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return {
    valid: actualSha256 === normalizedExpected,
    actualSha256,
  };
}

export interface UseDigitalTwinModelOptions {
  assetUrl: string | null;
  enabled: boolean;
  sameOriginDracoPath?: string | null;
  expectedChecksumSha256?: string | null;
  requiresAuth?: boolean;
  reloadToken?: number;
}

export interface UseDigitalTwinModelResult {
  phase: DigitalTwinLoadPhase;
  scene: THREE.Group | null;
  bounds: DigitalTwinModelBounds | null;
  error: DigitalTwinLoadError | null;
}

export function useDigitalTwinModel({
  assetUrl,
  enabled,
  sameOriginDracoPath = null,
  expectedChecksumSha256 = null,
  requiresAuth = false,
  reloadToken = 0,
}: UseDigitalTwinModelOptions): UseDigitalTwinModelResult {
  const [phase, setPhase] = useState<DigitalTwinLoadPhase>('idle');
  const [scene, setScene] = useState<THREE.Group | null>(null);
  const [bounds, setBounds] = useState<DigitalTwinModelBounds | null>(null);
  const [error, setError] = useState<DigitalTwinLoadError | null>(null);

  const loadedKeyRef = useRef<string | null>(null);
  const sceneRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (!enabled || !assetUrl) {
      if (sceneRef.current) {
        disposeObject3DResources(sceneRef.current);
        sceneRef.current = null;
      }
      loadedKeyRef.current = null;
      setScene(null);
      setBounds(null);
      setError(null);
      setPhase('idle');
      return;
    }

    const requestKey = `${assetUrl}::${expectedChecksumSha256 ?? ''}::${requiresAuth ? 'auth' : 'pub'}::${reloadToken}`;
    if (loadedKeyRef.current === requestKey && sceneRef.current) {
      return;
    }

    let cancelled = false;
    const abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    setPhase('loading');
    setError(null);

    const loader = new GLTFLoader();
    let dracoLoader: DRACOLoader | null = null;
    if (sameOriginDracoPath && sameOriginDracoPath.startsWith('/') && !sameOriginDracoPath.startsWith('//')) {
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(sameOriginDracoPath);
      loader.setDRACOLoader(dracoLoader);
    }

    const handleParsedScene = (gltf: { scene: THREE.Group }) => {
      dracoLoader?.dispose();
      if (cancelled) {
        disposeObject3DResources(gltf.scene);
        return;
      }

      if (sceneRef.current && sceneRef.current !== gltf.scene) {
        disposeObject3DResources(sceneRef.current);
      }

      sceneRef.current = gltf.scene;
      loadedKeyRef.current = requestKey;
      setScene(gltf.scene);
      setBounds(computeObject3DBounds(gltf.scene));
      setError(null);
      setPhase('ready');
    };

    const handleFailure = (loadErr: unknown) => {
      dracoLoader?.dispose();
      if (cancelled) {
        return;
      }
      setScene(null);
      setBounds(null);
      setError(classifyLoadFailure(loadErr));
      setPhase('error');
    };

    const shouldFetchDirectly =
      typeof fetch === 'function' && (Boolean(expectedChecksumSha256) || requiresAuth);

    if (shouldFetchDirectly) {
      void (async () => {
        try {
          const headers = new Headers();
          if (requiresAuth) {
            const token = await getFirebaseIdToken(false);
            if (token) {
              headers.set('Authorization', `Bearer ${token}`);
            }
          }

          const response = await fetch(assetUrl, {
            method: 'GET',
            headers,
            signal: abortController?.signal,
          });
          if (!response.ok) {
            throw new Error(
              response.status === 404
                ? 'Published 3D asset binary could not be found (HTTP 404).'
                : response.status === 401 || response.status === 403
                  ? `Access denied while retrieving 3D asset binary (HTTP ${response.status}).`
                  : `Failed to download 3D asset binary (HTTP ${response.status}).`,
            );
          }

          const buffer = await response.arrayBuffer();
          if (cancelled) {
            return;
          }

          if (expectedChecksumSha256) {
            const check = await verifyArrayBufferSha256(buffer, expectedChecksumSha256);
            if (!check.valid) {
              throw new Error(
                '3D asset SHA-256 checksum mismatch against published manifest; aborting model render.',
              );
            }
          }

          const basePath = assetUrl.slice(0, assetUrl.lastIndexOf('/') + 1);
          loader.parse(buffer, basePath, handleParsedScene, handleFailure);
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          handleFailure(err);
        }
      })();
    } else {
      loader.load(assetUrl, handleParsedScene, undefined, handleFailure);
    }

    return () => {
      cancelled = true;
      abortController?.abort();
      dracoLoader?.dispose();
    };
  }, [assetUrl, enabled, sameOriginDracoPath, expectedChecksumSha256, requiresAuth, reloadToken]);

  useEffect(() => {
    return () => {
      if (sceneRef.current) {
        disposeObject3DResources(sceneRef.current);
        sceneRef.current = null;
      }
    };
  }, []);

  return { phase, scene, bounds, error };
}
