import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetryVenueQuery, venueKeys } from '@/features/venues/hooks/useVenueExplorer';
import {
  createStaffMatch,
  fetchMatchDetail,
  fetchMatches,
  publishMatchAnnouncement,
  type CreateMatchAnnouncementPayload,
  type CreateMatchPayload,
  type MatchDetailDto,
  type MatchSearchParams,
  type MatchSummaryDto,
} from '../matchApi';

export function useMatches(
  params: MatchSearchParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery<MatchSummaryDto[]>({
    queryKey: venueKeys.matches(params),
    queryFn: () => fetchMatches(params),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetryVenueQuery,
  });
}

export function useMatchDetail(
  matchId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const cleanId = matchId?.trim() ?? '';
  return useQuery<MatchDetailDto>({
    queryKey: venueKeys.matchDetail(cleanId),
    queryFn: () => fetchMatchDetail(cleanId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    staleTime: 60_000,
    retry: shouldRetryVenueQuery,
  });
}

export function useCreateStaffMatchMutation() {
  const queryClient = useQueryClient();
  return useMutation<MatchSummaryDto, Error, CreateMatchPayload>({
    mutationFn: createStaffMatch,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
  });
}

export function usePublishAnnouncementMutation(matchId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateMatchAnnouncementPayload) => {
      if (!matchId) {
        throw new Error('matchId is required to publish announcement');
      }
      return publishMatchAnnouncement(matchId, payload);
    },
    onSuccess: () => {
      if (matchId) {
        void queryClient.invalidateQueries({
          queryKey: venueKeys.matchDetail(matchId),
        });
      }
    },
  });
}
