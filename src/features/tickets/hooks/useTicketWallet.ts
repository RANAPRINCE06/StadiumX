import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetryVenueQuery, venueKeys } from '@/features/venues/hooks/useVenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';
import {
  fetchMyWalletTicketById,
  fetchMyWalletTickets,
  type CustomerTicketDto,
  type CustomerTicketPageDto,
  type FetchWalletTicketsParams,
} from '../ticketWalletApi';

export function useMyTicketWallet(
  params: FetchWalletTicketsParams = {},
  options?: { enabled?: boolean },
) {
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const isAuthenticated = backendSyncStatus === 'authenticated';

  return useQuery<CustomerTicketPageDto>({
    queryKey: venueKeys.walletTickets(params),
    queryFn: () => fetchMyWalletTickets(params),
    enabled: isAuthenticated && (options?.enabled ?? true),
    retry: shouldRetryVenueQuery,
    staleTime: 60_000,
  });
}

export function useMyWalletTicketDetail(
  ticketId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const cleanId = ticketId?.trim() ?? '';

  return useQuery<CustomerTicketDto>({
    queryKey: venueKeys.walletTicketDetail(cleanId),
    queryFn: () => fetchMyWalletTicketById(cleanId),
    enabled:
      backendSyncStatus === 'authenticated' &&
      Boolean(cleanId) &&
      (options?.enabled ?? true),
    retry: shouldRetryVenueQuery,
    staleTime: 60_000,
  });
}

export function useInvalidateTicketWallet() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: venueKeys.walletRoot() });
  }, [queryClient]);
}
