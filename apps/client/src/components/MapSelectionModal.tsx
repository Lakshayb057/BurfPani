import { MAP_LIST, type MapDefinition, type MapId } from '@barf-pani/shared';
import { Shuffle, X, MapPin, Check } from 'lucide-react';

interface MapSelectionModalProps {
  open: boolean;
  selectedMapId: MapId | 'random';
  onSelect: (mapId: MapId | 'random') => void;
  onClose: () => void;
}

export function GroundThumbnail({ map }: { map: MapDefinition }) {
  const vw = map.dimensions.width / 10;
  const vh = map.dimensions.height / 10;
  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className="h-24 w-full rounded-lg border border-white/15 shadow-inner"
      aria-hidden="true"
    >
      <rect width={vw} height={vh} fill={map.theme.groundColor} />
      {map.groundRegions.map((r, idx) => {
        let fill = '#cbd5e1';
        if (r.kind === 'sidewalk') fill = '#94a3b8';
        else if (r.kind === 'asphalt_h' || r.kind === 'asphalt_v') fill = '#1e293b';
        else if (r.kind === 'crosswalk_h' || r.kind === 'crosswalk_v') fill = '#f8fafc';
        else if (r.kind === 'dirt_path') fill = '#b45309';
        else if (r.kind === 'river') fill = '#0284c7';
        else if (r.kind === 'bridge') fill = '#78350f';
        else if (r.kind === 'cobble') fill = '#d6d3d1';
        else if (r.kind === 'plaza') fill = '#fef3c7';
        else if (r.kind === 'ice_sheet') fill = '#bae6fd';
        return (
          <rect
            key={idx}
            x={r.x / 10}
            y={r.y / 10}
            width={r.width / 10}
            height={r.height / 10}
            fill={fill}
            opacity={0.9}
          />
        );
      })}
      {map.obstacles.map((o) => (
        <rect
          key={o.id}
          x={o.x / 10}
          y={o.y / 10}
          width={Math.max(4, o.width / 10)}
          height={Math.max(4, o.height / 10)}
          rx={2}
          fill={
            o.kind === 'city_block'
              ? '#4ade80'
              : o.color ?? map.theme.borderColor
          }
          stroke={o.kind === 'city_block' ? '#cbd5e1' : undefined}
          strokeWidth={o.kind === 'city_block' ? 1.5 : 0}
          opacity={0.9}
        />
      ))}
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
