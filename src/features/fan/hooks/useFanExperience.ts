import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addChecklistItem,
  createGroup,
  createGroupInvitation,
  discoverStadiumFacilities,
  fetchFanDashboard,
  fetchFanNotifications,
  fetchFanPreferences,
  fetchGroupDetail,
  fetchMyGroups,
  joinGroupByToken,
  leaveGroup,
  markAllNotificationsRead,
  markNotificationRead,
  postGroupUpdate,
  revokeGroupInvitation,
  subscribeFanNotifications,
  toggleChecklistItem,
  updateFanPreferences,
  updateGroupMeetingPoint,
  updateSeatSharing,
  upsertMatchdayPlan,
  type FanStreamState,
} from '../fanApi';

export const fanKeys = {
  all: ['fan'] as const,
  dashboard: (stadiumId: string | null) => ['fan', 'dashboard', stadiumId] as const,
  preferences: ['fan', 'preferences'] as const,
  groups: (stadiumId: string | null) => ['fan', 'groups', stadiumId] as const,
  groupDetail: (groupId: string | null) => ['fan', 'group', groupId] as const,
  facilities: (stadiumId: string | null, category: string, query: string, accessibleOnly: boolean) =>
    ['fan', 'facilities', stadiumId, category, query, accessibleOnly] as const,
  notifications: (unreadOnly: boolean) => ['fan', 'notifications', unreadOnly] as const,
};

export function useFanDashboard(stadiumId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: fanKeys.dashboard(stadiumId),
    queryFn: () => fetchFanDashboard(stadiumId),
    enabled,
    staleTime: 15_000,
  });
}

export function useFanPreferences(enabled: boolean) {
  return useQuery({
    queryKey: fanKeys.preferences,
    queryFn: fetchFanPreferences,
    enabled,
    staleTime: 30_000,
  });
}

export function useFanGroups(stadiumId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: fanKeys.groups(stadiumId),
    queryFn: () => fetchMyGroups(stadiumId),
    enabled,
  });
}

export function useFanGroupDetail(groupId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: fanKeys.groupDetail(groupId),
    queryFn: () => fetchGroupDetail(groupId!),
    enabled: Boolean(groupId && enabled),
  });
}

export function useStadiumFacilities(
  stadiumId: string | null,
  params: { category: string; query: string; accessibleOnly: boolean },
  enabled: boolean,
) {
  return useQuery({
    queryKey: fanKeys.facilities(stadiumId, params.category, params.query, params.accessibleOnly),
    queryFn: () => discoverStadiumFacilities(stadiumId!, params),
    enabled: Boolean(stadiumId && enabled),
  });
}

export function useFanNotifications(unreadOnly: boolean, enabled: boolean) {
  return useQuery({
    queryKey: fanKeys.notifications(unreadOnly),
    queryFn: () => fetchFanNotifications(unreadOnly, 0, 20),
    enabled,
    refetchInterval: 20_000, // Polling fallback when SSE is unavailable
  });
}

export function useFanNotificationStream(enabled: boolean) {
  const queryClient = useQueryClient();
  const [streamState, setStreamState] = useState<FanStreamState>('fallback');

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setStreamState('fallback');
      return;
    }
    const handle = subscribeFanNotifications({
      onStateChange: setStreamState,
      onNotification: () => {
        void queryClient.invalidateQueries({ queryKey: ['fan', 'notifications'] });
        void queryClient.invalidateQueries({ queryKey: ['fan', 'dashboard'] });
      },
    });
    return () => handle.close();
  }, [enabled, queryClient]);

  return { streamState };
}

export function useFanMutations() {
  const qc = useQueryClient();
  const invalidateAll = () => void qc.invalidateQueries({ queryKey: fanKeys.all });

  return {
    updatePreferences: useMutation({
      mutationFn: updateFanPreferences,
      onSuccess: invalidateAll,
    }),
    upsertPlan: useMutation({
      mutationFn: upsertMatchdayPlan,
      onSuccess: invalidateAll,
    }),
    toggleChecklist: useMutation({
      mutationFn: (a: { planId: string; itemId: string; completed: boolean }) =>
        toggleChecklistItem(a.planId, a.itemId, a.completed),
      onSuccess: invalidateAll,
    }),
    addChecklist: useMutation({
      mutationFn: (a: { planId: string; itemKey: string; label: string; category?: string }) =>
        addChecklistItem(a.planId, { itemKey: a.itemKey, label: a.label, category: a.category }),
      onSuccess: invalidateAll,
    }),
    createGroup: useMutation({ mutationFn: createGroup, onSuccess: invalidateAll }),
    createInvite: useMutation({
      mutationFn: (a: { groupId: string; expiresInHours: number; maxUses: number }) =>
        createGroupInvitation(a.groupId, { expiresInHours: a.expiresInHours, maxUses: a.maxUses }),
      onSuccess: invalidateAll,
    }),
    revokeInvite: useMutation({
      mutationFn: (a: { groupId: string; invitationId: string }) =>
        revokeGroupInvitation(a.groupId, a.invitationId),
      onSuccess: invalidateAll,
    }),
    joinGroup: useMutation({ mutationFn: joinGroupByToken, onSuccess: invalidateAll }),
    leaveGroup: useMutation({ mutationFn: leaveGroup, onSuccess: invalidateAll }),
    updateSeatSharing: useMutation({
      mutationFn: (a: { groupId: string; shareSeatLocation: boolean; ticketId?: string | null }) =>
        updateSeatSharing(a.groupId, {
          shareSeatLocation: a.shareSeatLocation,
          ticketId: a.ticketId,
        }),
      onSuccess: invalidateAll,
    }),
    updateMeetingPoint: useMutation({
      mutationFn: (a: {
        groupId: string;
        meetingPointLabel: string;
        meetingPointZone?: string;
        meetingPointLocalX?: number | null;
        meetingPointLocalY?: number | null;
        meetingPointLocalZ?: number | null;
        meetingPointProvenance?: string;
      }) => updateGroupMeetingPoint(a.groupId, a),
      onSuccess: invalidateAll,
    }),
    postGroupUpdate: useMutation({
      mutationFn: (a: { groupId: string; updateType?: string; message: string }) =>
        postGroupUpdate(a.groupId, { updateType: a.updateType, message: a.message }),
      onSuccess: invalidateAll,
    }),
    markNotificationRead: useMutation({
      mutationFn: markNotificationRead,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: ['fan', 'notifications'] });
        void qc.invalidateQueries({ queryKey: ['fan', 'dashboard'] });
      },
    }),
    markAllRead: useMutation({
      mutationFn: markAllNotificationsRead,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: ['fan', 'notifications'] });
        void qc.invalidateQueries({ queryKey: ['fan', 'dashboard'] });
      },
    }),
  };
}
