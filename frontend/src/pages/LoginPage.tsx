import { useRef, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Flame,
  KeyRound,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLiveClock } from '../hooks/useLiveClock';
import {
  usePageScrollProgressVar,
  useRevealObserver,
  useScrollProgressVar,
} from '../hooks/useScrollAnimation';
import { DEMO_PERSONAS } from '../lib/demoStore';
import { isDemoMode } from '../lib/supabase';
import { ErrorAlert } from '../components/ui/ErrorAlert';
import { ReliefGlobe3D, type GlobeMode } from '../components/three/ReliefGlobe3D';

interface ModePreview {
  id: GlobeMode;
  label: string;
  endpoint: string;
  statusTag: string;
  summary: string;
  jsonSnippet: string;
}

const MODE_PREVIEWS: ModePreview[] = [
  {
    id: 'allocate',
    label: 'Allocate',
    endpoint: 'POST /allocate · CP-SAT Equity Solver',
    statusTag: '[ 200 OK · 42 ms ]',
    summary: 'Two-stage fairness optimization across flood-isolated villages.',
    jsonSnippet: `{
  "solver": "or-tools-cp-sat",
  "fairness_floor": "84.6%",
  "routes": [
    { "from": "NGO Alpha", "to": "Majuli East", "qty": 420, "eta_min": 38 },
    { "from": "NGO Bravo", "to": "Dhemaji North", "qty": 310, "eta_min": 51 }
  ],
  "duplicate_risk": 0
}`,
  },
  {
    id: 'forecast',
    label: 'ML Forecast',
    endpoint: 'POST /ml/predict · ASDMA + Open-Meteo',
    statusTag: '[ UNVERIFIED ML ESTIMATE ]',
    summary: 'Predicts blackout village needs when cell towers go down.',
    jsonSnippet: `{
  "dataset": "CivicDataLab IDEA-FRM 2022",
  "rain_7d_mm": 180.0,
  "predicted_severity": 0.78,
  "road_cutoff_prob": 0.69,
  "predicted_demand": { "food": 640, "water": 1920, "medical": 54 }
}`,
  },
  {
    id: 'redistribute',
    label: 'Redistribute',
    endpoint: 'POST /redistribute · Surplus Transfer',
    statusTag: '[ ZERO-PURCHASE FLOW ]',
    summary: 'Moves verified village surpluses before new procurement delays.',
    jsonSnippet: `{
  "surplus_hub": "Jorhat Central",
  "deficit_target": "Lakhimpur South",
  "transfer_qty": 185,
  "distance_km": 24.4,
  "status": "approved"
}`,
  },
  {
    id: 'verify',
    label: 'Verify',
    endpoint: 'POST /shipments/verify · Atomic RPC Lock',
    statusTag: '[ ATOMIC LOCKED ]',
    summary: 'Locks inventory at reservation and requires rep confirmation.',
    jsonSnippet: `{
  "shipment_id": "SHP-2026-084",
  "lock_state": "atomic_reserved",
  "verified_by": "village_rep",
  "duplicates_prevented": 3
}`,
  },
];

const ENGINE_TABS = [
  {
    id: 'cpsat',
    index: '01',
    title: 'Two-Stage CP-SAT Fairness',
    tag: 'OR-Tools Optimization',
    description:
      'Maximizes the worst-off village coverage floor first, then minimizes transport cost and urgency gaps across accessible roads.',
    metric: '100% deterministic · < 50 ms',
    code: 'model.Maximize(min_coverage_floor) -> minimize(distance_penalty)',
  },
  {
    id: 'atomic',
    index: '02',
    title: 'Atomic Reservation Locks',
    tag: 'PostgreSQL RPC',
    description:
      'Every dispatch runs inside a transactional database RPC so two NGOs can never double-book the same village demand.',
    metric: '0 duplicate shipments',
    code: 'BEGIN; SELECT ... FOR UPDATE; INSERT INTO shipments ...; COMMIT;',
  },
  {
    id: 'ml',
    index: '03',
    title: 'Blackout ML Demand Predictor',
    tag: 'ASDMA 2022 + Open-Meteo',
    description:
      'When cell towers fail and village reps cannot submit SOS updates, scikit-learn models estimate impact from 7-day rainfall.',
    metric: '35 Assam districts trained',
    code: 'predict_village_impact(village, rain_7d_mm) -> UNVERIFIED ESTIMATE',
  },
  {
    id: 'surplus',
    index: '04',
    title: 'Surplus Redistribution',
    tag: 'Village-to-Village',
    description:
      'Detects verified oversupply in neighboring relief camps and routes transfers directly to critical deficit zones.',
    metric: 'Zero new procurement wait',
    code: 'surplus_qty > safety_buffer -> propose_transfer(from, to, qty)',
  },
];

