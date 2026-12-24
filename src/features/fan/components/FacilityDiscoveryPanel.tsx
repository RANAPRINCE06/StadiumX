import { Box, MapPin, Search } from 'lucide-react';
import type { FacilityDiscoveryItemDto } from '../fanTypes';
import { FanProvenanceBadge } from './FanProvenanceBadge';
import {
  Button,
  EmptyState,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';

export const FACILITY_CATEGORIES = [
  { id: 'ALL', label: 'All' },
  { id: 'FOOD_BEVERAGE', label: 'Food & Beverage' },
  { id: 'RESTROOMS', label: 'Restrooms' },
  { id: 'DRINKING_WATER', label: 'Drinking Water' },
  { id: 'MEDICAL', label: 'Medical' },
  { id: 'FIRST_AID', label: 'First Aid' },
  { id: 'MERCHANDISE', label: 'Merchandise' },
  { id: 'PARKING', label: 'Parking' },
  { id: 'ACCESSIBILITY', label: 'Accessibility' },
  { id: 'HELP_DESK', label: 'Help Desks' },
  { id: 'GATES', label: 'Gates & Exits' },
] as const;

interface FacilityDiscoveryPanelProps {
  facilities: FacilityDiscoveryItemDto[];
  category: string;
  query: string;
  accessibleOnly: boolean;
  onCategoryChange: (c: string) => void;
  onQueryChange: (q: string) => void;
  onAccessibleChange: (v: boolean) => void;
  onLocateIn3D: (facility: FacilityDiscoveryItemDto) => void;
}

export function FacilityDiscoveryPanel({
  facilities,
  category,
  query,
  accessibleOnly,
  onCategoryChange,
  onQueryChange,
  onAccessibleChange,
  onLocateIn3D,
}: FacilityDiscoveryPanelProps) {
  return (
    <div className="space-y-4">
      <SurfaceCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {FACILITY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => onCategoryChange(c.id)}
              className={`rounded-full border px-3 py-1 font-mono text-[11px] font-semibold cursor-pointer ${
                category === c.id
                  ? 'border-[#10B981] bg-[#10B981] text-[#050608]'
                  : 'border-white/[0.12] bg-[#0B0E14] text-text-secondary hover:text-text-primary'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              aria-label="Search stadium facilities"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search food, restrooms, gates, medical..."
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] pl-9 pr-3 py-2 text-xs text-text-primary"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={accessibleOnly}
              onChange={(e) => onAccessibleChange(e.target.checked)}
              className="accent-[#10B981]"
            />
            Accessible only
          </label>
        </div>
      </SurfaceCard>

      {facilities.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-5 h-5" aria-hidden="true" />}
          title="No Published Facilities Match"
          description="StadiumX never fabricates facility locations or open/closed statuses. Try another category or verify venue onboarding data."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {facilities.map((f) => (
            <SurfaceCard key={f.id} padding="md" className="space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge tone="neutral">{f.category.replace(/_/g, ' ')}</StatusBadge>
                  <FanProvenanceBadge origin={f.dataOrigin} />
                </div>
                <h4 className="font-headline font-bold text-sm text-text-primary">{f.name}</h4>
                <p className="text-[11px] font-mono text-text-secondary">
                  Status: {f.operatingStatusVerified ? f.operatingStatus : `${f.operatingStatus} (Unverified)`}
                  {f.accessible ? ' • Wheelchair Accessible' : ''}
                </p>
                <p className="text-xs text-text-secondary">{f.routingNote}</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                disabled={!f.coordinatesAvailable}
                leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                onClick={() => onLocateIn3D(f)}
              >
                {f.coordinatesAvailable ? 'Locate in 3D Twin' : '3D Coords Unavailable'}
              </Button>
            </SurfaceCard>
          ))}
        </div>
      )}
    </div>
  );
}
