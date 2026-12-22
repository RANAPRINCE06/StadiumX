import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetryVenueQuery, venueKeys } from '@/features/venues/hooks/useVenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';
import {
  fetchCheckoutStatus,
  fetchMyWalletTicketById,
  fetchMyWalletTickets,
  fetchTicketMatchdayContext,
  fetchTicketValidationHistory,
  initiateBackendCheckout,
  isCheckoutConfirmedAndIssued,
  linkMatchTicket,
  reconcileBackendCheckout,
  type CheckoutStatusDto,
  type CustomerTicketDto,
  type CustomerTicketPageDto,
  type FetchWalletTicketsParams,
  type InitiateCheckoutPayload,
  type LinkTicketPayload,
  type TicketMatchdayResolutionDto,
  type TicketValidationAuditDto,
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

export function useCheckoutStatus(
  checkoutId: string | null | undefined,
  options?: { enabled?: boolean; refetchIntervalMs?: number | false },
) {
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const cleanId = checkoutId?.trim() ?? '';

  return useQuery<CheckoutStatusDto>({
    queryKey: venueKeys.checkoutStatus(cleanId),
    queryFn: () => fetchCheckoutStatus(cleanId),
    enabled:
      backendSyncStatus === 'authenticated' &&
      Boolean(cleanId) &&
      (options?.enabled ?? true),
    retry: shouldRetryVenueQuery,
    refetchInterval: options?.refetchIntervalMs ?? false,
  });
}

export function useInitiateCheckout() {
  const queryClient = useQueryClient();
  return useMutation<CheckoutStatusDto, Error, InitiateCheckoutPayload>({
    mutationFn: initiateBackendCheckout,
    onSuccess: (data) => {
      queryClient.setQueryData(venueKeys.checkoutStatus(data.checkoutId), data);
      if (isCheckoutConfirmedAndIssued(data)) {
        void queryClient.invalidateQueries({ queryKey: venueKeys.walletRoot() });
      }
    },
  });
}

export function useReconcileCheckout() {
  const queryClient = useQueryClient();
  return useMutation<CheckoutStatusDto, Error, string>({
    mutationFn: reconcileBackendCheckout,
    onSuccess: (data) => {
      queryClient.setQueryData(venueKeys.checkoutStatus(data.checkoutId), data);
      if (isCheckoutConfirmedAndIssued(data)) {
        void queryClient.invalidateQueries({ queryKey: venueKeys.walletRoot() });
      }
    },
  });
}

export function useLinkMatchTicketMutation() {
  const queryClient = useQueryClient();
  return useMutation<CustomerTicketDto, Error, LinkTicketPayload>({
    mutationFn: linkMatchTicket,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: venueKeys.walletRoot() });
    },
  });
}

export function useTicketMatchdayContext(
  ticketId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const cleanId = ticketId?.trim() ?? '';

  return useQuery<TicketMatchdayResolutionDto>({
    queryKey: venueKeys.ticketMatchdayContext(cleanId),
    queryFn: () => fetchTicketMatchdayContext(cleanId),
    enabled:
      backendSyncStatus === 'authenticated' &&
      Boolean(cleanId) &&
      (options?.enabled ?? true),
    retry: shouldRetryVenueQuery,
    staleTime: 60_000,
  });
}

export function useTicketValidationHistory(
  ticketId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const cleanId = ticketId?.trim() ?? '';

  return useQuery<TicketValidationAuditDto[]>({
    queryKey: venueKeys.ticketValidationHistory(cleanId),
    queryFn: () => fetchTicketValidationHistory(cleanId),
    enabled:
      backendSyncStatus === 'authenticated' &&
      Boolean(cleanId) &&
      (options?.enabled ?? true),
    retry: shouldRetryVenueQuery,
    staleTime: 30_000,
  });
}
