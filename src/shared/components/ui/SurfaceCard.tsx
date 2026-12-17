import type { HTMLAttributes, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export type SurfaceTone = 'default' | 'secondary' | 'elevated' | 'interactive' | 'subtle';
export type SurfacePadding = 'none' | 'sm' | 'md' | 'lg';

const TONE_CLASSES: Readonly<Record<SurfaceTone, string>> = {
  default: 'sx-surface',
  secondary:
    'bg-[#10141D]/90 border border-white/[0.08] shadow-[0_14px_36px_-18px_rgba(0,0,0,0.85)]',
  elevated: 'sx-surface-elevated',
  interactive: 'sx-surface-interactive',
  subtle: 'bg-[#090C11]/85 border border-white/[0.06]',
};

const PADDING_CLASSES: Readonly<Record<SurfacePadding, string>> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: SurfaceTone;
  padding?: SurfacePadding;
}

export function SurfaceCard({
  tone = 'default',
  padding = 'md',
  className,
  children,
  ...props
}: SurfaceCardProps) {
  return (
    <div
      className={cn('rounded-3xl', TONE_CLASSES[tone], PADDING_CLASSES[padding], className)}
      {...props}
    >
      {children}
    </div>
  );
}

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  breadcrumbs?: readonly BreadcrumbItem[];
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  breadcrumbs,
  badge,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-white/[0.08]',
        className,
      )}
    >
      <div className="space-y-2.5 min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1.5">
                  {index > 0 && (
                    <ChevronRight className="w-3.5 h-3.5 text-text-secondary/50" aria-hidden="true" />
                  )}
                  {crumb.onClick && !isLast ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="hover:text-[#34D399] transition-colors focus:outline-none focus-visible:underline"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className={cn(isLast && 'text-text-primary font-medium')}>
                      {crumb.label}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>
        )}

        {(eyebrow || badge) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {eyebrow && (
              <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#34D399]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                {eyebrow}
              </span>
            )}
            {badge}
          </div>
        )}

        <h1 className="font-headline text-2xl sm:text-3xl lg:text-[2.35rem] font-bold tracking-[-0.03em] text-text-primary leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-sm sm:text-base text-text-secondary max-w-3xl leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </header>
  );
}

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export function SectionHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-end justify-between gap-3',
        className,
      )}
    >
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#34D399]">
            {eyebrow}
          </p>
        )}
        <h2 className="font-headline text-lg sm:text-xl font-bold tracking-[-0.02em] text-text-primary">
          {title}
        </h2>
        {subtitle && (
          <p className="text-sm text-text-secondary leading-relaxed">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
