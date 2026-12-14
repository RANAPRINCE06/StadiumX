import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Compass,
  Info,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  VideoOff,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { useStadiumStructure } from '@/features/navigation/hooks/useNavigationData';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  appendValidationHistoryEntry,
  classifyGateValidationOutcome,
  isStaffOrAdminAuthorized,
  parseTicketQrInput,
  resolveOperationalStadium,
  type GateValidationLogEntry,
  type GateValidationOutcomeKind,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  DataList,
  EmptyState,
  FormField,
  PageHeader,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { validateGateTicket } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';

type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

interface GateScannerProps {
  authOverride?: StaffAuthSnapshot;
  initialCameraStatus?: CameraStatus;
}

const DEMO_SAMPLE_QR_PAYLOADS = [
  {
    label: 'Sample Valid Payload',
    payload: JSON.stringify({
      tId: 'TKT_VIP_89021',
      gate: 'GATE-A14',
      sig: 'demo_hmac_preview_01',
    }),
  },
  {
    label: 'Sample Unsigned ID',
    payload: 'TKT_UNSIGNED_001',
  },
] as const;

export default function GateScanner({
  authOverride,
  initialCameraStatus = 'idle',
}: GateScannerProps) {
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

  const isAuthorized = isStaffOrAdminAuthorized({ backendRole, backendSyncStatus });

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(
    venueExplorerContext?.stadiumId ?? null,
  );
  const [selectedGateCode, setSelectedGateCode] = useState<string>('');
  const [ticketInput, setTicketInput] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{
    outcome: GateValidationOutcomeKind;
    headline: string;
    detail: string;
    ticketId: string;
    gate: string;
    validatedAt: string;
  } | null>(null);
  const [sessionHistory, setSessionHistory] = useState<GateValidationLogEntry[]>([]);

  // Camera state
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>(initialCameraStatus);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const effectiveStadium = useMemo(
    () => resolveOperationalStadium(stadiums, selectedStadiumId),
    [stadiums, selectedStadiumId],
  );
  const structureQuery = useStadiumStructure(isAuthorized ? effectiveStadium?.id ?? null : null);
  const verifiedGates = structureQuery.gates;

  const parsedInput = useMemo(() => parseTicketQrInput(ticketInput), [ticketInput]);

  useEffect(() => {
    setSelectedGateCode(verifiedGates[0]?.gateCode ?? '');
  }, [effectiveStadium?.id, verifiedGates]);

  const stopCameraStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus('idle');
    setCameraNote(null);
  };

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleStartCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unavailable');
      setCameraNote(
        'Camera mediaDevices API is unavailable in this browser or context. Use manual QR/JSON entry below.',
      );
      return;
    }

    setCameraStatus('requesting');
    setCameraNote(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraStatus('active');
      const hasBarcodeDetector =
        typeof window !== 'undefined' && 'BarcodeDetector' in window;
      setCameraNote(
        hasBarcodeDetector
          ? 'Camera stream active. Frame a ticket QR code or paste payload directly below.'
          : 'Camera preview active; browser BarcodeDetector API unavailable here, so paste scanned QR payload below for server check.',
      );
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraStatus('denied');
        setCameraNote(
          'Camera permission was denied. Enable camera access in browser site settings or paste QR payload manually.',
        );
      } else {
        setCameraStatus('unavailable');
        setCameraNote(
          'No accessible camera device detected. Continue with manual QR JSON or Ticket ID:Signature entry.',
        );
      }
    }
  };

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

  const handleValidateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorized) return;
    setValidationError(null);

    if (!parsedInput.ticketId || !parsedInput.signature || parsedInput.parseError) {
      setValidationError(
        parsedInput.parseError ||
          'Provide both a valid ticket ID and explicit HMAC signature before server validation.',
      );
      return;
    }

    setIsValidating(true);
    setScanResult(null);

    try {
      const res = await validateGateTicket({
        ticketId: parsedInput.ticketId,
        signature: parsedInput.signature,
      });

      const classification = classifyGateValidationOutcome(res);
      const gateLabel =
        res.gate ||
        selectedGateCode ||
        parsedInput.gateHint ||
        'Express Endpoint Default';
      const validatedAt = res.validatedAt || new Date().toISOString();
      const ticketId = res.ticketId || parsedInput.ticketId;

      setScanResult({
        outcome: classification.kind,
        headline: classification.headline,
        detail: classification.detail,
        ticketId,
        gate: gateLabel,
        validatedAt,
      });

      setSessionHistory((prev) =>
        appendValidationHistoryEntry(prev, {
          id: `${ticketId}-${Date.now()}`,
          ticketId,
          stadiumLabel: effectiveStadium?.code ?? 'UNSPECIFIED',
          gateLabel,
          outcome: classification.kind,
          gateStatus: classification.headline,
          validatedAt,
        }),
      );

      addToast({
        title:
          classification.kind === 'valid'
            ? 'GATE CHECK PASSED'
            : `GATE CHECK: ${classification.headline}`,
        message: `${ticketId} (${gateLabel})`,
        type: classification.kind === 'valid' ? 'success' : 'error',
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Express gate-validation endpoint unreachable or returned an error.';
      setValidationError(message);
      addToast({
        title: 'Server Validation Unavailable',
        message,
        type: 'error',
      });
    } finally {
      setIsValidating(false);
    }
  };

  if (backendSyncStatus === 'loading') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-4">
        <SkeletonBlock rows={4} />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
        <SurfaceCard tone="elevated" padding="lg" className="border-[#FF5D73]/35 space-y-5">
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
                Gate Scanner — Access Restricted
              </h1>
            </div>
          </div>

          <StatusBanner
            tone="error"
            title="Authenticated STAFF or COMMAND_ADMIN Role Required"
            message={
              backendSyncError ||
              'Turnstile ticket validation is restricted to authenticated STAFF or COMMAND_ADMIN operators verified by Spring Boot.'
            }
          />

          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setCurrentScreen('profile')}>
              Inspect Session Diagnostics
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Compass className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
              onClick={() => setCurrentScreen('venues')}
            >
              Return to Venue Explorer
            </Button>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="scan" selectedStadium={effectiveStadium} />

      <SurfaceCard tone="elevated" padding="lg">
        <PageHeader
          eyebrow="Staff Operations • Turnstile Entry"
          title="Staff Gate Validation Terminal"
          description="Inspect decoded QR payloads and submit them explicitly to the backend validation endpoint. Locally decoded QR text is never treated as valid turnstile authorization."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <StatusBadge tone="info" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
                Staff Operations • Gate Scanner
              </StatusBadge>
              <StatusBadge tone="warning" icon={<Info className="w-3.5 h-3.5" aria-hidden="true" />}>
                Server Endpoint: /api/tickets/validate-gate (Stateless Prototype)
              </StatusBadge>
            </div>
          }
          actions={
            <div className="rounded-xl border border-[rgba(130,144,168,0.22)] bg-surface-primary/90 px-4 py-2.5 text-left lg:text-right shrink-0">
              <span className="text-[10px] font-mono text-text-secondary block uppercase tracking-wider">
                Selected Gate Context
              </span>
              <span className="text-[#00D9FF] font-mono font-semibold text-sm">
                {effectiveStadium?.code ?? 'NO VENUE'} //{' '}
                {selectedGateCode || 'NO VERIFIED GATE ASSIGNED'}
              </span>
            </div>
          }
          className="border-b-0 pb-0"
        />
      </SurfaceCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-6">
          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <VenueStadiumSelector
              stadiums={stadiums}
              selectedStadiumId={effectiveStadium?.id ?? null}
              onSelectStadium={handleSelectStadium}
              isLoading={stadiumsQuery.isLoading}
              error={stadiumsQuery.error}
            />

            <FormField
              id="scanner-gate-select"
              label={`Assigned Verified Gate (${effectiveStadium?.code ?? 'N/A'})`}
            >
              {verifiedGates.length > 0 ? (
                <select
                  id="scanner-gate-select"
                  value={selectedGateCode}
                  onChange={(e) => setSelectedGateCode(e.target.value)}
                  className="w-full min-h-10 rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] px-3.5 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-[#00D9FF]/60"
                >
                  {verifiedGates.map((g) => (
                    <option key={g.id} value={g.gateCode}>
                      {g.gateCode} — {g.name} ({g.provenanceStatus})
                    </option>
                  ))}
                </select>
              ) : (
                <StatusBanner
                  tone="warning"
                  title="Gate Context Unassigned"
                  message={`No verified public gates returned for ${effectiveStadium?.name ?? 'this stadium'}. Gate context remains unassigned rather than fabricated.`}
                />
              )}
            </FormField>
          </SurfaceCard>

          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="Camera Reader"
              title="Optical Camera Reader"
              actions={
                <StatusBadge
                  tone={
                    cameraStatus === 'active'
                      ? 'success'
                      : cameraStatus === 'denied' || cameraStatus === 'unavailable'
                        ? 'warning'
                        : 'neutral'
                  }
                  dot
                  className="font-mono uppercase text-[10px]"
                >
                  Status: {cameraStatus}
                </StatusBadge>
              }
            />

            {cameraStatus === 'active' ? (
              <div className="space-y-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Live QR camera feed"
                  className="w-full h-48 rounded-2xl bg-midnight border border-[#00D9FF]/40 object-cover"
                />
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<VideoOff className="w-4 h-4" aria-hidden="true" />}
                  onClick={stopCameraStream}
                >
                  Stop Camera
                </Button>
              </div>
            ) : (
              <SurfaceCard
                tone="subtle"
                padding="sm"
                className="border-dashed flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                    <CameraOff className="w-5 h-5 text-[#FFB547] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Camera className="w-5 h-5 text-text-secondary shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {cameraNote ||
                      'Camera preview is on standby. Activate optical reader or paste scanned QR JSON below.'}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={cameraStatus === 'requesting'}
                  onClick={() => {
                    void handleStartCamera();
                  }}
                  className="shrink-0"
                >
                  {cameraStatus === 'requesting' ? 'Requesting...' : 'Enable Camera'}
                </Button>
              </SurfaceCard>
            )}

            {cameraStatus === 'active' && cameraNote && (
              <p className="text-xs text-text-secondary">{cameraNote}</p>
            )}
          </SurfaceCard>

          <SurfaceCard tone="default" padding="md" className="space-y-5">
            <SectionHeader
              eyebrow="Manual Verification"
              title="Ticket QR / Signature Input"
            />

            <form onSubmit={handleValidateTicket} className="space-y-4">
              <FormField
                id="scanner-qr-input"
                label="QR JSON Payload or TICKET_ID:SIGNATURE"
              >
                <textarea
                  id="scanner-qr-input"
                  rows={4}
                  value={ticketInput}
                  onChange={(e) => {
                    setTicketInput(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder='{"tId":"TKT_VIP_89021","sig":"<hmac_sha256>"}'
                  className="w-full rounded-xl bg-surface-primary border border-[rgba(130,144,168,0.24)] p-3.5 text-[#8CEEFF] font-mono text-xs focus:outline-none focus:border-[#00D9FF]/60 resize-none"
                />
              </FormField>

              {ticketInput.trim().length > 0 && (
                <SurfaceCard tone="subtle" padding="sm" className="font-mono text-[11px] space-y-1">
                  <div className="text-text-secondary">
                    Local Parse Preview (Not Validated):{' '}
                    <span className="text-text-primary">
                      Ticket = {parsedInput.ticketId || 'None'}
                    </span>{' '}
                    •{' '}
                    <span
                      className={
                        parsedInput.hasExplicitSignature ? 'text-[#00D9FF]' : 'text-[#FFD796]'
                      }
                    >
                      {parsedInput.hasExplicitSignature ? 'Signature Present' : 'No Signature'}
                    </span>
                  </div>
                  {parsedInput.parseError && (
                    <p className="text-[#FFD796]">{parsedInput.parseError}</p>
                  )}
                </SurfaceCard>
              )}

              {validationError && (
                <StatusBanner
                  tone="error"
                  title="Validation Rejected"
                  message={validationError}
                />
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={isValidating || !ticketInput.trim()}
                leftIcon={
                  isValidating ? (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )
                }
              >
                {isValidating ? 'Validating with Backend...' : 'Verify Ticket with Server'}
              </Button>
            </form>

            <div className="border-t border-[rgba(130,144,168,0.16)] pt-4 space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary block">
                Load Demo Input String (Does Not Auto-Approve)
              </span>
              <div className="flex flex-wrap gap-2">
                {DEMO_SAMPLE_QR_PAYLOADS.map((sample) => (
                  <Button
                    key={sample.label}
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setTicketInput(sample.payload);
                      setValidationError(null);
                    }}
                    className="font-mono text-xs"
                  >
                    {sample.label}
                  </Button>
                ))}
              </div>
            </div>
          </SurfaceCard>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <SurfaceCard tone="elevated" padding="md" className="space-y-5">
            <SectionHeader
              title="Gate Clearance Result"
              subtitle="Live cryptographic response from /api/tickets/validate-gate."
              actions={
                <StatusBadge tone="neutral" className="font-mono text-[10px] uppercase">
                  Server Response Required
                </StatusBadge>
              }
            />

            {scanResult ? (
              <div className="space-y-4">
                <StatusBanner
                  tone={
                    scanResult.outcome === 'valid'
                      ? 'success'
                      : scanResult.outcome === 'used' || scanResult.outcome === 'expired'
                        ? 'warning'
                        : 'error'
                  }
                  title={`${scanResult.headline} — ${scanResult.ticketId}`}
                  message={scanResult.detail}
                  action={
                    scanResult.outcome === 'valid' ? (
                      <CheckCircle2 className="w-6 h-6 text-[#7AE8BE]" aria-hidden="true" />
                    ) : scanResult.outcome === 'used' || scanResult.outcome === 'expired' ? (
                      <Clock className="w-6 h-6 text-[#FFD796]" aria-hidden="true" />
                    ) : (
                      <AlertOctagon className="w-6 h-6 text-[#FFA8B4]" aria-hidden="true" />
                    )
                  }
                />

                <DataList
                  columns={1}
                  items={[
                    { id: 'gate', label: 'Gate Context', value: scanResult.gate },
                    { id: 'validated', label: 'Validated Timestamp', value: scanResult.validatedAt },
                    {
                      id: 'persistence',
                      label: 'Backend Persistence Note',
                      value: 'Stateless Express prototype endpoint (no DB ticket-use mutation)',
                    },
                  ]}
                />
              </div>
            ) : (
              <EmptyState
                icon={<QrCode className="w-5 h-5" aria-hidden="true" />}
                title="Awaiting Explicit Server Validation"
                description="Tickets are never marked valid or consumed locally without an authorized backend response."
              />
            )}
          </SurfaceCard>

          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <SectionHeader
              title="Session Scan Log (In-Memory Only)"
              actions={
                <StatusBadge tone="neutral" className="font-mono text-[10px] uppercase">
                  {sessionHistory.length} attempt(s)
                </StatusBadge>
              }
            />

            {sessionHistory.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No server ticket checks executed in this browser session yet. Persistent scan audit history requires backend storage support.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sessionHistory.map((entry) => (
                  <SurfaceCard
                    key={entry.id}
                    tone="subtle"
                    padding="sm"
                    className="flex items-center justify-between gap-3 text-xs font-mono"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-text-primary block truncate">
                        {entry.ticketId}
                      </span>
                      <span className="text-[11px] text-text-secondary">
                        {entry.stadiumLabel} • {entry.gateLabel}
                      </span>
                    </div>
                    <StatusBadge
                      tone={
                        entry.outcome === 'valid'
                          ? 'success'
                          : entry.outcome === 'used' || entry.outcome === 'expired'
                            ? 'warning'
                            : 'error'
                      }
                      className="font-mono text-[10px] uppercase shrink-0"
                    >
                      {entry.gateStatus}
                    </StatusBadge>
                  </SurfaceCard>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
