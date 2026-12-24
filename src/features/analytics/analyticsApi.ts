import { getSpringApiBaseUrl, springFetch } from '@/shared/lib/api';
import { getFirebaseIdToken } from '@/shared/lib/firebase';
import type {
  AnalyticsFilterParams,
  CrowdForecastDto,
  PredictiveEvaluationResultDto,
  RecommendationDto,
  RecommendationStatus,
  StadiumIntelligenceDashboardDto,
  ThresholdConfigDto,
} from './analyticsTypes';

function buildQuery(params?: AnalyticsFilterParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  if (params.matchId) search.set('matchId', params.matchId);
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.zoneCode) search.set('zoneCode', params.zoneCode);
  if (params.dataOrigin) search.set('dataOrigin', params.dataOrigin);
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchAnalyticsDashboard(
  stadiumId: string,
  filter?: AnalyticsFilterParams,
): Promise<StadiumIntelligenceDashboardDto> {
  return springFetch<StadiumIntelligenceDashboardDto>(
    `/analytics/stadiums/${stadiumId}/dashboard${buildQuery(filter)}`,
  );
}

export async function generateForecasts(
  stadiumId: string,
  matchId?: string,
  zoneCode?: string,
): Promise<CrowdForecastDto[]> {
  const qs = buildQuery({ matchId, zoneCode });
  return springFetch<CrowdForecastDto[]>(
    `/analytics/stadiums/${stadiumId}/forecasts/generate${qs}`,
    { method: 'POST' },
  );
}

export async function evaluatePredictiveAlerts(
  stadiumId: string,
  matchId?: string,
): Promise<PredictiveEvaluationResultDto> {
  const qs = buildQuery({ matchId });
  return springFetch<PredictiveEvaluationResultDto>(
    `/analytics/stadiums/${stadiumId}/predictive-alerts/evaluate${qs}`,
    { method: 'POST' },
  );
}

export async function generateRecommendations(
  stadiumId: string,
  matchId?: string,
): Promise<RecommendationDto[]> {
  const qs = buildQuery({ matchId });
  return springFetch<RecommendationDto[]>(
    `/analytics/stadiums/${stadiumId}/recommendations/generate${qs}`,
    { method: 'POST' },
  );
}

export async function decideRecommendation(
  stadiumId: string,
  recommendationId: string,
  status: RecommendationStatus,
): Promise<RecommendationDto> {
  return springFetch<RecommendationDto>(
    `/analytics/stadiums/${stadiumId}/recommendations/${recommendationId}/decision`,
    { method: 'POST', body: JSON.stringify({ status }) },
  );
}

export async function upsertAnalyticsThreshold(
  stadiumId: string,
  payload: {
    metricKey: string;
    warningThreshold: number;
    criticalThreshold: number;
    cooldownMinutes: number;
    enabled: boolean;
  },
): Promise<ThresholdConfigDto> {
  return springFetch<ThresholdConfigDto>(`/analytics/stadiums/${stadiumId}/thresholds`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function downloadAnalyticsCsv(
  stadiumId: string,
  filter?: AnalyticsFilterParams,
): Promise<string> {
  const token = await getFirebaseIdToken();
  const res = await fetch(
    `${getSpringApiBaseUrl()}/analytics/stadiums/${stadiumId}/export${buildQuery(filter)}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
  );
  if (!res.ok) {
    throw new Error(`Export failed (HTTP ${res.status})`);
  }
  return res.text();
}
