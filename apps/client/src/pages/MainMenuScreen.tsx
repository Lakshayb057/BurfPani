import { useState } from 'react';
import {
  Play,
  PlusSquare,
  LogIn,
  Palette,
  User,
  History,
  Trophy,
  Settings,
  LogOut,
  Wifi,
  WifiOff,
  Sparkles,
} from 'lucide-react';
import { ArcadeBackdrop, BrandTitle } from '../components/ArcadeDecor';
import { MascotPreview } from '../components/MascotPreview';
import { SettingsModal } from '../components/SettingsModal';
import { useGame } from '../context/GameContext';

export function MainMenuScreen() {
  const { user, socketConnected, setScreen, logout, findPublicMatch } = useGame();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickMatching, setQuickMatching] = useState(false);
  const [showcasePose, setShowcasePose] = useState<'action' | 'frozen' | 'victory'>('action');

  if (!user) return null;

  const handleQuickPlay = async () => {
    setQuickMatching(true);
    try {
      await findPublicMatch();
    } catch {
      // Error banner is displayed by GameContext
    } finally {
      setQuickMatching(false);
    }
  };

  return (
    <ArcadeBackdrop>
      <div className="mx-auto max-w-6xl px-4 py-7">
        {/* Top Player Header */}
        <header className="arcade-card mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
          <div className="flex items-center gap-4">
            <BrandTitle size="sm" />
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                socketConnected
                  ? 'border border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                  : 'border border-amber-400/30 bg-amber-500/15 text-amber-300'
              }`}
            >
              {socketConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {socketConnected ? 'Server Online' : 'Connecting...'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="glass-subcard flex items-center gap-2.5 rounded-xl px-3 py-1.5">
              <MascotPreview
                mascot="pani"
                color={user.customization.paniColor}
                state="idle"
                size={34}
                animate={false}
              />
              <div className="text-left">
                <div className="text-sm font-black text-white">{user.username}</div>
                <div className="text-[11px] font-semibold text-cyan-200">
                  {user.isGuest ? 'Guest Explorer' : `${user.statistics.totalScore} pts • ${user.statistics.matchesWon} wins`}
                </div>
              </div>
            </div>
            <button
              onClick={() => void logout()}
              className="glass-btn rounded-xl p-2.5 text-slate-200 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Primary Play & Mode Tiles */}
          <div className="space-y-4 lg:col-span-8">
            {user.isGuest ? (
              <>
                <button
                  onClick={() => void handleQuickPlay()}
                  disabled={quickMatching}
                  className="group relative flex w-full items-center justify-between overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-r from-cyan-400/90 via-sky-400/85 to-blue-500/90 p-6 text-left text-slate-950 shadow-2xl shadow-cyan-500/25 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
                >
                  <div className="relative z-10">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-slate-950">
                      <Sparkles className="h-3 w-3" /> Guest Perpetual Arena
                    </div>
                    <div className="mt-2 text-3xl font-black tracking-tight">
                      {quickMatching ? 'Joining Open Arena...' : 'Play Random Public Room'}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900/85">
                      Drop into a live public match anytime • Endless 10s auto-restarts
                    </div>
                  </div>

                  <div className="relative z-10 flex items-center gap-3">
                    <div className="hidden items-center sm:flex">
                      <MascotPreview mascot="barf" color={user.customization.barfColor} state="chasing" size={76} />
                      <MascotPreview mascot="pani" color={user.customization.paniColor} state="running" size={76} />
                    </div>
                    <div className="rounded-2xl bg-slate-950/15 p-3 transition group-hover:scale-110">
                      <Play className="h-9 w-9 fill-slate-950" />
                    </div>
                  </div>
                </button>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    onClick={() => setScreen('customize')}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-purple-400/60"
                  >
                    <div className="rounded-2xl bg-purple-500/20 p-3 text-purple-300 ring-1 ring-purple-400/30 transition group-hover:scale-105">
                      <Palette className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Customize Character</div>
                      <div className="text-xs text-slate-200/75">Style both BARF &amp; PANI mascots</div>
                    </div>
                  </button>

                  <button
                    onClick={() => setSettingsOpen(true)}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-slate-400/60"
                  >
                    <div className="rounded-2xl bg-slate-700/50 p-3 text-slate-200 ring-1 ring-white/15 transition group-hover:scale-105">
                      <Settings className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Settings</div>
                      <div className="text-xs text-slate-200/75">Audio sliders &amp; controls</div>
                    </div>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <button
                    onClick={() => setScreen('create-room')}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-br from-emerald-400/90 via-teal-400/85 to-cyan-500/90 p-6 text-left text-slate-950 shadow-2xl shadow-emerald-500/20 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105"
                  >
                    <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-slate-950">
                      <PlusSquare className="h-3.5 w-3.5" /> Host Private Lobby
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <div className="text-2xl font-black tracking-tight">Create Room</div>
                        <div className="mt-1 text-xs font-semibold text-slate-900/85">
                          Generate a unique Room ID &amp; pick ground theme
                        </div>
                      </div>
                      <div className="rounded-2xl bg-slate-950/15 p-2.5 transition group-hover:scale-110">
                        <PlusSquare className="h-7 w-7" />
                      </div>
                    </div>
                  </button>

                  <button
                    onClick={() => setScreen('join-room')}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-br from-cyan-400/90 via-sky-400/85 to-indigo-500/90 p-6 text-left text-slate-950 shadow-2xl shadow-cyan-500/20 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105"
                  >
                    <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-slate-950">
                      <LogIn className="h-3.5 w-3.5" /> Invite Code
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <div className="text-2xl font-black tracking-tight">Join Room</div>
                        <div className="mt-1 text-xs font-semibold text-slate-900/85">
                          Enter a friend&apos;s 6-character Room ID
                        </div>
                      </div>
                      <div className="rounded-2xl bg-slate-950/15 p-2.5 transition group-hover:scale-110">
                        <LogIn className="h-7 w-7" />
                      </div>
                    </div>
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    onClick={() => setScreen('customize')}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-purple-400/60"
                  >
                    <div className="rounded-2xl bg-purple-500/20 p-3 text-purple-300 ring-1 ring-purple-400/30 transition group-hover:scale-105">
                      <Palette className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Customize Character</div>
                      <div className="text-xs text-slate-200/75">Style both BARF &amp; PANI mascots</div>
                    </div>
                  </button>

                  <button
                    onClick={() => setScreen('profile')}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-indigo-400/60"
                  >
                    <div className="rounded-2xl bg-indigo-500/20 p-3 text-indigo-300 ring-1 ring-indigo-400/30 transition group-hover:scale-105">
                      <User className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Profile</div>
                      <div className="text-xs text-slate-200/75">Account &amp; personal milestones</div>
                    </div>
                  </button>

                  <button
                    onClick={() => setScreen('history')}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-pink-400/60"
                  >
                    <div className="rounded-2xl bg-pink-500/20 p-3 text-pink-300 ring-1 ring-pink-400/30 transition group-hover:scale-105">
                      <History className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Statistics &amp; History</div>
                      <div className="text-xs text-slate-200/75">Past matches &amp; survival records</div>
                    </div>
                  </button>

                  <button
                    onClick={() => setScreen('leaderboard')}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-yellow-400/60"
                  >
                    <div className="rounded-2xl bg-yellow-500/20 p-3 text-yellow-300 ring-1 ring-yellow-400/30 transition group-hover:scale-105">
                      <Trophy className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Leaderboard</div>
                      <div className="text-xs text-slate-200/75">Top global scorers &amp; chasers</div>
                    </div>
                  </button>

                  <button
                    onClick={() => setSettingsOpen(true)}
                    className="arcade-card group flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-slate-400/60 sm:col-span-2"
                  >
                    <div className="rounded-2xl bg-slate-700/50 p-3 text-slate-200 ring-1 ring-white/15 transition group-hover:scale-105">
                      <Settings className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-extrabold text-white">Settings</div>
                      <div className="text-xs text-slate-200/75">Audio sliders &amp; controls</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Interactive Squad Showcase */}
          <div className="arcade-card flex flex-col justify-between rounded-3xl p-5 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-100">
                  Your Arena Mascots
                </h3>
                <div className="glass-subcard flex gap-1 rounded-lg p-1 text-[10px] font-bold">
                  {(['action', 'frozen', 'victory'] as const).map((pose) => (
                    <button
                      key={pose}
                      onClick={() => setShowcasePose(pose)}
                      className={`rounded-md px-2 py-0.5 capitalize ${
                        showcasePose === pose
                          ? 'bg-cyan-400 text-slate-950'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      {pose}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-200/80">
                Your team role decides which mascot enters the ground.
              </p>
            </div>

            <div className="my-4 grid grid-cols-2 gap-3">
              <div className="glass-subcard flex flex-col items-center rounded-2xl border-rose-300/30 bg-gradient-to-b from-rose-500/20 to-slate-900/25 p-3.5">
                <MascotPreview
                  mascot="barf"
                  color={user.customization.barfColor}
                  state={showcasePose === 'victory' ? 'victory' : 'chasing'}
                  size={104}
                />
                <span className="mt-1 text-xs font-black text-rose-200">❄ BARF</span>
                <span className="text-[11px] capitalize text-slate-200/80">
                  {user.customization.barfColor}
                </span>
              </div>
              <div className="glass-subcard flex flex-col items-center rounded-2xl border-cyan-300/30 bg-gradient-to-b from-cyan-500/20 to-slate-900/25 p-3.5">
                <MascotPreview
                  mascot="pani"
                  color={user.customization.paniColor}
                  state={
                    showcasePose === 'frozen'
                      ? 'frozen'
                      : showcasePose === 'victory'
                        ? 'victory'
                        : 'running'
                  }
                  size={104}
                />
                <span className="mt-1 text-xs font-black text-cyan-200">💧 PANI</span>
                <span className="text-[11px] capitalize text-slate-200/80">
                  {user.customization.paniColor}
                </span>
              </div>
            </div>

            <button
              onClick={() => setScreen('customize')}
              className="glass-btn w-full rounded-xl bg-gradient-to-r from-purple-500/25 to-cyan-500/25 py-2.5 text-xs font-black text-white transition"
            >
              Customize Mascot Colors
            </button>
          </div>
        </div>
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </ArcadeBackdrop>
  );
}
