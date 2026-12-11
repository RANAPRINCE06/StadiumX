import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

type EffectCleanup = void | (() => void);
interface HookEntry {
  deps?: readonly unknown[];
  cleanup?: EffectCleanup;
}

const mockHookState = {
  refs: [] as Array<{ current: unknown }>,
  refIdx: 0,
  effects: [] as HookEntry[],
  effectIdx: 0,
  pendingEffects: [] as Array<{ index: number; create: () => EffectCleanup; deps?: readonly unknown[] }>,
};

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useRef<T>(initialValue: T) {
      const idx = mockHookState.refIdx++;
      if (!mockHookState.refs[idx]) {
        mockHookState.refs[idx] = { current: initialValue };
      }
      return mockHookState.refs[idx] as { current: T };
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T) {
      return fn;
    },
    useEffect(create: () => EffectCleanup, deps?: readonly unknown[]) {
      const idx = mockHookState.effectIdx++;
      const prev = mockHookState.effects[idx];
      const depsChanged =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps![i]));
      if (depsChanged) {
        mockHookState.pendingEffects.push({ index: idx, create, deps });
      }
    },
  };
});

import { DigitalTwinModel, type DigitalTwinModelProps } from '../components/DigitalTwinModel';

function resetHookRuntime() {
  mockHookState.refs = [];
  mockHookState.refIdx = 0;
  mockHookState.effects = [];
  mockHookState.effectIdx = 0;
  mockHookState.pendingEffects = [];
}

function flushEffects() {
  for (const eff of mockHookState.pendingEffects) {
    const prev = mockHookState.effects[eff.index];
    if (typeof prev?.cleanup === 'function') {
      prev.cleanup();
    }
    const nextCleanup = eff.create();
    mockHookState.effects[eff.index] = {
      deps: eff.deps,
      cleanup: nextCleanup,
    };
  }
  mockHookState.pendingEffects = [];
}

function unmountMockTree() {
  for (const eff of mockHookState.effects) {
    if (typeof eff?.cleanup === 'function') {
      eff.cleanup();
    }
  }
  resetHookRuntime();
}

function renderDigitalTwinModel(props: DigitalTwinModelProps) {
  mockHookState.refIdx = 0;
  mockHookState.effectIdx = 0;
  const element = DigitalTwinModel(props) as unknown as {
    props: {
      onPointerOver?: (e: { object?: THREE.Object3D; stopPropagation: () => void }) => void;
      onPointerOut?: () => void;
      onClick?: (e: {
        object?: THREE.Object3D;
        instanceId?: number;
        delta?: number;
        stopPropagation: () => void;
      }) => void;
    };
  };
  flushEffects();
  return element;
}

function createInteractiveScene(): {
  scene: THREE.Group;
  seatMesh: THREE.InstancedMesh;
  sectorMesh: THREE.Mesh;
} {
  const scene = new THREE.Group();
  const seatMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial(),
    2,
  );
  seatMesh.name = 'Lower_Seat_Instances';
  seatMesh.userData = { sectorBlockRanges: { BLOCK_LOWER_N: [0, 2] } };
  seatMesh.setColorAt(0, new THREE.Color(0x1d4ed8));
  seatMesh.setColorAt(1, new THREE.Color(0x1d4ed8));

  const sectorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshStandardMaterial(),
  );
  sectorMesh.name = 'BLOCK_LOWER_N';

  scene.add(seatMesh, sectorMesh);
  return { scene, seatMesh, sectorMesh };
}

