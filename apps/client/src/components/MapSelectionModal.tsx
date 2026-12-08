import { MAP_LIST, type MapDefinition, type MapId } from '@barf-pani/shared';
import { Shuffle, X, MapPin, Check } from 'lucide-react';

interface MapSelectionModalProps {
  open: boolean;
  selectedMapId: MapId | 'random';
  onSelect: (mapId: MapId | 'random') => void;
  onClose: () => void;
}

export function GroundThumbnail({
  map,
  className = 'h-24 w-full',
}: {
  map: MapDefinition;
  className?: string;
}) {
  const vw = map.dimensions.width / 10;
  const vh = map.dimensions.height / 10;
  const gid = map.id;
  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className={`${className} rounded-lg border border-white/20 shadow-inner`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${gid}-sun`} cx="32%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="70%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </radialGradient>
        <linearGradient id={`${gid}-river`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0369a1" />
          <stop offset="35%" stopColor="#0284c7" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <linearGradient id={`${gid}-ice`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="50%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#7dd3fc" />
        </linearGradient>
        <radialGradient id={`${gid}-tree`} cx="35%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#4ade80" />
          <stop offset="55%" stopColor="#16a34a" />
          <stop offset="100%" stopColor="#14532d" />
        </radialGradient>
        <radialGradient id={`${gid}-igloo`} cx="36%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#94a3b8" />
        </radialGradient>
        <linearGradient id={`${gid}-crystal`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="45%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>

      <rect width={vw} height={vh} fill={map.theme.groundColor} />
      <rect width={vw} height={vh} fill={`url(#${gid}-sun)`} />

      {/* Ground regions (roads, crosswalks, rivers, bridges, cobble, plazas, ice) */}
      {map.groundRegions.map((r, idx) => {
        const rx = r.x / 10;
        const ry = r.y / 10;
        const rw = r.width / 10;
        const rh = r.height / 10;
        if (r.kind === 'asphalt_h') {
          return (
            <g key={idx}>
              <rect x={rx} y={ry - 0.8} width={rw} height={rh + 1.6} fill="#94a3b8" />
              <rect x={rx} y={ry} width={rw} height={rh} fill="#1e293b" />
              <line
                x1={rx}
                y1={ry + rh / 2}
                x2={rx + rw}
                y2={ry + rh / 2}
                stroke="#facc15"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
            </g>
          );
        }
        if (r.kind === 'asphalt_v') {
          return (
            <g key={idx}>
              <rect x={rx - 0.8} y={ry} width={rw + 1.6} height={rh} fill="#94a3b8" />
              <rect x={rx} y={ry} width={rw} height={rh} fill="#1e293b" />
              <line
                x1={rx + rw / 2}
                y1={ry}
                x2={rx + rw / 2}
                y2={ry + rh}
                stroke="#facc15"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
            </g>
          );
        }
        if (r.kind === 'crosswalk_h' || r.kind === 'crosswalk_v') {
          return <rect key={idx} x={rx} y={ry} width={rw} height={rh} fill="#f8fafc" opacity={0.88} />;
        }
        if (r.kind === 'river') {
          return (
            <g key={idx}>
              <rect x={rx - 1} y={ry} width={rw + 2} height={rh} fill="#78350f" opacity={0.65} />
              <rect x={rx} y={ry} width={rw} height={rh} fill={`url(#${gid}-river)`} />
              <line x1={rx + rw * 0.42} y1={ry + 2} x2={rx + rw * 0.42} y2={ry + rh - 2} stroke="#bae6fd" strokeWidth={0.9} strokeDasharray="5 4" opacity={0.75} />
            </g>
          );
        }
        if (r.kind === 'bridge') {
          return (
            <g key={idx}>
              <rect x={rx + 1.2} y={ry + 1.8} width={rw} height={rh} rx={1.5} fill="#0c4a6e" opacity={0.55} />
              <rect x={rx} y={ry} width={rw} height={rh} rx={1.5} fill="#92400e" stroke="#451a03" strokeWidth={0.6} />
              <rect x={rx} y={ry} width={rw} height={1.4} fill="#b45309" />
              <rect x={rx} y={ry + rh - 1.4} width={rw} height={1.4} fill="#78350f" />
            </g>
          );
        }
        if (r.kind === 'dirt_path') {
          return (
            <g key={idx}>
              <rect x={rx} y={ry} width={rw} height={rh} rx={3} fill="#92400e" opacity={0.85} />
              <rect x={rx + 0.8} y={ry + 0.8} width={Math.max(1, rw - 1.6)} height={Math.max(1, rh - 1.6)} rx={2.4} fill="#b45309" opacity={0.75} />
            </g>
          );
        }
        if (r.kind === 'cobble') {
          return (
            <g key={idx}>
              <rect x={rx + 0.8} y={ry + 1.2} width={rw} height={rh} rx={3} fill="#000000" opacity={0.22} />
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                rx={3}
                fill="#d6d3d1"
                stroke="#f5f5f4"
                strokeWidth={0.9}
              />
            </g>
          );
        }
        if (r.kind === 'plaza') {
          return (
            <g key={idx}>
              <rect x={rx + 0.9} y={ry + 1.3} width={rw} height={rh} rx={5} fill="#78350f" opacity={0.3} />
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                rx={5}
                fill="#fef3c7"
                stroke="#f59e0b"
                strokeWidth={1.3}
              />
            </g>
          );
        }
        if (r.kind === 'ice_sheet') {
          return (
            <g key={idx}>
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                rx={6}
                fill={`url(#${gid}-ice)`}
                stroke="#f0f9ff"
                strokeWidth={1.2}
              />
              <line x1={rx + rw * 0.18} y1={ry + rh * 0.25} x2={rx + rw * 0.45} y2={ry + rh * 0.12} stroke="#ffffff" strokeWidth={1.1} strokeLinecap="round" opacity={0.7} />
            </g>
          );
        }
        return <rect key={idx} x={rx} y={ry} width={rw} height={rh} fill="#94a3b8" opacity={0.9} />;
      })}

      {/* Decorations (flowerbeds, carpets, snowdrifts, moss) */}
      {map.decorations.map((d, idx) => (
        <circle
          key={`d-${idx}`}
          cx={d.x / 10}
          cy={d.y / 10}
          r={d.radius / 10}
          fill={d.color}
          opacity={0.48}
        />
      ))}

      {/* Obstacles drawn in 3D isometric/2.5D style to match ArenaScene.ts */}
      {map.obstacles.map((o) => {
        const ox = o.x / 10;
        const oy = o.y / 10;
        const ow = Math.max(2, o.width / 10);
        const oh = Math.max(2, o.height / 10);

        if (o.kind === 'city_block') {
          const isMarket = o.variant === 'market';
          return (
            <g key={o.id}>
              <rect x={ox + 1.2} y={oy + 1.8} width={ow} height={oh} rx={1.6} fill="#0f172a" opacity={0.35} />
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.5} fill="#cbd5e1" stroke="#f8fafc" strokeWidth={0.7} />
              <rect
                x={ox + 2.2}
                y={oy + 2.2}
                width={ow - 4.4}
                height={oh - 4.4}
                rx={1.2}
                fill={isMarket ? '#d6d3d1' : '#4ade80'}
              />
              {o.variant === 'residential' && (
                <>
                  <rect x={ox + 4} y={oy + 5.2} width={11} height={8} rx={1} fill="#7f1d1d" />
                  <rect x={ox + 4} y={oy + 3.6} width={11} height={7.6} rx={1} fill="#ef4444" />
                  <rect x={ox + 18} y={oy + 5.2} width={11} height={8} rx={1} fill="#1e3a8a" />
                  <rect x={ox + 18} y={oy + 3.6} width={11} height={7.6} rx={1} fill="#3b82f6" />
                  <rect x={ox + 32} y={oy + 5.2} width={11} height={8} rx={1} fill="#78350f" />
                  <rect x={ox + 32} y={oy + 3.6} width={11} height={7.6} rx={1} fill="#f59e0b" />
                </>
              )}
              {isMarket && (
                <>
                  <rect x={ox + 4} y={oy + 5} width={11} height={8} rx={1} fill="#115e59" />
                  <rect x={ox + 4} y={oy + 3.8} width={11} height={7.2} rx={1} fill="#14b8a6" />
                  <rect x={ox + 18} y={oy + 5} width={11} height={8} rx={1} fill="#9f1239" />
                  <rect x={ox + 18} y={oy + 3.8} width={11} height={7.2} rx={1} fill="#f43f5e" />
                  <rect x={ox + 32} y={oy + 5} width={11} height={8} rx={1} fill="#5b21b6" />
                  <rect x={ox + 32} y={oy + 3.8} width={11} height={7.2} rx={1} fill="#8b5cf6" />
                </>
              )}
              {o.variant === 'apartments' && (
                <>
                  <rect x={ox + 4} y={oy + 5.5} width={13} height={15} rx={1} fill="#1e293b" />
                  <rect x={ox + 4} y={oy + 3.2} width={13} height={14} rx={1} fill="#475569" />
                  <rect x={ox + 20} y={oy + 6.5} width={8} height={11} rx={1} fill="#0284c7" />
                  <rect x={ox + 20} y={oy + 5.2} width={8} height={10} rx={1} fill="#38bdf8" />
                  <rect x={ox + 31} y={oy + 5.5} width={13} height={15} rx={1} fill="#1e293b" />
                  <rect x={ox + 31} y={oy + 3.2} width={13} height={14} rx={1} fill="#64748b" />
                </>
              )}
              {o.variant === 'villa_park' && (
                <>
                  <rect x={ox + 4} y={oy + 4.8} width={12} height={8} rx={1} fill="#991b1b" />
                  <rect x={ox + 4} y={oy + 3.5} width={12} height={7.2} rx={1} fill="#dc2626" />
                  <rect x={ox + 4} y={oy + 13.8} width={12} height={7} rx={1} fill="#075985" />
                  <rect x={ox + 4} y={oy + 12.6} width={12} height={6.5} rx={1} fill="#0284c7" />
                  <rect x={ox + 18} y={oy + 5} width={16} height={15} rx={1} fill="#a16207" />
                  <rect x={ox + 18} y={oy + 3.4} width={16} height={14} rx={1} fill="#eab308" />
                  <circle cx={ox + 39} cy={oy + 11.4} r={3.6} fill="#14532d" />
                  <circle cx={ox + 38.6} cy={oy + 10.8} r={3.2} fill={`url(#${gid}-tree)`} />
                </>
              )}
            </g>
          );
        }

        if (o.kind === 'house') {
          return (
            <g key={o.id}>
              <rect x={ox + 1.1} y={oy + 1.6} width={ow} height={oh} rx={1.6} fill="#000000" opacity={0.3} />
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.5} fill="#d97706" stroke="#78350f" strokeWidth={0.6} />
              <rect x={ox + 0.8} y={oy + 0.8} width={ow - 1.6} height={oh - 2.6} rx={1} fill="#ea580c" />
              <line x1={ox + 1.8} y1={oy + oh * 0.45} x2={ox + ow - 1.8} y2={oy + oh * 0.45} stroke="#fed7aa" strokeWidth={0.8} />
            </g>
          );
        }

        if (o.kind === 'car') {
          return (
            <g key={o.id}>
              <rect x={ox + 0.7} y={oy + 1} width={ow} height={oh} rx={1.4} fill="#000000" opacity={0.35} />
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.4} fill={o.color ?? '#ef4444'} stroke="#0f172a" strokeWidth={0.5} />
              <rect x={ox + ow * 0.22} y={oy + oh * 0.16} width={ow * 0.56} height={oh * 0.62} rx={0.9} fill="#bae6fd" opacity={0.85} />
            </g>
          );
        }

        if (o.kind === 'tree' || o.kind === 'bush') {
          const r = Math.max(ow, oh) * 0.48;
          return (
            <g key={o.id}>
              <circle cx={ox + ow * 0.56} cy={oy + oh * 0.58} r={r} fill="#052e16" opacity={0.42} />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={r} fill={`url(#${gid}-tree)`} />
              <circle cx={ox + ow * 0.42} cy={oy + oh * 0.4} r={r * 0.42} fill="#86efac" opacity={0.6} />
            </g>
          );
        }

        if (o.kind === 'carousel') {
          return (
            <g key={o.id}>
              <circle cx={ox + ow * 0.54} cy={oy + oh * 0.56} r={ow / 2} fill="#000000" opacity={0.3} />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow / 2} fill="#f59e0b" stroke="#fef08a" strokeWidth={0.9} />
              <circle cx={ox + ow / 2} cy={oy + oh * 0.47} r={ow * 0.36} fill="#ef4444" />
              <circle cx={ox + ow / 2} cy={oy + oh * 0.45} r={ow * 0.19} fill="#38bdf8" />
            </g>
          );
        }

        if (o.kind === 'fountain') {
          return (
            <g key={o.id}>
              <circle cx={ox + ow * 0.54} cy={oy + oh * 0.56} r={ow / 2} fill="#000000" opacity={0.28} />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow / 2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.6} />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow * 0.36} fill="#0284c7" />
              <circle cx={ox + ow / 2} cy={oy + oh * 0.47} r={ow * 0.16} fill="#e0f2fe" />
            </g>
          );
        }

        if (o.kind === 'slide') {
          return (
            <g key={o.id}>
              <rect x={ox + 0.8} y={oy + 1.2} width={ow} height={oh} rx={1.5} fill="#000000" opacity={0.3} />
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.5} fill="#db2777" />
              <rect x={ox + 1.4} y={oy + 1.2} width={ow - 2.8} height={oh - 2.8} rx={1} fill="#fde047" />
            </g>
          );
        }

        if (o.kind === 'igloo') {
          return (
            <g key={o.id}>
              <circle cx={ox + ow * 0.54} cy={oy + oh * 0.56} r={ow * 0.48} fill="#0c4a6e" opacity={0.26} />
              <circle
                cx={ox + ow / 2}
                cy={oy + oh / 2}
                r={ow * 0.48}
                fill={`url(#${gid}-igloo)`}
                stroke="#7dd3fc"
                strokeWidth={0.8}
              />
              <circle cx={ox + ow * 0.4} cy={oy + oh * 0.38} r={ow * 0.15} fill="#ffffff" opacity={0.85} />
            </g>
          );
        }

        if (o.kind === 'ice_pillar') {
          return (
            <g key={o.id}>
              <rect x={ox + 0.8} y={oy + 1.2} width={ow} height={oh} rx={1.5} fill="#0c4a6e" opacity={0.32} />
              <rect
                x={ox}
                y={oy}
                width={ow}
                height={oh}
                rx={1.5}
                fill={`url(#${gid}-crystal)`}
                stroke="#e0f2fe"
                strokeWidth={0.8}
              />
            </g>
          );
        }

        if (o.kind === 'snow_mound') {
          return (
            <g key={o.id}>
              <rect x={ox + 0.8} y={oy + 1} width={ow} height={oh} rx={2.5} fill="#0c4a6e" opacity={0.2} />
              <rect
                x={ox}
                y={oy}
                width={ow}
                height={oh}
                rx={2.5}
                fill="#f8fafc"
                stroke="#bae6fd"
                strokeWidth={0.7}
              />
            </g>
          );
        }

        if (o.kind === 'temple') {
          return (
            <g key={o.id}>
              <rect x={ox + 1} y={oy + 1.4} width={ow} height={oh} rx={1} fill="#000000" opacity={0.36} />
              <rect x={ox} y={oy} width={ow} height={oh} rx={1} fill="#78716c" />
              <rect x={ox + 1.5} y={oy + 1.2} width={ow - 3} height={oh - 3} rx={0.8} fill="#a8a29e" />
              <rect x={ox + 2.8} y={oy + 2.4} width={Math.max(1, ow - 5.6)} height={Math.max(1, oh - 5.6)} rx={0.6} fill="#d6d3d1" />
            </g>
          );
        }

        return (
          <g key={o.id}>
            <rect x={ox + 0.7} y={oy + 1} width={ow} height={oh} rx={1.2} fill="#000000" opacity={0.28} />
            <rect
              x={ox}
              y={oy}
              width={ow}
              height={oh}
              rx={1.2}
              fill={o.color ?? map.theme.borderColor}
              stroke="#ffffff"
              strokeOpacity={0.25}
              strokeWidth={0.4}
            />
          </g>
        );
      })}

      {/* Perimeter frame */}
      <rect
        x={0.7}
        y={0.7}
        width={vw - 1.4}
        height={vh - 1.4}
        fill="none"
        stroke={map.theme.borderColor}
        strokeWidth={1.6}
      />
    </svg>
  );
}

