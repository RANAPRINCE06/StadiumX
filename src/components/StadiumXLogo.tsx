import { cn } from '@/shared/lib/utils';

export type StadiumXLogoVariant = 'full' | 'compact' | 'icon';
export type StadiumXLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface StadiumXLogoProps {
  variant?: StadiumXLogoVariant;
  size?: StadiumXLogoSize;
  alt?: string;
  decorative?: boolean;
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
  imageClassName?: string;
}

export const STADIUMX_LOGO_ASSETS = {
  full: '/assets/stadiumx-logo.png',
  mark: '/assets/stadiumx-mark.png',
} as const;

const FULL_IMAGE_SIZE_CLASSES: Readonly<Record<StadiumXLogoSize, string>> = {
  xs: 'h-7 w-auto',
  sm: 'h-9 w-auto',
  md: 'h-12 w-auto',
  lg: 'h-16 w-auto',
  xl: 'h-24 w-auto sm:h-28',
};

const MARK_SIZE_CLASSES: Readonly<Record<StadiumXLogoSize, string>> = {
  xs: 'h-6 w-6',
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
  xl: 'h-16 w-16',
};

const WORDMARK_SIZE_CLASSES: Readonly<Record<StadiumXLogoSize, string>> = {
  xs: 'text-sm',
  sm: 'text-base',
  md: 'text-xl',
  lg: 'text-2xl',
  xl: 'text-3xl',
};

export function StadiumXLogo({
  variant = 'full',
  size = 'md',
  alt = 'StadiumX 3D Digital Stadium Logo',
  decorative = false,
  showWordmark = variant !== 'icon',
  subtitle,
  className,
  imageClassName,
}: StadiumXLogoProps) {
  const imgAlt = decorative ? '' : alt;

  if (variant === 'icon') {
    return (
      <span
        className={cn(
          'inline-flex items-center justify-center shrink-0 select-none',
          className,
        )}
      >
        <img
          src={STADIUMX_LOGO_ASSETS.mark}
          alt={imgAlt}
          aria-hidden={decorative || undefined}
          className={cn(
            'object-contain select-none drop-shadow-[0_0_10px_rgba(0,210,255,0.28)]',
            MARK_SIZE_CLASSES[size],
            imageClassName,
          )}
        />
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
        <img
          src={STADIUMX_LOGO_ASSETS.mark}
          alt={imgAlt}
          aria-hidden={decorative || undefined}
          className={cn(
            'object-contain shrink-0 drop-shadow-[0_0_12px_rgba(0,210,255,0.32)]',
            MARK_SIZE_CLASSES[size],
            imageClassName,
          )}
        />
        {showWordmark && (
          <span className="flex flex-col leading-none">
            <span
              className={cn(
                'font-headline font-black tracking-tighter text-white',
                WORDMARK_SIZE_CLASSES[size],
              )}
            >
              STADIUM<span className="text-cyan-400">X</span>
            </span>
            {subtitle && (
              <span className="text-[9px] text-zinc-400 font-mono font-bold tracking-[0.2em] uppercase mt-1">
                {subtitle}
              </span>
            )}
          </span>
        )}
      </span>
    );
  }

  // Full variant: preserves panoramic 3D StadiumX arena illustration + optional clean lockup
  return (
    <span className={cn('inline-flex flex-col items-start select-none', className)}>
      <span className="inline-flex items-center gap-3">
        <img
          src={STADIUMX_LOGO_ASSETS.full}
          alt={imgAlt}
          aria-hidden={decorative || undefined}
          className={cn(
            'object-contain shrink-0 drop-shadow-[0_6px_18px_rgba(0,210,255,0.28)]',
            FULL_IMAGE_SIZE_CLASSES[size],
            imageClassName,
          )}
        />
        {showWordmark && (
          <span className="flex flex-col leading-none">
            <span
              className={cn(
                'font-headline font-black tracking-tighter text-white',
                WORDMARK_SIZE_CLASSES[size],
              )}
            >
              STADIUM<span className="text-cyan-400">X</span>
            </span>
            {subtitle && (
              <span className="text-[10px] text-zinc-400 font-mono font-bold tracking-[0.18em] uppercase mt-1">
                {subtitle}
              </span>
            )}
          </span>
        )}
      </span>
    </span>
  );
}

export default StadiumXLogo;
