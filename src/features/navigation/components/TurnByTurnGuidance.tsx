import { useEffect, useState } from 'react';
import {
  Accessibility,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Footprints,
  Layers,
  MapPin,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { RouteResponse, TurnInstructionDto, TurnType } from '@/shared/types/navigation';
import {
  formatDistanceMeters,
  formatDurationSeconds,
  formatTurnTypeLabel,
  getRouteEndpoints,
} from '../navigationUtils';
import { NavigationStatusBanner } from './NavigationStatus';

function getTurnIcon(turnType: TurnType | string | null | undefined) {
  switch (turnType) {
    case 'DEPART':
      return MapPin;
    case 'ARRIVE':
      return Flag;
    case 'TURN_LEFT':
      return ArrowLeft;
    case 'SLIGHT_LEFT':
    case 'SHARP_LEFT':
      return CornerUpLeft;
    case 'TURN_RIGHT':
      return ArrowRight;
    case 'SLIGHT_RIGHT':
    case 'SHARP_RIGHT':
      return CornerUpRight;
    case 'CLIMB_STAIRS':
      return ArrowUpRight;
    case 'DESCEND_STAIRS':
      return ArrowDownRight;
    case 'TAKE_ELEVATOR':
    case 'TAKE_ESCALATOR':
    case 'CHANGE_LEVEL':
      return ArrowUpDown;
    case 'TAKE_RAMP':
      return Accessibility;
    case 'STRAIGHT':
      return ArrowUp;
    default:
      return Footprints;
  }
}

export interface TurnByTurnGuidanceProps {
  route: RouteResponse;
  selectedStepIndex?: number;
  onSelectStepIndex?: (index: number) => void;
}

export function TurnByTurnGuidance({
  route,
  selectedStepIndex,
  onSelectStepIndex,
}: TurnByTurnGuidanceProps) {
  const instructions: TurnInstructionDto[] = route.instructions ?? [];
  const [internalStep, setInternalStep] = useState(0);

  useEffect(() => {
    setInternalStep(0);
  }, [route.routeId]);

  const activeStep =
    selectedStepIndex !== undefined ? selectedStepIndex : internalStep;
  const boundedStep =
    instructions.length > 0
      ? Math.max(0, Math.min(activeStep, instructions.length - 1))
      : 0;

  const setActiveStep = (next: number) => {
    if (onSelectStepIndex) {
      onSelectStepIndex(next);
    } else {
      setInternalStep(next);
    }
  };

  const { originLabel, destinationLabel } = getRouteEndpoints(route);

  return (
    <section
      className="sx-surface rounded-2xl p-6 space-y-5"
      aria-label="Turn-by-turn guidance"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <h2 className="font-headline font-black text-lg uppercase tracking-tight text-white">
            Turn-by-Turn Route Instructions
          </h2>
          <p className="text-xs text-zinc-400 font-mono">
            {originLabel} → {destinationLabel} · {formatDistanceMeters(route.totalDistanceMeters)} ·{' '}
            {formatDurationSeconds(route.estimatedDurationSeconds)} ·{' '}
            {route.algorithm ?? 'ASTAR'}
          </p>
        </div>

        {instructions.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveStep(Math.max(0, boundedStep - 1))}
              disabled={boundedStep === 0}
              aria-label="Previous route step"
              className="p-2 rounded-lg border border-white/10 bg-black/50 text-zinc-300 hover:border-[#10B981]/50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-[11px] text-[#6EE7B7] px-2">
              Step {boundedStep + 1} / {instructions.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveStep(Math.min(instructions.length - 1, boundedStep + 1))
              }
              disabled={boundedStep >= instructions.length - 1}
              aria-label="Next route step"
              className="p-2 rounded-lg border border-white/10 bg-black/50 text-zinc-300 hover:border-[#10B981]/50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <NavigationStatusBanner
        tone="info"
        title="Static Route Plan Preview"
        message="Steps below are pre-computed from the venue navigation graph. Live GPS positioning is not active; step selection lets you inspect each instruction."
      />

      {instructions.length === 0 ? (
        <NavigationStatusBanner
          tone="warning"
          title="No Turn Instructions Returned"
          message="The backend returned a valid route without turn-by-turn instruction steps (for example, identical origin and destination waypoint metadata)."
        />
      ) : (
        <ol className="relative space-y-0" aria-label="Route instruction steps">
          {/* Continuous vertical connected wayfinding rail */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[19px] top-5 bottom-5 w-0.5 bg-gradient-to-b from-[#10B981]/75 via-white/[0.18] to-[#F59E0B]/75"
          />

          {instructions.map((step, idx) => {
            const isCurrent = idx === boundedStep;
            const isLast = idx === instructions.length - 1;
            const isFirst = idx === 0;
            const Icon = getTurnIcon(step.turnType);
            const hasLevelTransition =
              Boolean(step.fromLevelName) || Boolean(step.toLevelName);

            return (
              <li
                key={`${step.stepNumber}-${step.nodeCode}-${idx}`}
                className="relative pl-12 pb-3 last:pb-0"
              >
                {/* Connected Rail Node Marker */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute left-0 top-3.5 z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all duration-200',
                    isCurrent
                      ? 'bg-[#10B981] border-[#A7F3D0] text-[#04130D] scale-105 shadow-[0_0_20px_rgba(16,185,129,0.55)]'
                      : isLast
                        ? 'bg-[#151D2E] border-[#F59E0B]/75 text-[#FCD34D]'
                        : isFirst
                          ? 'bg-[#151D2E] border-[#10B981]/70 text-[#6EE7B7]'
                          : 'bg-[#101622] border-white/[0.18] text-[#94A3B8]',
                  )}
                >
                  <Icon className="w-4 h-4" />
                </span>

                <button
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'w-full text-left rounded-2xl border p-4 transition-all duration-200 space-y-2.5 cursor-pointer',
                    isCurrent
                      ? 'bg-[#151D2E] border-[#10B981]/60 shadow-[0_14px_30px_-18px_rgba(16,185,129,0.45)]'
                      : 'bg-[#101622] border-white/[0.08] hover:border-[#10B981]/35 hover:bg-[#151D2E]/80',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#06080D]/70 border border-white/[0.10] text-[#6EE7B7]">
                        Step {step.stepNumber}
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                        {formatTurnTypeLabel(step.turnType)}
                      </span>
                      {isCurrent && (
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#10B981]/20 text-[#A7F3D0] border border-[#10B981]/40">
                          Focused Step
                        </span>
                      )}
                    </div>
                    {step.nodeCode && (
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {step.nodeCode}
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-[#F8FAFC] font-medium leading-snug">
                    {step.instructionText || 'Continue along designated walkway'}
                  </p>

                  {/* Compact distance & time badges */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="rounded-full border border-white/[0.08] bg-[#06080D]/60 px-2.5 py-0.5 text-[#CBD5E1] tabular-nums">
                      Segment: {formatDistanceMeters(step.distanceMeters)}
                    </span>
                    <span className="rounded-full border border-white/[0.08] bg-[#06080D]/60 px-2.5 py-0.5 text-[#94A3B8] tabular-nums">
                      Cumulative: {formatDistanceMeters(step.cumulativeDistanceMeters)}
                    </span>
                    <span className="rounded-full border border-[#F59E0B]/25 bg-[#F59E0B]/10 px-2.5 py-0.5 text-[#FCD34D] tabular-nums">
                      Est: {formatDurationSeconds(step.estimatedDurationSeconds)}
                    </span>
                    {hasLevelTransition && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/12 px-2.5 py-0.5 text-[#6EE7B7]">
                        <Layers className="w-3 h-3" />
                        {step.fromLevelName ?? 'Unknown level'} →{' '}
                        {step.toLevelName ?? 'Unknown level'}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
