/**
 * StadiumX Indoor Navigation & Spatial Foundation TypeScript Contracts.
 * Derived directly from backend Java DTOs, enums, and Flyway/validation constraints.
 *
 * Backend provenance lifecycle distinguishes VERIFIED / PUBLISHED data from
 * PLACEHOLDER / UNVERIFIED / ESTIMATED / DRAFT geometry. Frontend consumers must
 * never promote or reclassify unverified/placeholder data as live verified data.
 */

export type TravelMode = 'WALK' | 'WHEELCHAIR' | 'STAFF_ONLY' | 'EMERGENCY';

/**
 * Navigation edges stored in PostgreSQL default travelMode to 'WALKING',
 * while routing requests/responses use TravelMode values.
 */
export type EdgeTravelMode = 'WALKING' | TravelMode;

export type RoutingAlgorithm = 'ASTAR' | 'DIJKSTRA';

export type TurnType =
  | 'DEPART'
  | 'STRAIGHT'
  | 'SLIGHT_LEFT'
  | 'TURN_LEFT'
  | 'SHARP_LEFT'
  | 'SLIGHT_RIGHT'
  | 'TURN_RIGHT'
  | 'SHARP_RIGHT'
  | 'CLIMB_STAIRS'
  | 'DESCEND_STAIRS'
  | 'TAKE_ELEVATOR'
  | 'TAKE_RAMP'
  | 'TAKE_ESCALATOR'
  | 'CHANGE_LEVEL'
  | 'ARRIVE';

export type ProvenanceStatus =
  | 'DRAFT'
  | 'PENDING_VALIDATION'
  | 'VALIDATED'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'PUBLISHED'
  | 'ESTIMATED'
  | 'UNVERIFIED'
  | 'PLACEHOLDER'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'IMPORTED'
  | 'SYNTHESIZED'
  | 'SURVEYED';

export type TraversalStatus =
  | 'OPEN'
  | 'RESTRICTED'
  | 'CONGESTED'
  | 'CLOSED_EMERGENCY'
  | 'CLOSED'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'MAINTENANCE';

export type NodeType =
  | 'GATE'
  | 'CORRIDOR'
  | 'STAIRCASE'
  | 'ELEVATOR'
  | 'RAMP'
  | 'SECTION_ENTRANCE'
  | 'FACILITY'
  | 'LANDMARK'
  | 'ENTRY_POINT'
  | 'CORRIDOR_JUNCTION'
  | 'CONCOURSE_INTERSECTION'
  | 'RAMP_START'
  | 'RAMP_END'
  | 'STAIR_LANDING'
  | 'ELEVATOR_LOBBY'
  | 'ESCALATOR_LANDING'
  | 'SECTOR_PORTAL'
  | 'AISLE_PORTAL'
  | 'FACILITY_ACCESS'
  | 'EMERGENCY_EXIT'
  | 'WAYPOINT';

export type EdgeType = 'WALKWAY' | 'STAIRS' | 'ELEVATOR' | 'ESCALATOR' | 'RAMP';

export type FacilityType =
  | 'RESTROOM_MALE'
  | 'RESTROOM_FEMALE'
  | 'RESTROOM_UNISEX'
  | 'RESTROOM_ACCESSIBLE'
  | 'FOOD_BEVERAGE'
  | 'DRINKING_WATER'
  | 'FIRST_AID'
  | 'MERCHANDISE'
  | 'PARKING'
  | 'SECURITY_BOOTH'
  | 'PRAYER_ROOM'
  | 'HELP_DESK';

export interface StadiumDto {
  id: string;
  code: string;
  slug: string | null;
  name: string;
  description: string | null;
  city: string;
  state: string | null;
  country: string;
  address: string | null;
  timezone: string | null;
  status: string | null;
  totalCapacity: number;
  latitude: number | null;
  longitude: number | null;
  model3dManifestUrl: string | null;
  model3dDracoVersion: string | null;
  createdAt: string;
}

export interface StadiumLevelDto {
  id: string;
  stadiumId: string;
  levelIndex: number;
  name: string;
  elevationMeters: number;
  levelType: string | null;
  localOriginMetadata: string | null;
  status: string | null;
}

export interface VenueGateDto {
  id: string;
  stadiumId: string;
  levelId: string | null;
  gateCode: string;
  name: string;
  gateType: string;
  geographicLongitude: number | null;
  geographicLatitude: number | null;
  localX: number | null;
  localY: number | null;
  turnstileCount: number;
  isAccessible: boolean;
  status: string;
  provenanceStatus: ProvenanceStatus;
  createdAt: string;
}

