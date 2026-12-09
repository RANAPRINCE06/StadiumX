import { getFirebaseIdToken } from './firebase';
import type { BackendUserProfile } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
const DEFAULT_SPRING_API_BASE_URL = 'http://localhost:8080/api/v1';

export interface SpringApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, string> | null;
}

export interface SpringApiResponse<T> {
  success: boolean;
  data?: T | null;
  error?: SpringApiErrorPayload | null;
  correlationId?: string | null;
  timestamp?: string | null;
}

export class SpringApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string>;
  readonly correlationId?: string;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    details?: Record<string, string>;
    correlationId?: string;
  }) {
    super(options.message);
    this.name = 'SpringApiError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.correlationId = options.correlationId;
  }
}

export function getSpringApiBaseUrl(): string {
  const configured = import.meta.env.VITE_SPRING_API_URL || DEFAULT_SPRING_API_BASE_URL;
  return configured.replace(/\/+$/, '');
}

function buildSpringUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getSpringApiBaseUrl()}${normalizedPath}`;
}

function buildSpringHeaders(
  initHeaders: HeadersInit | undefined,
  body: BodyInit | null | undefined,
  token: string | null,
): Headers {
  const headers = new Headers(initHeaders);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

function defaultErrorCodeForStatus(status: number): string {
  switch (status) {
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'RESOURCE_NOT_FOUND';
    case 422:
      return 'BUSINESS_VALIDATION_ERROR';
    default:
      return `HTTP_${status}`;
  }
}

function isApiEnvelope(value: unknown): value is SpringApiResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof (value as { success: unknown }).success === 'boolean'
  );
}

async function parseSpringResponse<T>(response: Response): Promise<T> {
  const rawText = await response.text();
  let parsed: unknown = null;

  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      if (!response.ok) {
        throw new SpringApiError({
          status: response.status,
          code: defaultErrorCodeForStatus(response.status),
          message: rawText || `Spring Boot API request failed (HTTP ${response.status})`,
          correlationId: response.headers.get('X-Correlation-Id') ?? undefined,
        });
      }
      throw new SpringApiError({
        status: response.status,
        code: 'INVALID_RESPONSE_FORMAT',
        message: 'Spring Boot API returned non-JSON response payload',
        correlationId: response.headers.get('X-Correlation-Id') ?? undefined,
      });
    }
  }

  const envelope = isApiEnvelope(parsed) ? (parsed as SpringApiResponse<T>) : null;
  const correlationId =
    envelope?.correlationId ?? response.headers.get('X-Correlation-Id') ?? undefined;

  if (!response.ok || (envelope !== null && !envelope.success)) {
    const apiError = envelope?.error;
    throw new SpringApiError({
      status: response.status,
      code: apiError?.code || defaultErrorCodeForStatus(response.status),
      message:
        apiError?.message ||
        `Spring Boot API request failed (HTTP ${response.status})`,
      details: apiError?.details ?? undefined,
      correlationId,
    });
  }

  if (envelope !== null) {
    return envelope.data as T;
  }

  return parsed as T;
}

export async function springFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = buildSpringUrl(path);
  const initialToken = await getFirebaseIdToken(false);

  let response = await fetch(url, {
    ...init,
    headers: buildSpringHeaders(init.headers, init.body, initialToken),
  });

  if (response.status === 401) {
    let refreshedToken: string | null = null;
    try {
      refreshedToken = await getFirebaseIdToken(true);
    } catch {
      refreshedToken = null;
    }

    if (refreshedToken) {
      response = await fetch(url, {
        ...init,
        headers: buildSpringHeaders(init.headers, init.body, refreshedToken),
      });
    }
  }

  return parseSpringResponse<T>(response);
}

/**
 * Uploads multipart FormData to a Spring endpoint with optional XHR upload progress tracking,
 * reusing Firebase Bearer auth and SpringApiError envelope unwrapping.
 */
export async function springUploadFormData<T>(
  path: string,
  formData: FormData,
  options: { onProgress?: (percent: number) => void } = {},
): Promise<T> {
  const { onProgress } = options;
  if (!onProgress || typeof XMLHttpRequest === 'undefined') {
    return springFetch<T>(path, {
      method: 'POST',
      body: formData,
    });
  }

  const url = buildSpringUrl(path);
  const token = await getFirebaseIdToken(false);

  const runXhr = (bearerToken: string | null) =>
    new Promise<{ status: number; responseText: string; correlationId?: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      if (bearerToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${bearerToken}`);
      }
      if (xhr.upload) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
          }
        };
      }
      xhr.onload = () => {
        resolve({
          status: xhr.status,
          responseText: xhr.responseText ?? '',
          correlationId: xhr.getResponseHeader('X-Correlation-Id') ?? undefined,
        });
      };
      xhr.onerror = () => {
        reject(
          new SpringApiError({
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'Network error while uploading 3D asset to Spring Boot API.',
          }),
        );
      };
      xhr.send(formData);
    });

  let result = await runXhr(token);
  if (result.status === 401) {
    let refreshedToken: string | null = null;
    try {
      refreshedToken = await getFirebaseIdToken(true);
    } catch {
      refreshedToken = null;
    }
    if (refreshedToken) {
      result = await runXhr(refreshedToken);
    }
  }

  const syntheticResponse = new Response(result.responseText, {
    status: result.status,
    headers: result.correlationId ? { 'X-Correlation-Id': result.correlationId } : undefined,
  });
  return parseSpringResponse<T>(syntheticResponse);
}

export async function getAuthHeaders(): Promise<HeadersInit> {
  const token = await getFirebaseIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Fetches the authoritative user profile and role from the Spring Boot backend.
 */
export async function fetchCurrentSpringUserProfile(): Promise<BackendUserProfile> {
  return springFetch<BackendUserProfile>('/users/me', {
    method: 'GET',
  });
}

export async function fetchAIResponse(prompt: string, context?: string): Promise<string> {
  try {
    const res = await fetch(`${API_BASE_URL}/ai/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, context }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'AI service error');
    }
    const data = await res.json();
    return data.response;
  } catch (error: any) {
    console.error('API Error [fetchAIResponse]:', error);
    return `[StadiumX AI] System running in offline fallback mode. Operating parameters normal. (${error.message})`;
  }
}

export async function createPaymentIntent(payload: {
  amount: number;
  currency?: string;
  bookingId: string;
  userId: string;
}) {
  const res = await fetch(`${API_BASE_URL}/payments/create-intent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Payment initialization failed');
  }
  return res.json();
}

export async function generateTicketQR(ticket: {
  ticketId: string;
  bookingId: string;
  userId: string;
  eventId: string;
  seatNumber: string;
  tier?: string;
}) {
  const res = await fetch(`${API_BASE_URL}/tickets/generate-qr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ticket),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to generate ticket QR');
  }
  return res.json();
}

export async function validateGateTicket(payload: {
  ticketId: string;
  signature: string;
}) {
  const res = await fetch(`${API_BASE_URL}/tickets/validate-gate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Gate validation error');
  }
  return res.json();
}

export async function sendNotificationConfirmation(payload: {
  recipientEmail: string;
  recipientName?: string;
  type: 'booking_confirmation' | 'canteen_ready' | 'gate_entry_alert';
  details: Record<string, any>;
}) {
  try {
    const res = await fetch(`${API_BASE_URL}/notifications/send-confirmation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (error) {
    console.warn('Failed to send notification via server proxy:', error);
    return { success: false };
  }
}
