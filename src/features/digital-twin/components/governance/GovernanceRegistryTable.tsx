import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { cn } from '@/shared/lib/utils';
import type { StadiumDto } from '@/shared/types/venue';
import {
  formatBytes,
  formatTimestamp,
  paginateManifests,
  type RegistryFilters,
  type RegistryQuickView,
} from '../../governance/governanceUtils';
import type { Venue3DModelManifestDto } from '../../types/digitalTwin';
import {
  LifecycleStateBadges,
  ValidationStatusBadge,
} from './GovernanceStatusBadges';

const QUICK_VIEWS: ReadonlyArray<{ id: RegistryQuickView; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Drafts' },
  { id: 'pending_validation', label: 'Pending Validation' },
  { id: 'verified', label: 'Verified' },
  { id: 'published', label: 'Published' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'withdrawn', label: 'Withdrawn' },
  { id: 'historical', label: 'Historical Versions' },
];

export interface GovernanceRegistryTableProps {
  stadium: StadiumDto;
  manifests: readonly Venue3DModelManifestDto[];
  totalUnfilteredCount: number;
  selectedModelId: string | null;
  onSelectModel: (modelId: string) => void;
  filters: RegistryFilters;
  onChangeFilters: (next: RegistryFilters) => void;
  page: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  onOpenRegister?: () => void;
  isLoading: boolean;
  error: unknown;
}

