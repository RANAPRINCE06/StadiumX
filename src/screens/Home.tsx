import { useMemo } from 'react';
import { ArrowRight, Box, Calendar, Info, Ticket as TicketIcon } from 'lucide-react';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '@/features/digital-twin/models/nmsEstimatedReference';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { Button } from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumDto } from '@/shared/types/venue';

interface HomeProps {
  setCurrentScreen: (screen: string) => void;
}

export default function Home({ setCurrentScreen }: HomeProps) {
  const user = useAppStore((s) => s.user);
  const setVenueExplorerContext = useAppStore((s) => s.setVenueExplorerContext);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const primaryStadium: StadiumDto | null = useMemo(() => {
    const nms = stadiums.find((s) => s.code?.toUpperCase() === 'NMS-AHM');
    return nms ?? stadiums[0] ?? null;
  }, [stadiums]);

  const handleOpen3D = () => {
    setVenueExplorerContext({
      stadiumId: primaryStadium?.id ?? null,
      stadiumCode: primaryStadium?.code ?? NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode,
      initialViewMode: '3d',
      preferArchitectTwin: true,
      sourceScreen: 'direct',
    });
    setCurrentScreen('venues');
  };

  const displayName = user?.displayName || 'Supporter';
  const statusLine = stadiumsQuery.isLoading
    ? 'Loading venue catalog...'
    : stadiumsQuery.error
      ? 'Live venue catalog offline — 3D reference previews remain available.'
      : primaryStadium
        ? `${primaryStadium.name} · ${primaryStadium.city} · ${stadiums.length} registered venue${stadiums.length === 1 ? '' : 's'}`
        : '5 interactive 3D cricket stadiums ready to explore.';

  const actionCards = [
    {
      id: 'explore-3d',
      title: 'Explore Stadiums in 3D',
      description: 'Orbit realistic bowls, compare stands, and preview estimated sightlines from any seat.',
      actionLabel: 'Open 3D Explorer',
      icon: Box,
      onClick: handleOpen3D,
    },
    {
      id: 'matches',
      title: 'Upcoming Matches',
      description: 'Browse upcoming, live, and completed fixtures and jump straight into the stadium view.',
      actionLabel: 'View Matches',
      icon: Calendar,
      onClick: () => setCurrentScreen('events'),
    },
    {
      id: 'tickets',
      title: 'My Tickets',
      description: 'Access your ticket passes, QR entry codes, and quick walking directions to your gate.',
      actionLabel: 'Open Tickets',
      icon: TicketIcon,
      onClick: () => setCurrentScreen('tickets'),
    },
  ] as const;

  return (
    <div
      data-testid="smart-stadium-home"
      className="w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8"
    >
      {/* Clean Stadium Hero */}
      <section
        aria-label="StadiumX 3D Stadium Experience"
        className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#131926]"
      >
        <img
          src="/assets/stadium-hero-night.jpg"
          alt="Illuminated cricket stadium bowl at night"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B0F17] via-[#0B0F17]/85 to-[#0B0F17]/50"
        />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 max-w-2xl space-y-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#34D399]">
            Welcome back, {displayName}
          </p>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight">
            Step inside cricket stadiums in{' '}
            <span className="text-[#10B981]">3D</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Explore seating bowls, check matches, manage tickets, and find walking routes to your gate—all in one simple place.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="lg"
              onClick={handleOpen3D}
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              Explore Stadiums in 3D
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setCurrentScreen('nav')}
            >
              Find My Gate
            </Button>
          </div>
        </div>
      </section>

      {/* 3 Direct Action Cards */}
      <section aria-label="Quick actions" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {actionCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="group text-left rounded-2xl border border-white/10 bg-[#131926] hover:border-[#10B981]/50 p-6 flex flex-col justify-between gap-5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 text-[#34D399] flex items-center justify-center">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold text-white">
                  {card.title}
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {card.description}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#34D399] group-hover:translate-x-0.5 transition-transform">
                <span>{card.actionLabel}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </section>

      {/* Subtle Status & Non-Bookable Disclaimer Line */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-slate-400">
        <span className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${stadiumsQuery.error ? 'bg-amber-400' : 'bg-[#10B981]'}`}
            aria-hidden="true"
          />
          <span>{statusLine}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
          <span>Estimated 3D model / seat preview — NOT official bookable inventory.</span>
        </span>
      </div>
    </div>
  );
}
