import { useEffect, useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (vec: { dx: number; dy: number }) => void;
}

const DEADZONE_FRAC = 0.05;

export function VirtualJoystick({ onChange }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);

  const reset = () => {
    activePointer.current = null;
    setKnob({ x: 0, y: 0 });
    onChange({ dx: 0, dy: 0 });
  };

  useEffect(() => {
    window.addEventListener('blur', reset);
    return () => window.removeEventListener('blur', reset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const maxRadius = Math.max(36, Math.min(rect.width, rect.height) * 0.36);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const rawDist = Math.hypot(rawX, rawY);

    if (rawDist === 0) {
      setKnob({ x: 0, y: 0 });
      onChange({ dx: 0, dy: 0 });
      return;
    }

    const ux = rawX / rawDist;
    const uy = rawY / rawDist;
    const clampedDist = Math.min(rawDist, maxRadius);
    setKnob({ x: ux * clampedDist, y: uy * clampedDist });

    const normMag = clampedDist / maxRadius;
    if (normMag < DEADZONE_FRAC) {
      onChange({ dx: 0, dy: 0 });
      return;
    }

    const scaled = (normMag - DEADZONE_FRAC) / (1 - DEADZONE_FRAC);
    onChange({
      dx: Number((ux * scaled).toFixed(3)),
      dy: Number((uy * scaled).toFixed(3)),
    });
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Movement joystick"
      style={{ touchAction: 'none' }}
      className="arena-touch-none relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/30 bg-slate-900/45 shadow-2xl backdrop-blur-lg select-none sm:h-36 sm:w-36"
      onPointerDown={(e) => {
        e.preventDefault();
        activePointer.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Safe fallback on browsers without capture support
        }
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activePointer.current !== e.pointerId) return;
        e.preventDefault();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointer.current === e.pointerId) {
          reset();
        }
      }}
      onPointerCancel={(e) => {
        if (activePointer.current === e.pointerId) {
          reset();
        }
      }}
      onLostPointerCapture={() => reset()}
    >
      {/* Symmetrical 4-way guide markers */}
      <span className="pointer-events-none absolute top-1.5 text-[9px] font-black text-white/40">▲</span>
      <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-black text-white/40">▼</span>
      <span className="pointer-events-none absolute left-2 text-[9px] font-black text-white/40">◀</span>
      <span className="pointer-events-none absolute right-2 text-[9px] font-black text-white/40">▶</span>
      <div className="pointer-events-none h-20 w-20 rounded-full border border-white/10" />

      <div
        className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-cyan-200/90 bg-gradient-to-br from-cyan-400/80 to-sky-500/80 shadow-[0_0_20px_rgba(34,211,238,0.45)] sm:h-14 sm:w-14"
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
      />
    </div>
  );
}
