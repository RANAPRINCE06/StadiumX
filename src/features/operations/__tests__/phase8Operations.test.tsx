import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DataOriginBadge } from '../components/DataOriginBadge';
import { MatchdayOperationsCenter } from '../components/MatchdayOperationsCenter';
import { isOperationsAuthorized } from '@/features/staff/operationsUtils';
import type { OperationsOverviewDto } from '../operationsTypes';

const MOCK_OVERVIEW: OperationsOverviewDto = {
  stadiumId: '018f0000-0000-7000-8000-000000000001',
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  activeMatch: null,
  overallDataOrigin: 'SIMULATED_DATA',
  operationalState: 'SIMULATED_DRILL',
  zones: [
    {
      id: 'z-1',
      stadiumId: '018f0000-0000-7000-8000-000000000001',
      zoneCode: 'EAST-STAND',
      zoneName: 'East Stand (Est.)',
      zoneType: 'SECTION',
      seatingSectionId: null,
      gateId: null,
      maxCapacity: 20000,
      warningThresholdPct: 75,
      criticalThresholdPct: 90,
      restricted: false,
      restrictionReason: null,
      localX: 76,
      localY: 12,
      localZ: 0,
      provenanceStatus: 'ESTIMATED',
      updatedAt: '2026-12-23T18:00:00Z',
    },
  ],
  latestCrowdMeasurements: [
    {
      id: 'cm-1',
      stadiumId: '018f0000-0000-7000-8000-000000000001',
      matchId: null,
      zoneCode: 'EAST-STAND',
      occupancyCount: 17500,
      maxCapacity: 20000,
      densityPct: 87.5,
      densityLevel: 'HIGH',
      queueLength: 180,
      entryRatePerMin: 110,
      exitRatePerMin: 25,
      dataOrigin: 'SIMULATED_DATA',
      sourceSystem: 'SIMULATED_MATCHDAY_PEAK',
      freshnessStatus: 'FRESH',
      measuredAt: '2026-12-23T18:00:00Z',
    },
  ],
  gateStatuses: [],
  activeIncidents: [
    {
      id: 'inc-1',
      incidentCode: 'INC-AAA111',
      stadiumId: '018f0000-0000-7000-8000-000000000001',
      matchId: null,
      category: 'CROWD_CONGESTION',
      severity: 'HIGH',
      status: 'REPORTED',
      title: 'East entry bottleneck',
      description: null,
      zoneCode: 'EAST-STAND',
      gateCode: null,
      sectionCode: null,
      reportedByUid: 'staff-1',
      assignedToUid: null,
      resolutionNotes: null,
      dataOrigin: 'SIMULATED_DATA',
      acknowledgedAt: null,
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-12-23T18:00:00Z',
      updatedAt: '2026-12-23T18:00:00Z',
      assignments: [],
    },
  ],
  activeEmergencies: [],
  tasks: [],
  alerts: [
    {
      id: 'al-1',
      stadiumId: '018f0000-0000-7000-8000-000000000001',
      matchId: null,
      category: 'CROWD_DENSITY',
      severity: 'WARNING',
      status: 'ACTIVE',
      idempotencyKey: 'CROWD:EAST-STAND:HIGH',
      title: 'HIGH Crowd Density at EAST-STAND',
      message: 'Zone reached 87.5% occupancy.',
      zoneCode: 'EAST-STAND',
      gateCode: null,
      incidentId: null,
      emergencyId: null,
      dataOrigin: 'SIMULATED_DATA',
      assignedToUid: null,
      acknowledgedByUid: null,
      resolvedByUid: null,
      cooldownUntil: null,
      acknowledgedAt: null,
      resolvedAt: null,
      createdAt: '2026-12-23T18:00:00Z',
    },
  ],
  timeline: [],
  totalFacilitiesCount: 4,
  verifiedEmergencyExitCount: 0,
  verifiedNavigationGraphAvailable: false,
  generatedAt: '2026-12-23T18:00:00Z',
};

describe('Phase 8 — Intelligent Matchday Operations Center', () => {
  it('distinguishes all four explicit data origin provenance badges', () => {
    expect(renderToStaticMarkup(<DataOriginBadge origin="LIVE_DATA" />)).toContain('LIVE_DATA');
    expect(renderToStaticMarkup(<DataOriginBadge origin="SIMULATED_DATA" />)).toContain('SIMULATED_DATA');
    expect(renderToStaticMarkup(<DataOriginBadge origin="ESTIMATED_DATA" />)).toContain('ESTIMATED_DATA');
    expect(renderToStaticMarkup(<DataOriginBadge origin="UNAVAILABLE_DATA" />)).toContain('UNAVAILABLE_DATA');
  });

  it('authorizes STAFF, INCIDENT_RESPONDER, and COMMAND_ADMIN while blocking FAN', () => {
    expect(isOperationsAuthorized({ backendRole: 'FAN', backendSyncStatus: 'authenticated' })).toBe(false);
    expect(isOperationsAuthorized({ backendRole: 'STAFF', backendSyncStatus: 'authenticated' })).toBe(true);
    expect(isOperationsAuthorized({ backendRole: 'INCIDENT_RESPONDER', backendSyncStatus: 'authenticated' })).toBe(true);
    expect(isOperationsAuthorized({ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'authenticated' })).toBe(true);
    expect(isOperationsAuthorized({ backendRole: 'COMMAND_ADMIN', backendSyncStatus: 'error' })).toBe(false);
  });

  it('renders MatchdayOperationsCenter overview with SIMULATED_DATA badge, SSE fallback, and 3D crowd link', () => {
    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MatchdayOperationsCenter
          stadiumId={MOCK_OVERVIEW.stadiumId}
          stadiumCode="NMS-AHM"
          backendRole="COMMAND_ADMIN"
          overviewOverride={MOCK_OVERVIEW}
          onInspectZoneIn3D={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(html).toContain('SIMULATED_DRILL');
    expect(html).toContain('SIMULATED_DATA');
    expect(html).toContain('Polling Fallback');
    expect(html).toContain('Open 3D Crowd Overlay');
    expect(html).toContain('Incidents (1)');
    expect(html).toContain('Tasks &amp; Alerts (1)');
  });
});
