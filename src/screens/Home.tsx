import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Calendar,
  Compass,
  Info,
  MapPin,
  Radio,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '@/features/digital-twin/models/nmsEstimatedReference';
import { INDIA_STADIUM_REGISTRY } from '@/features/stadium-digital-twin/registry/indiaStadiumRegistry';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumDto } from '@/shared/types/venue';

interface HomeProps {
  setCurrentScreen: (screen: string) => void;
}

const STADIUM_HIGHLIGHTS: Readonly<Record<string, { tagline: string; image: string }>> = {
  'NMS-AHM': {
    tagline: 'World’s largest cricket arena — iconic bowl & floodlit canopy.',
    image: '/assets/stadium-hero-night.jpg',
  },
  'EDEN-KOL': {
    tagline: 'Historic Kolkata fortress with sweeping multi-tier galleries.',
    image: '/assets/stadium-bowl-aerial.jpg',
  },
  'WANK-MUM': {
    tagline: 'Coastal Mumbai cauldron with cantilevered evening roof.',
    image: '/assets/stadium-hero-night.jpg',
  },
  'CHIN-BLR': {
    tagline: 'Compact Bengaluru bowl renowned for electric crowd acoustics.',
    image: '/assets/stadium-bowl-aerial.jpg',
  },
  'HPCA-DHM': {
    tagline: 'High-altitude Himalayan ground framed by snow-capped peaks.',
    image: '/assets/stadium-hero-night.jpg',
  },
};

