import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Compass,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  usePublishedDigitalTwinManifest,
  useDigitalTwinModelHistory,
  usePublish3DModelMutation,
  useRegisterDraft3DModelMutation,
  useReject3DModelMutation,
  useUpdateDraft3DModelMutation,
  useUpload3DModelAssetMutation,
  useValidate3DModelMutation,
  useVerify3DModelMutation,
  useWithdraw3DModelMutation,
} from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import {
  canAccessModelGovernance,
  canPerformGovernanceAction,
  DEFAULT_REGISTRY_FILTERS,
  filterManifestRegistry,
  getDefaultGovernanceStadium,
  type GovernanceAuthState,
  type RegistryFilters,
} from '@/features/digital-twin/governance/governanceUtils';
import { GovernanceRegistryTable } from '@/features/digital-twin/components/governance/GovernanceRegistryTable';
import { ManifestDetailsPanel } from '@/features/digital-twin/components/governance/ManifestDetailsPanel';
import {
  ManifestTransitionDialog,
  type GovernanceTransitionKind,
} from '@/features/digital-twin/components/governance/ManifestTransitionDialog';
import { ManifestVersionHistoryPanel } from '@/features/digital-twin/components/governance/ManifestVersionHistoryPanel';
import { RegisterManifestModal } from '@/features/digital-twin/components/governance/RegisterManifestModal';
import type {
  RegisterVenue3DModelCommand,
  UpdateVenue3DModelCommand,
  Venue3DModelManifestDto,
  Venue3DModelValidationResultDto,
} from '@/features/digital-twin/types/digitalTwin';
import {
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import {
  useVenueCoordinateReference,
  useVenueLevels,
  useVenueStadiums,
} from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  PageHeader,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumDto } from '@/shared/types/venue';

