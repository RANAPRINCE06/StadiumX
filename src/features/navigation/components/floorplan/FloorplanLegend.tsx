export interface FloorplanLegendProps {
  isSimulationRoute?: boolean;
  hasNonVerifiedData?: boolean;
}

export function FloorplanLegend({
  isSimulationRoute = false,
  hasNonVerifiedData = false,
}: FloorplanLegendProps) {
  return (
    <div
      className="rounded-xl bg-black/50 border border-white/10 p-3.5 text-[10px] font-mono text-zinc-300 space-y-2.5"
      aria-label="Floorplan symbol and edge legend"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="uppercase tracking-widest text-zinc-500 font-bold">Edges:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0.5 bg-slate-400 inline-block" />
          Walkway
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0 border-t-2 border-dashed border-amber-300 inline-block" />
          Stairs
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0 border-t-2 border-dotted border-violet-300 inline-block" />
          Elevator
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0 border-t-2 border-dashed border-emerald-300 inline-block" />
          Ramp
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0 border-t-2 border-dashed border-sky-300 inline-block" />
          Escalator
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0 border-t-2 border-dashed border-red-400 inline-block" />
          Restricted / Closed
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="uppercase tracking-widest text-zinc-500 font-bold">Markers:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
          Origin
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" />
          Destination
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={`w-5 h-1 rounded inline-block ${
              isSimulationRoute ? 'bg-amber-400' : 'bg-cyan-400'
            }`}
          />
          {isSimulationRoute ? 'Simulation Route' : 'Calculated Route'}
        </span>
        {hasNonVerifiedData && (
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full border border-dashed border-amber-300 inline-block" />
            Non-Verified / Placeholder
          </span>
        )}
      </div>
    </div>
  );
}
