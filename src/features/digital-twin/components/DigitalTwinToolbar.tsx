import { Compass, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface DigitalTwinToolbarProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  onFitToView: () => void;
  showReferenceAxes: boolean;
  onToggleReferenceAxes: () => void;
  disabled?: boolean;
}

export function DigitalTwinToolbar({
  onZoomIn,
  onZoomOut,
  onResetCamera,
  onFitToView,
  showReferenceAxes,
  onToggleReferenceAxes,
  disabled = false,
}: DigitalTwinToolbarProps) {
  const btnClass =
    'inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/60 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';

  return (
    <div
      role="toolbar"
      aria-label="3D Digital Twin camera controls"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/50 px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onZoomIn}
          disabled={disabled}
          aria-label="Zoom in 3D camera"
          className={btnClass}
        >
          <ZoomIn className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          <span className="hidden sm:inline">Zoom In</span>
        </button>

        <button
          type="button"
          onClick={onZoomOut}
          disabled={disabled}
          aria-label="Zoom out 3D camera"
          className={btnClass}
        >
          <ZoomOut className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          <span className="hidden sm:inline">Zoom Out</span>
        </button>

        <button
          type="button"
          onClick={onFitToView}
          disabled={disabled}
          aria-label="Fit 3D model to view"
          className={btnClass}
        >
          <Maximize2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          <span>Fit Model</span>
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          disabled={disabled}
          aria-label="Reset 3D camera"
          className={btnClass}
        >
          <RotateCcw className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleReferenceAxes}
        aria-pressed={showReferenceAxes}
        aria-label="Toggle Three.js coordinate reference axes"
        className={cn(
          btnClass,
          showReferenceAxes && 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
        )}
      >
        <Compass className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Ref Axes</span>
      </button>
    </div>
  );
}
