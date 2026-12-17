import { AlertTriangle, Ban, CheckCircle2, Clock3, Radio } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export function ValidationStatusBadge({
  status,
  className,
}: {
  status: string | null | undefined;
  className?: string;
}) {
  const normalized = (status ?? 'PENDING').trim().toUpperCase();
  const tone =
    normalized === 'VALIDATED'
      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
      : normalized === 'INVALID'
        ? 'bg-red-500/15 border-red-400/40 text-red-300'
        : 'bg-amber-500/15 border-amber-400/40 text-amber-200';

  const Icon =
    normalized === 'VALIDATED'
      ? CheckCircle2
      : normalized === 'INVALID'
        ? AlertTriangle
        : Clock3;

  return (
    <span
      data-validation-status={normalized}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
        tone,
        className,
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{normalized}</span>
    </span>
  );
}

export function LifecycleStateBadges({
  active,
  withdrawn,
}: {
  active: boolean;
  withdrawn: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {active && !withdrawn && (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/50 bg-[#10B981]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#A7F3D0]">
          <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />
          ACTIVE
        </span>
      )}
      {!active && !withdrawn && (
        <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          INACTIVE
        </span>
      )}
      {withdrawn && (
        <span className="inline-flex items-center gap-1 rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-red-300">
          <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
          WITHDRAWN
        </span>
      )}
    </div>
  );
}

export function AssetIntegrityBadge({
  status,
  className,
}: {
  status: string | null | undefined;
  className?: string;
}) {
  const normalized = (status ?? 'NO_ASSET').trim().toUpperCase();
  const tone =
    normalized === 'VERIFIED_INTEGRITY'
      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
      : normalized === 'STORED'
        ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#A7F3D0]'
        : normalized === 'CORRUPTED' || normalized === 'MISSING'
          ? 'bg-red-500/15 border-red-400/40 text-red-300'
          : 'bg-zinc-800 border-white/15 text-zinc-400';

  const Icon =
    normalized === 'VERIFIED_INTEGRITY'
      ? CheckCircle2
      : normalized === 'CORRUPTED' || normalized === 'MISSING'
        ? AlertTriangle
        : Clock3;

  return (
    <span
      data-integrity-status={normalized}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
        tone,
        className,
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{normalized}</span>
    </span>
  );
}
