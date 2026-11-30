import type { ReactNode } from 'react';
import { ArrowLeft, Snowflake, Droplets, Timer, ShieldCheck } from 'lucide-react';

export function ArcadeBackdrop({
  children,
  variant = 'default',
}: {
  children: ReactNode;
  variant?: 'default' | 'splash';
}) {
  const scrimClass =
    variant === 'splash'
      ? 'bg-gradient-to-b from-slate-950/15 via-slate-950/28 to-slate-950/52'
      : 'bg-gradient-to-b from-slate-950/22 via-slate-950/32 to-slate-950/50 backdrop-blur-[1px]';

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-950 text-slate-100">
      {/* Arena stadium artwork background across all pages */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <img
          src="/images/bg.png"
          alt=""
          className="h-full w-full object-cover object-center select-none"
          draggable={false}
        />
        <div className={`absolute inset-0 ${scrimClass}`} />
        <div className="absolute -top-28 -left-28 h-[380px] w-[380px] rounded-full bg-cyan-400/15 blur-[110px]" />
        <div className="absolute -right-28 -bottom-28 h-[400px] w-[400px] rounded-full bg-rose-500/15 blur-[110px]" />
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function BrandTitle({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const imgHeight =
    size === 'lg' ? 'h-20 sm:h-24' : size === 'sm' ? 'h-11 sm:h-12' : 'h-14 sm:h-16';

  return (
    <div className="inline-flex items-center">
      <img
        src="/images/Barf-PaniLOGO.png"
        alt="BARF-PANI"
        className={`${imgHeight} w-auto object-contain drop-shadow-[0_4px_12px_rgba(2,6,23,0.75)]`}
        draggable={false}
      />
    </div>
  );
}

export function PageBackHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <button
          onClick={onBack}
          className="glass-btn mb-2 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Menu
        </button>
        <h1 className="text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(2,6,23,0.85)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm font-medium text-slate-200 drop-shadow-[0_1px_6px_rgba(2,6,23,0.9)]">
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot}
    </div>
  );
}

export function HowToPlayPictorial() {
  const steps = [
    {
      icon: Snowflake,
      accent: 'from-rose-500/25 to-rose-950/40 border-rose-400/30 text-rose-300',
      title: '1. BARF Chases & Freezes',
      desc: 'Touch active PANI runners to encase them in solid ice (+100 pts).',
    },
    {
      icon: Droplets,
      accent: 'from-cyan-500/25 to-sky-950/40 border-cyan-400/30 text-cyan-300',
      title: '2. PANI Dodges & Rescues',
      desc: 'Tag frozen teammates to shatter their ice and free them (+50 pts).',
    },
    {
      icon: Timer,
      accent: 'from-amber-500/25 to-amber-950/40 border-amber-400/30 text-amber-300',
      title: '3. Win Before Time Runs Out',
      desc: 'PANI wins if 1+ runner survives; BARF wins if every runner is frozen!',
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {steps.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.title}
            className={`rounded-2xl border bg-gradient-to-br p-4 ${s.accent}`}
          >
            <div className="mb-2 flex items-center gap-2">
              <div className="rounded-lg bg-slate-950/60 p-2">
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-xs font-black uppercase tracking-wide text-white">
                {s.title}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-200/90">{s.desc}</p>
          </div>
        );
      })}
    </div>
  );
}

export function FairPlayBadge() {
  return (
    <div className="glass-subcard inline-flex items-center gap-1.5 rounded-full border-emerald-300/35 px-3 py-1 text-[11px] font-semibold text-emerald-200">
      <ShieldCheck className="h-3.5 w-3.5" />
      Server-Authoritative Physics &amp; Fair Mascot Hitboxes
    </div>
  );
}
