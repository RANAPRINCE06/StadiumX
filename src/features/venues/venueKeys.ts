import type { FacilityType } from '@/shared/types/navigation';
import type { VenueProvenanceScope } from '@/shared/types/venue';

export const venueKeys = {
  all: ['venues'] as const,
  stadiums: () => [...venueKeys.all, 'stadiums'] as const,
  stadiumByCode: (code: string) =>
    [...venueKeys.all, 'stadium', 'code', code] as const,
  stadium: (stadiumId: string) =>
    [...venueKeys.all, 'stadium', stadiumId] as const,
  detail: (stadiumId: string) =>
    [...venueKeys.stadium(stadiumId), 'detail'] as const,
  levels: (stadiumId: string) =>
    [...venueKeys.stadium(stadiumId), 'levels'] as const,
  gates: (stadiumId: string, scope: VenueProvenanceScope = 'verified') =>
    [...venueKeys.stadium(stadiumId), 'gates', scope] as const,
  sections: (stadiumId: string, scope: VenueProvenanceScope = 'verified') =>
    [...venueKeys.stadium(stadiumId), 'sections', scope] as const,
  facilities: (
    stadiumId: string,
    facilityType?: FacilityType | string,
    scope: VenueProvenanceScope = 'verified',
  ) =>
    facilityType && facilityType.trim().length > 0
      ? ([
          ...venueKeys.stadium(stadiumId),
          'facilities',
          scope,
          facilityType.trim().toUpperCase(),
        ] as const)
      : ([...venueKeys.stadium(stadiumId), 'facilities', scope] as const),
  coordinateReference: (
    stadiumId: string,
    scope: VenueProvenanceScope = 'verified',
  ) => [...venueKeys.stadium(stadiumId), 'coordinate-reference', scope] as const,
  nearbyGates: (
    stadiumId: string,
    longitude: number,
    latitude: number,
    radiusMeters?: number,
    scope: VenueProvenanceScope = 'verified',
  ) =>
    [
      ...venueKeys.stadium(stadiumId),
      'spatial',
      'nearby-gates',
      scope,
      longitude,
      latitude,
      radiusMeters ?? 'default',
    ] as const,
  nearbyFacilities: (
    stadiumId: string,
    longitude: number,
    latitude: number,
    radiusMeters?: number,
    facilityType?: FacilityType | string,
    scope: VenueProvenanceScope = 'verified',
  ) =>
    [
      ...venueKeys.stadium(stadiumId),
      'spatial',
      'nearby-facilities',
      scope,
      longitude,
      latitude,
      radiusMeters ?? 'default',
      facilityType && facilityType.trim().length > 0
        ? facilityType.trim().toUpperCase()
        : 'ALL',
    ] as const,
  transformCoordinates: (
    stadiumId: string,
    longitude: number,
    latitude: number,
  ) =>
    [
      ...venueKeys.stadium(stadiumId),
      'spatial',
      'transform',
      longitude,
      latitude,
    ] as const,
  model3DRoot: (stadiumId: string) =>
    [...venueKeys.stadium(stadiumId), '3d-model'] as const,
  published3DModel: (stadiumId: string, levelId?: string | null) =>
    levelId && levelId.trim().length > 0
      ? ([...venueKeys.stadium(stadiumId), '3d-model', 'published', 'level', levelId.trim()] as const)
      : ([...venueKeys.stadium(stadiumId), '3d-model', 'published'] as const),
  published3DModelVersion: (stadiumId: string, version: string) =>
    [...venueKeys.stadium(stadiumId), '3d-model', 'published', 'version', version.trim()] as const,
  model3DHistory: (stadiumId: string) =>
    [...venueKeys.stadium(stadiumId), '3d-model', 'history'] as const,
  model3DDetail: (stadiumId: string, modelId: string) =>
    [...venueKeys.stadium(stadiumId), '3d-model', 'detail', modelId.trim()] as const,
  onboardingPackages: (stadiumId: string) =>
    [...venueKeys.stadium(stadiumId), 'onboarding', 'packages'] as const,
  onboardingPackage: (packageId: string) =>
    ['venues', 'onboarding', 'package', packageId] as const,
  onboardingPackageReview: (packageId: string) =>
    ['venues', 'onboarding', 'package', packageId, 'review'] as const,
  bookingReadiness: (stadiumId: string, scope: 'public' | 'operator' = 'public', eventId?: string | null) =>
    [...venueKeys.stadium(stadiumId), 'ticketing', 'readiness', scope, eventId ?? 'all'] as const,
  officialSeats: (stadiumId: string, scope: 'public' | 'operator' = 'public', eventId?: string | null) =>
    [...venueKeys.stadium(stadiumId), 'ticketing', 'seats', scope, eventId ?? 'all'] as const,
  ticketingProviders: () =>
    ['venues', 'ticketing', 'providers'] as const,
  walletRoot: () =>
    ['venues', 'ticketing', 'wallet'] as const,
  walletTickets: (params?: {
    status?: string | null;
    stadiumId?: string | null;
    page?: number;
    size?: number;
  }) =>
    [
      'venues',
      'ticketing',
      'wallet',
      'tickets',
      params?.status ?? 'ALL',
      params?.stadiumId ?? 'ALL',
      params?.page ?? 0,
      params?.size ?? 20,
    ] as const,
  walletTicketDetail: (ticketId: string) =>
    ['venues', 'ticketing', 'wallet', 'ticket', ticketId] as const,
  checkoutStatus: (checkoutId: string) =>
    ['venues', 'ticketing', 'checkout', checkoutId] as const,
  spatialMappings: (
    stadiumId: string,
    scope: VenueProvenanceScope = 'verified',
    sectionCode?: string | null,
  ) =>
    [
      ...venueKeys.stadium(stadiumId),
      'spatial-mappings',
      scope,
      sectionCode && sectionCode.trim().length > 0 ? sectionCode.trim().toUpperCase() : 'ALL',
    ] as const,
  matches: (filters?: {
    query?: string;
    team?: string;
    stadiumId?: string;
    status?: string;
  }) =>
    [
      'matches',
      filters?.query?.trim() ?? '',
      filters?.team?.trim() ?? '',
      filters?.stadiumId?.trim() ?? '',
      filters?.status?.trim() ?? '',
    ] as const,
  matchDetail: (matchId: string) => ['matches', 'detail', matchId] as const,
  ticketMatchdayContext: (ticketId: string) =>
    ['venues', 'ticketing', 'wallet', 'ticket', ticketId, 'matchday-context'] as const,
  ticketValidationHistory: (ticketId: string) =>
    ['venues', 'ticketing', 'wallet', 'ticket', ticketId, 'validation-history'] as const,
  ticketQrCredential: (ticketId: string) =>
    ['venues', 'ticketing', 'wallet', 'ticket', ticketId, 'qr-credential'] as const,
  paymentConfig: () => ['venues', 'ticketing', 'payment-config'] as const,
  checkoutQuote: (stadiumId: string, eventId: string, seatIds: string[]) =>
    ['venues', 'ticketing', 'quote', stadiumId, eventId, ...seatIds] as const,
  gateValidationHistory: () => ['venues', 'ticketing', 'gate', 'validation-history'] as const,
};
