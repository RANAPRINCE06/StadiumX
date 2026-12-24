import { useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  LayoutDashboard,
  MapPin,
  Settings2,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  useFanDashboard,
  useFanGroupDetail,
  useFanGroups,
  useFanMutations,
  useFanNotificationStream,
  useFanNotifications,
  useFanPreferences,
  useStadiumFacilities,
} from '@/features/fan/hooks/useFanExperience';
import { FanDashboardPanel } from '@/features/fan/components/FanDashboardPanel';
import { MatchdayPlannerPanel } from '@/features/fan/components/MatchdayPlannerPanel';
import { GroupCoordinationPanel } from '@/features/fan/components/GroupCoordinationPanel';
import { FacilityDiscoveryPanel } from '@/features/fan/components/FacilityDiscoveryPanel';
import { FanRecommendationsPanel } from '@/features/fan/components/FanRecommendationsPanel';
import { FanNotificationCenter } from '@/features/fan/components/FanNotificationCenter';
import { FanPreferencesPanel } from '@/features/fan/components/FanPreferencesPanel';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import {
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';

type FanHubTab =
  | 'dashboard'
  | 'planner'
  | 'groups'
  | 'facilities'
  | 'recommendations'
  | 'notifications'
  | 'preferences';

const TABS: ReadonlyArray<{ id: FanHubTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'planner', label: 'Planner', icon: CalendarClock },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'facilities', label: 'Facilities', icon: MapPin },
  { id: 'recommendations', label: 'For You', icon: Sparkles },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'preferences', label: 'Preferences', icon: Settings2 },
];

