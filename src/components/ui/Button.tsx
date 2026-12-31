import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#10B981] text-[#04130D] font-semibold hover:bg-[#34D399] active:scale-[0.98] border border-[#34D399]/30 shadow-[0_8px_22px_-12px_rgba(16,185,129,0.65)]',
  secondary:
    'bg-[#151D2E] text-[#F8FAFC] font-medium hover:bg-[#1D2840] hover:border-[#10B981]/40 active:scale-[0.98] border border-white/[0.10]',
  ghost:
    'bg-transparent text-[#94A3B8] font-medium hover:text-[#F8FAFC] hover:bg-white/[0.06] active:scale-[0.98] border border-transparent',
  danger:
    'bg-[#EF4444]/15 text-[#FCA5A5] font-medium hover:bg-[#EF4444]/25 active:scale-[0.98] border border-[#EF4444]/35',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-full gap-1.5',
  md: 'h-10 px-4 text-sm rounded-full gap-2',
  lg: 'h-11 px-5 text-sm rounded-full gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06080D] disabled:opacity-45 disabled:pointer-events-none cursor-pointer select-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="shrink-0 inline-flex">{rightIcon}</span>}
    </button>
  );
}
