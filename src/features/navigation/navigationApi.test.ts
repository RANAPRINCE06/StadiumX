import { describe, it, expect, vi, beforeEach } from 'vitest';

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
import type { RoutePreviewRequest, RouteRequest, RouteResponse } from '@/shared/types/navigation';
import {
  calculateRoute,
  getCachedRoute,
  getNavigationEdges,
  getNavigationNodes,
  getStadiumByCode,
  getStadiumFacilities,
  getStadiumGates,
  getStadiumLevels,
  getStadiumSections,
  getStadiums,
  isVerifiedProvenance,
  previewRoute,
} from './navigationApi';

const SAMPLE_ROUTE_RESPONSE: RouteResponse = {
  routeId: 'route-uuid-1',
  stadiumId: '018f0000-0000-7000-8000-000000000001',
  algorithm: 'ASTAR',
  travelMode: 'WALK',
  totalDistanceMeters: 120.5,
  estimatedDurationSeconds: 95,
  isWheelchairAccessible: true,
  isSimulation: false,
  pathNodes: [],
  pathEdges: [],
  instructions: [],
  calculatedAt: '2026-12-02T17:00:00Z',
  executionTimeMs: 4,
};

describe('navigationApi', () => {
  beforeEach(() => {
    springFetchMock.mockReset();
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
  });

  it('calls all stadium discovery endpoints and encodes path and query parameters', async () => {
    springFetchMock.mockResolvedValue([]);

    await getStadiums();
    expect(springFetchMock).toHaveBeenNthCalledWith(1, '/stadiums', { method: 'GET' });

    await getStadiumByCode('NMS/AHM 1');
    expect(springFetchMock).toHaveBeenNthCalledWith(2, '/stadiums/code/NMS%2FAHM%201', {
      method: 'GET',
    });

    await getStadiumLevels('std-1');
    expect(springFetchMock).toHaveBeenNthCalledWith(3, '/stadiums/std-1/levels', {
      method: 'GET',
    });

    await getStadiumGates('std-1');
    expect(springFetchMock).toHaveBeenNthCalledWith(4, '/stadiums/std-1/gates', {
      method: 'GET',
    });

    await getStadiumFacilities('std-1');
    expect(springFetchMock).toHaveBeenNthCalledWith(5, '/stadiums/std-1/facilities', {
      method: 'GET',
    });

    await getStadiumFacilities('std-1', 'FIRST_AID');
    expect(springFetchMock).toHaveBeenNthCalledWith(
      6,
      '/stadiums/std-1/facilities?facilityType=FIRST_AID',
      { method: 'GET' },
    );

    await getStadiumSections('std-1');
    expect(springFetchMock).toHaveBeenNthCalledWith(7, '/stadiums/std-1/sections', {
      method: 'GET',
    });
  });

  it('defaults includeUnverified=false and encodes levelId on navigation graph endpoints', async () => {
    springFetchMock.mockResolvedValue([]);

    await getNavigationNodes('std-1');
    expect(springFetchMock).toHaveBeenNthCalledWith(
      1,
      '/stadiums/std-1/navigation-nodes?includeUnverified=false',
      { method: 'GET' },
    );

    await getNavigationNodes('std-1', { levelId: 'lvl 1&2' });
    expect(springFetchMock).toHaveBeenNthCalledWith(
      2,
      '/stadiums/std-1/navigation-nodes?levelId=lvl+1%262&includeUnverified=false',
      { method: 'GET' },
    );

    await getNavigationEdges('std-1');
    expect(springFetchMock).toHaveBeenNthCalledWith(
      3,
      '/stadiums/std-1/navigation-edges?includeUnverified=false',
      { method: 'GET' },
    );
  });

  it('sends exact RouteRequest, RoutePreviewRequest, and cached route requests', async () => {
    const request: RouteRequest = {
      startNodeId: 'node-1',
      targetNodeId: 'node-2',
      preferences: {
        avoidStairs: true,
        preferElevator: true,
        accessibleOnly: true,
        travelMode: 'WHEELCHAIR',
        algorithm: 'ASTAR',
        simulationMode: false,
      },
    };
    springFetchMock.mockResolvedValueOnce(SAMPLE_ROUTE_RESPONSE);

    const route = await calculateRoute('std-1', request);
    expect(route).toEqual(SAMPLE_ROUTE_RESPONSE);
    expect(springFetchMock).toHaveBeenCalledWith('/stadiums/std-1/navigation/routes', {
      method: 'POST',
      body: JSON.stringify(request),
    });

    useAppStore.getState().setBackendUser({
      id: 'u-staff',
      firebaseUid: 'fb-staff',
      email: 'staff@stadiumx.com',
      phoneNumber: null,
      displayName: 'Staff Operator',
      role: 'STAFF',
      status: 'ACTIVE',
      createdAt: '2026-12-01T00:00:00Z',
    });

    const previewReq: RoutePreviewRequest = {
      startNodeId: 'node-1',
      targetNodeId: 'node-3',
      preferences: { travelMode: 'WALK', simulationMode: true },
    };
    const previewRes: RouteResponse = { ...SAMPLE_ROUTE_RESPONSE, isSimulation: true };
    springFetchMock.mockResolvedValueOnce(previewRes);

    const preview = await previewRoute('std-1', previewReq);
    expect(preview.isSimulation).toBe(true);
    expect(springFetchMock).toHaveBeenLastCalledWith(
      '/stadiums/std-1/navigation/routes/preview',
      {
        method: 'POST',
        body: JSON.stringify(previewReq),
      },
    );

    springFetchMock.mockResolvedValueOnce(SAMPLE_ROUTE_RESPONSE);
    const cached = await getCachedRoute('std-1', 'route-uuid-1');
    expect(cached.routeId).toBe('route-uuid-1');
    expect(springFetchMock).toHaveBeenLastCalledWith(
      '/stadiums/std-1/navigation/routes/route-uuid-1',
      { method: 'GET' },
    );
  });

  it('propagates SpringApiError without losing backend error codes', async () => {
    const backendError = new SpringApiError({
      status: 422,
      code: 'NO_ACCESSIBLE_ROUTE',
      message: 'No wheelchair accessible path exists',
      correlationId: 'cid-422',
    });
    springFetchMock.mockRejectedValueOnce(backendError);

    await expect(
      calculateRoute('std-1', { startNodeId: 'a', targetNodeId: 'b' }),
    ).rejects.toBe(backendError);
  });

  describe('authorization safeguards (authoritative backendRole only)', () => {
    it('blocks FAN and INCIDENT_RESPONDER from previewRoute even if UI activeRole is admin', async () => {
      // Spoof frontend UI role to admin while backendRole is FAN
      useAppStore.getState().setUser({
        uid: 'fb-fan',
        email: 'admin@stadiumx.com',
        displayName: 'Admin Email User',
        role: 'admin',
      });
      useAppStore.getState().setBackendUser({
        id: 'u-fan',
        firebaseUid: 'fb-fan',
        email: 'admin@stadiumx.com',
        phoneNumber: null,
        displayName: 'Fan',
        role: 'FAN',
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
      });

      await expect(
        previewRoute('std-1', { startNodeId: 'a', targetNodeId: 'b' }),
      ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

      useAppStore.getState().setBackendUser({
        id: 'u-resp',
        firebaseUid: 'fb-resp',
        email: 'resp@stadiumx.com',
        phoneNumber: null,
        displayName: 'Responder',
        role: 'INCIDENT_RESPONDER',
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
      });

      await expect(
        previewRoute('std-1', { startNodeId: 'a', targetNodeId: 'b' }),
      ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

      expect(springFetchMock).not.toHaveBeenCalled();
    });

    it('allows STAFF and COMMAND_ADMIN to invoke simulation preview and unverified graph retrieval', async () => {
      springFetchMock.mockResolvedValue([]);

      for (const role of ['STAFF', 'COMMAND_ADMIN'] as const) {
        useAppStore.getState().setBackendUser({
          id: `u-${role}`,
          firebaseUid: `fb-${role}`,
          email: `${role.toLowerCase()}@stadiumx.com`,
          phoneNumber: null,
          displayName: role,
          role,
          status: 'ACTIVE',
          createdAt: '2026-12-01T00:00:00Z',
        });

        await getNavigationNodes('std-1', { includeUnverified: true });
        await getNavigationEdges('std-1', { includeUnverified: true });
        await previewRoute('std-1', { startNodeId: 'n1', targetNodeId: 'n2' });
      }

      expect(springFetchMock).toHaveBeenCalledTimes(6);
    });

    it('restricts includeUnverified=true on nodes and edges for FAN, INCIDENT_RESPONDER, and unauthenticated users', async () => {
      await expect(
        getNavigationNodes('std-1', { includeUnverified: true }),
      ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });

      useAppStore.getState().setBackendUser({
        id: 'u-fan',
        firebaseUid: 'fb-fan',
        email: 'fan@stadiumx.com',
        phoneNumber: null,
        displayName: 'Fan',
        role: 'FAN',
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
      });

      await expect(
        getNavigationEdges('std-1', { includeUnverified: true }),
      ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

      useAppStore.getState().setBackendUser({
        id: 'u-resp',
        firebaseUid: 'fb-resp',
        email: 'resp@stadiumx.com',
        phoneNumber: null,
        displayName: 'Responder',
        role: 'INCIDENT_RESPONDER',
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
      });

      await expect(
        getNavigationNodes('std-1', { includeUnverified: true }),
      ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

      expect(springFetchMock).not.toHaveBeenCalled();
    });
  });

  it('never classifies PLACEHOLDER, UNVERIFIED, ESTIMATED, or DRAFT provenance as verified', () => {
    expect(isVerifiedProvenance('VERIFIED')).toBe(true);
    expect(isVerifiedProvenance('PUBLISHED')).toBe(true);
    expect(isVerifiedProvenance('PLACEHOLDER')).toBe(false);
    expect(isVerifiedProvenance('UNVERIFIED')).toBe(false);
    expect(isVerifiedProvenance('ESTIMATED')).toBe(false);
    expect(isVerifiedProvenance('DRAFT')).toBe(false);
    expect(isVerifiedProvenance(null)).toBe(false);
  });
});
