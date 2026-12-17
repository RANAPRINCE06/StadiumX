import { AlertTriangle, CheckCircle2, FlaskConical, Info, ShieldAlert } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { formatNavigationError } from '../navigationUtils';

export interface NavigationStatusBannerProps {
  tone?: 'info' | 'warning' | 'error' | 'success' | 'simulation';
  title: string;
  message: string;
  code?: string;
  correlationId?: string;
  className?: string;
}

export function NavigationStatusBanner({
  tone = 'info',
  title,
  message,
  code,
  correlationId,
  className,
}: NavigationStatusBannerProps) {
  const toneStyles: Record<NonNullable<NavigationStatusBannerProps['tone']>, string> = {
    info: 'bg-[#10B981]/10 border-[#10B981]/30 text-[#D1FAE5]',
    warning: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-200',
    error: 'bg-red-950/50 border-red-500/40 text-red-200',
    success: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200',
    simulation: 'bg-amber-500/15 border-amber-400/50 text-amber-100',
  };

  const Icon =
    tone === 'error'
      ? ShieldAlert
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'success'
          ? CheckCircle2
          : tone === 'simulation'
            ? FlaskConical
            : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl border p-4 backdrop-blur-md flex items-start gap-3',
        toneStyles[tone],
        className,
      )}
    >
      <Icon className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider">{title}</h3>
          {code && (
            <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10 font-mono text-[10px] uppercase tracking-wider">
              {code}
            </span>
          )}
        </div>
        <p className="text-xs leading-relaxed opacity-90">{message}</p>
        {correlationId && (
          <p className="font-mono text-[10px] opacity-60">Correlation ID: {correlationId}</p>
        )}
      </div>
    </div>
  );
}

export function NavigationErrorAlert({
  error,
  className,
}: {
  error: unknown;
  className?: string;
}) {
  const formatted = formatNavigationError(error);
  return (
    <NavigationStatusBanner
      tone="error"
      title={formatted.title}
      message={formatted.message}
      code={formatted.code}
      correlationId={formatted.correlationId}
      className={className}
    />
  );
}

export function NavigationSkeletonBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading navigation data">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-12 rounded-xl bg-white/5 border border-white/5"
        />
      ))}
    </div>
  );
}
