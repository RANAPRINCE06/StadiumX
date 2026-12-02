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
      className="glass-panel rounded-2xl p-6 border border-white/10 space-y-5"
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
              className="p-2 rounded-lg border border-white/10 bg-black/50 text-zinc-300 hover:border-cyan-400/50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-[11px] text-cyan-300 px-2">
              Step {boundedStep + 1} / {instructions.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveStep(Math.min(instructions.length - 1, boundedStep + 1))
              }
              disabled={boundedStep >= instructions.length - 1}
              aria-label="Next route step"
              className="p-2 rounded-lg border border-white/10 bg-black/50 text-zinc-300 hover:border-cyan-400/50 disabled:opacity-40 disabled:cursor-not-allowed"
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
        <ol className="space-y-3" aria-label="Route instruction steps">
          {instructions.map((step, idx) => {
            const isCurrent = idx === boundedStep;
            const Icon = getTurnIcon(step.turnType);
            const hasLevelTransition =
              Boolean(step.fromLevelName) || Boolean(step.toLevelName);

            return (
              <li key={`${step.stepNumber}-${step.nodeCode}-${idx}`}>
                <button
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'w-full text-left rounded-xl border p-4 transition-all flex items-start gap-4',
                    isCurrent
                      ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_25px_rgba(0,210,255,0.12)]'
                      : 'bg-black/40 border-white/10 hover:border-white/25 hover:bg-white/5',
                  )}
                >
                  <div
                    className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border',
                      isCurrent
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-white/5 border-white/10 text-zinc-400',
                    )}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-black/50 border border-white/10 text-cyan-300">
                          Step {step.stepNumber}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          {formatTurnTypeLabel(step.turnType)}
                        </span>
                        {isCurrent && (
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-400/20 text-cyan-200 border border-cyan-400/40">
                            Focused Step
                          </span>
                        )}
                      </div>
                      {step.nodeCode && (
                        <span className="font-mono text-[11px] text-zinc-400">
                          {step.nodeCode}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-white font-medium leading-snug">
                      {step.instructionText || 'Continue along designated walkway'}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-zinc-400">
                      <span>Segment: {formatDistanceMeters(step.distanceMeters)}</span>
                      <span>
                        Cumulative: {formatDistanceMeters(step.cumulativeDistanceMeters)}
                      </span>
                      <span>Est: {formatDurationSeconds(step.estimatedDurationSeconds)}</span>
                      {hasLevelTransition && (
                        <span className="inline-flex items-center gap-1 text-cyan-300">
                          <Layers className="w-3 h-3" />
                          {step.fromLevelName ?? 'Unknown level'} →{' '}
                          {step.toLevelName ?? 'Unknown level'}
                        </span>
                      )}
                    </div>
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
