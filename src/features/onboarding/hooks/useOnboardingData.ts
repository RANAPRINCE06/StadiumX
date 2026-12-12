import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { venueKeys } from '@/features/venues/venueKeys';
import {
  checkTicketingProviderHealth,
  fetchOperatorBookingReadiness,
  fetchOperatorOfficialSeats,
  fetchPublicBookingReadiness,
  fetchPublishedOfficialSeats,
  fetchTicketingProviderStatuses,
  listStadiumOnboardingPackages,
  previewOnboardingPackage,
  publishOnboardingPackage,
  rejectOnboardingPackage,
  submitOnboardingPackage,
  verifyOnboardingPackage,
  withdrawOnboardingPackage,
} from '../api/onboardingApi';
import type { CreateOnboardingPackageCommand } from '../types/onboarding';

export function usePublicBookingReadiness(
  stadiumId: string | null | undefined,
  eventId?: string | null,
  options?: { enabled?: boolean },
) {
  const cleanId = stadiumId?.trim() ?? '';
  return useQuery({
    queryKey: venueKeys.bookingReadiness(cleanId, 'public', eventId),
    queryFn: () => fetchPublicBookingReadiness(cleanId, eventId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    retry: false,
    staleTime: 60_000,
  });
}

export function useOperatorBookingReadiness(
  stadiumId: string | null | undefined,
  eventId?: string | null,
  options?: { enabled?: boolean },
) {
  const cleanId = stadiumId?.trim() ?? '';
  return useQuery({
    queryKey: venueKeys.bookingReadiness(cleanId, 'operator', eventId),
    queryFn: () => fetchOperatorBookingReadiness(cleanId, eventId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    retry: false,
  });
}

export function usePublishedOfficialSeats(
  stadiumId: string | null | undefined,
  eventId?: string | null,
  options?: { enabled?: boolean },
) {
  const cleanId = stadiumId?.trim() ?? '';
  return useQuery({
    queryKey: venueKeys.officialSeats(cleanId, 'public', eventId),
    queryFn: () => fetchPublishedOfficialSeats(cleanId, eventId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    retry: false,
  });
}

export function useOperatorOfficialSeats(
  stadiumId: string | null | undefined,
  eventId?: string | null,
  options?: { enabled?: boolean },
) {
  const cleanId = stadiumId?.trim() ?? '';
  return useQuery({
    queryKey: venueKeys.officialSeats(cleanId, 'operator', eventId),
    queryFn: () => fetchOperatorOfficialSeats(cleanId, eventId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    retry: false,
  });
}

export function useTicketingProviderStatuses(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: venueKeys.ticketingProviders(),
    queryFn: fetchTicketingProviderStatuses,
    enabled: options?.enabled ?? true,
    retry: false,
  });
}

export function useOnboardingPackages(
  stadiumId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const cleanId = stadiumId?.trim() ?? '';
  return useQuery({
    queryKey: venueKeys.onboardingPackages(cleanId),
    queryFn: () => listStadiumOnboardingPackages(cleanId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    retry: false,
  });
}

export function usePreviewOnboardingMutation() {
  return useMutation({
    mutationFn: (command: CreateOnboardingPackageCommand) => previewOnboardingPackage(command),
  });
}

export function useSubmitOnboardingMutation(stadiumId: string | null | undefined) {
  const queryClient = useQueryClient();
  const cleanId = stadiumId?.trim() ?? '';
  return useMutation({
    mutationFn: (command: CreateOnboardingPackageCommand) => submitOnboardingPackage(command),
    onSuccess: async () => {
      if (cleanId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackages(cleanId) }),
          queryClient.invalidateQueries({ queryKey: venueKeys.stadium(cleanId) }),
        ]);
      }
    },
  });
}

export function useOnboardingDecisionMutation(stadiumId: string | null | undefined) {
  const queryClient = useQueryClient();
  const cleanId = stadiumId?.trim() ?? '';
  return useMutation({
    mutationFn: async (params: {
      packageId: string;
      action: 'verify' | 'publish' | 'reject' | 'withdraw';
      reason?: string;
    }) => {
      switch (params.action) {
        case 'verify':
          return verifyOnboardingPackage(params.packageId, params.reason);
        case 'publish':
          return publishOnboardingPackage(params.packageId, params.reason);
        case 'reject':
          return rejectOnboardingPackage(params.packageId, params.reason ?? 'Rejected by admin');
        case 'withdraw':
          return withdrawOnboardingPackage(params.packageId, params.reason ?? 'Withdrawn by admin');
      }
    },
    onSuccess: async () => {
      if (cleanId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackages(cleanId) }),
          queryClient.invalidateQueries({ queryKey: venueKeys.stadium(cleanId) }),
        ]);
      }
    },
  });
}

export function useCheckProviderHealthMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { providerCode: string; stadiumId?: string | null; eventId?: string | null }) =>
      checkTicketingProviderHealth(params.providerCode, params.stadiumId, params.eventId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: venueKeys.ticketingProviders() });
    },
  });
}