export function GovernanceRegistryTable({
  stadium,
  manifests,
  totalUnfilteredCount,
  selectedModelId,
  onSelectModel,
  filters,
  onChangeFilters,
  page,
  pageSize = 8,
  onPageChange,
  onOpenRegister,
  isLoading,
  error,
}: GovernanceRegistryTableProps) {
  const { items, totalItems, totalPages, safePage } = paginateManifests(
    manifests,
    page,
    pageSize,
  );

  return (
    <section
      aria-label={`3D Model Manifest Registry for ${stadium.name}`}
      className="sx-surface rounded-2xl border border-[rgba(130,144,168,0.2)] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-headline font-bold text-sm uppercase tracking-wider text-white">
            Manifest Registry
          </h2>
          <p className="text-[11px] font-mono text-zinc-400">
            Showing {totalItems} of {totalUnfilteredCount} manifest records for {stadium.code}
          </p>
        </div>

        {onOpenRegister && (
          <button
            type="button"
            onClick={onOpenRegister}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] hover:bg-[#34D399] text-[#03140D] font-headline font-bold text-xs uppercase tracking-wider px-4 py-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Register Draft Manifest
          </button>
        )}
      </div>

      {/* Quick Lifecycle Tabs */}
      <div
        role="tablist"
        aria-label="Manifest lifecycle category filters"
        className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3"
      >
        {QUICK_VIEWS.map((view) => {
          const isSelected = filters.quickView === view.id;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                onChangeFilters({ ...filters, quickView: view.id });
                onPageChange(1);
              }}
              className={cn(
                'rounded-full px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                isSelected
                  ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#A7F3D0]'
                  : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white hover:border-white/25',
              )}
            >
              {view.label}
            </button>
          );
        })}
      </div>

      {/* Search & Multi-Facet Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="sm:col-span-2 relative">
          <label htmlFor="governance-search" className="sr-only">
            Search manifests
          </label>
          <Search
            className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="governance-search"
            type="search"
            placeholder="Search name, version, checksum, URL..."
            value={filters.search}
            onChange={(e) => {
              onChangeFilters({ ...filters, search: e.target.value });
              onPageChange(1);
            }}
            className="w-full rounded-xl bg-black/60 border border-white/15 pl-9 pr-3 py-2 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          />
        </div>

        <div>
          <label htmlFor="filter-provenance" className="sr-only">
            Filter by provenance status
          </label>
          <select
            id="filter-provenance"
            aria-label="Filter by provenance status"
            value={filters.provenanceStatus}
            onChange={(e) => {
              onChangeFilters({ ...filters, provenanceStatus: e.target.value });
              onPageChange(1);
            }}
            className="w-full rounded-xl bg-black/60 border border-white/15 px-2.5 py-2 text-[11px] font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="ALL">All Provenance</option>
            <option value="DRAFT">DRAFT</option>
            <option value="ESTIMATED">ESTIMATED</option>
            <option value="PLACEHOLDER">PLACEHOLDER</option>
            <option value="UNVERIFIED">UNVERIFIED</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-validation" className="sr-only">
            Filter by validation status
          </label>
          <select
            id="filter-validation"
            aria-label="Filter by validation status"
            value={filters.validationStatus}
            onChange={(e) => {
              onChangeFilters({ ...filters, validationStatus: e.target.value });
              onPageChange(1);
            }}
            className="w-full rounded-xl bg-black/60 border border-white/15 px-2.5 py-2 text-[11px] font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="ALL">All Validation</option>
            <option value="PENDING">PENDING</option>
            <option value="VALIDATED">VALIDATED</option>
            <option value="INVALID">INVALID</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-format" className="sr-only">
            Filter by file format
          </label>
          <select
            id="filter-format"
            aria-label="Filter by file format"
            value={filters.assetFormat}
            onChange={(e) => {
              onChangeFilters({ ...filters, assetFormat: e.target.value });
              onPageChange(1);
            }}
            className="w-full rounded-xl bg-black/60 border border-white/15 px-2.5 py-2 text-[11px] font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="ALL">All Formats</option>
            <option value="GLB">GLB</option>
            <option value="GLTF">GLTF</option>
          </select>
        </div>

        <div className="flex gap-2">
          <select
            id="filter-active"
            aria-label="Filter by active state"
            value={filters.activeState}
            onChange={(e) => {
              onChangeFilters({
                ...filters,
                activeState: e.target.value as RegistryFilters['activeState'],
              });
              onPageChange(1);
            }}
            className="w-1/2 rounded-xl bg-black/60 border border-white/15 px-2 py-2 text-[11px] font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="all">Active: Any</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive</option>
          </select>
          <select
            id="filter-withdrawn"
            aria-label="Filter by withdrawn state"
            value={filters.withdrawnState}
            onChange={(e) => {
              onChangeFilters({
                ...filters,
                withdrawnState: e.target.value as RegistryFilters['withdrawnState'],
              });
              onPageChange(1);
            }}
            className="w-1/2 rounded-xl bg-black/60 border border-white/15 px-2 py-2 text-[11px] font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <option value="all">Status: Any</option>
            <option value="non_withdrawn">Not Withdrawn</option>
            <option value="withdrawn_only">Withdrawn</option>
          </select>
        </div>
      </div>

      {isLoading && <NavigationSkeletonBlock rows={4} />}

      {!isLoading && error ? <NavigationErrorAlert error={error} /> : null}

      {!isLoading && !error && totalUnfilteredCount === 0 && (
        <NavigationStatusBanner
          tone="info"
          title="No 3D Model Manifests Registered"
          message={`No 3D model manifest records exist for ${stadium.name} (${stadium.code}). Register a draft manifest reference to begin technical validation and provenance verification.`}
        />
      )}

      {!isLoading && !error && totalUnfilteredCount > 0 && items.length === 0 && (
        <NavigationStatusBanner
          tone="info"
          title="No Matching Manifests"
          message="No registered manifests match the active search or filter criteria."
        />
      )}

      {!isLoading && !error && items.length > 0 && (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/35">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-zinc-400 bg-black/40">
                  <th className="py-3 px-3">Model / Version</th>
                  <th className="py-3 px-3">Format &amp; Size</th>
                  <th className="py-3 px-3">Provenance</th>
                  <th className="py-3 px-3">Validation</th>
                  <th className="py-3 px-3">Lifecycle</th>
                  <th className="py-3 px-3">Frame &amp; Checksum</th>
                  <th className="py-3 px-3">Audit Timestamps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {items.map((m) => {
                  const isSelected = m.id === selectedModelId;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => onSelectModel(m.id)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-white/5',
                        isSelected && 'bg-[#10B981]/10',
                      )}
                    >
                      <td className="py-3 px-3 align-top">
                        <button
                          type="button"
                          onClick={() => onSelectModel(m.id)}
                          className="text-left focus:outline-none focus-visible:underline"
                        >
                          <div className="font-semibold text-white">{m.modelName}</div>
                          <div className="font-mono text-[11px] text-[#6EE7B7]">
                            v{m.modelVersion}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 align-top font-mono text-[11px] text-zinc-200">
                        <div>{m.assetFormat}</div>
                        <div className="text-zinc-400">{formatBytes(m.assetSizeBytes)}</div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <VenueProvenanceBadge status={m.provenanceStatus} compact />
                      </td>
                      <td className="py-3 px-3 align-top">
                        <ValidationStatusBadge status={m.validationStatus} />
                      </td>
                      <td className="py-3 px-3 align-top">
                        <LifecycleStateBadges
                          active={m.active}
                          withdrawn={m.withdrawn}
                        />
                      </td>
                      <td className="py-3 px-3 align-top font-mono text-[11px] text-zinc-300">
                        <div>
                          {m.coordinateFrame} ({m.coordinateUnits})
                        </div>
                        <div className="text-zinc-500" title={m.checksumSha256}>
                          SHA: {m.checksumSha256.slice(0, 12)}…
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top font-mono text-[10px] text-zinc-400 space-y-0.5">
                        <div>
                          Created: {formatTimestamp(m.createdAt)} ({m.createdBy ?? 'SYSTEM'})
                        </div>
                        <div>Updated: {formatTimestamp(m.updatedAt)}</div>
                        {m.publishedAt && (
                          <div className="text-emerald-300">
                            Published: {formatTimestamp(m.publishedAt)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1 text-xs font-mono text-zinc-400">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => onPageChange(safePage - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 disabled:opacity-40 hover:bg-white/10"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => onPageChange(safePage + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 disabled:opacity-40 hover:bg-white/10"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
