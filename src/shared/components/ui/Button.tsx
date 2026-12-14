import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'violet';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'bg-[#00D9FF] text-[#080D18] font-semibold hover:bg-[#33E1FF] active:bg-[#00C4E6] shadow-sm border border-[#00D9FF]/60',
  secondary:
    'bg-surface-secondary text-text-primary border border-[rgba(130,144,168,0.28)] hover:border-[#00D9FF]/45 hover:bg-surface-elevated',
  ghost:
    'bg-transparent text-text-secondary border border-transparent hover:text-text-primary hover:bg-white/[0.05] hover:border-[rgba(130,144,168,0.18)]',
  danger:
    'bg-[#FF5D73]/15 text-[#FFB4BE] border border-[#FF5D73]/40 hover:bg-[#FF5D73]/25 hover:text-white',
  violet:
    'bg-[#A78BFA]/15 text-[#DDD2FE] border border-[#A78BFA]/40 hover:bg-[#A78BFA]/25 hover:text-white',
};

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'min-h-8 px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-10 px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'min-h-11 px-5 py-2.5 text-sm sm:text-base rounded-xl gap-2.5',
};

const ICON_SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-11 w-11 rounded-xl',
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
 * Primary action button aligned with StadiumX surface contrast and focus visibility rules.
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
        'inline-flex items-center justify-center font-headline tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] focus-visible:ring-offset-2 focus-visible:ring-offset-midnight disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer',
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

/**
 * Square touch-friendly icon button requiring an accessible label.
 */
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
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] focus-visible:ring-offset-2 focus-visible:ring-offset-midnight disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer shrink-0',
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
