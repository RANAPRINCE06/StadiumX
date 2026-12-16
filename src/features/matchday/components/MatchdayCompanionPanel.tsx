import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Building2,
  Compass,
  DoorOpen,
  Info,
  MapPin,
  Radio,
  ShieldCheck,
  Sparkles,
  Ticket as TicketIcon,
  Utensils,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import {
  buildCompanionVenueExplorerContext,
  resolveCompanionTicketState,
} from '@/features/matchday/companionUtils';
import { useNavigationGraphNodes } from '@/features/navigation/hooks/useNavigationData';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import {
  useVenueExplorerData,
  useVenueNearbyFacilities,
  useVenueStadiums,
} from '@/features/venues/hooks/useVenueExplorer';
import { subscribeToAlerts, type Alert } from '@/lib/db';
import {
  Button,
  DataList,
  EmptyState,
  ErrorState,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';
import type { Ticket } from '@/shared/types';

export interface MatchdayCompanionPanelProps {
  ticket: Ticket | null;
  alertsOverride?: Alert[];
}

export function MatchdayCompanionPanel({
  ticket,
  alertsOverride,
}: MatchdayCompanionPanelProps) {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setVenueExplorerContext = useAppStore(
    (state) => state.setVenueExplorerContext,
  );
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);

  const [alerts, setAlerts] = useState<Alert[]>(alertsOverride ?? []);
  const [alertsSubscribed, setAlertsSubscribed] = useState(
    Boolean(alertsOverride),
  );

  useEffect(() => {
    if (alertsOverride) {
      setAlerts(alertsOverride);
      setAlertsSubscribed(true);
      return;
    }

    const unsubscribe = subscribeToAlerts((data) => {
      setAlerts(data);
      setAlertsSubscribed(true);
    });
    return () => {
      unsubscribe();
    };
  }, [alertsOverride]);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const preliminaryState = useMemo(
    () =>
      resolveCompanionTicketState({
        ticket,
        stadiums,
        levels: [],
        verifiedGates: [],
        verifiedFacilities: [],
        verifiedNodes: [],
        published3DModel: null,
        alerts: [],
        auth: { backendRole, backendSyncStatus },
      }),
    [ticket, stadiums, backendRole, backendSyncStatus],
  );

  const matchedStadiumId = preliminaryState.stadium?.id ?? null;
  const explorerData = useVenueExplorerData(matchedStadiumId, {
    includeUnverified: false,
  });
  const publicNodesQuery = useNavigationGraphNodes(matchedStadiumId, {
    includeUnverified: false,
  });
  const publishedModelQuery = usePublishedDigitalTwinManifest(matchedStadiumId);

  const fullState = useMemo(
    () =>
      resolveCompanionTicketState({
        ticket,
        stadiums,
        levels: explorerData.levels,
        verifiedGates: explorerData.gates,
        verifiedFacilities: explorerData.facilities,
        verifiedNodes: publicNodesQuery.data ?? [],
        published3DModel: publishedModelQuery.data ?? null,
        alerts,
        auth: { backendRole, backendSyncStatus },
      }),
    [
      ticket,
      stadiums,
      explorerData.levels,
      explorerData.gates,
      explorerData.facilities,
      publicNodesQuery.data,
      publishedModelQuery.data,
      alerts,
      backendRole,
      backendSyncStatus,
    ],
  );

  const nearbyFacilitiesQuery = useVenueNearbyFacilities(
    matchedStadiumId,
    fullState.facilityAnchor
      ? {
          longitude: fullState.facilityAnchor.longitude,
          latitude: fullState.facilityAnchor.latitude,
          radiusMeters: fullState.facilityAnchor.radiusMeters,
        }
      : null,
    { includeUnverified: false },
  );

  const displayFacilities = useMemo(() => {
    const nearby = nearbyFacilitiesQuery.data?.items ?? [];
    if (nearby.length > 0) return nearby;
    return fullState.verifiedFacilities;
  }, [nearbyFacilitiesQuery.data?.items, fullState.verifiedFacilities]);

  const handleOpenVenueExplorer = (
    initialViewMode: '2d' | '3d',
    initialStructureTab?: 'levels' | 'gates' | 'sections' | 'facilities' | 'spatial',
  ) => {
    const context = buildCompanionVenueExplorerContext({
      resolution: fullState,
      initialViewMode,
      initialStructureTab,
    });
    if (!context) return;
    setVenueExplorerContext(context);
    setCurrentScreen('venues');
  };

  const handleOpenNavigation = () => {
    if (!fullState.stadium || fullState.navigation.kind === 'unavailable') {
      return;
    }
    setNavigationContext({
      stadiumId: fullState.stadium.id,
      stadiumCode: fullState.stadium.code,
      destinationNodeId:
        fullState.navigation.kind === 'gate'
          ? fullState.navigation.destinationNode.id
          : null,
      levelId:
        fullState.navigation.kind === 'gate'
          ? fullState.navigation.destinationNode.levelId
          : fullState.gate.matchedGate?.levelId ?? null,
      includeUnverified: fullState.navigation.kind === 'operator_simulation',
      sourceScreen: 'tickets',
    });
    setCurrentScreen('nav');
  };

  if (!ticket) {
    return (
      <SurfaceCard tone="default" padding="lg">
        <EmptyState
          icon={<TicketIcon className="w-5 h-5" aria-hidden="true" />}
          title="Intelligent Matchday Companion Ready"
          description="Select a stadium ticket pass above to inspect verified gate access, 3D Digital Twin views, indoor routes, nearby facilities, and stadium alerts."
        />
      </SurfaceCard>
    );
  }

  const isLoadingVenue =
    stadiumsQuery.isLoading ||
    (matchedStadiumId !== null && explorerData.isLoading);

  const topAlerts = fullState.relevantAlerts.slice(0, 3);

  return (
    <section
      aria-label="Intelligent Matchday Companion"
      data-testid="matchday-companion-panel"
      className="space-y-5"
    >
      <SurfaceCard tone="elevated" padding="lg" className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[rgba(130,144,168,0.16)] pb-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <StatusBadge
                tone="info"
                icon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Intelligent Matchday Companion
              </StatusBadge>
              {fullState.stadium ? (
                <StatusBadge
                  tone="success"
                  icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  {fullState.stadium.code} Verified Catalog
                </StatusBadge>
              ) : fullState.isEstimatedNmsReference ? (
                <StatusBadge tone="warning">
                  NMS-AHM • ESTIMATED Reference Only
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Venue Catalog Unavailable</StatusBadge>
              )}
              <StatusBadge
                tone={
                  ticket.source === 'backend_wallet' ? 'success' : 'warning'
                }
                className="font-mono text-[10px]"
              >
                {ticket.source === 'backend_wallet'
                  ? 'Persisted Wallet Pass'
                  : 'Demo Sample Pass'}
              </StatusBadge>
              <StatusBadge
                tone={
                  ticket.status === 'valid'
                    ? 'success'
                    : ticket.status === 'used' || ticket.status === 'expired'
                      ? 'warning'
                      : 'error'
                }
                className="font-mono uppercase text-[10px]"
              >
                Pass: {ticket.status}
              </StatusBadge>
            </div>

            <h2 className="font-headline font-bold text-xl sm:text-2xl text-text-primary tracking-tight">
              {ticket.eventTitle}
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              {fullState.stadium
                ? `${fullState.stadium.name} • ${fullState.stadium.city}, ${fullState.stadium.country}`
                : ticket.venueName || 'Venue lookup resolved from Spring Boot spatial registry when online.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {fullState.digitalTwin.canOpen3D && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Box className="w-4 h-4" aria-hidden="true" />}
                onClick={() => handleOpenVenueExplorer('3d')}
              >
                {fullState.digitalTwin.actionLabel}
              </Button>
            )}

            {fullState.navigation.kind !== 'unavailable' &&
            fullState.navigation.actionLabel ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Compass className="w-4 h-4 text-[#16C784]" aria-hidden="true" />}
                onClick={handleOpenNavigation}
              >
                {fullState.navigation.actionLabel}
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled
                title={fullState.navigation.reason}
                leftIcon={<Compass className="w-4 h-4" aria-hidden="true" />}
              >
                Route Unavailable
              </Button>
            )}

            {fullState.stadium && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Building2 className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
                onClick={() => handleOpenVenueExplorer('2d', 'facilities')}
              >
                Explore Facilities
              </Button>
            )}
          </div>
        </div>

        {stadiumsQuery.isError && (
          <ErrorState
            title="Spring Boot Venue Catalog Offline"
            message="StadiumX could not reach the Spring Boot spatial catalog. Gate verification and indoor wayfinding remain paused until connected."
            onRetry={() => void stadiumsQuery.refetch()}
          />
        )}

        {fullState.isEstimatedNmsReference && (
          <StatusBanner
            tone="warning"
            title="NMS-AHM Approximate Visual Reference (ESTIMATED)"
            message={fullState.digitalTwin.disclosure}
            action={<Info className="w-4 h-4 text-[#FFD796]" aria-hidden="true" />}
          />
        )}

        {isLoadingVenue ? (
          <SkeletonBlock rows={3} />
        ) : (
          <DataList
            columns={3}
            items={[
              {
                id: 'companion-seat',
                label: 'Seat & Sightline Telemetry',
                value: ticket.seatNumber
                  ? `${ticket.seatNumber} (${ticket.tier})`
                  : 'Unassigned',
                hint: fullState.seat.hasVerifiedSeatCoordinates
                  ? 'Surveyed seat coordinates ready'
                  : 'No surveyed 3D seat coordinates published',
              },
              {
                id: 'companion-gate',
                label: 'Entry Gate Verification',
                value:
                  fullState.gate.status === 'verified_matched' &&
                  fullState.gate.matchedGate
                    ? `${fullState.gate.matchedGate.gateCode} — ${fullState.gate.matchedGate.name}`
                    : fullState.gate.gateCode
                      ? `${fullState.gate.gateCode} (Unverified)`
                      : 'No Gate Assigned',
                hint: fullState.gate.reason,
              },
              {
                id: 'companion-nav',
                label: 'Indoor Route Status',
                value:
                  fullState.navigation.kind === 'gate'
                    ? 'Verified Gate Route Ready'
                    : fullState.navigation.kind === 'stadium'
                      ? 'Public Stadium Graph Ready'
                      : fullState.navigation.kind === 'operator_simulation'
                        ? 'Operator Simulation Only'
                        : 'No Published Route Graph',
                hint: fullState.navigation.reason,
              },
            ]}
          />
        )}

        <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 px-4 py-3 text-xs text-text-secondary flex items-start gap-2.5">
          <DoorOpen className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{fullState.seat.reason}</span>
        </div>
      </SurfaceCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <SurfaceCard tone="default" padding="md" className="lg:col-span-7 space-y-4">
          <SectionHeader
            eyebrow={fullState.facilityAnchor?.sourceLabel ?? 'Verified Amenities'}
            title="Nearby Stadium Facilities"
            subtitle="Only VERIFIED / PUBLISHED amenities returned by Spring Boot spatial endpoints."
            actions={
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Utensils className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
                onClick={() => setCurrentScreen('canteen')}
              >
                Digital Canteen
              </Button>
            }
          />

          {!fullState.stadium ? (
            <EmptyState
              icon={<MapPin className="w-5 h-5" aria-hidden="true" />}
              title="Nearby Facility Spatial Lookup Unavailable"
              description="Connect to a registered Spring Boot stadium catalog to load verified concourse restrooms, medical stations, water kiosks, and dining outlets."
            />
          ) : nearbyFacilitiesQuery.isLoading || explorerData.facilitiesQuery.isLoading ? (
            <SkeletonBlock rows={2} />
          ) : nearbyFacilitiesQuery.isError && explorerData.facilitiesQuery.isError ? (
            <ErrorState
              title="Facilities Unavailable"
              message="Could not retrieve verified stadium facilities from Spring Boot."
            />
          ) : displayFacilities.length === 0 ? (
            <EmptyState
              icon={<MapPin className="w-5 h-5" aria-hidden="true" />}
              title="No Verified Facilities Published"
              description={`No VERIFIED / PUBLISHED facilities are available for ${fullState.stadium.code} yet.`}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {displayFacilities.slice(0, 6).map((facility) => (
                <SurfaceCard
                  key={facility.id}
                  tone="subtle"
                  padding="sm"
                  className="space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-headline font-semibold text-sm text-text-primary">
                      {facility.name}
                    </span>
                    <VenueProvenanceBadge status={facility.provenanceStatus} compact />
                  </div>
                  <div className="font-mono text-[11px] text-[#00D9FF]">
                    {facility.facilityType.replace(/_/g, ' ')} • {facility.operatingStatus}
                  </div>
                  {facility.accessibilityAttributes && (
                    <p className="text-xs text-text-secondary line-clamp-2">
                      Access: {facility.accessibilityAttributes}
                    </p>
                  )}
                </SurfaceCard>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard tone="default" padding="md" className="lg:col-span-5 space-y-4">
          <SectionHeader
            eyebrow="Firestore /alerts"
            title="Matchday Stadium Alerts"
            actions={
              <Button variant="ghost" size="sm" onClick={() => setCurrentScreen('live')}>
                Open Alert Feed
              </Button>
            }
          />

          {topAlerts.length === 0 ? (
            <StatusBanner
              tone="success"
              title="All Monitored Channels Nominal"
              message={
                alertsSubscribed
                  ? 'No active incident alerts returned from Firestore /alerts.'
                  : 'Listening to Firestore /alerts channel...'
              }
            />
          ) : (
            <div className="space-y-2.5">
              {topAlerts.map((alert, index) => (
                <SurfaceCard
                  key={alert.id ?? `companion-alert-${index}`}
                  tone="subtle"
                  padding="sm"
                  className={
                    alert.priority === 'critical'
                      ? 'border-[#FF5D73]/40 bg-[#FF5D73]/10 space-y-1'
                      : 'border-[#FFB547]/35 bg-[#FFB547]/8 space-y-1'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline font-semibold text-xs text-text-primary inline-flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
                      {alert.title}
                    </span>
                    <StatusBadge
                      tone={alert.priority === 'critical' ? 'error' : 'warning'}
                      className="font-mono text-[10px] uppercase"
                    >
                      {alert.priority}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {alert.message}
                  </p>
                </SurfaceCard>
              ))}
            </div>
          )}

          {fullState.isEstimatedNmsReference && (
            <div className="rounded-xl border border-[#FFB547]/30 bg-[#FFB547]/8 px-3 py-2 text-[11px] text-[#FFD796] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Visual reference seats (<code className="font-mono">PREVIEW-*</code>) never create real bookings or replace verified ticket passes.
              </span>
            </div>
          )}
        </SurfaceCard>
      </div>
    </section>
  );
}
