import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ChaserLeaderboardEntry,
  GameStateSnapshot,
  MapId,
  MascotCustomization,
  MatchResultsPayload,
  RoomInfo,
  RoomSettings,
  RoomVisibility,
  Team,
  UserProfile,
} from '@barf-pani/shared';
import { audioManager } from '../game/AudioManager';
import {
  apiClient,
  getLocalCustomization,
  setLocalCustomization,
  setStoredToken,
} from '../services/apiClient';
import {
  connectSocket,
  disconnectSocket,
  getSocket,
  type TypedGameSocket,
} from '../services/socketClient';
import { buildScreenUrl, parseRouteFromLocation } from '../utils/appRoutes';

export type ScreenId =
  | 'loading'
  | 'welcome'
  | 'auth'
  | 'guest'
  | 'menu'
  | 'profile'
  | 'customize'
  | 'matchmaking'
  | 'create-room'
  | 'join-room'
  | 'lobby'
  | 'arena'
  | 'results'
  | 'history'
  | 'leaderboard'
  | 'admin';

export interface FeedItem {
  id: string;
  text: string;
  kind: 'freeze' | 'rescue' | 'info';
}

export interface CountdownState {
  roomCode: string;
  secondsRemaining: number;
  mapId: MapId;
  myTeam: Team;
}

