import type { BackendSyncStatus, BackendUserRole } from '@/shared/types';
import type { StadiumDto } from '@/shared/types/venue';

export interface StaffAuthSnapshot {
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
}

export function isStaffOrAdminAuthorized(auth: StaffAuthSnapshot): boolean {
  if (auth.backendSyncStatus !== 'authenticated') {
    return false;
  }
  return auth.backendRole === 'STAFF' || auth.backendRole === 'COMMAND_ADMIN';
}

export function isOperationsAuthorized(auth: StaffAuthSnapshot): boolean {
  if (auth.backendSyncStatus !== 'authenticated') {
    return false;
  }
  return (
    auth.backendRole === 'STAFF' ||
    auth.backendRole === 'INCIDENT_RESPONDER' ||
    auth.backendRole === 'COMMAND_ADMIN'
  );
}

export function isCommandAdminAuthorized(auth: StaffAuthSnapshot): boolean {
  return (
    auth.backendSyncStatus === 'authenticated' &&
    auth.backendRole === 'COMMAND_ADMIN'
  );
}

export function resolveOperationalStadium(
  stadiums: readonly StadiumDto[],
  preferredStadiumId?: string | null,
): StadiumDto | null {
  if (stadiums.length === 0) return null;
  if (preferredStadiumId) {
    const found = stadiums.find((s) => s.id === preferredStadiumId);
    if (found) return found;
  }
  return stadiums.find((s) => s.code?.toUpperCase() === 'NMS-AHM') ?? stadiums[0];
}

export interface ParsedTicketQrInput {
  ticketId: string;
  signature: string | null;
  parsedFromJson: boolean;
  hasExplicitSignature: boolean;
  gateHint: string | null;
  parseError: string | null;
}

export function parseTicketQrInput(rawInput: string): ParsedTicketQrInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ticketId: '',
      signature: null,
      parsedFromJson: false,
      hasExplicitSignature: false,
      gateHint: null,
      parseError: null,
    };
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const ticketId =
        typeof parsed.tId === 'string'
          ? parsed.tId.trim()
          : typeof parsed.ticketId === 'string'
            ? parsed.ticketId.trim()
            : '';
      const signature =
        typeof parsed.sig === 'string'
          ? parsed.sig.trim()
          : typeof parsed.signature === 'string'
            ? parsed.signature.trim()
            : null;
      const gateHint = typeof parsed.gate === 'string' ? parsed.gate.trim() : null;

      if (!ticketId) {
        return {
          ticketId: '',
          signature,
          parsedFromJson: true,
          hasExplicitSignature: Boolean(signature),
          gateHint,
          parseError: 'QR JSON payload does not include a valid ticket ID ("tId" or "ticketId").',
        };
      }

      return {
        ticketId,
        signature: signature && signature.length > 0 ? signature : null,
        parsedFromJson: true,
        hasExplicitSignature: Boolean(signature && signature.length > 0),
        gateHint,
        parseError:
          signature && signature.length > 0
            ? null
            : 'QR JSON payload lacks a cryptographic signature ("sig"). Server verification cannot accept unsigned payloads.',
      };
    } catch {
      return {
        ticketId: '',
        signature: null,
        parsedFromJson: true,
        hasExplicitSignature: false,
        gateHint: null,
        parseError: 'Malformed JSON QR payload. Paste valid JSON or supply ticket ID with explicit HMAC signature.',
      };
    }
  }

  // Raw ID:SIGNATURE or bare ticketId
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0) {
    const ticketId = trimmed.slice(0, colonIdx).trim();
    const signature = trimmed.slice(colonIdx + 1).trim();
    return {
      ticketId,
      signature: signature.length > 0 ? signature : null,
      parsedFromJson: false,
      hasExplicitSignature: signature.length > 0,
      gateHint: null,
      parseError:
        signature.length > 0
          ? null
          : 'Provide a non-empty signature after ":" before sending for server validation.',
    };
  }

  return {
    ticketId: trimmed,
    signature: null,
    parsedFromJson: false,
    hasExplicitSignature: false,
    gateHint: null,
    parseError:
      'Bare ticket ID entered without HMAC signature. Enter "TICKET_ID:SIGNATURE" or full QR JSON.',
  };
}

export type GateValidationOutcomeKind = 'valid' | 'used' | 'expired' | 'invalid';

export interface GateValidationResponsePayload {
  valid?: boolean;
  ticketId?: string;
  gateStatus?: string;
  gate?: string;
  validatedAt?: string;
  message?: string;
}

export function classifyGateValidationOutcome(
  response: GateValidationResponsePayload,
): {
  kind: GateValidationOutcomeKind;
  headline: string;
  detail: string;
} {
  const status = (response.gateStatus ?? '').toUpperCase();

  if (response.valid && (status === '' || status === 'ENTRY_GRANTED' || status === 'VALID')) {
    return {
      kind: 'valid',
      headline: response.gateStatus || 'ENTRY_GRANTED',
      detail: response.message || 'Server endpoint returned authorized validation clearance.',
    };
  }

  if (status.includes('USED') || status.includes('REDEEMED')) {
    return {
      kind: 'used',
      headline: response.gateStatus || 'ALREADY_USED',
      detail: response.message || 'Backend reported that this ticket has already been scanned at entry.',
    };
  }

  if (status.includes('EXPIRED')) {
    return {
      kind: 'expired',
      headline: response.gateStatus || 'TICKET_EXPIRED',
      detail: response.message || 'Backend reported that the ticket validity window has expired.',
    };
  }

  return {
    kind: 'invalid',
    headline: response.gateStatus || 'ENTRY_DENIED',
    detail: response.message || 'Server rejected ticket signature or status.',
  };
}

export interface GateValidationLogEntry {
  id: string;
  ticketId: string;
  stadiumLabel: string;
  gateLabel: string;
  outcome: GateValidationOutcomeKind;
  gateStatus: string;
  validatedAt: string;
  verificationSource?: string;
}

export function classifySpringGateOutcome(
  outcome: string,
  message?: string | null,
): {
  kind: GateValidationOutcomeKind;
  headline: string;
  detail: string;
} {
  const normalized = (outcome ?? '').trim().toUpperCase();
  switch (normalized) {
    case 'ACCEPTED':
      return {
        kind: 'valid',
        headline: 'ACCEPTED',
        detail: message || 'Cryptographic ticket verification succeeded. Entry authorized.',
      };
    case 'ALREADY_USED':
      return {
        kind: 'used',
        headline: 'ALREADY_USED',
        detail: message || 'Duplicate entry blocked: this ticket pass has already been scanned.',
      };
    case 'EXPIRED':
      return {
        kind: 'expired',
        headline: 'EXPIRED',
        detail: message || 'Ticket validity window has expired.',
      };
    case 'PAYMENT_NOT_CONFIRMED':
    case 'WRONG_MATCH':
    case 'REVOKED':
    case 'UNAUTHORIZED':
    case 'INVALID_CREDENTIAL':
    default:
      return {
        kind: 'invalid',
        headline: normalized || 'INVALID_CREDENTIAL',
        detail: message || 'Ticket credential rejected by backend turnstile verification.',
      };
  }
}

export function appendValidationHistoryEntry(
  history: readonly GateValidationLogEntry[],
  entry: GateValidationLogEntry,
  maxEntries: number = 10,
): GateValidationLogEntry[] {
  return [entry, ...history].slice(0, maxEntries);
}
