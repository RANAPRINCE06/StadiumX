import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Upload,
  XCircle,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  canAccessModelGovernance,
  getDefaultGovernanceStadium,
  isCommandAdminRole,
  type GovernanceAuthState,
} from '@/features/digital-twin/governance/governanceUtils';
import {
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';
import { ExternalImportPanel } from '@/features/onboarding/components/ExternalImportPanel';
import {
  useCheckProviderHealthMutation,
  useOnboardingDecisionMutation,
  useOnboardingPackages,
  useOperatorBookingReadiness,
  useOperatorOfficialSeats,
  usePreviewOnboardingMutation,
  useSubmitOnboardingMutation,
  useTicketingProviderStatuses,
} from '@/features/onboarding/hooks/useOnboardingData';
import type {
  CreateOnboardingPackageCommand,
  OnboardingPackageDto,
  OnboardingValidationReportDto,
} from '@/features/onboarding/types/onboarding';
import { describeProviderConnectionStatus } from '@/features/onboarding/utils/readinessUtils';

function createBlankSchemaTemplate(stadiumCode: string): string {
  const template: CreateOnboardingPackageCommand = {
    stadiumCode: stadiumCode || 'NMS-AHM',
    packageName: 'Verified Venue & Inventory Package',
    packageVersion: '1.0.0',
    sourceAttribution: 'Operator-supplied official survey / ticketing export reference',
    evidenceMetadata: JSON.stringify({ documentRef: 'REPLACE_WITH_SURVEY_REF' }),
    coordinateReferenceSystem: 'EPSG:4326',
    dryRun: false,
    coordinateReference: {
      geographicSrid: 4326,
      projectedSrid: 32643,
      localOriginLongitude: 0,
      localOriginLatitude: 0,
      localOriginElevation: 0,
      trueNorthBearingDegrees: 0,
      unitOfMeasure: 'METERS',
      coordinateVersion: 'replace-with-verified-version',
    },
    levels: [],
    gates: [],
    facilities: [],
    sections: [],
    seats: [],
  };
  return JSON.stringify(template, null, 2);
}

export interface DataOnboardingProps {
  authOverride?: GovernanceAuthState;
}

export default function DataOnboarding({ authOverride }: DataOnboardingProps = {}) {
  const storeBackendRole = useAppStore((s) => s.backendRole);
  const storeBackendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const setCurrentScreen = useAppStore((s) => s.setCurrentScreen);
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

  const readinessQuery = useOperatorBookingReadiness(
    isAuthorized ? effectiveStadiumId : null,
    null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );
  const officialSeatsQuery = useOperatorOfficialSeats(
    isAuthorized ? effectiveStadiumId : null,
    null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );
  const providerStatusesQuery = useTicketingProviderStatuses({
    enabled: isAuthorized,
  });
  const packagesQuery = useOnboardingPackages(
    isAuthorized ? effectiveStadiumId : null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );

  const previewMutation = usePreviewOnboardingMutation();
  const submitMutation = useSubmitOnboardingMutation(effectiveStadiumId);
  const decisionMutation = useOnboardingDecisionMutation(effectiveStadiumId);
  const healthCheckMutation = useCheckProviderHealthMutation();

  const [packageJson, setPackageJson] = useState<string>(() =>
    createBlankSchemaTemplate('NMS-AHM'),
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [previewReport, setPreviewReport] = useState<OnboardingValidationReportDto | null>(null);
  const [submissionError, setSubmissionError] = useState<unknown>(null);
  const [decisionReason, setDecisionReason] = useState<string>('');
  const [actionError, setActionError] = useState<unknown>(null);

  if (!isAuthorized) {
    return (
      <div className="space-y-6 pb-8">
        <OperationsSubNav activeScreen="onboarding" />
        <div
          data-testid="onboarding-unauthorized-state"
          className="sx-surface rounded-2xl border border-amber-500/35 bg-amber-950/20 p-6 sm:p-8 flex flex-col sm:flex-row items-start gap-4"
        >
          <ShieldAlert className="w-7 h-7 text-amber-300 shrink-0" />
          <div className="space-y-2">
            <h2 className="font-headline text-lg font-bold text-white">
              Staff or Command Admin Backend Identity Required
            </h2>
            <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
              Stadium Data Onboarding &amp; Official Inventory Governance is restricted to
              authenticated <span className="font-mono text-amber-200">STAFF</span> and{' '}
              <span className="font-mono text-amber-200">COMMAND_ADMIN</span> backend accounts.
              Verify, publish, reject, and withdraw actions require{' '}
              <span className="font-mono text-amber-200">COMMAND_ADMIN</span>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const parsePackageCommand = (forceDryRun: boolean): CreateOnboardingPackageCommand | null => {
    try {
      const parsed = JSON.parse(packageJson) as CreateOnboardingPackageCommand;
      setParseError(null);
      return {
        ...parsed,
        stadiumCode: parsed.stadiumCode || effectiveStadium?.code || '',
        dryRun: forceDryRun ? true : Boolean(parsed.dryRun),
      };
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON payload');
      return null;
    }
  };

  const handleDryRunPreview = async () => {
    setSubmissionError(null);
    const cmd = parsePackageCommand(true);
    if (!cmd) return;
    try {
      const report = await previewMutation.mutateAsync(cmd);
      setPreviewReport(report);
    } catch (err) {
      setSubmissionError(err);
    }
  };

  const handleSubmitPackage = async (asDryRunAudit: boolean) => {
    setSubmissionError(null);
    const cmd = parsePackageCommand(asDryRunAudit);
    if (!cmd) return;
    try {
      const created = await submitMutation.mutateAsync({ ...cmd, dryRun: asDryRunAudit });
      setPreviewReport({
        packageId: created.id,
        stadiumId: created.stadiumId,
        stadiumCode: cmd.stadiumCode,
        packageName: created.packageName,
        packageVersion: created.packageVersion,
        dryRun: created.dryRun,
        valid: created.errorCount === 0,
        status: created.status,
        provenanceStatus: created.provenanceStatus,
        totalRecords: created.totalRecords,
        validRecords: created.validRecords,
        errorCount: created.errorCount,
        warningCount: created.warningCount,
        issues: created.issues,
        entityCounts: {},
      });
    } catch (err) {
      setSubmissionError(err);
    }
  };

  const handleDecision = async (
    pkg: OnboardingPackageDto,
    action: 'verify' | 'publish' | 'reject' | 'withdraw',
  ) => {
    setActionError(null);
    try {
      await decisionMutation.mutateAsync({
        packageId: pkg.id,
        action,
        reason: decisionReason.trim() || undefined,
      });
      if (action === 'reject' || action === 'withdraw') {
        setDecisionReason('');
      }
    } catch (err) {
      setActionError(err);
    }
  };

  const readiness = readinessQuery.data ?? null;
  const providerBadge = describeProviderConnectionStatus(readiness?.providerStatus);
  const providers = providerStatusesQuery.data ?? [];
  const packages = packagesQuery.data ?? [];
  const officialSeats = officialSeatsQuery.data ?? [];

  return (
    <div className="space-y-6 pb-10">
      <OperationsSubNav activeScreen="onboarding" />

      {/* Hero Header */}
      <header className="sx-surface rounded-2xl border border-white/10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 text-cyan-300 font-mono text-[11px] uppercase tracking-[0.2em]">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <Database className="w-4 h-4" />
            <span>Milestone 2.10 • Real Data Onboarding &amp; Booking Readiness</span>
          </div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Stadium Data Onboarding &amp; Ticketing Boundary
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl leading-relaxed">
            Validate and stage verified venue geometry, official seat inventory, and provider
            connections without exposing unverified data publicly or mistaking Milestone 2.9
            <span className="font-mono text-amber-300"> PREVIEW-* </span>
            markers for real seats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadiumId}
            onSelectStadium={(id) => {
              setSelectedStadiumId(id);
              const match = stadiums.find((s) => s.id === id);
              if (match) {
                setPreviewReport(null);
                setPackageJson(createBlankSchemaTemplate(match.code));
              }
            }}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />
          <button
            type="button"
            onClick={() => {
              void readinessQuery.refetch();
              void packagesQuery.refetch();
              void officialSeatsQuery.refetch();
              void providerStatusesQuery.refetch();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-cyan-400/40"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </header>

      {stadiumsQuery.isError && (
        <NavigationStatusBanner
          title="Unable to load stadium catalog"
          message={formatNavigationError(stadiumsQuery.error).message}
          tone="error"
        />
      )}

      {/* Booking Readiness & Ticketing Provider Boundary */}
      {effectiveStadium && (
        <section
          aria-label="Stadium booking readiness and ticketing providers"
          className="grid grid-cols-1 xl:grid-cols-3 gap-4"
        >
          <div className="xl:col-span-2 sx-surface rounded-2xl border border-white/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-cyan-300" />
                <h2 className="font-headline text-base font-bold text-white">
                  {effectiveStadium.name} ({effectiveStadium.code}) — Operational Readiness
                </h2>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${providerBadge.toneClass}`}
              >
                Provider: {providerBadge.label}
              </span>
            </div>

            {readinessQuery.isLoading ? (
              <NavigationSkeletonBlock rows={2} />
            ) : readinessQuery.isError ? (
              <NavigationStatusBanner
                title="Readiness check unavailable"
                message={formatNavigationError(readinessQuery.error).message}
                tone="warning"
              />
            ) : readiness ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="text-[10px] uppercase text-zinc-500">Published Spatial</div>
                    <div className="mt-1 font-bold text-white">
                      {readiness.hasPublishedSpatialGeometry ? 'READY' : 'NOT PUBLISHED'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      {readiness.verifiedGateCount}G / {readiness.verifiedSectionCount}S /{' '}
                      {readiness.verifiedLevelCount}L
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="text-[10px] uppercase text-zinc-500">Official 3D Model</div>
                    <div className="mt-1 font-bold text-white">
                      {readiness.hasPublished3DModel ? 'PUBLISHED' : 'NOT PUBLISHED'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      Preview model kept separate
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="text-[10px] uppercase text-zinc-500">Official Seats</div>
                    <div className="mt-1 font-bold text-white">
                      {readiness.publishedSeatCount} published
                    </div>
                    <div className="mt-0.5 text-[10px] text-amber-300">
                      {readiness.unpublishedSeatCount ?? 0} pending/unpublished
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="text-[10px] uppercase text-zinc-500">Real Checkout</div>
                    <div
                      className={`mt-1 font-bold ${
                        readiness.checkoutEnabled ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {readiness.checkoutEnabled ? 'ENABLED' : 'LOCKED (SAFE)'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      {readiness.providerCode ?? 'No adapter'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-100 space-y-1">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Readiness &amp; Safety Disclosure
                  </div>
                  <p>{readiness.readinessMessage}</p>
                  <p className="text-[11px] text-amber-200/80">{readiness.visualPreviewNotice}</p>
                </div>
              </>
            ) : null}
          </div>

          {/* Ticketing Provider Adapters Card */}
          <div className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3">
            <h2 className="font-headline text-base font-bold text-white">
              Ticketing Provider Adapters
            </h2>
            {providerStatusesQuery.isLoading ? (
              <NavigationSkeletonBlock rows={2} />
            ) : providers.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No external ticketing provider adapters registered. Checkout remains safely
                disabled.
              </p>
            ) : (
              <div className="space-y-2.5">
                {providers.map((p) => {
                  const appearance = describeProviderConnectionStatus(p.connectionStatus);
                  return (
                    <div
                      key={p.providerCode}
                      className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-bold text-white">
                            {p.providerCode}
                          </div>
                          <div className="text-[11px] text-zinc-400">{p.displayName}</div>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${appearance.toneClass}`}
                        >
                          {appearance.label}
                        </span>
                      </div>
                      {p.lastErrorMessage && (
                        <p className="text-[11px] text-zinc-400">{p.lastErrorMessage}</p>
                      )}
                      <button
                        type="button"
                        disabled={healthCheckMutation.isPending}
                        onClick={() =>
                          void healthCheckMutation.mutateAsync({
                            providerCode: p.providerCode,
                            stadiumId: effectiveStadiumId,
                          })
                        }
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-200 hover:border-cyan-400/40 disabled:opacity-50"
                      >
                        Run Provider Health Check
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* External GeoJSON & CSV Spatial Data Import Panel (Milestone 2.12) */}
      {effectiveStadium && (
        <ExternalImportPanel
          stadiumId={effectiveStadium.id}
          stadiumCode={effectiveStadium.code}
          onImportStaged={() => {
            void packagesQuery.refetch();
            void readinessQuery.refetch();
            void officialSeatsQuery.refetch();
          }}
        />
      )}

      {/* Package Dry-Run & Submission Studio */}
      <section
        aria-label="Structured stadium onboarding package submission"
        className="sx-surface rounded-2xl border border-white/10 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-white">
              Structured Onboarding Package (Dry-Run &amp; Staged Import)
            </h2>
            <p className="text-xs text-zinc-400">
              All submitted records enter <span className="font-mono text-amber-300">PENDING_VERIFICATION</span>{' '}
              and stay hidden from public endpoints until a <span className="font-mono text-emerald-300">COMMAND_ADMIN</span>{' '}
              verifies and publishes them.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPackageJson(createBlankSchemaTemplate(effectiveStadium?.code ?? 'NMS-AHM'));
              setParseError(null);
            }}
            className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-300 hover:text-white"
          >
            Reset Blank Schema Template
          </button>
        </div>

        <label htmlFor="onboarding-json-editor" className="sr-only">
          Onboarding package JSON payload
        </label>
        <textarea
          id="onboarding-json-editor"
          value={packageJson}
          onChange={(e) => setPackageJson(e.target.value)}
          rows={12}
          className="w-full rounded-xl border border-white/15 bg-[#050911] p-3.5 font-mono text-xs text-cyan-100 focus:border-cyan-400/60 focus:outline-none"
          spellCheck={false}
        />

        {parseError && (
          <NavigationStatusBanner title="JSON Parse Error" message={parseError} tone="error" />
        )}
        {Boolean(submissionError) && (
          <NavigationStatusBanner
            title="Onboarding Validation Rejected Package"
            message={formatNavigationError(submissionError).message}
            tone="error"
          />
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={previewMutation.isPending || !effectiveStadium}
            onClick={() => void handleDryRunPreview()}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
          >
            <FileCheck2 className="w-4 h-4" />
            Dry-Run Validate (Non-Persistent)
          </button>

          <button
            type="button"
            disabled={submitMutation.isPending || !effectiveStadium}
            onClick={() => void handleSubmitPackage(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-white/30 disabled:opacity-50"
          >
            Save Dry-Run Audit Report
          </button>

          <button
            type="button"
            disabled={submitMutation.isPending || !effectiveStadium}
            onClick={() => void handleSubmitPackage(false)}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-black hover:bg-cyan-300 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            Submit Package (Pending Verification)
          </button>
        </div>

        {previewReport && (
          <div
            data-testid="onboarding-validation-report"
            className={`rounded-2xl border p-4 space-y-3 ${
              previewReport.valid
                ? 'border-emerald-400/35 bg-emerald-950/15'
                : 'border-red-400/35 bg-red-950/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {previewReport.valid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-300" />
                )}
                <span className="font-mono text-xs font-bold text-white">
                  {previewReport.packageName} ({previewReport.packageVersion}) — {previewReport.status}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="text-zinc-300">{previewReport.totalRecords} total</span>
                <span className="text-red-300">{previewReport.errorCount} errors</span>
                <span className="text-amber-300">{previewReport.warningCount} warnings</span>
                <VenueProvenanceBadge status={previewReport.provenanceStatus} compact />
              </div>
            </div>

            {previewReport.issues.length > 0 && (
              <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {previewReport.issues.map((issue) => (
                  <li
                    key={`${issue.issueIndex}-${issue.errorCode}`}
                    className="rounded-lg border border-white/10 bg-black/45 px-3 py-2 font-mono text-[11px] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          issue.severity === 'ERROR' ? 'text-red-300 font-bold' : 'text-amber-300 font-bold'
                        }
                      >
                        [{issue.severity}]
                      </span>
                      <span className="text-cyan-300">{issue.entityScope}</span>
                      {issue.identifier && <span className="text-zinc-400">({issue.identifier})</span>}
                      <span className="text-zinc-200">{issue.message}</span>
                    </div>
                    <span className="text-[10px] text-zinc-500">{issue.errorCode}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Package Audit History & Official Seat Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section
          aria-label="Onboarding package governance history"
          className="xl:col-span-2 sx-surface rounded-2xl border border-white/10 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline text-base font-bold text-white">
              Onboarding Audit History &amp; Approval Queue
            </h2>
            {isAdmin && (
              <input
                type="text"
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder="Reason / note for verify, reject, or withdraw..."
                aria-label="Governance decision reason"
                className="w-full sm:w-72 rounded-xl border border-white/15 bg-black/50 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-cyan-400/50 focus:outline-none"
              />
            )}
          </div>

          {Boolean(actionError) && (
            <NavigationStatusBanner
              title="Governance Action Failed"
              message={formatNavigationError(actionError).message}
              tone="error"
            />
          )}

          {packagesQuery.isLoading ? (
            <NavigationSkeletonBlock rows={3} />
          ) : packages.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-black/35 p-5 text-xs text-zinc-400">
              No onboarding packages submitted yet for {effectiveStadium?.code ?? 'this stadium'}.
            </div>
          ) : (
            <div className="space-y-3">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">
                          {pkg.packageName} v{pkg.packageVersion}
                        </span>
                        <VenueProvenanceBadge status={pkg.provenanceStatus} compact />
                        {pkg.dryRun && (
                          <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                            DRY RUN
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-zinc-400">
                        Submitted by {pkg.submittedBy} • Status: {pkg.status} • {pkg.totalRecords}{' '}
                        records ({pkg.errorCount} err / {pkg.warningCount} warn)
                      </div>
                      {pkg.sourceAttribution && (
                        <div className="mt-0.5 text-[11px] text-zinc-400">
                          Source: {pkg.sourceAttribution}
                        </div>
                      )}
                      {pkg.rejectionReason && (
                        <div className="mt-1 text-[11px] text-red-300">
                          Rejected ({pkg.rejectedBy}): {pkg.rejectionReason}
                        </div>
                      )}
                      {pkg.withdrawalReason && (
                        <div className="mt-1 text-[11px] text-amber-300">
                          Withdrawn ({pkg.withdrawnBy}): {pkg.withdrawalReason}
                        </div>
                      )}
                    </div>

                    {!pkg.dryRun && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCurrentScreen('spatial-review')}
                          className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-cyan-200 hover:bg-cyan-500/20"
                        >
                          Open Spatial Review
                        </button>
                      </div>
                    )}
                    {isAdmin && !pkg.dryRun && (
                      <div className="flex flex-wrap gap-1.5">
                        {pkg.status === 'PENDING_VERIFICATION' && (
                          <button
                            type="button"
                            onClick={() => void handleDecision(pkg, 'verify')}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-cyan-200 hover:bg-cyan-500/25"
                          >
                            <ShieldCheck className="w-3 h-3" /> Verify
                          </button>
                        )}
                        {pkg.status === 'VERIFIED' && (
                          <button
                            type="button"
                            onClick={() => void handleDecision(pkg, 'publish')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-emerald-200 hover:bg-emerald-500/25"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Publish
                          </button>
                        )}
                        {(pkg.status === 'PENDING_VERIFICATION' || pkg.status === 'VERIFIED') && (
                          <button
                            type="button"
                            onClick={() => void handleDecision(pkg, 'reject')}
                            className="rounded-lg border border-red-400/35 bg-red-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-red-200 hover:bg-red-500/25"
                          >
                            Reject
                          </button>
                        )}
                        {(pkg.status === 'VERIFIED' || pkg.status === 'PUBLISHED') && (
                          <button
                            type="button"
                            onClick={() => void handleDecision(pkg, 'withdraw')}
                            className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-amber-200 hover:bg-amber-500/25"
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Official Seat Inventory Summary */}
        <section
          aria-label="Official seat inventory summary"
          className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3"
        >
          <h2 className="font-headline text-base font-bold text-white">
            Official Seat Inventory ({officialSeats.length})
          </h2>
          {officialSeatsQuery.isLoading ? (
            <NavigationSkeletonBlock rows={2} />
          ) : officialSeats.length === 0 ? (
            <div className="rounded-xl border border-amber-400/20 bg-amber-950/15 p-3.5 text-xs text-amber-100 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                No official seats imported for {effectiveStadium?.code ?? 'this stadium'}.
                Interactive 3D <span className="font-mono">PREVIEW-*</span> seats remain strictly
                non-bookable visual references.
              </span>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {officialSeats.slice(0, 25).map((seat) => (
                <div
                  key={seat.id}
                  className="rounded-xl border border-white/10 bg-black/40 p-2.5 flex items-center justify-between gap-2 font-mono text-[11px]"
                >
                  <div>
                    <div className="font-bold text-white">{seat.officialSeatCode}</div>
                    <div className="text-[10px] text-zinc-400">
                      Sec {seat.sectionCode} • Row {seat.rowCode} • #{seat.seatNumber}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <VenueProvenanceBadge status={seat.provenanceStatus} compact />
                    <span className="text-[10px] text-zinc-400">{seat.availabilityStatus}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
