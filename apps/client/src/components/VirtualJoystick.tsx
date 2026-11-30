import { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (vec: { dx: number; dy: number }) => void;
}

export function VirtualJoystick({ onChange }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);
  const maxRadius = 42;

  const updateFromClient = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onChange({
      dx: Number((dx / maxRadius).toFixed(3)),
      dy: Number((dy / maxRadius).toFixed(3)),
    });
  };

  const reset = () => {
    activePointer.current = null;
    setKnob({ x: 0, y: 0 });
    onChange({ dx: 0, dy: 0 });
  };

  return (
    <div
      ref={baseRef}
      className="arena-touch-none relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/25 bg-slate-900/60 backdrop-blur-md"
      onPointerDown={(e) => {
        activePointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activePointer.current !== e.pointerId) return;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointer.current === e.pointerId) reset();
      }}
      onPointerCancel={reset}
    >
      <div
        className="h-12 w-12 rounded-full border-2 border-cyan-300/80 bg-cyan-400/50 shadow-lg"
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      />
    </div>
  );
}
