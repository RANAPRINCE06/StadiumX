import { springFetch } from '@/shared/lib/api';
import type { MatchAnnouncementDto, MatchSummaryDto } from '@/features/matches/matchApi';
import type {
  Seat,
  Ticket,
  TicketStatus,
} from '@/shared/types';
import type {
  SpatialGateMappingDto,
  SpatialSeatMappingDto,
  SpatialSectionMappingDto,
  StadiumDto,
  StadiumFacilityDto,
} from '@/shared/types/venue';

export type PaymentReconciliationStatus =
  | 'CREATED'
  | 'REQUIRES_PAYMENT'
  | 'PENDING'
  | 'REQUIRES_ACTION'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'RECONCILIATION_REQUIRED';

export type TicketIssuanceStatus =
  | 'NOT_STARTED'
  | 'ISSUED'
  | 'BLOCKED_UNVERIFIED_INVENTORY'
  | 'FAILED'
  | 'RECONCILIATION_REQUIRED';

export type GateValidationOutcome =
  | 'ACCEPTED'
  | 'ALREADY_USED'
  | 'PAYMENT_NOT_CONFIRMED'
  | 'INVALID_CREDENTIAL'
  | 'WRONG_MATCH'
  | 'EXPIRED'
  | 'REVOKED'
  | 'UNAUTHORIZED';

export interface InitiateCheckoutPayload {
  checkoutReference: string;
  stadiumId: string;
  eventId: string;
  eventTitle: string;
  eventStartsAt?: string | null;
  officialSeatIds: string[];
  amountCents?: number;
  currency?: string;
  matchId?: string | null;
}

export interface CheckoutQuotePayload {
  stadiumId: string;
  eventId: string;
  officialSeatIds: string[];
  currency?: string;
}

export interface SeatPriceLineItemDto {
  officialSeatId: string;
  officialSeatCode: string;
  sectionCode: string;
  rowCode: string;
  seatNumber: string;
  tier: string;
  unitPriceCents: number;
  pricingSource: string;
}

export interface CheckoutQuoteDto {
  stadiumId: string;
  stadiumCode: string;
  venueName: string;
  eventId: string;
  currency: string;
  subtotalCents: number;
  taxCents: number;
  feeCents: number;
  totalCents: number;
  taxRateBps: number;
  paymentApiConfigured: boolean;
  lineItems: SeatPriceLineItemDto[];
}

export interface PaymentConfigDto {
  provider: string;
  paymentApiConfigured: boolean;
  webhookConfigured: boolean;
  stripePublishableKey: string | null;
  defaultCurrency: string;
  taxRateBps: number;
}

export interface CheckoutStatusDto {
  checkoutId: string;
  checkoutReference: string;
  provider: string;
  paymentStatus: PaymentReconciliationStatus;
  issuanceStatus: TicketIssuanceStatus;
  providerConfigured: boolean;
  clientSecret: string | null;
  currency: string;
  amountCents: number;
  subtotalCents?: number;
  taxCents?: number;
  feeCents?: number;
  taxRateBps?: number;
  matchId?: string | null;
  stadiumId: string | null;
  stadiumCode: string | null;
  venueName: string | null;
  eventId: string;
  eventTitle: string;
  failureCode: string | null;
  failureMessage: string | null;
  confirmedAt: string | null;
  issuedAt: string | null;
  refundedAt?: string | null;
  createdAt: string;
  issuedTickets: CustomerTicketDto[];
}

export type BackendCustomerTicketStatus =
  | 'VALID'
  | 'USED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'REVOKED';

export interface CustomerTicketDto {
  id: string;
  ticketCode: string;
  bookingReference: string | null;
  eventId: string | null;
  eventTitle: string;
  eventStartsAt: string | null;
  stadiumId: string | null;
  stadiumCode: string | null;
  venueName: string | null;
  seatingSectionId: string | null;
  officialSeatId: string | null;
  sectionLabel: string | null;
  seatLabel: string | null;
  tierLabel: string | null;
  gateCode: string | null;
  status: BackendCustomerTicketStatus;
  provenanceStatus: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  matchId?: string | null;
  maskedCredential?: string | null;
  validationStatus?: string | null;
  standName?: string | null;
  sectionCode?: string | null;
  blockCode?: string | null;
  rowCode?: string | null;
  seatNumber?: string | null;
  recommendedGateCode?: string | null;
  recommendedGateId?: string | null;
  spatialProvenanceStatus?: string | null;
  paymentReconciliationId?: string | null;
  paymentStatus?: string | null;
  issuanceStatus?: string | null;
  validatedAt?: string | null;
  validatedGateCode?: string | null;
}

