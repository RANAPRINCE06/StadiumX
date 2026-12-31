import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

export type BadgeTone = 'neutral' | 'gold' | 'emerald' | 'amber' | 'rose';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-white/[0.06] text-[#CBD5E1] border-white/[0.10]',
  gold: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/35',
  emerald: 'bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/35',
  amber: 'bg-[#F59E0B]/14 text-[#FCD34D] border-[#F59E0B]/35',
  rose: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35',
};

export function Badge({
  tone = 'neutral',
  icon,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight',
        TONE_CLASSES[tone],
        className,
      )}
      {...rest}
    >
      {icon && <span className="shrink-0 inline-flex">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
