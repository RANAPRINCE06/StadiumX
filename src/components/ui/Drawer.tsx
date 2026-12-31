import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  responsiveSheet?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  responsiveSheet = true,
  className,
  ariaLabel,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex',
        responsiveSheet
          ? 'items-end justify-center sm:items-stretch sm:justify-end'
          : 'items-stretch justify-end',
      )}
    >
      <div
        className="absolute inset-0 bg-[#030508]/75 backdrop-blur-xs transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        className={cn(
          'sx-sheet-up relative z-10 flex flex-col bg-[#101622] border-white/[0.10] text-[#F8FAFC] shadow-2xl',
          responsiveSheet
            ? 'w-full max-h-[82vh] rounded-t-3xl border-t sm:w-[376px] sm:max-h-full sm:h-full sm:rounded-none sm:border-t-0 sm:border-l'
            : 'w-full max-w-[376px] h-full border-l',
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[#94A3B8] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="rounded-full p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.08] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="border-t border-white/[0.08] px-5 py-3.5 shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

export const BottomSheet = Drawer;