export interface CustomerTicketQrCredentialDto {
  ticketId: string;
  ticketCode: string;
  maskedCredential: string;
  qrPayload: string;
  verificationSource: string;
  eventTitle: string;
  stadiumCode: string | null;
  venueName: string | null;
  sectionCode: string | null;
  seatLabel: string | null;
  recommendedGateCode: string | null;
  status: BackendCustomerTicketStatus;
  expiresAt: string | null;
}

export interface GateValidationRequestPayload {
  qrPayloadOrCredential: string;
  stadiumId?: string | null;
  matchId?: string | null;
  gateCode?: string | null;
}

export interface GateValidationResultDto {
  outcome: GateValidationOutcome;
  ticketState: string;
  verificationSource: string;
  message: string;
  ticketId: string | null;
  ticketCode: string | null;
  maskedCredential: string | null;
  eventTitle: string | null;
  matchId: string | null;
  stadiumId: string | null;
  stadiumCode: string | null;
  sectionCode: string | null;
  seatLabel: string | null;
  recommendedGateCode: string | null;
  validatedGateCode: string | null;
  validatedAt: string | null;
  paymentStatus: string | null;
  issuanceStatus: string | null;
}

export interface LinkTicketPayload {
  matchId: string;
  ticketCredential: string;
  bookingReference?: string | null;
  providerCode?: string | null;
  officialSeatCode?: string | null;
  sectionCode?: string | null;
  rowCode?: string | null;
  seatNumber?: string | null;
  preferredGateCode?: string | null;
}

export interface TicketValidationAuditDto {
  id: string;
  ticketId: string | null;
  actionType: string;
  validationStatus: string;
  providerCode: string | null;
  detailMessage: string | null;
  createdAt: string;
  gateCode?: string | null;
  matchId?: string | null;
  validationOutcome?: string | null;
  ticketCode?: string | null;
}

export interface TicketMatchdayResolutionDto {
  ticket: CustomerTicketDto;
  match: MatchSummaryDto | null;
  stadium: StadiumDto | null;
  announcements: MatchAnnouncementDto[];
  matchedSection: SpatialSectionMappingDto | null;
  recommendedGate: SpatialGateMappingDto | null;
  matchedOfficialSeat: SpatialSeatMappingDto | null;
  verifiedFacilities: StadiumFacilityDto[];
  authoritativeNavigationEligible: boolean;
  spatialProvenanceStatus: string;
  disclosureMessage: string;
  allowedTravelModes: string[];
}