export function MapSelectionModal({
  open,
  selectedMapId,
  onSelect,
  onClose,
}: MapSelectionModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-md">
      <div className="glass-modal max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Choose Ground Theme</h2>
            <p className="text-xs text-slate-200/80">
              Select the arena ground style for your match (or Random).
            </p>
          </div>
          <button
            onClick={onClose}
            className="glass-btn rounded-xl p-1.5 text-slate-200 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            onClick={() => {
              onSelect('random');
              onClose();
            }}
            className={`flex flex-col items-start rounded-2xl border p-3.5 text-left backdrop-blur-md transition ${
              selectedMapId === 'random'
                ? 'border-cyan-300 bg-cyan-400/20 shadow-[0_0_24px_rgba(34,211,238,0.18)]'
                : 'glass-subcard hover:border-white/40'
            }`}
          >
            <div className="glass-subcard mb-2 flex h-24 w-full items-center justify-center rounded-lg border-dashed border-cyan-300/45">
              <Shuffle className="h-8 w-8 text-cyan-300" />
            </div>
            <div className="flex w-full items-center justify-between">
              <span className="font-bold text-white">Random Ground</span>
              {selectedMapId === 'random' && <Check className="h-4 w-4 text-cyan-300" />}
            </div>
            <p className="mt-1 text-xs text-slate-200/85">
              Surprise players with any of the 5 ground styles when the match starts.
            </p>
          </button>

          {MAP_LIST.map((map) => {
            const selected = selectedMapId === map.id;
            return (
              <button
                key={map.id}
                onClick={() => {
                  onSelect(map.id);
                  onClose();
                }}
                className={`flex flex-col items-start rounded-2xl border p-3.5 text-left backdrop-blur-md transition ${
                  selected
                    ? 'border-cyan-300 bg-cyan-400/20 shadow-[0_0_24px_rgba(34,211,238,0.18)]'
                    : 'glass-subcard hover:border-white/40'
                }`}
              >
                <GroundThumbnail map={map} />
                <div className="mt-2.5 flex w-full items-center justify-between">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                    <MapPin className="h-3.5 w-3.5 text-amber-400" />
                    {map.name}
                  </span>
                  {selected && <Check className="h-4 w-4 text-cyan-300" />}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-200/85">
                  {map.description}
                </p>
                <span className="glass-subcard mt-2 rounded-md px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                  {map.theme.ambientLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
