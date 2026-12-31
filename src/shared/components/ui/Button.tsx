import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'violet';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'bg-[#10B981] text-[#04130D] font-semibold hover:bg-[#34D399] active:scale-[0.98] border border-[#34D399]/30 shadow-[0_8px_22px_-12px_rgba(16,185,129,0.65)]',
  secondary:
    'bg-[#151D2E] text-[#F8FAFC] border border-white/[0.10] hover:border-[#10B981]/45 hover:bg-[#1D2840] active:scale-[0.98]',
  ghost:
    'bg-transparent text-[#94A3B8] border border-transparent hover:text-[#F8FAFC] hover:bg-white/[0.06] hover:border-white/[0.08] active:scale-[0.98]',
  danger:
    'bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35 hover:bg-[#EF4444]/25 hover:text-white active:scale-[0.98]',
  violet:
    'bg-[#F59E0B]/15 text-[#FCD34D] border border-[#F59E0B]/35 hover:bg-[#F59E0B]/25 hover:text-white active:scale-[0.98]',
};

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'min-h-8 px-3.5 py-1.5 text-xs rounded-full gap-1.5',
  md: 'min-h-10 px-4.5 py-2 text-sm rounded-full gap-2',
  lg: 'min-h-11 px-6 py-2.5 text-sm sm:text-base rounded-full gap-2.5',
};

const ICON_SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'h-8 w-8 rounded-full',
  md: 'h-10 w-10 rounded-full',
  lg: 'h-11 w-11 rounded-full',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

/**
 * StadiumX broadcast-grade capsule button aligned with dark-obsidian contrast rules.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-headline tracking-tight transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06080D] disabled:opacity-45 disabled:pointer-events-none select-none cursor-pointer',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex">{rightIcon}</span>
      )}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function IconButton({
  variant = 'ghost',
  size = 'md',
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      disabled={Boolean(disabled || loading)}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06080D] disabled:opacity-45 disabled:pointer-events-none select-none cursor-pointer',
        VARIANT_CLASSES[variant],
        ICON_SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      ) : (
        children
      )}
    </button>
  );
}
