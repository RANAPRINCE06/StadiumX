import { useEffect, useState, type FormEvent } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import type {
  SpatialCoordinateReferenceDto,
  StadiumDto,
  StadiumLevelDto,
} from '@/shared/types/venue';
import {
  createInitialGovernanceFormValues,
  validateRegisterModelForm,
  validateUpdateModelForm,
  type GovernanceFormValues,
} from '../../governance/governanceUtils';
import type {
  RegisterVenue3DModelCommand,
  UpdateVenue3DModelCommand,
  Venue3DModelManifestDto,
} from '../../types/digitalTwin';

export interface RegisterManifestModalProps {
  isOpen: boolean;
  stadium: StadiumDto;
  levels: readonly StadiumLevelDto[];
  coordinateReference: SpatialCoordinateReferenceDto | null;
  editingManifest?: Venue3DModelManifestDto | null;
  isSubmitting: boolean;
  serverError: unknown;
  onClose: () => void;
  onSubmitRegister: (command: RegisterVenue3DModelCommand) => Promise<void>;
  onSubmitUpdate: (modelId: string, command: UpdateVenue3DModelCommand) => Promise<void>;
}

export function RegisterManifestModal({
  isOpen,
  stadium,
  levels,
  coordinateReference,
  editingManifest = null,
  isSubmitting,
  serverError,
  onClose,
  onSubmitRegister,
  onSubmitUpdate,
}: RegisterManifestModalProps) {
  const isEditing = Boolean(editingManifest);
  const [values, setValues] = useState<GovernanceFormValues>(() =>
    createInitialGovernanceFormValues(editingManifest, coordinateReference?.id ?? null),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isOpen) {
      setValues(
        createInitialGovernanceFormValues(
          editingManifest,
          coordinateReference?.id ?? null,
        ),
      );
      setFieldErrors({});
    }
  }, [isOpen, editingManifest, coordinateReference?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) {
    return null;
  }

  const toggleLevel = (levelId: string) => {
    setValues((prev) => ({
      ...prev,
      supportedLevelIds: prev.supportedLevelIds.includes(levelId)
        ? prev.supportedLevelIds.filter((id) => id !== levelId)
        : [...prev.supportedLevelIds, levelId],
    }));
  };

  const hasStoredAsset = isEditing && Boolean(editingManifest?.activeAssetId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isEditing && editingManifest) {
      const check = validateUpdateModelForm(values, { hasStoredAsset });
      if (!check.valid) {
        setFieldErrors(check.errors);
        return;
      }
      setFieldErrors({});
      await onSubmitUpdate(editingManifest.id, check.command);
      return;
    }

    const check = validateRegisterModelForm(values);
    if (!check.valid) {
      setFieldErrors(check.errors);
      return;
    }
    setFieldErrors({});
    await onSubmitRegister(check.command);
  };

  const formattedServerError = serverError ? formatNavigationError(serverError) : null;
  const inputClass =
    'w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manifest-form-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/80 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-[rgba(130,144,168,0.28)] sx-surface-elevated p-6 shadow-2xl space-y-5 my-8">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2
              id="manifest-form-modal-title"
              className="font-headline font-bold text-lg uppercase tracking-tight text-white"
            >
              {isEditing
                ? `Edit Draft Manifest — v${editingManifest?.modelVersion}`
                : `Register Draft 3D Model Manifest — ${stadium.code}`}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {isEditing
                ? 'Editing draft metadata resets technical validation status to PENDING.'
                : 'Registers a non-public candidate manifest (DRAFT, ESTIMATED, PLACEHOLDER, or UNVERIFIED). Public rendering requires separate technical validation, verification, and publication.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 border border-white/10 text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {formattedServerError && (
          <NavigationStatusBanner
            tone="error"
            title={formattedServerError.title}
            code={formattedServerError.code}
            message={formattedServerError.message}
          />
        )}

        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-model-name" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Model Name *
              </label>
              <input
                id="reg-model-name"
                type="text"
                value={values.modelName}
                onChange={(e) => setValues({ ...values, modelName: e.target.value })}
                placeholder="e.g., Surveyed Bowl Architecture"
                className={inputClass}
              />
              {fieldErrors.modelName && (
                <p className="text-[11px] text-red-300 mt-1">{fieldErrors.modelName}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-model-version" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Model Version *
              </label>
              <input
                id="reg-model-version"
                type="text"
                disabled={isEditing}
                value={values.modelVersion}
                onChange={(e) => setValues({ ...values, modelVersion: e.target.value })}
                placeholder="e.g., 1.0.0"
                className={inputClass}
              />
              {fieldErrors.modelVersion && (
                <p className="text-[11px] text-red-300 mt-1">{fieldErrors.modelVersion}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="reg-asset-url" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Asset URL / Reference *
              </label>
              <input
                id="reg-asset-url"
                type="text"
                disabled={hasStoredAsset}
                value={values.assetUrl}
                onChange={(e) => setValues({ ...values, assetUrl: e.target.value })}
                placeholder="https://assets.stadiumx.io/models/nms/v1.glb"
                className={inputClass}
              />
              {hasStoredAsset && (
                <p className="text-[10px] font-mono text-[#6EE7B7] mt-1">
                  Locked to controlled delivery path by attached binary asset.
                </p>
              )}
              {fieldErrors.assetUrl && (
                <p className="text-[11px] text-red-300 mt-1">{fieldErrors.assetUrl}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-asset-format" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Asset Format *
              </label>
              <select
                id="reg-asset-format"
                disabled={hasStoredAsset}
                value={values.assetFormat}
                onChange={(e) =>
                  setValues({
                    ...values,
                    assetFormat: e.target.value as GovernanceFormValues['assetFormat'],
                  })
                }
                className={inputClass}
              >
                <option value="GLB">GLB</option>
                <option value="GLTF">GLTF</option>
              </select>
              {fieldErrors.assetFormat && (
                <p className="text-[11px] text-red-300 mt-1">{fieldErrors.assetFormat}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="reg-checksum" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                SHA-256 Checksum (64 hex chars) *
              </label>
              <input
                id="reg-checksum"
                type="text"
                disabled={hasStoredAsset}
                value={values.checksumSha256}
                onChange={(e) => setValues({ ...values, checksumSha256: e.target.value })}
                placeholder="64 hexadecimal characters"
                className={inputClass}
              />
              {hasStoredAsset && (
                <p className="text-[10px] font-mono text-[#6EE7B7] mt-1">
                  Authoritative SHA-256 and byte size are computed server-side from uploaded binary.
                </p>
              )}
              {fieldErrors.checksumSha256 && (
                <p className="text-[11px] text-red-300 mt-1">{fieldErrors.checksumSha256}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-size-bytes" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                File Size (Bytes)
              </label>
              <input
                id="reg-size-bytes"
                type="number"
                min={1}
                disabled={hasStoredAsset}
                value={values.assetSizeBytes}
                onChange={(e) => setValues({ ...values, assetSizeBytes: e.target.value })}
                placeholder="Optional"
                className={inputClass}
              />
              {fieldErrors.assetSizeBytes && (
                <p className="text-[11px] text-red-300 mt-1">{fieldErrors.assetSizeBytes}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="reg-coord-frame" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Coordinate Frame *
              </label>
              <select
                id="reg-coord-frame"
                value={values.coordinateFrame}
                onChange={(e) =>
                  setValues({
                    ...values,
                    coordinateFrame: e.target.value as GovernanceFormValues['coordinateFrame'],
                  })
                }
                className={inputClass}
              >
                <option value="THREE_JS_Y_UP">THREE_JS_Y_UP</option>
                <option value="SRID_0_LOCAL">SRID_0_LOCAL</option>
              </select>
            </div>

            <div>
              <label htmlFor="reg-coord-units" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Coordinate Units *
              </label>
              <select
                id="reg-coord-units"
                value={values.coordinateUnits}
                onChange={(e) =>
                  setValues({
                    ...values,
                    coordinateUnits: e.target.value as GovernanceFormValues['coordinateUnits'],
                  })
                }
                className={inputClass}
              >
                <option value="METERS">METERS</option>
              </select>
            </div>

            <div>
              <label htmlFor="reg-draco" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Draco Version
              </label>
              <input
                id="reg-draco"
                type="text"
                value={values.dracoVersion}
                onChange={(e) => setValues({ ...values, dracoVersion: e.target.value })}
                placeholder="e.g., 1.5.6"
                className={inputClass}
              />
            </div>

            {!isEditing && (
              <div>
                <label htmlFor="reg-provenance" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                  Initial Provenance
                </label>
                <select
                  id="reg-provenance"
                  value={values.initialProvenanceStatus}
                  onChange={(e) =>
                    setValues({
                      ...values,
                      initialProvenanceStatus: e.target
                        .value as GovernanceFormValues['initialProvenanceStatus'],
                    })
                  }
                  className={inputClass}
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="ESTIMATED">ESTIMATED</option>
                  <option value="PLACEHOLDER">PLACEHOLDER</option>
                  <option value="UNVERIFIED">UNVERIFIED</option>
                </select>
                {fieldErrors.initialProvenanceStatus && (
                  <p className="text-[11px] text-red-300 mt-1">
                    {fieldErrors.initialProvenanceStatus}
                  </p>
                )}
              </div>
            )}
          </div>

          {coordinateReference && (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3 flex items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-zinc-300 font-mono">
                <input
                  type="checkbox"
                  checked={values.coordinateReferenceId === coordinateReference.id}
                  onChange={(e) =>
                    setValues({
                      ...values,
                      coordinateReferenceId: e.target.checked
                        ? coordinateReference.id
                        : '',
                    })
                  }
                  className="rounded border-white/20 bg-black"
                />
                <span>
                  Link Verified CRS ({coordinateReference.coordinateVersion} • EPSG:
                  {coordinateReference.projectedSrid ?? coordinateReference.geographicSrid})
                </span>
              </label>
            </div>
          )}

          {levels.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-2">
              <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Supported Stadium Levels
              </span>
              <div className="flex flex-wrap gap-2">
                {levels.map((lvl) => (
                  <label
                    key={lvl.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-xs font-mono text-zinc-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={values.supportedLevelIds.includes(lvl.id)}
                      onChange={() => toggleLevel(lvl.id)}
                    />
                    <span>
                      L{lvl.levelIndex}: {lvl.name}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Optional Origin Metadata */}
          <fieldset className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2">
            <legend className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 px-1">
              Origin Metadata (Optional)
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <input
                  aria-label="Origin X"
                  type="text"
                  placeholder="Origin X"
                  value={values.originX}
                  onChange={(e) => setValues({ ...values, originX: e.target.value })}
                  className={inputClass}
                />
                {fieldErrors.originX && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.originX}</p>}
              </div>
              <div>
                <input
                  aria-label="Origin Y"
                  type="text"
                  placeholder="Origin Y"
                  value={values.originY}
                  onChange={(e) => setValues({ ...values, originY: e.target.value })}
                  className={inputClass}
                />
                {fieldErrors.originY && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.originY}</p>}
              </div>
              <div>
                <input
                  aria-label="Origin Z"
                  type="text"
                  placeholder="Origin Z"
                  value={values.originZ}
                  onChange={(e) => setValues({ ...values, originZ: e.target.value })}
                  className={inputClass}
                />
                {fieldErrors.originZ && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.originZ}</p>}
              </div>
              <div>
                <input
                  aria-label="True North Bearing"
                  type="text"
                  placeholder="Bearing deg"
                  value={values.originBearing}
                  onChange={(e) => setValues({ ...values, originBearing: e.target.value })}
                  className={inputClass}
                />
                {fieldErrors.originBearing && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.originBearing}</p>}
              </div>
              <div>
                <input
                  aria-label="Reference Point"
                  type="text"
                  placeholder="Ref point"
                  value={values.originReferencePoint}
                  onChange={(e) =>
                    setValues({ ...values, originReferencePoint: e.target.value })
                  }
                  className={inputClass}
                />
              </div>
            </div>
          </fieldset>

          {/* Optional Bounds Metadata */}
          <fieldset className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2">
            <legend className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 px-1">
              Bounds Metadata (Optional)
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <input aria-label="Bounds Min X" placeholder="Min X" value={values.boundsMinX} onChange={(e) => setValues({ ...values, boundsMinX: e.target.value })} className={inputClass} />
                {fieldErrors.boundsMinX && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsMinX}</p>}
              </div>
              <div>
                <input aria-label="Bounds Max X" placeholder="Max X" value={values.boundsMaxX} onChange={(e) => setValues({ ...values, boundsMaxX: e.target.value })} className={inputClass} />
                {fieldErrors.boundsMaxX && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsMaxX}</p>}
              </div>
              <div>
                <input aria-label="Bounds Min Y" placeholder="Min Y" value={values.boundsMinY} onChange={(e) => setValues({ ...values, boundsMinY: e.target.value })} className={inputClass} />
                {fieldErrors.boundsMinY && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsMinY}</p>}
              </div>
              <div>
                <input aria-label="Bounds Max Y" placeholder="Max Y" value={values.boundsMaxY} onChange={(e) => setValues({ ...values, boundsMaxY: e.target.value })} className={inputClass} />
                {fieldErrors.boundsMaxY && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsMaxY}</p>}
              </div>
              <div>
                <input aria-label="Bounds Min Z" placeholder="Min Z" value={values.boundsMinZ} onChange={(e) => setValues({ ...values, boundsMinZ: e.target.value })} className={inputClass} />
                {fieldErrors.boundsMinZ && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsMinZ}</p>}
              </div>
              <div>
                <input aria-label="Bounds Max Z" placeholder="Max Z" value={values.boundsMaxZ} onChange={(e) => setValues({ ...values, boundsMaxZ: e.target.value })} className={inputClass} />
                {fieldErrors.boundsMaxZ && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsMaxZ}</p>}
              </div>
              <div className="sm:col-span-2">
                <input aria-label="Bounding Sphere Radius" placeholder="Bounding Sphere Radius" value={values.boundsRadius} onChange={(e) => setValues({ ...values, boundsRadius: e.target.value })} className={inputClass} />
                {fieldErrors.boundsRadius && <p className="text-[10px] text-red-300 mt-0.5">{fieldErrors.boundsRadius}</p>}
              </div>
            </div>
          </fieldset>

          <div>
            <label htmlFor="reg-description" className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
              Description
            </label>
            <textarea
              id="reg-description"
              rows={2}
              value={values.description}
              onChange={(e) => setValues({ ...values, description: e.target.value })}
              placeholder="Survey methodology, mesh notes, or revision scope"
              className={inputClass}
            />
          </div>

          <div className="rounded-xl border border-amber-400/25 bg-amber-500/5 px-3 py-2 flex items-center gap-2 text-[11px] text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              VERIFIED and PUBLISHED statuses cannot be assigned at registration. Metadata passes to the governance workflow unverified.
            </span>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-white/15 bg-black/50 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-full bg-[#10B981] hover:bg-[#34D399] text-[#03140D] font-headline font-bold text-xs uppercase tracking-wider px-5 py-2 disabled:opacity-50"
            >
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Draft Changes'
                  : 'Register Draft Manifest'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
