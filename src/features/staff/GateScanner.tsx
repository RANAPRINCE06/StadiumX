import { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { useMatches } from '@/features/matches/hooks/useMatches';
import { useStadiumStructure } from '@/features/navigation/hooks/useNavigationData';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  appendValidationHistoryEntry,
  classifySpringGateOutcome,
  isStaffOrAdminAuthorized,
  parseTicketQrInput,
  resolveOperationalStadium,
  type GateValidationLogEntry,
  type GateValidationOutcomeKind,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import {
  useGateValidationHistory,
  useValidateGateTicketMutation,
} from '@/features/tickets/hooks/useTicketWallet';
import type { GateValidationResultDto } from '@/features/tickets/ticketWalletApi';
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
import { useAppStore } from '@/shared/store/useAppStore';

type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

interface GateScannerProps {
  authOverride?: StaffAuthSnapshot;
  initialCameraStatus?: CameraStatus;
}

const SAMPLE_FORMAT_PAYLOADS = [
  {
    label: 'Sample Signed JSON Shape',
    payload: JSON.stringify({
      v: 1,
      tId: 'STX-SAMPLE-UNISSUED',
      match: 'NMS-AHM-T20-SHOWCASE-01',
      sig: 'sample_untrusted_hmac',
    }),
  },
  {
    label: 'Sample Unsigned ID',
    payload: 'STX-UNSIGNED-001',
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
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [selectedGateCode, setSelectedGateCode] = useState<string>('');
  const [ticketInput, setTicketInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [scanResult, setScanResult] = useState<{
    outcomeKind: GateValidationOutcomeKind;
    headline: string;
    detail: string;
    rawResult: GateValidationResultDto;
    validatedAt: string;
  } | null>(null);
  const [sessionHistory, setSessionHistory] = useState<GateValidationLogEntry[]>([]);

  // Optical camera state
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>(initialCameraStatus);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const effectiveStadium = useMemo(
    () => resolveOperationalStadium(stadiums, selectedStadiumId),
    [stadiums, selectedStadiumId],
  );
  const structureQuery = useStadiumStructure(isAuthorized ? effectiveStadium?.id ?? null : null);
  const verifiedGates = structureQuery.gates;

  const matchesQuery = useMatches(
    effectiveStadium?.id ? { stadiumId: effectiveStadium.id } : {},
  );
  const stadiumMatches = matchesQuery.data ?? [];

  const gateHistoryQuery = useGateValidationHistory({ enabled: isAuthorized });
  const validateGateMutation = useValidateGateTicketMutation();

  const parsedInput = useMemo(() => parseTicketQrInput(ticketInput), [ticketInput]);

  useEffect(() => {
    setSelectedGateCode(verifiedGates[0]?.gateCode ?? '');
  }, [effectiveStadium?.id, verifiedGates]);

  const stopCameraStream = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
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
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleStartCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unavailable');
      setCameraNote(
        'Camera mediaDevices API is unavailable in this browser or context. Use manual QR/credential entry below.',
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

      const BarcodeDetectorCtor =
        typeof window !== 'undefined'
          ? (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => { detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector
          : undefined;

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        setCameraNote(
          'Optical QR scanner active. Point camera at ticket QR or use manual fallback below.',
        );
        scanTimerRef.current = window.setInterval(() => {
          const video = videoRef.current;
          if (!video || video.readyState < 2) return;
          void detector
            .detect(video)
            .then((codes) => {
              const raw = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0)?.rawValue;
              if (raw) {
                setTicketInput(raw.trim());
                setValidationError(null);
                setCameraNote('QR payload captured from camera. Click "Verify Ticket with Server".');
              }
            })
            .catch(() => {
              // Ignore transient frame decode failures
            });
        }, 500);
      } else {
        setCameraNote(
          'Camera preview active; browser BarcodeDetector API unavailable here, so paste scanned QR payload below for server verification.',
        );
      }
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
          'No accessible camera device detected. Continue with manual QR JSON or credential entry below.',
        );
      }
    }
  };

  const handleSelectStadium = (stadiumId: string) => {
    setSelectedStadiumId(stadiumId);
    setSelectedMatchId('');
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

    const trimmed = ticketInput.trim();
    if (!trimmed) {
      setValidationError('Enter or scan a QR payload or ticket credential first.');
      return;
    }

    setScanResult(null);

    try {
      const res = await validateGateMutation.mutateAsync({
        qrPayloadOrCredential: trimmed,
        stadiumId: effectiveStadium?.id ?? null,
        matchId: selectedMatchId || null,
        gateCode: selectedGateCode || null,
      });

      const classification = classifySpringGateOutcome(res.outcome, res.message);
      const gateLabel =
        res.validatedGateCode ||
        res.recommendedGateCode ||
        selectedGateCode ||
        'UNASSIGNED-GATE';
      const validatedAt = res.validatedAt || new Date().toISOString();
      const ticketDisplayId = res.ticketCode || res.maskedCredential || parsedInput.ticketId || 'UNMATCHED';

      setScanResult({
        outcomeKind: classification.kind,
        headline: classification.headline,
        detail: classification.detail,
        rawResult: res,
        validatedAt,
      });

      setSessionHistory((prev) =>
        appendValidationHistoryEntry(prev, {
          id: `${ticketDisplayId}-${Date.now()}`,
          ticketId: ticketDisplayId,
          stadiumLabel: res.stadiumCode || effectiveStadium?.code || 'UNSPECIFIED',
          gateLabel,
          outcome: classification.kind,
          gateStatus: classification.headline,
          validatedAt,
          verificationSource: res.verificationSource,
        }),
      );

      addToast({
        title: `GATE CHECK: ${classification.headline}`,
        message: `${ticketDisplayId} (${gateLabel})`,
        type: classification.kind === 'valid' ? 'success' : 'error',
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Spring Boot gate-validation endpoint unreachable or returned an error.';
      setValidationError(message);
      addToast({
        title: 'Gate Validation Request Failed',
        message,
        type: 'error',
      });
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
              leftIcon={<Compass className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
              onClick={() => setCurrentScreen('venues')}
            >
              Return to Venue Explorer
            </Button>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  const persistedHistory = gateHistoryQuery.data ?? [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="scan" selectedStadium={effectiveStadium} />

      <SurfaceCard tone="elevated" padding="lg" className="bg-[#101622] border-white/[0.10] sx-reveal">
        <PageHeader
          eyebrow="Staff Operations"
          title="Staff Gate Validation Terminal"
          description="Scan or enter a ticket QR code to verify entry and prevent duplicate scans."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <StatusBadge tone="success" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
                Gate Scanner
              </StatusBadge>
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-2xl border border-white/[0.10] bg-[#06080D]/80 px-3.5 py-2 text-left lg:text-right shrink-0">
                <span className="text-[10px] font-mono text-[#64748B] block uppercase tracking-wider">
                  Gate Context
                </span>
                <span className="text-[#34D399] font-mono font-semibold text-xs tabular-nums">
                  {effectiveStadium?.code ?? 'NO VENUE'} · {selectedGateCode || 'UNASSIGNED'}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                aria-expanded={showDiagnostics}
                onClick={() => setShowDiagnostics((open) => !open)}
                leftIcon={<Info className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Diagnostics
              </Button>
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
              id="scanner-match-select"
              label="Active Match Context (Enforces Wrong-Match Check)"
            >
              <select
                id="scanner-match-select"
                value={selectedMatchId}
                onChange={(e) => setSelectedMatchId(e.target.value)}
                className="w-full min-h-10 rounded-xl bg-surface-primary border border-white/[0.12] px-3.5 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-[#10B981]/60"
              >
                <option value="">Any Match at Selected Stadium</option>
                {stadiumMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.matchCode} — {m.homeTeam} vs {m.awayTeam} ({m.matchStatus})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="scanner-gate-select"
              label={`Assigned Verified Gate (${effectiveStadium?.code ?? 'N/A'})`}
            >
              {verifiedGates.length > 0 ? (
                <select
                  id="scanner-gate-select"
                  value={selectedGateCode}
                  onChange={(e) => setSelectedGateCode(e.target.value)}
                  className="w-full min-h-10 rounded-xl bg-surface-primary border border-white/[0.12] px-3.5 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-[#10B981]/60"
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
                <div className="relative rounded-2xl overflow-hidden border border-[#10B981]/50 bg-[#06080D]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    aria-label="Live QR camera feed"
                    className="w-full h-52 object-cover"
                  />
                  {/* Corner Reticle Brackets + Animated Laser Sweep */}
                  <div className="pointer-events-none absolute inset-6" aria-hidden="true">
                    <span className="absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-[#10B981] rounded-tl-md" />
                    <span className="absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-[#10B981] rounded-tr-md" />
                    <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#10B981] rounded-bl-md" />
                    <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#10B981] rounded-br-md" />
                    <span className="sx-scan-sweep" />
                  </div>
                </div>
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
              <div className="relative overflow-hidden rounded-2xl border border-dashed border-[#10B981]/35 bg-[#06080D]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {/* Animated reticle preview even on standby */}
                <div className="flex items-start gap-3">
                  <div className="relative h-12 w-12 shrink-0 rounded-xl border border-[#10B981]/40 bg-[#101622] flex items-center justify-center overflow-hidden">
                    {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                      <CameraOff className="w-5 h-5 text-[#F59E0B]" aria-hidden="true" />
                    ) : (
                      <Camera className="w-5 h-5 text-[#34D399]" aria-hidden="true" />
                    )}
                    <span className="sx-scan-sweep" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {cameraNote ||
                      'Camera preview is on standby. Activate optical reader or paste scanned QR JSON / credential below.'}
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
              </div>
            )}

            {cameraStatus === 'active' && cameraNote && (
              <p className="text-xs text-text-secondary">{cameraNote}</p>
            )}
          </SurfaceCard>

          <SurfaceCard tone="default" padding="md" className="space-y-5">
            <SectionHeader
              eyebrow="Manual Verification"
              title="Ticket QR / Credential Input"
            />

            <form onSubmit={handleValidateTicket} className="space-y-4">
              <FormField
                id="scanner-qr-input"
                label="Signed QR JSON Payload, TICKET_CODE:SIG, or Manual Credential"
              >
                <textarea
                  id="scanner-qr-input"
                  rows={4}
                  value={ticketInput}
                  onChange={(e) => {
                    setTicketInput(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder='{"v":1,"tId":"STX-...","match":"...","sig":"<hmac>"}'
                  className="w-full rounded-xl bg-surface-primary border border-white/[0.12] p-3.5 text-[#6EE7B7] font-mono text-xs focus:outline-none focus:border-[#10B981]/60 resize-none"
                />
              </FormField>

              {ticketInput.trim().length > 0 && (
                <SurfaceCard tone="subtle" padding="sm" className="font-mono text-[11px] space-y-1">
                  <div className="text-text-secondary">
                    Local Parse Preview (Not Validated):{' '}
                    <span className="text-text-primary">
                      Ticket = {parsedInput.ticketId || 'Credential String'}
                    </span>{' '}
                    •{' '}
                    <span
                      className={
                        parsedInput.hasExplicitSignature ? 'text-[#34D399]' : 'text-[#FFD796]'
                      }
                    >
                      {parsedInput.hasExplicitSignature ? 'Signature Present' : 'Manual Credential Mode'}
                    </span>
                  </div>
                </SurfaceCard>
              )}

              {validationError && (
                <StatusBanner
                  tone="error"
                  title="Validation Request Error"
                  message={validationError}
                />
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                disabled={validateGateMutation.isPending || !ticketInput.trim()}
                leftIcon={
                  validateGateMutation.isPending ? (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )
                }
              >
                {validateGateMutation.isPending ? 'Validating with Server...' : 'Verify Ticket with Server'}
              </Button>
            </form>

            {showDiagnostics && (
              <div className="border-t border-white/10 pt-4 space-y-3">
                <p className="font-mono text-[11px] text-text-secondary">
                  Endpoint: <span className="text-text-primary">/api/v1/ticketing/gate/validate</span>
                </p>
                <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary block">
                  Load Untrusted Test String (Rejected by Server)
                </span>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_FORMAT_PAYLOADS.map((sample) => (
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
            )}
          </SurfaceCard>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <SurfaceCard tone="elevated" padding="md" className="space-y-5">
            <SectionHeader
              title="Gate Clearance Result"
              subtitle="Live transactional response from Spring Boot."
              actions={
                <StatusBadge
                  tone={scanResult ? (scanResult.outcomeKind === 'valid' ? 'success' : 'error') : 'neutral'}
                  className="font-mono text-[10px] uppercase"
                >
                  {scanResult ? scanResult.headline : 'Server Response Required'}
                </StatusBadge>
              }
            />

            {scanResult ? (
              <div className="space-y-4 sx-sheet-up">
                <div
                  role="status"
                  className={`rounded-2xl border-2 px-5 py-5 flex items-center justify-between gap-4 shadow-xl ${
                    scanResult.outcomeKind === 'valid'
                      ? 'bg-[#10B981]/18 border-[#10B981] text-[#A7F3D0] shadow-[0_14px_34px_-16px_rgba(16,185,129,0.55)]'
                      : 'bg-[#EF4444]/18 border-[#EF4444] text-[#FECACA] shadow-[0_14px_34px_-16px_rgba(239,68,68,0.55)]'
                  }`}
                >
                  <div>
                    <p className="text-2xl font-extrabold tracking-wide uppercase">
                      {scanResult.outcomeKind === 'valid' ? 'Entry Allowed' : 'Entry Rejected'}
                    </p>
                    <p className="text-xs opacity-90 mt-1 font-mono">
                      {scanResult.headline} — {scanResult.rawResult.ticketCode ?? 'REJECTED'}
                    </p>
                  </div>
                  {scanResult.outcomeKind === 'valid' ? (
                    <CheckCircle2 className="w-10 h-10 shrink-0 text-[#34D399]" aria-hidden="true" />
                  ) : (
                    <AlertOctagon className="w-10 h-10 shrink-0 text-[#F87171]" aria-hidden="true" />
                  )}
                </div>

                <StatusBanner
                  tone={
                    scanResult.outcomeKind === 'valid'
                      ? 'success'
                      : scanResult.outcomeKind === 'used' || scanResult.outcomeKind === 'expired'
                        ? 'warning'
                        : 'error'
                  }
                  title={scanResult.headline}
                  message={scanResult.detail}
                />

                <DataList
                  columns={2}
                  items={[
                    {
                      id: 'source',
                      label: 'Verification Source',
                      value: scanResult.rawResult.verificationSource,
                    },
                    {
                      id: 'state',
                      label: 'Persisted Ticket State',
                      value: scanResult.rawResult.ticketState,
                    },
                    {
                      id: 'gate',
                      label: 'Validated Gate',
                      value:
                        scanResult.rawResult.validatedGateCode ||
                        scanResult.rawResult.recommendedGateCode ||
                        selectedGateCode ||
                        'Unassigned',
                    },
                    {
                      id: 'cred',
                      label: 'Masked Credential',
                      value: scanResult.rawResult.maskedCredential || 'Hidden',
                    },
                    {
                      id: 'seat',
                      label: 'Section / Seat',
                      value:
                        [scanResult.rawResult.sectionCode, scanResult.rawResult.seatLabel]
                          .filter(Boolean)
                          .join(' • ') || 'N/A',
                    },
                    {
                      id: 'pay',
                      label: 'Payment Status',
                      value: scanResult.rawResult.paymentStatus
                        ? `${scanResult.rawResult.paymentStatus} (${scanResult.rawResult.issuanceStatus ?? ''})`
                        : 'External Link / N/A',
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
              title="Session Scan Log & Persisted Gate Audits"
              actions={
                <StatusBadge tone="neutral" className="font-mono text-[10px] uppercase">
                  {sessionHistory.length} session • {persistedHistory.length} persisted
                </StatusBadge>
              }
            />

            {sessionHistory.length === 0 && persistedHistory.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No gate validation checks recorded yet. All turnstile checks are audited in PostgreSQL without exposing raw customer credentials.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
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

                {persistedHistory.map((audit) => (
                  <SurfaceCard
                    key={audit.id}
                    tone="subtle"
                    padding="sm"
                    className="flex items-center justify-between gap-3 text-xs font-mono border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-text-primary block truncate">
                        {audit.ticketCode ?? audit.ticketId ?? 'GATE-SCAN'}
                      </span>
                      <span className="text-[11px] text-text-secondary block truncate">
                        Gate: {audit.gateCode ?? 'Unassigned'} • {audit.providerCode ?? 'STADIUMX_GATE'}
                      </span>
                    </div>
                    <StatusBadge
                      tone={
                        audit.validationOutcome === 'ACCEPTED'
                          ? 'success'
                          : audit.validationOutcome === 'ALREADY_USED' ||
                              audit.validationOutcome === 'EXPIRED'
                            ? 'warning'
                            : 'error'
                      }
                      className="font-mono text-[10px] uppercase shrink-0"
                    >
                      {audit.validationOutcome ?? audit.actionType}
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
