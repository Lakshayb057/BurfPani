import { describe, expect, it, vi } from 'vitest';
import { MASCOT_COLORS, type MascotColorId } from '@barf-pani/shared';
import { drawMascotOnCanvas } from './MascotArt';

function createMockCtx(): CanvasRenderingContext2D {
  const noop = vi.fn();
  return {
    save: noop,
    restore: noop,
    clearRect: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    roundRect: noop,
    fillRect: noop,
    fill: noop,
    stroke: noop,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
}

describe('MascotArt Procedural Renderer (SRS Section 4)', () => {
  it('renders both BARF and PANI mascots across all 8 colors and gameplay states', () => {
    const ctx = createMockCtx();
    const colors = Object.keys(MASCOT_COLORS) as MascotColorId[];
    const states = ['idle', 'running', 'chasing', 'frozen', 'rescued', 'victory'] as const;

    for (const color of colors) {
      for (const state of states) {
        expect(() =>
          drawMascotOnCanvas(ctx, 96, 96, { mascot: 'barf', color, state, facing: 'right', phase: 0.5 }),
        ).not.toThrow();
        expect(() =>
          drawMascotOnCanvas(ctx, 96, 96, { mascot: 'pani', color, state, facing: 'left', phase: 0.5 }),
        ).not.toThrow();
      }
    }
  });
});
