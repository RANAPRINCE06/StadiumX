import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnalyticsOriginBadge } from '../components/AnalyticsOriginBadge';
import { StadiumIntelligenceDashboard } from '../components/StadiumIntelligenceDashboard';
import {
  buildCrowdOverlayZonesFromOverview,
  buildIntelligenceMarkers,
} from '../utils/overlayMappers';
import NmsArchitectTwinViewer from '@/features/nms-architect-twin/components/NmsArchitectTwinViewer';
import type { OperationsOverviewDto } from '@/features/operations/operationsTypes';
import type { StadiumIntelligenceDashboardDto } from '../analyticsTypes';

const MOCK_DASH: StadiumIntelligenceDashboardDto = {
  stadiumId: '018f0000-0000-7000-8000-000000000001',
  stadiumCode: 'NMS-AHM',
  stadiumName: 'Narendra Modi Stadium',
  overallDataOrigin: 'SIMULATED_DATA',
  containsMixedOrigins: false,
  forecastingModelLabel: 'BASELINE_EMA_TREND_V1 (Deterministic Baseline — Not ML-Trained)',
  totalCrowdSamples: 4,
  averageOccupancyPct: 74.5,
  peakOccupancyPct: 86.0,
  occupancyTrends: [
    {
      timestamp: '2026-12-24T04:00:00Z',
      zoneCode: 'NORTH-CONCOURSE',
      occupancyCount: 860,
      maxCapacity: 1000,
      densityPct: 86.0,
      densityLevel: 'HIGH',
      queueLength: 170,
      entryRatePerMin: 120,
      exitRatePerMin: 30,
      dataOrigin: 'SIMULATED_DATA',
    },
  ],
  zoneHeatmap: [
    {
      zoneCode: 'NORTH-CONCOURSE',
      zoneName: 'North Concourse',
      zoneType: 'CONCOURSE',
      maxCapacity: 1000,
      latestOccupancy: 860,
      latestDensityPct: 86.0,
      peakDensityPct: 86.0,
      averageDensityPct: 74.5,
      densityLevel: 'HIGH',
      sampleCount: 4,
      restricted: false,
      localX: 0,
      localY: 8,
      localZ: -72,
      dataOrigin: 'SIMULATED_DATA',
      latestMeasuredAt: '2026-12-24T04:00:00Z',
    },
  ],
  gatePerformance: [
    {
      gateCode: 'GATE-1',
      operationalStatus: 'CONGESTED',
      queueCount: 185,
      throughputPerMin: 45,
      waitTimeMinutes: 14,
      emergencyExit: false,
      malfunctionIncidentCount: 1,
      dataOrigin: 'SIMULATED_DATA',
      statusUpdatedAt: '2026-12-24T04:00:00Z',
    },
  ],
  ticketing: {
    stadiumId: '018f0000-0000-7000-8000-000000000001',
    totalCheckouts: 10,
    succeededCheckouts: 8,
    failedCheckouts: 1,
    refundedCheckouts: 1,
    grossRevenueCents: 160000,
    refundedAmountCents: 20000,
    issuedTicketsCount: 8,
    usedTicketsCount: 3,
    revokedTicketsCount: 1,
    publishedSeatsTotal: 50,
    bookedSeatsCount: 8,
    availableSeatsCount: 42,
    heldSeatsCount: 0,
    dataOrigin: 'LIVE_DATA',
    evaluatedAt: '2026-12-24T04:00:00Z',
  },
  incidents: {
    totalIncidents: 2,
    openIncidents: 1,
    resolvedOrClosedIncidents: 1,
    averageResolutionMinutes: 12.5,
    byCategory: { CROWD_CONGESTION: 2 },
    bySeverity: { HIGH: 2 },
    byStatus: { OPEN: 1, RESOLVED: 1 },
    dataOrigin: 'LIVE_DATA',
  },
  emergencies: {
    totalEmergencies: 1,
    simulatedDrills: 1,
    liveEmergencies: 0,
    activeEmergencies: 0,
    dataOrigin: 'SIMULATED_DATA',
  },
  staffTasks: {
    totalTasks: 4,
    openTasks: 1,
    acknowledgedTasks: 1,
    inProgressTasks: 0,
    completedTasks: 2,
    completionRatePct: 50.0,
    dataOrigin: 'LIVE_DATA',
  },
  forecasts: [
    {
      id: 'f-1',
      stadiumId: '018f0000-0000-7000-8000-000000000001',
      matchId: null,
      zoneCode: 'NORTH-CONCOURSE',
      horizonMinutes: 30,
      predictedOccupancy: 910,
      predictedDensityPct: 91.0,
      predictedLevel: 'CRITICAL',
      estimatedQueuePressure: 220,
      confidenceScore: 0.72,
      confidenceLevel: 'HIGH',
      modelType: 'BASELINE_EMA_TREND_V1',
      sourceDataOrigin: 'SIMULATED_DATA',
      dataOrigin: 'PREDICTED_DATA',
      sampleCount: 4,
      explanation: 'BASELINE_EMA_TREND_V1 advisory estimate.',
      sourceLatestMeasuredAt: '2026-12-24T04:00:00Z',
      generatedAt: '2026-12-24T04:00:00Z',
    },
  ],
  recommendations: [
    {
      id: 'r-1',
      stadiumId: '018f0000-0000-7000-8000-000000000001',
      matchId: null,
      category: 'STAFF_DEPLOYMENT',
      priority: 'HIGH',
      status: 'OPEN',
      title: 'Consider Additional Steward Deployment',
      reason: '30m projection indicates 91% occupancy.',
      suggestedAction: 'Review steward allocation.',
      supportingMetricsJson: '{}',
      zoneCode: 'NORTH-CONCOURSE',
      gateCode: null,
      incidentId: null,
      dataOrigin: 'PREDICTED_DATA',
      sourceDataOrigin: 'SIMULATED_DATA',
      confidenceScore: 0.72,
      confidenceLevel: 'HIGH',
      decidedByUid: null,
      decidedAt: null,
      generatedAt: '2026-12-24T04:00:00Z',
    },
  ],
  matchdayComparisons: [],
  alertTrendsByCategory: { CROWD_DENSITY: 1 },
  thresholds: [],
  latestSourceMeasurementAt: '2026-12-24T04:00:00Z',
  generatedAt: '2026-12-24T04:00:00Z',
};

