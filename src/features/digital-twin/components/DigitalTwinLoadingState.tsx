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
      className="sx-surface rounded-2xl border border-[#00D9FF]/25 p-8 flex flex-col items-center justify-center text-center gap-3 min-h-[320px]"
    >
      <StadiumXLogo variant="icon" size="md" decorative />
      <div className="w-10 h-10 rounded-xl bg-[#00D9FF]/12 border border-[#00D9FF]/35 flex items-center justify-center text-[#00D9FF]">
        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="font-headline text-sm font-semibold text-text-primary">
          {label}
        </p>
        <p className="text-xs text-text-secondary">
          Streaming stadium geometry in Three.js Y-up coordinate frame.
        </p>
      </div>
    </div>
  );
}
