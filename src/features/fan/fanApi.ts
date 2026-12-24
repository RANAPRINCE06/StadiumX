import { getSpringApiBaseUrl, springFetch } from '@/shared/lib/api';
import { getFirebaseIdToken } from '@/shared/lib/firebase';
import type {
  ChecklistItemDto,
  CreatedGroupInvitationDto,
  FacilityDiscoveryItemDto,
  FanDashboardDto,
  FanNotificationDto,
  FanPreferencesDto,
  FanRecommendationDto,
  GroupDetailDto,
  GroupMemberDto,
  GroupSummaryDto,
  GroupUpdateDto,
  MatchdayPlanDto,
  NavigationActivityDto,
  NotificationPageDto,
} from './fanTypes';

export async function fetchFanDashboard(stadiumId?: string | null): Promise<FanDashboardDto> {
  const qs = stadiumId ? `?stadiumId=${encodeURIComponent(stadiumId)}` : '';
  return springFetch<FanDashboardDto>(`/fan/dashboard${qs}`);
}

export async function fetchFanPreferences(): Promise<FanPreferencesDto> {
  return springFetch<FanPreferencesDto>('/fan/preferences');
}

export async function updateFanPreferences(payload: {
  wheelchairAccessibleRouting: boolean;
  reducedWalkingPreference: boolean;
  preferredLanguage: string;
  foodPreferences: string[];
  facilityPreferences: string[];
  arrivalLeadMinutes: number;
  checklistRemindersEnabled: boolean;
  inAppNotificationsEnabled: boolean;
  matchdayRemindersEnabled: boolean;
  groupUpdatesEnabled: boolean;
  ticketUpdatesEnabled: boolean;
  gateFacilityAlertsEnabled: boolean;
  announcementsEnabled: boolean;
  consentPersonalization: boolean;
}): Promise<FanPreferencesDto> {
  return springFetch<FanPreferencesDto>('/fan/preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function upsertMatchdayPlan(payload: {
  stadiumId: string;
  matchId?: string | null;
  ticketId?: string | null;
  planTitle?: string;
  suggestedArrivalAt?: string | null;
  accessibleRoutePreferred?: boolean;
  notes?: string;
}): Promise<MatchdayPlanDto> {
  return springFetch<MatchdayPlanDto>('/fan/plans', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleChecklistItem(
  planId: string,
  itemId: string,
  completed: boolean,
): Promise<ChecklistItemDto> {
  return springFetch<ChecklistItemDto>(
    `/fan/plans/${planId}/checklist/${itemId}?completed=${completed}`,
    { method: 'PUT' },
  );
}

export async function addChecklistItem(
  planId: string,
  payload: { itemKey: string; label: string; category?: string },
): Promise<ChecklistItemDto> {
  return springFetch<ChecklistItemDto>(`/fan/plans/${planId}/checklist`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordNavigationActivity(payload: {
  stadiumId: string;
  matchId?: string | null;
  originLabel: string;
  destinationLabel: string;
  destinationType?: string;
  estimatedDurationSeconds?: number | null;
  accessibleRoute?: boolean;
  dataOrigin?: string;
}): Promise<NavigationActivityDto> {
  return springFetch<NavigationActivityDto>('/fan/navigation-activity', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function discoverStadiumFacilities(
  stadiumId: string,
  params?: { category?: string; query?: string; accessibleOnly?: boolean },
): Promise<FacilityDiscoveryItemDto[]> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params?.query) qs.set('query', params.query);
  if (params?.accessibleOnly) qs.set('accessibleOnly', 'true');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return springFetch<FacilityDiscoveryItemDto[]>(`/fan/stadiums/${stadiumId}/facilities${suffix}`);
}

export async function fetchFanRecommendations(
  stadiumId?: string | null,
  matchId?: string | null,
): Promise<FanRecommendationDto[]> {
  const qs = new URLSearchParams();
  if (stadiumId) qs.set('stadiumId', stadiumId);
  if (matchId) qs.set('matchId', matchId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return springFetch<FanRecommendationDto[]>(`/fan/recommendations${suffix}`);
}

// --- Groups ---

export async function fetchMyGroups(stadiumId?: string | null): Promise<GroupSummaryDto[]> {
  const qs = stadiumId ? `?stadiumId=${encodeURIComponent(stadiumId)}` : '';
  return springFetch<GroupSummaryDto[]>(`/fan/groups${qs}`);
}

export async function fetchGroupDetail(groupId: string): Promise<GroupDetailDto> {
  return springFetch<GroupDetailDto>(`/fan/groups/${groupId}`);
}

export async function createGroup(payload: {
  stadiumId: string;
  matchId?: string | null;
  name: string;
  description?: string;
  meetingPointLabel?: string;
  meetingPointZone?: string;
  meetingPointLocalX?: number | null;
  meetingPointLocalY?: number | null;
  meetingPointLocalZ?: number | null;
  meetingPointProvenance?: string;
}): Promise<GroupDetailDto> {
  return springFetch<GroupDetailDto>('/fan/groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createGroupInvitation(
  groupId: string,
  payload: { expiresInHours: number; maxUses: number },
): Promise<CreatedGroupInvitationDto> {
  return springFetch<CreatedGroupInvitationDto>(`/fan/groups/${groupId}/invitations`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function revokeGroupInvitation(groupId: string, invitationId: string): Promise<void> {
  await springFetch<void>(`/fan/groups/${groupId}/invitations/${invitationId}/revoke`, {
    method: 'POST',
  });
}

export async function joinGroupByToken(inviteToken: string): Promise<GroupDetailDto> {
  return springFetch<GroupDetailDto>('/fan/groups/join', {
    method: 'POST',
    body: JSON.stringify({ inviteToken }),
  });
}

export async function leaveGroup(groupId: string): Promise<void> {
  await springFetch<void>(`/fan/groups/${groupId}/leave`, { method: 'POST' });
}

export async function updateSeatSharing(
  groupId: string,
  payload: { shareSeatLocation: boolean; ticketId?: string | null },
): Promise<GroupMemberDto> {
  return springFetch<GroupMemberDto>(`/fan/groups/${groupId}/seat-sharing`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateGroupMeetingPoint(
  groupId: string,
  payload: {
    meetingPointLabel: string;
    meetingPointZone?: string;
    meetingPointLocalX?: number | null;
    meetingPointLocalY?: number | null;
    meetingPointLocalZ?: number | null;
    meetingPointProvenance?: string;
  },
): Promise<GroupDetailDto> {
  return springFetch<GroupDetailDto>(`/fan/groups/${groupId}/meeting-point`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function postGroupUpdate(
  groupId: string,
  payload: { updateType?: string; message: string },
): Promise<GroupUpdateDto> {
  return springFetch<GroupUpdateDto>(`/fan/groups/${groupId}/updates`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- Notifications ---

export async function fetchFanNotifications(
  unreadOnly = false,
  page = 0,
  size = 20,
): Promise<NotificationPageDto> {
  return springFetch<NotificationPageDto>(
    `/fan/notifications?unreadOnly=${unreadOnly}&page=${page}&size=${size}`,
  );
}

export async function markNotificationRead(notificationId: string): Promise<FanNotificationDto> {
  return springFetch<FanNotificationDto>(`/fan/notifications/${notificationId}/read`, {
    method: 'POST',
  });
}

export async function markAllNotificationsRead(): Promise<{ updatedCount: number }> {
  return springFetch<{ updatedCount: number }>('/fan/notifications/read-all', { method: 'POST' });
}

export type FanStreamState = 'connecting' | 'connected' | 'reconnecting' | 'fallback';

/**
 * Per-user authenticated SSE subscriber for fan notifications with Authorization header,
 * FIFO event deduplication, and exponential backoff before polling fallback.
 */
export function subscribeFanNotifications(handlers: {
  onNotification: (n: FanNotificationDto) => void;
  onStateChange: (s: FanStreamState) => void;
}): { close: () => void } {
  let closed = false;
  let controller: AbortController | null = null;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const seen = new Set<string>();

  const scheduleReconnect = () => {
    if (closed) return;
    retry += 1;
    if (retry > 4) {
      handlers.onStateChange('fallback');
      return;
    }
    handlers.onStateChange('reconnecting');
    timer = setTimeout(() => void connect(), Math.min(15000, 1000 * 2 ** retry));
  };

  const connect = async () => {
    if (closed) return;
    handlers.onStateChange(retry === 0 ? 'connecting' : 'reconnecting');
    try {
      const token = await getFirebaseIdToken();
      if (!token || closed) {
        handlers.onStateChange('fallback');
        return;
      }
      controller = new AbortController();
      const res = await fetch(`${getSpringApiBaseUrl()}/fan/notifications/stream`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        scheduleReconnect();
        return;
      }
      retry = 0;
      handlers.onStateChange('connected');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const blocks = buf.split('\n\n');
        buf = blocks.pop() ?? '';
        for (const block of blocks) {
          const dataLines = block
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim());
          if (!dataLines.length) continue;
          try {
            const parsed = JSON.parse(dataLines.join('\n')) as FanNotificationDto;
            if (parsed.id && !seen.has(parsed.id)) {
              seen.add(parsed.id);
              if (seen.size > 300) {
                const oldest = seen.values().next().value;
                if (oldest) seen.delete(oldest);
              }
              handlers.onNotification(parsed);
            }
          } catch {
            // Skip non-notification connection frames
          }
        }
      }
      if (!closed) scheduleReconnect();
    } catch {
      if (!closed) scheduleReconnect();
    }
  };

  void connect();
  return {
    close: () => {
      closed = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
    },
  };
}
