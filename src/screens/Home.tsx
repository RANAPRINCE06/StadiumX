import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Building2,
  Calendar,
  Compass,
  CreditCard,
  Globe2,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  QrCode,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ticket as TicketIcon,
  UserCircle2,
  Users,
} from 'lucide-react';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { StadiumDto } from '@/shared/types/venue';

interface HomeProps {
  setCurrentScreen: (screen: string) => void;
}

interface ExperienceCardConfig {
  id: string;
  screen: string;
  title: string;
  subtitle: string;
  category: 'Discover' | 'Matchday' | 'Operations';
  icon: typeof Compass;
  accent: string;
  badge: string;
}

const PUBLIC_EXPERIENCE_CARDS: readonly ExperienceCardConfig[] = [
  {
    id: 'venues',
    screen: 'venues',
    title: 'Venue Explorer & 3D Twin',
    subtitle: 'Inspect verified stadium levels, gates, stands, facilities, CRS frames, and published 3D assets.',
    category: 'Discover',
    icon: Building2,
    accent: 'text-cyan-300 border-cyan-400/30 bg-cyan-500/10',
    badge: '2D + 3D',
  },
  {
    id: 'nav',
    screen: 'nav',
    title: 'Indoor Wayfinding',
    subtitle: 'Shortest-path routing between gates, concourses, staircases, and step-free accessible paths.',
    category: 'Discover',
    icon: Compass,
    accent: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
    badge: 'A* Graph',
  },
  {
    id: 'map',
    screen: 'map',
    title: 'Global Venue Directory',
    subtitle: 'Explore global cricket & arena venues with direct contextual launch into Explorer and Navigation.',
    category: 'Discover',
    icon: Globe2,
    accent: 'text-sky-300 border-sky-400/30 bg-sky-500/10',
    badge: 'Directory',
  },
  {
    id: 'events',
    screen: 'events',
    title: 'Match Catalog & Seat Map',
    subtitle: 'Browse scheduled fixtures and select seats across interactive stadium stand tiers.',
    category: 'Matchday',
    icon: Calendar,
    accent: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
    badge: 'Booking',
  },
  {
    id: 'tickets',
    screen: 'tickets',
    title: 'My Tickets & QR Pass',
    subtitle: 'Access issued entry passes, gate verification codes, and quick launch to your seat stand.',
    category: 'Matchday',
    icon: TicketIcon,
    accent: 'text-cyan-300 border-cyan-400/30 bg-cyan-500/10',
    badge: 'QR Entry',
  },
  {
    id: 'canteen',
    screen: 'canteen',
    title: 'Digital Canteen',
    subtitle: 'Order stadium refreshments ahead of the innings break and track fulfillment state.',
    category: 'Matchday',
    icon: CreditCard,
    accent: 'text-violet-300 border-violet-400/30 bg-violet-500/10',
    badge: 'Orders',
  },
  {
    id: 'live',
    screen: 'live',
    title: 'Telemetry & Alerts',
    subtitle: 'Monitor active Firestore security alerts and stadium alert subscription feeds.',
    category: 'Matchday',
    icon: Radio,
    accent: 'text-rose-300 border-rose-400/30 bg-rose-500/10',
    badge: 'Alerts',
  },
  {
    id: 'support',
    screen: 'support',
    title: 'Support & Engineering',
    subtitle: 'Reach stadium support operators or file technical venue issues.',
    category: 'Matchday',
    icon: LifeBuoy,
    accent: 'text-zinc-300 border-white/15 bg-white/5',
    badge: 'Desk',
  },
  {
    id: 'profile',
    screen: 'profile',
    title: 'Profile & Session',
    subtitle: 'Inspect Firebase identity, Spring Boot /users/me synchronization status, and session security.',
    category: 'Matchday',
    icon: UserCircle2,
    accent: 'text-cyan-300 border-cyan-400/30 bg-cyan-500/10',
    badge: 'Identity',
  },
];

