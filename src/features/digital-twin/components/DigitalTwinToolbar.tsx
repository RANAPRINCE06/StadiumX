import {
  Compass,
  Eye,
  EyeOff,
  Grid,
  Maximize,
  Maximize2,
  Minimize,
  Moon,
  RotateCcw,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { DigitalTwinCameraPresetId } from '../types/digitalTwin';

export const CAMERA_PRESET_OPTIONS: ReadonlyArray<{
  id: DigitalTwinCameraPresetId;
  label: string;
  shortcut: string;
}> = [
  { id: 'isometric', label: 'Iso', shortcut: '1' },
  { id: 'front', label: 'Front', shortcut: '2' },
  { id: 'back', label: 'Back', shortcut: '3' },
  { id: 'left', label: 'Left', shortcut: '4' },
  { id: 'right', label: 'Right', shortcut: '5' },
  { id: 'top', label: 'Top', shortcut: '6' },
  { id: 'interior', label: 'Bowl', shortcut: '7' },
  { id: 'underside', label: 'Roof', shortcut: '8' },
];

export interface DigitalTwinToolbarProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  onFitToView: () => void;
  showReferenceAxes: boolean;
  onToggleReferenceAxes: () => void;
  activePreset?: DigitalTwinCameraPresetId;
  onSelectPreset?: (preset: DigitalTwinCameraPresetId) => void;
  showModel?: boolean;
  onToggleModelVisibility?: () => void;
  wireframe?: boolean;
  onToggleWireframe?: () => void;
  lightingMode?: 'daylight' | 'evening';
  onToggleLightingMode?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  disabled?: boolean;
}

export function DigitalTwinToolbar({
  onZoomIn,
  onZoomOut,
  onResetCamera,
  onFitToView,
  showReferenceAxes,
  onToggleReferenceAxes,
  activePreset = 'isometric',
  onSelectPreset,
  showModel = true,
  onToggleModelVisibility,
  wireframe = false,
  onToggleWireframe,
  lightingMode = 'daylight',
  onToggleLightingMode,
  isFullscreen = false,
  onToggleFullscreen,
  disabled = false,
}: DigitalTwinToolbarProps) {
  const btnClass =
    'inline-flex items-center gap-1.5 rounded-lg border border-[rgba(130,144,168,0.22)] bg-surface-primary hover:bg-surface-secondary hover:border-[#00D9FF]/45 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 text-xs font-medium text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer';

  return (
    <div
      role="toolbar"
      aria-label="3D Digital Twin camera controls"
      className="flex flex-col gap-2.5 rounded-2xl border border-[rgba(130,144,168,0.2)] bg-surface-primary/90 backdrop-blur-md px-3.5 py-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onZoomIn}
            disabled={disabled}
            aria-label="Zoom in 3D camera"
            className={btnClass}
          >
            <ZoomIn className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
            <span className="hidden sm:inline">Zoom In</span>
          </button>

          <button
            type="button"
            onClick={onZoomOut}
            disabled={disabled}
            aria-label="Zoom out 3D camera"
            className={btnClass}
          >
            <ZoomOut className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
            <span className="hidden sm:inline">Zoom Out</span>
          </button>

          <button
            type="button"
            onClick={onFitToView}
            disabled={disabled}
            aria-label="Fit 3D model to view"
            className={btnClass}
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
            <span>Fit Model</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            disabled={disabled}
            aria-label="Reset 3D camera"
            className={btnClass}
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onToggleModelVisibility && (
            <button
              type="button"
              onClick={onToggleModelVisibility}
              disabled={disabled}
              aria-pressed={showModel}
              aria-label={showModel ? 'Hide 3D model mesh' : 'Show 3D model mesh'}
              className={cn(
                btnClass,
                showModel && 'border-[#00D9FF]/45 bg-[#00D9FF]/12 text-[#8CEEFF]',
              )}
            >
              {showModel ? (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{showModel ? 'Model On' : 'Model Off'}</span>
            </button>
          )}

          {onToggleWireframe && (
            <button
              type="button"
              onClick={onToggleWireframe}
              disabled={disabled}
              aria-pressed={wireframe}
              aria-label="Toggle 3D wireframe inspection mode"
              className={cn(
                btnClass,
                wireframe && 'border-[#A78BFA]/55 bg-[#A78BFA]/15 text-[#DCD0FF]',
              )}
            >
              <Grid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Wireframe</span>
            </button>
          )}

          {onToggleLightingMode && (
            <button
              type="button"
              onClick={onToggleLightingMode}
              disabled={disabled}
              aria-pressed={lightingMode === 'evening'}
              aria-label={
                lightingMode === 'daylight'
                  ? 'Switch to stadium evening floodlight mode'
                  : 'Switch to stadium daylight mode'
              }
              className={cn(
                btnClass,
                lightingMode === 'evening' && 'border-[#FFB547]/50 bg-[#FFB547]/15 text-[#FFD796]',
              )}
            >
              {lightingMode === 'daylight' ? (
                <Sun className="w-3.5 h-3.5 text-[#FFB547]" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
              )}
              <span>{lightingMode === 'daylight' ? 'Daylight' : 'Evening'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleReferenceAxes}
            aria-pressed={showReferenceAxes}
            aria-label="Toggle Three.js coordinate reference axes"
            className={cn(
              btnClass,
              showReferenceAxes && 'border-[#00D9FF]/45 bg-[#00D9FF]/12 text-[#8CEEFF]',
            )}
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ref Axes</span>
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-pressed={isFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen 3D view' : 'Enter fullscreen 3D view'}
              className={btnClass}
            >
              {isFullscreen ? (
                <Minimize className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
              ) : (
                <Maximize className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Exit Full' : 'Fullscreen'}
              </span>
            </button>
          )}
        </div>
      </div>

      {onSelectPreset && (
        <div
          role="group"
          aria-label="3D camera angle presets"
          className="flex flex-wrap items-center gap-1.5 border-t border-[rgba(130,144,168,0.14)] pt-2"
        >
          <span className="font-mono text-[11px] uppercase tracking-wider text-text-secondary mr-1">
            Camera Angle:
          </span>
          {CAMERA_PRESET_OPTIONS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectPreset(preset.id)}
                aria-pressed={isActive}
                aria-label={`Switch camera to ${preset.label} preset (shortcut ${preset.shortcut})`}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] disabled:opacity-40 cursor-pointer',
                  isActive
                    ? 'border-[#00D9FF]/55 bg-[#00D9FF]/15 text-[#8CEEFF]'
                    : 'border-[rgba(130,144,168,0.18)] bg-surface-secondary/60 text-text-secondary hover:text-text-primary hover:border-[rgba(130,144,168,0.35)]',
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
