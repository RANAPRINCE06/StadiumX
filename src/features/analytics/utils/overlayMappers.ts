import type { IntelligenceMarkerPoint } from '@/features/nms-architect-twin/components/CrowdFlowOverlay';
import type {
  CrowdOverlayZoneMarker,
  OperationsOverviewDto,
} from '@/features/operations/operationsTypes';
import type { StadiumIntelligenceDashboardDto } from '../analyticsTypes';

function hasValidCoords(
  x: number | null | undefined,
  y: number | null | undefined,
  z: number | null | undefined,
): x is number {
  return (
    typeof x === 'number' &&
    Number.isFinite(x) &&
    typeof y === 'number' &&
    Number.isFinite(y) &&
    typeof z === 'number' &&
    Number.isFinite(z)
  );
}

/**
 * Maps real backend Phase 8 operations overview zones into 3D CrowdFlowOverlay markers.
 * Strictly skips any zone lacking persisted finite coordinates (never invents positions).
 */
export function buildCrowdOverlayZonesFromOverview(
  overview: OperationsOverviewDto | null | undefined,
): CrowdOverlayZoneMarker[] {
  if (!overview) return [];
  const latestByZone = new Map(
    overview.latestCrowdMeasurements.map((m) => [m.zoneCode.toUpperCase(), m]),
  );

  const markers: CrowdOverlayZoneMarker[] = [];
  for (const zone of overview.zones) {
    if (!hasValidCoords(zone.localX, zone.localY, zone.localZ)) {
      continue;
    }
    const sample = latestByZone.get(zone.zoneCode.toUpperCase());
    markers.push({
      zoneCode: zone.zoneCode,
      zoneName: zone.zoneName,
      densityLevel: sample?.densityLevel ?? 'UNAVAILABLE',
      densityPct: sample?.densityPct ?? 0,
      occupancyCount: sample?.occupancyCount ?? 0,
      maxCapacity: zone.maxCapacity,
      restricted: zone.restricted,
      dataOrigin: sample?.dataOrigin ?? 'UNAVAILABLE_DATA',
      measuredAt: sample?.measuredAt ?? null,
      position: [zone.localX, zone.localY as number, zone.localZ as number],
      isGate: zone.zoneType.toUpperCase() === 'GATE',
    });
  }
  return markers;
}

/**
 * Maps real Phase 9 analytics forecasts, hotspots, incidents, and alerts into
 * isolated 3D intelligence markers using persisted zone coordinates only.
 */
export function buildIntelligenceMarkers(
  dashboard: StadiumIntelligenceDashboardDto | null | undefined,
  overview: OperationsOverviewDto | null | undefined,
): IntelligenceMarkerPoint[] {
  if (!dashboard && !overview) return [];

  const zoneCoords = new Map<string, [number, number, number]>();
  for (const cell of dashboard?.zoneHeatmap ?? []) {
    if (hasValidCoords(cell.localX, cell.localY, cell.localZ)) {
      zoneCoords.set(cell.zoneCode.toUpperCase(), [
        cell.localX,
        cell.localY as number,
        cell.localZ as number,
      ]);
    }
  }
  for (const zone of overview?.zones ?? []) {
    if (
      !zoneCoords.has(zone.zoneCode.toUpperCase()) &&
      hasValidCoords(zone.localX, zone.localY, zone.localZ)
    ) {
      zoneCoords.set(zone.zoneCode.toUpperCase(), [
        zone.localX,
        zone.localY as number,
        zone.localZ as number,
      ]);
    }
  }

  const markers: IntelligenceMarkerPoint[] = [];

  for (const f of dashboard?.forecasts ?? []) {
    if (f.confidenceLevel === 'INSUFFICIENT_DATA') continue;
    const pos = zoneCoords.get(f.zoneCode.toUpperCase());
    if (!pos) continue;
    if (f.horizonMinutes === 30) {
      markers.push({
        id: `pred-${f.zoneCode}-${f.horizonMinutes}`,
        label: `${f.zoneCode} +${f.horizonMinutes}m (${f.predictedDensityPct}%)`,
        position: pos,
        kind: 'predicted',
        valuePct: f.predictedDensityPct,
      });
    }
    if (f.predictedDensityPct >= 75) {
      markers.push({
        id: `hotspot-${f.zoneCode}-${f.horizonMinutes}`,
        label: `${f.zoneCode} Hotspot (${f.predictedDensityPct}%)`,
        position: pos,
        kind: 'hotspot',
        valuePct: f.predictedDensityPct,
      });
    }
  }

  for (const inc of overview?.activeIncidents ?? []) {
    const key = inc.zoneCode?.toUpperCase();
    const pos = key ? zoneCoords.get(key) : undefined;
    if (!pos) continue;
    markers.push({
      id: `inc-${inc.id}`,
      label: `${inc.incidentCode}: ${inc.title}`,
      position: pos,
      kind: 'incident',
      severity: inc.severity,
    });
  }

  for (const alert of overview?.alerts ?? []) {
    if (alert.status === 'RESOLVED') continue;
    const key = alert.zoneCode?.toUpperCase();
    const pos = key ? zoneCoords.get(key) : undefined;
    if (!pos) continue;
    markers.push({
      id: `alert-${alert.id}`,
      label: alert.title,
      position: pos,
      kind: 'alert',
      severity: alert.severity,
    });
  }

  return markers;
}
