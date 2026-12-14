import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  GitCompare,
  History,
  Layers,
  Map as MapIcon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  canAccessModelGovernance,
  getDefaultGovernanceStadium,
  isCommandAdminRole,
  type GovernanceAuthState,
} from '@/features/digital-twin/governance/governanceUtils';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { SpatialReviewCanvas } from '@/features/onboarding/components/SpatialReviewCanvas';
import {
  useOnboardingDecisionMutation,
  useOnboardingPackageReview,
  useOnboardingPackages,
  useRecordOnboardingReviewMutation,
} from '@/features/onboarding/hooks/useOnboardingData';
import type {
  OnboardingReviewDecision,
  SpatialReviewFeatureDto,
} from '@/features/onboarding/types/onboarding';
import { getReviewFeatureVisualStyle } from '@/features/onboarding/utils/spatialReviewGeometry';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  DataList,
  EmptyState,
  ErrorState,
  FormField,
  PageHeader,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
  Tabs,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';

export type ReviewWorkspaceTab = 'map' | 'compare' | 'history';

export interface SpatialReviewWorkspaceProps {
  authOverride?: GovernanceAuthState;
  initialPackageId?: string;
}

const CHANGE_BADGE_CLASS: Record<string, string> = {
  ADDED: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  MODIFIED: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  CONFLICT: 'border-red-400/40 bg-red-500/15 text-red-200',
  POTENTIAL_REMOVAL: 'border-purple-400/40 bg-purple-500/15 text-purple-200',
  UNCHANGED: 'border-white/15 bg-white/5 text-zinc-300',
};

