import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Cpu,
  Home,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useReliefData } from '../../hooks/useReliefData';
import { useLiveClock } from '../../hooks/useLiveClock';
import { DEMO_PERSONAS } from '../../lib/demoStore';
import { isDemoMode } from '../../lib/supabase';
import { ToastContainer } from '../ui/ToastContainer';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', code: '01', icon: LayoutDashboard },
  { to: '/map', label: 'Disaster Map', code: '02', icon: MapIcon },
  { to: '/villages', label: 'Village Management', code: '03', icon: Home },
  { to: '/ngo', label: 'NGO Portal', code: '04', icon: Building2 },
  { to: '/allocate', label: 'Smart Allocation', code: '05', icon: Cpu },
  { to: '/shipments', label: 'Shipment Tracking', code: '06', icon: Truck },
  { to: '/analytics', label: 'Analytics', code: '07', icon: BarChart3 },
  { to: '/alerts', label: 'Alerts & Audit', code: '08', icon: AlertTriangle },
];

const ROLE_LABELS: Record<string, string> = {
  government: 'Government Control',
  ngo: 'NGO Operator',
  village_rep: 'Village Representative',
};

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, isLiveMode, signOut, signInPersona } = useAuth();
  const {
    resources,
    selectedResource,
    setSelectedResource,
    realtimeStatus,
    refresh,
    resetDemo,
    pushToast,
    kpis,
  } = useReliefData();

  const { dateLabel, timeLabel } = useLiveClock();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const currentNav = NAV_ITEMS.find((item) => item.to === location.pathname) ?? NAV_ITEMS[0];

  async function handleResetDemo() {
    setResetting(true);
    try {
      await resetDemo();
      setConfirmResetOpen(false);
      pushToast({
        tone: 'success',
        title: 'Demo dataset restored',
        description: 'All shipments, transfers, and balances are back to the initial scenario.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Demo reset failed',
        description: err instanceof Error ? err.message : 'Unable to reset demo state.',
      });
    } finally {
      setResetting(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-[#1C231A]/20 bg-white">
      <div className="flex items-center justify-between border-b border-[#1C231A]/20 px-4 py-3.5">
        <div>
          <span className="block font-display text-2xl font-semibold leading-none tracking-[0.04em] text-[#1C231A]">
            RESQNECT
          </span>
          <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.14em] text-[#5C635A]">
            Relief Command
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="border border-transparent p-1.5 text-[#1C231A] transition-colors hover:border-[#1C231A]/20 hover:bg-[#EBECDA] lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="border-b border-[#1C231A]/15 bg-[#EBECDA]/45 px-4 py-2 text-[11px] leading-tight text-[#1C231A]">
        <span className="block font-medium">{dateLabel}</span>
        <span className="font-mono text-[11px] text-[#5C635A] tabular-nums">{timeLabel}</span>
      </div>

      <nav className="flex-1 overflow-y-auto divide-y divide-[#1C231A]/10" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const badge =
            item.to === '/alerts' && kpis.criticalVillages > 0 ? kpis.criticalVillages : null;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                `group flex items-center justify-between gap-2.5 px-4 py-3 text-xs font-medium uppercase tracking-[0.09em] transition-colors ${
                  isActive
                    ? 'bg-[#AEE76E] text-[#1C231A]'
                    : 'bg-white text-[#1C231A] hover:bg-[#EBECDA]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-2.5 truncate">
                    <span className="font-mono text-[10px] text-[#5C635A]">{item.code}</span>
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {badge !== null && (
                      <span className="bg-[#EF2D11] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                        {badge}
                      </span>
                    )}
                    {isActive && <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-2.5 border-t border-[#1C231A]/20 p-3.5">
        {!isLiveMode && (
          <div>
            <label
              htmlFor="preview-persona-switch"
              className="mb-1 block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]"
            >
              Switch Persona
            </label>
            <select
              id="preview-persona-switch"
              value={
                DEMO_PERSONAS.find((p) => p.profile.id === profile?.id)?.email ??
                'gov@resqnect.demo'
              }
              onChange={(e) => void signInPersona(e.target.value)}
              className="w-full border border-[#1C231A]/30 bg-white px-2.5 py-1.5 text-xs text-[#1C231A] focus:border-[#1C231A] focus:outline-none"
            >
              {DEMO_PERSONAS.map((p) => (
                <option key={p.email} value={p.email}>
                  {p.profile.full_name} ({p.profile.role})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="border border-[#1C231A]/15 bg-[#EBECDA] p-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#1C231A]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#1C231A]">{profile?.full_name}</p>
              <p className="truncate text-[10px] uppercase tracking-[0.08em] text-[#5C635A]">
                {ROLE_LABELS[profile?.role ?? ''] ?? profile?.role}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => signOut()}
          className="flex w-full items-center justify-center gap-2 border border-[#1C231A] bg-white px-3 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#1C231A] lg:pl-64">
      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#1C231A]/35"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 border-b border-[#1C231A]/20 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="border border-[#1C231A]/30 p-1.5 text-[#1C231A] hover:bg-[#EBECDA] lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[11px] text-[#5C635A]">{currentNav.code}</span>
                <h1 className="font-display text-2xl font-medium uppercase leading-none tracking-tight text-[#141310]">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex items-center border border-[#1C231A]"
                role="group"
                aria-label="Resource filter"
              >
                {resources.map((res) => {
                  const active = selectedResource === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => setSelectedResource(res.id)}
                      className={`px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${
                        active
                          ? 'bg-[#1C231A] text-white'
                          : 'bg-white text-[#1C231A] hover:bg-[#EBECDA]'
                      }`}
                    >
                      {res.id}
                    </button>
                  );
                })}
              </div>

              <span
                className={`inline-flex items-center gap-1.5 border border-[#1C231A]/25 px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] ${
                  realtimeStatus === 'error'
                    ? 'bg-[#EF2D11] text-white'
                    : realtimeStatus === 'connecting' || realtimeStatus === 'reconnecting'
                      ? 'bg-[#F7B519] text-[#1C231A]'
                      : 'bg-[#AEE76E] text-[#1C231A]'
                }`}
              >
                <Radio className="h-3 w-3" aria-hidden="true" />
                {realtimeStatus === 'local'
                  ? 'Local Demo'
                  : realtimeStatus === 'connected'
                    ? 'Live Sync'
                    : realtimeStatus === 'error'
                      ? 'Sync Error'
                      : 'Syncing…'}
              </span>

              <button
                type="button"
                onClick={() => refresh()}
                aria-label="Refresh relief data"
                className="border border-[#1C231A]/30 bg-white p-1.5 text-[#1C231A] transition-colors hover:border-[#1C231A] hover:bg-[#EBECDA]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {profile?.role === 'government' && isDemoMode && (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1.5 border border-[#EF2D11] bg-white px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[#EF2D11] transition-colors hover:bg-[#EF2D11] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Demo
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 bg-white p-4 sm:p-6">{children}</main>
      </div>

      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C231A]/25 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md border border-[#1C231A] bg-white p-6 shadow-[0_30px_90px_rgba(28,35,26,0.16)]">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#EF2D11]">
              System Reset
            </p>
            <h2
              id="reset-dialog-title"
              className="mt-1 font-display text-2xl font-medium uppercase leading-none text-[#141310]"
            >
              Reset demo dataset?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5C635A]">
              This clears all shipments, transfers, and audit logs, and restores the 5 villages and
              3 NGOs to the initial 55% fulfillment state.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                disabled={resetting}
                className="border border-[#1C231A]/30 bg-white px-4 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A] hover:bg-[#EBECDA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="bg-[#EF2D11] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#1C231A] disabled:opacity-60"
              >
                {resetting ? 'Resetting…' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}
