import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export type StatusTone =
  | 'neutral'
  | 'info'
  | 'violet'
  | 'success'
  | 'warning'
  | 'error';

const BADGE_CLASSES: Readonly<Record<StatusTone, string>> = {
  neutral: 'bg-surface-secondary text-text-secondary border-[rgba(130,144,168,0.25)]',
  info: 'bg-[#00D9FF]/12 text-[#8CEEFF] border-[#00D9FF]/35',
  violet: 'bg-[#A78BFA]/15 text-[#DCD0FF] border-[#A78BFA]/35',
  success: 'bg-[#16C784]/14 text-[#7AE8BE] border-[#16C784]/35',
  warning: 'bg-[#FFB547]/15 text-[#FFD796] border-[#FFB547]/40',
  error: 'bg-[#FF5D73]/15 text-[#FFA8B4] border-[#FF5D73]/40',
};

const DOT_CLASSES: Readonly<Record<StatusTone, string>> = {
  neutral: 'bg-text-secondary',
  info: 'bg-[#00D9FF]',
  violet: 'bg-[#A78BFA]',
  success: 'bg-[#16C784]',
  warning: 'bg-[#FFB547]',
  error: 'bg-[#FF5D73]',
};

export interface StatusBadgeProps {
  tone?: StatusTone;
  children: ReactNode;
  icon?: ReactNode;
  dot?: boolean;
  pulse?: boolean;
  title?: string;
  className?: string;
}

/**
 * Semantic status pill communicating verification, availability, or readiness clearly.
 */
export function StatusBadge({
  tone = 'neutral',
  children,
  icon,
  dot = false,
  pulse = false,
  title,
  className,
}: StatusBadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight',
        BADGE_CLASSES[tone],
        className,
      )}
    >
      {dot && (
        <span
          className={cn(
            'w-1.5 h-1.5 rounded-full shrink-0',
            DOT_CLASSES[tone],
            pulse && 'animate-pulse',
          )}
          aria-hidden="true"
        />
      )}
      {icon && <span className="shrink-0 inline-flex">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

const BANNER_TONES: Readonly<Record<Exclude<StatusTone, 'neutral' | 'violet'>, string>> = {
  info: 'bg-[#00D9FF]/10 border-[#00D9FF]/30 text-[#D7F7FF]',
  success: 'bg-[#16C784]/10 border-[#16C784]/30 text-[#D6FAEC]',
  warning: 'bg-[#FFB547]/12 border-[#FFB547]/35 text-[#FFE8C2]',
  error: 'bg-[#FF5D73]/12 border-[#FF5D73]/35 text-[#FFD7DD]',
};

export interface StatusBannerProps {
  tone?: Exclude<StatusTone, 'neutral' | 'violet'>;
  title: string;
  message: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Inline status callout for honest disclosures, warnings, and actionable feedback.
 */
export function StatusBanner({
  tone = 'info',
  title,
  message,
  action,
  className,
}: StatusBannerProps) {
  const Icon =
    tone === 'error'
      ? ShieldAlert
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'success'
          ? CheckCircle2
          : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
        BANNER_TONES[tone],
        className,
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 min-w-0">
          <p className="font-headline text-sm font-semibold text-text-primary">{title}</p>
          <p className="text-xs sm:text-sm opacity-90 leading-relaxed">{message}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export interface TooltipProps {
  content: string;
  children: ReactNode;
  className?: string;
}

/**
 * Lightweight hover & keyboard-focus tooltip without heavy portal overhead.
 */
export function Tooltip({ content, children, className }: TooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 whitespace-nowrap rounded-lg bg-surface-elevated border border-[rgba(130,144,168,0.3)] px-2.5 py-1 text-xs text-text-primary shadow-lg"
        >
          {content}
        </span>
      )}
    </span>
  );
}