const OPERATOR_EXPERIENCE_CARDS: readonly ExperienceCardConfig[] = [
  {
    id: 'model-governance',
    screen: 'model-governance',
    title: '3D Model Governance',
    subtitle: 'Register drafts, upload binary GLB/GLTF assets, inspect SHA-256 integrity, verify, and publish.',
    category: 'Operations',
    icon: Box,
    accent: 'text-cyan-300 border-cyan-400/35 bg-cyan-500/15',
    badge: 'RBAC',
  },
  {
    id: 'zenith',
    screen: 'zenith',
    title: 'Staff Command Center',
    subtitle: 'High-priority venue operations console for orders, alerts, and command directives.',
    category: 'Operations',
    icon: LayoutDashboard,
    accent: 'text-amber-300 border-amber-400/35 bg-amber-500/15',
    badge: 'Operations',
  },
  {
    id: 'scan',
    screen: 'scan',
    title: 'Gate QR Scanner',
    subtitle: 'Validate supporter QR passes cleanly at stadium turnstiles and entry points.',
    category: 'Operations',
    icon: QrCode,
    accent: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/15',
    badge: 'Gate Staff',
  },
];

function selectFeaturedStadium(
  stadiums: readonly StadiumDto[],
  selectedId: string | null,
): StadiumDto | null {
  if (stadiums.length === 0) return null;
  if (selectedId) {
    const match = stadiums.find((s) => s.id === selectedId);
    if (match) return match;
  }
  return (
    stadiums.find((s) => s.code?.toUpperCase() === 'NMS-AHM') ?? stadiums[0]
  );
}