describe('Phase 9 — Stadium Intelligence & Predictive Analytics', () => {
  it('renders all six explicit provenance data origin badges', () => {
    expect(renderToStaticMarkup(<AnalyticsOriginBadge origin="LIVE_DATA" />)).toContain('LIVE_DATA');
    expect(renderToStaticMarkup(<AnalyticsOriginBadge origin="HISTORICAL_DATA" />)).toContain('HISTORICAL_DATA');
    expect(renderToStaticMarkup(<AnalyticsOriginBadge origin="SIMULATED_DATA" />)).toContain('SIMULATED_DATA');
    expect(renderToStaticMarkup(<AnalyticsOriginBadge origin="ESTIMATED_DATA" />)).toContain('ESTIMATED_DATA');
    expect(renderToStaticMarkup(<AnalyticsOriginBadge origin="PREDICTED_DATA" />)).toContain('PREDICTED_DATA');
    expect(renderToStaticMarkup(<AnalyticsOriginBadge origin="UNAVAILABLE_DATA" />)).toContain('UNAVAILABLE_DATA');
  });

  it('renders StadiumIntelligenceDashboard with KPIs, baseline model disclosure, heatmap, charts, and 3D link', () => {
    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <StadiumIntelligenceDashboard
          stadiumId={MOCK_DASH.stadiumId}
          stadiumCode="NMS-AHM"
          backendRole="COMMAND_ADMIN"
          dashboardOverride={MOCK_DASH}
          onInspectZoneIn3D={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(html).toContain('BASELINE_EMA_TREND_V1');
    expect(html).toContain('Not ML-Trained');
    expect(html).toContain('74.5% / 86%');
    expect(html).toContain('NORTH-CONCOURSE');
    expect(html).toContain('GATE-1 (CONGESTED)');
    expect(html).toContain('Forecasts (1)');
    expect(html).toContain('Recommendations (1)');
    expect(html).toContain('3D Intelligence Layers');
    expect(html).toContain('Export CSV');
  });

  it('maps only persisted coordinates into 3D overlays and never fabricates missing positions', () => {
    const overview: OperationsOverviewDto = {
      stadiumId: MOCK_DASH.stadiumId,
      stadiumCode: 'NMS-AHM',
      stadiumName: 'Narendra Modi Stadium',
      activeMatch: null,
      overallDataOrigin: 'SIMULATED_DATA',
      operationalState: 'SIMULATED_DRILL',
      zones: [
        {
          id: 'z-valid',
          stadiumId: MOCK_DASH.stadiumId,
          zoneCode: 'NORTH-CONCOURSE',
          zoneName: 'North Concourse',
          zoneType: 'CONCOURSE',
          seatingSectionId: null,
          gateId: null,
          maxCapacity: 1000,
          warningThresholdPct: 75,
          criticalThresholdPct: 90,
          restricted: false,
          restrictionReason: null,
          localX: 0,
          localY: 8,
          localZ: -72,
          provenanceStatus: 'ESTIMATED',
          updatedAt: '2026-12-24T04:00:00Z',
        },
        {
          id: 'z-missing',
          stadiumId: MOCK_DASH.stadiumId,
          zoneCode: 'NO-COORDS-ZONE',
          zoneName: 'No Coords Zone',
          zoneType: 'CONCOURSE',
          seatingSectionId: null,
          gateId: null,
          maxCapacity: 500,
          warningThresholdPct: 75,
          criticalThresholdPct: 90,
          restricted: false,
          restrictionReason: null,
          localX: null,
          localY: null,
          localZ: null,
          provenanceStatus: 'ESTIMATED',
          updatedAt: '2026-12-24T04:00:00Z',
        },
      ],
      latestCrowdMeasurements: [
        {
          id: 'm-1',
          stadiumId: MOCK_DASH.stadiumId,
          matchId: null,
          zoneCode: 'NORTH-CONCOURSE',
          occupancyCount: 860,
          maxCapacity: 1000,
          densityPct: 86,
          densityLevel: 'HIGH',
          queueLength: 170,
          entryRatePerMin: 120,
          exitRatePerMin: 30,
          dataOrigin: 'SIMULATED_DATA',
          sourceSystem: 'FIXTURE',
          freshnessStatus: 'FRESH',
          measuredAt: '2026-12-24T04:00:00Z',
        },
      ],
      gateStatuses: [],
      activeIncidents: [],
      activeEmergencies: [],
      tasks: [],
      alerts: [],
      timeline: [],
      totalFacilitiesCount: 0,
      verifiedEmergencyExitCount: 0,
      verifiedNavigationGraphAvailable: false,
      generatedAt: '2026-12-24T04:00:00Z',
    };

    const zones = buildCrowdOverlayZonesFromOverview(overview);
    expect(zones).toHaveLength(1);
    expect(zones[0].zoneCode).toBe('NORTH-CONCOURSE');
    expect(zones[0].position).toEqual([0, 8, -72]);

    const markers = buildIntelligenceMarkers(MOCK_DASH, overview);
    expect(markers.some((m) => m.kind === 'predicted')).toBe(true);
    expect(markers.some((m) => m.kind === 'hotspot')).toBe(true);

    const prevDoc = (globalThis as { document?: unknown }).document;
    const prevWin = (globalThis as { window?: unknown }).window;
    let viewerHtml = '';
    try {
      (globalThis as { document?: unknown }).document = {
        createElement: () => ({ getContext: () => ({}) }),
      };
      (globalThis as { window?: unknown }).window = {
        WebGLRenderingContext: function MockWebGL() {},
      };
      viewerHtml = renderToStaticMarkup(
        <NmsArchitectTwinViewer
          crowdOverlayZones={zones}
          intelligenceMarkers={markers}
          defaultShowCrowdOverlay={true}
        />,
      );
    } finally {
      (globalThis as { document?: unknown }).document = prevDoc;
      (globalThis as { window?: unknown }).window = prevWin;
    }
    expect(viewerHtml).toContain('Hide Intelligence Overlay');
    expect(viewerHtml).toContain('>Hist<');
    expect(viewerHtml).toContain('>Pred<');
    expect(viewerHtml).toContain('>Hotspots<');
    expect(viewerHtml).toContain('>Gates<');
    expect(viewerHtml).toContain('>Inc<');
    expect(viewerHtml).toContain('>Alerts<');
  });
});
