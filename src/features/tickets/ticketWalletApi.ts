import { springFetch } from '@/shared/lib/api';
import type { Ticket, TicketStatus } from '@/shared/types';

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
    gateCode: dto.gateCode,
    provenanceStatus: dto.provenanceStatus,
    expiresAt: dto.expiresAt,
    source: 'backend_wallet',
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
