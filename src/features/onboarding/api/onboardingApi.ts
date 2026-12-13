import { springFetch } from '@/shared/lib/api';
import type {
  CreateOnboardingPackageCommand,
  OfficialSeatInventoryDto,
  OnboardingPackageDto,
  OnboardingPackageReviewDetailDto,
  OnboardingValidationReportDto,
  RecordOnboardingReviewCommand,
  StadiumBookingReadinessDto,
  TicketingProviderStatusDto,
} from '../types/onboarding';

function withEventQuery(basePath: string, eventId?: string | null): string {
  if (!eventId || eventId.trim().length === 0) {
    return basePath;
  }
  const params = new URLSearchParams({ eventId: eventId.trim() });
  return `${basePath}?${params.toString()}`;
}

export async function fetchPublicBookingReadiness(
  stadiumId: string,
  eventId?: string | null,
): Promise<StadiumBookingReadinessDto> {
  return springFetch<StadiumBookingReadinessDto>(
    withEventQuery(`/ticketing/stadiums/${encodeURIComponent(stadiumId)}/readiness`, eventId),
  );
}

export async function fetchOperatorBookingReadiness(
  stadiumId: string,
  eventId?: string | null,
): Promise<StadiumBookingReadinessDto> {
  return springFetch<StadiumBookingReadinessDto>(
    withEventQuery(
      `/ticketing/stadiums/${encodeURIComponent(stadiumId)}/readiness/operator`,
      eventId,
    ),
  );
}

export async function fetchPublishedOfficialSeats(
  stadiumId: string,
  eventId?: string | null,
): Promise<OfficialSeatInventoryDto[]> {
  return springFetch<OfficialSeatInventoryDto[]>(
    withEventQuery(`/ticketing/stadiums/${encodeURIComponent(stadiumId)}/seats`, eventId),
  );
}

export async function fetchOperatorOfficialSeats(
  stadiumId: string,
  eventId?: string | null,
): Promise<OfficialSeatInventoryDto[]> {
  return springFetch<OfficialSeatInventoryDto[]>(
    withEventQuery(`/ticketing/stadiums/${encodeURIComponent(stadiumId)}/seats/all`, eventId),
  );
}

export async function fetchTicketingProviderStatuses(): Promise<TicketingProviderStatusDto[]> {
  return springFetch<TicketingProviderStatusDto[]>('/ticketing/providers/status');
}

export async function checkTicketingProviderHealth(
  providerCode: string,
  stadiumId?: string | null,
  eventId?: string | null,
): Promise<TicketingProviderStatusDto> {
  const params = new URLSearchParams();
  if (stadiumId && stadiumId.trim().length > 0) {
    params.set('stadiumId', stadiumId.trim());
  }
  if (eventId && eventId.trim().length > 0) {
    params.set('eventId', eventId.trim());
  }
  const query = params.toString();
  const path = `/ticketing/providers/${encodeURIComponent(providerCode)}/health-check${query ? `?${query}` : ''}`;
  return springFetch<TicketingProviderStatusDto>(path, { method: 'POST' });
}

export async function previewOnboardingPackage(
  command: CreateOnboardingPackageCommand,
): Promise<OnboardingValidationReportDto> {
  return springFetch<OnboardingValidationReportDto>('/onboarding/packages/preview', {
    method: 'POST',
    body: JSON.stringify(command),
  });
}

export async function submitOnboardingPackage(
  command: CreateOnboardingPackageCommand,
): Promise<OnboardingPackageDto> {
  return springFetch<OnboardingPackageDto>('/onboarding/packages', {
    method: 'POST',
    body: JSON.stringify(command),
  });
}

export async function listStadiumOnboardingPackages(
  stadiumId: string,
): Promise<OnboardingPackageDto[]> {
  return springFetch<OnboardingPackageDto[]>(
    `/onboarding/stadiums/${encodeURIComponent(stadiumId)}/packages`,
  );
}

export async function verifyOnboardingPackage(
  packageId: string,
  reason?: string,
): Promise<OnboardingPackageDto> {
  return springFetch<OnboardingPackageDto>(
    `/onboarding/packages/${encodeURIComponent(packageId)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ reason: reason ?? null }),
    },
  );
}

export async function publishOnboardingPackage(
  packageId: string,
  reason?: string,
): Promise<OnboardingPackageDto> {
  return springFetch<OnboardingPackageDto>(
    `/onboarding/packages/${encodeURIComponent(packageId)}/publish`,
    {
      method: 'POST',
      body: JSON.stringify({ reason: reason ?? null }),
    },
  );
}

export async function rejectOnboardingPackage(
  packageId: string,
  reason: string,
): Promise<OnboardingPackageDto> {
  return springFetch<OnboardingPackageDto>(
    `/onboarding/packages/${encodeURIComponent(packageId)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

export async function withdrawOnboardingPackage(
  packageId: string,
  reason: string,
): Promise<OnboardingPackageDto> {
  return springFetch<OnboardingPackageDto>(
    `/onboarding/packages/${encodeURIComponent(packageId)}/withdraw`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

export async function fetchOnboardingPackageReview(
  packageId: string,
): Promise<OnboardingPackageReviewDetailDto> {
  return springFetch<OnboardingPackageReviewDetailDto>(
    `/onboarding/packages/${encodeURIComponent(packageId)}/review`,
  );
}

export async function recordOnboardingPackageReview(
  packageId: string,
  command: RecordOnboardingReviewCommand,
): Promise<OnboardingPackageDto> {
  return springFetch<OnboardingPackageDto>(
    `/onboarding/packages/${encodeURIComponent(packageId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify(command),
    },
  );
}
