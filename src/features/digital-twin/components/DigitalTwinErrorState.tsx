import { RotateCcw, ShieldAlert } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { Button, SurfaceCard } from '@/shared/components/ui';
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
    <SurfaceCard
      tone="default"
      padding="md"
      data-testid="digital-twin-error-state"
      className="border-[#FF5D73]/35 bg-[#FF5D73]/5 space-y-4"
    >
      <div className="flex items-center gap-2.5 text-[#FFA8B4]">
        <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
        <h3 className="font-headline font-semibold text-sm uppercase tracking-wider">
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
          <Button
            variant="primary"
            size="sm"
            onClick={onRetry}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Retry Load
          </Button>
        )}
        {onSwitchTo2D && (
          <Button variant="secondary" size="sm" onClick={onSwitchTo2D}>
            Switch to 2D Spatial View
          </Button>
        )}
      </div>
    </SurfaceCard>
  );
}
