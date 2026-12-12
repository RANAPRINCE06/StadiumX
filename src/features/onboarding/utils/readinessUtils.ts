import type { VisualSeatTicketingAssessment } from '@/features/digital-twin/types/seatExploration';
import type { ProvenanceStatus } from '@/shared/types/venue';
import type {
  ProviderConnectionStatus,
  StadiumBookingReadinessDto,
} from '../types/onboarding';

export interface ProviderBadgeAppearance {
  label: string;
  toneClass: string;
}

export function describeProviderConnectionStatus(
  status: ProviderConnectionStatus | null | undefined,
): ProviderBadgeAppearance {
  switch (status) {
    case 'CONNECTED':
      return {
        label: 'CONNECTED (LIVE)',
        toneClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'TIMEOUT':
      return {
        label: 'TIMEOUT',
        toneClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      };
    case 'STALE':
      return {
        label: 'STALE AVAILABILITY',
        toneClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      };
    case 'MALFORMED':
      return {
        label: 'MALFORMED PAYLOAD',
        toneClass: 'border-red-400/40 bg-red-500/15 text-red-200',
      };
    case 'UNAVAILABLE':
      return {
        label: 'UNAVAILABLE',
        toneClass: 'border-red-400/40 bg-red-500/15 text-red-200',
      };
    case 'UNCONFIGURED':
    default:
      return {
        label: 'UNCONFIGURED',
        toneClass: 'border-white/20 bg-white/5 text-zinc-300',
      };
  }
}

/**
 * Assesses whether visual seat exploration in the 3D viewer can ever link to real checkout.
 * Preserves Milestone 2.9 safety invariants:
 * - ESTIMATED/UNVERIFIED/PLACEHOLDER models NEVER enable checkout.
 * - Even VERIFIED/PUBLISHED models keep checkout disabled unless verified official seat inventory,
 *   published spatial geometry, AND a fresh CONNECTED ticketing provider are confirmed.
 */
export function assessTicketingReadinessForViewer(params: {
  stadiumCode: string;
  modelProvenanceStatus: ProvenanceStatus | string;
  readiness: StadiumBookingReadinessDto | null | undefined;
}): VisualSeatTicketingAssessment {
  const normalizedProv = String(params.modelProvenanceStatus || 'ESTIMATED').toUpperCase();
  const isVerifiedModel = normalizedProv === 'VERIFIED' || normalizedProv === 'PUBLISHED';
  const readiness = params.readiness;

  if (!isVerifiedModel) {
    const backendContext = readiness
      ? ` Backend status: ${readiness.publishedSeatCount} published official seats, provider ${readiness.providerStatus}.`
      : '';
    return {
      status: 'inventory_unavailable',
      canProceedToCheckout: false,
      statusLabel: 'Official Seat Inventory Not Connected',
      explanation: `Visual seat selection in the 3D ${normalizedProv} model is strictly for preview exploration. Official bookable seat IDs, pricing, and ticket checkout remain disabled until verified venue seat inventory and a live ticketing provider are connected for ${params.stadiumCode}.${backendContext}`,
      provenanceStatus: 'ESTIMATED',
    };
  }

  if (!readiness) {
    return {
      status: 'inventory_unavailable',
      canProceedToCheckout: false,
      statusLabel: 'Ticketing Readiness Unavailable',
      explanation: `Live ticketing readiness could not be confirmed for ${params.stadiumCode}. Official seat inventory checkout remains disabled.`,
      provenanceStatus: normalizedProv as ProvenanceStatus,
    };
  }

  if (
    readiness.checkoutEnabled &&
    readiness.providerStatus === 'CONNECTED' &&
    readiness.publishedSeatCount > 0 &&
    readiness.hasPublishedSpatialGeometry
  ) {
    return {
      status: 'verified_inventory_ready',
      canProceedToCheckout: true,
      statusLabel: 'Verified Inventory & Provider Connected',
      explanation: `${readiness.publishedSeatCount} published official seats confirmed via ${readiness.providerCode ?? 'ticketing provider'}.`,
      provenanceStatus: normalizedProv as ProvenanceStatus,
    };
  }

  return {
    status: 'inventory_unavailable',
    canProceedToCheckout: false,
    statusLabel: `Checkout Disabled (${readiness.providerStatus})`,
    explanation: readiness.readinessMessage,
    provenanceStatus: normalizedProv as ProvenanceStatus,
  };
}