export default function ModelGovernance({
  authOverride,
}: {
  authOverride?: GovernanceAuthState;
} = {}) {
  const storeBackendRole = useAppStore((state) => state.backendRole);
  const storeBackendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const backendSyncError = useAppStore((state) => state.backendSyncError);
  const venueExplorerContext = useAppStore((state) => state.venueExplorerContext);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const addToast = useAppStore((state) => state.addToast);

  const backendRole = authOverride ? authOverride.backendRole : storeBackendRole;
  const backendSyncStatus = authOverride
    ? authOverride.backendSyncStatus
    : storeBackendSyncStatus;

  const auth = { backendRole, backendSyncStatus };
  const isAuthorized = canAccessModelGovernance(auth);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(
    venueExplorerContext?.stadiumId ?? null,
  );
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [filters, setFilters] = useState<RegistryFilters>(DEFAULT_REGISTRY_FILTERS);
  const [page, setPage] = useState(1);

  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [editingManifest, setEditingManifest] =
    useState<Venue3DModelManifestDto | null>(null);
  const [formServerError, setFormServerError] = useState<unknown>(null);

  const [transitionDialog, setTransitionDialog] = useState<{
    action: GovernanceTransitionKind;
    manifest: Venue3DModelManifestDto;
  } | null>(null);
  const [transitionServerError, setTransitionServerError] = useState<unknown>(null);

  const [latestValidationResult, setLatestValidationResult] =
    useState<Venue3DModelValidationResultDto | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<unknown>(null);

  const effectiveStadium = useMemo(() => {
    if (selectedStadiumId) {
      return stadiums.find((s) => s.id === selectedStadiumId) ?? null;
    }
    return getDefaultGovernanceStadium(stadiums);
  }, [stadiums, selectedStadiumId]);

  const effectiveStadiumId = effectiveStadium?.id ?? '';

  const levelsQuery = useVenueLevels(isAuthorized ? effectiveStadiumId : null);
  const crsQuery = useVenueCoordinateReference(
    isAuthorized ? effectiveStadiumId : null,
    { includeUnverified: false },
  );
  const publishedQuery = usePublishedDigitalTwinManifest(
    isAuthorized ? effectiveStadiumId : null,
  );
  const historyQuery = useDigitalTwinModelHistory(
    isAuthorized ? effectiveStadiumId : null,
    { enabled: isAuthorized },
  );

  const manifests = historyQuery.data ?? [];
  const filteredManifests = useMemo(
    () => filterManifestRegistry(manifests, filters),
    [manifests, filters],
  );

  useEffect(() => {
    setSelectedModelId(null);
    setPage(1);
    setLatestValidationResult(null);
    setUploadProgress(null);
    setUploadError(null);
  }, [effectiveStadiumId]);

  useEffect(() => {
    setUploadProgress(null);
    setUploadError(null);
  }, [selectedModelId]);

  useEffect(() => {
    if (manifests.length > 0 && !manifests.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(manifests[0].id);
    }
  }, [manifests, selectedModelId]);

  const selectedManifest = useMemo(
    () => manifests.find((m) => m.id === selectedModelId) ?? null,
    [manifests, selectedModelId],
  );

  const currentlyActiveManifest = useMemo(
    () => manifests.find((m) => m.active && !m.withdrawn) ?? publishedQuery.data ?? null,
    [manifests, publishedQuery.data],
  );

  const registerMutation = useRegisterDraft3DModelMutation(effectiveStadiumId);
  const updateMutation = useUpdateDraft3DModelMutation(effectiveStadiumId);
  const validateMutation = useValidate3DModelMutation(effectiveStadiumId);
  const uploadAssetMutation = useUpload3DModelAssetMutation(effectiveStadiumId);
  const verifyMutation = useVerify3DModelMutation(effectiveStadiumId);
  const publishMutation = usePublish3DModelMutation(effectiveStadiumId);
  const rejectMutation = useReject3DModelMutation(effectiveStadiumId);
  const withdrawMutation = useWithdraw3DModelMutation(effectiveStadiumId);

  const isAnyMutationPending =
    registerMutation.isPending ||
    updateMutation.isPending ||
    validateMutation.isPending ||
    uploadAssetMutation.isPending ||
    verifyMutation.isPending ||
    publishMutation.isPending ||
    rejectMutation.isPending ||
    withdrawMutation.isPending;

  const handleSelectStadium = (stadiumId: string) => {
    setSelectedStadiumId(stadiumId);
    const match = stadiums.find((s) => s.id === stadiumId);
    if (match) {
      setVenueExplorerContext({
        stadiumId: match.id,
        stadiumCode: match.code,
        sourceScreen: 'direct',
      });
      setNavigationContext({
        stadiumId: match.id,
        stadiumCode: match.code,
        sourceScreen: 'venues',
      });
    }
  };

  const handleOpenVenueExplorer = (stadium: StadiumDto) => {
    setVenueExplorerContext({
      stadiumId: stadium.id,
      stadiumCode: stadium.code,
      sourceScreen: 'direct',
    });
    setCurrentScreen('venues');
  };

  const handleOpenRegister = () => {
    setEditingManifest(null);
    setFormServerError(null);
    setIsRegisterModalOpen(true);
  };

  const handleOpenEditDraft = (manifest: Venue3DModelManifestDto) => {
    setEditingManifest(manifest);
    setFormServerError(null);
    setIsRegisterModalOpen(true);
  };

  const handleSubmitRegister = async (command: RegisterVenue3DModelCommand) => {
    setFormServerError(null);
    try {
      const created = await registerMutation.mutateAsync(command);
      setIsRegisterModalOpen(false);
      setSelectedModelId(created.id);
      addToast({
        title: 'Draft Manifest Registered',
        message: `${created.modelName} v${created.modelVersion} created in ${created.provenanceStatus} state.`,
        type: 'success',
      });
    } catch (err) {
      setFormServerError(err);
    }
  };

  const handleSubmitUpdate = async (
    modelId: string,
    command: UpdateVenue3DModelCommand,
  ) => {
    setFormServerError(null);
    try {
      const updated = await updateMutation.mutateAsync({ modelId, command });
      setIsRegisterModalOpen(false);
      setEditingManifest(null);
      setSelectedModelId(updated.id);
      addToast({
        title: 'Draft Metadata Updated',
        message: `v${updated.modelVersion} updated and reset to PENDING validation.`,
        type: 'info',
      });
    } catch (err) {
      setFormServerError(err);
    }
  };

  const handleValidateManifest = async (manifest: Venue3DModelManifestDto) => {
    try {
      const result = await validateMutation.mutateAsync(manifest.id);
      setLatestValidationResult(result);
      addToast({
        title: result.valid
          ? 'Technical Validation Passed'
          : 'Technical Validation Failed',
        message: result.valid
          ? `v${manifest.modelVersion} passed technical checks (provenance remains ${result.provenanceStatus}).`
          : result.errors.join('; '),
        type: result.valid ? 'success' : 'error',
      });
    } catch (err) {
      const formatted = formatNavigationError(err);
      addToast({
        title: formatted.title,
        message: formatted.message,
        type: 'error',
      });
    }
  };

  const handleUploadAsset = async (
    manifest: Venue3DModelManifestDto,
    file: File,
    replace: boolean,
  ) => {
    setUploadError(null);
    setUploadProgress(0);
    try {
      const updated = await uploadAssetMutation.mutateAsync({
        modelId: manifest.id,
        file,
        replace,
        onProgress: (percent) => setUploadProgress(percent),
      });
      setUploadProgress(100);
      addToast({
        title: '3D Binary Asset Stored',
        message: `${updated.activeAsset?.originalFilename ?? file.name} hashed server-side (${updated.checksumSha256.slice(0, 12)}...).`,
        type: 'success',
      });
    } catch (err) {
      setUploadError(err);
      setUploadProgress(null);
      throw err;
    }
  };

  const handleConfirmTransition = async (
    action: GovernanceTransitionKind,
    reason: string,
  ) => {
    if (!transitionDialog) return;
    setTransitionServerError(null);
    const { manifest } = transitionDialog;

    try {
      if (action === 'verify') {
        await verifyMutation.mutateAsync({ modelId: manifest.id, reason: reason || null });
        addToast({
          title: 'Provenance Verified',
          message: `v${manifest.modelVersion} marked VERIFIED and ready for publication review.`,
          type: 'success',
        });
      } else if (action === 'publish') {
        await publishMutation.mutateAsync(manifest.id);
        addToast({
          title: '3D Model Published',
          message: `v${manifest.modelVersion} is now the active public Digital Twin manifest.`,
          type: 'success',
        });
      } else if (action === 'reject') {
        await rejectMutation.mutateAsync({ modelId: manifest.id, reason });
        addToast({
          title: 'Manifest Rejected',
          message: `v${manifest.modelVersion} marked REJECTED.`,
          type: 'warning',
        });
      } else if (action === 'withdraw') {
        await withdrawMutation.mutateAsync({ modelId: manifest.id, reason });
        addToast({
          title: 'Model Withdrawn',
          message: `v${manifest.modelVersion} withdrawn from public discovery.`,
          type: 'warning',
        });
      }
      setTransitionDialog(null);
    } catch (err) {
      setTransitionServerError(err);
    }
  };

  if (backendSyncStatus === 'loading') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-4">
        <SkeletonBlock rows={4} />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
        <SurfaceCard tone="elevated" padding="lg" className="border-[#FF5D73]/35 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5D73]/15 border border-[#FF5D73]/35 flex items-center justify-center text-[#FFA8B4] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <StatusBadge tone="error">
                {backendSyncStatus === 'authenticated' ? 'FORBIDDEN' : 'UNAUTHORIZED'} • Backend Role:{' '}
                {backendRole ?? 'UNAUTHENTICATED'} • Sync: {backendSyncStatus}
              </StatusBadge>
              <h1 className="font-headline font-bold text-2xl tracking-tight text-text-primary">
                3D Model Governance — Access Restricted
              </h1>
            </div>
          </div>

          <StatusBanner
            tone="error"
            title="Authorized Venue Operators Only"
            message={
              backendSyncError ||
              '3D Model Governance requires an authenticated Spring Boot backend session with STAFF or COMMAND_ADMIN role. FAN and INCIDENT_RESPONDER users cannot access governance controls.'
            }
          />

          <Button
            variant="secondary"
            leftIcon={<Compass className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
            onClick={() => setCurrentScreen('venues')}
          >
            Return to Venue Explorer
          </Button>
        </SurfaceCard>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="model-governance" selectedStadium={effectiveStadium} />

      <SurfaceCard tone="elevated" padding="lg">
        <PageHeader
          eyebrow="Digital Twin • Asset Lifecycle"
          title="3D Model Manifest Governance Dashboard"
          description="Register, technically validate, verify provenance, publish, withdraw, and audit stadium 3D Digital Twin asset manifests. Technical validation never auto-promotes provenance."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <StatusBadge tone="info" icon={<Box className="w-3.5 h-3.5" aria-hidden="true" />}>
                3D Model Governance
              </StatusBadge>
              <StatusBadge tone="success" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
                Role: {backendRole}
              </StatusBadge>
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="secondary"
                leftIcon={<RefreshCw className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                onClick={() => {
                  void historyQuery.refetch();
                  void publishedQuery.refetch();
                }}
              >
                Refresh
              </Button>

              {effectiveStadium && canPerformGovernanceAction(auth, 'register') && (
                <Button
                  variant="primary"
                  leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
                  onClick={handleOpenRegister}
                >
                  Register Draft
                </Button>
              )}
            </div>
          }
          className="border-b-0 pb-0"
        />
      </SurfaceCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 space-y-5">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadium?.id ?? null}
            onSelectStadium={handleSelectStadium}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />

          {effectiveStadium && (
            <SurfaceCard tone="default" padding="md" className="space-y-3">
              <SectionHeader
                title={`Governance Status — ${effectiveStadium.code}`}
                subtitle={`${effectiveStadium.name} • ${effectiveStadium.city}, ${effectiveStadium.country}`}
                actions={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenVenueExplorer(effectiveStadium)}
                  >
                    Open Digital Twin
                  </Button>
                }
              />

              {publishedQuery.isLoading ? (
                <SkeletonBlock rows={1} />
              ) : currentlyActiveManifest ? (
                <StatusBanner
                  tone="success"
                  title={`Published: ${currentlyActiveManifest.modelName} v${currentlyActiveManifest.modelVersion}`}
                  message={`Active public Digital Twin asset (${currentlyActiveManifest.assetFormat}, ${currentlyActiveManifest.provenanceStatus}).`}
                />
              ) : (
                <StatusBanner
                  tone="info"
                  title="No Published 3D Model"
                  message={`Public Digital Twin for ${effectiveStadium.code} currently displays "3D Digital Twin Not Yet Published".`}
                />
              )}
            </SurfaceCard>
          )}
        </aside>

        <div className="lg:col-span-8 space-y-6">
          {!effectiveStadium ? (
            <SurfaceCard tone="default" padding="md">
              <StatusBanner
                tone="info"
                title="Select a Stadium"
                message="Select a registered stadium to view or govern its 3D Digital Twin model manifests."
              />
            </SurfaceCard>
          ) : (
            <>
              <GovernanceRegistryTable
                stadium={effectiveStadium}
                manifests={filteredManifests}
                totalUnfilteredCount={manifests.length}
                selectedModelId={selectedManifest?.id ?? null}
                onSelectModel={setSelectedModelId}
                filters={filters}
                onChangeFilters={setFilters}
                page={page}
                onPageChange={setPage}
                onOpenRegister={
                  canPerformGovernanceAction(auth, 'register')
                    ? handleOpenRegister
                    : undefined
                }
                isLoading={historyQuery.isLoading}
                error={historyQuery.error}
              />

              <ManifestDetailsPanel
                stadium={effectiveStadium}
                levels={levelsQuery.data ?? []}
                manifest={selectedManifest}
                auth={auth}
                latestValidationResult={latestValidationResult}
                isActionPending={isAnyMutationPending}
                isUploadPending={uploadAssetMutation.isPending}
                uploadProgress={uploadProgress}
                uploadError={uploadError}
                onEditDraft={handleOpenEditDraft}
                onValidate={(m) => {
                  void handleValidateManifest(m);
                }}
                onUploadAsset={handleUploadAsset}
                onRequestTransition={(action, manifest) => {
                  setTransitionServerError(null);
                  setTransitionDialog({ action, manifest });
                }}
                onOpenDigitalTwinViewer={handleOpenVenueExplorer}
              />

              <ManifestVersionHistoryPanel
                stadium={effectiveStadium}
                manifests={manifests}
                selectedModelId={selectedManifest?.id ?? null}
                onSelectModel={setSelectedModelId}
              />
            </>
          )}
        </div>
      </div>

      {effectiveStadium && (
        <RegisterManifestModal
          isOpen={isRegisterModalOpen}
          stadium={effectiveStadium}
          levels={levelsQuery.data ?? []}
          coordinateReference={crsQuery.data?.coordinateReference ?? null}
          editingManifest={editingManifest}
          isSubmitting={registerMutation.isPending || updateMutation.isPending}
          serverError={formServerError}
          onClose={() => {
            setIsRegisterModalOpen(false);
            setEditingManifest(null);
            setFormServerError(null);
          }}
          onSubmitRegister={handleSubmitRegister}
          onSubmitUpdate={handleSubmitUpdate}
        />
      )}

      {effectiveStadium && (
        <ManifestTransitionDialog
          isOpen={Boolean(transitionDialog)}
          action={transitionDialog?.action ?? null}
          manifest={transitionDialog?.manifest ?? null}
          stadium={effectiveStadium}
          currentlyActiveManifest={currentlyActiveManifest}
          isSubmitting={
            verifyMutation.isPending ||
            publishMutation.isPending ||
            rejectMutation.isPending ||
            withdrawMutation.isPending
          }
          serverError={transitionServerError}
          onClose={() => {
            setTransitionDialog(null);
            setTransitionServerError(null);
          }}
          onConfirm={handleConfirmTransition}
        />
      )}
    </div>
  );
}
