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
  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className={`${className} rounded-lg border border-white/20 shadow-inner`}
      aria-hidden="true"
    >
      <rect width={vw} height={vh} fill={map.theme.groundColor} />

      {/* Ground regions (roads, crosswalks, rivers, bridges, cobble, plazas, ice) */}
      {map.groundRegions.map((r, idx) => {
        const rx = r.x / 10;
        const ry = r.y / 10;
        const rw = r.width / 10;
        const rh = r.height / 10;
        if (r.kind === 'asphalt_h') {
          return (
            <g key={idx}>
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
          return <rect key={idx} x={rx} y={ry} width={rw} height={rh} fill="#f8fafc" opacity={0.85} />;
        }
        if (r.kind === 'river') {
          return (
            <g key={idx}>
              <rect x={rx} y={ry} width={rw} height={rh} fill="#0284c7" />
              <rect x={rx + rw * 0.2} y={ry} width={rw * 0.6} height={rh} fill="#38bdf8" opacity={0.6} />
            </g>
          );
        }
        if (r.kind === 'bridge') {
          return (
            <g key={idx}>
              <rect x={rx} y={ry} width={rw} height={rh} rx={1.5} fill="#78350f" />
              <rect x={rx} y={ry} width={rw} height={1.4} fill="#92400e" />
              <rect x={rx} y={ry + rh - 1.4} width={rw} height={1.4} fill="#92400e" />
            </g>
          );
        }
        if (r.kind === 'dirt_path') {
          return <rect key={idx} x={rx} y={ry} width={rw} height={rh} rx={3} fill="#b45309" opacity={0.75} />;
        }
        if (r.kind === 'cobble') {
          return (
            <rect
              key={idx}
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              rx={3}
              fill="#d6d3d1"
              stroke="#a8a29e"
              strokeWidth={1}
            />
          );
        }
        if (r.kind === 'plaza') {
          return (
            <rect
              key={idx}
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              rx={5}
              fill="#fef3c7"
              stroke="#f59e0b"
              strokeWidth={1.5}
            />
          );
        }
        if (r.kind === 'ice_sheet') {
          return (
            <rect
              key={idx}
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              rx={6}
              fill="#bae6fd"
              stroke="#f0f9ff"
              strokeWidth={1.4}
            />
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
          opacity={0.5}
        />
      ))}

      {/* Obstacles drawn to match ArenaScene.ts */}
      {map.obstacles.map((o) => {
        const ox = o.x / 10;
        const oy = o.y / 10;
        const ow = Math.max(2, o.width / 10);
        const oh = Math.max(2, o.height / 10);

        if (o.kind === 'city_block') {
          const isMarket = o.variant === 'market';
          return (
            <g key={o.id}>
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.5} fill="#94a3b8" stroke="#e2e8f0" strokeWidth={0.8} />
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
                  <rect x={ox + 4} y={oy + 4} width={11} height={8} rx={1} fill="#dc2626" />
                  <rect x={ox + 18} y={oy + 4} width={11} height={8} rx={1} fill="#2563eb" />
                  <rect x={ox + 32} y={oy + 4} width={11} height={8} rx={1} fill="#d97706" />
                </>
              )}
              {isMarket && (
                <>
                  <rect x={ox + 4} y={oy + 4} width={11} height={8} rx={1} fill="#0f766e" />
                  <rect x={ox + 18} y={oy + 4} width={11} height={8} rx={1} fill="#e11d48" />
                  <rect x={ox + 32} y={oy + 4} width={11} height={8} rx={1} fill="#7c3aed" />
                </>
              )}
              {o.variant === 'apartments' && (
                <>
                  <rect x={ox + 4} y={oy + 4} width={13} height={15} rx={1} fill="#334155" />
                  <rect x={ox + 20} y={oy + 6} width={8} height={11} rx={1} fill="#38bdf8" />
                  <rect x={ox + 31} y={oy + 4} width={13} height={15} rx={1} fill="#475569" />
                </>
              )}
              {o.variant === 'villa_park' && (
                <>
                  <rect x={ox + 4} y={oy + 4} width={12} height={8} rx={1} fill="#b91c1c" />
                  <rect x={ox + 4} y={oy + 13} width={12} height={7} rx={1} fill="#0369a1" />
                  <rect x={ox + 18} y={oy + 4} width={16} height={15} rx={1} fill="#ca8a04" />
                  <circle cx={ox + 39} cy={oy + 11} r={3.5} fill="#15803d" />
                </>
              )}
            </g>
          );
        }

        if (o.kind === 'house') {
          return (
            <g key={o.id}>
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.5} fill="#fef3c7" stroke="#78350f" strokeWidth={0.7} />
              <rect x={ox + 1} y={oy + 1} width={ow - 2} height={oh - 2.5} rx={1} fill="#c2410c" />
              <line x1={ox + 2} y1={oy + oh / 2} x2={ox + ow - 2} y2={oy + oh / 2} stroke="#fef3c7" strokeWidth={0.7} />
            </g>
          );
        }

        if (o.kind === 'car') {
          return (
            <rect
              key={o.id}
              x={ox}
              y={oy}
              width={ow}
              height={oh}
              rx={1.4}
              fill={o.color ?? '#ef4444'}
              stroke="#0f172a"
              strokeWidth={0.6}
            />
          );
        }

        if (o.kind === 'tree' || o.kind === 'bush') {
          return (
            <g key={o.id}>
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={Math.max(ow, oh) * 0.48} fill="#14532d" />
              <circle cx={ox + ow * 0.45} cy={oy + oh * 0.44} r={Math.max(ow, oh) * 0.34} fill="#22c55e" />
            </g>
          );
        }

        if (o.kind === 'carousel') {
          return (
            <g key={o.id}>
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow / 2} fill="#fbbf24" stroke="#fef08a" strokeWidth={0.9} />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow * 0.34} fill="#ef4444" />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow * 0.18} fill="#3b82f6" />
            </g>
          );
        }

        if (o.kind === 'fountain') {
          return (
            <g key={o.id}>
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow / 2} fill="#94a3b8" />
              <circle cx={ox + ow / 2} cy={oy + oh / 2} r={ow * 0.35} fill="#38bdf8" />
            </g>
          );
        }

        if (o.kind === 'slide') {
          return (
            <g key={o.id}>
              <rect x={ox} y={oy} width={ow} height={oh} rx={1.5} fill="#ec4899" />
              <rect x={ox + 1.5} y={oy + 1.5} width={ow - 3} height={oh - 3} rx={1} fill="#fde047" />
            </g>
          );
        }

        if (o.kind === 'igloo') {
          return (
            <circle
              key={o.id}
              cx={ox + ow / 2}
              cy={oy + oh / 2}
              r={ow * 0.48}
              fill="#f8fafc"
              stroke="#7dd3fc"
              strokeWidth={0.9}
            />
          );
        }

        if (o.kind === 'ice_pillar') {
          return (
            <rect
              key={o.id}
              x={ox}
              y={oy}
              width={ow}
              height={oh}
              rx={1.5}
              fill="#38bdf8"
              stroke="#e0f2fe"
              strokeWidth={0.8}
            />
          );
        }

        if (o.kind === 'snow_mound') {
          return (
            <rect
              key={o.id}
              x={ox}
              y={oy}
              width={ow}
              height={oh}
              rx={2.5}
              fill="#f1f5f9"
              stroke="#bae6fd"
              strokeWidth={0.7}
            />
          );
        }

        if (o.kind === 'temple') {
          return (
            <g key={o.id}>
              <rect x={ox} y={oy} width={ow} height={oh} rx={1} fill="#78716c" />
              <rect x={ox + 1.8} y={oy + 1.8} width={ow - 3.6} height={oh - 3.6} rx={0.8} fill="#a8a29e" />
            </g>
          );
        }

        return (
          <rect
            key={o.id}
            x={ox}
            y={oy}
            width={ow}
            height={oh}
            rx={1.2}
            fill={o.color ?? map.theme.borderColor}
            opacity={0.92}
          />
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
