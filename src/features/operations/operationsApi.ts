import { springFetch as springApiFetch } from '@/shared/lib/api';
import { getFirebaseIdToken } from '@/shared/lib/firebase';
import type {
  AlertStatus,
  CrowdMeasurementDto,
  DataOrigin,
  EmergencyEventDto,
  EmergencyStatus,
  GateOperationalStatusDto,
  IncidentCategory,
  IncidentDto,
  IncidentLifecycleStatus,
  IncidentSeverity,
  OperationalAlertDto,
  OperationalGateState,
  OperationalTaskDto,
  OperationalTaskStatus,
  OperationsOverviewDto,
  OperationsRealtimeEvent,
  ShiftStatus,
  ZoneCapacityDto,
} from './operationsTypes';

const SPRING_API_BASE = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SPRING_API_URL) ||
  'http://localhost:8080/api/v1'
).replace(/\/+$/, '');

export async function fetchOperationsOverview(stadiumId: string): Promise<OperationsOverviewDto> {
  return springApiFetch<OperationsOverviewDto>(`/operations/stadiums/${stadiumId}/overview`);
}

export async function simulateCrowdFlow(
  stadiumId: string,
  scenario = 'MATCHDAY_PEAK',
  matchId?: string | null,
): Promise<CrowdMeasurementDto[]> {
  return springApiFetch<CrowdMeasurementDto[]>(`/operations/stadiums/${stadiumId}/crowd/simulate`, {
    method: 'POST',
    body: JSON.stringify({ scenario, matchId: matchId ?? null }),
  });
}

