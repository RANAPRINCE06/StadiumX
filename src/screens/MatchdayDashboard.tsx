import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Box,
  Building2,
  Calendar,
  CheckCircle2,
  Compass,
  DoorOpen,
  Eye,
  KeyRound,
  MapPin,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket as TicketIcon,
  Utensils,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { useMatches, useMatchDetail } from '@/features/matches/hooks/useMatches';
import { resolveTicketNavigationEligibility } from '@/features/navigation/navigationContext';
import {
  useNavigationGraphNodes,
  useStadiumStructure,
  useStadiums,
} from '@/features/navigation/hooks/useNavigationData';
import {
  useMyTicketWallet,
  useTicketMatchdayContext,
} from '@/features/tickets/hooks/useTicketWallet';
import { mapCustomerTicketDtoToTicket } from '@/features/tickets/ticketWalletApi';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import {
  Button,
  DataList,
  EmptyState,
  PageHeader,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';

export default function MatchdayDashboard() {
  const user = useAppStore((s) => s.user);
  const backendRole = useAppStore((s) => s.backendRole);
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const selectedMatchIdStore = useAppStore((s) => s.selectedMatchId);
  const selectedTicketIdStore = useAppStore((s) => s.selectedTicketIdForMatchday);
  const setSelectedMatchId = useAppStore((s) => s.setSelectedMatchId);
  const setSelectedTicketIdForMatchday = useAppStore(
    (s) => s.setSelectedTicketIdForMatchday,
  );
  const setVenueExplorerContext = useAppStore((s) => s.setVenueExplorerContext);
  const setNavigationContext = useAppStore((s) => s.setNavigationContext);
  const setCurrentScreen = useAppStore((s) => s.setCurrentScreen);

  const [manualMatchId, setManualMatchId] = useState<string>('');
  const [manualTicketId, setManualTicketId] = useState<string>('');

  const matchesQuery = useMatches();
  const matches = matchesQuery.data ?? [];

  const walletQuery = useMyTicketWallet({ page: 0, size: 20 });
  const walletDtos = walletQuery.data?.items ?? [];

  const activeTicketDto = useMemo(() => {
    const chosenId = manualTicketId || selectedTicketIdStore;
    if (chosenId) {
      return walletDtos.find((t) => t.id === chosenId) ?? walletDtos[0] ?? null;
    }
    return walletDtos[0] ?? null;
  }, [manualTicketId, selectedTicketIdStore, walletDtos]);

  const effectiveMatchId = useMemo(() => {
    if (manualMatchId && matches.some((m) => m.id === manualMatchId)) {
      return manualMatchId;
    }
    if (activeTicketDto?.matchId && matches.some((m) => m.id === activeTicketDto.matchId)) {
      return activeTicketDto.matchId;
    }
    if (selectedMatchIdStore && matches.some((m) => m.id === selectedMatchIdStore)) {
      return selectedMatchIdStore;
    }
    return matches[0]?.id ?? '';
  }, [manualMatchId, activeTicketDto?.matchId, selectedMatchIdStore, matches]);

  const matchDetailQuery = useMatchDetail(effectiveMatchId);
  const resolutionQuery = useTicketMatchdayContext(activeTicketDto?.id ?? null);

  const resolvedTicket = resolutionQuery.data?.ticket ?? activeTicketDto;
  const resolvedMatch =
    resolutionQuery.data?.match ?? matchDetailQuery.data?.match ?? null;
  const activeStadiumId =
    resolvedTicket?.stadiumId ?? resolvedMatch?.stadiumId ?? null;
  const activeStadiumCode =
    resolvedTicket?.stadiumCode ?? resolvedMatch?.stadiumCode ?? null;

  const stadiumsQuery = useStadiums();
  const structureQuery = useStadiumStructure(activeStadiumId);
  const publicNodesQuery = useNavigationGraphNodes(activeStadiumId, {
    includeUnverified: false,
  });

  const uiTicket = useMemo(
    () => (resolvedTicket ? mapCustomerTicketDtoToTicket(resolvedTicket) : null),
    [resolvedTicket],
  );

  const navEligibility = useMemo(
    () =>
      resolveTicketNavigationEligibility({
        ticket: uiTicket,
        backendStadiums: stadiumsQuery.data ?? [],
        verifiedGates: structureQuery.gates ?? [],
        verifiedNodes: publicNodesQuery.data ?? [],
        auth: { backendRole, backendSyncStatus },
      }),
    [
      uiTicket,
      stadiumsQuery.data,
      structureQuery.gates,
      publicNodesQuery.data,
      backendRole,
      backendSyncStatus,
    ],
  );

  const handleOpen3DTwin = () => {
    const res = resolutionQuery.data;
    const seat = res?.matchedOfficialSeat;
    const gateCode =
      res?.recommendedGate?.gateCode ??
      resolvedTicket?.recommendedGateCode ??
      resolvedTicket?.gateCode ??
      null;
    const sectionCode =
      res?.matchedSection?.sectionCode ?? resolvedTicket?.sectionCode ?? null;
    const targetCoords =
      seat &&
      typeof seat.localX === 'number' &&
      typeof seat.localY === 'number'
        ? { x: seat.localX, y: seat.localY, z: seat.localZ ?? 0 }
        : null;

    setVenueExplorerContext({
      stadiumId: activeStadiumId,
      stadiumCode: activeStadiumCode,
      initialViewMode: '3d',
      preferArchitectTwin:
        (activeStadiumCode ?? '').toUpperCase() === 'NMS-AHM',
      highlightGateCode: gateCode,
      highlightSectionCode: sectionCode,
      highlightSeatCode:
        seat?.officialSeatCode ?? resolvedTicket?.seatLabel ?? null,
      targetSeatLocalCoords: targetCoords,
      companionTicketId: resolvedTicket?.id ?? null,
      companionSeatLabel:
        resolvedTicket?.seatLabel || resolvedTicket?.sectionCode || null,
      sourceScreen: 'matchday',
    });
    setCurrentScreen('venues');
  };

  const handleOpenNavigation = () => {
    if (!activeStadiumId || navEligibility.kind === 'unavailable') return;
    setNavigationContext({
      stadiumId: activeStadiumId,
      stadiumCode: activeStadiumCode,
      destinationNodeId:
        navEligibility.kind === 'gate' ? navEligibility.destinationNode.id : null,
      levelId:
        navEligibility.kind === 'gate'
          ? navEligibility.destinationNode.levelId
          : null,
      includeUnverified: navEligibility.kind === 'operator_simulation',
      sourceScreen: 'direct',
    });
    setCurrentScreen('nav');
  };

  const resolution = resolutionQuery.data;
  const announcements =
    resolution?.announcements ?? matchDetailQuery.data?.announcements ?? [];
  const verifiedFacilities =
    resolution?.verifiedFacilities ?? structureQuery.facilities ?? [];

  const canOpen3DTwin = Boolean(
    activeStadiumId || (activeStadiumCode ?? '').toUpperCase() === 'NMS-AHM',
  );

  return (
    <div
      data-testid="matchday-dashboard-screen"
      className="w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6"
    >
      <PageHeader
        eyebrow="Matchday Operating Hub • 3D Twin & Seat Resolution"
        title="Matchday Dashboard"
        description="Unified spectator mission briefing combining live-registry matches, linked ticket validation, verified seat & gate resolution, 3D Digital Twin focus, and indoor navigation."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <StatusBadge
              tone={resolution?.authoritativeNavigationEligible ? 'success' : 'warning'}
              icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}
            >
              {resolution
                ? `Spatial Status: ${resolution.spatialProvenanceStatus}`
                : 'Select Linked Ticket'}
            </StatusBadge>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('events')}
              leftIcon={<Calendar className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Match Center
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('tickets')}
              leftIcon={<KeyRound className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
            >
              Link / Manage Tickets
            </Button>
            {canOpen3DTwin && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpen3DTwin}
                leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
              >
                Open in 3D Digital Twin
              </Button>
            )}
          </div>
        }
      />

      {/* Context Selectors */}
      <SurfaceCard
        tone="default"
        padding="sm"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
      >
        <div className="space-y-1">
          <label
            htmlFor="matchday-match-select"
            className="text-[11px] font-mono uppercase tracking-wider text-text-secondary block"
          >
            Selected Match Fixture
          </label>
          <select
            id="matchday-match-select"
            value={effectiveMatchId}
            onChange={(e) => {
              setManualMatchId(e.target.value);
              setSelectedMatchId?.(e.target.value || null);
            }}
            className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            {matches.length === 0 ? (
              <option value="">No backend matches loaded</option>
            ) : (
              matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.homeTeam} vs {m.awayTeam} ({m.stadiumCode} • {m.matchStatus})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="matchday-ticket-select"
            className="text-[11px] font-mono uppercase tracking-wider text-text-secondary block"
          >
            Linked Wallet Ticket
          </label>
          <select
            id="matchday-ticket-select"
            value={activeTicketDto?.id ?? ''}
            onChange={(e) => {
              setManualTicketId(e.target.value);
              setSelectedTicketIdForMatchday?.(e.target.value || null);
            }}
            disabled={walletDtos.length === 0}
            className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            {walletDtos.length === 0 ? (
              <option value="">
                {backendSyncStatus === 'authenticated'
                  ? 'No tickets in wallet — link a pass in My Tickets'
                  : 'Sign in required for persisted wallet'}
              </option>
            ) : (
              walletDtos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.ticketCode} — {t.eventTitle} ({t.validationStatus ?? 'UNVERIFIED'})
                </option>
              ))
            )}
          </select>
        </div>
      </SurfaceCard>

      {backendSyncStatus !== 'authenticated' && (
        <StatusBanner
          tone="info"
          title="Backend Session Required for Ticket Resolution"
          message={
            user
              ? 'Synchronizing or backend API unavailable. Public match and verified 3D stadium views remain inspectable.'
              : 'Sign in to access your persisted ticket wallet and ticket-to-seat spatial resolution.'
          }
        />
      )}

      {/* Main Matchday Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Match Briefing + Ticket & Seat Resolution + Gate Entry */}
        <div className="xl:col-span-7 space-y-5">
          {/* Match Overview Card */}
          <SurfaceCard tone="elevated" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="Match Overview"
              title={
                resolvedMatch
                  ? `${resolvedMatch.homeTeam} vs ${resolvedMatch.awayTeam}`
                  : 'No Match Selected'
              }
              subtitle={
                resolvedMatch
                  ? `${resolvedMatch.title} • ${resolvedMatch.venueName}`
                  : 'Choose a match from the Match Center or link a match ticket.'
              }
              actions={
                resolvedMatch ? (
                  <StatusBadge
                    tone={resolvedMatch.matchStatus === 'LIVE' ? 'error' : 'info'}
                    dot={resolvedMatch.matchStatus === 'LIVE'}
                  >
                    {resolvedMatch.matchStatus}
                  </StatusBadge>
                ) : undefined
              }
            />

            {matchesQuery.isLoading ? (
              <SkeletonBlock rows={2} />
            ) : resolvedMatch ? (
              <DataList
                columns={2}
                items={[
                  {
                    id: 'md-start',
                    label: 'Kickoff / Start',
                    value: new Date(resolvedMatch.scheduledStartAt).toLocaleString(),
                  },
                  {
                    id: 'md-gates',
                    label: 'Gates Open',
                    value: resolvedMatch.gatesOpenAt
                      ? new Date(resolvedMatch.gatesOpenAt).toLocaleString()
                      : 'TBA',
                  },
                  {
                    id: 'md-venue',
                    label: 'Stadium',
                    value: `${resolvedMatch.venueName} (${resolvedMatch.stadiumCode})`,
                  },
                  {
                    id: 'md-live',
                    label: 'Live Telemetry',
                    value: (
                      <span className="inline-flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                        {resolvedMatch.liveDataAvailable && resolvedMatch.scoreSummary
                          ? resolvedMatch.scoreSummary
                          : 'Unavailable (No Live Broadcast Feed)'}
                      </span>
                    ),
                  },
                ]}
              />
            ) : null}
          </SurfaceCard>

          {/* Linked Ticket & Seat + Recommended Gate */}
          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="Ticket-to-Seat Spatial Resolution"
              title="Seat Assignment & Recommended Gate"
              actions={
                resolvedTicket ? (
                  <StatusBadge
                    tone={
                      resolvedTicket.validationStatus === 'VERIFIED'
                        ? 'success'
                        : 'warning'
                    }
                  >
                    {resolvedTicket.validationStatus ?? 'UNVERIFIED'}
                  </StatusBadge>
                ) : undefined
              }
            />

            {resolutionQuery.isLoading ? (
              <SkeletonBlock rows={3} />
            ) : !resolvedTicket ? (
              <EmptyState
                icon={<TicketIcon className="w-5 h-5" aria-hidden="true" />}
                title="No Linked Ticket Selected"
                description="Link an existing ticket credential or complete checkout to resolve your verified stand, section, row, seat, and recommended entry gate."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setCurrentScreen('tickets')}
                  >
                    Go to Ticket Linking
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                {resolution && (
                  <StatusBanner
                    tone={
                      resolution.authoritativeNavigationEligible
                        ? 'success'
                        : 'warning'
                    }
                    title={
                      resolution.authoritativeNavigationEligible
                        ? 'Verified Seat & Gate Authority Active'
                        : 'Non-Authoritative / Unverified Spatial Fallback'
                    }
                    message={resolution.disclosureMessage}
                  />
                )}

                <DataList
                  columns={2}
                  items={[
                    {
                      id: 'tk-code',
                      label: 'Ticket Pass / Masked Credential',
                      value: `${resolvedTicket.ticketCode} (${resolvedTicket.maskedCredential ?? 'Protected'})`,
                    },
                    {
                      id: 'tk-status',
                      label: 'Ticket & Validation',
                      value: `${resolvedTicket.status} • ${resolvedTicket.validationStatus ?? 'UNVERIFIED'}`,
                    },
                    {
                      id: 'tk-stand',
                      label: 'Stand & Tier',
                      value: `${resolvedTicket.standName ?? resolvedTicket.sectionLabel ?? 'Unassigned'} • ${resolvedTicket.tierLabel ?? 'UNSPECIFIED'}`,
                    },
                    {
                      id: 'tk-seat',
                      label: 'Section / Row / Seat',
                      value:
                        [
                          resolvedTicket.sectionCode,
                          resolvedTicket.blockCode,
                          resolvedTicket.rowCode,
                          resolvedTicket.seatNumber,
                        ]
                          .filter(Boolean)
                          .join(' / ') ||
                        resolvedTicket.seatLabel ||
                        'Unassigned',
                    },
                    {
                      id: 'tk-gate',
                      label: 'Recommended Entry Gate',
                      value: (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[#34D399]">
                          <DoorOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          {resolution?.recommendedGate?.gateCode ??
                            resolvedTicket.recommendedGateCode ??
                            resolvedTicket.gateCode ??
                            'No Verified Gate Yet'}
                        </span>
                      ),
                    },
                    {
                      id: 'tk-prov',
                      label: 'Spatial Provenance',
                      value: (
                        <VenueProvenanceBadge
                          status={
                            resolution?.spatialProvenanceStatus ??
                            resolvedTicket.spatialProvenanceStatus ??
                            resolvedTicket.provenanceStatus
                          }
                          compact
                        />
                      ),
                    },
                  ]}
                />

                {resolution?.recommendedGate && (
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/8 p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-text-primary flex items-center justify-between gap-2">
                      <span>
                        {resolution.recommendedGate.gateCode} —{' '}
                        {resolution.recommendedGate.name}
                      </span>
                      <StatusBadge
                        tone={
                          resolution.recommendedGate.accessible
                            ? 'success'
                            : 'warning'
                        }
                      >
                        {resolution.recommendedGate.accessible
                          ? 'Wheelchair Accessible'
                          : 'Standard Access'}
                      </StatusBadge>
                    </div>
                    {resolution.recommendedGate.entryRestrictions && (
                      <p className="text-text-secondary">
                        Entry Restrictions:{' '}
                        {resolution.recommendedGate.entryRestrictions}
                      </p>
                    )}
                  </div>
                )}

                {/* Travel Modes & Wayfinding Entry */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/[0.08]">
                  {navEligibility.kind !== 'unavailable' &&
                  navEligibility.actionLabel ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Compass className="w-4 h-4" aria-hidden="true" />}
                      onClick={handleOpenNavigation}
                    >
                      {navEligibility.actionLabel}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled
                      title={navEligibility.reason}
                      leftIcon={<Compass className="w-4 h-4" aria-hidden="true" />}
                    >
                      Verified Routing Unavailable
                    </Button>
                  )}

                  {resolution?.allowedTravelModes && (
                    <span className="font-mono text-[11px] text-text-secondary">
                      Allowed Modes: {resolution.allowedTravelModes.join(', ')}
                    </span>
                  )}
                </div>
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Right: Central 3D Digital Twin Card + Announcements + Facilities */}
        <div className="xl:col-span-5 space-y-5">
          {/* Central 3D Stadium Twin Integration Card */}
          <SurfaceCard
            tone="elevated"
            padding="none"
            data-testid="matchday-3d-central-card"
            className="overflow-hidden border-[#10B981]/35"
          >
            <div className="relative h-48 bg-[#050608]">
              <img
                src="/assets/stadium-bowl-aerial.jpg"
                alt="3D Stadium Digital Twin Aerial View"
                className="w-full h-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#060A10] via-[#060A10]/45 to-transparent" />
              <div className="absolute top-3.5 left-3.5 flex flex-wrap gap-2">
                <StatusBadge
                  tone={resolution?.authoritativeNavigationEligible ? 'success' : 'warning'}
                  icon={<Box className="w-3 h-3" aria-hidden="true" />}
                >
                  Interactive 3D Digital Twin
                </StatusBadge>
              </div>
              <div className="absolute bottom-3.5 left-4 right-4">
                <h3 className="font-headline font-bold text-lg text-white">
                  Explore Your Seat &amp; Gate in 3D
                </h3>
                <p className="text-xs text-zinc-300 mt-0.5">
                  Launch directly into the 3D bowl with your section, gate, and View From This Seat eye-level camera ready.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  fullWidth
                  disabled={!canOpen3DTwin}
                  onClick={handleOpen3DTwin}
                  leftIcon={<Eye className="w-4 h-4" aria-hidden="true" />}
                >
                  Launch 3D Seat &amp; Gate View
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  disabled={!activeStadiumId}
                  onClick={() => {
                    if (!activeStadiumId) return;
                    setVenueExplorerContext({
                      stadiumId: activeStadiumId,
                      stadiumCode: activeStadiumCode,
                      initialViewMode: '2d',
                      initialStructureTab: 'gates',
                      sourceScreen: 'matchday',
                    });
                    setCurrentScreen('venues');
                  }}
                  leftIcon={<Building2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
                >
                  Inspect Verified Venue Map
                </Button>
              </div>
            </div>
          </SurfaceCard>

          {/* Matchday Announcements */}
          <SurfaceCard tone="default" padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Venue Bulletins"
              title={`Announcements (${announcements.length})`}
              actions={<Bell className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />}
            />
            {announcements.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No active stadium announcements for the selected match.
              </p>
            ) : (
              <ul className="space-y-2">
                {announcements.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-text-primary">{a.title}</span>
                      <StatusBadge
                        tone={
                          a.severity === 'URGENT'
                            ? 'error'
                            : a.severity === 'WARNING'
                              ? 'warning'
                              : 'info'
                        }
                      >
                        {a.severity}
                      </StatusBadge>
                    </div>
                    <p className="text-text-secondary">{a.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>

          {/* Verified Facilities */}
          <SurfaceCard tone="default" padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Verified Amenities"
              title={`Stadium Facilities (${verifiedFacilities.length})`}
              actions={<Utensils className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />}
            />
            {verifiedFacilities.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No VERIFIED/PUBLISHED stadium facilities returned for this venue yet.
              </p>
            ) : (
              <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {verifiedFacilities.slice(0, 10).map((f) => (
                  <li
                    key={f.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-medium text-text-primary flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                        {f.name}
                      </div>
                      <div className="font-mono text-[10px] text-text-secondary">
                        {f.facilityType} • {f.operatingStatus}
                      </div>
                    </div>
                    <VenueProvenanceBadge status={f.provenanceStatus} compact />
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
