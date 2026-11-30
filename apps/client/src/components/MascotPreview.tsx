import { useEffect, useRef } from 'react';
import type { MascotAnimationState, MascotColorId, MascotType } from '@barf-pani/shared';
import { drawMascotOnCanvas } from '../game/MascotArt';

interface MascotPreviewProps {
  mascot: MascotType;
  color: MascotColorId;
  state?: MascotAnimationState;
  size?: number;
  animate?: boolean;
  facing?: 'left' | 'right';
  className?: string;
}

export function MascotPreview({
  mascot,
  color,
  state = 'idle',
  size = 112,
  animate = true,
  facing = 'right',
  className = '',
}: MascotPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const backing = Math.round(size * dpr);
    if (canvas.width !== backing || canvas.height !== backing) {
      canvas.width = backing;
      canvas.height = backing;
    }

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const phase = animate ? ((now - start) / 1000) % 1 : 0.15;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMascotOnCanvas(ctx, size, size, {
        mascot,
        color,
        state,
        facing,
        phase,
      });
      ctx.restore();
      if (animate) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [mascot, color, state, size, animate, facing]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={className}
      aria-label={`${mascot.toUpperCase()} mascot in ${color}`}
    />
  );
}
