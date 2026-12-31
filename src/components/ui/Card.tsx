import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib/utils';

export type CardTone = 'default' | 'elevated' | 'muted';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: 'bg-[#101622] border border-white/[0.08]',
  elevated: 'bg-[#151D2E] border border-white/[0.12]',
  muted: 'bg-[#0B0F18] border border-white/[0.06]',
};

const PAD_CLASSES = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6 sm:p-8',
} as const;

export function Card({
  tone = 'default',
  interactive = false,
  padding = 'md',
  className,
  ...rest
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl text-[#F8FAFC]',
        TONE_CLASSES[tone],
        PAD_CLASSES[padding],
        interactive && 'anim-card-hover',
        className,
      )}
      {...rest}
    />
  );
}
