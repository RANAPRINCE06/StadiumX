import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface ToastStackProps {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
}

const TOAST_STYLES: Readonly<Record<ToastItem['type'], string>> = {
  error: 'bg-[#1D1016]/95 border-[#F43F5E]/40 text-[#FFE4E6]',
  success: 'bg-[#091F18]/95 border-[#10B981]/45 text-[#D1FAE5]',
  warning: 'bg-[#201809]/95 border-[#F59E0B]/40 text-[#FEF3C7]',
  info: 'bg-[#121721]/95 border-white/[0.16] text-text-primary',
};

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-4 sm:right-6 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'error'
            ? ShieldAlert
            : toast.type === 'warning'
              ? AlertTriangle
              : toast.type === 'success'
                ? CheckCircle2
                : Info;

        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto rounded-2xl border p-4 backdrop-blur-2xl shadow-2xl flex items-start gap-3 transition-all duration-150',
              TOAST_STYLES[toast.type],
            )}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h4 className="font-headline font-semibold text-xs tracking-wide uppercase">
                {toast.title}
              </h4>
              <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label={`Dismiss ${toast.title}`}
              className="p-1 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