const TELEMETRY_ROWS = [
  { module: 'OR-Tools CP-SAT', op: 'Fairness Solve', latency: '42 ms', status: '200 OK' },
  { module: 'Supabase RPC', op: 'Atomic Reserve', latency: '19 ms', status: 'LOCKED' },
  { module: 'Open-Meteo API', op: '7-Day Rain Sync', latency: '118 ms', status: 'LIVE' },
  { module: 'Flood ML Model', op: 'Blackout Infer', latency: '14 ms', status: 'READY' },
];

export function LoginPage() {
  const { profile, authError, isLiveMode, signIn, signInPersona } = useAuth();
  const { dateLabel, timeLabel } = useLiveClock();
  const [email, setEmail] = useState('gov@resqnect.demo');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [personaBusy, setPersonaBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<GlobeMode>('allocate');
  const [activeEngineTab, setActiveEngineTab] = useState(0);

  const errorRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const orangeBandRef = useRef<HTMLElement>(null);

  usePageScrollProgressVar(pageRef);
  useScrollProgressVar(orangeBandRef, { mode: 'viewport', cssVar: '--band-p' });
  useRevealObserver(pageRef);

  if (profile) {
    return <Navigate to="/" replace />;
  }

  const currentPreview = MODE_PREVIEWS.find((m) => m.id === activeMode) ?? MODE_PREVIEWS[0];
  const currentEngine = ENGINE_TABS[activeEngineTab] ?? ENGINE_TABS[0];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Enter your account email address.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (isLiveMode && !password) {
      setError('Enter your operator password.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePersonaClick(personaEmail: string) {
    setError(null);
    setPersonaBusy(personaEmail);
    try {
      await signInPersona(personaEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with demo persona.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPersonaBusy(null);
    }
  }

  return (
    <div ref={pageRef} id="top" className="min-h-screen bg-[#f9f9f9] text-[#262626] overflow-x-clip">
      {/* Scroll progress hairline */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 z-50 h-[2px] w-full origin-left bg-[#fa5d19]"
        style={{ transform: 'scaleX(var(--page-p, 0))' }}
      />

      {/* Sticky Firecrawl-style Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#ededed] bg-[#f9f9f9]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fa5d19] text-white shadow-sm">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight text-[#262626]">ResQnect</span>
            <span className="hidden rounded-md border border-[#e6e6e6] bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#666666] sm:inline-block">
              v2.4
            </span>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#666666] md:flex">
            <a href="#engine" className="transition-colors hover:text-[#262626]">
              Architecture
            </a>
            <a href="#network-3d" className="transition-colors hover:text-[#262626]">
              3D Network
            </a>
            <a href="#blackout-ml" className="transition-colors hover:text-[#262626]">
              ML Blackout
            </a>
            <a href="#performance" className="transition-colors hover:text-[#262626]">
              Telemetry
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-lg border border-[#e6e6e6] bg-white px-2.5 py-1 font-mono text-[11px] text-[#666666] lg:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#42c366]" />
              <span>{dateLabel}</span>
              <span className="text-[#262626] tabular-nums">{timeLabel}</span>
            </div>
            <a
              href="#operator-access"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#fa5d19] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-75 hover:bg-[#e54f0f] active:scale-[0.98]"
            >
              <span>Sign in</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {/* Architectural Hero Section */}
      <section className="blueprint-grid relative border-b border-[#ededed] pt-12 pb-16 sm:pt-16 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Corner Monospace Telemetry Tags */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#666666]">
            <div className="flex items-center gap-2">
              <span className="rounded border border-[#e6e6e6] bg-white px-2 py-0.5 text-[#262626]">
                [ 200 OK ]
              </span>
              <span className="rounded border border-[#e6e6e6] bg-white px-2 py-0.5">
                [ CP-SAT ]
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-[#e6e6e6] bg-white px-2 py-0.5">
                [ .JSON ]
              </span>
              <span className="rounded border border-[#fa5d19]/30 bg-[#fa5d19]/10 px-2 py-0.5 text-[#fa5d19]">
                [ ML-READY ]
              </span>
            </div>
          </div>

          {/* Centered Hero Stack */}
          <div className="mx-auto max-w-3xl text-center">
            <a
              href="#blackout-ml"
              className="inline-flex items-center gap-2 rounded-full border border-[#e6e6e6] bg-white px-3.5 py-1 text-xs font-medium text-[#262626] shadow-xs transition-colors hover:border-[#fa5d19]/40"
            >
              <span className="rounded-full bg-[#fa5d19]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#fa5d19]">
                NEW
              </span>
              <span>Assam Flood ML Predictor + Live Open-Meteo</span>
              <ArrowRight className="h-3 w-3 text-[#666666]" aria-hidden="true" />
            </a>

            <h1 className="mt-6 text-4xl font-semibold tracking-[-0.03em] text-[#262626] sm:text-6xl sm:leading-[1.05]">
              Coordinate relief to make every response{' '}
              <span className="text-[#fa5d19]">faster</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#666666] sm:text-lg">
              Unify village SOS demand, NGO inventory, and blackout ML forecasts on one live
              coordination grid.{' '}
              <span className="rounded-md bg-black/[0.04] px-2 py-0.5 font-mono text-xs text-[#262626]">
                Zero duplicate dispatches.
              </span>
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#operator-access"
                className="inline-flex items-center gap-2 rounded-[10px] bg-[#fa5d19] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-75 hover:bg-[#e54f0f] active:scale-[0.98]"
              >
                <span>Launch Command Console</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => void handlePersonaClick(DEMO_PERSONAS[0].email)}
                disabled={personaBusy !== null}
                className="inline-flex items-center gap-2 rounded-[10px] border border-[#e6e6e6] bg-white px-5 py-2.5 text-sm font-medium text-[#262626] transition-all duration-75 hover:bg-black/[0.03] active:scale-[0.98] disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4 text-[#fa5d19]" aria-hidden="true" />
                <span>
                  {personaBusy === DEMO_PERSONAS[0].email
                    ? 'Entering Console…'
                    : 'Instant Government Demo'}
                </span>
              </button>
            </div>
          </div>

          {/* Firecrawl-style Floating Interactive Hero Card with 3D Globe */}
          <div
            id="network-3d"
            className="mx-auto mt-12 max-w-6xl rounded-2xl border border-[#e6e6e6] bg-white p-3 shadow-[0_18px_50px_rgba(38,38,38,0.07)] sm:p-4"
          >
            {/* Top Endpoint Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ededed] bg-[#f9f9f9] px-3.5 py-2.5">
              <div className="flex items-center gap-2.5 font-mono text-xs text-[#262626]">
                <Radio className="h-4 w-4 text-[#fa5d19]" aria-hidden="true" />
                <span className="font-medium">{currentPreview.endpoint}</span>
              </div>
              <span className="rounded-md border border-[#fa5d19]/30 bg-[#fa5d19]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#fa5d19]">
                {currentPreview.statusTag}
              </span>
            </div>

            {/* Mode Switcher Toolbar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#ededed] pb-3">
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#f9f9f9] p-1">
                {MODE_PREVIEWS.map((mode) => {
                  const active = mode.id === activeMode;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActiveMode(mode.id)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all duration-75 ${
                        active
                          ? 'bg-white text-[#262626] shadow-xs ring-1 ring-[#e6e6e6]'
                          : 'text-[#666666] hover:text-[#262626]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs text-[#666666]">
                <span>{currentPreview.summary}</span>
                <a
                  href="#operator-access"
                  aria-label="Open operator access"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fa5d19] text-white transition-transform hover:scale-105"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Split Preview: Interactive 3D Globe Left + Live JSON Output Right */}
            <div className="mt-3 grid gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-[#ededed] bg-[#fbfbfb] p-3 lg:col-span-7">
                <div className="mb-2 flex items-center justify-between px-1 font-mono text-[11px] text-[#666666]">
                  <span>3D_RELIEF_TOPOLOGY // ASSAM_CORRIDOR</span>
                  <span className="text-[#fa5d19]">LIVE ARCS</span>
                </div>
                <ReliefGlobe3D heightClass="h-[290px] sm:h-[340px]" activeMode={activeMode} />
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-[#ededed] bg-[#161616] p-4 text-[#f5f5f5] lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5 font-mono text-[11px]">
                    <span className="text-[#a3a3a3]">response.json</span>
                    <span className="rounded bg-[#fa5d19]/20 px-2 py-0.5 text-[#fa5d19]">
                      [ .JSON ]
                    </span>
                  </div>
                  <pre className="mt-3 overflow-x-auto font-mono text-xs leading-relaxed text-[#e5e5e5]">
                    <code>{currentPreview.jsonSnippet}</code>
                  </pre>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 font-mono text-[11px] text-[#a3a3a3]">
                  <span className="inline-flex items-center gap-1.5 text-[#42c366]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Telemetry Verified
                  </span>
                  <span>OR-Tools + FastAPI</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* [ 01 / 04 ] · CORE ENGINE (Split Tab + Scroll Reveal) */}
      <section id="engine" className="border-b border-[#ededed] bg-[#f9f9f9] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div data-reveal="" className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 border-l-2 border-[#fa5d19] pl-3 font-mono text-xs uppercase tracking-[0.14em] text-[#666666]">
                <span>[ 01 / 04 ] · CORE ENGINE</span>
              </div>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#262626] sm:text-4xl">
                Built for high-stakes <span className="text-[#fa5d19]">coordination</span>
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#666666]">
              Every dispatch, transfer, and forecast is deterministic, auditable, and protected
              against duplicate allocation.
            </p>
          </div>

          <div
            data-reveal=""
            className="reveal-delay-1 grid overflow-hidden rounded-2xl border border-[#e6e6e6] bg-white lg:grid-cols-12"
          >
            <div className="divide-y divide-[#ededed] border-b border-[#ededed] lg:col-span-5 lg:border-r lg:border-b-0">
              {ENGINE_TABS.map((tab, idx) => {
                const active = idx === activeEngineTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveEngineTab(idx)}
                    className={`w-full border-l-2 p-5 text-left transition-colors ${
                      active
                        ? 'border-l-[#fa5d19] bg-[#fa5d19]/[0.08]'
                        : 'border-l-transparent bg-white hover:bg-[#f9f9f9]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-[#666666]">
                      <span>
                        {tab.index} · {tab.tag}
                      </span>
                      {active && <span className="text-[#fa5d19]">ACTIVE</span>}
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-[#262626]">{tab.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#666666]">{tab.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col justify-between bg-[#fbfbfb] p-6 sm:p-8 lg:col-span-7">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#fa5d19]/30 bg-[#fa5d19]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#fa5d19]">
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  {currentEngine.tag}
                </span>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#262626]">
                  {currentEngine.title}
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#666666]">
                  {currentEngine.description}
                </p>

                <div className="mt-6 rounded-xl border border-[#e6e6e6] bg-[#161616] p-4 font-mono text-xs text-[#f5f5f5]">
                  <div className="mb-2 text-[10px] uppercase tracking-widest text-[#888888]">
                    Execution Pipeline
                  </div>
                  <code className="text-[#fa5d19]">{currentEngine.code}</code>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#ededed] pt-4">
                <span className="font-mono text-xs font-medium text-[#262626]">
                  Benchmark: <span className="text-[#fa5d19]">{currentEngine.metric}</span>
                </span>
                <a
                  href="#operator-access"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fa5d19] hover:underline"
                >
                  <span>Test in Command Console</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* [ 02 / 04 ] · BLACKOUT ML FORECAST (Full-Bleed Firecrawl Orange Accent Anchor) */}
      <section
        id="blackout-ml"
        ref={orangeBandRef}
        className="relative overflow-hidden border-b border-[#e54f0f] bg-[#fa5d19] py-16 text-white sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            data-reveal=""
            className="grid items-center gap-8 lg:grid-cols-12"
            style={{
              transform: 'translate3d(0, calc((1 - var(--band-p, 1)) * 18px), 0)',
            }}
          >
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 border-l-2 border-white/80 pl-3 font-mono text-xs uppercase tracking-[0.14em] text-white/90">
                <span>[ 02 / 04 ] · BLACKOUT ML FORECAST</span>
              </div>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl sm:leading-[1.08]">
                Zero internet? Predict village demand before SOS arrives.
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base">
                Trained on real <strong>CivicDataLab ASDMA (2022)</strong> flood impact records
                across 35 Assam districts and live <strong>Open-Meteo</strong> 7-day rainfall.
                Every prediction is clearly flagged{' '}
                <code className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-xs">
                  UNVERIFIED ML ESTIMATE
                </code>{' '}
                and requires Government approval before dispatch.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {[
                  '1,132 District-Day Rows',
                  'Road Cutoff Probability',
                  'Food · Water · Shelter · Medical',
                  'Human-in-the-Loop RPC',
                ].map((pill) => (
                  <span
                    key={pill}
                    className="rounded-full border border-white/25 bg-white/15 px-3 py-1 font-mono text-xs text-white backdrop-blur-xs"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/25 bg-white/10 p-6 backdrop-blur-sm lg:col-span-5">
              <div className="font-mono text-xs uppercase tracking-widest text-white/80">
                Live Storm Scenario Ready
              </div>
              <div className="mt-3 text-4xl font-semibold tabular-nums">35 Districts</div>
              <p className="mt-2 text-xs leading-relaxed text-white/85">
                Simulate 0–300 mm rainfall in the Smart Allocation → Blackout Forecast (ML) tab and
                apply approved estimates in one click.
              </p>
              <a
                href="#operator-access"
                className="mt-6 inline-flex items-center gap-2 rounded-[10px] bg-white px-5 py-2.5 text-sm font-semibold text-[#262626] shadow-sm transition-transform hover:scale-[1.02]"
              >
                <span>Open ML Forecast Demo</span>
                <ArrowRight className="h-4 w-4 text-[#fa5d19]" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* [ 03 / 04 ] · BUILT FOR PERFORMANCE (2-Column Hairline Bento) */}
      <section id="performance" className="border-b border-[#ededed] bg-[#f9f9f9] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div data-reveal="" className="mb-10">
            <div className="inline-flex items-center gap-2 border-l-2 border-[#fa5d19] pl-3 font-mono text-xs uppercase tracking-[0.14em] text-[#666666]">
              <span>[ 03 / 04 ] · BUILT FOR PERFORMANCE</span>
            </div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#262626] sm:text-4xl">
              Sub-second logistics <span className="text-[#fa5d19]">telemetry</span>
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left Bento: Fulfillment Bar Chart */}
            <div data-reveal="" className="fc-card reveal-delay-1 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#666666]">
                    Fairness Coverage Benchmark
                  </span>
                  <h3 className="mt-1 text-lg font-semibold text-[#262626]">
                    ResQnect CP-SAT vs Manual Dispatch
                  </h3>
                </div>
                <Activity className="h-5 w-5 text-[#fa5d19]" aria-hidden="true" />
              </div>

              <div className="mt-6 space-y-4">
                {[
                  { label: 'ResQnect Two-Stage CP-SAT', pct: 96, accent: true },
                  { label: 'Surplus-First Redistribution', pct: 88, accent: false },
                  { label: 'Manual Spreadsheet Triage', pct: 54, accent: false },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#262626]">{bar.label}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#262626]">
                        {bar.pct}%
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-[#f0f0f0]">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          bar.accent ? 'bg-[#fa5d19]' : 'bg-[#262626]/25'
                        }`}
                        style={{ width: `${bar.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Bento: Monospace Latency Ledger */}
            <div data-reveal="" className="fc-card reveal-delay-2 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#666666]">
                    Runtime Module Ledger
                  </span>
                  <h3 className="mt-1 text-lg font-semibold text-[#262626]">
                    Production Pipeline Health
                  </h3>
                </div>
                <Truck className="h-5 w-5 text-[#fa5d19]" aria-hidden="true" />
              </div>

              <div className="mt-5 overflow-hidden rounded-lg border border-[#ededed]">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-[#ededed] bg-[#f9f9f9] text-[10px] uppercase text-[#666666]">
                    <tr>
                      <th className="px-3 py-2">Module</th>
                      <th className="px-3 py-2">Operation</th>
                      <th className="px-3 py-2 text-right">Latency</th>
                      <th className="px-3 py-2 text-right">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ededed] bg-white">
                    {TELEMETRY_ROWS.map((row) => (
                      <tr key={row.module}>
                        <td className="px-3 py-2.5 font-medium text-[#262626]">{row.module}</td>
                        <td className="px-3 py-2.5 text-[#666666]">{row.op}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#262626]">
                          {row.latency}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span className="rounded bg-[#fa5d19]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#fa5d19]">
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* [ 04 / 04 ] · OPERATOR ACCESS */}
      <section id="operator-access" className="bg-[#f9f9f9] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div data-reveal="" className="mb-10">
            <div className="inline-flex items-center gap-2 border-l-2 border-[#fa5d19] pl-3 font-mono text-xs uppercase tracking-[0.14em] text-[#666666]">
              <span>[ 04 / 04 ] · OPERATOR ACCESS</span>
            </div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#262626] sm:text-4xl">
              Enter the <span className="text-[#fa5d19]">command console</span>
            </h2>
          </div>

          <div
            data-reveal=""
            className="grid overflow-hidden rounded-2xl border border-[#e6e6e6] bg-white shadow-sm lg:grid-cols-12"
          >
            {/* Left: One-Click Demo Personas */}
            <div className="border-b border-[#ededed] bg-[#fbfbfb] p-6 sm:p-8 lg:col-span-7 lg:border-r lg:border-b-0">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#262626]">
                  Quick Role Access (Hackathon Demo)
                </h3>
                <span className="rounded-full border border-[#e6e6e6] bg-white px-2.5 py-0.5 font-mono text-[10px] text-[#666666]">
                  {isDemoMode ? 'DEMO MODE' : 'LIVE SUPABASE'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#666666]">
                Click any verified operator persona to inspect role-gated workflows immediately.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {DEMO_PERSONAS.map((persona) => {
                  const busy = personaBusy === persona.email;
                  return (
                    <button
                      key={persona.email}
                      type="button"
                      disabled={personaBusy !== null}
                      onClick={() => void handlePersonaClick(persona.email)}
                      className="group flex flex-col justify-between rounded-xl border border-[#e6e6e6] bg-white p-4 text-left transition-all hover:border-[#fa5d19]/50 hover:shadow-sm disabled:opacity-60"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="rounded-md bg-[#fa5d19]/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#fa5d19]">
                          {persona.profile.role.replace('_', ' ')}
                        </span>
                        <ArrowUpRight
                          className="arrow-shift h-4 w-4 text-[#666666] group-hover:text-[#fa5d19]"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="mt-3">
                        <div className="text-sm font-semibold text-[#262626]">
                          {persona.profile.full_name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#666666]">
                          {busy ? 'Signing in…' : persona.email}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Email / Password Form */}
            <div className="p-6 sm:p-8 lg:col-span-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#262626]">
                <Lock className="h-4 w-4 text-[#fa5d19]" aria-hidden="true" />
                <span>Operator Credentials</span>
              </div>

              <div className="mt-4">
                <ErrorAlert ref={errorRef} title="Sign-in failed" message={error ?? authError} />
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 block text-xs font-medium text-[#262626]"
                  >
                    Operator Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="gov@resqnect.demo"
                    className="w-full rounded-lg border border-[#e6e6e6] bg-[#f9f9f9] px-3 py-2 text-sm text-[#262626] focus:border-[#fa5d19] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-xs font-medium text-[#262626]"
                  >
                    Password {!isLiveMode && <span className="text-[#666666]">(optional in demo)</span>}
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#666666]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isLiveMode ? 'Enter operator password' : 'Any or blank in demo'}
                      className="w-full rounded-lg border border-[#e6e6e6] bg-[#f9f9f9] py-2 pr-3 pl-9 text-sm text-[#262626] focus:border-[#fa5d19] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#fa5d19] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-75 hover:bg-[#e54f0f] active:scale-[0.98] disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? 'Authenticating…' : 'Sign in to ResQnect'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Firecrawl-style Hairline Footer */}
      <footer className="border-t border-[#ededed] bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#666666] sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[#262626]">© 2026 ResQnect</span>
            <span className="text-[#d4d4d4]">|</span>
            <span className="font-mono">FastAPI · OR-Tools · Supabase · scikit-learn</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ededed] bg-[#f9f9f9] px-3 py-1 font-mono text-[11px] text-[#262626]">
            <span className="h-2 w-2 rounded-full bg-[#42c366]" />
            <span>All systems normal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
