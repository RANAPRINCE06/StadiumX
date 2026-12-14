import { useEffect, useId, type ReactNode } from 'react';
import { AlertTriangle, Inbox, RefreshCw, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from './Button';

export interface DialogPanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClassName?: string;
}

/**
 * Accessible modal / mobile-friendly confirmation sheet supporting Escape dismissal.
 */
export function DialogPanel({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClassName = 'max-w-lg',
}: DialogPanelProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#040812]/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'w-full rounded-t-2xl sm:rounded-2xl bg-surface-elevated border border-[rgba(130,144,168,0.28)] shadow-2xl overflow-hidden',
          maxWidthClassName,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[rgba(130,144,168,0.16)]">
          <div className="space-y-1">
            <h2 id={titleId} className="font-headline text-lg font-bold text-text-primary">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-xs sm:text-sm text-text-secondary">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto">{children}</div>

        {footer && (
          <div className="px-5 py-4 border-t border-[rgba(130,144,168,0.16)] bg-surface-primary/80 flex flex-wrap justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export interface SkeletonBlockProps {
  rows?: number;
  className?: string;
}

/**
 * Calm shimmer skeleton aligned with StadiumX primary and secondary surface tones.
 */
export function SkeletonBlock({ rows = 3, className }: SkeletonBlockProps) {
  return (
    <div
      className={cn('space-y-3 animate-pulse', className)}
      aria-busy="true"
      aria-label="Loading content"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-12 rounded-xl bg-surface-secondary/75 border border-[rgba(130,144,168,0.1)]"
        />
      ))}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/**
 * Deliberate, clear empty state when data is unavailable or unpublished.
 */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[rgba(130,144,168,0.2)] bg-surface-primary/80 p-6 sm:p-8 text-center flex flex-col items-center justify-center gap-3',
        className,
      )}
    >
      <div className="w-11 h-11 rounded-xl bg-surface-secondary border border-[rgba(130,144,168,0.2)] flex items-center justify-center text-[#00D9FF]">
        {icon ?? <Inbox className="w-5 h-5" aria-hidden="true" />}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="font-headline text-base font-semibold text-text-primary">{title}</h3>
        <p className="text-sm text-text-secondary leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

/**
 * Honest error surface preserving context and offering optional recovery.
 */
export function ErrorState({
  title = 'Service Temporarily Unavailable',
  message,
  onRetry,
  retryLabel = 'Try Again',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-2xl border border-[#FFB547]/35 bg-[#FFB547]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#FFB547] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="font-headline text-sm font-semibold text-text-primary">{title}</h3>
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export interface DataListItem {
  id: string;
  label: string;
  value: ReactNode;
  hint?: string;
}

export interface DataListProps {
  items: readonly DataListItem[];
  columns?: 1 | 2 | 3;
  className?: string;
}

/**
 * Responsive key-value data list usable cleanly on mobile stacks and desktop grids.
 */
export function DataList({ items, columns = 2, className }: DataListProps) {
  const columnClasses =
    columns === 1
      ? 'grid-cols-1'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2';

  return (
    <dl className={cn('grid gap-3', columnClasses, className)}>
      {items.map((item) => (
        <div
          key={item.id}
          className="rounded-xl bg-surface-primary/90 border border-[rgba(130,144,168,0.16)] px-3.5 py-3 min-w-0"
        >
          <dt className="text-xs font-medium text-text-secondary">{item.label}</dt>
          <dd className="mt-1 text-sm font-semibold text-text-primary break-words">
            {item.value}
          </dd>
          {item.hint && (
            <p className="mt-0.5 font-mono text-[11px] text-text-secondary/80">{item.hint}</p>
          )}
        </div>
      ))}
    </dl>
  );
}

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Accessible form control wrapper linking label, optional helper text, and validation error.
 */
export function FormField({
  id,
  label,
  hint,
  error,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={id}
        className="block text-xs font-medium text-text-secondary"
      >
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-text-secondary/80">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-[#FF5D73]">
          {error}
        </p>
      )}
    </div>
  );
}
