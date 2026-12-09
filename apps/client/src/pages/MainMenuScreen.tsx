import { useState } from 'react';
import {
  PlusSquare,
  LogIn,
  Home,
  History,
  Trophy,
  Settings,
  LogOut,
  Crown,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { ArcadeBackdrop } from '../components/ArcadeDecor';
import { MascotPreview } from '../components/MascotPreview';
import { SettingsModal } from '../components/SettingsModal';
import { useGame } from '../context/GameContext';
import { isFullscreenActive, toggleFullscreenLandscape } from '../utils/fullscreen';
import { GuestHubScreen } from './GuestHubScreen';
import { CreateRoomPanel, JoinRoomPanel } from './RoomAndLobbyPages';
import { CharacterCustomizationScreen, ProfileScreen } from './CustomizationAndProfilePages';
import { LeaderboardScreen, MatchHistoryScreen } from './StatsAndResultsPages';

type MenuPanelId =
  | 'home'
  | 'create-room'
  | 'join-room'
  | 'customize'
  | 'profile'
  | 'history'
  | 'leaderboard'
  | 'settings';

export function MainMenuScreen() {
  const { user, setScreen, logout } = useGame();
  const [activePanel, setActivePanel] = useState<MenuPanelId>('home');
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());

  if (!user) return null;
  if (user.isGuest) return <GuestHubScreen />;

  const handleFullscreen = async () => {
    const active = await toggleFullscreenLandscape();
    setIsFullscreen(active);
  };

  return (
    <ArcadeBackdrop>
      <div className="flex h-[100svh] flex-row overflow-hidden">
        {/* Full-Height Fixed Left Sidebar (Exact Same Desktop & Mobile Landscape UX) */}
        <aside className="arcade-card flex h-full w-44 shrink-0 flex-col justify-between gap-2 overflow-y-auto rounded-none border-y-0 border-l-0 border-r border-white/20 p-2.5 sm:w-56 sm:gap-3 sm:p-4 lg:w-72">
          <div className="flex flex-col gap-2.5">
            {/* Clickable User Profile Card at Top of Sidebar */}
            <button
              type="button"
              onClick={() => setActivePanel('profile')}
              className={`glass-subcard mb-1 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition hover:border-cyan-300/60 ${
                activePanel === 'profile' ? 'border-cyan-300/70 bg-white/15' : ''
              }`}
            >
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
            </button>

            <button
              onClick={() => setActivePanel('home')}
              className={`group flex items-center gap-3 rounded-2xl p-3 text-left transition ${
                activePanel === 'home' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-xl bg-cyan-500/20 p-2.5 text-cyan-300 ring-1 ring-cyan-400/30 transition group-hover:scale-105">
                <Home className="h-5 w-5" />
              </div>
              <div className="text-sm font-extrabold text-white">Home</div>
            </button>

            <button
              onClick={() => setActivePanel('history')}
              className={`group flex items-center gap-3 rounded-2xl p-3 text-left transition ${
                activePanel === 'history' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-xl bg-pink-500/20 p-2.5 text-pink-300 ring-1 ring-pink-400/30 transition group-hover:scale-105">
                <History className="h-5 w-5" />
              </div>
              <div className="text-sm font-extrabold text-white">Statistics &amp; History</div>
            </button>

            <button
              onClick={() => setActivePanel('leaderboard')}
              className={`group flex items-center gap-3 rounded-2xl p-3 text-left transition ${
                activePanel === 'leaderboard' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-xl bg-yellow-500/20 p-2.5 text-yellow-300 ring-1 ring-yellow-400/30 transition group-hover:scale-105">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="text-sm font-extrabold text-white">Leaderboard</div>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {(user.role === 'superadmin' || user.role === 'admin') && (
              <button
                onClick={() => setScreen('admin')}
                className="flex items-center gap-3 rounded-2xl p-3 text-left text-amber-200 transition hover:bg-amber-400/15"
              >
                <div className="rounded-xl bg-amber-400/20 p-2.5 text-amber-300 ring-1 ring-amber-400/30">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-amber-200">Command Center</div>
                  <div className="text-[11px] text-amber-200/70">Admin controls &amp; logs</div>
                </div>
              </button>
            )}

            <button
              onClick={() => setActivePanel('settings')}
              className={`group flex items-center gap-3 rounded-2xl p-3 text-left transition ${
                activePanel === 'settings' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-xl bg-slate-700/50 p-2.5 text-slate-200 ring-1 ring-white/15 transition group-hover:scale-105">
                <Settings className="h-5 w-5" />
              </div>
              <div className="text-sm font-extrabold text-white">Settings</div>
            </button>

            <button
              type="button"
              onClick={() => void handleFullscreen()}
              className="group flex items-center gap-3 rounded-2xl p-3 text-left transition hover:bg-white/10"
            >
              <div className="rounded-xl bg-cyan-500/20 p-2 text-cyan-300 ring-1 ring-cyan-400/30 transition group-hover:scale-105 sm:p-2.5">
                {isFullscreen ? <Minimize2 className="h-4 w-4 sm:h-5 sm:w-5" /> : <Maximize2 className="h-4 w-4 sm:h-5 sm:w-5" />}
              </div>
              <div className="text-xs font-extrabold text-white sm:text-sm">
                {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              </div>
            </button>

            <button
              onClick={() => void logout()}
              className="flex items-center justify-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-black text-rose-100 transition hover:bg-rose-500/25 sm:px-4 sm:py-2.5 sm:text-sm"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </aside>

        {/* Main Play Cards + Right Mascot Sidebar (No Top Bar, Internal Scroll Only) */}
        <div className="flex h-full min-h-0 flex-1 flex-row overflow-hidden">
            <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto p-3 sm:p-6">
              <div className="my-auto flex w-full justify-center">
              {activePanel === 'create-room' ? (
                <CreateRoomPanel onBack={() => setActivePanel('home')} />
              ) : activePanel === 'join-room' ? (
                <JoinRoomPanel onBack={() => setActivePanel('home')} />
              ) : activePanel === 'customize' ? (
                <CharacterCustomizationScreen inline onBack={() => setActivePanel('home')} />
              ) : activePanel === 'profile' ? (
                <ProfileScreen inline onBack={() => setActivePanel('home')} />
              ) : activePanel === 'history' ? (
                <MatchHistoryScreen inline onBack={() => setActivePanel('home')} />
              ) : activePanel === 'leaderboard' ? (
                <LeaderboardScreen inline onBack={() => setActivePanel('home')} />
              ) : activePanel === 'settings' ? (
                <SettingsModal open inline onClose={() => setActivePanel('home')} />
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
              </div>
            </main>

            {/* Right Mascot Buttons Only (Flush to Right Edge, Slide in from Right) */}
            {activePanel === 'home' && (
              <aside className="flex h-full w-36 shrink-0 flex-col justify-center gap-3 overflow-hidden py-3 pr-0 pl-2 sm:w-48 sm:gap-4 sm:py-4 sm:pl-4 lg:w-64">
                <button
                  type="button"
                  onClick={() => setActivePanel('customize')}
                  className="glass-subcard animate-mascot-right flex w-full cursor-pointer flex-col items-center justify-center rounded-l-2xl rounded-r-none border-r-0 border-rose-300/30 bg-gradient-to-b from-rose-500/20 to-slate-900/25 p-4 text-center"
                  title="Customize Character"
                >
                  <MascotPreview
                    mascot="barf"
                    color={user.customization.barfColor}
                    state="chasing"
                    size={136}
                  />
                  <span className="mt-1.5 text-sm font-black text-rose-200">
                    ❄ BARF
                  </span>
                  <span className="text-[11px] capitalize text-slate-200/80">
                    {user.customization.barfColor}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePanel('customize')}
                  className="glass-subcard animate-mascot-right-delay flex w-full cursor-pointer flex-col items-center justify-center rounded-l-2xl rounded-r-none border-r-0 border-cyan-300/30 bg-gradient-to-b from-cyan-500/20 to-slate-900/25 p-4 text-center"
                  title="Customize Character"
                >
                  <MascotPreview
                    mascot="pani"
                    color={user.customization.paniColor}
                    state="running"
                    size={136}
                    facing="left"
                  />
                  <span className="mt-1.5 text-sm font-black text-cyan-200">
                    💧 PANI
                  </span>
                  <span className="text-[11px] capitalize text-slate-200/80">
                    {user.customization.paniColor}
                  </span>
                </button>
              </aside>
            )}
        </div>
      </div>
    </ArcadeBackdrop>
  );
}
