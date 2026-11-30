import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { GameProvider, useGame } from './context/GameContext';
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

export function App() {
  return (
    <GameProvider>
      <ScreenRouter />
    </GameProvider>
  );
}

export default App;