export default function FanHub() {
  const user = useAppStore((s) => s.user);
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const setCurrentScreen = useAppStore((s) => s.setCurrentScreen);
  const setVenueExplorerContext = useAppStore((s) => s.setVenueExplorerContext);

  const [activeTab, setActiveTab] = useState<FanHubTab>('dashboard');
  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [facilityCategory, setFacilityCategory] = useState('ALL');
  const [facilityQuery, setFacilityQuery] = useState('');
  const [facilityAccessibleOnly, setFacilityAccessibleOnly] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const isAuth = Boolean(user && backendSyncStatus === 'authenticated');

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];
  const effectiveStadium = useMemo(() => {
    if (selectedStadiumId) {
      return stadiums.find((s) => s.id === selectedStadiumId) ?? stadiums[0] ?? null;
    }
    return stadiums.find((s) => s.code === 'NMS-AHM') ?? stadiums[0] ?? null;
  }, [stadiums, selectedStadiumId]);
  const effectiveStadiumId = effectiveStadium?.id ?? null;

  const dashboardQuery = useFanDashboard(effectiveStadiumId, isAuth);
  const prefsQuery = useFanPreferences(isAuth);
  const groupsQuery = useFanGroups(effectiveStadiumId, isAuth);
  const groupDetailQuery = useFanGroupDetail(selectedGroupId, isAuth);
  const facilitiesQuery = useStadiumFacilities(
    effectiveStadiumId,
    {
      category: facilityCategory,
      query: facilityQuery,
      accessibleOnly: facilityAccessibleOnly,
    },
    isAuth && activeTab === 'facilities',
  );
  const notificationsQuery = useFanNotifications(unreadOnly, isAuth);
  const { streamState } = useFanNotificationStream(isAuth);
  const mutations = useFanMutations();

  const open3DTwin = (focus?: {
    gateCode?: string | null;
    sectionCode?: string | null;
    seatCode?: string | null;
  }) => {
    setVenueExplorerContext({
      stadiumId: effectiveStadium?.id ?? null,
      stadiumCode: effectiveStadium?.code ?? 'NMS-AHM',
      initialViewMode: '3d',
      preferArchitectTwin: true,
      highlightGateCode: focus?.gateCode ?? null,
      highlightSectionCode: focus?.sectionCode ?? null,
      highlightSeatCode: focus?.seatCode ?? null,
      initialShowFanOverlay: true,
      sourceScreen: 'matchday',
    });
    setCurrentScreen('venues');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-5">
      <SurfaceCard tone="elevated" padding="lg">
        <PageHeader
          eyebrow="Phase 10 • Personalized Fan Experience"
          title="Intelligent Fan Hub"
          description="Plan your matchday itinerary, coordinate private groups safely, discover venue facilities, manage notifications, and control accessibility preferences — linked directly to the 3D Stadium Digital Twin."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="info">Cricket-First Companion</StatusBadge>
              {effectiveStadium && (
                <StatusBadge tone="success" className="font-mono text-[10px]">
                  {effectiveStadium.code}
                </StatusBadge>
              )}
            </div>
          }
          actions={
            stadiums.length > 0 ? (
              <select
                aria-label="Select stadium venue"
                value={effectiveStadiumId ?? ''}
                onChange={(e) => setSelectedStadiumId(e.target.value || null)}
                className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
              >
                {stadiums.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            ) : undefined
          }
          className="border-b-0 pb-0"
        />
      </SurfaceCard>

      {!isAuth && (
        <StatusBanner
          tone="warning"
          title="Spring Boot Authentication Required"
          message="Sign in with Firebase and ensure the Spring Boot backend (:8080) is reachable to load your persisted plans, groups, preferences, and notifications."
        />
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Fan Hub sections">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold cursor-pointer transition-colors ${
                active
                  ? 'border-[#10B981] bg-[#10B981] text-[#050608]'
                  : 'border-white/[0.12] bg-[#0B0E14] text-text-secondary hover:text-text-primary'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.label}</span>
              {t.id === 'notifications' && (notificationsQuery.data?.unreadCount ?? 0) > 0 && (
                <span className="ml-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
                  {notificationsQuery.data!.unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {isAuth && dashboardQuery.isLoading && activeTab === 'dashboard' && <SkeletonBlock rows={6} />}

      {isAuth && dashboardQuery.isError && (
        <StatusBanner
          tone="warning"
          title="Fan Experience Backend Unavailable"
          message="Could not reach /api/v1/fan endpoints. Start PostgreSQL (:5433) and Spring Boot (:8080) to load persisted fan data."
        />
      )}

      {activeTab === 'dashboard' && dashboardQuery.data && (
        <FanDashboardPanel
          dashboard={dashboardQuery.data}
          onNavigateTab={(tab) => setActiveTab(tab as FanHubTab)}
          onOpen3DTwin={open3DTwin}
          onOpenScreen={setCurrentScreen}
        />
      )}

      {activeTab === 'planner' && dashboardQuery.data && (
        <MatchdayPlannerPanel
          stadiumId={effectiveStadiumId}
          plan={dashboardQuery.data.activePlan}
          matches={dashboardQuery.data.upcomingAndActiveMatches}
          tickets={dashboardQuery.data.linkedTickets}
          defaultAccessible={dashboardQuery.data.preferences.wheelchairAccessibleRouting}
          onSavePlan={(p) => mutations.upsertPlan.mutateAsync(p)}
          onToggleItem={(planId, itemId, completed) =>
            mutations.toggleChecklist.mutateAsync({ planId, itemId, completed })
          }
          onAddItem={(planId, label, category) =>
            mutations.addChecklist.mutateAsync({
              planId,
              itemKey: `custom-${Date.now()}`,
              label,
              category,
            })
          }
          onOpen3DTwin={open3DTwin}
        />
      )}

      {activeTab === 'groups' && (
        <GroupCoordinationPanel
          stadiumId={effectiveStadiumId}
          groups={groupsQuery.data ?? []}
          activeGroup={groupDetailQuery.data ?? null}
          tickets={dashboardQuery.data?.linkedTickets ?? []}
          onSelectGroup={setSelectedGroupId}
          onCreateGroup={(p) => mutations.createGroup.mutateAsync(p)}
          onCreateInvite={(groupId) =>
            mutations.createInvite.mutateAsync({ groupId, expiresInHours: 48, maxUses: 10 })
          }
          onRevokeInvite={(groupId, invitationId) =>
            mutations.revokeInvite.mutateAsync({ groupId, invitationId })
          }
          onJoinByToken={(token) => mutations.joinGroup.mutateAsync(token)}
          onLeaveGroup={(groupId) => mutations.leaveGroup.mutateAsync(groupId)}
          onToggleSeatSharing={(groupId, share, ticketId) =>
            mutations.updateSeatSharing.mutateAsync({
              groupId,
              shareSeatLocation: share,
              ticketId,
            })
          }
          onUpdateMeetingPoint={(groupId, label, zone) =>
            mutations.updateMeetingPoint.mutateAsync({
              groupId,
              meetingPointLabel: label,
              meetingPointZone: zone,
            })
          }
          onPostUpdate={(groupId, message) =>
            mutations.postGroupUpdate.mutateAsync({ groupId, message })
          }
          onInspectMeetingPointIn3D={() => open3DTwin()}
        />
      )}

      {activeTab === 'facilities' && (
        <FacilityDiscoveryPanel
          facilities={facilitiesQuery.data ?? []}
          category={facilityCategory}
          query={facilityQuery}
          accessibleOnly={facilityAccessibleOnly}
          onCategoryChange={setFacilityCategory}
          onQueryChange={setFacilityQuery}
          onAccessibleChange={setFacilityAccessibleOnly}
          onLocateIn3D={() => open3DTwin()}
        />
      )}

      {activeTab === 'recommendations' && dashboardQuery.data && (
        <FanRecommendationsPanel
          recommendations={dashboardQuery.data.recommendations}
          personalizationNotice={dashboardQuery.data.personalizationNotice}
          onAction={(target) => {
            if (target === 'venues') open3DTwin();
            else if (
              ['dashboard', 'planner', 'groups', 'facilities', 'preferences'].includes(target)
            ) {
              setActiveTab(target as FanHubTab);
            }
          }}
        />
      )}

      {activeTab === 'notifications' && (
        <FanNotificationCenter
          page={notificationsQuery.data ?? null}
          unreadOnly={unreadOnly}
          streamState={streamState}
          onUnreadOnlyChange={setUnreadOnly}
          onMarkRead={(id) => void mutations.markNotificationRead.mutateAsync(id)}
          onMarkAllRead={() => void mutations.markAllRead.mutateAsync()}
        />
      )}

      {activeTab === 'preferences' && prefsQuery.data && (
        <FanPreferencesPanel
          preferences={prefsQuery.data}
          onSave={(p) => mutations.updatePreferences.mutateAsync(p)}
        />
      )}
    </div>
  );
}
