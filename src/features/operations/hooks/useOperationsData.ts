import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  activateEmergency,
  assignIncident,
  createOperationalTask,
  fetchOperationsOverview,
  reportIncident,
  resolveEmergency,
  simulateCrowdFlow,
  subscribeOperationsStream,
  transitionAlertStatus,
  transitionIncidentStatus,
  updateGateOperationalStatus,
  updateOperationalTaskStatus,
  upsertZoneCapacity,
  type StreamConnectionState,
} from '../operationsApi';
import type {
  EmergencyStatus,
  IncidentCategory,
  IncidentLifecycleStatus,
  IncidentSeverity,
  OperationalGateState,
  OperationalTaskStatus,
  OperationsRealtimeEvent,
} from '../operationsTypes';

export const operationsKeys = {
  all: ['operations'] as const,
  overview: (stadiumId: string | null) => ['operations', 'overview', stadiumId] as const,
};

export function useOperationsOverview(stadiumId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: operationsKeys.overview(stadiumId),
    queryFn: () => fetchOperationsOverview(stadiumId!),
    enabled: Boolean(stadiumId && enabled),
    staleTime: 10_000,
    refetchInterval: 20_000, // Polling fallback ensures continuity when SSE is unavailable
  });
}

export function useOperationsStream(stadiumId: string | null, enabled: boolean) {
  const queryClient = useQueryClient();
  const [streamState, setStreamState] = useState<StreamConnectionState>('fallback');
  const [lastEvent, setLastEvent] = useState<OperationsRealtimeEvent | null>(null);

  useEffect(() => {
    if (!stadiumId || !enabled || typeof window === 'undefined') {
      setStreamState('fallback');
      return;
    }

    const handle = subscribeOperationsStream(stadiumId, {
      onStateChange: setStreamState,
      onEvent: (event) => {
        setLastEvent(event);
        void queryClient.invalidateQueries({ queryKey: operationsKeys.overview(stadiumId) });
      },
    });

    return () => {
      handle.close();
    };
  }, [stadiumId, enabled, queryClient]);

  return { streamState, lastEvent };
}

export function useOperationsMutations(stadiumId: string | null) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    if (stadiumId) {
      void queryClient.invalidateQueries({ queryKey: operationsKeys.overview(stadiumId) });
    }
  };

  return {
    simulateCrowd: useMutation({
      mutationFn: (scenario: string) => simulateCrowdFlow(stadiumId!, scenario),
      onSuccess: invalidate,
    }),
    upsertZone: useMutation({
      mutationFn: (payload: {
        zoneCode: string;
        zoneName: string;
        maxCapacity: number;
        restricted: boolean;
        restrictionReason?: string | null;
      }) => upsertZoneCapacity(stadiumId!, payload),
      onSuccess: invalidate,
    }),
    updateGate: useMutation({
      mutationFn: (payload: {
        gateCode: string;
        operationalStatus: OperationalGateState;
        reason?: string | null;
        queueCount?: number;
      }) => updateGateOperationalStatus(stadiumId!, payload),
      onSuccess: invalidate,
    }),
    reportIncident: useMutation({
      mutationFn: (payload: {
        category: IncidentCategory;
        severity: IncidentSeverity;
        title: string;
        description?: string;
        zoneCode?: string;
        gateCode?: string;
      }) => reportIncident(stadiumId!, payload),
      onSuccess: invalidate,
    }),
    assignIncident: useMutation({
      mutationFn: (args: { incidentId: string; assigneeUid: string; notes?: string }) =>
        assignIncident(stadiumId!, args.incidentId, {
          assigneeUid: args.assigneeUid,
          notes: args.notes,
        }),
      onSuccess: invalidate,
    }),
    transitionIncident: useMutation({
      mutationFn: (args: {
        incidentId: string;
        status: IncidentLifecycleStatus;
        resolutionNotes?: string;
      }) => transitionIncidentStatus(stadiumId!, args.incidentId, args.status, args.resolutionNotes),
      onSuccess: invalidate,
    }),
    activateEmergency: useMutation({
      mutationFn: (payload: {
        emergencyType: string;
        title: string;
        simulation: boolean;
        affectedZones: string[];
        restrictedZones: string[];
      }) => activateEmergency(stadiumId!, payload),
      onSuccess: invalidate,
    }),
    resolveEmergency: useMutation({
      mutationFn: (args: { emergencyId: string; status: EmergencyStatus; note?: string }) =>
        resolveEmergency(stadiumId!, args.emergencyId, args.status, args.note),
      onSuccess: invalidate,
    }),
    createTask: useMutation({
      mutationFn: (payload: {
        title: string;
        zoneCode?: string;
        gateCode?: string;
        assigneeUid?: string;
        priority?: IncidentSeverity;
      }) => createOperationalTask(stadiumId!, payload),
      onSuccess: invalidate,
    }),
    updateTask: useMutation({
      mutationFn: (args: { taskId: string; status: OperationalTaskStatus }) =>
        updateOperationalTaskStatus(stadiumId!, args.taskId, args.status),
      onSuccess: invalidate,
    }),
    acknowledgeAlert: useMutation({
      mutationFn: (alertId: string) => transitionAlertStatus(stadiumId!, alertId, 'acknowledge'),
      onSuccess: invalidate,
    }),
    resolveAlert: useMutation({
      mutationFn: (alertId: string) => transitionAlertStatus(stadiumId!, alertId, 'resolve'),
      onSuccess: invalidate,
    }),
  };
}
