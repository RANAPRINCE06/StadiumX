package com.stadiumx.incidents.internal;

import com.stadiumx.incidents.api.dto.AnalyticsEnums.AnalyticsDataOrigin;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.ConfidenceLevel;
import com.stadiumx.incidents.api.dto.OperationsEnums.CrowdDensityLevel;
import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdMeasurementEntity;
import com.stadiumx.incidents.infrastructure.persistence.entity.StadiumZoneCapacityEntity;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Deterministic, explainable baseline crowd forecasting engine ({@code BASELINE_EMA_TREND_V1}).
 *
 * <p>Uses Exponential Moving Average (EMA, alpha = 0.5), OLS linear density slope (%/min),
 * and net turnstile flow pressure ((entryRate - exitRate) / maxCapacity). Explicitly does NOT
 * claim machine-learning training or guaranteed future occupancy.
 */
@Component
public class CrowdForecastingEngine {

    public static final String MODEL_TYPE = "BASELINE_EMA_TREND_V1";
    public static final List<Integer> DEFAULT_HORIZONS = List.of(15, 30, 60);
    private static final double EMA_ALPHA = 0.5;

    public record ForecastOutput(
            String zoneCode,
            int horizonMinutes,
            int predictedOccupancy,
            BigDecimal predictedDensityPct,
            CrowdDensityLevel predictedLevel,
            int estimatedQueuePressure,
            BigDecimal confidenceScore,
            ConfidenceLevel confidenceLevel,
            AnalyticsDataOrigin sourceDataOrigin,
            AnalyticsDataOrigin dataOrigin,
            int sampleCount,
            String explanation,
            Instant sourceLatestMeasuredAt
    ) {}

    public List<ForecastOutput> forecastForZone(
            StadiumZoneCapacityEntity zone,
            List<CrowdMeasurementEntity> rawMeasurements,
            List<Integer> horizons,
            Instant now
    ) {
        List<CrowdMeasurementEntity> samples = rawMeasurements == null
                ? List.of()
                : rawMeasurements.stream()
                        .sorted(Comparator.comparing(CrowdMeasurementEntity::getMeasuredAt))
                        .toList();

        List<Integer> targetHorizons = (horizons != null && !horizons.isEmpty()) ? horizons : DEFAULT_HORIZONS;
        List<ForecastOutput> results = new ArrayList<>();

        if (samples.isEmpty()) {
            for (int h : targetHorizons) {
                results.add(new ForecastOutput(
                        zone.getZoneCode(),
                        h,
                        0,
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        CrowdDensityLevel.UNAVAILABLE,
                        0,
                        BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP),
                        ConfidenceLevel.INSUFFICIENT_DATA,
                        AnalyticsDataOrigin.UNAVAILABLE_DATA,
                        AnalyticsDataOrigin.UNAVAILABLE_DATA,
                        0,
                        "Insufficient historical measurements for zone " + zone.getZoneCode()
                                + ". No forecast generated to avoid misleading projections.",
                        null
                ));
            }
            return results;
        }

        int maxCap = Math.max(1, zone.getMaxCapacity());
        CrowdMeasurementEntity latest = samples.get(samples.size() - 1);
        Set<String> origins = samples.stream()
                .map(CrowdMeasurementEntity::getDataOrigin)
                .collect(Collectors.toSet());
        AnalyticsDataOrigin sourceOrigin = resolveSourceOrigin(origins);

        // 1. Exponential Moving Average of density %
        double emaDensity = samples.get(0).getDensityPct().doubleValue();
        for (int i = 1; i < samples.size(); i++) {
            double val = samples.get(i).getDensityPct().doubleValue();
            emaDensity = EMA_ALPHA * val + (1.0 - EMA_ALPHA) * emaDensity;
        }

        // 2. Linear trend slope (%/minute) using OLS when >= 2 temporally separated samples exist
        double slopePctPerMin = computeDensitySlopePerMinute(samples);

        // 3. Net flow pressure from latest measurement (people/min -> %/min)
        double netFlowPerMin = latest.getEntryRatePerMin() - latest.getExitRatePerMin();
        double flowPctPerMin = (netFlowPerMin * 100.0) / maxCap;

        // Blend trend slope & flow pressure conservatively (dampening factor 0.55 prevents runaway projections)
        double blendedRatePerMin = samples.size() >= 2
                ? (slopePctPerMin * 0.65 + flowPctPerMin * 0.35)
                : (flowPctPerMin * 0.5);

        // Freshness adjustment
        Duration age = Duration.between(latest.getMeasuredAt(), now != null ? now : Instant.now());
        double freshnessFactor = age.toMinutes() <= 5 ? 1.0 : (age.toMinutes() <= 30 ? 0.8 : 0.55);