export default function Home({ setCurrentScreen }: HomeProps) {
  const user = useAppStore((state) => state.user);
  const activeRole = useAppStore((state) => state.activeRole);
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setVenueExplorerContext = useAppStore(
    (state) => state.setVenueExplorerContext,
  );
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const filteredStadiums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stadiums;
    return stadiums.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.country.toLowerCase().includes(q),
    );
  }, [stadiums, searchQuery]);

  const featuredStadium = useMemo(
    () =>
      selectFeaturedStadium(
        filteredStadiums.length > 0 ? filteredStadiums : stadiums,
        selectedStadiumId,
      ),
    [filteredStadiums, stadiums, selectedStadiumId],
  );

  const publishedModelQuery = usePublishedDigitalTwinManifest(
    featuredStadium?.id ?? null,
  );

  const isVerifiedOperator =
    backendSyncStatus === 'authenticated' &&
    (backendRole === 'STAFF' || backendRole === 'COMMAND_ADMIN');
  const showOperatorSection =
    isVerifiedOperator ||
    (backendSyncStatus !== 'authenticated' &&
      (activeRole === 'staff' || activeRole === 'admin'));

  const handleOpenVenueExplorer = (stadium: StadiumDto | null) => {
    if (stadium) {
      setVenueExplorerContext({
        stadiumId: stadium.id,
        stadiumCode: stadium.code,
        sourceScreen: 'direct',
      });
    }
    setCurrentScreen('venues');
  };

  const handleOpenIndoorNavigation = (stadium: StadiumDto | null) => {
    if (stadium) {
      setNavigationContext({
        stadiumId: stadium.id,
        stadiumCode: stadium.code,
        includeUnverified: false,
        sourceScreen: 'direct',
      });
    }
    setCurrentScreen('nav');
  };

  return (
    <div
      data-testid="smart-stadium-home"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-8 relative z-10"
    >
      {/* Hero Banner & Featured Venue Spotlight */}
      <section
        aria-label="Smart Stadium Command Overview"
        className="sx-surface rounded-3xl p-6 sm:p-8 lg:p-10 relative overflow-hidden"
      >
        {/* Architectural Pitch Geometry Backdrop (Visual decoration only) */}
        <svg
          viewBox="0 0 600 400"
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-12 w-[420px] sm:w-[520px] opacity-[0.14] text-cyan-400"
        >
          <ellipse
            cx="300"
            cy="200"
            rx="240"
            ry="150"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <ellipse
            cx="300"
            cy="200"
            rx="165"
            ry="96"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <rect
            x="278"
            y="148"
            width="44"
            height="104"
            rx="4"
            fill="none"
            stroke="#34d399"
            strokeWidth="1.5"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Left Hero Column */}
          <div className="xl:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Cricket-First Smart Stadium Ecosystem
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                {backendSyncStatus === 'authenticated' && backendRole
                  ? `Verified Backend Role: ${backendRole}`
                  : backendSyncStatus === 'loading'
                    ? 'Syncing Backend Identity...'
                    : 'Backend Auth Pending'}
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-headline font-black tracking-tight text-white leading-[1.02]">
                STADIUM<span className="text-cyan-400">X</span>{' '}
                <span className="block text-xl sm:text-2xl lg:text-3xl font-bold text-zinc-300 mt-2 tracking-normal">
                  Welcome back, {user?.displayName || 'Supporter'}
                </span>
              </h1>
              <p className="text-sm sm:text-base text-zinc-400 max-w-2xl leading-relaxed">
                Navigate verified venue levels, explore published 2D/3D Digital Twin architecture, book matchday seats, and manage stadium operations with strict geospatial provenance.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleOpenVenueExplorer(featuredStadium)}
                className="inline-flex items-center gap-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-headline font-black text-xs sm:text-sm uppercase tracking-wider px-5 py-3 transition-all shadow-[0_0_24px_rgba(0,210,255,0.28)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <Building2 className="w-4 h-4" aria-hidden="true" />
                <span>Open Venue Explorer</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => handleOpenIndoorNavigation(featuredStadium)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-mono text-xs uppercase tracking-wider px-4 py-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Compass className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>Indoor Wayfinding</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentScreen('map')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/40 hover:bg-white/10 text-zinc-200 font-mono text-xs uppercase tracking-wider px-4 py-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Globe2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                <span>Global Map</span>
              </button>
            </div>
          </div>

          {/* Right Column: Real Backend Featured Venue Card */}
          <div className="xl:col-span-5">
            <div
              data-testid="home-featured-stadium-card"
              className="rounded-2xl border border-white/10 bg-black/50 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                  Registered Backend Venue Spotlight
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  {stadiumsQuery.isLoading
                    ? 'Loading...'
                    : `${stadiums.length} Stadium${stadiums.length === 1 ? '' : 's'}`}
                </span>
              </div>

              {stadiumsQuery.isLoading ? (
                <div className="space-y-2.5 animate-pulse py-3">
                  <div className="h-5 w-2/3 rounded bg-white/10" />
                  <div className="h-3.5 w-1/2 rounded bg-white/5" />
                  <div className="h-16 w-full rounded-xl bg-white/5" />
                </div>
              ) : stadiumsQuery.error ? (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 space-y-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-amber-200">
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Backend Stadium Catalog Unavailable</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Could not reach Spring Boot stadium endpoints right now. Local ticketing, digital canteen, and authentication features remain accessible, and no fake venue counts are substituted.
                  </p>
                </div>
              ) : !featuredStadium ? (
                <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-1.5">
                  <p className="font-mono text-xs font-bold text-white uppercase">
                    No Registered Stadiums Found
                  </p>
                  <p className="text-xs text-zinc-400">
                    No stadium records were returned by `/api/v1/stadiums`.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block rounded bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200 mb-1.5">
                        {featuredStadium.code}
                      </span>
                      <h2 className="font-headline font-black text-xl text-white tracking-tight">
                        {featuredStadium.name}
                      </h2>
                      <p className="font-mono text-xs text-zinc-400 flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                        <span>
                          {featuredStadium.city}
                          {featuredStadium.state ? `, ${featuredStadium.state}` : ''},{' '}
                          {featuredStadium.country}
                        </span>
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 text-xs font-mono">
                    <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                      <dt className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                        <Users className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                        Capacity
                      </dt>
                      <dd className="text-base font-bold text-white mt-0.5">
                        {featuredStadium.totalCapacity
                          ? featuredStadium.totalCapacity.toLocaleString('en-US')
                          : 'Unavailable'}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                      <dt className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                        <Box className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                        3D Digital Twin
                      </dt>
                      <dd className="mt-1">
                        {publishedModelQuery.isLoading ? (
                          <span className="text-[11px] text-zinc-400">Checking...</span>
                        ) : publishedModelQuery.data ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-emerald-300">
                              v{publishedModelQuery.data.modelVersion}
                            </span>
                            <VenueProvenanceBadge
                              status={publishedModelQuery.data.provenanceStatus}
                              compact
                            />
                          </div>
                        ) : (
                          <span className="text-[11px] text-amber-200 font-semibold">
                            Not Yet Published
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>

                  {stadiums.length > 1 && (
                    <div className="pt-1">
                      <label
                        htmlFor="home-spotlight-stadium-select"
                        className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
                      >
                        Switch Spotlight Venue
                      </label>
                      <select
                        id="home-spotlight-stadium-select"
                        value={featuredStadium.id}
                        onChange={(e) => setSelectedStadiumId(e.target.value)}
                        className="w-full rounded-xl bg-black/70 border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                      >
                        {stadiums.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} — {s.name} ({s.city})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Filter & Quick Launcher Strip */}
      <section aria-label="Registered venue directory filter" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-headline font-black text-lg uppercase tracking-tight text-white">
              Platform Capabilities &amp; Modules
            </h2>
            <p className="text-xs font-mono text-zinc-400">
              Launch verified venue tools, matchday ticketing, or role-gated stadium operations
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="home-venue-search" className="sr-only">
              Filter registered venues
            </label>
            <input
              id="home-venue-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleOpenVenueExplorer(featuredStadium);
                }
              }}
              placeholder="Find stadium by code or city..."
              className="w-full rounded-xl bg-black/50 border border-white/15 pl-9 pr-3 py-2 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            />
          </div>
        </div>

        {/* Public & Matchday Experience Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PUBLIC_EXPERIENCE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  if (card.screen === 'venues') {
                    handleOpenVenueExplorer(featuredStadium);
                    return;
                  }
                  if (card.screen === 'nav') {
                    handleOpenIndoorNavigation(featuredStadium);
                    return;
                  }
                  setCurrentScreen(card.screen);
                }}
                className="sx-surface-interactive text-left rounded-2xl p-5 flex flex-col justify-between gap-4 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'w-9 h-9 rounded-xl border flex items-center justify-center',
                        card.accent,
                      )}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                      {card.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-headline font-bold text-sm uppercase tracking-wide text-white group-hover:text-cyan-300 transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                      {card.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-cyan-400">
                  <span>Open {card.category}</span>
                  <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Role-Restricted Operations & Governance Section */}
        {showOperatorSection && (
          <div className="pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-amber-300 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                Operations &amp; 3D Model Governance Console
              </h2>
              <span className="font-mono text-[10px] text-zinc-400">
                Backend RBAC enforcement remains authoritative on protected endpoints
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {OPERATOR_EXPERIENCE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setCurrentScreen(card.screen)}
                    className="sx-surface-interactive text-left rounded-2xl p-5 border-amber-400/20 flex flex-col justify-between gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'w-9 h-9 rounded-xl border flex items-center justify-center',
                            card.accent,
                          )}
                        >
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-200">
                          {card.badge}
                        </span>
                      </div>
                      <h3 className="font-headline font-bold text-sm uppercase tracking-wide text-white group-hover:text-cyan-300 transition-colors">
                        {card.title}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
