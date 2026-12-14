import {
  AlertTriangle,
  Compass,
  Eye,
  Lock,
  RotateCcw,
  Ticket,
  X,
} from 'lucide-react';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import {
  Button,
  DataList,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
import type { EstimatedStandSectorInfo } from '../models/nmsEstimatedReference';
import type {
  SeatCameraFocusMode,
  VisualSeatSelection,
  VisualSeatTicketingAssessment,
} from '../types/seatExploration';
import { resolveVisualSeatTicketingAssessment } from '../utils/seatExplorationUtils';

export interface DigitalTwinSeatInfoPanelProps {
  stadiumName: string;
  stadiumCode: string;
  selectedSectorInfo: {
    sector: EstimatedStandSectorInfo;
    tier: 'LOWER' | 'UPPER';
  } | null;
  selectedSeat: VisualSeatSelection | null;
  cameraFocusMode: SeatCameraFocusMode;
  canInspectRepresentativeSeat: boolean;
  onInspectRepresentativeSeat: () => void;
  onEnterSeatPerspective: () => void;
  onReturnToSeatMap: () => void;
  onReturnToOverview: () => void;
  onClearSelection: () => void;
  onBrowseSampleEvents?: () => void;
  ticketingAssessmentOverride?: VisualSeatTicketingAssessment;
}

export function DigitalTwinSeatInfoPanel({
  stadiumName,
  stadiumCode,
  selectedSectorInfo,
  selectedSeat,
  cameraFocusMode,
  canInspectRepresentativeSeat,
  onInspectRepresentativeSeat,
  onEnterSeatPerspective,
  onReturnToSeatMap,
  onReturnToOverview,
  onClearSelection,
  onBrowseSampleEvents,
  ticketingAssessmentOverride,
}: DigitalTwinSeatInfoPanelProps) {
  if (!selectedSectorInfo && !selectedSeat) {
    return null;
  }

  const sectorLabel =
    selectedSeat?.sectorLabel ?? selectedSectorInfo?.sector.label ?? 'Unknown Sector';
  const tier = selectedSeat?.tier ?? selectedSectorInfo?.tier ?? 'LOWER';
  const standNote =
    selectedSeat?.estimatedStandNote ??
    selectedSectorInfo?.sector.estimatedStandNote ??
    'Estimated reference sector';

  const ticketingAssessment =
    ticketingAssessmentOverride ??
    resolveVisualSeatTicketingAssessment({
      stadiumCode,
      provenanceStatus: 'ESTIMATED',
      hasVerifiedSeatInventory: false,
    });

  const focusBadgeLabel =
    cameraFocusMode === 'seat'
      ? 'Spectator Eye Perspective'
      : cameraFocusMode === 'sector'
        ? 'Sector Camera Focus'
        : 'Stadium Overview';

  return (
    <SurfaceCard
      tone="elevated"
      padding="md"
      aria-label="Selected visual seat and sector details"
      data-testid="digital-twin-seat-info-panel"
      className="border-[#00D9FF]/35 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#00D9FF]">
              {stadiumName} ({stadiumCode})
            </span>
            <VenueProvenanceBadge status="ESTIMATED" compact />
            <StatusBadge tone={cameraFocusMode === 'seat' ? 'info' : 'neutral'}>
              {focusBadgeLabel}
            </StatusBadge>
          </div>
          <h4 className="font-headline font-bold text-lg sm:text-xl text-text-primary">
            {sectorLabel} • {tier} TIER
          </h4>
          <p className="text-xs sm:text-sm text-text-secondary">{standNote}</p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          leftIcon={<X className="w-3.5 h-3.5" aria-hidden="true" />}
        >
          Clear Selection
        </Button>
      </div>

      {/* Seat Preview Details or Representative Seat Prompt */}
      {selectedSeat ? (
        <div className="space-y-4">
          <DataList
            columns={2}
            items={[
              {
                id: 'preview-id',
                label: 'Visual Preview Seat ID',
                value: (
                  <span className="font-mono text-xs sm:text-sm text-[#FFD796] break-all">
                    {selectedSeat.visualSeatId}
                  </span>
                ),
                hint: 'Preview ID only — not an official seat number',
              },
              {
                id: 'preview-row',
                label: 'Visual Preview Row',
                value: (
                  <span className="text-[#8CEEFF]">
                    Preview Row ~{selectedSeat.visualRowNumber} of {selectedSeat.totalRowsInTier}
                  </span>
                ),
                hint: `Position ~${selectedSeat.visualSeatIndex} along tier arc`,
              },
              {
                id: 'viewing-direction',
                label: 'Approximate Viewing Direction',
                value: (
                  <span className="inline-flex items-start gap-1.5">
                    <Compass className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{selectedSeat.viewingDirectionLabel}</span>
                  </span>
                ),
              },
              {
                id: 'coords',
                label: 'Model Frame Coordinates',
                value: (
                  <span className="font-mono text-xs text-text-primary">
                    X {selectedSeat.position3D.x.toFixed(1)}m • Y {selectedSeat.position3D.y.toFixed(1)}m • Z {selectedSeat.position3D.z.toFixed(1)}m
                  </span>
                ),
                hint: 'Approximate Three.js Y-up preview coords',
              },
            ]}
          />

          <div className="flex flex-wrap gap-2.5">
            {cameraFocusMode === 'seat' ? (
              <Button
                variant="primary"
                size="sm"
                onClick={onReturnToSeatMap}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Return to Seat Map
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={onEnterSeatPerspective}
                leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Preview Spectator Eye View
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={onReturnToOverview}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Return to Stadium Overview
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[rgba(130,144,168,0.2)] bg-surface-primary/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            Click any individual chair directly on the 3D bowl to step into spectator eye view, or preview a representative seat in this sector.
          </p>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              disabled={!canInspectRepresentativeSeat}
              onClick={onInspectRepresentativeSeat}
              leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Inspect Representative Seat View
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={onReturnToOverview}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Overview
            </Button>
          </div>
        </div>
      )}

      {/* Official Ticketing Integration Boundary & ESTIMATED Disclosure */}
      <div
        data-testid="seat-ticketing-boundary-card"
        className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 p-4 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#FFB547] shrink-0" aria-hidden="true" />
            <span className="font-headline text-xs font-bold uppercase tracking-wider text-[#FFD796]">
              {ticketingAssessment.statusLabel}
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#FFD796]">
            ESTIMATED / REFERENCE ONLY
          </span>
        </div>

        <p className="text-xs text-text-secondary leading-relaxed">
          {ticketingAssessment.explanation}
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={!ticketingAssessment.canProceedToCheckout}
            aria-disabled={!ticketingAssessment.canProceedToCheckout}
            leftIcon={<Lock className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            {ticketingAssessment.canProceedToCheckout
              ? 'Continue to Verified Checkout'
              : 'Official Checkout Unavailable'}
          </Button>

          {onBrowseSampleEvents && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBrowseSampleEvents}
              leftIcon={<Ticket className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
            >
              Browse Sample Fixtures (Events)
            </Button>
          )}
        </div>
      </div>
    </SurfaceCard>
  );
}
