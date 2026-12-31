import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FanProvenanceBadge } from '../components/FanProvenanceBadge';
import { FanDashboardPanel } from '../components/FanDashboardPanel';
import { FACILITY_CATEGORIES, FacilityDiscoveryPanel } from '../components/FacilityDiscoveryPanel';
import { FanRecommendationsPanel } from '../components/FanRecommendationsPanel';
import { FanNotificationCenter } from '../components/FanNotificationCenter';
import { FanPreferencesPanel } from '../components/FanPreferencesPanel';
import { GroupCoordinationPanel } from '../components/GroupCoordinationPanel';
import NmsArchitectTwinViewer from '@/features/nms-architect-twin/components/NmsArchitectTwinViewer';
import { SIDEBAR_NAV_ITEMS, getVisibleSidebarItems } from '@/components/Layout';
import type { FanDashboardDto, FanPreferencesDto, GroupDetailDto } from '../fanTypes';

const PREFS: FanPreferencesDto = {
  wheelchairAccessibleRouting: true,
  reducedWalkingPreference: false,
  preferredLanguage: 'en',
  foodPreferences: ['Vegetarian'],
  facilityPreferences: ['DRINKING_WATER'],
  arrivalLeadMinutes: 90,
  checklistRemindersEnabled: true,
  inAppNotificationsEnabled: true,
  matchdayRemindersEnabled: true,
  groupUpdatesEnabled: true,
  ticketUpdatesEnabled: true,
  gateFacilityAlertsEnabled: true,
  announcementsEnabled: true,
  emailNotificationsEnabled: false,
  smsNotificationsEnabled: false,
  pushNotificationsEnabled: false,
  consentPersonalization: true,
  externalChannelsConfigured: false,
  updatedAt: '2026-12-24T05:00:00Z',
};

const DASH: FanDashboardDto = {
  stadiumId: 'st-1',
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  upcomingAndActiveMatches: [],
  linkedTickets: [],
  activePlan: null,
  recommendedFacilities: [],
  announcements: [],
  notifications: {
    items: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    unreadCount: 2,
    externalProvidersConfigured: false,
    deliveryModeNote: 'In-app only; external SMS/email/push disabled.',
  },
  recentNavigation: [],
  groups: [],
  recommendations: [
    {
      id: 'r1',
      category: 'ACCESSIBILITY',
      title: 'Step-Free Routing Enabled',
      description: 'Prioritizing accessible gates and facilities.',
      whyThisAppears: 'Enabled explicitly by your wheelchairAccessibleRouting preference.',
      modelLabel: 'RULE_BASED_EXPLAINABLE_V1 (Transparent Rules — Not ML-Trained)',
      confidenceScore: 0.85,
      dataOrigin: 'VERIFIED_DATA',
      actionTarget: 'facilities',
      actionLabel: 'Explore Facilities',
    },
  ],
  preferences: PREFS,
  personalizationNotice: 'Personalization uses explicit opt-in preferences only (RULE_BASED_EXPLAINABLE_V1 — Not ML-Trained).',
  generatedAt: '2026-12-24T05:00:00Z',
};

