import type { ProvenanceStatus } from '@/shared/types/venue';

export type SeatCameraFocusMode = 'overview' | 'sector' | 'seat';

export interface SelectedSeatTarget {
  meshName: 'Lower_Seat_Instances' | 'Upper_Seat_Instances';
  instanceId: number;
}

export interface VisualSeatSelection {
  stadiumCode: string;
  stadiumName: string;
  meshName: 'Lower_Seat_Instances' | 'Upper_Seat_Instances';
  instanceId: number;
  blockName: string;
  sectorCode: string;
  sectorLabel: string;
  tier: 'LOWER' | 'UPPER';
  visualRowNumber: number;
  totalRowsInTier: number;
  visualSeatIndex: number;
  /** Explicitly labeled visual preview identifier — NEVER an official stadium seat number */
  visualSeatId: string;
  position3D: { x: number; y: number; z: number };
  viewingDirectionLabel: string;
  estimatedStandNote: string;
  provenanceStatus: ProvenanceStatus;
  isOfficialInventorySeat: false;
}

export type SeatTicketingBoundaryStatus = 'inventory_unavailable' | 'verified_inventory_ready';

export interface VisualSeatTicketingAssessment {
  status: SeatTicketingBoundaryStatus;
  canProceedToCheckout: boolean;
  statusLabel: string;
  explanation: string;
  provenanceStatus: ProvenanceStatus;
}
