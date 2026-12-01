import { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import {
  Bell,
  Settings,
  LayoutDashboard,
  Radio,
  Users,
  CreditCard,
  ShieldAlert,
  AlertOctagon,
  HelpCircle,
  LogOut,
  QrCode,
  Calendar,
  Ticket as TicketIcon
} from 'lucide-react';
import GlobalAlert from './GlobalAlert';

interface LayoutProps {
  children: ReactNode;
  onLogout?: () => void;
}

export default function Layout({ children, onLogout }: LayoutProps) {
  const { currentScreen, setCurrentScreen, user, activeRole, toasts, removeToast, triggerSimulatedAlert } = useAppStore();

  if (currentScreen === 'home') {
    return <>{children}</>;
  }

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden relative">
      {/* Global Security Alert System Overlay */}
      <GlobalAlert />

      {/* Toast Notification Overlay */}
      <div className="fixed top-20 right-6 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            onClick={() => removeToast(toast.id)}
            className={`p-4 rounded-2xl border backdrop-blur-xl shadow-2xl pointer-events-auto cursor-pointer animate-in slide-in-from-right duration-300 ${
              toast.type === 'error'
                ? 'bg-red-950/80 border-red-500/50 text-red-400'
                : toast.type === 'success'
                ? 'bg-cyan-950/80 border-cyan-400/50 text-cyan-400'
                : 'bg-zinc-900/90 border-white/10 text-white'
            }`}
          >
            <h4 className="font-mono font-bold text-xs uppercase tracking-wider">{toast.title}</h4>
            <p className="text-xs font-body text-zinc-300 mt-1">{toast.message}</p>
          </div>
        ))}
      </div>

      {/* Top Navbar */}
      <header className="fixed top-0 left-0 w-full z-50 flex justify-between items-center px-8 py-4 bg-zinc-950/70 backdrop-blur-xl shadow-[0_4px_20px_rgba(0,210,255,0.1)] border-b border-white/5 md:pl-72">
        <div className="flex items-center gap-6 md:gap-12 pl-4 md:pl-0">
          <div 
            className="text-2xl font-black tracking-tighter text-white drop-shadow-[0_0_8px_rgba(0,210,255,0.5)] md:hidden cursor-pointer flex items-center gap-2"
            onClick={() => setCurrentScreen('home')}
          >
            <ShieldAlert className="w-6 h-6 text-cyan-400" />
            STADIUMX
          </div>
          <nav className="hidden lg:flex gap-6 font-['Inter'] tracking-tight font-bold uppercase text-xs">
            <button
              onClick={() => setCurrentScreen('events')}
              className={cn("hover:text-white transition-colors relative pb-1", currentScreen === 'events' || currentScreen === 'booking' ? "text-cyan-400 border-b-2 border-cyan-400" : "text-zinc-400")}
            >
              Events
            </button>
            <button
              onClick={() => setCurrentScreen('map')}
              className={cn("hover:text-white transition-colors relative pb-1", currentScreen === 'map' ? "text-cyan-400 border-b-2 border-cyan-400" : "text-zinc-400")}
            >
              Venues
            </button>
            <button
              onClick={() => setCurrentScreen('canteen')}
              className={cn("hover:text-white transition-colors relative pb-1", currentScreen === 'canteen' ? "text-cyan-400 border-b-2 border-cyan-400" : "text-zinc-400")}
            >
              Digital Canteen
            </button>
            <button
              onClick={() => setCurrentScreen('tickets')}
              className={cn("hover:text-white transition-colors relative pb-1", currentScreen === 'tickets' ? "text-cyan-400 border-b-2 border-cyan-400" : "text-zinc-400")}
            >
              My Tickets
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex gap-4 text-zinc-400 items-center">
            <button onClick={() => setCurrentScreen('live')} className="hover:text-cyan-400 transition-colors relative">
              <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
              <Bell className="w-5 h-5" />
            </button>
            {(activeRole === 'admin' || activeRole === 'staff') && (
              <button
                type="button"
                onClick={() => triggerSimulatedAlert()}
                title="Trigger Simulated Security Alert Demo"
                aria-label="Trigger Simulated Security Alert Demo"
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors font-mono text-[10px] uppercase tracking-wider"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                Demo Alert
              </button>
            )}
            <button onClick={() => setCurrentScreen('zenith')} className="hover:text-cyan-400 transition-colors hidden md:block">
              <Settings className="w-5 h-5" />
            </button>
          </div>
          <div className="flex flex-row items-center gap-4 pl-6 border-l border-white/10">
            <div className="hidden sm:flex flex-col items-end">
               <span className="text-xs font-bold text-white uppercase tracking-wider">{user?.displayName || 'USER 01'}</span>
               <span className="text-[10px] text-cyan-400 uppercase tracking-widest font-mono font-bold">
                 ROLE: {activeRole.toUpperCase()}
               </span>
            </div>
          </div>
        </div>
      </header>

      {/* SideNavBar with Role-Based Controls */}
      <aside className="hidden md:flex fixed left-0 top-0 h-screen flex-col pt-20 pb-8 bg-zinc-900/90 backdrop-blur-2xl w-64 border-r border-white/5 shadow-[10px_0_30px_rgba(0,0,0,0.5)] z-40">
        <div className="px-6 py-6 flex flex-col gap-2">
            <div 
              className="text-cyan-400 font-black text-2xl tracking-tighter cursor-pointer flex items-center gap-2 drop-shadow-[0_0_8px_rgba(0,210,255,0.5)]"
              onClick={() => setCurrentScreen('home')}
            >
              <ShieldAlert className="w-6 h-6" />
              STADIUMX
            </div>
            <div className="text-[10px] text-zinc-500 font-mono font-bold tracking-widest uppercase ml-8">CORE ENGINE</div>
        </div>
        
        <nav className="flex-1 flex flex-col mt-4 font-['Inter'] text-xs font-semibold tracking-widest uppercase">
          {/* Admin & High Privilege Options */}
          {(activeRole === 'admin' || activeRole === 'staff') && (
            <button
              onClick={() => setCurrentScreen('zenith')}
              className={cn(
                "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
                currentScreen === 'zenith' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
              )}
            >
              <LayoutDashboard className="w-5 h-5" />
              Command Center
            </button>
          )}

          <button
            onClick={() => setCurrentScreen('events')}
            className={cn(
              "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
              currentScreen === 'events' || currentScreen === 'booking' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
            )}
          >
            <Calendar className="w-5 h-5" />
            Events & Seats
          </button>

          {/* Staff Gate Entry Scanner */}
          {(activeRole === 'staff' || activeRole === 'admin') && (
            <button
              onClick={() => setCurrentScreen('scan')}
              className={cn(
                "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
                currentScreen === 'scan' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
              )}
            >
              <QrCode className="w-5 h-5" />
              Gate Scanner
            </button>
          )}

          <button
            onClick={() => setCurrentScreen('tickets')}
            className={cn(
              "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
              currentScreen === 'tickets' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
            )}
          >
            <TicketIcon className="w-5 h-5" />
            My Tickets
          </button>
          
          <button
            onClick={() => setCurrentScreen('map')} 
            className={cn(
              "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
              currentScreen === 'map' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
            )}
          >
            <Radio className="w-5 h-5" />
            Venue Health
          </button>

          <button
            onClick={() => setCurrentScreen('canteen')}
            className={cn(
              "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
              currentScreen === 'canteen' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
            )}
          >
            <CreditCard className="w-5 h-5" />
            Digital Canteen
          </button>
          
          <button
            onClick={() => setCurrentScreen('live')}
            className={cn(
              "px-6 py-4 flex items-center gap-4 transition-all duration-300 group",
              currentScreen === 'live' ? "bg-cyan-500/10 text-cyan-400 border-r-4 border-cyan-400" : "text-zinc-400 hover:text-white"
            )}
          >
            <ShieldAlert className="w-5 h-5" />
            Telemetry
          </button>
        </nav>
        
        <div className="px-6 mt-auto flex flex-col gap-3">
          <button 
            onClick={onLogout}
            className="w-full py-3 rounded-xl border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center gap-3 font-mono text-xs uppercase"
          >
            <LogOut className="w-4 h-4" /> Log Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-0 md:ml-64 h-full relative overflow-y-auto overflow-x-hidden pt-[72px]">
        {children}
      </main>
    </div>
  );
}
