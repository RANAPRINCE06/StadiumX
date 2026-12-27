import { INDIA_STADIUM_REGISTRY } from '../registry/indiaStadiumRegistry';
import { PRIORITY_VENUE_IDS, PRIORITY_VENUE_SPECS } from '../stadiums/priorityVenues';

export const INDIA_ECOSYSTEM_MANIFEST = {
  ecosystemVersion: '1.0.0-milestones-1-to-4',
  totalCatalogedVenues: INDIA_STADIUM_REGISTRY.length,
  ready3DVenuesCount: PRIORITY_VENUE_IDS.length,
  ready3DVenueIds: PRIORITY_VENUE_IDS,
  newReconstructedVenuesCount: Object.keys(PRIORITY_VENUE_SPECS).length,
  preservedLegacyModels: [
    'NMS v1 Legacy GLB (nms-ahm-estimated-v1.glb)',
    'NMS v2 Architectural (47,904 instanced chairs)',
    'NMS v3 Reference-Based (42 bays, 30m cantilever)',
    'NMS v3.1 Architectural Twin (existing untouched file)',
  ],
  nonBookableGuarantee:
    'All procedurally generated seats across every stadium carry inventoryStatus=ESTIMATED_NON_BOOKABLE and are strictly separated from official ticketing.',
} as const;
