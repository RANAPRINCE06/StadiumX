import { springFetch } from '@/shared/lib/api';

export type BackendMatchStatus =
  | 'UPCOMING'
  | 'LIVE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'POSTPONED';

export interface MatchSummaryDto {
  id: string;
  matchCode: string;
  title: string;
  competition: string | null;
  homeTeam: string;
  awayTeam: string;
  matchStatus: BackendMatchStatus | string;
  scheduledStartAt: string;
  gatesOpenAt: string | null;
  scheduledEndAt: string | null;
  stadiumId: string;
  stadiumCode: string;
  venueName: string;
  provenanceStatus: string;
  liveDataAvailable: boolean;
  scoreSummary: string | null;
  matchdayNotes: string | null;
  createdAt: string;
}

export interface MatchAnnouncementDto {
  id: string;
  matchId: string;
  stadiumId: string;
  title: string;
  message: string;
  severity: 'INFO' | 'ADVISORY' | 'WARNING' | 'URGENT' | string;
  active: boolean;
  publishedBy: string | null;
  createdAt: string;
}

export interface MatchDetailDto {
  match: MatchSummaryDto;
  city: string;
  country: string;
  stadiumCapacity: number | null;
  hasVerifiedSpatialMappings: boolean;
  verifiedSectionsCount: number;
  verifiedGatesCount: number;
  verifiedOfficialSeatsCount: number;
  spatialNotice: string;
  announcements: MatchAnnouncementDto[];
}

export interface MatchSearchParams {
  query?: string;
  team?: string;
  stadiumId?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateMatchPayload {
  matchCode: string;
  title: string;
  competition?: string | null;
  homeTeam: string;
  awayTeam: string;
  matchStatus?: BackendMatchStatus;
  scheduledStartAt: string;
  gatesOpenAt?: string | null;
  scheduledEndAt?: string | null;
  stadiumId: string;
  provenanceStatus?: string;
  liveDataAvailable?: boolean;
  scoreSummary?: string | null;
  matchdayNotes?: string | null;
}

export interface CreateMatchAnnouncementPayload {
  title: string;
  message: string;
  severity?: 'INFO' | 'ADVISORY' | 'WARNING' | 'URGENT';
}

export async function fetchMatches(
  params: MatchSearchParams = {},
): Promise<MatchSummaryDto[]> {
  const qs = new URLSearchParams();
  if (params.query?.trim()) qs.set('query', params.query.trim());
  if (params.team?.trim()) qs.set('team', params.team.trim());
  if (params.stadiumId?.trim()) qs.set('stadiumId', params.stadiumId.trim());
  if (params.status?.trim()) qs.set('status', params.status.trim());
  if (params.dateFrom?.trim()) qs.set('dateFrom', params.dateFrom.trim());
  if (params.dateTo?.trim()) qs.set('dateTo', params.dateTo.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return springFetch<MatchSummaryDto[]>(`/matches${suffix}`, { method: 'GET' });
}

export async function fetchMatchDetail(matchId: string): Promise<MatchDetailDto> {
  return springFetch<MatchDetailDto>(`/matches/${encodeURIComponent(matchId.trim())}`, {
    method: 'GET',
  });
}

export async function createStaffMatch(
  payload: CreateMatchPayload,
): Promise<MatchSummaryDto> {
  return springFetch<MatchSummaryDto>('/staff/matches', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function publishMatchAnnouncement(
  matchId: string,
  payload: CreateMatchAnnouncementPayload,
): Promise<MatchAnnouncementDto> {
  return springFetch<MatchAnnouncementDto>(
    `/staff/matches/${encodeURIComponent(matchId.trim())}/announcements`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
