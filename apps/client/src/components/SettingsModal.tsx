import { useState } from 'react';
import { Volume2, VolumeX, X, Keyboard, Smartphone, LogOut } from 'lucide-react';
import { audioManager } from '../game/AudioManager';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  inMatch?: boolean;
  onLeaveMatch?: () => void;
  inline?: boolean;
}

export function SettingsModal({
  open,
  onClose,
  inMatch = false,
  onLeaveMatch,
  inline = false,
}: SettingsModalProps) {
  const [audio, setAudio] = useState(() => audioManager.getSettings());

  if (!open && !inline) return null;

  const updateAudio = (patch: Partial<typeof audio>) => {
    setAudio(audioManager.updateSettings(patch));
  };

  const card = (
    <div className="glass-modal w-full max-w-md rounded-3xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">
            {inMatch ? 'Match Paused & Settings' : 'Game Settings'}
          </h2>
          <button
            onClick={onClose}
            className="glass-btn rounded-xl p-1.5 text-slate-200 hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5">
          <div className="glass-subcard rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-100">Audio Controls</span>
              <button
                onClick={() => updateAudio({ muted: !audio.muted })}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold backdrop-blur ${
                  audio.muted
                    ? 'border border-rose-400/35 bg-rose-500/25 text-rose-200'
                    : 'border border-cyan-400/35 bg-cyan-500/25 text-cyan-200'
                }`}
              >
                {audio.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {audio.muted ? 'Muted' : 'Audio On'}
              </button>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-slate-200/80">
                <span>Sound Effects (SFX)</span>
                <span>{Math.round(audio.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.sfxVolume}
                onChange={(e) => updateAudio({ sfxVolume: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="mt-3 block space-y-1">
              <div className="flex justify-between text-xs text-slate-200/80">
                <span>Ambient Music</span>
                <span>{Math.round(audio.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.musicVolume}
                onChange={(e) => updateAudio({ musicVolume: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="mt-3 block space-y-1">
              <div className="flex justify-between text-xs text-slate-200/80">
                <span>Touch Controls Opacity</span>
                <span>{Math.round(audio.controlsOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={audio.controlsOpacity}
                onChange={(e) => updateAudio({ controlsOpacity: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
          </div>

          <div className="glass-subcard rounded-2xl p-4 text-xs text-slate-200">
            <div className="mb-2 font-semibold text-white">Controls</div>
            <div className="flex items-center gap-2 py-1">
              <Keyboard className="h-4 w-4 text-cyan-400" />
              <span>Desktop: W A S D or Arrow Keys to move, ESC for menu</span>
            </div>
            <div className="flex items-center gap-2 py-1">
              <Smartphone className="h-4 w-4 text-cyan-400" />
              <span>Mobile: On-screen virtual joystick</span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-400"
            >
              {inMatch ? 'Resume' : 'Back to Home'}
            </button>
            {inMatch && onLeaveMatch && (
              <button
                onClick={onLeaveMatch}
                className="flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-300 hover:bg-red-500/25"
              >
                <LogOut className="h-4 w-4" />
                Leave Match
              </button>
            )}
          </div>
        </div>
      </div>
  );

  if (inline) {
    return <div className="flex w-full justify-center">{card}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-md">
      {card}
    </div>
  );
}