describe('DigitalTwinModel pointer hover cursor cleanup', () => {
  const originalDocument = globalThis.document;

  beforeEach(() => {
    resetHookRuntime();
    (globalThis as unknown as { document: { body: { style: { cursor: string } } } }).document = {
      body: { style: { cursor: '' } },
    };
  });

  afterEach(() => {
    unmountMockTree();
    (globalThis as unknown as { document: typeof originalDocument }).document = originalDocument;
  });

  it('restores previous cursor when unmounted while hovering an interactive mesh', () => {
    document.body.style.cursor = 'grab';
    const { scene, seatMesh } = createInteractiveScene();
    const onSelectSeat = vi.fn();

    const rendered = renderDigitalTwinModel({
      scene,
      visible: true,
      onSelectSeat,
      onSelectBlock: vi.fn(),
    });

    const stopPropagation = vi.fn();
    rendered.props.onPointerOver?.({ object: seatMesh, stopPropagation });
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(document.body.style.cursor).toBe('pointer');

    // Simulate unmount while pointer is still hovering the seat mesh (no onPointerOut fired)
    unmountMockTree();
    expect(document.body.style.cursor).toBe('grab');
  });

  it('restores cursor when viewer is hidden/disabled, interaction disabled, or scene swaps', () => {
    document.body.style.cursor = '';
    const { scene: sceneA, sectorMesh: sectorA } = createInteractiveScene();
    const { scene: sceneB } = createInteractiveScene();
    const onSelectBlock = vi.fn();
    const onSelectSeat = vi.fn();

    let rendered = renderDigitalTwinModel({
      scene: sceneA,
      visible: true,
      onSelectBlock,
      onSelectSeat,
    });

    rendered.props.onPointerOver?.({ object: sectorA, stopPropagation: vi.fn() });
    expect(document.body.style.cursor).toBe('pointer');

    // Disabling visibility cleans up hover cursor
    renderDigitalTwinModel({
      scene: sceneA,
      visible: false,
      onSelectBlock,
      onSelectSeat,
    });
    expect(document.body.style.cursor).toBe('');

    // Re-enable, hover again, then swap scene
    rendered = renderDigitalTwinModel({
      scene: sceneA,
      visible: true,
      onSelectBlock,
      onSelectSeat,
    });
    document.body.style.cursor = 'crosshair';
    rendered.props.onPointerOver?.({ object: sectorA, stopPropagation: vi.fn() });
    expect(document.body.style.cursor).toBe('pointer');

    renderDigitalTwinModel({
      scene: sceneB,
      visible: true,
      onSelectBlock,
      onSelectSeat,
    });
    expect(document.body.style.cursor).toBe('crosshair');

    // Hover again, then remove selection handlers (viewer interaction disabled)
    const { seatMesh: seatB } = createInteractiveScene();
    rendered.props.onPointerOver?.({ object: seatB, stopPropagation: vi.fn() });
    expect(document.body.style.cursor).toBe('pointer');

    renderDigitalTwinModel({
      scene: sceneB,
      visible: true,
    });
    expect(document.body.style.cursor).toBe('crosshair');
  });

  it('preserves drag guard, seat raycasting, and sector click selection', () => {
    const { scene, seatMesh, sectorMesh } = createInteractiveScene();
    const onSelectSeat = vi.fn();
    const onSelectBlock = vi.fn();

    const rendered = renderDigitalTwinModel({
      scene,
      visible: true,
      onSelectSeat,
      onSelectBlock,
    });

    // Orbit drag (> 6px pointer delta) must NOT trigger seat or sector selection
    rendered.props.onClick?.({
      object: seatMesh,
      instanceId: 1,
      delta: 12,
      stopPropagation: vi.fn(),
    });
    expect(onSelectSeat).not.toHaveBeenCalled();

    // Valid seat click selects instanced seat
    rendered.props.onClick?.({
      object: seatMesh,
      instanceId: 1,
      delta: 2,
      stopPropagation: vi.fn(),
    });
    expect(onSelectSeat).toHaveBeenCalledWith({
      meshName: 'Lower_Seat_Instances',
      instanceId: 1,
    });

    // Valid stand sector click selects block
    rendered.props.onClick?.({
      object: sectorMesh,
      delta: 1,
      stopPropagation: vi.fn(),
    });
    expect(onSelectBlock).toHaveBeenCalledWith('BLOCK_LOWER_N');
  });
});