export interface StadiumFacilityDto {
  id: string;
  stadiumId: string;
  levelId: string;
  facilityType: FacilityType | string;
  name: string;
  geographicLongitude: number | null;
  geographicLatitude: number | null;
  localX: number | null;
  localY: number | null;
  accessibilityAttributes: string | null;
  operatingStatus: string;
  provenanceStatus: ProvenanceStatus;
  createdAt: string;
}

export interface SeatingSectionDto {
  id: string;
  stadiumId: string;
  levelId: string;
  sectionCode: string;
  name: string;
  tier: string;
  capacity: number;
  status: string;
  provenanceStatus: ProvenanceStatus;
  createdAt: string;
}

export interface NavigationNodeDto {
  id: string;
  stadiumId: string;
  levelId: string;
  nodeCode: string;
  nodeType: NodeType;
  localX: number | null;
  localY: number | null;
  elevationMeters: number;
  accessibilityAttributes: string | null;
  status: string;
  provenanceStatus: ProvenanceStatus;
  createdAt: string;
}

export interface NavigationEdgeDto {
  id: string;
  stadiumId: string;
  sourceNodeId: string;
  targetNodeId: string;
  distanceMeters: number;
  travelMode: EdgeTravelMode;
  isBidirectional: boolean;
  accessibilityAttributes: string | null;
  traversalStatus: TraversalStatus;
  provenanceStatus: ProvenanceStatus;
  createdAt: string;
}

export interface RoutePreferences {
  avoidStairs?: boolean;
  preferElevator?: boolean;
  accessibleOnly?: boolean;
  travelMode?: TravelMode | null;
  algorithm?: RoutingAlgorithm | null;
  simulationMode?: boolean;
}

export interface RouteRequest {
  startNodeId?: string | null;
  targetNodeId?: string | null;
  startLocalX?: number | null;
  startLocalY?: number | null;
  startLevelId?: string | null;
  targetLocalX?: number | null;
  targetLocalY?: number | null;
  targetLevelId?: string | null;
  preferences?: RoutePreferences | null;
}

export interface RoutePreviewRequest {
  startNodeId?: string | null;
  targetNodeId?: string | null;
  startLocalX?: number | null;
  startLocalY?: number | null;
  startLevelId?: string | null;
  targetLocalX?: number | null;
  targetLocalY?: number | null;
  targetLevelId?: string | null;
  preferences?: RoutePreferences | null;
}

export interface RouteNodeDto {
  nodeId: string;
  nodeCode: string;
  nodeType: NodeType;
  levelId: string;
  levelNumber: number | null;
  localX: number | null;
  localY: number | null;
  elevationMeters: number;
  threeJsX: number | null;
  threeJsY: number | null;
  threeJsZ: number | null;
}

export interface RouteEdgeDto {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  distanceMeters: number;
  travelMode: EdgeTravelMode;
  edgeType: EdgeType;
  traversalStatus: TraversalStatus;
  isBidirectional: boolean;
}

export interface TurnInstructionDto {
  stepNumber: number;
  turnType: TurnType;
  instructionText: string;
  distanceMeters: number;
  cumulativeDistanceMeters: number;
  estimatedDurationSeconds: number;
  fromLevelName: string | null;
  toLevelName: string | null;
  nodeCode: string;
}

export interface RouteResponse {
  routeId: string;
  stadiumId: string;
  algorithm: RoutingAlgorithm;
  travelMode: TravelMode;
  totalDistanceMeters: number;
  estimatedDurationSeconds: number;
  isWheelchairAccessible: boolean;
  isSimulation: boolean;
  pathNodes: RouteNodeDto[];
  pathEdges: RouteEdgeDto[];
  instructions: TurnInstructionDto[];
  calculatedAt: string;
  executionTimeMs: number;
}

export type NavigationContextSource = 'map' | 'tickets' | 'venues' | 'sidebar' | 'direct';

export interface NavigationIntentContext {
  stadiumId?: string | null;
  stadiumCode?: string | null;
  originNodeId?: string | null;
  destinationNodeId?: string | null;
  levelId?: string | null;
  includeUnverified?: boolean;
  sourceScreen?: NavigationContextSource;
  requestedAt: number;
}
