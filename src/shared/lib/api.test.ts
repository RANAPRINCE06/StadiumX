import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getFirebaseIdTokenMock } = vi.hoisted(() => ({
  getFirebaseIdTokenMock: vi.fn(),
}));

vi.mock('./firebase', () => ({
  getFirebaseIdToken: getFirebaseIdTokenMock,
}));

import {
  springFetch,
  SpringApiError,
  fetchCurrentSpringUserProfile,
  createPaymentIntent,
  getSpringApiBaseUrl,
} from './api';

describe('Spring Boot API client (springFetch)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    getFirebaseIdTokenMock.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('attaches Firebase Bearer token and unwraps ApiResponse<T> envelope', async () => {
    getFirebaseIdTokenMock.mockResolvedValueOnce('jwt-token-123');
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 'user-uuid-1',
            firebaseUid: 'fb-uid-1',
            email: 'fan@stadiumx.com',
            phoneNumber: null,
            displayName: 'Fan One',
            role: 'COMMAND_ADMIN',
            status: 'ACTIVE',
            createdAt: '2026-12-01T18:00:00Z',
          },
          error: null,
          correlationId: 'cid-100',
          timestamp: '2026-12-01T18:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const profile = await fetchCurrentSpringUserProfile();

    expect(profile.role).toBe('COMMAND_ADMIN');
    expect(profile.firebaseUid).toBe('fb-uid-1');
    expect(getFirebaseIdTokenMock).toHaveBeenCalledTimes(1);
    expect(getFirebaseIdTokenMock).toHaveBeenCalledWith(false);

    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(`${getSpringApiBaseUrl()}/users/me`);
    const headers = calledInit?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer jwt-token-123');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.has('X-User-Role')).toBe(false);
  });

  it('throws SpringApiError and preserves backend error codes like NO_ACCESSIBLE_ROUTE', async () => {
    getFirebaseIdTokenMock.mockResolvedValueOnce('jwt-token-123');
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          data: null,
          error: {
            code: 'NO_ACCESSIBLE_ROUTE',
            message: 'No wheelchair-accessible path connects the selected nodes.',
            details: { constraint: 'accessibleOnly' },
          },
          correlationId: 'cid-route-422',
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(
      springFetch('/stadiums/abc/navigation/routes', {
        method: 'POST',
        body: JSON.stringify({ accessibleOnly: true }),
      }),
    ).rejects.toMatchObject({
      name: 'SpringApiError',
      status: 422,
      code: 'NO_ACCESSIBLE_ROUTE',
      message: 'No wheelchair-accessible path connects the selected nodes.',
      details: { constraint: 'accessibleOnly' },
      correlationId: 'cid-route-422',
    });

    try {
      getFirebaseIdTokenMock.mockResolvedValueOnce('jwt-token-123');
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'RESOURCE_NOT_FOUND', message: 'Stadium not found' },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      await springFetch('/stadiums/missing');
    } catch (err) {
      expect(err).toBeInstanceOf(SpringApiError);
      expect((err as SpringApiError).code).toBe('RESOURCE_NOT_FOUND');
    }
  });

  it('performs one-time token refresh and retries exactly once on HTTP 401', async () => {
    getFirebaseIdTokenMock
      .mockResolvedValueOnce('expired-token')
      .mockResolvedValueOnce('fresh-token');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Token expired' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { role: 'STAFF' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await springFetch<{ role: string }>('/users/me');

    expect(result).toEqual({ role: 'STAFF' });
    expect(getFirebaseIdTokenMock).toHaveBeenNthCalledWith(1, false);
    expect(getFirebaseIdTokenMock).toHaveBeenNthCalledWith(2, true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryHeaders = fetchMock.mock.calls[1][1]?.headers as Headers;
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-token');
  });

  it('does not create an infinite retry loop when retried request also returns 401', async () => {
    getFirebaseIdTokenMock
      .mockResolvedValueOnce('token-1')
      .mockResolvedValueOnce('token-2');

    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Invalid signature' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(springFetch('/users/me')).rejects.toMatchObject({
      name: 'SpringApiError',
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Invalid signature',
    });

    expect(getFirebaseIdTokenMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('preserves original 401 error when force token refresh fails', async () => {
    getFirebaseIdTokenMock
      .mockResolvedValueOnce('token-1')
      .mockRejectedValueOnce(new Error('Firebase network down'));

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Original expired session error',
          },
          correlationId: 'cid-orig-401',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(springFetch('/users/me')).rejects.toMatchObject({
      name: 'SpringApiError',
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Original expired session error',
      correlationId: 'cid-orig-401',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry on HTTP 403 FORBIDDEN', async () => {
    getFirebaseIdTokenMock.mockResolvedValueOnce('fan-token');

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Access denied: insufficient privileges' },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(springFetch('/admin/stadiums')).rejects.toMatchObject({
      name: 'SpringApiError',
      status: 403,
      code: 'FORBIDDEN',
    });

    expect(getFirebaseIdTokenMock).toHaveBeenCalledTimes(1);
    expect(getFirebaseIdTokenMock).not.toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('preserves existing Express API functions', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ clientSecret: 'pi_secret_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const intent = await createPaymentIntent({
      amount: 1500,
      bookingId: 'bk-1',
      userId: 'usr-1',
    });

    expect(intent).toEqual({ clientSecret: 'pi_secret_123' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/payments/create-intent');
  });
});
