import { History } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { cn } from '@/shared/lib/utils';
import type { StadiumDto } from '@/shared/types/venue';
import { formatTimestamp } from '../../governance/governanceUtils';
import type { Venue3DModelManifestDto } from '../../types/digitalTwin';
import {
  LifecycleStateBadges,
  ValidationStatusBadge,
} from './GovernanceStatusBadges';

export interface ManifestVersionHistoryPanelProps {
  stadium: StadiumDto;
  manifests: readonly Venue3DModelManifestDto[];
  selectedModelId: string | null;
  onSelectModel: (modelId: string) => void;
}

export function ManifestVersionHistoryPanel({
  stadium,
  manifests,
  selectedModelId,
  onSelectModel,
}: ManifestVersionHistoryPanelProps) {
  const ordered = [...manifests].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <section
      aria-label={`Version History for ${stadium.name}`}
      className="sx-surface rounded-2xl border border-[rgba(130,144,168,0.2)] p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
          <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
            Model Version History — {stadium.code}
          </h2>
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          {ordered.length} {ordered.length === 1 ? 'version' : 'versions'} recorded
        </span>
      </div>

      {ordered.length === 0 ? (
        <NavigationStatusBanner
          tone="info"
          title="No Historical Versions Recorded"
          message={`No 3D model versions have been registered for ${stadium.name}.`}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/35">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-zinc-400 bg-black/40">
                <th className="py-2.5 px-3">Version</th>
                <th className="py-2.5 px-3">Created</th>
                <th className="py-2.5 px-3">Provenance</th>
                <th className="py-2.5 px-3">Validation</th>
                <th className="py-2.5 px-3">Publication</th>
                <th className="py-2.5 px-3">Active / Withdrawn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {ordered.map((versionRow) => {
                const isSelected = versionRow.id === selectedModelId;
                return (
                  <tr
                    key={versionRow.id}
                    onClick={() => onSelectModel(versionRow.id)}
                    className={cn(
                      'cursor-pointer transition-colors hover:bg-white/5',
                      isSelected && 'bg-[#10B981]/10',
                    )}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-[#6EE7B7]">
                      <button
                        type="button"
                        onClick={() => onSelectModel(versionRow.id)}
                        className="hover:underline focus:outline-none focus-visible:underline"
                      >
                        v{versionRow.modelVersion}
                      </button>
                      <div className="font-sans text-[11px] font-normal text-zinc-300">
                        {versionRow.modelName}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-400">
                      {formatTimestamp(versionRow.createdAt)}
                    </td>
                    <td className="py-2.5 px-3">
                      <VenueProvenanceBadge status={versionRow.provenanceStatus} compact />
                    </td>
                    <td className="py-2.5 px-3">
                      <ValidationStatusBadge status={versionRow.validationStatus} />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-300">
                      {versionRow.publishedAt
                        ? `${formatTimestamp(versionRow.publishedAt)} (${versionRow.publishedBy ?? 'ADMIN'})`
                        : 'Unpublished'}
                    </td>
                    <td className="py-2.5 px-3">
                      <LifecycleStateBadges
                        active={versionRow.active}
                        withdrawn={versionRow.withdrawn}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
