import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Cpu,
  Flame,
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
import { usePageScrollProgressVar } from '../../hooks/useScrollAnimation';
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
  const shellRef = useRef<HTMLDivElement>(null);

  usePageScrollProgressVar(shellRef);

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
    <div className="flex h-full flex-col border-r border-[#ededed] bg-white">
      <div className="flex items-center justify-between border-b border-[#ededed] px-4 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fa5d19] text-white shadow-xs">
            <Flame className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <span className="block text-sm font-semibold leading-none tracking-tight text-[#262626]">
              ResQnect
            </span>
            <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#666666]">
              Relief Command
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg border border-transparent p-1.5 text-[#262626] transition-colors hover:border-[#e6e6e6] hover:bg-[#f9f9f9] lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="border-b border-[#ededed] bg-[#fbfbfb] px-4 py-2.5 text-[11px] leading-tight text-[#262626]">
        <span className="block font-medium text-[#262626]">{dateLabel}</span>
        <span className="font-mono text-[11px] text-[#666666] tabular-nums">{timeLabel}</span>
      </div>

      <nav className="flex-1 overflow-y-auto divide-y divide-[#ededed]" aria-label="Primary navigation">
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
                `group flex items-center justify-between gap-2.5 border-l-2 px-4 py-3 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-l-[#fa5d19] bg-[#fa5d19]/[0.08] text-[#fa5d19]'
                    : 'border-l-transparent bg-white text-[#262626] hover:bg-[#f9f9f9]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-2.5 truncate">
                    <span
                      className={`font-mono text-[10px] ${
                        isActive ? 'text-[#fa5d19]' : 'text-[#666666]'
                      }`}
                    >
                      {item.code}
                    </span>
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {badge !== null && (
                      <span className="rounded-full bg-[#eb3424] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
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

      <div className="space-y-2.5 border-t border-[#ededed] bg-[#fbfbfb] p-3.5">
        {(isDemoMode || !isLiveMode) && (
          <div>
            <label
              htmlFor="preview-persona-switch"
              className="mb-1 block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#666666]"
            >
              Switch Persona
            </label>
            <select
              id="preview-persona-switch"
              value={
                DEMO_PERSONAS.find(
                  (p) =>
                    p.profile.id === profile?.id ||
                    (p.profile.role === profile?.role &&
                      p.profile.ngo_id === profile?.ngo_id &&
                      p.profile.village_id === profile?.village_id),
                )?.email ?? 'gov@resqnect.demo'
              }
              onChange={(e) => void signInPersona(e.target.value)}
              className="w-full rounded-lg border border-[#e6e6e6] bg-white px-2.5 py-1.5 text-xs text-[#262626] focus:border-[#fa5d19] focus:outline-none"
            >
              {DEMO_PERSONAS.map((p) => (
                <option key={p.email} value={p.email}>
                  {p.profile.full_name} ({p.profile.role})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="rounded-xl border border-[#e6e6e6] bg-white p-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#fa5d19]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#262626]">{profile?.full_name}</p>
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.06em] text-[#666666]">
                {ROLE_LABELS[profile?.role ?? ''] ?? profile?.role}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => signOut()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#e6e6e6] bg-white px-3 py-2 text-xs font-medium text-[#262626] transition-colors hover:border-[#262626] hover:bg-[#262626] hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div ref={shellRef} className="min-h-screen bg-[#f9f9f9] text-[#262626] lg:pl-64">
      {/* Top scroll progress hairline */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 z-50 h-[2px] w-full origin-left bg-[#fa5d19]"
        style={{ transform: 'scaleX(var(--page-p, 0))' }}
      />

      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#262626]/35 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 border-b border-[#ededed] bg-[#f9f9f9]/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg border border-[#e6e6e6] bg-white p-1.5 text-[#262626] hover:bg-[#f9f9f9] lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex items-baseline gap-2.5">
                <span className="rounded border border-[#e6e6e6] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#fa5d19]">
                  {currentNav.code}
                </span>
                <h1 className="text-lg font-semibold tracking-tight text-[#262626] sm:text-xl">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex items-center rounded-lg border border-[#e6e6e6] bg-white p-0.5"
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
                      className={`rounded-md px-3 py-1 text-[11px] font-medium uppercase tracking-[0.08em] transition-colors ${
                        active
                          ? 'bg-[#262626] text-white'
                          : 'bg-transparent text-[#666666] hover:text-[#262626]'
                      }`}
                    >
                      {res.id}
                    </button>
                  );
                })}
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
                  realtimeStatus === 'error'
                    ? 'border-[#eb3424]/30 bg-[#eb3424]/10 text-[#eb3424]'
                    : realtimeStatus === 'connecting' || realtimeStatus === 'reconnecting'
                      ? 'border-[#ecb730]/40 bg-[#ecb730]/15 text-[#262626]'
                      : 'border-[#42c366]/35 bg-[#42c366]/10 text-[#262626]'
                }`}
              >
                <Radio className="h-3 w-3 text-[#fa5d19]" aria-hidden="true" />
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
                className="rounded-lg border border-[#e6e6e6] bg-white p-1.5 text-[#262626] transition-colors hover:border-[#fa5d19]/40 hover:text-[#fa5d19]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {profile?.role === 'government' && isDemoMode && (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#eb3424]/35 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#eb3424] transition-colors hover:bg-[#eb3424] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Demo
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 bg-[#f9f9f9] p-4 sm:p-6">{children}</main>
      </div>

      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#262626]/30 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e6e6e6] bg-white p-6 shadow-2xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#eb3424]">
              System Reset
            </p>
            <h2
              id="reset-dialog-title"
              className="mt-1 text-xl font-semibold tracking-tight text-[#262626]"
            >
              Reset demo dataset?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#666666]">
              This clears all shipments, transfers, and audit logs, and restores the 5 villages and
              3 NGOs to the initial 55% fulfillment state.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                disabled={resetting}
                className="rounded-lg border border-[#e6e6e6] bg-white px-4 py-2 text-xs font-medium text-[#262626] hover:bg-[#f9f9f9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="rounded-lg bg-[#eb3424] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c92618] disabled:opacity-60"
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
