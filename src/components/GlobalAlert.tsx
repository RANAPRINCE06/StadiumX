import { useState, useEffect, useRef } from 'react';
import { ShieldAlert, Crosshair, Radio, AlertOctagon } from 'lucide-react';
import { useAppStore } from '@/shared/store/useAppStore';

export const DEMO_ALERT_EVENT = 'stadiumx:trigger-demo-alert';

export function triggerDemoGlobalAlert(): void {
  useAppStore.getState().triggerSimulatedAlert();
}

export default function GlobalAlert() {
  const alert = useAppStore((state) => state.simulatedAlert);
  const triggerSimulatedAlert = useAppStore((state) => state.triggerSimulatedAlert);
  const clearSimulatedAlert = useAppStore((state) => state.clearSimulatedAlert);
  const [isResolved, setIsResolved] = useState(false);
  const resolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleExplicitDemoEvent = () => {
      setIsResolved(false);
      triggerSimulatedAlert();
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && alert) {
        clearSimulatedAlert();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener(DEMO_ALERT_EVENT, handleExplicitDemoEvent);
      window.addEventListener('keydown', handleEscape);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener(DEMO_ALERT_EVENT, handleExplicitDemoEvent);
        window.removeEventListener('keydown', handleEscape);
      }
      if (resolveTimerRef.current) {
        clearTimeout(resolveTimerRef.current);
      }
    };
  }, [alert, triggerSimulatedAlert, clearSimulatedAlert]);

  const handleResolve = () => {
    setIsResolved(true);
    if (resolveTimerRef.current) {
      clearTimeout(resolveTimerRef.current);
    }
    resolveTimerRef.current = setTimeout(() => {
      clearSimulatedAlert();
      setIsResolved(false);
    }, 300);
  };

  if (!alert) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="global-alert-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl transition-opacity duration-300"
    >
      <div
        className={`relative z-10 max-w-2xl w-full max-h-[90vh] overflow-y-auto border-2 border-red-500 bg-[#0b0709] rounded-2xl shadow-[0_0_80px_rgba(239,68,68,0.35)] transition-all duration-300 ${
          isResolved ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        <div className="p-6 md:p-8 flex flex-col gap-6">
          <div className="flex items-center gap-4 border-b border-red-500/30 pb-5">
            <div className="bg-red-500/20 p-3.5 rounded-xl border border-red-500/50 shrink-0">
              <AlertOctagon className="w-8 h-8 text-red-400" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">
                LOCAL DRILL SIMULATION — NOT A LIVE INCIDENT
              </span>
              <h2
                id="global-alert-title"
                className="text-2xl md:text-3xl font-headline font-black text-red-400 tracking-tight uppercase leading-none"
              >
                {alert.title}
              </h2>
              <p className="text-zinc-400 font-mono text-xs tracking-wider uppercase mt-1">
                REF_ID: {alert.id} <span className="mx-1.5 text-red-500/40">|</span> TS: {alert.time}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="space-y-1">
              <span className="text-red-400/80 font-mono text-[10px] uppercase tracking-widest font-bold">
                Drill Scenario Details
              </span>
              <p className="text-zinc-200 text-sm leading-relaxed">{alert.details}</p>
            </div>

            <div className="bg-red-500/10 border border-red-500/25 p-4 rounded-xl flex justify-between items-center gap-4">
              <div className="flex flex-col">
                <span className="text-red-400/80 font-mono text-[10px] uppercase tracking-widest font-bold mb-1">
                  Drill Sector Reference
                </span>
                <span className="text-red-300 font-mono text-lg font-bold">{alert.location}</span>
              </div>
              <Crosshair className="text-red-400 w-8 h-8 shrink-0" aria-hidden="true" />
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-4 border-t border-red-500/30">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleResolve}
                className="bg-red-500 hover:bg-red-600 focus-visible:ring-2 focus-visible:ring-red-300 text-white py-3.5 px-5 font-mono font-bold text-xs tracking-wider uppercase transition-colors flex items-center justify-center gap-2 rounded-xl outline-none"
              >
                <ShieldAlert className="w-4 h-4" aria-hidden="true" /> Acknowledge Drill
              </button>
              <button
                type="button"
                onClick={handleResolve}
                className="bg-transparent hover:bg-white/5 border border-red-500/40 hover:border-red-400 focus-visible:ring-2 focus-visible:ring-red-300 text-red-300 py-3.5 px-5 font-mono font-bold text-xs tracking-wider uppercase transition-colors flex items-center justify-center gap-2 rounded-xl outline-none"
              >
                <Radio className="w-4 h-4" aria-hidden="true" /> Dismiss Simulation
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
