import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const { springFetchMock } = vi.hoisted(() => ({
  springFetchMock: vi.fn(),
}));

vi.mock('@/shared/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/api')>();
  return {
    ...actual,
    springFetch: springFetchMock,
  };
});

import { SpringApiError } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import type { RouteResponse } from '@/shared/types/navigation';
import {
  cachedRouteQueryOptions,
  calculateRouteMutationOptions,
  navigationEdgesQueryOptions,
  navigationKeys,
  navigationNodesQueryOptions,
  previewRouteMutationOptions,
  shouldRetryNavigationQuery,
  stadiumByCodeQueryOptions,
  stadiumFacilitiesQueryOptions,
  stadiumGatesQueryOptions,
  stadiumLevelsQueryOptions,
  stadiumSectionsQueryOptions,
} from './useNavigationData';

describe('useNavigationData React Query architecture', () => {
  beforeEach(() => {
    springFetchMock.mockReset();
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
  });

  it('disables queries cleanly when required identifiers are missing', () => {
    expect(stadiumByCodeQueryOptions('').enabled).toBe(false);
    expect(stadiumByCodeQueryOptions(null).enabled).toBe(false);
    expect(stadiumByCodeQueryOptions('NMS-AHM').enabled).toBe(true);

    expect(stadiumLevelsQueryOptions(undefined).enabled).toBe(false);
    expect(stadiumGatesQueryOptions('').enabled).toBe(false);
    expect(stadiumFacilitiesQueryOptions(null).enabled).toBe(false);
    expect(stadiumSectionsQueryOptions(undefined).enabled).toBe(false);
    expect(navigationNodesQueryOptions('').enabled).toBe(false);
    expect(navigationEdgesQueryOptions('').enabled).toBe(false);

    expect(cachedRouteQueryOptions('', 'route-1', 'authenticated').enabled).toBe(false);
    expect(cachedRouteQueryOptions('std-1', '', 'authenticated').enabled).toBe(false);
    expect(cachedRouteQueryOptions('std-1', 'route-1', 'unauthenticated').enabled).toBe(false);
    expect(cachedRouteQueryOptions('std-1', 'route-1', 'authenticated').enabled).toBe(true);
  });

  it('separates verified and unverified graph query keys and gates unverified queries by backend role', () => {
    const verifiedNodesKey = navigationKeys.nodes('std-1', undefined, false);
    const unverifiedNodesKey = navigationKeys.nodes('std-1', undefined, true);
    const verifiedEdgesKey = navigationKeys.edges('std-1', false);
    const unverifiedEdgesKey = navigationKeys.edges('std-1', true);

    expect(verifiedNodesKey).not.toEqual(unverifiedNodesKey);
    expect(verifiedEdgesKey).not.toEqual(unverifiedEdgesKey);

    const fanAuth = { backendRole: 'FAN' as const, backendSyncStatus: 'authenticated' as const };
    const responderAuth = {
      backendRole: 'INCIDENT_RESPONDER' as const,
      backendSyncStatus: 'authenticated' as const,
    };
    const staffAuth = { backendRole: 'STAFF' as const, backendSyncStatus: 'authenticated' as const };
    const adminAuth = {
      backendRole: 'COMMAND_ADMIN' as const,
      backendSyncStatus: 'authenticated' as const,
    };

    expect(
      navigationNodesQueryOptions('std-1', { includeUnverified: false }, fanAuth).enabled,
    ).toBe(true);
    expect(
      navigationNodesQueryOptions('std-1', { includeUnverified: true }, fanAuth).enabled,
    ).toBe(false);
    expect(
      navigationEdgesQueryOptions('std-1', { includeUnverified: true }, responderAuth).enabled,
    ).toBe(false);
    expect(
      navigationNodesQueryOptions('std-1', { includeUnverified: true }, staffAuth).enabled,
    ).toBe(true);
    expect(
      navigationEdgesQueryOptions('std-1', { includeUnverified: true }, adminAuth).enabled,
    ).toBe(true);
  });

  it('caches verified and unverified graph entries independently inside QueryClient', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    springFetchMock
      .mockResolvedValueOnce([{ id: 'verified-node' }])
      .mockResolvedValueOnce([{ id: 'placeholder-node' }]);

    const adminAuth = {
      backendRole: 'COMMAND_ADMIN' as const,
      backendSyncStatus: 'authenticated' as const,
    };

    const verified = await qc.fetchQuery(
      navigationNodesQueryOptions('std-1', { includeUnverified: false }, adminAuth),
    );
    const unverified = await qc.fetchQuery(
      navigationNodesQueryOptions('std-1', { includeUnverified: true }, adminAuth),
    );

    expect(verified).toEqual([{ id: 'verified-node' }]);
    expect(unverified).toEqual([{ id: 'placeholder-node' }]);
    expect(springFetchMock).toHaveBeenCalledTimes(2);
  });

  it('preserves full RouteResponse, isSimulation flag, and structured SpringApiError in mutations', async () => {
    const qc = new QueryClient();
    const liveRoute: RouteResponse = {
      routeId: 'route-live',
      stadiumId: 'std-1',
      algorithm: 'ASTAR',
      travelMode: 'WALK',
      totalDistanceMeters: 85,
      estimatedDurationSeconds: 62,
      isWheelchairAccessible: true,
      isSimulation: false,
      pathNodes: [],
      pathEdges: [],
      instructions: [],
      calculatedAt: '2026-12-02T17:00:00Z',
      executionTimeMs: 3,
    };

    springFetchMock.mockResolvedValueOnce(liveRoute);
    const calcMutation = qc
      .getMutationCache()
      .build(qc, calculateRouteMutationOptions('std-1'));
    const calcResult = await calcMutation.execute({
      startNodeId: 'n1',
      targetNodeId: 'n2',
    });

    expect(calcResult).toEqual(liveRoute);
    expect(calcResult.isSimulation).toBe(false);

    // Structured error preservation without silent fallback to simulation
    const noRouteErr = new SpringApiError({
      status: 422,
      code: 'NO_ACCESSIBLE_ROUTE',
      message: 'No wheelchair path available',
    });
    springFetchMock.mockRejectedValueOnce(noRouteErr);
    const failingCalcMutation = qc
      .getMutationCache()
      .build(qc, calculateRouteMutationOptions('std-1'));

    await expect(
      failingCalcMutation.execute({
        startNodeId: 'n1',
        targetNodeId: 'n2',
        preferences: { travelMode: 'WHEELCHAIR' },
      }),
    ).rejects.toBe(noRouteErr);

    // Simulation preview preserves isSimulation: true
    useAppStore.getState().setBackendUser({
      id: 'u-admin',
      firebaseUid: 'fb-admin',
      email: 'admin@stadiumx.com',
      phoneNumber: null,
      displayName: 'Admin',
      role: 'COMMAND_ADMIN',
      status: 'ACTIVE',
      createdAt: '2026-12-01T00:00:00Z',
    });

    const simRoute: RouteResponse = { ...liveRoute, routeId: 'route-sim', isSimulation: true };
    springFetchMock.mockResolvedValueOnce(simRoute);
    const previewMutation = qc
      .getMutationCache()
      .build(qc, previewRouteMutationOptions('std-1'));
    const previewResult = await previewMutation.execute({
      startNodeId: 'n1',
      targetNodeId: 'n2',
    });

    expect(previewResult.isSimulation).toBe(true);
  });

  it('never retries 401, 403, 404, or 422 SpringApiError responses', () => {
    expect(
      shouldRetryNavigationQuery(
        0,
        new SpringApiError({ status: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' }),
      ),
    ).toBe(false);
    expect(
      shouldRetryNavigationQuery(
        0,
        new SpringApiError({ status: 403, code: 'FORBIDDEN', message: 'Forbidden' }),
      ),
    ).toBe(false);
    expect(
      shouldRetryNavigationQuery(
        0,
        new SpringApiError({ status: 422, code: 'NO_PATH_FOUND', message: 'No route' }),
      ),
    ).toBe(false);
    expect(shouldRetryNavigationQuery(0, new Error('Transient network reset'))).toBe(true);
    expect(shouldRetryNavigationQuery(1, new Error('Transient network reset'))).toBe(false);
  });
});
