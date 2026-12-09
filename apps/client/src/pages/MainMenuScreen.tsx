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
        {/* Full-Height Fixed Left Sidebar (Zero Scroll on All Screen Sizes) */}
        <aside className="arcade-card flex h-full w-44 shrink-0 flex-col justify-between gap-1 overflow-hidden rounded-none border-y-0 border-l-0 border-r border-white/20 p-2 sm:w-56 sm:gap-2 sm:p-2.5 lg:w-72 lg:gap-3 lg:p-4">
          <div className="flex flex-col gap-1 sm:gap-1.5 lg:gap-2.5">
            {/* Clickable User Profile Card at Top of Sidebar */}
            <button
              type="button"
              onClick={() => setActivePanel('profile')}
              className={`glass-subcard mb-0.5 flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left transition hover:border-cyan-300/60 lg:mb-1 lg:gap-3 lg:rounded-2xl lg:px-3.5 lg:py-2.5 ${
                activePanel === 'profile' ? 'border-cyan-300/70 bg-white/15' : ''
              }`}
            >
              <MascotPreview
                mascot="pani"
                color={user.customization.paniColor}
                state="idle"
                size={30}
                animate={false}
              />
              <div className="min-w-0 text-left">
                <div className="truncate text-xs font-black text-white lg:text-sm">{user.username}</div>
                <div className="truncate text-[10px] font-semibold text-cyan-200 lg:text-[11px]">
                  {`${user.statistics.totalScore} pts • ${user.statistics.matchesWon} wins`}
                </div>
              </div>
            </button>

            <button
              onClick={() => setActivePanel('home')}
              className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition lg:gap-3 lg:rounded-2xl lg:p-3 ${
                activePanel === 'home' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-lg bg-cyan-500/20 p-1.5 text-cyan-300 ring-1 ring-cyan-400/30 transition group-hover:scale-105 lg:rounded-xl lg:p-2.5">
                <Home className="h-3.5 w-3.5 lg:h-5 lg:w-5" />
              </div>
              <div className="text-xs font-extrabold text-white lg:text-sm">Home</div>
            </button>

            <button
              onClick={() => setActivePanel('history')}
              className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition lg:gap-3 lg:rounded-2xl lg:p-3 ${
                activePanel === 'history' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-lg bg-pink-500/20 p-1.5 text-pink-300 ring-1 ring-pink-400/30 transition group-hover:scale-105 lg:rounded-xl lg:p-2.5">
                <History className="h-3.5 w-3.5 lg:h-5 lg:w-5" />
              </div>
              <div className="truncate text-xs font-extrabold text-white lg:text-sm">Stats</div>
            </button>

            <button
              onClick={() => setActivePanel('leaderboard')}
              className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition lg:gap-3 lg:rounded-2xl lg:p-3 ${
                activePanel === 'leaderboard' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-lg bg-yellow-500/20 p-1.5 text-yellow-300 ring-1 ring-yellow-400/30 transition group-hover:scale-105 lg:rounded-xl lg:p-2.5">
                <Trophy className="h-3.5 w-3.5 lg:h-5 lg:w-5" />
              </div>
              <div className="text-xs font-extrabold text-white lg:text-sm">Leaderboard</div>
            </button>
          </div>

          <div className="flex flex-col gap-1 sm:gap-1.5 lg:gap-2">
            {(user.role === 'superadmin' || user.role === 'admin') && (
              <button
                onClick={() => setScreen('admin')}
                className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-left text-amber-200 transition hover:bg-amber-400/15 lg:gap-3 lg:rounded-2xl lg:p-3"
              >
                <div className="rounded-lg bg-amber-400/20 p-1.5 text-amber-300 ring-1 ring-amber-400/30 lg:rounded-xl lg:p-2.5">
                  <Crown className="h-3.5 w-3.5 lg:h-5 lg:w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-amber-200 lg:text-sm">Command Center</div>
                  <div className="hidden text-[11px] text-amber-200/70 lg:block">Admin controls &amp; logs</div>
                </div>
              </button>
            )}

            <button
              onClick={() => setActivePanel('settings')}
              className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition lg:gap-3 lg:rounded-2xl lg:p-3 ${
                activePanel === 'settings' ? 'bg-white/15' : 'hover:bg-white/10'
              }`}
            >
              <div className="rounded-lg bg-slate-700/50 p-1.5 text-slate-200 ring-1 ring-white/15 transition group-hover:scale-105 lg:rounded-xl lg:p-2.5">
                <Settings className="h-3.5 w-3.5 lg:h-5 lg:w-5" />
              </div>
              <div className="text-xs font-extrabold text-white lg:text-sm">Settings</div>
            </button>

            <button
              type="button"
              onClick={() => void handleFullscreen()}
              className="group flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/10 lg:hidden"
            >
              <div className="rounded-lg bg-cyan-500/20 p-1.5 text-cyan-300 ring-1 ring-cyan-400/30 transition group-hover:scale-105">
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </div>
              <div className="text-xs font-extrabold text-white">
                {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              </div>
            </button>

            <button
              onClick={() => void logout()}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-xs font-black text-rose-100 transition hover:bg-rose-500/25 lg:gap-2 lg:rounded-2xl lg:px-4 lg:py-2.5 lg:text-sm"
            >
              <LogOut className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
              Logout
            </button>
          </div>
        </aside>

        {/* Main Play Cards + Right Mascot Sidebar (No Top Bar, Internal Scroll Only) */}
        <div className="flex h-full min-h-0 flex-1 flex-row overflow-hidden">
          <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-3 pb-4 pt-2 sm:px-6 sm:pb-6 sm:pt-3">
            <div className={`flex w-full justify-center ${activePanel === 'home' ? 'my-auto' : ''}`}>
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
                  <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:gap-5">
                    <button
                      onClick={() => setActivePanel('create-room')}
                      className="group relative flex min-h-[100px] flex-col justify-center overflow-hidden rounded-2xl border border-white/40 bg-gradient-to-br from-emerald-400/90 via-teal-400/85 to-cyan-500/90 p-4 text-left text-slate-950 shadow-2xl shadow-emerald-500/20 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105 lg:min-h-[180px] lg:justify-between lg:rounded-3xl lg:p-6"
                    >
                      <div className="hidden w-fit items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-slate-950 lg:inline-flex">
                        <PlusSquare className="h-3.5 w-3.5" /> Host Private Lobby
                      </div>
                      <div className="flex items-center justify-between gap-2 lg:mt-4 lg:items-end">
                        <div>
                          <div className="text-base font-black tracking-tight sm:text-lg lg:text-2xl">
                            Create Room
                          </div>
                          <div className="mt-1 hidden text-xs font-semibold text-slate-900/85 lg:block">
                            Generate a unique Room ID &amp; pick ground theme
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-950/15 p-2 transition group-hover:scale-110 lg:rounded-2xl lg:p-2.5">
                          <PlusSquare className="h-5 w-5 lg:h-7 lg:w-7" />
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => setActivePanel('join-room')}
                      className="group relative flex min-h-[100px] flex-col justify-center overflow-hidden rounded-2xl border border-white/40 bg-gradient-to-br from-cyan-400/90 via-sky-400/85 to-indigo-500/90 p-4 text-left text-slate-950 shadow-2xl shadow-cyan-500/20 backdrop-blur-xl transition hover:-translate-y-0.5 hover:brightness-105 lg:min-h-[180px] lg:justify-between lg:rounded-3xl lg:p-6"
                    >
                      <div className="hidden w-fit items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-slate-950 lg:inline-flex">
                        <LogIn className="h-3.5 w-3.5" /> Invite Code
                      </div>
                      <div className="flex items-center justify-between gap-2 lg:mt-4 lg:items-end">
                        <div>
                          <div className="text-base font-black tracking-tight sm:text-lg lg:text-2xl">
                            Join Room
                          </div>
                          <div className="mt-1 hidden text-xs font-semibold text-slate-900/85 lg:block">
                            Enter a friend&apos;s 6-character Room ID
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-950/15 p-2 transition group-hover:scale-110 lg:rounded-2xl lg:p-2.5">
                          <LogIn className="h-5 w-5 lg:h-7 lg:w-7" />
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
