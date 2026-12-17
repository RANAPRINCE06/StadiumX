import { Loader2 } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';

export function DigitalTwinLoadingState({
  label = 'Loading 3D Digital Twin asset...',
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="sx-surface rounded-3xl border border-[#10B981]/25 p-8 flex flex-col items-center justify-center text-center gap-3.5 min-h-[340px]"
    >
      <div className="relative flex items-center justify-center">
        <div className="w-11 h-11 rounded-full border-2 border-[#10B981]/25 border-t-[#10B981] flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-[#34D399] animate-spin" aria-hidden="true" />
        </div>
      </div>
      <div className="space-y-1">
        <p className="font-headline text-sm font-semibold text-text-primary flex items-center justify-center gap-2">
          <StadiumXLogo variant="icon" size="xs" decorative />
          <span>{label}</span>
        </p>
        <p className="text-xs text-text-secondary">
          Streaming stadium geometry in Three.js Y-up coordinate frame.
        </p>
      </div>
    </div>
  );
}
