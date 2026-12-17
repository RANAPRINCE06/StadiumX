import { Box, Eye, Globe2, Layers, ShieldAlert } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { Button, SurfaceCard } from '@/shared/components/ui';
import type { StadiumDto } from '@/shared/types/venue';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '../models/nmsEstimatedReference';
import type {
  DigitalTwinAssetValidationResult,
  DigitalTwinSpatialFrameSummary,
} from '../types/digitalTwin';

export interface DigitalTwinEmptyStateProps {
  stadium: StadiumDto;
  validation: DigitalTwinAssetValidationResult;
  spatialFrame: DigitalTwinSpatialFrameSummary;
  webglSupported: boolean;
  onEnableReferencePreview?: () => void;
}

export function DigitalTwinEmptyState({
  stadium,
  validation,
  spatialFrame,
  webglSupported,
  onEnableReferencePreview,
}: DigitalTwinEmptyStateProps) {
  const supportsEstimatedReference =
    stadium.code?.toUpperCase() === NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode &&
    Boolean(onEnableReferencePreview);

  return (
    <SurfaceCard
      tone="default"
      padding="md"
      data-testid="digital-twin-empty-state"
      className="border-dashed border-white/[0.16] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#10B981]/12 border border-[#10B981]/30 flex items-center justify-center shrink-0">
            <StadiumXLogo variant="icon" size="xs" decorative />
          </div>
          <div>
            <h3 className="font-headline font-bold text-base sm:text-lg text-text-primary">
              3D Digital Twin Not Yet Published
            </h3>
            <p className="font-mono text-xs text-text-secondary">
              {stadium.name} ({stadium.code}) • Provenance Gate Active
            </p>
          </div>
        </div>
        <VenueProvenanceBadge status={validation.provenanceStatus} />
      </div>

      <NavigationStatusBanner
        tone={validation.status === 'unverified_blocked' ? 'warning' : 'info'}
        title="3D Digital Twin Not Yet Published"
        message={
          validation.status === 'unverified_blocked'
            ? `A 3D model candidate is classified as ${validation.provenanceStatus}. Only VERIFIED or PUBLISHED venue models may be rendered publicly. Verified 3D model assets and surveyed venue geometry are required before the actual stadium can be visualized.`
            : `Verified 3D model assets and surveyed venue geometry have not yet been published for ${stadium.name} (${stadium.code}). StadiumX does not substitute synthetic stadium bowls, stands, roofs, or placeholder meshes.`
        }
      />

      {supportsEstimatedReference && (
        <div
          data-testid="nms-reference-preview-card"
          className="rounded-3xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-[#FBBF24] shrink-0" aria-hidden="true" />
              <span className="font-headline text-sm font-semibold text-[#FEF3C7]">
                Approximate Visual Reference Available (ESTIMATED)
              </span>
            </div>
            <VenueProvenanceBadge status="ESTIMATED" compact />
          </div>
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            An approximate 3D model reconstructed from Populous, Walter P Moore, and Wikimedia Commons visual references (<code className="font-mono text-text-primary">v{NMS_ESTIMATED_REFERENCE_MANIFEST.modelVersion}</code>, {(NMS_ESTIMATED_REFERENCE_MANIFEST.fileSizeBytes / 1024).toFixed(0)} KB GLB) is available strictly as an <strong className="text-[#FDE68A]">ESTIMATED reference visualization</strong>—not a surveyed operational digital twin.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] text-text-secondary">
              SHA-256: {NMS_ESTIMATED_REFERENCE_MANIFEST.checksumSha256.slice(0, 12)}… •{' '}
              {NMS_ESTIMATED_REFERENCE_MANIFEST.triangleCount.toLocaleString()} tris
            </span>
            <Button
              variant="primary"
              size="sm"
              disabled={!webglSupported}
              onClick={onEnableReferencePreview}
              leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Launch Reference 3D Model (ESTIMATED)
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              Coordinate Reference Readiness
            </span>
            <VenueProvenanceBadge
              status={spatialFrame.crsProvenanceStatus ?? 'UNVERIFIED'}
              compact
            />
          </div>
          {spatialFrame.crsVerified ? (
            <p className="text-xs font-mono text-[#6EE7B7]">
              EPSG:{spatialFrame.projectedSrid ?? spatialFrame.geographicSrid} ({spatialFrame.unitOfMeasure}) • v{spatialFrame.coordinateVersion}
            </p>
          ) : (
            <p className="text-xs font-mono text-[#FDE68A]">
              No VERIFIED public coordinate reference frame available.
            </p>
          )}
          <p className="text-xs text-text-secondary leading-relaxed">
            {spatialFrame.axisMappingLabel}
          </p>
        </div>

        <div className="rounded-2xl bg-[#0B0E14]/90 border border-white/[0.08] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              3D Asset Contract Status
            </span>
            {validation.dracoVersion && (
              <span className="font-mono text-[11px] text-text-primary bg-[#141923] border border-white/[0.12] px-2.5 py-0.5 rounded-full">
                Draco v{validation.dracoVersion}
              </span>
            )}
          </div>
          <p className="text-xs text-text-secondary leading-relaxed">{validation.reason}</p>
          {validation.missingContractFields.length > 0 && (
            <p className="font-mono text-[11px] text-text-secondary/90">
              Missing for live rendering: {validation.missingContractFields.join(', ')}
            </p>
          )}
        </div>
      </div>

      {!webglSupported && (
        <div className="rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3.5 flex items-center gap-2 text-xs text-[#FEF3C7]">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            WebGL rendering context is unavailable in this environment; 2D Venue Explorer remains active.
          </span>
        </div>
      )}
    </SurfaceCard>
  );
}