export default function SpatialReviewWorkspace({
  authOverride,
  initialPackageId,
}: SpatialReviewWorkspaceProps = {}) {
  const storeBackendRole = useAppStore((s) => s.backendRole);
  const storeBackendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const authState: GovernanceAuthState = authOverride ?? {
    backendRole: storeBackendRole,
    backendSyncStatus: storeBackendSyncStatus,
  };

  const isAuthorized = canAccessModelGovernance(authState);
  const isAdmin = isCommandAdminRole(authState);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];
  const [selectedStadiumId, setSelectedStadiumId] = useState<string>('');

  const effectiveStadium = useMemo(() => {
    if (selectedStadiumId) {
      return stadiums.find((s) => s.id === selectedStadiumId) ?? null;
    }
    return getDefaultGovernanceStadium(stadiums);
  }, [stadiums, selectedStadiumId]);

  const effectiveStadiumId = effectiveStadium?.id ?? '';

  const packagesQuery = useOnboardingPackages(
    isAuthorized ? effectiveStadiumId : null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );
  const packages = packagesQuery.data ?? [];

  const [selectedPackageId, setSelectedPackageId] = useState<string>(initialPackageId ?? '');
  useEffect(() => {
    if (selectedPackageId && packages.some((p) => p.id === selectedPackageId)) {
      return;
    }
    if (packages.length > 0) {
      const preferred = packages.find((p) => !p.dryRun) ?? packages[0];
      setSelectedPackageId(preferred.id);
    } else if (!initialPackageId) {
      setSelectedPackageId('');
    }
  }, [packages, selectedPackageId, initialPackageId]);

  const effectivePackageId = selectedPackageId || initialPackageId || '';
  const reviewQuery = useOnboardingPackageReview(
    isAuthorized ? effectivePackageId : null,
    { enabled: isAuthorized && Boolean(effectivePackageId) },
  );
  const detail = reviewQuery.data ?? null;

  const [activeTab, setActiveTab] = useState<ReviewWorkspaceTab>('map');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);

  const [reviewDecision, setReviewDecision] =
    useState<OnboardingReviewDecision>('APPROVED_FOR_VERIFICATION');
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [reviewError, setReviewError] = useState<unknown>(null);

  const [adminReason, setAdminReason] = useState<string>('');
  const [adminActionError, setAdminActionError] = useState<unknown>(null);

  const recordReviewMutation = useRecordOnboardingReviewMutation(
    effectiveStadiumId,
    effectivePackageId,
  );
  const decisionMutation = useOnboardingDecisionMutation(effectiveStadiumId);

  const availableLevels = useMemo(() => {
    const map = new Map<number, string>();
    for (const f of detail?.spatialFeatures ?? []) {
      if (f.levelIndex !== null) {
        map.set(f.levelIndex, f.levelName ?? `Level ${f.levelIndex}`);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [detail]);

  const filteredFeatures = useMemo(() => {
    const all = detail?.spatialFeatures ?? [];
    return all.filter((f) => {
      if (entityFilter !== 'ALL' && f.entityScope !== entityFilter) {
        return false;
      }
      if (levelFilter !== 'ALL') {
        if (f.entityScope === 'STADIUM_BOUNDARY') {
          return true;
        }
        if (String(f.levelIndex ?? '') !== levelFilter) {
          return false;
        }
      }
      if (statusFilter !== 'ALL') {
        const normProv = (f.provenanceStatus || '').toUpperCase();
        if (statusFilter === 'HAS_ISSUES') {
          return f.hasError || f.hasWarning;
        }
        if (normProv !== statusFilter) {
          return false;
        }
      }
      return true;
    });
  }, [detail, entityFilter, levelFilter, statusFilter]);

  const selectedFeature: SpatialReviewFeatureDto | null = useMemo(() => {
    if (selectedFeatureId) {
      const exact = filteredFeatures.find((f) => f.featureId === selectedFeatureId);
      if (exact) return exact;
    }
    return (
      filteredFeatures.find((f) => f.entityScope !== 'STADIUM_BOUNDARY') ??
      filteredFeatures[0] ??
      null
    );
  }, [filteredFeatures, selectedFeatureId]);

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
        <OperationsSubNav activeScreen="spatial-review" />
        <SurfaceCard
          tone="elevated"
          padding="lg"
          data-testid="spatial-review-unauthorized-state"
          className="border-[#FFB547]/40 space-y-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/35 flex items-center justify-center text-[#FFD796] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <StatusBadge tone="warning">
                Access Restricted • Role: {authState.backendRole ?? 'UNAUTHENTICATED'}
              </StatusBadge>
              <h2 className="font-headline text-xl font-bold text-text-primary">
                Authorized Staff or Command Admin Identity Required
              </h2>
            </div>
          </div>
          <p className="text-sm text-text-secondary leading-relaxed">
            Spatial Data Quality &amp; Review Workspace is restricted to authenticated{' '}
            <span className="font-mono text-[#FFD796]">STAFF</span> and{' '}
            <span className="font-mono text-[#FFD796]">COMMAND_ADMIN</span> backend accounts.
            Unpublished geometry, review evidence, and comparison diffs are never exposed on public
            endpoints.
          </p>
        </SurfaceCard>
      </div>
    );
  }

  const handleRecordReview = async () => {
    setReviewError(null);
    try {
      await recordReviewMutation.mutateAsync({
        decision: reviewDecision,
        notes: reviewNotes.trim() || null,
      });
      setReviewNotes('');
    } catch (err) {
      setReviewError(err);
    }
  };

  const handleAdminLifecycle = async (action: 'verify' | 'publish' | 'reject' | 'withdraw') => {
    if (!detail) return;
    setAdminActionError(null);
    try {
      await decisionMutation.mutateAsync({
        packageId: detail.packageSummary.id,
        action,
        reason: adminReason.trim() || undefined,
      });
      if (action === 'reject' || action === 'withdraw') {
        setAdminReason('');
      }
      void reviewQuery.refetch();
    } catch (err) {
      setAdminActionError(err);
    }
  };

  const pkg = detail?.packageSummary ?? null;
  const featureStyle = selectedFeature ? getReviewFeatureVisualStyle(selectedFeature) : null;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="spatial-review" selectedStadium={effectiveStadium} />

      <SurfaceCard tone="elevated" padding="lg" className="space-y-4">
        <PageHeader
          eyebrow="Spatial Governance • Pre-Publication QA"
          title="Spatial Quality Inspection & Pre-Publication Review"
          description="Inspect submitted geometry overlays on 2D coordinates, review errors and warnings, compare diffs against approved records, and maintain an immutable audit trail prior to COMMAND_ADMIN verification."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <StatusBadge tone="info" icon={<Compass className="w-3.5 h-3.5" aria-hidden="true" />}>
                Spatial Data Quality &amp; Review Workspace
              </StatusBadge>
              <StatusBadge tone={isAdmin ? 'success' : 'neutral'} className="font-mono text-[10px]">
                Role: {authState.backendRole}
              </StatusBadge>
            </div>
          }
          actions={
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
              onClick={() => {
                void packagesQuery.refetch();
                void reviewQuery.refetch();
              }}
            >
              Refresh
            </Button>
          }
          className="border-b-0 pb-0"
        />

        <div className="pt-2 border-t border-[rgba(130,144,168,0.16)]">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadiumId}
            onSelectStadium={(id) => {
              setSelectedStadiumId(id);
              setSelectedPackageId('');
              setSelectedFeatureId(null);
            }}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard
        tone="default"
        padding="sm"
        aria-label="Submitted onboarding package selection"
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-3"
      >
        <FormField
          id="spatial-review-package-select"
          label={`Onboarding Package Under Review (${packages.length})`}
          className="flex-1"
        >
          <select
            id="spatial-review-package-select"
            value={effectivePackageId}
            onChange={(e) => {
              setSelectedPackageId(e.target.value);
              setSelectedFeatureId(null);
            }}
            disabled={packages.length === 0}
            className="w-full min-h-10 rounded-xl border border-[rgba(130,144,168,0.24)] bg-surface-primary px-3 py-2 font-mono text-xs text-text-primary focus:border-[#00D9FF]/60 focus:outline-none disabled:opacity-50"
          >
            {packages.length === 0 ? (
              <option value="">No submitted onboarding packages found for this venue</option>
            ) : (
              packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.packageName} v{p.packageVersion} — [{p.status}] ({p.errorCount} err /{' '}
                  {p.warningCount} warn) {p.dryRun ? '[DRY-RUN]' : ''}
                </option>
              ))
            )}
          </select>
        </FormField>

        {pkg && (
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs pb-0.5">
            <VenueProvenanceBadge status={pkg.provenanceStatus} />
            {pkg.reviewDecision && (
              <StatusBadge tone="info" className="font-mono text-[10px] uppercase">
                Review: {pkg.reviewDecision}
              </StatusBadge>
            )}
            <StatusBadge tone="neutral" className="font-mono text-[11px]">
              {pkg.totalRecords} records • {pkg.errorCount} errors • {pkg.warningCount} warnings
            </StatusBadge>
          </div>
        )}
      </SurfaceCard>

      {reviewQuery.isError && (
        <ErrorState
          title="Unable to load spatial review detail"
          message={formatNavigationError(reviewQuery.error).message}
          onRetry={() => void reviewQuery.refetch()}
        />
      )}

      {reviewQuery.isLoading ? (
        <SkeletonBlock rows={4} />
      ) : !detail || !pkg ? (
        <SurfaceCard tone="default" padding="md" data-testid="spatial-review-no-package">
          <EmptyState
            title="No Onboarding Package Selected"
            description="Submit or select a package in Data Onboarding to inspect its spatial geometry, diffs, and quality warnings here."
          />
        </SurfaceCard>
      ) : (
        <>
          <StatusBanner
            tone="warning"
            title={`CRS: ${pkg.coordinateReferenceSystem} • Source: ${pkg.sourceAttribution ?? 'Unspecified'}`}
            message={detail.boundaryNotice}
            action={<AlertTriangle className="w-4 h-4 text-[#FFD796]" aria-hidden="true" />}
          />

          <Tabs
            ariaLabel="Spatial review workspace sections"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              {
                id: 'map',
                label: '2D Spatial Review & Inspector',
                icon: <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />,
              },
              {
                id: 'compare',
                label: `Quality Report & Comparison (${detail.qualityIssues.length} issues / ${detail.comparisonItems.length} diffs)`,
                icon: <GitCompare className="w-3.5 h-3.5" aria-hidden="true" />,
              },
              {
                id: 'history',
                label: 'Audit & Review History',
                count: detail.reviewHistory.length,
                icon: <History className="w-3.5 h-3.5" aria-hidden="true" />,
              },
            ]}
          />

          {activeTab === 'map' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <div className="xl:col-span-2 space-y-4">
                <SurfaceCard
                  tone="default"
                  padding="sm"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  <FormField id="spatial-review-level-filter" label="Level Filter">
                    <select
                      id="spatial-review-level-filter"
                      value={levelFilter}
                      onChange={(e) => setLevelFilter(e.target.value)}
                      className="w-full min-h-9 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary px-2.5 py-1.5 font-mono text-xs text-text-primary focus:outline-none focus:border-[#00D9FF]/60"
                    >
                      <option value="ALL">All Levels ({availableLevels.length})</option>
                      {availableLevels.map(([idx, name]) => (
                        <option key={idx} value={String(idx)}>
                          L{idx}: {name}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField id="spatial-review-entity-filter" label="Entity Scope">
                    <select
                      id="spatial-review-entity-filter"
                      value={entityFilter}
                      onChange={(e) => setEntityFilter(e.target.value)}
                      className="w-full min-h-9 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary px-2.5 py-1.5 font-mono text-xs text-text-primary focus:outline-none focus:border-[#00D9FF]/60"
                    >
                      <option value="ALL">All Spatial Entities</option>
                      <option value="SEATING_SECTION">Seating Sections</option>
                      <option value="VENUE_GATE">Venue Gates</option>
                      <option value="STADIUM_FACILITY">Facilities</option>
                      <option value="STADIUM_BOUNDARY">Stadium Boundary</option>
                    </select>
                  </FormField>

                  <FormField id="spatial-review-status-filter" label="Provenance & Quality">
                    <select
                      id="spatial-review-status-filter"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full min-h-9 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary px-2.5 py-1.5 font-mono text-xs text-text-primary focus:outline-none focus:border-[#00D9FF]/60"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="HAS_ISSUES">Flagged Errors / Warnings Only</option>
                      <option value="PENDING_VERIFICATION">Submitted / Pending Verification</option>
                      <option value="VERIFIED">Verified</option>
                      <option value="PUBLISHED">Published</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="WITHDRAWN">Withdrawn</option>
                    </select>
                  </FormField>
                </SurfaceCard>

                <SurfaceCard tone="default" padding="sm">
                  <SpatialReviewCanvas
                    features={filteredFeatures}
                    selectedFeatureId={selectedFeature?.featureId ?? null}
                    onSelectFeature={setSelectedFeatureId}
                    stadiumName={detail.stadiumName}
                  />
                </SurfaceCard>

                <SurfaceCard tone="default" padding="sm" className="space-y-2.5">
                  <SectionHeader
                    eyebrow="Spatial Objects"
                    title={`Filtered Spatial Objects (${filteredFeatures.length})`}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {filteredFeatures.map((feat) => {
                      const active = selectedFeature?.featureId === feat.featureId;
                      return (
                        <button
                          key={feat.featureId}
                          type="button"
                          onClick={() => setSelectedFeatureId(feat.featureId)}
                          className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#00D9FF]/60 bg-[#00D9FF]/12'
                              : 'border-[rgba(130,144,168,0.16)] bg-surface-primary/80 hover:border-[#00D9FF]/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-text-primary">
                              {feat.identifier}
                            </span>
                            <div className="flex items-center gap-1">
                              {feat.hasError && (
                                <StatusBadge tone="error" className="font-mono text-[9px]">
                                  ERROR
                                </StatusBadge>
                              )}
                              {feat.hasWarning && (
                                <StatusBadge tone="warning" className="font-mono text-[9px]">
                                  WARN
                                </StatusBadge>
                              )}
                              <VenueProvenanceBadge status={feat.provenanceStatus} compact />
                            </div>
                          </div>
                          <div className="mt-1 text-[11px] text-text-secondary truncate">
                            {feat.displayName} • {feat.entityScope}
                            {feat.levelIndex !== null ? ` • L${feat.levelIndex}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </SurfaceCard>
              </div>

              <div className="space-y-4">
                <SurfaceCard
                  tone="default"
                  padding="md"
                  aria-label="Selected geometry inspector"
                  className="space-y-3"
                >
                  <SectionHeader title="Geometry & Provenance Inspector" />
                  {!selectedFeature || !featureStyle ? (
                    <p className="text-xs text-text-secondary">
                      Select any marker or polygon on the 2D canvas or object list to inspect raw
                      geometry details.
                    </p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-text-primary">
                          {selectedFeature.identifier}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${featureStyle.badgeClass}`}
                        >
                          {featureStyle.statusLabel}
                        </span>
                      </div>
                      <div className="text-text-secondary">{selectedFeature.displayName}</div>

                      <DataList
                        columns={2}
                        items={[
                          { id: 'origin', label: 'Origin', value: selectedFeature.sourceOrigin },
                          { id: 'frame', label: 'Frame', value: selectedFeature.coordinateFrame },
                          {
                            id: 'wgs84',
                            label: 'WGS84 (Lon, Lat)',
                            value:
                              selectedFeature.longitude !== null &&
                              selectedFeature.latitude !== null
                                ? `${selectedFeature.longitude.toFixed(5)}, ${selectedFeature.latitude.toFixed(5)}`
                                : 'Not supplied',
                          },
                          {
                            id: 'local',
                            label: 'Local (X, Y)',
                            value:
                              selectedFeature.localX !== null && selectedFeature.localY !== null
                                ? `${selectedFeature.localX.toFixed(2)}m, ${selectedFeature.localY.toFixed(2)}m`
                                : 'Uncalibrated / Polygon',
                          },
                        ]}
                      />

                      {selectedFeature.issueCodes.length > 0 && (
                        <SurfaceCard
                          tone="subtle"
                          padding="sm"
                          className="border-[#FF5D73]/35 bg-[#FF5D73]/10 space-y-1"
                        >
                          <div className="font-mono text-[10px] font-bold uppercase text-[#FFA8B4]">
                            Flagged Quality Issues
                          </div>
                          <ul className="list-disc pl-4 font-mono text-[11px] text-[#FFD7DD]">
                            {selectedFeature.issueCodes.map((code) => (
                              <li key={code}>{code}</li>
                            ))}
                          </ul>
                        </SurfaceCard>
                      )}
                    </div>
                  )}
                </SurfaceCard>

                <SurfaceCard
                  tone="default"
                  padding="md"
                  aria-label="Record package review decision"
                  className="space-y-3"
                >
                  <SectionHeader
                    eyebrow="Auditable Review"
                    title="Operator Review Decision"
                    subtitle="Recording a technical review logs an auditable note. Only COMMAND_ADMIN can verify or publish data to public endpoints."
                  />

                  {Boolean(reviewError) && (
                    <StatusBanner
                      title="Review Submission Error"
                      message={formatNavigationError(reviewError).message}
                      tone="error"
                    />
                  )}

                  {!pkg.dryRun ? (
                    <div className="space-y-3">
                      <FormField id="review-decision-select" label="Decision">
                        <select
                          id="review-decision-select"
                          value={reviewDecision}
                          onChange={(e) =>
                            setReviewDecision(e.target.value as OnboardingReviewDecision)
                          }
                          className="w-full min-h-10 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:border-[#00D9FF]/60"
                        >
                          <option value="APPROVED_FOR_VERIFICATION">
                            APPROVED_FOR_VERIFICATION (Ready for Admin)
                          </option>
                          <option value="NEEDS_CHANGES">NEEDS_CHANGES (Require Resurvey)</option>
                          <option value="ESCALATED">ESCALATED (Boundary / Overlap Review)</option>
                          <option value="REJECTED">REJECTED (Recommend Rejection)</option>
                        </select>
                      </FormField>

                      <FormField
                        id="review-notes-input"
                        label="Review Notes & Evidence Observations"
                      >
                        <textarea
                          id="review-notes-input"
                          rows={3}
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Document coordinate accuracy, overlap assessment, or resurvey requirements..."
                          className="w-full rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary p-2.5 text-xs text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#00D9FF]/60"
                        />
                      </FormField>

                      <Button
                        variant="primary"
                        fullWidth
                        disabled={recordReviewMutation.isPending}
                        onClick={() => void handleRecordReview()}
                      >
                        Record Auditable Review
                      </Button>
                    </div>
                  ) : (
                    <SurfaceCard tone="subtle" padding="sm">
                      <p className="text-xs text-text-secondary">
                        Dry-run audit reports cannot receive approval transitions; submit the package
                        into staging first.
                      </p>
                    </SurfaceCard>
                  )}

                  {isAdmin && !pkg.dryRun && (
                    <div className="border-t border-[rgba(130,144,168,0.16)] pt-3 space-y-2.5">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7AE8BE]">
                        COMMAND_ADMIN Governance Gate
                      </div>
                      {Boolean(adminActionError) && (
                        <StatusBanner
                          title="Governance Transition Error"
                          message={formatNavigationError(adminActionError).message}
                          tone="error"
                        />
                      )}
                      <input
                        type="text"
                        value={adminReason}
                        onChange={(e) => setAdminReason(e.target.value)}
                        aria-label="Admin verification or rejection reason"
                        placeholder="Verification note, rejection reason, or withdrawal reason..."
                        className="w-full min-h-9 rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary px-3 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#00D9FF]/60"
                      />
                      <div className="flex flex-wrap gap-2">
                        {pkg.status === 'PENDING_VERIFICATION' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<ShieldCheck className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
                            onClick={() => void handleAdminLifecycle('verify')}
                          >
                            Verify
                          </Button>
                        )}
                        {pkg.status === 'VERIFIED' && (
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => void handleAdminLifecycle('publish')}
                          >
                            Publish
                          </Button>
                        )}
                        {(pkg.status === 'PENDING_VERIFICATION' || pkg.status === 'VERIFIED') && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleAdminLifecycle('reject')}
                          >
                            Reject
                          </Button>
                        )}
                        {(pkg.status === 'VERIFIED' || pkg.status === 'PUBLISHED') && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleAdminLifecycle('withdraw')}
                          >
                            Withdraw
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </SurfaceCard>
              </div>
            </div>
          )}

          {activeTab === 'compare' && (
            <div className="space-y-5">
              <SurfaceCard tone="default" padding="md" className="space-y-3">
                <SectionHeader
                  title={`Spatial Quality Assessment Report (${detail.qualityIssues.length})`}
                />
                {detail.qualityIssues.length === 0 ? (
                  <StatusBanner
                    tone="success"
                    title="Spatial Quality Passed"
                    message="Zero errors or spatial quality warnings detected in this package."
                    action={<CheckCircle2 className="w-4 h-4 text-[#7AE8BE]" aria-hidden="true" />}
                  />
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {detail.qualityIssues.map((iss) => (
                      <SurfaceCard
                        key={`${iss.issueIndex}-${iss.errorCode}`}
                        tone="subtle"
                        padding="sm"
                        className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {iss.severity === 'ERROR' ? (
                            <XCircle className="w-4 h-4 text-[#FFA8B4] shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[#FFD796] shrink-0" />
                          )}
                          <span
                            className={
                              iss.severity === 'ERROR'
                                ? 'text-[#FFA8B4] font-bold'
                                : 'text-[#FFD796] font-bold'
                            }
                          >
                            [{iss.severity}]
                          </span>
                          <span className="text-[#00D9FF]">{iss.entityScope}</span>
                          {iss.identifier && (
                            <span className="text-text-secondary">({iss.identifier})</span>
                          )}
                          <span className="text-text-primary">{iss.message}</span>
                        </div>
                        <span className="text-[10px] text-text-secondary">{iss.errorCode}</span>
                      </SurfaceCard>
                    ))}
                  </div>
                )}
              </SurfaceCard>

              <SurfaceCard tone="default" padding="md" className="space-y-3">
                <SectionHeader
                  title={`Submitted vs Approved Catalog Comparison (${detail.comparisonItems.length})`}
                  actions={
                    <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                      {Object.entries(detail.comparisonCounts).map(([key, count]) => (
                        <span
                          key={key}
                          className={`rounded-full border px-2 py-0.5 ${
                            CHANGE_BADGE_CLASS[key] ?? CHANGE_BADGE_CLASS.UNCHANGED
                          }`}
                        >
                          {key}: {count}
                        </span>
                      ))}
                    </div>
                  }
                />

                {detail.comparisonItems.length === 0 ? (
                  <p className="text-xs text-text-secondary">No entity changes detected.</p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {detail.comparisonItems.map((item, idx) => (
                      <SurfaceCard
                        key={`${item.entityScope}-${item.identifier}-${idx}`}
                        tone="subtle"
                        padding="sm"
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                CHANGE_BADGE_CLASS[item.changeType] ?? CHANGE_BADGE_CLASS.UNCHANGED
                              }`}
                            >
                              {item.changeType}
                            </span>
                            <span className="font-bold text-text-primary">{item.identifier}</span>
                            <span className="text-text-secondary">• {item.entityScope}</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
                            <div className="text-[#8CEEFF]">
                              Submitted: {item.submittedSummary ?? 'Not included in package'}
                            </div>
                            <div className="text-text-secondary">
                              Existing: {item.existingSummary ?? 'None'}
                              {item.existingProvenanceStatus
                                ? ` [${item.existingProvenanceStatus}]`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </SurfaceCard>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            </div>
          )}

          {activeTab === 'history' && (
            <SurfaceCard
              tone="default"
              padding="md"
              aria-label="Immutable package review and audit history"
              className="space-y-3"
            >
              <SectionHeader title="Audit & Review Decision Timeline" />
              {detail.reviewHistory.length === 0 ? (
                <p className="text-xs text-text-secondary">No audit entries recorded yet.</p>
              ) : (
                <ol className="space-y-2.5">
                  {detail.reviewHistory.map((entry) => (
                    <li key={entry.id}>
                      <SurfaceCard tone="subtle" padding="sm" className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#00D9FF]">{entry.actionType}</span>
                            {entry.decision && (
                              <StatusBadge tone="info" className="font-mono text-[10px]">
                                {entry.decision}
                              </StatusBadge>
                            )}
                            <span className="text-text-secondary">
                              {entry.previousStatus} → {entry.newStatus}
                            </span>
                          </div>
                          <span className="text-[11px] text-text-secondary">{entry.createdAt}</span>
                        </div>
                        <div className="font-mono text-[11px] text-text-secondary">
                          Actor: <span className="text-text-primary">{entry.actor}</span>
                          {entry.actorRole ? ` (${entry.actorRole})` : ''} • Errors at event:{' '}
                          {entry.qualityErrorCount} • Warnings: {entry.qualityWarningCount}
                        </div>
                        {entry.notes && (
                          <p className="text-xs text-text-primary bg-surface-primary rounded-lg px-3 py-2 border border-[rgba(130,144,168,0.14)]">
                            {entry.notes}
                          </p>
                        )}
                      </SurfaceCard>
                    </li>
                  ))}
                </ol>
              )}
            </SurfaceCard>
          )}
        </>
      )}
    </div>
  );
}
