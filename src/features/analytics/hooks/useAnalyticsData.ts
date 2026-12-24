import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  decideRecommendation,
  evaluatePredictiveAlerts,
  fetchAnalyticsDashboard,
  generateForecasts,
  generateRecommendations,
  upsertAnalyticsThreshold,
} from '../analyticsApi';
import type { AnalyticsFilterParams, RecommendationStatus } from '../analyticsTypes';

export const analyticsKeys = {
  all: ['analytics'] as const,
  dashboard: (stadiumId: string | null, filter?: AnalyticsFilterParams) =>
    ['analytics', 'dashboard', stadiumId, filter ?? {}] as const,
};

export function useAnalyticsDashboard(
  stadiumId: string | null,
  filter: AnalyticsFilterParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: analyticsKeys.dashboard(stadiumId, filter),
    queryFn: () => fetchAnalyticsDashboard(stadiumId!, filter),
    enabled: Boolean(stadiumId && enabled),
    staleTime: 15_000,
  });
}

export function useAnalyticsMutations(stadiumId: string | null) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: analyticsKeys.all });
  };

  return {
    generateForecasts: useMutation({
      mutationFn: (args?: { matchId?: string; zoneCode?: string }) =>
        generateForecasts(stadiumId!, args?.matchId, args?.zoneCode),
      onSuccess: invalidate,
    }),
    evaluateAlerts: useMutation({
      mutationFn: (matchId?: string) => evaluatePredictiveAlerts(stadiumId!, matchId),
      onSuccess: invalidate,
    }),
    generateRecommendations: useMutation({
      mutationFn: (matchId?: string) => generateRecommendations(stadiumId!, matchId),
      onSuccess: invalidate,
    }),
    decideRecommendation: useMutation({
      mutationFn: (args: { id: string; status: RecommendationStatus }) =>
        decideRecommendation(stadiumId!, args.id, args.status),
      onSuccess: invalidate,
    }),
    upsertThreshold: useMutation({
      mutationFn: (payload: {
        metricKey: string;
        warningThreshold: number;
        criticalThreshold: number;
        cooldownMinutes: number;
        enabled: boolean;
      }) => upsertAnalyticsThreshold(stadiumId!, payload),
      onSuccess: invalidate,
    }),
  };
}
