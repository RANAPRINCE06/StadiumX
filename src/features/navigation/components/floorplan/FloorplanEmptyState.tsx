import { Compass, Layers } from 'lucide-react';
import {
  NavigationErrorAlert,
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '../NavigationStatus';

export interface FloorplanEmptyStateProps {
  stadiumId: string | null;
  selectedLevelId: string | null;
  includeUnverified: boolean;
  isLoading: boolean;
  error: unknown;
  rawNodeCount: number;
  missingCoordinateCount: number;
}

export function FloorplanEmptyState({
  stadiumId,
  selectedLevelId,
  includeUnverified,
  isLoading,
  error,
  rawNodeCount,
  missingCoordinateCount,
}: FloorplanEmptyStateProps) {
  if (!stadiumId) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 bg-black/40 p-8 text-center space-y-3">
        <Compass className="w-8 h-8 text-[#34D399]/70 mx-auto" />
        <p className="font-headline font-bold text-sm uppercase tracking-wider text-white">
          No Venue Selected
        </p>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          Select a stadium in Navigation Controls to load verified indoor waypoints and edge topology.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/40 p-6 space-y-3">
        <p className="font-mono text-xs uppercase tracking-widest text-[#6EE7B7]">
          Loading venue spatial graph...
        </p>
        <NavigationSkeletonBlock rows={4} />
      </div>
    );
  }

  if (error) {
    return <NavigationErrorAlert error={error} />;
  }

  if (rawNodeCount > 0 && missingCoordinateCount === rawNodeCount) {
    return (
      <NavigationStatusBanner
        tone="warning"
        title="No Renderable Metric Coordinates"
        message={`All ${rawNodeCount} returned navigation waypoints are missing stadium-local (localX, localY) coordinates, so no floorplan geometry can be plotted.`}
      />
    );
  }

  if (selectedLevelId) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 bg-black/40 p-8 text-center space-y-3">
        <Layers className="w-8 h-8 text-zinc-400 mx-auto" />
        <p className="font-headline font-bold text-sm uppercase tracking-wider text-white">
          No Graph Nodes On Selected Level
        </p>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          The backend returned no navigation waypoints for this level under current provenance visibility. Switch to another level or All Levels.
        </p>
      </div>
    );
  }

  return (
    <NavigationStatusBanner
      tone="warning"
      title={
        includeUnverified
          ? 'No Navigation Graph Geometry Available'
          : 'No Verified Public Floorplan Graph Published'
      }
      message={
        includeUnverified
          ? 'This venue currently has no navigation nodes stored in the backend graph.'
          : 'Live public floorplan rendering is disabled because this venue does not have VERIFIED or PUBLISHED navigation waypoints. No synthetic geometry is fabricated.'
      }
    />
  );
}
