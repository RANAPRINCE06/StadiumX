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
      className="rounded-2xl border border-cyan-500/25 bg-black/50 p-8 flex flex-col items-center justify-center text-center gap-3 min-h-[280px]"
    >
      <StadiumXLogo variant="icon" size="md" decorative />
      <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-white">
          {label}
        </p>
        <p className="text-[11px] text-zinc-400">
          Streaming verified glTF/GLB geometry in Three.js Y-up coordinate frame.
        </p>
      </div>
    </div>
  );
}
