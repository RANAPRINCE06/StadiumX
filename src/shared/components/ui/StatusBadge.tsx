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
  neutral: 'bg-white/[0.04] text-text-secondary border-white/[0.12]',
  info: 'bg-sky-500/12 text-sky-200 border-sky-400/30',
  violet: 'bg-[#F59E0B]/14 text-[#FDE68A] border-[#F59E0B]/35',
  success: 'bg-[#10B981]/14 text-[#6EE7B7] border-[#10B981]/35',
  warning: 'bg-[#F59E0B]/14 text-[#FCD34D] border-[#F59E0B]/40',
  error: 'bg-[#F43F5E]/14 text-[#FDA4AF] border-[#F43F5E]/40',
};

const DOT_CLASSES: Readonly<Record<StatusTone, string>> = {
  neutral: 'bg-text-secondary',
  info: 'bg-sky-400',
  violet: 'bg-[#F59E0B]',
  success: 'bg-[#10B981]',
  warning: 'bg-[#F59E0B]',
  error: 'bg-[#F43F5E]',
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
  info: 'bg-[#10B981]/10 border-[#10B981]/30 text-[#D1FAE5]',
  success: 'bg-[#10B981]/12 border-[#10B981]/35 text-[#D1FAE5]',
  warning: 'bg-[#F59E0B]/12 border-[#F59E0B]/35 text-[#FEF3C7]',
  error: 'bg-[#F43F5E]/12 border-[#F43F5E]/35 text-[#FFE4E6]',
};

export interface StatusBannerProps {
  tone?: Exclude<StatusTone, 'neutral' | 'violet'>;
  title: string;
  message: string;
  action?: ReactNode;
  className?: string;
}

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
        'rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 backdrop-blur-md',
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
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-[#171D2A] border border-white/[0.15] text-[11px] text-text-primary whitespace-nowrap shadow-xl z-40"
        >
          {content}
        </span>
      )}
    </span>
  );
}
