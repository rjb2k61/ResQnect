import { useRef, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight, KeyRound, ShieldCheck } from 'lucide-react';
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

interface PillarData {
  word: string;
  index: string;
  tag: string;
  description: string;
  bg: string;
  titleColor: string;
  textColor: string;
  topClass: string;
}

const PILLARS: PillarData[] = [
  {
    word: 'Equity',
    index: '01',
    tag: 'Two-stage CP-SAT',
    description:
      'Maximizes the worst-off village coverage floor first, then balances urgency, road access, and transport distance across every flood zone.',
    bg: '#4A5536',
    titleColor: '#A6C0DA',
    textColor: '#EBECDA',
    topClass: 'lg:top-[86px]',
  },
  {
    word: 'Clarity',
    index: '02',
    tag: 'Live Telemetry',
    description:
      'Unifies village demand, local stock, and incoming NGO shipments into a single real-time ledger across every participating control room.',
    bg: '#EF2D11',
    titleColor: '#EBECDA',
    textColor: '#FFFFFF',
    topClass: 'lg:top-[142px]',
  },
  {
    word: 'Integrity',
    index: '03',
    tag: 'Atomic Locks',
    description:
      'Prevents duplicate or over-committed deliveries at reservation time and gates final stock verification to authorized village representatives.',
    bg: '#694102',
    titleColor: '#AEE76E',
    textColor: '#EBECDA',
    topClass: 'lg:top-[198px]',
  },
  {
    word: 'Velocity',
    index: '04',
    tag: 'Zero-Purchase Flow',
    description:
      'Detects verified village surpluses and orchestrates rapid village-to-village transfers before new procurement bottlenecks occur.',
    bg: '#FFC6EF',
    titleColor: '#1C231A',
    textColor: '#1C231A',
    topClass: 'lg:top-[254px]',
  },
];

const FLOATING_CHIPS = [
  { label: 'EQUITY', bg: '#4A5536', color: '#A6C0DA', left: '9%', top: '20%', dx: 48, dy: -56 },
  { label: 'CLARITY', bg: '#EF2D11', color: '#EBECDA', left: '70%', top: '17%', dx: -64, dy: 44 },
  { label: 'RELIEF', bg: '#AEE76E', color: '#1C231A', left: '22%', top: '54%', dx: 84, dy: 34 },
  { label: 'ATOMIC LOCK', bg: '#890143', color: '#FFFFFF', left: '53%', top: '43%', dx: -42, dy: -66 },
  { label: 'SURPLUS', bg: '#A6C0DA', color: '#1C231A', left: '74%', top: '65%', dx: -76, dy: -38 },
  { label: 'VELOCITY', bg: '#FFC6EF', color: '#1C231A', left: '13%', top: '76%', dx: 64, dy: -46 },
  { label: 'LIVE SYNC', bg: '#F7B519', color: '#1C231A', left: '46%', top: '76%', dx: 40, dy: 42 },
];

const PERSONA_HOVER_CLASSES = [
  'hover:bg-[#AEE76E] hover:text-[#1C231A]',
  'hover:bg-[#A6C0DA] hover:text-[#1C231A]',
  'hover:bg-[#FFC6EF] hover:text-[#1C231A]',
  'hover:bg-[#F7B519] hover:text-[#1C231A]',
  'hover:bg-[#EF2D11] hover:text-[#FFFFFF]',
  'hover:bg-[#EBECDA] hover:text-[#1C231A]',
];

function PillarCard({ pillar }: { pillar: PillarData }) {
  const cardRef = useRef<HTMLElement>(null);
  useScrollProgressVar(cardRef, { mode: 'viewport', cssVar: '--shrink' });

  return (
    <article
      ref={cardRef}
      style={{ backgroundColor: pillar.bg }}
      className={`lg:sticky ${pillar.topClass} flex min-h-[250px] flex-col justify-between border border-[#1C231A]/15 p-6 transition-shadow sm:p-10 lg:min-h-[290px] lg:flex-row lg:items-end`}
    >
      <div>
        <span
          style={{ color: pillar.textColor }}
          className="mb-3 block font-mono text-xs uppercase tracking-[0.16em] opacity-85"
        >
          {pillar.index} / {pillar.tag}
        </span>
        <h3
          style={{
            color: pillar.titleColor,
            transform: 'scale(calc(1 - var(--shrink, 0) * 0.2))',
            transformOrigin: 'left top',
          }}
          className="font-display text-[clamp(52px,8vw,116px)] font-medium leading-[0.86] tracking-[-0.02em] will-change-transform"
        >
          {pillar.word}
        </h3>
      </div>
      <p
        style={{ color: pillar.textColor }}
        className="mt-6 max-w-md text-sm leading-relaxed lg:mt-0 lg:text-base"
      >
        {pillar.description}
      </p>
    </article>
  );
}

