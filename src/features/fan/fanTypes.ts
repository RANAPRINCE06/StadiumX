import type { MatchAnnouncementDto, MatchSummaryDto } from '@/features/matches/matchApi';
import type { CustomerTicketDto } from '@/features/tickets/ticketWalletApi';

export type FanDataOrigin =
  | 'VERIFIED_DATA'
  | 'ESTIMATED_DATA'
  | 'SIMULATED_DATA'
  | 'UNAVAILABLE_DATA';

export interface FanPreferencesDto {
  wheelchairAccessibleRouting: boolean;
  reducedWalkingPreference: boolean;
  preferredLanguage: 'en' | 'hi' | 'gu' | string;
  foodPreferences: string[];
  facilityPreferences: string[];
  arrivalLeadMinutes: number;
  checklistRemindersEnabled: boolean;
  inAppNotificationsEnabled: boolean;
  matchdayRemindersEnabled: boolean;
  groupUpdatesEnabled: boolean;
  ticketUpdatesEnabled: boolean;
  gateFacilityAlertsEnabled: boolean;
  announcementsEnabled: boolean;
  emailNotificationsEnabled: boolean;
  smsNotificationsEnabled: boolean;
  pushNotificationsEnabled: boolean;
  consentPersonalization: boolean;
  externalChannelsConfigured: boolean;
  updatedAt: string | null;
}

export interface ChecklistItemDto {
  id: string;
  itemKey: string;
  label: string;
  category: string;
  completed: boolean;
  completedAt: string | null;
  sortOrder: number;
}

export interface MatchdayTimelineEntryDto {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  category: string;
  dataOrigin: FanDataOrigin;
}

export interface MatchdayPlanDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  ticketId: string | null;
  planTitle: string;
  suggestedArrivalAt: string | null;
  accessibleRoutePreferred: boolean;
  notes: string | null;
  recommendedGateCode: string | null;
  mappedSeatLabel: string | null;
  mappedSectionCode: string | null;
  estimatedWalkingSeconds: number | null;
  walkingEstimateNote: string;
  provenanceStatus: FanDataOrigin;
  checklist: ChecklistItemDto[];
  timeline: MatchdayTimelineEntryDto[];
  announcements: MatchAnnouncementDto[];
  updatedAt: string;
}

export interface NavigationActivityDto {
  id: string;
  stadiumId: string;
  matchId: string | null;
  originLabel: string;
  destinationLabel: string;
  destinationType: string;
  estimatedDurationSeconds: number | null;
  accessibleRoute: boolean;
  dataOrigin: FanDataOrigin;
  visitedAt: string;
}

export interface FacilityDiscoveryItemDto {
  id: string;
  stadiumId: string;
  levelId: string | null;
  category: string;
  rawType: string;
  name: string;
  operatingStatus: string;
  operatingStatusVerified: boolean;
  accessible: boolean;
  localX: number | null;
  localY: number | null;
  localZ: number | null;
  coordinatesAvailable: boolean;
  estimatedWalkSeconds: number | null;
  routingNote: string;
  dataOrigin: FanDataOrigin;
}

export interface FanRecommendationDto {
  id: string;
  category: string;
  title: string;
  description: string;
  whyThisAppears: string;
  modelLabel: string;
  confidenceScore: number;
  dataOrigin: FanDataOrigin;
  actionTarget: string;
  actionLabel: string;
}

export interface GroupMeetingPointDto {
  label: string;
  zone: string | null;
  localX: number | null;
  localY: number | null;
  localZ: number | null;
  provenanceStatus: FanDataOrigin;
  meetingTime: string | null;
}

export interface GroupMemberDto {
  id: string;
  userId: string;
  displayName: string;
  memberRole: 'OWNER' | 'MEMBER' | string;
  membershipStatus: string;
  shareSeatLocation: boolean;
  sharedSectionCode: string | null;
  sharedRowLabel: string | null;
  sharedSeatLabel: string | null;
  seatProvenance: FanDataOrigin;
  joinedAt: string;
}

export interface GroupInvitationSummaryDto {
  id: string;
  tokenPrefix: string;
  status: string;
  maxUses: number;
  useCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreatedGroupInvitationDto {
  id: string;
  tokenPrefix: string;
  rawInviteToken: string;
  status: string;
  maxUses: number;
  expiresAt: string;
}

export interface GroupUpdateDto {
  id: string;
  authorUserId: string;
  authorDisplayName: string;
  updateType: string;
  message: string;
  createdAt: string;
}

export interface GroupAuditDto {
  id: string;
  actorUserId: string;
  actionType: string;
  targetUserId: string | null;
  summary: string;
  createdAt: string;
}

export interface GroupSummaryDto {
  id: string;
  ownerUserId: string;
  stadiumId: string;
  matchId: string | null;
  name: string;
  description: string | null;
  status: string;
  activeMemberCount: number;
  meetingPoint: GroupMeetingPointDto | null;
  currentUserIsOwner: boolean;
  currentUserSharingSeat: boolean;
  createdAt: string;
}

export interface GroupDetailDto {
  summary: GroupSummaryDto;
  members: GroupMemberDto[];
  invitations: GroupInvitationSummaryDto[];
  updates: GroupUpdateDto[];
  recentAuditLogs: GroupAuditDto[];
}

export interface FanNotificationDto {
  id: string;
  stadiumId: string | null;
  matchId: string | null;
  groupId: string | null;
  category: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | string;
  title: string;
  message: string;
  dataOrigin: FanDataOrigin;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPageDto {
  items: FanNotificationDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  unreadCount: number;
  externalProvidersConfigured: boolean;
  deliveryModeNote: string;
}

export interface FanDashboardDto {
  stadiumId: string | null;
  stadiumCode: string | null;
  stadiumName: string | null;
  upcomingAndActiveMatches: MatchSummaryDto[];
  linkedTickets: CustomerTicketDto[];
  activePlan: MatchdayPlanDto | null;
  recommendedFacilities: FacilityDiscoveryItemDto[];
  announcements: MatchAnnouncementDto[];
  notifications: NotificationPageDto;
  recentNavigation: NavigationActivityDto[];
  groups: GroupSummaryDto[];
  recommendations: FanRecommendationDto[];
  preferences: FanPreferencesDto;
  personalizationNotice: string;
  generatedAt: string;
}