interface GameContextValue {
  screen: ScreenId;
  setScreen: (s: ScreenId) => void;
  user: UserProfile | null;
  room: RoomInfo | null;
  snapshot: GameStateSnapshot | null;
  countdown: CountdownState | null;
  chaserLeaderboard: ChaserLeaderboardEntry[];
  results: MatchResultsPayload | null;
  feed: FeedItem[];
  socketConnected: boolean;
  bannerError: string | null;
  clearError: () => void;
  initialResetToken: string | null;
  clearInitialResetToken: () => void;
  pendingRoomCode: string | null;
  clearPendingRoomCode: () => void;
  login: (usernameOrEmail: string, password: string) => Promise<void>;
  register: (username: string, email: string | undefined, password: string) => Promise<void>;
  enterAsGuest: (username: string) => Promise<void>;
  updateGuestName: (username: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  updateCustomization: (patch: Partial<MascotCustomization>) => Promise<void>;
  refreshProfile: () => Promise<void>;
  createRoom: (visibility: RoomVisibility, settings?: Partial<RoomSettings>) => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
  findPublicMatch: (mapId?: MapId | 'random') => Promise<void>;
  cancelMatchmaking: () => void;
  leaveRoom: () => void;
  toggleReady: (ready: boolean) => void;
  updateRoomSettings: (visibility: RoomVisibility | undefined, settings: Partial<RoomSettings>) => Promise<void>;
  startMatch: () => Promise<void>;
  lastFreezeEvent: { x: number; y: number; ts: number } | null;
  lastRescueEvent: { x: number; y: number; ts: number } | null;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<ScreenId>('loading');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [snapshot, setSnapshot] = useState<GameStateSnapshot | null>(null);
  const [countdown, setCountdown] = useState<CountdownState | null>(null);
  const [chaserLeaderboard, setChaserLeaderboard] = useState<ChaserLeaderboardEntry[]>([]);
  const [results, setResults] = useState<MatchResultsPayload | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [initialResetToken, setInitialResetToken] = useState<string | null>(null);
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseRouteFromLocation(window.location.pathname).roomCode ?? null;
  });
  const [lastFreezeEvent, setLastFreezeEvent] = useState<{ x: number; y: number; ts: number } | null>(null);
  const [lastRescueEvent, setLastRescueEvent] = useState<{ x: number; y: number; ts: number } | null>(null);
  const resultsDelayTimerRef = useRef<number | null>(null);
  const prevSyncedScreenRef = useRef<ScreenId>('loading');
  const leavingMatchRef = useRef(false);

  const pushFeed = useCallback((text: string, kind: FeedItem['kind']) => {
    const id = `${Date.now()}_${Math.random()}`;
    setFeed((prev) => [{ id, text, kind }, ...prev].slice(0, 6));
  }, []);

  const attachSocketListeners = useCallback(
    (sock: TypedGameSocket, currentUser: UserProfile) => {
      sock.on('connect', () => setSocketConnected(true));
      sock.on('disconnect', () => setSocketConnected(false));

      sock.on('room:created', (r) => {
        leavingMatchRef.current = false;
        setRoom(r);
        setScreen('lobby');
      });

      sock.on('room:joined', (r) => {
        leavingMatchRef.current = false;
        setRoom(r);
        if (r.visibility !== 'public') {
          setScreen((prev) => (prev === 'arena' ? prev : 'lobby'));
        }
      });

      sock.on('room:update', (r) => {
        setRoom(r);
      });

      sock.on('room:error', (err) => {
        setBannerError(err.message);
      });

      sock.on('game:countdown', (payload) => {
        const mine = payload.assignments.find((a) => a.userId === currentUser.id);
        setCountdown({
          roomCode: payload.roomCode,
          secondsRemaining: payload.secondsRemaining,
          mapId: payload.mapId,
          myTeam: mine?.team ?? 'pani',
        });
        audioManager.playCountdownTick(payload.secondsRemaining <= 1);
      });

      sock.on('game:start', (initialSnap) => {
        if (leavingMatchRef.current) return;
        if (resultsDelayTimerRef.current !== null) {
          window.clearTimeout(resultsDelayTimerRef.current);
          resultsDelayTimerRef.current = null;
        }
        setCountdown(null);
        setResults(null);
        setFeed([]);
        setSnapshot(initialSnap);
        setScreen('arena');
        audioManager.startAmbientLoop();
      });

      sock.on('game:state', (snap) => {
        if (leavingMatchRef.current) return;
        setSnapshot(snap);
        if (snap.status === 'playing') {
          setScreen((prev) => (prev === 'lobby' || prev === 'loading' ? 'arena' : prev));
        }
      });

      sock.on('game:timer', ({ remainingSec }) => {
        if (leavingMatchRef.current) return;
        setSnapshot((prev) => (prev ? { ...prev, remainingSec } : prev));
      });

      sock.on('game:leaderboard', (entries) => {
        setChaserLeaderboard(entries);
      });

      sock.on('player:frozen', (evt) => {
        audioManager.playFreeze();
        pushFeed(`❄ ${evt.chaserName} froze ${evt.runnerName}!`, 'freeze');
        setSnapshot((prev) => {
          const target = prev?.players.find((p) => p.userId === evt.runnerId);
          if (target) setLastFreezeEvent({ x: target.x, y: target.y, ts: Date.now() });
          return prev;
        });
      });

      sock.on('player:rescued', (evt) => {
        audioManager.playRescue();
        pushFeed(`💧 ${evt.rescuerName} rescued ${evt.runnerName}!`, 'rescue');
        setSnapshot((prev) => {
          const target = prev?.players.find((p) => p.userId === evt.runnerId);
          if (target) setLastRescueEvent({ x: target.x, y: target.y, ts: Date.now() });
          return prev;
        });
      });

      sock.on('player:disconnected', () => {
        // Disconnect status is tracked silently in room/match state
      });

      sock.on('player:reconnected', () => {
        // Reconnect status is tracked silently in room/match state
      });

      sock.on('game:results', (res) => {
        audioManager.stopAmbientLoop();
        const myResult = res.players.find((p) => p.userId === currentUser.id);
        if (myResult?.isWinner) {
          audioManager.playVictory();
        } else {
          audioManager.playDefeat();
        }
        setResults(res);
        if (resultsDelayTimerRef.current !== null) {
          window.clearTimeout(resultsDelayTimerRef.current);
        }
        // Show the Victory + Crackers celebration right on the main arena screen before moving to results
        resultsDelayTimerRef.current = window.setTimeout(() => {
          resultsDelayTimerRef.current = null;
          setScreen((prev) => (prev === 'arena' ? 'results' : prev));
        }, 3600);
      });
    },
    [pushFeed],
  );

  const initializeSession = useCallback(
    async (
      token: string,
      nextUser: UserProfile,
      autoJoinPublic = false,
      targetScreen: ScreenId = 'menu',
      preferredMapId: MapId | 'random' = 'random',
    ) => {
      setStoredToken(token);
      let hydrated = nextUser;
      if (nextUser.isGuest) {
        const localCust = getLocalCustomization();
        if (localCust) {
          hydrated = { ...nextUser, customization: localCust };
        }
      }
      setUser(hydrated);
      const sock = connectSocket(token);
      attachSocketListeners(sock, hydrated);
      if (hydrated.isGuest) {
        sock.emit('player:customize', hydrated.customization);
      }
      if (autoJoinPublic && hydrated.isGuest) {
        await new Promise<void>((resolve) => {
          const triggerJoin = () => {
            sock.emit('matchmaking:join', { mapId: preferredMapId }, (ack) => {
              if (ack.ok) {
                setRoom(ack.room);
                setScreen((prev) => (prev === 'arena' ? prev : 'matchmaking'));
              } else {
                setBannerError(ack.error);
                setScreen('guest');
              }
              resolve();
            });
          };
          if (sock.connected) {
            triggerJoin();
          } else {
            sock.once('connect', triggerJoin);
            sock.once('connect_error', () => {
              setScreen('guest');
              resolve();
            });
          }
        });
        return;
      }
      setScreen(targetScreen);
    },
    [attachSocketListeners],
  );

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      const minSplashDelay = new Promise<void>((resolve) => setTimeout(resolve, 1500));
      setStoredToken(null);

      // Handle password reset deep-link cleanly and strip sensitive token from browser URL
      const urlParams = new URLSearchParams(window.location.search);
      const resetParam = urlParams.get('resetToken');
      if (resetParam) {
        window.history.replaceState({}, document.title, '/auth');
        await minSplashDelay;
        if (!cancelled) {
          setInitialResetToken(resetParam);
          setScreen('auth');
        }
        return;
      }

      const initialRoute = parseRouteFromLocation(window.location.pathname);

      try {
        const [refreshed] = await Promise.all([apiClient.restoreSession(), minSplashDelay]);
        if (!cancelled && refreshed?.token && refreshed.user) {
          const isAdminUser =
            refreshed.user.role === 'superadmin' || refreshed.user.role === 'admin';
          const authScreens: ScreenId[] = [
            'menu',
            'profile',
            'customize',
            'create-room',
            'join-room',
            'matchmaking',
            'history',
            'leaderboard',
            ...(isAdminUser ? (['admin'] as ScreenId[]) : []),
          ];
          const restoreTarget: ScreenId = authScreens.includes(initialRoute.screen)
            ? initialRoute.screen
            : isAdminUser
              ? 'admin'
              : 'menu';
          await initializeSession(refreshed.token, refreshed.user, false, restoreTarget);
        } else if (!cancelled) {
          if (initialRoute.screen === 'guest' || initialRoute.screen === 'auth') {
            setScreen(initialRoute.screen);
          } else {
            setScreen('welcome');
          }
        }
      } catch {
        await minSplashDelay;
        setStoredToken(null);
        if (!cancelled) {
          if (initialRoute.screen === 'guest' || initialRoute.screen === 'auth') {
            setScreen(initialRoute.screen);
          } else {
            setScreen('welcome');
          }
        }
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
      disconnectSocket();
      audioManager.stopAmbientLoop();
    };
  }, [initializeSession]);

  // Synchronize React screen, room code, match ID, and player/guest IDs into browser URL
  useEffect(() => {
    if (screen === 'loading') return;
    const nextUrl = buildScreenUrl(screen, { user, room, snapshot, results });
    if (!nextUrl) return;
    const currentUrl = window.location.pathname + window.location.search;
    if (currentUrl !== nextUrl) {
      if (prevSyncedScreenRef.current !== screen && prevSyncedScreenRef.current !== 'loading') {
        window.history.pushState({ screen }, '', nextUrl);
      } else {
        window.history.replaceState({ screen }, '', nextUrl);
      }
    }
    prevSyncedScreenRef.current = screen;
  }, [screen, user, room, snapshot, results]);

  // Handle browser Back/Forward navigation cleanly
  useEffect(() => {
    const onPopState = () => {
      if (screen === 'loading') return;
      const parsed = parseRouteFromLocation(window.location.pathname);
      if (!user) {
        if (parsed.screen === 'guest' || parsed.screen === 'auth' || parsed.screen === 'welcome') {
          setScreen(parsed.screen);
        } else {
          setScreen('welcome');
        }
        return;
      }

      if ((screen === 'lobby' || screen === 'arena') && parsed.screen !== screen) {
        audioManager.stopAmbientLoop();
        getSocket()?.emit('room:leave', () => {});
        setRoom(null);
        setSnapshot(null);
        setCountdown(null);
      }

      if (parsed.screen === 'welcome' || parsed.screen === 'guest' || parsed.screen === 'auth') {
        setScreen(user.role === 'superadmin' || user.role === 'admin' ? 'admin' : 'menu');
      } else if (
        parsed.screen === 'admin' &&
        user.role !== 'superadmin' &&
        user.role !== 'admin'
      ) {
        setScreen('menu');
      } else {
        if (parsed.roomCode) setPendingRoomCode(parsed.roomCode);
        setScreen(parsed.screen);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [screen, user]);

  // Keep short-lived 15m in-memory JWT fresh seamlessly while user is active
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(async () => {
      const refreshed = await apiClient.refreshSession();
      if (refreshed?.token) {
        const sock = getSocket();
        if (sock) {
          sock.auth = { token: refreshed.token };
        }
      }
    }, 12 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [user]);

  const login = async (usernameOrEmail: string, password: string) => {
    const res = await apiClient.login({ usernameOrEmail, password });
    const target: ScreenId =
      res.user.role === 'superadmin' || res.user.role === 'admin' ? 'admin' : 'menu';
    await initializeSession(res.token, res.user, false, target);
  };

  const register = async (username: string, email: string | undefined, password: string) => {
    const res = await apiClient.register({ username, email, password });
    await initializeSession(res.token, res.user);
  };

  const enterAsGuest = async (username: string) => {
    const res = await apiClient.guest(username);
    await initializeSession(res.token, res.user, false, 'menu');
  };

  const updateGuestName = async (username: string) => {
    const res = await apiClient.updateGuestName(username);
    setStoredToken(res.token);
    setUser(res.user);
    const sock = getSocket();
    if (sock) {
      sock.auth = { token: res.token };
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const res = await apiClient.changePassword(currentPassword, newPassword);
    setStoredToken(res.token);
    setUser(res.user);
    const sock = connectSocket(res.token);
    attachSocketListeners(sock, res.user);
  };

  const logout = async () => {
    await apiClient.logout().catch(() => {});
    disconnectSocket();
    audioManager.stopAmbientLoop();
    setStoredToken(null);
    setUser(null);
    setRoom(null);
    setSnapshot(null);
    setResults(null);
    setScreen('welcome');
  };

  const updateCustomization = async (patch: Partial<MascotCustomization>) => {
    try {
      const { user: updated } = await apiClient.updateCustomization(patch);
      setUser(updated);
      if (updated.isGuest) {
        setLocalCustomization(updated.customization);
      }
      getSocket()?.emit('player:customize', updated.customization);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save customization';
      if (user?.isGuest && user) {
        const nextCustom: MascotCustomization = { ...user.customization, ...patch };
        setUser({ ...user, customization: nextCustom });
        setLocalCustomization(nextCustom);
        getSocket()?.emit('player:customize', nextCustom);
        return;
      }
      setBannerError(msg);
      throw err;
    }
  };

  const refreshProfile = async () => {
    const { user: updated } = await apiClient.me();
    setUser(updated);
  };

  const createRoom = (visibility: RoomVisibility, settings?: Partial<RoomSettings>) =>
    new Promise<void>((resolve, reject) => {
      const sock = getSocket();
      if (!sock) return reject(new Error('Not connected to server'));
      leavingMatchRef.current = false;
      sock.emit('room:create', { visibility, settings }, (ack) => {
        if (ack.ok) {
          setRoom(ack.room);
          setScreen('lobby');
          resolve();
        } else {
          setBannerError(ack.error);
          reject(new Error(ack.error));
        }
      });
    });

  const joinRoom = (code: string) =>
    new Promise<void>((resolve, reject) => {
      const sock = getSocket();
      if (!sock) return reject(new Error('Not connected to server'));
      leavingMatchRef.current = false;
      sock.emit('room:join', { roomCode: code.trim().toUpperCase() }, (ack) => {
        if (ack.ok) {
          setRoom(ack.room);
          setScreen((prev) => (prev === 'arena' ? prev : 'lobby'));
          resolve();
        } else {
          setBannerError(ack.error);
          reject(new Error(ack.error));
        }
      });
    });

  const findPublicMatch = (mapId: MapId | 'random' = 'random') =>
    new Promise<void>((resolve, reject) => {
      const sock = getSocket();
      if (!sock) return reject(new Error('Not connected to server'));
      leavingMatchRef.current = false;
      sock.emit('matchmaking:join', { mapId }, (ack) => {
        if (ack.ok) {
          setRoom(ack.room);
          resolve();
        } else {
          setBannerError(ack.error);
          reject(new Error(ack.error));
        }
      });
    });

  const cancelMatchmaking = () => {
    leavingMatchRef.current = true;
    getSocket()?.emit('room:leave', () => {});
    setRoom(null);
    setCountdown(null);
  };

  const leaveRoom = () => {
    leavingMatchRef.current = true;
    if (resultsDelayTimerRef.current !== null) {
      window.clearTimeout(resultsDelayTimerRef.current);
      resultsDelayTimerRef.current = null;
    }
    audioManager.stopAmbientLoop();
    getSocket()?.emit('room:leave', () => {});
    setRoom(null);
    setSnapshot(null);
    setCountdown(null);
    setResults(null);
    setScreen('menu');
  };

  const toggleReady = (ready: boolean) => {
    getSocket()?.emit('room:ready', { isReady: ready });
  };

  const updateRoomSettings = (
    visibility: RoomVisibility | undefined,
    settings: Partial<RoomSettings>,
  ) =>
    new Promise<void>((resolve, reject) => {
      const sock = getSocket();
      if (!sock) return reject(new Error('Not connected'));
      sock.emit('room:update_settings', { visibility, settings }, (ack) => {
        if (ack.ok) {
          setRoom(ack.room);
          resolve();
        } else {
          setBannerError(ack.error);
          reject(new Error(ack.error));
        }
      });
    });

  const startMatch = () =>
    new Promise<void>((resolve, reject) => {
      const sock = getSocket();
      if (!sock) return reject(new Error('Not connected'));
      sock.emit('room:start', (ack) => {
        if (ack.ok) resolve();
        else {
          setBannerError(ack.error);
          reject(new Error(ack.error));
        }
      });
    });

  return (
    <GameContext.Provider
      value={{
        screen,
        setScreen,
        user,
        room,
        snapshot,
        countdown,
        chaserLeaderboard,
        results,
        feed,
        socketConnected,
        bannerError,
        clearError: () => setBannerError(null),
        initialResetToken,
        clearInitialResetToken: () => setInitialResetToken(null),
        pendingRoomCode,
        clearPendingRoomCode: () => setPendingRoomCode(null),
        login,
        register,
        enterAsGuest,
        updateGuestName,
        changePassword,
        logout,
        updateCustomization,
        refreshProfile,
        createRoom,
        joinRoom,
        findPublicMatch,
        cancelMatchmaking,
        leaveRoom,
        toggleReady,
        updateRoomSettings,
        startMatch,
        lastFreezeEvent,
        lastRescueEvent,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
