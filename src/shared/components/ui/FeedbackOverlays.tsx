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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#030406]/85 backdrop-blur-lg"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'w-full rounded-t-3xl sm:rounded-3xl bg-[#111620] border border-white/[0.14] shadow-2xl overflow-hidden',
          maxWidthClassName,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/[0.08]">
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
            className="p-2 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto">{children}</div>

        {footer && (
          <div className="px-6 py-4 border-t border-white/[0.08] bg-[#0B0E14]/90 flex flex-wrap justify-end gap-2.5">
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
          className="h-12 rounded-2xl bg-[#121721]/90 border border-white/[0.06]"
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
        'rounded-3xl border border-white/[0.08] bg-[#0B0E14]/90 p-7 sm:p-9 text-center flex flex-col items-center justify-center gap-3',
        className,
      )}
    >
      <div className="w-11 h-11 rounded-2xl bg-[#141A24] border border-white/[0.1] flex items-center justify-center text-[#34D399]">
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
        'rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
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
          className="rounded-2xl bg-[#0B0E14]/95 border border-white/[0.08] px-4 py-3.5 min-w-0"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
            {item.label}
          </dt>
          <dd className="mt-1.5 text-sm font-semibold text-text-primary break-words">
            {item.value}
          </dd>
          {item.hint && (
            <p className="mt-1 font-mono text-[11px] text-text-secondary/80">{item.hint}</p>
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
        <p role="alert" className="text-xs text-[#FDA4AF]">
          {error}
        </p>
      )}
    </div>
  );
}
