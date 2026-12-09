import { useEffect, useState } from 'react';
import { Maximize2, RotateCcw, X } from 'lucide-react';
import { GameProvider, useGame } from './context/GameContext';
import { toggleFullscreenLandscape } from './utils/fullscreen';
import {
  CharacterCustomizationScreen,
  ProfileScreen,
} from './pages/CustomizationAndProfilePages';
import {
  AuthScreen,
  GuestEntryScreen,
  LoadingScreen,
  SplashExitOverlay,
  WelcomeScreen,
} from './pages/EntryScreens';
import { GameplayArenaPage } from './pages/GameplayArenaPage';
import { MainMenuScreen } from './pages/MainMenuScreen';
import {
  CreatePrivateRoomScreen,
  JoinPrivateRoomScreen,
  PublicMatchmakingScreen,
  RoomLobbyScreen,
} from './pages/RoomAndLobbyPages';
import {
  LeaderboardScreen,
  MatchHistoryScreen,
  MatchResultsScreen,
} from './pages/StatsAndResultsPages';
import { SuperadminDashboard } from './pages/SuperadminDashboard';

function ScreenRouter() {
  const { screen, bannerError, clearError } = useGame();
  const [prevScreen, setPrevScreen] = useState(screen);
  const [splashExiting, setSplashExiting] = useState(false);

  if (prevScreen !== screen) {
    if (prevScreen === 'loading' && screen !== 'loading') {
      setSplashExiting(true);
    }
    setPrevScreen(screen);
  }

  useEffect(() => {
    if (!splashExiting) return;
    const timer = window.setTimeout(() => setSplashExiting(false), 1140);
    return () => window.clearTimeout(timer);
  }, [splashExiting]);

  const activeScreen = (
    <>
      {screen === 'loading' && <LoadingScreen />}
      {screen === 'welcome' && <WelcomeScreen />}
      {screen === 'auth' && <AuthScreen />}
      {screen === 'guest' && <GuestEntryScreen />}
      {screen === 'menu' && <MainMenuScreen />}
      {screen === 'profile' && <ProfileScreen />}
      {screen === 'customize' && <CharacterCustomizationScreen />}
      {screen === 'matchmaking' && <PublicMatchmakingScreen />}
      {screen === 'create-room' && <CreatePrivateRoomScreen />}
      {screen === 'join-room' && <JoinPrivateRoomScreen />}
      {screen === 'lobby' && <RoomLobbyScreen />}
      {screen === 'arena' && <GameplayArenaPage />}
      {screen === 'results' && <MatchResultsScreen />}
      {screen === 'history' && <MatchHistoryScreen />}
      {screen === 'leaderboard' && <LeaderboardScreen />}
      {screen === 'admin' && <SuperadminDashboard />}
    </>
  );

  return (
    <>
      {bannerError && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-rose-400/45 bg-rose-950/60 px-4 py-3 text-xs font-semibold text-rose-100 shadow-2xl backdrop-blur-xl">
          <span className="flex-1">{bannerError}</span>
          <button onClick={clearError} className="text-rose-200 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {splashExiting && <SplashExitOverlay />}
      <div
        key={screen}
        className={
          splashExiting
            ? 'animate-splash-next-in relative z-30 min-h-screen'
            : screen === 'loading'
              ? 'min-h-screen'
              : screen === 'arena'
                ? 'animate-arena-enter min-h-screen'
                : 'animate-page-enter min-h-screen'
        }
      >
        {activeScreen}
      </div>
    </>
  );
}

function LandscapeGuard() {
  const [showRotateDialog, setShowRotateDialog] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isTouch =
        window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
      const isSmallScreen = w < 900 || isTouch;
      setShowRotateDialog(isSmallScreen && h > w);
    };

    checkOrientation();
    const mq = window.matchMedia('(orientation: portrait)');
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    window.visualViewport?.addEventListener('resize', checkOrientation);
    mq.addEventListener?.('change', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      window.visualViewport?.removeEventListener('resize', checkOrientation);
      mq.removeEventListener?.('change', checkOrientation);
    };
  }, []);

  if (!showRotateDialog) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rotate screen to landscape"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/92 p-6 text-center text-white backdrop-blur-xl"
    >
      <div className="glass-modal flex max-w-xs flex-col items-center gap-4 rounded-3xl p-6 shadow-2xl">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
          <RotateCcw className="h-8 w-8 animate-spin" style={{ animationDuration: '4s' }} />
        </div>
        <h2 className="text-lg font-black tracking-wide">Rotate Screen to Landscape</h2>
        <p className="text-xs leading-relaxed text-slate-300">
          Please turn your phone sideways to landscape mode. This dialog will close automatically once rotated.
        </p>
        <button
          type="button"
          onClick={() => void toggleFullscreenLandscape()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg"
        >
          <Maximize2 className="h-4 w-4" />
          Full Screen &amp; Landscape
        </button>
      </div>
    </div>
  );
}

export function App() {
  return (
    <GameProvider>
      <LandscapeGuard />
      <ScreenRouter />
    </GameProvider>
  );
}

export default App;
