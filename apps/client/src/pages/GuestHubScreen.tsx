import { useState, type FormEvent } from 'react';
import { MAP_LIST, MAPS, type MapId } from '@barf-pani/shared';
import {
  Check,
  LogOut,
  Play,
  Settings,
  Shuffle,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArcadeBackdrop } from '../components/ArcadeDecor';
import { GroundThumbnail } from '../components/MapSelectionModal';
import { MascotPreview } from '../components/MascotPreview';
import { useGame } from '../context/GameContext';
import { audioManager } from '../game/AudioManager';

export function GuestHubScreen() {
  const {
    user,
    room,
    findPublicMatch,
    cancelMatchmaking,
    updateGuestName,
    logout,
  } = useGame();

  const [selectedMapId, setSelectedMapId] = useState<MapId | 'random'>('random');
  const [settingUp, setSettingUp] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Settings Modal state
  const [audio, setAudio] = useState(() => audioManager.getSettings());
  const [draftName, setDraftName] = useState(user?.username ?? '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg, setNameMsg] = useState<string | null>(null);
  const [nameErr, setNameErr] = useState<string | null>(null);

  if (!user) return null;

  const isQueuing = settingUp || Boolean(room && room.visibility === 'public');
  const connectedCount = room?.players.length ?? 0;
  const minPlayers = room?.settings.minPlayers ?? 4;
  const selectedLabel =
    selectedMapId === 'random' ? 'Random Ground' : MAPS[selectedMapId]?.name ?? 'Selected Ground';

  const handleStartMatch = async () => {
    if (isQueuing) return;
    setSettingUp(true);
    try {
      await findPublicMatch(selectedMapId);
    } catch {
      setSettingUp(false);
    }
  };

  const handleCancelSetup = () => {
    setSettingUp(false);
    cancelMatchmaking();
  };

  const updateAudio = (patch: Partial<typeof audio>) => {
    setAudio(audioManager.updateSettings(patch));
  };

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    setNameErr(null);
    setNameMsg(null);
    setNameSaving(true);
    try {
      await updateGuestName(draftName);
      setNameMsg('Name updated!');
    } catch (err) {
      setNameErr(err instanceof Error ? err.message : 'Could not update name');
    } finally {
      setNameSaving(false);
    }
  };

  const openSettings = () => {
    setDraftName(user.username);
    setNameErr(null);
    setNameMsg(null);
    setSettingsOpen(true);
  };

  return (
    <ArcadeBackdrop>
      <div className="animate-popup-in relative flex min-h-screen flex-col justify-between p-4 sm:p-6">
        {/* TOP-LEFT: Mascot + Filled Name + Settings Gear Icon */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="arcade-card flex items-center gap-2.5 rounded-2xl px-3.5 py-2">
              <MascotPreview
                mascot="pani"
                color={user.customization.paniColor}
                state="idle"
                size={36}
                animate={false}
              />
              <span className="text-sm font-black tracking-wide text-white">
                {user.username}
              </span>
            </div>

            <button
              onClick={openSettings}
              className="glass-btn flex h-12 w-12 items-center justify-center rounded-2xl text-white transition hover:border-cyan-300/60"
              title="Settings"
              aria-label="Guest Settings"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* MIDDLE: Left Vertical Ground List + Center Mascot / Circular "Setting up ground" */}
        <div className="my-6 grid flex-1 items-center gap-6 lg:grid-cols-12">
          {/* Left Side: Vertical Ground List (one below another) */}
          <div className="arcade-card flex flex-col gap-2 rounded-3xl p-3 lg:col-span-4 xl:col-span-3">
            <button
              type="button"
              disabled={isQueuing}
              onClick={() => setSelectedMapId('random')}
              className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition disabled:opacity-60 ${
                selectedMapId === 'random'
                  ? 'border-cyan-300 bg-cyan-400/25 text-white shadow-lg shadow-cyan-500/15'
                  : 'glass-subcard text-slate-200 hover:border-white/40'
              }`}
            >
              <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-950/50">
                <Shuffle className="h-5 w-5 text-cyan-300" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-black">Random Ground</div>
                <div className="text-[10px] font-semibold text-slate-300">5-Min Match</div>
              </div>
            </button>

            {MAP_LIST.map((m) => {
              const active = selectedMapId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={isQueuing}
                  onClick={() => setSelectedMapId(m.id)}
                  className={`flex items-center gap-3 rounded-2xl border p-2 text-left transition disabled:opacity-60 ${
                    active
                      ? 'border-cyan-300 bg-cyan-400/25 text-white shadow-lg shadow-cyan-500/15'
                      : 'glass-subcard text-slate-200 hover:border-white/40'
                  }`}
                >
                  <GroundThumbnail map={m} className="h-11 w-16 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black">{m.name}</div>
                    <div className="text-[10px] font-semibold text-slate-300">5-Min Match</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Center: Mascot Showcase OR Circular Progress Bar ("Setting up ground") + Cancel */}
          <div className="flex flex-col items-center justify-center lg:col-span-8 xl:col-span-9">
            {isQueuing ? (
              <div className="arcade-card animate-popup-in flex flex-col items-center rounded-3xl px-10 py-8 text-center">
                {/* Circular Progress Bar */}
                <div className="relative flex h-28 w-28 items-center justify-center">
                  <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="8"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray="264"
                      strokeDashoffset={
                        connectedCount > 0
                          ? Math.max(24, 264 - (connectedCount / minPlayers) * 264)
                          : 165
                      }
                      className="origin-center animate-spin"
                      style={{ animationDuration: '1.8s' }}
                    />
                  </svg>
                  <span className="absolute font-mono text-sm font-black text-cyan-200">
                    {connectedCount}/{minPlayers}
                  </span>
                </div>

                <div className="mt-4 text-lg font-black tracking-wide text-white">
                  Setting up ground...
                </div>
                <div className="mt-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
                  {selectedLabel}
                </div>

                <button
                  onClick={handleCancelSetup}
                  className="glass-btn mt-5 inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black text-rose-200 transition hover:border-rose-400/50 hover:bg-rose-500/20"
                >
                  <X className="h-4 w-4" /> Cancel
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center">
                <div className="flex items-end justify-center gap-4">
                  <MascotPreview
                    mascot="barf"
                    color={user.customization.barfColor}
                    state="chasing"
                    size={150}
                  />
                  <MascotPreview
                    mascot="pani"
                    color={user.customization.paniColor}
                    state="running"
                    size={150}
                    facing="left"
                  />
                </div>
                <div className="glass-subcard mt-4 rounded-2xl px-5 py-2 text-xs font-black uppercase tracking-wider text-cyan-200">
                  {selectedLabel} • 5:00
                </div>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-RIGHT: Start Match Button */}
        <div className="flex justify-end">
          <button
            onClick={() => void handleStartMatch()}
            disabled={isQueuing}
            className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 px-8 py-4 text-base font-black text-slate-950 shadow-2xl shadow-cyan-500/30 transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-5 w-5 fill-slate-950" />
            {isQueuing ? 'Setting up ground...' : 'Start Match'}
          </button>
        </div>
      </div>

      {/* Guest Settings Modal: Music Control, Change Name, Exit */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md">
          <div className="glass-modal animate-popup-in w-full max-w-md rounded-3xl p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-black text-white">Settings</h2>
              <button
                onClick={() => setSettingsOpen(false)}
                className="glass-btn rounded-xl p-1.5 text-slate-200 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Change Name */}
              <form onSubmit={(e) => void handleSaveName(e)} className="glass-subcard rounded-2xl p-4">
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-200">
                  Change Name (Unique)
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    minLength={2}
                    maxLength={20}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="glass-input flex-1 rounded-xl px-3 py-2 text-sm font-semibold"
                  />
                  <button
                    type="submit"
                    disabled={nameSaving}
                    className="flex items-center gap-1 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    {nameSaving ? '...' : 'Save'}
                  </button>
                </div>
                {nameErr && <div className="mt-2 text-xs font-semibold text-rose-300">{nameErr}</div>}
                {nameMsg && (
                  <div className="mt-2 text-xs font-semibold text-emerald-300">{nameMsg}</div>
                )}
              </form>

              {/* Music & Sound Control */}
              <div className="glass-subcard rounded-2xl p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Music &amp; Audio</span>
                  <button
                    onClick={() => updateAudio({ muted: !audio.muted })}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold ${
                      audio.muted
                        ? 'border border-rose-400/35 bg-rose-500/25 text-rose-200'
                        : 'border border-cyan-400/35 bg-cyan-500/25 text-cyan-200'
                    }`}
                  >
                    {audio.muted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    {audio.muted ? 'Muted' : 'Audio On'}
                  </button>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs text-slate-200/80">
                    <span>Music Volume</span>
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
                    <span>SFX Volume</span>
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
              </div>

              {/* Exit Button */}
              <button
                onClick={() => void logout()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/20 py-3 text-sm font-black text-rose-100 transition hover:bg-rose-500/30"
              >
                <LogOut className="h-4 w-4" />
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </ArcadeBackdrop>
  );
}
