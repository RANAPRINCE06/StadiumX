import {
  DEFAULT_FLOORPLAN_VIEWPORT,
  FLOORPLAN_ZOOM_STEP,
  MAX_FLOORPLAN_ZOOM,
  MIN_FLOORPLAN_ZOOM,
  clampFloorplanViewport,
  computeZoomedViewBox,
  localMetricToSvg,
  type FloorplanBounds,
  type FloorplanViewport,
  type SvgPoint,
} from '@/features/navigation/components/floorplan/floorplanGeometry';
import type { SpatialReviewFeatureDto } from '../types/onboarding';

export {
  DEFAULT_FLOORPLAN_VIEWPORT,
  FLOORPLAN_ZOOM_STEP,
  MAX_FLOORPLAN_ZOOM,
  MIN_FLOORPLAN_ZOOM,
  clampFloorplanViewport,
  computeZoomedViewBox,
  type FloorplanBounds,
  type FloorplanViewport,
};

export interface ProjectedReviewFeature {
  feature: SpatialReviewFeatureDto;
  svgPoint: SvgPoint | null;
  svgPolygon: SvgPoint[] | null;
  usesDisplayWgs84Projection: boolean;
}

export interface ReviewFeatureVisualStyle {
  fill: string;
  stroke: string;
  strokeDasharray?: string;
  badgeClass: string;
  statusLabel: string;
}

const EARTH_RADIUS_M = 6_378_137;

function projectWgs84RelativeToOrigin(
  lon: number,
  lat: number,
  originLon: number,
  originLat: number,
): SvgPoint {
  const radLat = (originLat * Math.PI) / 180;
  const x = ((lon - originLon) * Math.PI) / 180 * EARTH_RADIUS_M * Math.cos(radLat);
  const yMeters = ((lat - originLat) * Math.PI) / 180 * EARTH_RADIUS_M;
  return { x, y: -yMeters };
}

export function getReviewFeatureVisualStyle(
  feature: SpatialReviewFeatureDto,
): ReviewFeatureVisualStyle {
  const prov = (feature.provenanceStatus || 'PENDING_VERIFICATION').toUpperCase();

  if (feature.entityScope === 'STADIUM_BOUNDARY') {
    const auth = feature.metadata?.authoritative === true;
    return auth
      ? {
          fill: 'rgba(16, 185, 129, 0.05)',
          stroke: '#34d399',
          strokeDasharray: '6 3',
          badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
          statusLabel: 'AUTHORITATIVE BOUNDARY',
        }
      : {
          fill: 'rgba(245, 158, 11, 0.04)',
          stroke: '#f59e0b',
          strokeDasharray: '3 4',
          badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
          statusLabel: 'ESTIMATED BOUNDARY (NON-AUTHORITATIVE)',
        };
  }

  if (prov === 'REJECTED') {
    return {
      fill: 'rgba(239, 68, 68, 0.22)',
      stroke: '#f87171',
      strokeDasharray: '4 3',
      badgeClass: 'border-red-400/40 bg-red-500/15 text-red-200',
      statusLabel: 'REJECTED',
    };
  }

  if (prov === 'WITHDRAWN') {
    return {
      fill: 'rgba(161, 161, 170, 0.14)',
      stroke: '#a1a1aa',
      strokeDasharray: '2 4',
      badgeClass: 'border-zinc-400/40 bg-zinc-500/15 text-zinc-300',
      statusLabel: 'WITHDRAWN',
    };
  }

  if (prov === 'VERIFIED' || prov === 'PUBLISHED') {
    return {
      fill: 'rgba(16, 185, 129, 0.20)',
      stroke: '#34d399',
      badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      statusLabel: prov,
    };
  }

  return {
    fill: 'rgba(34, 211, 238, 0.22)',
    stroke: '#22d3ee',
    strokeDasharray: '5 2',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    statusLabel: prov,
  };
}

