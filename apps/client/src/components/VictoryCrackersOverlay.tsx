import { useEffect, useRef } from 'react';
import type { MatchResultsPayload } from '@barf-pani/shared';
import { Crown, Sparkles, Trophy } from 'lucide-react';
import { MascotPreview } from './MascotPreview';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  color: string;
  size: number;
}

const BURF_COLORS = ['#fb7185', '#f43f5e', '#fbbf24', '#ffffff', '#fda4af'];
const PANI_COLORS = ['#22d3ee', '#38bdf8', '#fbbf24', '#ffffff', '#67e8f9'];

export function VictoryCrackersOverlay({ results }: { results: MatchResultsPayload }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isBarfWin = results.winningTeam === 'barf';
  const winnerLabel = isBarfWin ? 'BURF' : 'PANI';
  const winnerSample = results.players.find((p) => p.team === results.winningTeam);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = isBarfWin ? BURF_COLORS : PANI_COLORS;
    const particles: Particle[] = [];

    const spawnCrackerBurst = (cx: number, cy: number) => {
      const count = 48;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 2.2 + Math.random() * 5.8;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.015,
          color: palette[Math.floor(Math.random() * palette.length)],
          size: 2.2 + Math.random() * 3.2,
        });
      }
    };

    // Initial celebratory cracker bursts across the main screen
    spawnCrackerBurst(canvas.width * 0.25, canvas.height * 0.35);
    spawnCrackerBurst(canvas.width * 0.75, canvas.height * 0.32);
    spawnCrackerBurst(canvas.width * 0.5, canvas.height * 0.24);

    let lastBurstAt = performance.now();
    let rafId = 0;

    const renderFrame = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (now - lastBurstAt > 420) {
        lastBurstAt = now;
        spawnCrackerBurst(
          canvas.width * (0.15 + Math.random() * 0.7),
          canvas.height * (0.15 + Math.random() * 0.5),
        );
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.075; // gentle gravity
        p.vx *= 0.985;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isBarfWin]);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div
        className={`arcade-card relative z-10 flex max-w-md flex-col items-center rounded-3xl border px-8 py-7 text-center shadow-2xl ${
          isBarfWin
            ? 'border-rose-300/60 bg-gradient-to-b from-rose-500/30 via-slate-900/65 to-slate-950/80'
            : 'border-cyan-300/60 bg-gradient-to-b from-cyan-500/30 via-slate-900/65 to-slate-950/80'
        }`}
      >
        <div className="relative mb-3 flex items-center justify-center">
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full border-2 shadow-lg ${
              isBarfWin
                ? 'border-amber-300 bg-rose-500/30 text-amber-300 shadow-amber-400/30'
                : 'border-amber-300 bg-cyan-500/30 text-amber-300 shadow-amber-400/30'
            }`}
          >
            <Trophy className="h-11 w-11 drop-shadow" />
          </div>
          <Crown className="animate-bounce absolute -top-3 -right-2 h-7 w-7 text-amber-300 drop-shadow" />
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/20 px-3.5 py-1 text-[11px] font-black uppercase tracking-widest text-amber-200">
          <Sparkles className="h-3.5 w-3.5" /> Victory!
        </div>

        <h2 className="mt-2 text-4xl font-black tracking-tight text-white drop-shadow sm:text-5xl">
          {winnerLabel} WINS!
        </h2>

        <p className="mt-1 text-xs font-bold text-slate-200">
          {results.reason === 'all_runners_frozen'
            ? 'All PANI runners were frozen!'
            : 'PANI runners survived the clock!'}
        </p>

        <div className="mt-4">
          <MascotPreview
            mascot={results.winningTeam}
            color={winnerSample?.color ?? (isBarfWin ? 'red' : 'blue')}
            state="victory"
            size={112}
          />
        </div>
      </div>
    </div>
  );
}
