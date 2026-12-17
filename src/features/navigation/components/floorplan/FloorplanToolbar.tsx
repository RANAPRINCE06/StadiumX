import { Layers, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { StadiumLevelDto } from '@/shared/types/navigation';
import { MAX_FLOORPLAN_ZOOM, MIN_FLOORPLAN_ZOOM } from './floorplanGeometry';

export interface FloorplanToolbarProps {
  levels: readonly StadiumLevelDto[];
  selectedLevelId: string | null;
  onSelectLevel: (levelId: string | null) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToView: () => void;
  hasGeometry: boolean;
}

export function FloorplanToolbar({
  levels,
  selectedLevelId,
  onSelectLevel,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToView,
  hasGeometry,
}: FloorplanToolbarProps) {
  const activeLevel = levels.find((lvl) => lvl.id === selectedLevelId) ?? null;

  return (
    <div className="flex flex-col gap-3 border-b border-white/10 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
          <Layers className="w-4 h-4 text-[#34D399]" />
          <span className="uppercase tracking-wider text-zinc-400">Active View:</span>
          <span className="font-bold text-white">
            {activeLevel
              ? `Level ${activeLevel.levelIndex} · ${activeLevel.name}`
              : 'All Venue Levels'}
          </span>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="toolbar"
          aria-label="Floorplan zoom and viewport controls"
        >
          <span className="px-2 py-1 rounded bg-black/50 border border-white/10 font-mono text-[10px] text-[#6EE7B7] mr-1">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={onZoomOut}
            disabled={!hasGeometry || zoom <= MIN_FLOORPLAN_ZOOM}
            aria-label="Zoom out floorplan"
            title="Zoom out"
            className="p-2 rounded-lg border border-white/10 bg-black/50 text-zinc-300 hover:text-white hover:border-[#10B981]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            disabled={!hasGeometry || zoom >= MAX_FLOORPLAN_ZOOM}
            aria-label="Zoom in floorplan"
            title="Zoom in"
            className="p-2 rounded-lg border border-white/10 bg-black/50 text-zinc-300 hover:text-white hover:border-[#10B981]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            disabled={!hasGeometry}
            aria-label="Reset zoom"
            title="Reset zoom"
            className="px-2.5 py-1.5 rounded-full border border-white/10 bg-black/50 text-zinc-300 hover:text-white hover:border-[#10B981]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onFitToView}
            disabled={!hasGeometry}
            aria-label="Fit graph to view"
            title="Fit graph to view"
            className="px-2.5 py-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 text-[#6EE7B7] hover:bg-[#10B981]/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Fit
          </button>
        </div>
      </div>

      {levels.length > 0 && (
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Floorplan stadium level switcher"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedLevelId === null}
            onClick={() => onSelectLevel(null)}
            className={cn(
              'px-3 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-wider border transition-colors',
              selectedLevelId === null
                ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#A7F3D0] font-bold'
                : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white hover:border-white/25',
            )}
          >
            All Levels
          </button>
          {levels.map((level) => {
            const isSelected = selectedLevelId === level.id;
            return (
              <button
                key={level.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectLevel(level.id)}
                className={cn(
                  'px-3 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-wider border transition-colors',
                  isSelected
                    ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#A7F3D0] font-bold'
                    : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white hover:border-white/25',
                )}
              >
                L{level.levelIndex}: {level.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
