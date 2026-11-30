package com.stadiumx.navigation.internal;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class NavigationGraphProvider {

    private static final Logger log = LoggerFactory.getLogger(NavigationGraphProvider.class);

    private final NavigationGraphBuilder graphBuilder;
    private final Map<String, NavigationGraph> graphCache = new ConcurrentHashMap<>();

    public NavigationGraphProvider(NavigationGraphBuilder graphBuilder) {
        this.graphBuilder = graphBuilder;
    }

    public NavigationGraph getGraph(UUID stadiumId, boolean simulationMode) {
        String cacheKey = buildKey(stadiumId, simulationMode);
        return graphCache.computeIfAbsent(cacheKey, k -> graphBuilder.buildGraph(stadiumId, simulationMode));
    }

    public void invalidate(UUID stadiumId) {
        log.info("Invalidating navigation graph cache for stadiumId={}", stadiumId);
        graphCache.remove(buildKey(stadiumId, false));
        graphCache.remove(buildKey(stadiumId, true));
    }

    public void clearAll() {
        log.info("Clearing all navigation graph caches");
        graphCache.clear();
    }

    private String buildKey(UUID stadiumId, boolean simulationMode) {
        return stadiumId.toString() + (simulationMode ? ":simulation" : ":live");
    }
}
