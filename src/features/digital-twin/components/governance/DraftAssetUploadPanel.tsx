import { useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, FileCheck2, HardDrive, Lock, Upload } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import {
  canPerformGovernanceAction,
  formatBytes,
  formatTimestamp,
  getConfiguredMaxAssetUploadBytes,
  isActionEligibleForManifest,
  validateDraftAssetFile,
  type GovernanceAuthState,
} from '../../governance/governanceUtils';
import type { Venue3DModelManifestDto } from '../../types/digitalTwin';
import { AssetIntegrityBadge } from './GovernanceStatusBadges';

export interface DraftAssetUploadPanelProps {
  manifest: Venue3DModelManifestDto;
  auth: GovernanceAuthState;
  isUploadPending?: boolean;
  isValidatePending?: boolean;
  uploadProgress?: number | null;
  uploadError?: unknown;
  onUploadAsset?: (
    manifest: Venue3DModelManifestDto,
    file: File,
    replace: boolean,
  ) => Promise<void>;
  onValidateStoredAsset?: (manifest: Venue3DModelManifestDto) => void;
}

export function DraftAssetUploadPanel({
  manifest,
  auth,
  isUploadPending = false,
  isValidatePending = false,
  uploadProgress = null,
  uploadError = null,
  onUploadAsset,
  onValidateStoredAsset,
}: DraftAssetUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [uploadSuccessNote, setUploadSuccessNote] = useState<string | null>(null);

  const isRoleAuthorized = canPerformGovernanceAction(auth, 'update_draft');
  const isDraftEditable = isActionEligibleForManifest(manifest, 'update_draft');
  const canUpload = isRoleAuthorized && isDraftEditable && Boolean(onUploadAsset);
  const maxBytes = getConfiguredMaxAssetUploadBytes();
  const hasStoredAsset = Boolean(manifest.activeAssetId || manifest.activeAsset);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setUploadSuccessNote(null);
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (!file) {
      setClientError(null);
      return;
    }
    const validation = validateDraftAssetFile(file, maxBytes);
    setClientError(validation.valid ? null : validation.error);
  };

  const handleUploadSubmit = async () => {
    if (!onUploadAsset) {
      return;
    }
    const check = validateDraftAssetFile(selectedFile, maxBytes);
    if (!check.valid || !selectedFile) {
      setClientError(check.valid ? 'Select a 3D asset file.' : check.error);
      return;
    }
    if (hasStoredAsset && !replaceExisting) {
      setClientError(
        'This draft already has a stored asset. Confirm "Replace stored draft asset" to attach a new revision without overwriting prior history.',
      );
      return;
    }
    setClientError(null);
    setUploadSuccessNote(null);
    try {
      await onUploadAsset(manifest, selectedFile, replaceExisting);
      setSelectedFile(null);
      setReplaceExisting(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
      setUploadSuccessNote(
        'Binary asset stored and hashed server-side. Run technical validation, then await COMMAND_ADMIN provenance verification.',
      );
    } catch {
      // Server error is surfaced through `uploadError`
    }
  };

  const formattedServerError = uploadError ? formatNavigationError(uploadError) : null;

  return (
    <div
      data-testid="draft-asset-pipeline-panel"
      className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
            Stored 3D Binary Asset Pipeline
          </h3>
        </div>
        <AssetIntegrityBadge status={manifest.activeAsset?.integrityStatus ?? 'NO_ASSET'} />
      </div>

      {manifest.activeAsset ? (
        <div className="rounded-lg border border-[#10B981]/20 bg-[#10B981]/5 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-[#A7F3D0]">
              Attached File: {manifest.activeAsset.originalFilename} (
              {manifest.activeAsset.detectedFormat})
            </span>
            <span className="font-mono text-[11px] text-zinc-300">
              {formatBytes(manifest.activeAsset.fileSizeBytes)}
            </span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div>
              <dt className="text-zinc-500 inline">Authoritative SHA-256: </dt>
              <dd className="text-zinc-200 break-all inline">
                {manifest.activeAsset.checksumSha256}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 inline">Uploaded: </dt>
              <dd className="text-zinc-300 inline">
                {formatTimestamp(manifest.activeAsset.uploadedAt)} by{' '}
                {manifest.activeAsset.uploadedBy ?? 'OPERATOR'}
              </dd>
            </div>
          </dl>
          {isRoleAuthorized && onValidateStoredAsset && !manifest.withdrawn && manifest.provenanceStatus !== 'REJECTED' && (
            <div className="pt-1">
              <button
                type="button"
                disabled={isValidatePending || isUploadPending}
                onClick={() => onValidateStoredAsset(manifest)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 hover:bg-[#10B981]/25 disabled:opacity-40 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#A7F3D0]"
              >
                <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                Validate Stored Asset Integrity
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="font-mono text-[11px] text-zinc-400">
          No stored binary asset attached to this manifest yet.
        </p>
      )}

      {canUpload ? (
        <div className="space-y-3 border-t border-white/10 pt-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="sr-only" htmlFor={`asset-upload-input-${manifest.id}`}>
              Select GLB or GLTF 3D model binary
            </label>
            <input
              ref={inputRef}
              id={`asset-upload-input-${manifest.id}`}
              type="file"
              accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
              disabled={isUploadPending}
              onChange={handleFileChange}
              className="block w-full text-xs font-mono text-text-secondary file:mr-3 file:rounded-full file:border file:border-white/[0.15] file:bg-surface-secondary file:px-3.5 file:py-1.5 file:font-mono file:text-[11px] file:uppercase file:tracking-wider file:text-[#6EE7B7] hover:file:bg-surface-elevated"
            />
            <button
              type="button"
              disabled={!selectedFile || Boolean(clientError) || isUploadPending}
              onClick={() => {
                void handleUploadSubmit();
              }}
              className="inline-flex items-center justify-center gap-1.5 shrink-0 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 hover:bg-[#10B981]/25 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 font-mono text-xs uppercase tracking-wider text-[#A7F3D0]"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {isUploadPending ? 'Uploading...' : 'Upload GLB/GLTF Asset'}
            </button>
          </div>

          <p className="font-mono text-[10px] text-zinc-500">
            Accepted formats: GLB (.glb) or GLTF (.gltf) • Max size: {formatBytes(maxBytes)} • Server computes authoritative SHA-256 and sets delivery URL.
          </p>

          {hasStoredAsset && (
            <label className="inline-flex items-center gap-2 text-xs text-amber-200 font-mono cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                disabled={isUploadPending}
                onChange={(e) => {
                  setReplaceExisting(e.target.checked);
                  setClientError(null);
                }}
                className="rounded border-amber-400/50 bg-black/60 text-[#34D399] focus-visible:ring-[#10B981]"
              />
              <span>
                Replace stored draft asset (creates a new asset record without overwriting prior disk files)
              </span>
            </label>
          )}

          {isUploadPending && uploadProgress !== null && (
            <div className="space-y-1">
              <div className="flex items-center justify-between font-mono text-[10px] text-[#6EE7B7]">
                <span>Uploading binary to secure staging storage...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="3D asset upload progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
                className="h-2 w-full rounded-full bg-white/10 overflow-hidden"
              >
                <div
                  className="h-full bg-[#10B981] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {clientError && (
            <NavigationStatusBanner
              tone="error"
              title="Invalid 3D Asset Selection"
              message={clientError}
            />
          )}

          {formattedServerError && (
            <NavigationStatusBanner
              tone="error"
              title={formattedServerError.title}
              message={formattedServerError.message}
            />
          )}

          {uploadSuccessNote && (
            <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 flex items-start gap-2 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{uploadSuccessNote}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="border-t border-white/10 pt-2.5 flex items-center gap-2 font-mono text-[11px] text-zinc-400">
          <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
          <span>
            {!isRoleAuthorized
              ? 'Asset upload restricted to STAFF and COMMAND_ADMIN roles.'
              : `Manifest is immutable in ${manifest.provenanceStatus} state — asset uploads apply only to non-withdrawn DRAFT manifests.`}
          </span>
        </div>
      )}
    </div>
  );
}