        // Baseline confidence from sample count
        double baseConfidence = samples.size() >= 4 ? 0.84 : (samples.size() >= 2 ? 0.60 : 0.35);
        if (sourceOrigin == AnalyticsDataOrigin.SIMULATED_DATA) {
            baseConfidence = Math.min(baseConfidence, 0.72); // Cap confidence on simulated inputs explicitly
        }
        if (origins.size() > 1) {
            baseConfidence *= 0.85; // Penalize mixed data origins
        }

        for (int horizon : targetHorizons) {
            double horizonDecay = horizon <= 15 ? 1.0 : (horizon <= 30 ? 0.9 : 0.78);
            double projectedDensity = clamp(
                    emaDensity + blendedRatePerMin * horizon * 0.65,
                    0.0,
                    100.0
            );
            int projectedOccupancy = (int) Math.round((projectedDensity / 100.0) * maxCap);
            int projectedQueue = Math.max(
                    0,
                    (int) Math.round(latest.getQueueLength() + Math.max(0.0, netFlowPerMin) * horizon * 0.35)
            );
            double confidenceScore = clamp(baseConfidence * freshnessFactor * horizonDecay, 0.1, 0.92);
            ConfidenceLevel confLevel = confidenceScore >= 0.72
                    ? ConfidenceLevel.HIGH
                    : (confidenceScore >= 0.48 ? ConfidenceLevel.MEDIUM : ConfidenceLevel.LOW);

            CrowdDensityLevel level = classify(projectedDensity, zone.getWarningThresholdPct(), zone.getCriticalThresholdPct());
            String originNote = origins.size() > 1 ? " [MIXED ORIGINS]" : " [" + sourceOrigin.name() + "]";
            String explanation = String.format(
                    "%s over %d sample(s)%s: EMA=%.1f%%, trend=%.2f%%/min, netFlow=%.0f/min → %d-min baseline estimate %.1f%% (advisory only; not ML-trained).",
                    MODEL_TYPE,
                    samples.size(),
                    originNote,
                    emaDensity,
                    slopePctPerMin,
                    netFlowPerMin,
                    horizon,
                    projectedDensity
            );

            results.add(new ForecastOutput(
                    zone.getZoneCode(),
                    horizon,
                    projectedOccupancy,
                    BigDecimal.valueOf(projectedDensity).setScale(2, RoundingMode.HALF_UP),
                    level,
                    projectedQueue,
                    BigDecimal.valueOf(confidenceScore).setScale(3, RoundingMode.HALF_UP),
                    confLevel,
                    sourceOrigin,
                    AnalyticsDataOrigin.PREDICTED_DATA,
                    samples.size(),
                    explanation,
                    latest.getMeasuredAt()
            ));
        }

        return results;
    }

    private static double computeDensitySlopePerMinute(List<CrowdMeasurementEntity> samples) {
        if (samples.size() < 2) return 0.0;
        long t0 = samples.get(0).getMeasuredAt().getEpochSecond();
        double sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        int n = samples.size();
        for (CrowdMeasurementEntity s : samples) {
            double x = (s.getMeasuredAt().getEpochSecond() - t0) / 60.0;
            double y = s.getDensityPct().doubleValue();
            sumX += x;
            sumY += y;
            sumXY += x * y;
            sumXX += x * x;
        }
        double denom = n * sumXX - sumX * sumX;
        if (Math.abs(denom) < 1e-6) return 0.0;
        return clamp((n * sumXY - sumX * sumY) / denom, -2.5, 2.5);
    }

    private static AnalyticsDataOrigin resolveSourceOrigin(Set<String> origins) {
        if (origins.contains("SIMULATED_DATA") && origins.contains("LIVE_DATA")) {
            return AnalyticsDataOrigin.ESTIMATED_DATA;
        }
        if (origins.contains("SIMULATED_DATA")) {
            return AnalyticsDataOrigin.SIMULATED_DATA;
        }
        if (origins.contains("LIVE_DATA")) {
            return AnalyticsDataOrigin.LIVE_DATA;
        }
        if (origins.contains("ESTIMATED_DATA")) {
            return AnalyticsDataOrigin.ESTIMATED_DATA;
        }
        return AnalyticsDataOrigin.HISTORICAL_DATA;
    }

    private static CrowdDensityLevel classify(double pct, int warnPct, int critPct) {
        if (pct >= critPct) return CrowdDensityLevel.CRITICAL;
        if (pct >= warnPct) return CrowdDensityLevel.HIGH;
        if (pct >= 45.0) return CrowdDensityLevel.MODERATE;
        return CrowdDensityLevel.LOW;
    }

    private static double clamp(double val, double min, double max) {
        return Math.max(min, Math.min(max, val));
    }
}