export function LoginPage() {
  const { profile, authError, isLiveMode, signIn, signInPersona } = useAuth();
  const { dateLabel, timeLabel } = useLiveClock();
  const [email, setEmail] = useState('gov@resqnect.demo');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [personaBusy, setPersonaBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const pageRef = useRef<HTMLDivElement>(null);
  const heroRunwayRef = useRef<HTMLElement>(null);
  const cordsRunwayRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);

  usePageScrollProgressVar(pageRef);
  useScrollProgressVar(heroRunwayRef, { mode: 'pinned', cssVar: '--p' });
  useScrollProgressVar(cordsRunwayRef, { mode: 'pinned', cssVar: '--p' });
  useScrollProgressVar(footerRef, { mode: 'viewport', cssVar: '--p' });
  useRevealObserver(pageRef);

  if (profile) {
    return <Navigate to="/" replace />;
  }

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
    <div ref={pageRef} className="min-h-screen bg-white text-[#1C231A] overflow-x-clip">
      {/* Varsity-style sticky 3-zone top bar + scroll progress indicator */}
      <header className="sticky top-0 z-40 h-[70px] border-b border-[#1C231A]/15 bg-white/95 px-5 backdrop-blur sm:px-8">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4">
          <div className="hidden text-xs leading-tight text-[#1C231A] sm:block">
            <span className="block font-medium">{dateLabel}</span>
            <span className="font-mono text-[11px] text-[#5C635A] tabular-nums">{timeLabel}</span>
          </div>

          <a
            href="#top"
            className="font-display text-2xl font-semibold tracking-[0.06em] text-[#1C231A] sm:text-3xl"
          >
            RESQNECT
          </a>

          <a
            href="#access"
            className="group inline-flex items-center gap-2 bg-[#AEE76E] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white"
          >
            <span>Operator Login</span>
            <ArrowRight className="arrow-shift h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
        <div
          aria-hidden="true"
          style={{
            transform: 'scaleX(var(--page-p, 0))',
            transformOrigin: 'left center',
          }}
          className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#AEE76E]"
        />
      </header>

      {/* 1. Scroll-Pinned Hero Zoom & Paper Reveal Runway */}
      <section
        id="top"
        ref={heroRunwayRef}
        className="relative h-[205vh] bg-white"
      >
        <div className="sticky top-[70px] h-[calc(100vh-70px)] overflow-hidden bg-white">
          {/* Underlying White Paper Reveal Layer (revealed as dark stage zooms and clears) */}
          <div className="absolute inset-0 flex flex-col justify-between bg-white px-5 py-10 sm:px-8 lg:py-14">
            <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between border-b border-[#1C231A]/15 pb-4 text-[11px] font-medium uppercase tracking-[0.14em] text-[#5C635A]">
              <span>We coordinate early</span>
              <span>Morigaon District Telemetry</span>
            </div>

            <div
              style={{
                opacity: 'max(0, min(1, (var(--p, 0) - 0.34) / 0.45))',
                transform:
                  'translate3d(0, calc((1 - max(0, min(1, (var(--p, 0) - 0.34) / 0.55))) * 56px), 0)',
              }}
              className="mx-auto w-full max-w-[1440px] will-change-transform"
            >
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[#5C635A]">
                01 / Operational Thesis
              </p>
              <h2 className="font-display text-[clamp(38px,6vw,96px)] font-medium uppercase leading-[0.9] tracking-[0.01em] text-[#141310]">
                Relief needs more
                <br />
                than supplies.
              </h2>
            </div>

            <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between border-t border-[#1C231A]/15 pt-4 text-[11px] font-medium uppercase tracking-[0.14em] text-[#1C231A]">
              <span>And stay accountable</span>
              <span className="font-mono text-[#5C635A]">SCROLL STAGE 01</span>
            </div>
          </div>

          {/* Dark #0C0C0C Hero Overlay with 3x2 white hairline grid */}
          <div
            style={{
              transform: 'scale(calc(1 + var(--p, 0) * 0.16))',
              opacity: 'calc(1 - max(0, min(1, (var(--p, 0) - 0.08) / 0.52)))',
            }}
            className="absolute inset-0 bg-[#0C0C0C] text-white will-change-transform"
          >
            {/* Subtle topographic coordinate SVG backdrop */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1440 760"
              preserveAspectRatio="xMidYMid slice"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
            >
              <g fill="none" stroke="#FFFFFF" strokeWidth="0.7">
                <path d="M-80 620 C 260 520, 420 260, 820 320 C 1140 370, 1280 180, 1540 120" />
                <path d="M-80 540 C 240 440, 470 210, 860 260 C 1180 300, 1320 130, 1540 70" />
                <path d="M-80 700 C 310 590, 480 340, 880 390 C 1160 430, 1310 260, 1540 210" />
                <circle cx="960" cy="290" r="140" strokeDasharray="4 6" />
                <circle cx="960" cy="290" r="240" strokeDasharray="2 8" />
                <circle cx="420" cy="480" r="110" strokeDasharray="3 5" />
              </g>
            </svg>

            {/* 3x2 structural grid */}
            <div className="relative mx-auto grid h-full max-w-[1440px] grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-3 md:grid-rows-2">
              <div className="flex items-start justify-between border-b border-white/25 p-6 md:border-r">
                <a
                  href="#mission"
                  className="group inline-flex items-center gap-2 text-[13px] font-light uppercase tracking-[0.12em] text-white hover:text-[#AEE76E]"
                >
                  <span>Mission</span>
                  <ArrowRight className="arrow-shift h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/55">
                  26.21°N 92.37°E
                </span>
              </div>

              <div className="flex items-start justify-between border-b border-white/25 p-6 md:border-r">
                <a
                  href="#pillars"
                  className="group inline-flex items-center gap-2 text-[13px] font-light uppercase tracking-[0.12em] text-white hover:text-[#AEE76E]"
                >
                  <span>Pillars</span>
                  <ArrowRight className="arrow-shift h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/55">
                  CP-SAT Engine
                </span>
              </div>

              <div className="flex items-start justify-between border-b border-white/25 p-6">
                <a
                  href="#access"
                  className="group inline-flex items-center gap-2 text-[13px] font-light uppercase tracking-[0.12em] text-white hover:text-[#AEE76E]"
                >
                  <span>Operator Access</span>
                  <ArrowRight className="arrow-shift h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <span className="bg-[#AEE76E] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#1C231A]">
                  {isLiveMode ? 'Live Sync' : 'Demo Ready'}
                </span>
              </div>

              <div className="flex flex-col justify-end border-b border-white/25 p-6 md:col-span-2 md:border-b-0 md:border-r md:p-10">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#AEE76E]">
                    Disaster Relief Coordination Platform
                  </p>
                  <span
                    style={{ opacity: 'calc(1 - min(1, var(--p, 0) * 6))' }}
                    className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/65"
                  >
                    Scroll to explore <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
                <h1 className="font-display text-[clamp(42px,6.8vw,108px)] font-medium uppercase leading-[0.9] tracking-[0.005em] text-white">
                  Right resources.
                  <br />
                  Right place.
                  <br />
                  Right time.
                </h1>
              </div>

              <div className="flex flex-col justify-between p-6 md:p-10">
                <p className="max-w-xs text-sm leading-relaxed text-white/80">
                  Centralized relief visibility connecting NGOs, government control rooms, and
                  village representatives to prevent duplicate deliveries and allocate supplies
                  equitably.
                </p>

                <div className="mt-6 space-y-4">
                  <div className="space-y-2 border-t border-white/20 pt-4 text-xs text-white/75">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#AEE76E]" aria-hidden="true" />
                      <span>Atomic duplicate-delivery prevention</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 shrink-0 text-[#A6C0DA]" aria-hidden="true" />
                      <span>Role-gated confirmations and live sync</span>
                    </div>
                  </div>

                  <a
                    href="#access"
                    className="group flex w-full items-center justify-between bg-[#AEE76E] px-5 py-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-white"
                  >
                    <span>Enter Command Console</span>
                    <ArrowUpRight className="arrow-shift h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Kinetic Striped Cords & Floating Telemetry Chips Stage */}
      <section
        ref={cordsRunwayRef}
        aria-label="Kinetic coordination threads"
        className="relative h-[175vh] border-y border-[#1C231A]/15 bg-white"
      >
        <div className="sticky top-[70px] h-[calc(100vh-70px)] overflow-hidden bg-white hairline-grid">
          <div className="mx-auto flex h-full max-w-[1440px] flex-col justify-between px-5 py-8 sm:px-8">
            <div className="relative z-10 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.14em] text-[#5C635A]">
              <span>Kinetic Coordination Mesh</span>
              <span className="font-mono">04 LIVE THREADS</span>
            </div>

            <div className="relative z-10 flex items-center justify-between border-t border-[#1C231A]/15 pt-4 text-[11px] font-medium uppercase tracking-[0.14em] text-[#1C231A]">
              <span>Connecting NGOs, Control Rooms &amp; Villages</span>
              <span className="font-mono text-[#5C635A]">SCROLL STAGE 02</span>
            </div>
          </div>

          {/* 4 Diagonal-Striped SVG Cords drawn downward on scroll */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 800"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <pattern
                id="cord-stripe-sky"
                width="16"
                height="16"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <rect width="8" height="16" fill="#A6C0DA" />
                <rect x="8" width="8" height="16" fill="#1C231A" />
              </pattern>
              <pattern
                id="cord-stripe-olive"
                width="16"
                height="16"
                patternTransform="rotate(-45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <rect width="8" height="16" fill="#4A5536" />
                <rect x="8" width="8" height="16" fill="#141310" />
              </pattern>
              <pattern
                id="cord-stripe-vermilion"
                width="16"
                height="16"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <rect width="8" height="16" fill="#EF2D11" />
                <rect x="8" width="8" height="16" fill="#141310" />
              </pattern>
              <pattern
                id="cord-stripe-lime"
                width="16"
                height="16"
                patternTransform="rotate(-45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <rect width="8" height="16" fill="#AEE76E" />
                <rect x="8" width="8" height="16" fill="#1C231A" />
              </pattern>
            </defs>

            <path
              d="M 240 -20 C 120 220, 420 440, 290 820"
              fill="none"
              stroke="url(#cord-stripe-sky)"
              strokeWidth="18"
              pathLength="1000"
              strokeDasharray="1000"
              style={{
                strokeDashoffset: 'calc(1000 * (1 - max(0, min(1, var(--p, 0) * 1.15))))',
              }}
            />
            <path
              d="M 540 -20 C 680 210, 410 470, 580 820"
              fill="none"
              stroke="url(#cord-stripe-olive)"
              strokeWidth="18"
              pathLength="1000"
              strokeDasharray="1000"
              style={{
                strokeDashoffset: 'calc(1000 * (1 - max(0, min(1, (var(--p, 0) - 0.05) * 1.2))))',
              }}
            />
            <path
              d="M 880 -20 C 740 240, 1020 460, 860 820"
              fill="none"
              stroke="url(#cord-stripe-vermilion)"
              strokeWidth="18"
              pathLength="1000"
              strokeDasharray="1000"
              style={{
                strokeDashoffset: 'calc(1000 * (1 - max(0, min(1, (var(--p, 0) - 0.1) * 1.25))))',
              }}
            />
            <path
              d="M 1180 -20 C 1310 210, 1050 470, 1210 820"
              fill="none"
              stroke="url(#cord-stripe-lime)"
              strokeWidth="18"
              pathLength="1000"
              strokeDasharray="1000"
              style={{
                strokeDashoffset: 'calc(1000 * (1 - max(0, min(1, (var(--p, 0) - 0.15) * 1.3))))',
              }}
            />
          </svg>

          {/* 7 Floating Color-Blocked Keyword Chips */}
          {FLOATING_CHIPS.map((chip) => (
            <div
              key={chip.label}
              style={{
                backgroundColor: chip.bg,
                color: chip.color,
                left: chip.left,
                top: chip.top,
                transform: `translate3d(calc(var(--p, 0) * ${chip.dx}px), calc(var(--p, 0) * ${chip.dy}px), 0)`,
              }}
              className="pointer-events-none absolute z-20 border border-[#1C231A]/20 px-4 py-2 font-sans text-[13px] font-light uppercase tracking-[0.06em] will-change-transform sm:px-5 sm:py-2.5 sm:text-[15px]"
            >
              {chip.label}
            </div>
          ))}
        </div>
      </section>

      {/* 3. Scroll-Revealed Editorial Manifesto Section */}
      <section
        id="mission"
        className="border-b border-[#1C231A]/15 bg-white px-5 py-20 sm:px-8 lg:py-24"
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="grid gap-8 md:grid-cols-2 lg:gap-16">
            <div data-reveal="" className="space-y-4">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5C635A]">
                01 / The Problem
              </span>
              <p className="text-lg leading-relaxed text-[#1C231A]">
                In the first hours of a flood emergency, uncoordinated NGO dispatches routinely
                over-serve accessible hubs while isolated villages remain critically short. ResQnect
                replaces fragmented spreadsheets with an atomic supply ledger.
              </p>
            </div>
            <div
              data-reveal=""
              className="reveal-delay-2 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5C635A]">
                  02 / The Mechanism
                </span>
                <p className="text-lg leading-relaxed text-[#5C635A]">
                  Every shipment reservation checks live uncommitted demand in real time, blocks
                  excessive commitments automatically, and surfaces underserved alternative villages
                  with one-click rerouting.
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-[#1C231A]/15 pt-4 text-[11px] font-medium uppercase tracking-[0.14em] text-[#1C231A]">
                <span>Zero Duplicate Deliveries</span>
                <span className="font-mono text-[#5C635A]">01 — 04</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Sticky Stacking & Scroll-Scaling Pillars */}
      <section id="pillars" className="border-b border-[#1C231A]/15 bg-white px-5 py-16 sm:px-8">
        <div className="mx-auto max-w-[1440px]">
          <div
            data-reveal=""
            className="mb-10 flex flex-wrap items-end justify-between gap-4"
          >
            <h2 className="font-display text-[clamp(30px,4vw,60px)] font-medium uppercase leading-[0.94] text-[#141310]">
              The principles behind ResQnect
            </h2>
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#5C635A]">
              Four operational pillars
            </span>
          </div>

          <div className="space-y-4">
            {PILLARS.map((pillar) => (
              <PillarCard key={pillar.word} pillar={pillar} />
            ))}
          </div>
        </div>
      </section>

      {/* 5. Operator Sign In & Portfolio-Style Persona Directory */}
      <section id="access" className="bg-white px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-[1440px]">
          <div data-reveal="" className="mb-12 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#5C635A]">
              {isLiveMode
                ? isDemoMode
                  ? 'Live Supabase Auth — Sign In or Select a Demo Persona'
                  : 'Live Supabase Auth — Verified Operator Access'
                : 'Standalone Demo Mode — Select a Persona or Sign In'}
            </p>
            <h2 className="mt-3 font-display text-[clamp(34px,4.5vw,68px)] font-medium uppercase leading-[0.92] text-[#141310]">
              Operator Command Access
            </h2>
          </div>

          <div
            className={`grid border border-[#1C231A]/20 ${
              isDemoMode ? 'lg:grid-cols-12' : 'mx-auto max-w-xl'
            }`}
          >
            {/* Left: Sign-in form */}
            <div
              data-reveal=""
              className={`bg-white p-6 sm:p-10 ${
                isDemoMode
                  ? 'border-b border-[#1C231A]/20 lg:col-span-5 lg:border-b-0 lg:border-r'
                  : ''
              }`}
            >
              <h3 className="font-display text-2xl font-medium uppercase text-[#141310]">
                Operator Sign In
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5C635A]">
                {isLiveMode
                  ? 'Sign in with your verified ResQnect operator credentials.'
                  : 'Running on local in-memory seed data. Enter a *.demo email or pick an operator row.'}
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                <ErrorAlert ref={errorRef} title="Sign-in issue" message={error ?? authError} />

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@resqnect.demo"
                    className="mt-2 w-full border border-[#1C231A]/30 bg-white px-3.5 py-2.5 text-sm text-[#1C231A] placeholder:text-[#5C635A]/60 focus:border-[#1C231A] focus:outline-none"
                  />
                </div>

                {isLiveMode && (
                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                    >
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter operator password"
                      className="mt-2 w-full border border-[#1C231A]/30 bg-white px-3.5 py-2.5 text-sm text-[#1C231A] placeholder:text-[#5C635A]/60 focus:border-[#1C231A] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || personaBusy !== null}
                  className="group flex w-full items-center justify-between bg-[#AEE76E] px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                >
                  <span>{submitting ? 'Signing in…' : 'Enter Command Session'}</span>
                  <ArrowRight className="arrow-shift h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </div>

            {/* Right: Varsity Portfolio-style hover rows for preview personas */}
            {isDemoMode && (
              <div data-reveal="" className="reveal-delay-2 bg-white lg:col-span-7">
                <div className="flex items-center justify-between border-b border-[#1C231A]/20 bg-[#EBECDA]/45 px-6 py-4">
                  <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]">
                    One-click operator personas
                  </span>
                  <span className="font-mono text-[11px] text-[#5C635A]">06 ROLES</span>
                </div>

                <div className="divide-y divide-[#1C231A]/15">
                  {DEMO_PERSONAS.slice(0, 6).map((p, idx) => (
                    <button
                      key={p.email}
                      type="button"
                      disabled={submitting || personaBusy !== null}
                      onClick={() => void handlePersonaClick(p.email)}
                      className={`group flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors disabled:opacity-60 ${
                        PERSONA_HOVER_CLASSES[idx % PERSONA_HOVER_CLASSES.length]
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold uppercase tracking-[0.06em]">
                          {p.profile.full_name}
                        </span>
                        <span className="mt-0.5 block font-mono text-[11px] opacity-75">
                          {personaBusy === p.email ? 'Authenticating…' : p.email}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-4">
                        <span className="border border-current/30 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                          {p.profile.role}
                        </span>
                        <ArrowUpRight className="arrow-shift h-4 w-4" aria-hidden="true" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Signature Lime Feature Band */}
      <section className="border-y border-[#1C231A]/20 bg-[#AEE76E] px-5 py-16 text-[#1C231A] sm:px-8">
        <div className="mx-auto max-w-[1440px]">
          <h3
            data-reveal=""
            className="mx-auto max-w-3xl text-center font-display text-[clamp(28px,3.6vw,52px)] font-medium uppercase leading-[0.95] text-[#1C231A]"
          >
            Built for live disaster coordination in Morigaon, Assam
          </h3>

          <div className="mt-12 grid border-t border-[#1C231A]/25 pt-8 sm:grid-cols-3 sm:gap-8">
            <a
              data-reveal=""
              href="#access"
              className="reveal-delay-1 group block border-b border-[#1C231A]/20 pb-6 sm:border-b-0 sm:pb-0"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em]">
                <span>Atomic Locks</span>
                <ArrowUpRight className="arrow-shift h-4 w-4" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#18271B]">
                Server-side RPC guards prevent two NGOs from double-allocating the same village
                shortage.
              </p>
            </a>

            <a
              data-reveal=""
              href="#access"
              className="reveal-delay-2 group block border-b border-[#1C231A]/20 pb-6 sm:border-b-0 sm:pb-0"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em]">
                <span>CP-SAT Solver</span>
                <ArrowUpRight className="arrow-shift h-4 w-4" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#18271B]">
                Equity-first mathematical optimization raises the minimum coverage floor across all
                villages.
              </p>
            </a>

            <a data-reveal="" href="#access" className="reveal-delay-3 group block">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em]">
                <span>Live Telemetry</span>
                <ArrowUpRight className="arrow-shift h-4 w-4" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#18271B]">
                Real-time Leaflet flood map, Recharts demand analytics, and full immutable audit log.
              </p>
            </a>
          </div>
        </div>
      </section>

      {/* 6. Varsity Editorial Footer with Clip-Path Wordmark Scroll Reveal */}
      <footer ref={footerRef} className="bg-white px-5 pt-12 pb-8 text-[#1C231A] sm:px-8">
        <div className="mx-auto max-w-[1440px]">
          <div className="flex flex-wrap justify-between gap-8 text-xs font-medium uppercase tracking-[0.12em]">
            <div className="flex flex-col gap-2">
              <a href="#mission" className="hover:underline">
                Mission
              </a>
              <a href="#pillars" className="hover:underline">
                Pillars
              </a>
              <a href="#access" className="hover:underline">
                Operator Access
              </a>
            </div>
            <div className="flex flex-col gap-2 text-right">
              <span>Morigaon Scenario</span>
              <span className="text-[#5C635A]">
                {isLiveMode ? 'Supabase + FastAPI Live' : 'Standalone Frontend Demo'}
              </span>
            </div>
          </div>

          <div className="my-10 overflow-hidden border-y border-[#1C231A]/15 py-4 text-center">
            <p
              style={{
                clipPath: 'inset(calc((1 - var(--p, 1)) * 100%) 0 0 0)',
                transform: 'translate3d(0, calc((1 - var(--p, 1)) * 28px), 0)',
              }}
              className="font-display text-[clamp(56px,15vw,210px)] font-medium uppercase leading-[0.82] tracking-[-0.03em] text-[#1C231A] will-change-transform"
            >
              RESQNECT
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-[11px] uppercase tracking-[0.12em] text-[#5C635A]">
            <span>Disaster Relief Coordination Console</span>
            <span>Atomic Duplicate-Delivery Prevention</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
