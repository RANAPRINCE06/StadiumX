import { Sparkles } from 'lucide-react';
import type { FanRecommendationDto } from '../fanTypes';
import { FanProvenanceBadge } from './FanProvenanceBadge';
import {
  Button,
  EmptyState,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';

interface FanRecommendationsPanelProps {
  recommendations: FanRecommendationDto[];
  personalizationNotice: string;
  onAction: (target: string) => void;
}

export function FanRecommendationsPanel({
  recommendations,
  personalizationNotice,
  onAction,
}: FanRecommendationsPanelProps) {
  return (
    <div className="space-y-4">
      <StatusBanner
        tone="warning"
        title="Explainable Rule-Based Personalization — Not ML-Trained"
        message={personalizationNotice}
      />

      {recommendations.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-5 h-5" aria-hidden="true" />}
          title="No Recommendations Available"
          description="Add a matchday plan, link a ticket, or configure explicit preferences to receive contextual suggestions."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recommendations.map((r) => (
            <SurfaceCard key={r.id} padding="md" className="space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge tone="info">{r.category}</StatusBadge>
                  <FanProvenanceBadge origin={r.dataOrigin} />
                </div>
                <h4 className="font-headline font-bold text-base text-text-primary">{r.title}</h4>
                <p className="text-xs text-text-secondary">{r.description}</p>
                <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5 text-[11px] text-[#A7F3D0]">
                  <strong>Why this appears:</strong> {r.whyThisAppears}
                </div>
                <p className="font-mono text-[10px] text-text-secondary">
                  Model: {r.modelLabel} • Confidence: {Math.round(r.confidenceScore * 100)}%
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onAction(r.actionTarget)}>
                {r.actionLabel}
              </Button>
            </SurfaceCard>
          ))}
        </div>
      )}
    </div>
  );
}
