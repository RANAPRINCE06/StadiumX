import { RotateCcw, ShieldAlert } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import type { DigitalTwinLoadError } from '../types/digitalTwin';

export interface DigitalTwinErrorStateProps {
  error: DigitalTwinLoadError;
  onRetry?: () => void;
  onSwitchTo2D?: () => void;
}

export function DigitalTwinErrorState({
  error,
  onRetry,
  onSwitchTo2D,
}: DigitalTwinErrorStateProps) {
  return (
    <div
      data-testid="digital-twin-error-state"
      className="rounded-2xl border border-red-500/30 bg-red-950/20 p-6 space-y-4"
    >
      <div className="flex items-center gap-2.5 text-red-200">
        <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
        <h3 className="font-headline font-bold text-sm uppercase tracking-wider">
          3D Viewer Unavailable
        </h3>
      </div>

      <NavigationStatusBanner
        tone="error"
        title={
          error.code === 'WEBGL_UNAVAILABLE'
            ? 'WebGL Hardware/Software Rendering Unavailable'
            : 'Failed to Load 3D Model Asset'
        }
        code={error.code}
        message={error.message}
      />

      <div className="flex flex-wrap items-center gap-2.5">
        {onRetry && error.code !== 'WEBGL_UNAVAILABLE' && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-cyan-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry Load
          </button>
        )}
        {onSwitchTo2D && (
          <button
            type="button"
            onClick={onSwitchTo2D}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/50 hover:bg-white/10 px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            Switch to 2D Spatial View
          </button>
        )}
      </div>
    </div>
  );
}