export function buildSpatialReviewPlot(
  features: readonly SpatialReviewFeatureDto[],
): {
  projected: ProjectedReviewFeature[];
  bounds: FloorplanBounds;
  usesWgs84DisplayFallback: boolean;
} {
  // Determine a deterministic lon/lat centroid if any feature lacks calibrated local coordinates
  const geoSamples: Array<{ lon: number; lat: number }> = [];
  for (const f of features) {
    if (f.localX === null && f.localY === null && f.longitude !== null && f.latitude !== null) {
      geoSamples.push({ lon: f.longitude, lat: f.latitude });
    }
    if ((!f.localPolygon || f.localPolygon.length === 0) && f.geographicPolygon) {
      for (const pt of f.geographicPolygon) {
        if (pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
          geoSamples.push({ lon: pt[0], lat: pt[1] });
        }
      }
    }
  }

  const originLon =
    geoSamples.length > 0
      ? geoSamples.reduce((sum, p) => sum + p.lon, 0) / geoSamples.length
      : 0;
  const originLat =
    geoSamples.length > 0
      ? geoSamples.reduce((sum, p) => sum + p.lat, 0) / geoSamples.length
      : 0;

  let usesWgs84DisplayFallback = false;
  const projected: ProjectedReviewFeature[] = [];
  const allPoints: SvgPoint[] = [];

  for (const feature of features) {
    let svgPoint: SvgPoint | null = null;
    let svgPolygon: SvgPoint[] | null = null;
    let usedFallback = false;

    if (feature.localX !== null && feature.localY !== null) {
      svgPoint = localMetricToSvg(feature.localX, feature.localY);
    } else if (feature.longitude !== null && feature.latitude !== null && geoSamples.length > 0) {
      svgPoint = projectWgs84RelativeToOrigin(feature.longitude, feature.latitude, originLon, originLat);
      usedFallback = true;
    }

    if (feature.localPolygon && feature.localPolygon.length >= 3) {
      const ring = feature.localPolygon
        .map((pt) => (pt.length >= 2 ? localMetricToSvg(pt[0], pt[1]) : null))
        .filter((pt): pt is SvgPoint => pt !== null);
      if (ring.length >= 3) {
        svgPolygon = ring;
      }
    } else if (feature.geographicPolygon && feature.geographicPolygon.length >= 3 && geoSamples.length > 0) {
      const ring = feature.geographicPolygon
        .map((pt) =>
          pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1])
            ? projectWgs84RelativeToOrigin(pt[0], pt[1], originLon, originLat)
            : null,
        )
        .filter((pt): pt is SvgPoint => pt !== null);
      if (ring.length >= 3) {
        svgPolygon = ring;
        usedFallback = true;
      }
    }

    if (usedFallback) {
      usesWgs84DisplayFallback = true;
    }

    if (svgPoint) allPoints.push(svgPoint);
    if (svgPolygon) allPoints.push(...svgPolygon);

    projected.push({
      feature,
      svgPoint,
      svgPolygon,
      usesDisplayWgs84Projection: usedFallback,
    });
  }

  if (allPoints.length === 0) {
    return {
      projected,
      bounds: {
        minX: -50,
        minY: -50,
        width: 100,
        height: 100,
        viewBox: '-50 -50 100 100',
        center: { x: 0, y: 0 },
        rawSpanX: 0,
        rawSpanY: 0,
        isEmpty: true,
      },
      usesWgs84DisplayFallback,
    };
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const pt of allPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const rawSpanX = Math.max(0, maxX - minX);
  const rawSpanY = Math.max(0, maxY - minY);
  const minSpan = 60;
  const padX = Math.max(rawSpanX * 0.16, minSpan * 0.35);
  const padY = Math.max(rawSpanY * 0.16, minSpan * 0.35);

  const width = Math.max(rawSpanX + padX * 2, minSpan);
  const height = Math.max(rawSpanY + padY * 2, minSpan);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const boxMinX = Math.round((centerX - width / 2) * 100) / 100;
  const boxMinY = Math.round((centerY - height / 2) * 100) / 100;

  return {
    projected,
    bounds: {
      minX: boxMinX,
      minY: boxMinY,
      width: Math.round(width * 100) / 100,
      height: Math.round(height * 100) / 100,
      viewBox: `${boxMinX} ${boxMinY} ${Math.round(width * 100) / 100} ${Math.round(height * 100) / 100}`,
      center: { x: Math.round(centerX * 100) / 100, y: Math.round(centerY * 100) / 100 },
      rawSpanX: Math.round(rawSpanX * 100) / 100,
      rawSpanY: Math.round(rawSpanY * 100) / 100,
      isEmpty: false,
    },
    usesWgs84DisplayFallback,
  };
}
