import { useState } from 'react';
import {
  PlusSquare,
  LogIn,
  Palette,
  User,
  History,
  Trophy,
  Settings,
  LogOut,
  Crown,
} from 'lucide-react';
import { ArcadeBackdrop } from '../components/ArcadeDecor';
import { MascotPreview } from '../components/MascotPreview';
import { SettingsModal } from '../components/SettingsModal';
import { useGame } from '../context/GameContext';
import { GuestHubScreen } from './GuestHubScreen';
import { CreateRoomPanel, JoinRoomPanel } from './RoomAndLobbyPages';

export function MainMenuScreen() {
  const { user, setScreen, logout } = useGame();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<'home' | 'create-room' | 'join-room'>('home');
  const [showcasePose, setShowcasePose] = useState<'action' | 'frozen' | 'victory'>('action');

  if (!user) return null;
  if (user.isGuest) return <GuestHubScreen />;

  return (
    <ArcadeBackdrop>
      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* Full-Height Left Sidebar (Flush to Top, Left, and Bottom Edges) */}
        <aside className="arcade-card flex w-full shrink-0 flex-col justify-between gap-3 rounded-none border-y-0 border-l-0 border-r border-white/20 p-4 lg:w-72">
          <div className="flex flex-col gap-2.5">
            {/* User Profile Card at Top of Sidebar */}
            <div className="glass-subcard mb-1 flex items-center gap-3 rounded-2xl px-3.5 py-2.5">
              <MascotPreview
                mascot="pani"
                color={user.customization.paniColor}
                state="idle"
                size={38}
                animate={false}
              />
              <div className="min-w-0 text-left">
                <div className="truncate text-sm font-black text-white">{user.username}</div>
                <div className="text-[11px] font-semibold text-cyan-200">
                  {`${user.statistics.totalScore} pts • ${user.statistics.matchesWon} wins`}
                </div>
              </div>
            </div>

            <button
              onClick={() => setScreen('customize')}
              className="glass-subcard group flex items-center gap-3 rounded-2xl p-3.5 text-left transition hover:border-purple-400/60"
            >
              <div className="rounded-xl bg-purple-500/20 p-2.5 text-purple-300 ring-1 ring-purple-400/30 transition group-hover:scale-105">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">Customize Character</div>
                <div className="text-[11px] text-slate-200/75">Style both BARF &amp; PANI mascots</div>
              </div>
            </button>

            <button
              onClick={() => setScreen('profile')}
              className="glass-subcard group flex items-center gap-3 rounded-2xl p-3.5 text-left transition hover:border-indigo-400/60"
            >
              <div className="rounded-xl bg-indigo-500/20 p-2.5 text-indigo-300 ring-1 ring-indigo-400/30 transition group-hover:scale-105">
                <User className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">Profile</div>
                <div className="text-[11px] text-slate-200/75">Account &amp; personal milestones</div>
              </div>
            </button>

            <button
              onClick={() => setScreen('history')}
              className="glass-subcard group flex items-center gap-3 rounded-2xl p-3.5 text-left transition hover:border-pink-400/60"
            >
              <div className="rounded-xl bg-pink-500/20 p-2.5 text-pink-300 ring-1 ring-pink-400/30 transition group-hover:scale-105">
                <History className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">Statistics &amp; History</div>
                <div className="text-[11px] text-slate-200/75">Past matches &amp; survival records</div>
              </div>
            </button>

            <button
              onClick={() => setScreen('leaderboard')}
              className="glass-subcard group flex items-center gap-3 rounded-2xl p-3.5 text-left transition hover:border-yellow-400/60"
            >
              <div className="rounded-xl bg-yellow-500/20 p-2.5 text-yellow-300 ring-1 ring-yellow-400/30 transition group-hover:scale-105">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">Leaderboard</div>
                <div className="text-[11px] text-slate-200/75">Top global scorers &amp; chasers</div>
              </div>
            </button>
          </div>

          <button
            onClick={() => setSettingsOpen(true)}
            className="glass-subcard group flex items-center gap-3 rounded-2xl p-3.5 text-left transition hover:border-slate-400/60"
          >
            <div className="rounded-xl bg-slate-700/50 p-2.5 text-slate-200 ring-1 ring-white/15 transition group-hover:scale-105">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">Settings</div>
              <div className="text-[11px] text-slate-200/75">Audio sliders &amp; controls</div>
            </div>
          </button>
        </aside>

        {/* Right Area: Top Action Bar + Main Play Cards + Right Mascot Sidebar */}
        <div className="flex flex-1 flex-col">
          <header className="arcade-card flex shrink-0 flex-wrap items-center justify-end gap-3 rounded-none border-x-0 border-t-0 border-b border-white/20 px-5 py-3">
            {(user.role === 'superadmin' || user.role === 'admin') && (
              <button
                onClick={() => setScreen('admin')}
                className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/20 px-3 py-2 text-xs font-black text-amber-200 shadow-lg shadow-amber-500/10 transition hover:bg-amber-400/30"
              >
                <Crown className="h-4 w-4 text-amber-300" />
                Command Center
              </button>
            )}
            <button
              onClick={() => void logout()}
              className="glass-btn rounded-xl p-2.5 text-slate-200 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </header>

          <div className="flex flex-1 flex-col lg:flex-row">
            <main className="flex flex-1 items-center justify-center p-6">
              {activePanel === 'create-room' ? (
                <CreateRoomPanel onBack={() => setActivePanel('home')} />
              ) : activePanel === 'join-room' ? (
                <JoinRoomPanel onBack={() => setActivePanel('home')} />
              ) : (
                <div className="w-full max-w-2xl">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <button
                      onClick={() => setActivePanel('create-room')}
                      className="group relative flex min-h-[180px] flex-col justify-between overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-br from-emerald-400/90 via-teal-400/85 to-cyan-500/90 p-6 text-left text-slate-950 shadow-2xl shadow-emerald-500/20 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105"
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
                      onClick={() => setActivePanel('join-room')}
                      className="group relative flex min-h-[180px] flex-col justify-between overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-br from-cyan-400/90 via-sky-400/85 to-indigo-500/90 p-6 text-left text-slate-950 shadow-2xl shadow-cyan-500/20 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105"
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
                </div>
              )}
            </main>

            {/* Right Sidebar: Interactive Squad Showcase (Hidden when Create/Join Room is active) */}
            {activePanel === 'home' && (
              <aside className="arcade-card flex w-full shrink-0 flex-col justify-between rounded-none border-y-0 border-r-0 border-l border-white/20 p-5 lg:w-80">
                <div>
                  <div className="flex items-center justify-between gap-2">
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
                </div>

                {/* Top & Bottom Stacked, Left & Right Aligned Mascots */}
                <div className="my-4 flex flex-col gap-3">
                  <div className="glass-subcard flex items-center justify-between gap-3 rounded-2xl border-rose-300/30 bg-gradient-to-r from-rose-500/20 to-slate-900/25 px-4 py-3">
                    <MascotPreview
                      mascot="barf"
                      color={user.customization.barfColor}
                      state={showcasePose === 'victory' ? 'victory' : 'chasing'}
                      size={92}
                    />
                    <div className="text-right">
                      <div className="text-sm font-black text-rose-200">❄ BARF</div>
                      <div className="text-xs capitalize text-slate-200/80">
                        {user.customization.barfColor}
                      </div>
                    </div>
                  </div>

                  <div className="glass-subcard flex items-center justify-between gap-3 rounded-2xl border-cyan-300/30 bg-gradient-to-l from-cyan-500/20 to-slate-900/25 px-4 py-3">
                    <div className="text-left">
                      <div className="text-sm font-black text-cyan-200">💧 PANI</div>
                      <div className="text-xs capitalize text-slate-200/80">
                        {user.customization.paniColor}
                      </div>
                    </div>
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
                      size={92}
                      facing="left"
                    />
                  </div>
                </div>

                <button
                  onClick={() => setScreen('customize')}
                  className="glass-btn w-full rounded-xl bg-gradient-to-r from-purple-500/25 to-cyan-500/25 py-2.5 text-xs font-black text-white transition"
                >
                  Customize Mascot Colors
                </button>
              </aside>
            )}
          </div>
        </div>
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </ArcadeBackdrop>
  );
}