describe('Phase 10 — Intelligent Fan Experience', () => {
  it('renders all four provenance badges cleanly', () => {
    expect(renderToStaticMarkup(<FanProvenanceBadge origin="VERIFIED_DATA" />)).toContain('VERIFIED');
    expect(renderToStaticMarkup(<FanProvenanceBadge origin="ESTIMATED_DATA" />)).toContain('ESTIMATED');
    expect(renderToStaticMarkup(<FanProvenanceBadge origin="SIMULATED_DATA" />)).toContain('SIMULATED');
    expect(renderToStaticMarkup(<FanProvenanceBadge origin="UNAVAILABLE_DATA" />)).toContain('UNAVAILABLE');
  });

  it('keeps Fan Hub route accessible via Tickets slot without cluttering primary nav', () => {
    const ticketsNav = SIDEBAR_NAV_ITEMS.find((i) => i.id === 'tickets');
    expect(ticketsNav?.activeScreens).toContain('fan-hub');
    expect(getVisibleSidebarItems('user', 'FAN', 'authenticated').map((i) => i.id)).not.toContain('fan-hub');
  });

  it('renders FanDashboardPanel with honest empty states and personalization notice', () => {
    const html = renderToStaticMarkup(
      <FanDashboardPanel
        dashboard={DASH}
        onNavigateTab={vi.fn()}
        onOpen3DTwin={vi.fn()}
        onOpenScreen={vi.fn()}
      />,
    );
    expect(html).toContain('Transparent Personalization Notice');
    expect(html).toContain('Not ML-Trained');
    expect(html).toContain('No Upcoming Matches Returned');
    expect(html).toContain('No Persisted Tickets Found');
    expect(html).toContain('2 unread');
  });

  it('supports all 10 facility categories and disables 3D locate when coordinates are unavailable', () => {
    expect(FACILITY_CATEGORIES.length).toBe(11); // ALL + 10 facility categories
    const html = renderToStaticMarkup(
      <FacilityDiscoveryPanel
        facilities={[
          {
            id: 'f-1',
            stadiumId: 'st-1',
            levelId: null,
            category: 'DRINKING_WATER',
            rawType: 'WATER',
            name: 'North Water Station',
            operatingStatus: 'UNAVAILABLE',
            operatingStatusVerified: false,
            accessible: true,
            localX: null,
            localY: null,
            localZ: null,
            coordinatesAvailable: false,
            estimatedWalkSeconds: null,
            routingNote: 'Coordinates unavailable',
            dataOrigin: 'UNAVAILABLE_DATA',
          },
        ]}
        category="ALL"
        query=""
        accessibleOnly={false}
        onCategoryChange={vi.fn()}
        onQueryChange={vi.fn()}
        onAccessibleChange={vi.fn()}
        onLocateIn3D={vi.fn()}
      />,
    );
    expect(html).toContain('North Water Station');
    expect(html).toContain('3D Coords Unavailable');
  });

  it('renders recommendations, notifications, preferences, and group privacy guarantees cleanly', () => {
    const recHtml = renderToStaticMarkup(
      <FanRecommendationsPanel
        recommendations={DASH.recommendations}
        personalizationNotice={DASH.personalizationNotice}
        onAction={vi.fn()}
      />,
    );
    expect(recHtml).toContain('Why this appears:');
    expect(recHtml).toContain('Not ML-Trained');

    const notifHtml = renderToStaticMarkup(
      <FanNotificationCenter
        page={DASH.notifications}
        unreadOnly={false}
        streamState="fallback"
        onUnreadOnlyChange={vi.fn()}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
      />,
    );
    expect(notifHtml).toContain('In-App Notification Delivery Only');
    expect(notifHtml).toContain('Polling Fallback');

    const prefHtml = renderToStaticMarkup(
      <FanPreferencesPanel preferences={PREFS} onSave={vi.fn().mockResolvedValue(undefined)} />,
    );
    expect(prefHtml).toContain('Explicit Opt-In Preferences Only');
    expect(prefHtml).toContain('Not Configured');

    const groupDetail: GroupDetailDto = {
      summary: {
        id: 'g-1',
        ownerUserId: 'u-1',
        stadiumId: 'st-1',
        matchId: null,
        name: 'Motera Crew',
        description: null,
        status: 'ACTIVE',
        activeMemberCount: 2,
        meetingPoint: {
          label: 'Gate 2 Concourse',
          zone: 'NORTH',
          localX: 10,
          localY: 5,
          localZ: -60,
          provenanceStatus: 'ESTIMATED_DATA',
          meetingTime: null,
        },
        currentUserIsOwner: true,
        currentUserSharingSeat: false,
        createdAt: '2026-12-24T05:00:00Z',
      },
      members: [
        {
          id: 'm-1',
          userId: 'u-1',
          displayName: 'Owner',
          memberRole: 'OWNER',
          membershipStatus: 'ACTIVE',
          shareSeatLocation: false,
          sharedSectionCode: null,
          sharedRowLabel: null,
          sharedSeatLabel: null,
          seatProvenance: 'UNAVAILABLE_DATA',
          joinedAt: '2026-12-24T05:00:00Z',
        },
      ],
      invitations: [],
      updates: [],
      recentAuditLogs: [],
    };
    const groupHtml = renderToStaticMarkup(
      <GroupCoordinationPanel
        stadiumId="st-1"
        groups={[groupDetail.summary]}
        activeGroup={groupDetail}
        tickets={[]}
        onSelectGroup={vi.fn()}
        onCreateGroup={vi.fn().mockResolvedValue(groupDetail)}
        onCreateInvite={vi.fn().mockResolvedValue({
          id: 'i-1',
          tokenPrefix: 'abc',
          rawInviteToken: 'tok',
          status: 'ACTIVE',
          maxUses: 5,
          expiresAt: '2026-12-25T05:00:00Z',
        })}
        onRevokeInvite={vi.fn().mockResolvedValue(undefined)}
        onJoinByToken={vi.fn().mockResolvedValue(groupDetail)}
        onLeaveGroup={vi.fn().mockResolvedValue(undefined)}
        onToggleSeatSharing={vi.fn().mockResolvedValue(undefined)}
        onUpdateMeetingPoint={vi.fn().mockResolvedValue(undefined)}
        onPostUpdate={vi.fn().mockResolvedValue(undefined)}
        onInspectMeetingPointIn3D={vi.fn()}
      />,
    );
    expect(groupHtml).toContain('SHA-256');
    expect(groupHtml).toContain('Seat hidden (private)');
    expect(groupHtml).toContain('Show in 3D');
  });

  it('renders Fan Pins toggle inside NmsArchitectTwinViewer when real fan overlay pins exist', () => {
    const prevDoc = (globalThis as { document?: unknown }).document;
    const prevWin = (globalThis as { window?: unknown }).window;
    let html = '';
    try {
      (globalThis as { document?: unknown }).document = {
        createElement: () => ({ getContext: () => ({}) }),
      };
      (globalThis as { window?: unknown }).window = {
        WebGLRenderingContext: function MockWebGL() {},
      };
      html = renderToStaticMarkup(
        <NmsArchitectTwinViewer
          defaultShowFanOverlay={true}
          fanOverlayMeetingPoints={[
            {
              id: 'mp-1',
              label: 'Gate 2 Concourse',
              groupName: 'Motera Crew',
              position: [10, 5, -60],
              dataOrigin: 'ESTIMATED_DATA',
            },
          ]}
        />,
      );
    } finally {
      (globalThis as { document?: unknown }).document = prevDoc;
      (globalThis as { window?: unknown }).window = prevWin;
    }
    expect(html).toContain('Hide Fan Pins');
  });
});
