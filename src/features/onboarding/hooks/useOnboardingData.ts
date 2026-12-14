import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { venueKeys } from '@/features/venues/venueKeys';
import {
  checkTicketingProviderHealth,
  fetchOnboardingPackageReview,
  fetchOperatorBookingReadiness,
  fetchOperatorOfficialSeats,
  fetchPublicBookingReadiness,
  fetchPublishedOfficialSeats,
  fetchTicketingProviderStatuses,
  listStadiumOnboardingPackages,
  previewExternalSpatialImport,
  previewOnboardingPackage,
  publishOnboardingPackage,
  recordOnboardingPackageReview,
  rejectOnboardingPackage,
  submitExternalSpatialImport,
  submitOnboardingPackage,
  verifyOnboardingPackage,
  withdrawOnboardingPackage,
} from '../api/onboardingApi';
import type {
  CreateOnboardingPackageCommand,
  ExternalImportUploadInput,
  RecordOnboardingReviewCommand,
} from '../types/onboarding';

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

export function useOnboardingPackageReview(
  packageId: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const cleanId = packageId?.trim() ?? '';
  return useQuery({
    queryKey: venueKeys.onboardingPackageReview(cleanId),
    queryFn: () => fetchOnboardingPackageReview(cleanId),
    enabled: Boolean(cleanId) && (options?.enabled ?? true),
    retry: false,
  });
}

export function useRecordOnboardingReviewMutation(
  stadiumId: string | null | undefined,
  packageId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const cleanStadiumId = stadiumId?.trim() ?? '';
  const cleanPkgId = packageId?.trim() ?? '';
  return useMutation({
    mutationFn: (command: RecordOnboardingReviewCommand) => {
      if (!cleanPkgId) {
        return Promise.reject(new Error('packageId is required'));
      }
      return recordOnboardingPackageReview(cleanPkgId, command);
    },
    onSuccess: async () => {
      await Promise.all([
        cleanPkgId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackageReview(cleanPkgId) })
          : Promise.resolve(),
        cleanStadiumId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackages(cleanStadiumId) })
          : Promise.resolve(),
      ]);
    },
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
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackageReview(created.id) }),
        cleanId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackages(cleanId) })
          : Promise.resolve(),
        cleanId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.stadium(cleanId) })
          : Promise.resolve(),
      ]);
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
    onSuccess: async (_data, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackageReview(vars.packageId) }),
        cleanId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackages(cleanId) })
          : Promise.resolve(),
        cleanId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.stadium(cleanId) })
          : Promise.resolve(),
      ]);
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

export function usePreviewExternalImportMutation() {
  return useMutation({
    mutationFn: (input: ExternalImportUploadInput) => previewExternalSpatialImport(input),
  });
}

export function useSubmitExternalImportMutation(stadiumId: string | null | undefined) {
  const queryClient = useQueryClient();
  const cleanId = stadiumId?.trim() ?? '';
  return useMutation({
    mutationFn: (input: ExternalImportUploadInput) => submitExternalSpatialImport(input),
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackageReview(created.id) }),
        cleanId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.onboardingPackages(cleanId) })
          : Promise.resolve(),
        cleanId
          ? queryClient.invalidateQueries({ queryKey: venueKeys.stadium(cleanId) })
          : Promise.resolve(),
      ]);
    },
  });
}
