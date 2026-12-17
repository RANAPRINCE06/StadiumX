import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Ban, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import type { StadiumDto } from '@/shared/types/venue';
import type { Venue3DModelManifestDto } from '../../types/digitalTwin';

export type GovernanceTransitionKind = 'verify' | 'publish' | 'reject' | 'withdraw';

export interface ManifestTransitionDialogProps {
  isOpen: boolean;
  action: GovernanceTransitionKind | null;
  manifest: Venue3DModelManifestDto | null;
  stadium: StadiumDto;
  currentlyActiveManifest: Venue3DModelManifestDto | null;
  isSubmitting: boolean;
  serverError: unknown;
  onClose: () => void;
  onConfirm: (action: GovernanceTransitionKind, reason: string) => Promise<void>;
}

export function ManifestTransitionDialog({
  isOpen,
  action,
  manifest,
  stadium,
  currentlyActiveManifest,
  isSubmitting,
  serverError,
  onClose,
  onConfirm,
}: ManifestTransitionDialogProps) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setValidationError(null);
    }
  }, [isOpen, action, manifest?.id]);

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

  if (!isOpen || !action || !manifest) {
    return null;
  }

  const requiresReason = action === 'reject' || action === 'withdraw';
  const formattedServerError = serverError ? formatNavigationError(serverError) : null;

  const metaByAction: Record<
    GovernanceTransitionKind,
    {
      title: string;
      confirmLabel: string;
      toneClass: string;
      icon: typeof CheckCircle2;
    }
  > = {
    verify: {
      title: `Verify Provenance — v${manifest.modelVersion}`,
      confirmLabel: 'Confirm Verification (VERIFIED)',
      toneClass: 'bg-emerald-500 hover:bg-emerald-400 text-black',
      icon: ShieldCheck,
    },
    publish: {
      title: `Publish 3D Model — v${manifest.modelVersion}`,
      confirmLabel: 'Confirm Publication (PUBLISHED)',
      toneClass: 'bg-[#10B981] hover:bg-[#34D399] text-[#03140D]',
      icon: CheckCircle2,
    },
    reject: {
      title: `Reject Candidate — v${manifest.modelVersion}`,
      confirmLabel: 'Confirm Rejection (REJECTED)',
      toneClass: 'bg-red-500 hover:bg-red-400 text-white',
      icon: Ban,
    },
    withdraw: {
      title: `Withdraw Active Model — v${manifest.modelVersion}`,
      confirmLabel: 'Confirm Withdrawal',
      toneClass: 'bg-red-600 hover:bg-red-500 text-white',
      icon: AlertTriangle,
    },
  };

  const meta = metaByAction[action];
  const Icon = meta.icon;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (requiresReason && !trimmed) {
      setValidationError(
        action === 'reject'
          ? 'A rejection reason is required.'
          : 'A withdrawal reason is required.',
      );
      return;
    }
    setValidationError(null);
    await onConfirm(action, trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transition-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[rgba(130,144,168,0.28)] sx-surface-elevated p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <Icon className="w-5 h-5 text-[#6EE7B7] shrink-0" aria-hidden="true" />
            <h2
              id="transition-dialog-title"
              className="font-headline font-bold text-base uppercase tracking-wider text-white"
            >
              {meta.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1 text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {action === 'publish' && (
          <NavigationStatusBanner
            tone="warning"
            title="Public Digital Twin Publication Impact"
            message={
              currentlyActiveManifest && currentlyActiveManifest.id !== manifest.id
                ? `Publishing v${manifest.modelVersion} makes this asset live for all public viewers on ${stadium.name} (${stadium.code}) and will deactivate currently active v${currentlyActiveManifest.modelVersion} while preserving it in version history.`
                : `Publishing v${manifest.modelVersion} activates this asset as the official public 3D Digital Twin for ${stadium.name} (${stadium.code}).`
            }
          />
        )}

        {action === 'withdraw' && (
          <NavigationStatusBanner
            tone="warning"
            title="Immediate Public Removal"
            message={`Withdrawing v${manifest.modelVersion} immediately removes it from public Venue Explorer & Digital Twin discovery. The version history and audit log remain preserved.`}
          />
        )}

        {action === 'verify' && (
          <NavigationStatusBanner
            tone="info"
            title="Surveyed Real-World Provenance Sign-Off"
            message="Confirm that physical geometry, coordinate frame alignment, and origin match surveyed stadium records. Verification sets status to VERIFIED prior to publication."
          />
        )}

        {formattedServerError && (
          <NavigationStatusBanner
            tone="error"
            title={formattedServerError.title}
            code={formattedServerError.code}
            message={formattedServerError.message}
          />
        )}

        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-4">
          <div>
            <label
              htmlFor="transition-reason-input"
              className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
            >
              {requiresReason ? 'Audit Reason (Required) *' : 'Verification Notes (Optional)'}
            </label>
            <textarea
              id="transition-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={
                action === 'reject'
                  ? 'Describe missing survey proof, mismatched coordinates, or asset issues...'
                  : action === 'withdraw'
                    ? 'Explain reason for removing published model from public visibility...'
                    : 'Optional verification notes (e.g., surveyor sign-off reference)...'
              }
              className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            />
            {validationError && (
              <p className="text-[11px] text-red-300 mt-1" role="alert">
                {validationError}
              </p>
            )}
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
              className={`rounded-xl px-4 py-2 font-headline font-black text-xs uppercase tracking-wider transition-colors disabled:opacity-50 ${meta.toneClass}`}
            >
              {isSubmitting ? 'Processing...' : meta.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