export default function Home({ setCurrentScreen }: HomeProps) {
  const user = useAppStore((s) => s.user);
  const setVenueExplorerContext = useAppStore((s) => s.setVenueExplorerContext);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const primaryStadium: StadiumDto | null = useMemo(() => {
    const nms = stadiums.find((s) => s.code?.toUpperCase() === 'NMS-AHM');
    return nms ?? stadiums[0] ?? null;
  }, [stadiums]);

  const featuredStadiums = useMemo(
    () => INDIA_STADIUM_REGISTRY.filter((v) => v.modelStatus === '3D_READY'),
    [],
  );

  const [activeHeroVenueId, setActiveHeroVenueId] = useState<string>(
    featuredStadiums[0]?.id ?? '',
  );

  const activeHeroVenue = useMemo(
    () =>
      featuredStadiums.find((v) => v.id === activeHeroVenueId) ??
      featuredStadiums[0] ??
      null,
    [featuredStadiums, activeHeroVenueId],
  );

  const openStadiumIn3D = (code: string, matchedId?: string | null) => {
    const isNms = code.toUpperCase() === 'NMS-AHM';
    setVenueExplorerContext({
      stadiumId: matchedId ?? (isNms ? primaryStadium?.id ?? null : null),
      stadiumCode: code,
      initialViewMode: '3d',
      preferArchitectTwin: isNms,
      sourceScreen: 'direct',
    });
    setCurrentScreen('venues');
  };

  const displayName = user?.displayName || 'Supporter';
  const statusLine = stadiumsQuery.isLoading
    ? 'Loading stadium catalog...'
    : stadiumsQuery.error
      ? 'Live venue catalog offline — estimated 3D previews remain ready.'
      : primaryStadium
        ? `${primaryStadium.name} · ${primaryStadium.city} · ${stadiums.length} registered venue${stadiums.length === 1 ? '' : 's'}`
        : `${featuredStadiums.length} interactive 3D stadiums ready`;

  const tickerItems = useMemo(
    () =>
      featuredStadiums.map((v) => ({
        id: v.id,
        label: `${v.officialName} • ${v.city}`,
        meta: v.capacity.value ? `${v.capacity.value.toLocaleString('en-US')} est.` : '3D Ready',
      })),
    [featuredStadiums],
  );

  const activeHighlight = activeHeroVenue
    ? STADIUM_HIGHLIGHTS[activeHeroVenue.code.toUpperCase()] ?? {
        tagline: 'Interactive 3D cricket venue preview.',
        image: '/assets/stadium-hero-night.jpg',
      }
    : { tagline: 'Interactive 3D cricket venue preview.', image: '/assets/stadium-hero-night.jpg' };

  const activeMatchedBackend = activeHeroVenue
    ? stadiums.find((s) => s.code?.toUpperCase() === activeHeroVenue.code.toUpperCase())
    : null;

  return (
    <div
      data-testid="smart-stadium-home"
      className="w-full px-4 sm:px-6 lg:px-8 pt-4 pb-10 space-y-6"
    >
      {/* Asymmetric 2-Column Broadcast Hero */}
      <section
        aria-label="StadiumX 3D Stadium Experience"
        className="sx-reveal relative overflow-hidden rounded-3xl border border-white/[0.10] bg-[#101622] p-5 sm:p-8 lg:p-10"
      >
        {/* Ambient drifting floodlight glows */}
        <div
          aria-hidden="true"
          className="sx-float-glow pointer-events-none absolute -top-28 -left-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.20)_0%,transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="sx-float-glow pointer-events-none absolute -bottom-28 right-8 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.16)_0%,transparent_70%)]"
          style={{ animationDelay: '-4s' }}
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
          {/* Left Editorial Broadcast Column */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-1 text-[11px] font-semibold text-[#6EE7B7]">
                  <span className="anim-live-pulse" aria-hidden="true" />
                  Broadcast Ready · {featuredStadiums.length} 3D Venues
                </span>
                <span className="text-xs text-[#94A3B8]">
                  Welcome back, {displayName}
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight text-[#F8FAFC] leading-[1.03]">
                Step inside cricket’s iconic bowls in{' '}
                <span className="bg-gradient-to-r from-[#34D399] via-[#10B981] to-[#F59E0B] bg-clip-text text-transparent">
                  3D
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed max-w-xl">
                Orbit full-scale stadiums, compare estimated sightlines from individual seats, track match schedules, and follow indoor routes straight to your gate.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() =>
                    openStadiumIn3D(
                      primaryStadium?.code ?? NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode,
                      primaryStadium?.id ?? null,
                    )
                  }
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                >
                  Explore 3D Stadium
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => setCurrentScreen('events')}
                >
                  Browse Matches
                </Button>
              </div>
            </div>

            {/* Scrolling Live/Upcoming Stadium Ticker Strip */}
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#06080D]/80 py-2.5">
              <div className="flex items-center gap-3 px-3">
                <span className="inline-flex items-center gap-1.5 shrink-0 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#FCD34D]">
                  <Radio className="w-3 h-3" aria-hidden="true" />
                  3D Lineup
                </span>
                <div className="overflow-hidden flex-1 mask-gradient">
                  <div className="sx-ticker-track flex w-max items-center gap-6 whitespace-nowrap">
                    {[...tickerItems, ...tickerItems].map((item, idx) => (
                      <span
                        key={`${item.id}-${idx}`}
                        className="inline-flex items-center gap-2 text-xs text-[#CBD5E1]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                        <span className="font-medium">{item.label}</span>
                        <span className="font-mono text-[10px] text-[#64748B] tabular-nums">
                          {item.meta}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Interactive 5-Stadium Preview Switcher Card */}
          <div className="lg:col-span-5 flex flex-col rounded-2xl border border-white/[0.12] bg-[#151D2E] overflow-hidden shadow-2xl">
            <div className="relative h-48 sm:h-52 overflow-hidden bg-[#06080D]">
              <img
                src={activeHighlight.image}
                alt={activeHeroVenue ? `${activeHeroVenue.officialName} stadium view` : 'Cricket stadium preview'}
                className="h-full w-full object-cover opacity-75 transition-transform duration-500 hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#151D2E] via-[#151D2E]/35 to-transparent"
              />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <Badge tone="emerald">3D_READY</Badge>
                <Badge tone="amber">ESTIMATED PREVIEW</Badge>
              </div>
              {activeHeroVenue && (
                <div className="absolute bottom-3 left-4 right-4">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[#6EE7B7]">
                    {activeHeroVenue.code} · {activeHeroVenue.city}
                  </p>
                  <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] leading-tight">
                    {activeHeroVenue.officialName}
                  </h2>
                </div>
              )}
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {activeHighlight.tagline}
                </p>

                {/* Switcher pills for the 5 3D stadiums */}
                <div
                  role="tablist"
                  aria-label="Featured 3D Stadiums"
                  className="flex flex-wrap gap-1.5"
                >
                  {featuredStadiums.map((venue) => {
                    const isSelected = activeHeroVenue?.id === venue.id;
                    return (
                      <button
                        key={venue.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActiveHeroVenueId(venue.id)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all duration-150 cursor-pointer',
                          isSelected
                            ? 'bg-[#10B981] text-[#04130D] border-[#34D399]/60 font-semibold'
                            : 'bg-[#101622] text-[#94A3B8] border-white/[0.08] hover:text-[#F8FAFC] hover:border-[#10B981]/40',
                        )}
                      >
                        {venue.city}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeHeroVenue && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
                  <div className="text-[11px] text-[#94A3B8]">
                    <span className="block font-mono text-[10px] uppercase text-[#64748B]">
                      Est. Capacity
                    </span>
                    <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                      {activeHeroVenue.capacity.value
                        ? activeHeroVenue.capacity.value.toLocaleString('en-US')
                        : '—'}
                    </span>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      openStadiumIn3D(
                        activeHeroVenue.code,
                        activeMatchedBackend?.id ?? null,
                      )
                    }
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Launch 3D Bowl
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bento Grid: 3D Explorer Spotlight + Matchday Quick Cards + Gate/Pass Status */}
      <section aria-label="Matchday Bento" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
        {/* Large 3D Explorer Spotlight */}
        <button
          type="button"
          onClick={() =>
            openStadiumIn3D(
              primaryStadium?.code ?? NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode,
              primaryStadium?.id ?? null,
            )
          }
          className="anim-fade-up anim-stagger-1 lg:col-span-6 group text-left rounded-3xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
        >
          <Card
            interactive
            padding="none"
            className="h-full overflow-hidden flex flex-col justify-between relative min-h-[210px]"
          >
            <img
              src="/assets/stadium-bowl-aerial.jpg"
              alt="Aerial view of cricket stadium seating bowl"
              className="absolute inset-0 h-full w-full object-cover opacity-25 transition-transform duration-500 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#101622] via-[#101622]/75 to-transparent"
            />
            <div className="relative z-10 p-6 flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/18 border border-[#10B981]/35 text-[#6EE7B7]">
                <Box className="w-5 h-5" aria-hidden="true" />
              </span>
              <Badge tone="emerald">5 ready · 43 catalogued</Badge>
            </div>
            <div className="relative z-10 p-6 pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">3D Stadium Atlas</h2>
                <p className="mt-1 text-xs text-[#CBD5E1] max-w-md leading-relaxed">
                  Switch across Narendra Modi, Eden Gardens, Wankhede, Chinnaswamy &amp; HPCA with interactive seat sightlines.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6EE7B7] shrink-0">
                <span>Open Atlas</span>
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </span>
            </div>
          </Card>
        </button>

        {/* Matches Quick Card */}
        <button
          type="button"
          onClick={() => setCurrentScreen('events')}
          className="anim-fade-up anim-stagger-2 lg:col-span-3 group text-left rounded-3xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
        >
          <Card interactive padding="md" className="h-full flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#FCD34D]">
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                </span>
                <Badge tone="amber">Fixtures</Badge>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#F8FAFC]">Matches</h2>
                <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
                  Filter upcoming and live fixtures and jump straight into each venue’s 3D bowl.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FCD34D]">
              <span>View Schedule</span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </Card>
        </button>

        {/* My Tickets Quick Card */}
        <button
          type="button"
          onClick={() => setCurrentScreen('tickets')}
          className="anim-fade-up anim-stagger-3 lg:col-span-3 group text-left rounded-3xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
        >
          <Card interactive padding="md" className="h-full flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#6EE7B7]">
                  <TicketIcon className="w-4 h-4" aria-hidden="true" />
                </span>
                <Badge tone="neutral">QR Wallet</Badge>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#F8FAFC]">My Tickets</h2>
                <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
                  Open perforated match passes, scan-ready QR codes, and one-tap gate wayfinding.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6EE7B7]">
              <span>Open Wallet</span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </Card>
        </button>

        {/* Gate / Pass Status & Quick 5-Stadium Index Row */}
        <Card
          padding="md"
          className="anim-fade-up anim-stagger-4 md:col-span-2 lg:col-span-12 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#101622]"
        >
          <div className="flex items-start sm:items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#151D2E] border border-white/[0.10] text-[#10B981]">
              <Compass className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">Gate &amp; Pass Wayfinding</h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <span
                    className={`w-2 h-2 rounded-full ${stadiumsQuery.error ? 'bg-[#F59E0B]' : 'bg-[#10B981]'}`}
                    aria-hidden="true"
                  />
                  {statusLine}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] mt-0.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" aria-hidden="true" />
                Step-free accessible routes and indoor turn-by-turn directions when verified graph data is available.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('nav')}
              leftIcon={<MapPin className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />}
            >
              Find My Gate
            </Button>
          </div>
        </Card>
      </section>

      {/* Honest Disclaimer Line */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs text-[#64748B]">
        <span className="text-[#94A3B8]">
          All 5 featured venues accessible directly from Explore 3D.
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#FCD34D]">
          <Info className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
          <span>Estimated 3D model / seat preview — NOT official bookable inventory.</span>
        </span>
      </div>
    </div>
  );
}
