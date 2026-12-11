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
    <section
      aria-label="Selected visual seat and sector details"
      data-testid="digital-twin-seat-info-panel"
      className="sx-surface rounded-2xl border border-cyan-400/35 bg-[#08101c]/90 p-4 sm:p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              {stadiumName} ({stadiumCode})
            </span>
            <VenueProvenanceBadge status="ESTIMATED" compact />
            <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-200">
              {focusBadgeLabel}
            </span>
          </div>
          <h4 className="font-headline font-bold text-base sm:text-lg text-white">
            {sectorLabel} • {tier} TIER
          </h4>
          <p className="text-xs text-zinc-300">{standNote}</p>
        </div>

        <button
          type="button"
          onClick={onClearSelection}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/15 bg-black/50 hover:bg-white/10 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-zinc-200 transition-colors"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          Clear Selection
        </button>
      </div>

      {/* Seat Preview Details or Representative Seat Prompt */}
      {selectedSeat ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-amber-200 block">
                Visual Preview Seat ID
              </span>
              <span className="font-mono text-xs font-bold text-white break-all block">
                {selectedSeat.visualSeatId}
              </span>
              <span className="text-[10px] text-amber-200/90 block">
                Preview ID only — not an official seat number
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                Visual Preview Row
              </span>
              <span className="font-mono text-sm font-bold text-cyan-200 block">
                Preview Row ~{selectedSeat.visualRowNumber} of {selectedSeat.totalRowsInTier}
              </span>
              <span className="text-[10px] text-zinc-400 block">
                Position ~{selectedSeat.visualSeatIndex} along tier arc
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                Approximate Viewing Direction
              </span>
              <span className="text-xs font-semibold text-white flex items-start gap-1.5">
                <Compass className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{selectedSeat.viewingDirectionLabel}</span>
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                Model Frame Coordinates
              </span>
              <span className="font-mono text-[11px] text-zinc-200 block">
                X {selectedSeat.position3D.x.toFixed(1)}m • Y {selectedSeat.position3D.y.toFixed(1)}m • Z {selectedSeat.position3D.z.toFixed(1)}m
              </span>
              <span className="text-[10px] text-zinc-400 block">
                Approximate Three.js Y-up preview coords
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {cameraFocusMode === 'seat' ? (
              <button
                type="button"
                onClick={onReturnToSeatMap}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-cyan-100 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Return to Seat Map
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnterSeatPerspective}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/55 bg-amber-500/20 hover:bg-amber-500/30 px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-amber-100 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Preview Spectator Eye View
              </button>
            )}

            <button
              type="button"
              onClick={onReturnToOverview}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/50 hover:bg-white/10 px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Return to Stadium Overview
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-zinc-300 leading-relaxed">
            Click any individual chair directly on the 3D bowl to inspect its approximate pitch-facing perspective, or jump straight to a representative preview seat in this sector.
          </p>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={!canInspectRepresentativeSeat}
              onClick={onInspectRepresentativeSeat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-45 disabled:cursor-not-allowed px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-100 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Inspect Representative Seat View
            </button>
            <button
              type="button"
              onClick={onReturnToOverview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/50 hover:bg-white/10 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-zinc-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Overview
            </button>
          </div>
        </div>
      )}

      {/* Official Ticketing Integration Boundary & ESTIMATED Disclosure */}
      <div
        data-testid="seat-ticketing-boundary-card"
        className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-3.5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-200">
              {ticketingAssessment.statusLabel}
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300/90">
            ESTIMATED / REFERENCE ONLY
          </span>
        </div>

        <p className="text-xs text-amber-100/90 leading-relaxed">
          {ticketingAssessment.explanation}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!ticketingAssessment.canProceedToCheckout}
            aria-disabled={!ticketingAssessment.canProceedToCheckout}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-400 disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            {ticketingAssessment.canProceedToCheckout
              ? 'Continue to Verified Checkout'
              : 'Official Checkout Unavailable'}
          </button>

          {onBrowseSampleEvents && (
            <button
              type="button"
              onClick={onBrowseSampleEvents}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-cyan-200 transition-colors"
            >
              <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
              Browse Sample Fixtures (Events)
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
