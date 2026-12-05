import { ShieldCheck, AlertTriangle, FlaskConical, FileQuestion, FileEdit, Ban } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { cn } from '@/shared/lib/utils';
import type { ProvenanceStatus, VenueDataAvailabilityStatus } from '@/shared/types/venue';
import {
  getAvailabilityStatusText,
  getProvenanceBadgeMeta,
} from '../venueExplorerUtils';

export function VenueProvenanceBadge({
  status,
  compact = false,
  className,
}: {
  status: ProvenanceStatus | string | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  const meta = getProvenanceBadgeMeta(status);

  const toneClasses: Record<typeof meta.tone, string> = {
    verified: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300',
    estimated: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
    placeholder: 'bg-purple-500/15 border-purple-400/40 text-purple-200',
    unverified: 'bg-zinc-500/20 border-zinc-400/40 text-zinc-200',
    draft: 'bg-sky-500/15 border-sky-400/40 text-sky-200',
    rejected: 'bg-red-500/15 border-red-400/40 text-red-300',
  };

  const Icon =
    meta.tone === 'verified'
      ? ShieldCheck
      : meta.tone === 'estimated'
        ? AlertTriangle
        : meta.tone === 'placeholder'
          ? FlaskConical
          : meta.tone === 'draft'
            ? FileEdit
            : meta.tone === 'rejected'
              ? Ban
              : FileQuestion;

  return (
    <span
      data-provenance={meta.status}
      title={meta.description}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
        toneClasses[meta.tone],
        className,
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function VenueDataEmptyState({
  availability,
  entityLabel,
  title,
  message,
  className,
}: {
  availability?: VenueDataAvailabilityStatus | null;
  entityLabel: string;
  title?: string;
  message?: string;
  className?: string;
}) {
  const fallback = getAvailabilityStatusText(availability, entityLabel);
  const resolvedTone =
    availability === 'unavailable'
      ? 'error'
      : availability === 'unverified_only'
        ? 'warning'
        : 'info';

  return (
    <NavigationStatusBanner
      tone={resolvedTone}
      title={title ?? fallback.title}
      message={message ?? fallback.message}
      className={className}
    />
  );
}