export async function recordCrowdMeasurement(
  stadiumId: string,
  payload: {
    zoneCode: string;
    occupancyCount: number;
    queueLength: number;
    entryRatePerMin: number;
    exitRatePerMin: number;
    dataOrigin?: DataOrigin;
    sourceSystem?: string;
  },
): Promise<CrowdMeasurementDto> {
  return springApiFetch<CrowdMeasurementDto>(`/operations/stadiums/${stadiumId}/crowd/measurements`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function upsertZoneCapacity(
  stadiumId: string,
  payload: {
    zoneCode: string;
    zoneName: string;
    zoneType?: string;
    maxCapacity: number;
    warningThresholdPct?: number;
    criticalThresholdPct?: number;
    restricted: boolean;
    restrictionReason?: string | null;
  },
): Promise<ZoneCapacityDto> {
  return springApiFetch<ZoneCapacityDto>(`/operations/stadiums/${stadiumId}/zones`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateGateOperationalStatus(
  stadiumId: string,
  payload: {
    gateCode: string;
    operationalStatus: OperationalGateState;
    queueCount?: number;
    throughputPerMin?: number;
    waitTimeMinutes?: number;
    emergencyExit?: boolean;
    reason?: string | null;
    dataOrigin?: DataOrigin;
  },
): Promise<GateOperationalStatusDto> {
  return springApiFetch<GateOperationalStatusDto>(`/operations/stadiums/${stadiumId}/gates`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function reportIncident(
  stadiumId: string,
  payload: {
    category: IncidentCategory;
    severity: IncidentSeverity;
    title: string;
    description?: string;
    zoneCode?: string;
    gateCode?: string;
    sectionCode?: string;
    dataOrigin?: DataOrigin;
  },
): Promise<IncidentDto> {
  return springApiFetch<IncidentDto>(`/operations/stadiums/${stadiumId}/incidents`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function assignIncident(
  stadiumId: string,
  incidentId: string,
  payload: {
    assigneeUid: string;
    assigneeDisplayName?: string;
    assigneeRole?: string;
    notes?: string;
  },
): Promise<IncidentDto> {
  return springApiFetch<IncidentDto>(
    `/operations/stadiums/${stadiumId}/incidents/${incidentId}/assign`,
    { method: 'POST', body: JSON.stringify(payload) },
  );
}

export async function transitionIncidentStatus(
  stadiumId: string,
  incidentId: string,
  status: IncidentLifecycleStatus,
  resolutionNotes?: string,
): Promise<IncidentDto> {
  return springApiFetch<IncidentDto>(
    `/operations/stadiums/${stadiumId}/incidents/${incidentId}/status`,
    { method: 'POST', body: JSON.stringify({ status, resolutionNotes }) },
  );
}

export async function activateEmergency(
  stadiumId: string,
  payload: {
    emergencyType: string;
    title: string;
    simulation: boolean;
    affectedZones: string[];
    restrictedZones: string[];
    exitGateCodes?: string[];
  },
): Promise<EmergencyEventDto> {
  return springApiFetch<EmergencyEventDto>(`/operations/stadiums/${stadiumId}/emergencies`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function resolveEmergency(
  stadiumId: string,
  emergencyId: string,
  status: EmergencyStatus,
  note?: string,
): Promise<EmergencyEventDto> {
  return springApiFetch<EmergencyEventDto>(
    `/operations/stadiums/${stadiumId}/emergencies/${emergencyId}/resolve`,
    { method: 'POST', body: JSON.stringify({ status, note }) },
  );
}

export async function createOperationalTask(
  stadiumId: string,
  payload: {
    title: string;
    description?: string;
    zoneCode?: string;
    gateCode?: string;
    assigneeUid?: string;
    assigneeRole?: string;
    shiftStatus?: ShiftStatus;
    priority?: IncidentSeverity;
    incidentId?: string | null;
  },
): Promise<OperationalTaskDto> {
  return springApiFetch<OperationalTaskDto>(`/operations/stadiums/${stadiumId}/tasks`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateOperationalTaskStatus(
  stadiumId: string,
  taskId: string,
  status: OperationalTaskStatus,
  shiftStatus?: ShiftStatus,
): Promise<OperationalTaskDto> {
  return springApiFetch<OperationalTaskDto>(
    `/operations/stadiums/${stadiumId}/tasks/${taskId}/status`,
    { method: 'POST', body: JSON.stringify({ status, shiftStatus }) },
  );
}

export async function transitionAlertStatus(
  stadiumId: string,
  alertId: string,
  action: 'acknowledge' | 'resolve',
): Promise<OperationalAlertDto> {
  return springApiFetch<OperationalAlertDto>(
    `/operations/stadiums/${stadiumId}/alerts/${alertId}/${action}`,
    { method: 'POST' },
  );
}

export async function assignOperationalAlert(
  stadiumId: string,
  alertId: string,
  assigneeUid: string,
): Promise<OperationalAlertDto> {
  return springApiFetch<OperationalAlertDto>(
    `/operations/stadiums/${stadiumId}/alerts/${alertId}/assign`,
    { method: 'POST', body: JSON.stringify({ assigneeUid }) },
  );
}

export type StreamConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'fallback';

export interface OperationsStreamHandle {
  close: () => void;
}

/**
 * Authenticated Server-Sent Events subscriber using fetch ReadableStream so
 * Firebase Bearer tokens are transmitted securely in headers (never query params).
 * Implements exponential backoff reconnection and eventId deduplication.
 */
export function subscribeOperationsStream(
  stadiumId: string,
  handlers: {
    onEvent: (event: OperationsRealtimeEvent) => void;
    onStateChange: (state: StreamConnectionState) => void;
  },
): OperationsStreamHandle {
  let closed = false;
  let controller: AbortController | null = null;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  const seenEventIds = new Set<string>();

  const scheduleReconnect = () => {
    if (closed) return;
    reconnectAttempt += 1;
    if (reconnectAttempt > 4) {
      handlers.onStateChange('fallback');
      return;
    }
    handlers.onStateChange('reconnecting');
    const delayMs = Math.min(15000, 1000 * 2 ** reconnectAttempt);
    reconnectTimer = setTimeout(() => {
      void connect();
    }, delayMs);
  };

  const connect = async () => {
    if (closed) return;
    handlers.onStateChange(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

    try {
      const token = await getFirebaseIdToken();
      if (!token || closed) {
        handlers.onStateChange('fallback');
        return;
      }
      controller = new AbortController();
      const response = await fetch(`${SPRING_API_BASE}/operations/stadiums/${stadiumId}/stream`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        scheduleReconnect();
        return;
      }

      reconnectAttempt = 0;
      handlers.onStateChange('connected');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          const dataLines = block
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim());
          if (dataLines.length === 0) continue;
          const rawJson = dataLines.join('\n');
          try {
            const parsed = JSON.parse(rawJson) as OperationsRealtimeEvent;
            if (parsed.eventId && !seenEventIds.has(parsed.eventId)) {
              seenEventIds.add(parsed.eventId);
              if (seenEventIds.size > 500) {
                const oldest = seenEventIds.values().next().value;
                if (oldest) seenEventIds.delete(oldest);
              }
              handlers.onEvent(parsed);
            }
          } catch {
            // Skip heartbeat or non-JSON connection frames
          }
        }
      }
      if (!closed) {
        scheduleReconnect();
      }
    } catch {
      if (!closed) {
        scheduleReconnect();
      }
    }
  };

  void connect();

  return {
    close: () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      controller?.abort();
    },
  };
}

export function getAlertTone(status: AlertStatus): 'error' | 'warning' | 'info' | 'success' {
  switch (status) {
    case 'RESOLVED':
      return 'success';
    case 'ACKNOWLEDGED':
      return 'info';
    case 'ASSIGNED':
      return 'warning';
    default:
      return 'error';
  }
}