export interface CustomerTicketPageDto {
  items: CustomerTicketDto[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface FetchWalletTicketsParams {
  status?: BackendCustomerTicketStatus | null;
  stadiumId?: string | null;
  page?: number;
  size?: number;
}

export function mapBackendTicketStatus(
  status: BackendCustomerTicketStatus | string,
): TicketStatus {
  switch (String(status).trim().toUpperCase()) {
    case 'VALID':
      return 'valid';
    case 'USED':
      return 'used';
    case 'EXPIRED':
      return 'expired';
    case 'CANCELLED':
      return 'cancelled';
    case 'REVOKED':
      return 'revoked';
    default:
      return 'valid';
  }
}

export function toBackendTicketStatusFilter(
  status: 'all' | TicketStatus,
): BackendCustomerTicketStatus | null {
  switch (status) {
    case 'valid':
      return 'VALID';
    case 'used':
      return 'USED';
    case 'expired':
      return 'EXPIRED';
    case 'cancelled':
      return 'CANCELLED';
    case 'revoked':
      return 'REVOKED';
    default:
      return null;
  }
}

/**
 * Projects a safe backend `CustomerTicketDto` into the UI `Ticket` model.
 * Persisted wallet items never store or fabricate QR secret signatures.
 */
export function mapCustomerTicketDtoToTicket(dto: CustomerTicketDto): Ticket {
  return {
    id: dto.id,
    ticketCode: dto.ticketCode,
    bookingId: dto.bookingReference ?? dto.ticketCode,
    userId: 'authenticated_owner',
    eventId: dto.eventId ?? 'unassigned_event',
    eventTitle: dto.eventTitle,
    eventStartsAt: dto.eventStartsAt,
    seatNumber: dto.seatLabel ?? '',
    tier: dto.tierLabel ?? 'UNSPECIFIED',
    qrCodeSignature: null,
    qrData: null,
    status: mapBackendTicketStatus(dto.status),
    createdAt: dto.createdAt,
    stadiumId: dto.stadiumId,
    stadiumCode: dto.stadiumCode,
    venueName: dto.venueName,
    seatingSectionId: dto.seatingSectionId,
    officialSeatId: dto.officialSeatId,
    sectionLabel: dto.sectionLabel,
    gateCode: dto.recommendedGateCode ?? dto.gateCode,
    provenanceStatus: dto.provenanceStatus,
    expiresAt: dto.expiresAt,
    source: 'backend_wallet',
    matchId: dto.matchId ?? null,
    maskedCredential: dto.maskedCredential ?? null,
    validationStatus: dto.validationStatus ?? null,
    standName: dto.standName ?? null,
    sectionCode: dto.sectionCode ?? null,
    blockCode: dto.blockCode ?? null,
    rowCode: dto.rowCode ?? null,
    recommendedGateCode: dto.recommendedGateCode ?? dto.gateCode ?? null,
    recommendedGateId: dto.recommendedGateId ?? null,
    spatialProvenanceStatus: dto.spatialProvenanceStatus ?? dto.provenanceStatus,
    paymentReconciliationId: dto.paymentReconciliationId ?? null,
    paymentStatus: dto.paymentStatus ?? null,
    issuanceStatus: dto.issuanceStatus ?? null,
    validatedAt: dto.validatedAt ?? null,
    validatedGateCode: dto.validatedGateCode ?? null,
  };
}

export async function fetchMyWalletTickets(
  params: FetchWalletTicketsParams = {},
): Promise<CustomerTicketPageDto> {
  const query = new URLSearchParams();
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.stadiumId && params.stadiumId.trim().length > 0) {
    query.set('stadiumId', params.stadiumId.trim());
  }
  if (typeof params.page === 'number') {
    query.set('page', String(Math.max(0, params.page)));
  }
  if (typeof params.size === 'number') {
    query.set('size', String(Math.min(100, Math.max(1, params.size))));
  }
  const qs = query.toString();
  return springFetch<CustomerTicketPageDto>(
    `/ticketing/wallet/tickets${qs ? `?${qs}` : ''}`,
  );
}

export async function fetchMyWalletTicketById(
  ticketId: string,
): Promise<CustomerTicketDto> {
  return springFetch<CustomerTicketDto>(
    `/ticketing/wallet/tickets/${encodeURIComponent(ticketId)}`,
  );
}

export async function linkMatchTicket(
  payload: LinkTicketPayload,
): Promise<CustomerTicketDto> {
  return springFetch<CustomerTicketDto>('/ticketing/wallet/tickets/link', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchTicketMatchdayContext(
  ticketId: string,
): Promise<TicketMatchdayResolutionDto> {
  return springFetch<TicketMatchdayResolutionDto>(
    `/ticketing/wallet/tickets/${encodeURIComponent(ticketId)}/matchday-context`,
  );
}

export async function fetchTicketValidationHistory(
  ticketId: string,
): Promise<TicketValidationAuditDto[]> {
  return springFetch<TicketValidationAuditDto[]>(
    `/ticketing/wallet/tickets/${encodeURIComponent(ticketId)}/validation-history`,
  );
}

export async function initiateBackendCheckout(
  payload: InitiateCheckoutPayload,
): Promise<CheckoutStatusDto> {
  return springFetch<CheckoutStatusDto>('/ticketing/checkouts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchCheckoutStatus(
  checkoutId: string,
): Promise<CheckoutStatusDto> {
  return springFetch<CheckoutStatusDto>(
    `/ticketing/checkouts/${encodeURIComponent(checkoutId)}`,
  );
}

export async function reconcileBackendCheckout(
  checkoutId: string,
): Promise<CheckoutStatusDto> {
  return springFetch<CheckoutStatusDto>(
    `/ticketing/checkouts/${encodeURIComponent(checkoutId)}/reconcile`,
    {
      method: 'POST',
    },
  );
}

export async function cancelBackendCheckout(
  checkoutId: string,
): Promise<CheckoutStatusDto> {
  return springFetch<CheckoutStatusDto>(
    `/ticketing/checkouts/${encodeURIComponent(checkoutId)}/cancel`,
    {
      method: 'POST',
    },
  );
}

export async function fetchPublicPaymentConfig(): Promise<PaymentConfigDto> {
  return springFetch<PaymentConfigDto>('/ticketing/payments/config');
}

export async function quoteBackendCheckout(
  payload: CheckoutQuotePayload,
): Promise<CheckoutQuoteDto> {
  return springFetch<CheckoutQuoteDto>('/ticketing/checkouts/quote', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchTicketQrCredential(
  ticketId: string,
): Promise<CustomerTicketQrCredentialDto> {
  return springFetch<CustomerTicketQrCredentialDto>(
    `/ticketing/wallet/tickets/${encodeURIComponent(ticketId)}/qr-credential`,
  );
}

export async function validateSpringGateTicket(
  payload: GateValidationRequestPayload,
): Promise<GateValidationResultDto> {
  return springFetch<GateValidationResultDto>('/ticketing/gate/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRecentGateValidationHistory(): Promise<
  TicketValidationAuditDto[]
> {
  return springFetch<TicketValidationAuditDto[]>(
    '/ticketing/gate/validation-history',
  );
}

const DISALLOWED_PREVIEW_SEAT_PREFIXES = ['PREVIEW-', 'ESTIMATED-', 'VISUAL-'];
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function hasVerifiedOfficialInventoryForSeats(seats: Seat[]): boolean {
  if (!seats || seats.length === 0) return false;
  return seats.every((seat) => {
    const officialSeatId = seat.officialSeatId?.trim() ?? '';
    const stadiumId = seat.stadiumId?.trim() ?? '';
    if (!UUID_PATTERN.test(officialSeatId) || !UUID_PATTERN.test(stadiumId)) {
      return false;
    }
    if (seat.officialSeatCode) {
      const upper = seat.officialSeatCode.trim().toUpperCase();
      if (DISALLOWED_PREVIEW_SEAT_PREFIXES.some((prefix) => upper.startsWith(prefix))) {
        return false;
      }
    }
    if (seat.provenanceStatus) {
      const prov = seat.provenanceStatus.trim().toUpperCase();
      return prov === 'VERIFIED' || prov === 'PUBLISHED';
    }
    return true;
  });
}

export function isCheckoutConfirmedAndIssued(dto: CheckoutStatusDto | null | undefined): boolean {
  if (!dto) return false;
  return (
    dto.paymentStatus === 'SUCCEEDED' &&
    dto.issuanceStatus === 'ISSUED' &&
    Array.isArray(dto.issuedTickets) &&
    dto.issuedTickets.length > 0
  );
}

export async function submitIdempotentCheckoutFlow(params: {
  inFlightRef: { current: boolean };
  checkoutReference: string;
  eventId: string;
  eventTitle: string;
  seats: Seat[];
  amountCents: number;
  isAuthenticated: boolean;
  matchId?: string | null;
  submitCheckout?: (payload: InitiateCheckoutPayload) => Promise<CheckoutStatusDto>;
  onWalletUpdated?: () => Promise<void> | void;
}): Promise<{ ignoredDuplicate: boolean; result: CheckoutStatusDto | null }> {
  if (params.inFlightRef.current) {
    return { ignoredDuplicate: true, result: null };
  }
  if (!params.isAuthenticated) {
    throw new Error(
      'Authenticated Spring Boot session required before initiating ticket checkout.',
    );
  }
  if (!hasVerifiedOfficialInventoryForSeats(params.seats)) {
    throw new Error(
      'Selected seats come from the sample matrix and lack verified official inventory IDs.',
    );
  }

  const stadiumId = params.seats[0]?.stadiumId?.trim() ?? '';
  const officialSeatIds = params.seats
    .map((s) => s.officialSeatId?.trim() ?? '')
    .filter(Boolean);

  params.inFlightRef.current = true;
  try {
    const fn = params.submitCheckout ?? initiateBackendCheckout;
    const response = await fn({
      checkoutReference: params.checkoutReference,
      stadiumId,
      eventId: params.eventId,
      eventTitle: params.eventTitle,
      officialSeatIds,
      amountCents: params.amountCents,
      currency: 'USD',
      ...(params.matchId ? { matchId: params.matchId } : {}),
    });

    if (isCheckoutConfirmedAndIssued(response)) {
      await params.onWalletUpdated?.();
    }
    return { ignoredDuplicate: false, result: response };
  } finally {
    params.inFlightRef.current = false;
  }
}
