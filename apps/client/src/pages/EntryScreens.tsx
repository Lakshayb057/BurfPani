import { useEffect, useState, type FormEvent } from 'react';
import { MAP_LIST, passwordRuleSchema, usernameRuleSchema, type MapId } from '@barf-pani/shared';
import { ArrowLeft, Shuffle } from 'lucide-react';
import { ArcadeBackdrop } from '../components/ArcadeDecor';
import BarfPaniHomeScreen from '../components/BarfPaniHomeScreen';
import { GroundThumbnail } from '../components/MapSelectionModal';
import { MascotPreview } from '../components/MascotPreview';
import { useGame } from '../context/GameContext';
import { apiClient } from '../services/apiClient';

const SPLASH_SPLIT_PRELOAD = [
  '/images/logo-pani-left.png',
  '/images/logo-barf-right.png',
  '/images/logo-wordmark.png',
  '/images/barf-pani-home.webp',
];

export function LoadingScreen() {
  useEffect(() => {
    for (const src of SPLASH_SPLIT_PRELOAD) {
      const img = new Image();
      img.src = src;
    }
  }, []);

  return (
    <ArcadeBackdrop variant="splash">
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <div className="animate-splash-pop relative flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">
          <div
            className="animate-pulse-glow pointer-events-none absolute inset-0 -z-10 scale-110 rounded-full bg-slate-950/35 blur-3xl"
            aria-hidden="true"
          />
          <img
            src="/images/Barf-PaniLOGO.png"
            alt="BARF-PANI Logo"
            className="h-full w-full object-contain drop-shadow-[0_20px_40px_rgba(2,6,23,0.75)]"
            decoding="sync"
            draggable={false}
          />
        </div>
      </div>
    </ArcadeBackdrop>
  );
}

/**
 * Plays when the splash screen ends: splits the blue PANI character left & back,
 * splits the red BARF character right & back, and smoothly glides the BARF-PANI
 * wordmark up to the Home Screen top header as the next screen emerges.
 */
export function SplashExitOverlay() {
  return (
    <>
      {/* Splash backdrop fading away behind the arriving page */}
      <div
        className="animate-splash-backdrop-out pointer-events-none fixed inset-0 z-10 overflow-hidden"
        aria-hidden="true"
      >
        <img
          src="/images/bg.png"
          alt=""
          className="h-full w-full object-cover object-center select-none"
          draggable={false}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/15 via-slate-950/28 to-slate-950/52" />
      </div>

      {/* Split character layers receding to left-back and right-back behind z-30 UI */}
      <div
        className="pointer-events-none fixed inset-0 z-20 flex min-h-screen items-center justify-center overflow-hidden p-6"
        style={{ perspective: '1100px' }}
        aria-hidden="true"
      >
        <div
          className="relative h-64 w-64 sm:h-80 sm:w-80"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <img
            src="/images/logo-pani-left.png"
            alt=""
            className="animate-splash-split-left absolute inset-0 h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(2,6,23,0.75)]"
            decoding="sync"
            draggable={false}
          />
          <img
            src="/images/logo-barf-right.png"
            alt=""
            className="animate-splash-split-right absolute inset-0 h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(2,6,23,0.75)]"
            decoding="sync"
            draggable={false}
          />
        </div>
      </div>

      {/* BARF-PANI wordmark gliding smoothly above z-30 into the Home Screen top title */}
      <div
        className="pointer-events-none fixed inset-0 z-40 flex min-h-screen items-center justify-center overflow-hidden p-6"
        aria-hidden="true"
      >
        <div className="relative h-64 w-64 sm:h-80 sm:w-80">
          <img
            src="/images/logo-wordmark.png"
            alt=""
            className="animate-splash-wordmark-up absolute inset-0 h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(2,6,23,0.75)]"
            decoding="sync"
            draggable={false}
          />
        </div>
      </div>
    </>
  );
}

export function WelcomeScreen() {
  const { setScreen } = useGame();

  return (
    <BarfPaniHomeScreen
      onPlayAsGuest={() => setScreen('guest')}
      onLoginRegister={() => setScreen('auth')}
    />
  );
}

export function AuthScreen() {
  const { setScreen, login, register, initialResetToken, clearInitialResetToken } = useGame();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(
    initialResetToken ? 'reset' : 'login',
  );
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setMode('reset');
      clearInitialResetToken();
    }
  }, [initialResetToken, clearInitialResetToken]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'register') {
      const userCheck = usernameRuleSchema.safeParse(username);
      if (!userCheck.success) {
        setError(userCheck.error.issues[0]?.message ?? 'Invalid username');
        return;
      }
      const passCheck = passwordRuleSchema.safeParse(password);
      if (!passCheck.success) {
        setError(passCheck.error.issues[0]?.message ?? 'Invalid password');
        return;
      }
    }

    if (mode === 'reset') {
      const passCheck = passwordRuleSchema.safeParse(password);
      if (!passCheck.success) {
        setError(passCheck.error.issues[0]?.message ?? 'Invalid new password');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await login(username, password);
      } else if (mode === 'register') {
        await register(username, email || undefined, password);
      } else if (mode === 'forgot') {
        const res = await apiClient.forgotPassword(username);
        setNotice(res.message);
      } else {
        const res = await apiClient.resetPassword(resetToken, password);
        setPassword('');
        setResetToken('');
        setNotice(res.message);
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ArcadeBackdrop>
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="arcade-card w-full max-w-md overflow-hidden rounded-3xl p-6 sm:p-8">
          <button
            onClick={() => setScreen('welcome')}
            className="glass-btn mb-4 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

            <div className="glass-subcard mb-6 flex rounded-xl p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-bold transition ${
                  mode === 'login' ? 'bg-cyan-400 text-slate-950 shadow' : 'text-slate-200 hover:text-white'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-bold transition ${
                  mode === 'register' ? 'bg-cyan-400 text-slate-950 shadow' : 'text-slate-200 hover:text-white'
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {mode !== 'reset' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-100">
                    {mode === 'login' || mode === 'forgot'
                      ? 'Username or Email'
                      : 'Unique Username'}
                  </label>
                  <input
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    maxLength={mode === 'register' ? 24 : 64}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      mode === 'register'
                        ? 'Min 8 characters (unique username)'
                        : 'playerone or email'
                    }
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  {mode === 'register' && (
                    <p className="mt-1 text-[11px] text-cyan-200/80">
                      Must be unique and at least 8 characters (special characters optional).
                    </p>
                  )}
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-100">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              {mode === 'reset' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-100">
                    One-Time Reset Token
                  </label>
                  <input
                    required
                    minLength={20}
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste your single-use reset token"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
                  />
                </div>
              )}

              {mode !== 'forgot' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-100">
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setError(null);
                          setNotice(null);
                        }}
                        className="text-[11px] font-bold text-cyan-300 hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  {(mode === 'register' || mode === 'reset') && (
                    <p className="mt-1 text-[11px] text-cyan-200/80">
                      Minimum 8 characters with at least one letter and one number.
                    </p>
                  )}
                </div>
              )}

              {notice && (
                <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                  {notice}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                      ? 'Create Account'
                      : mode === 'forgot'
                        ? 'Request Password Reset'
                        : 'Set New Password'}
              </button>

              {mode === 'forgot' && (
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-bold text-cyan-300 hover:underline"
                  >
                    Have a reset token? Enter it
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setNotice(null);
                    }}
                    className="hover:text-white"
                  >
                    Back to Login
                  </button>
                </div>
              )}

              {mode === 'reset' && (
                <div className="text-right text-xs text-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-bold text-cyan-300 hover:underline"
                  >
                    Back to Login
                  </button>
                </div>
              )}
            </form>
        </div>
      </div>
    </ArcadeBackdrop>
  );
}

export function GuestEntryScreen() {
  const { user, setScreen, enterAsGuest } = useGame();
  const [name, setName] = useState(
    user?.isGuest ? user.username : `Runner${Math.floor(100 + Math.random() * 899)}`,
  );
  const [mapId, setMapId] = useState<MapId | 'random'>('random');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await enterAsGuest(name, mapId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enter as guest');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ArcadeBackdrop>
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="arcade-card w-full max-w-lg rounded-3xl p-6 sm:p-8">
          <button
            onClick={() => setScreen('welcome')}
            className="glass-btn mb-4 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          <div className="glass-subcard mb-4 flex items-center justify-center gap-4 rounded-2xl py-4">
            <MascotPreview mascot="barf" color="red" state="chasing" size={76} />
            <div className="text-xs font-black text-amber-300">VS</div>
            <MascotPreview mascot="pani" color="blue" state="running" size={76} facing="left" />
          </div>

          <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-100">
                Display Name
              </label>
              <input
                required
                minLength={2}
                maxLength={20}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-100">
                Select Ground (5-Min Match • Starts at 4 Players)
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setMapId('random')}
                  className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition ${
                    mapId === 'random'
                      ? 'border-cyan-300 bg-cyan-400/25 text-white'
                      : 'glass-subcard text-slate-200 hover:border-white/40'
                  }`}
                >
                  <Shuffle className="h-4 w-4 shrink-0 text-cyan-300" />
                  <span>Random</span>
                </button>
                {MAP_LIST.map((m) => {
                  const active = mapId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMapId(m.id)}
                      className={`flex flex-col rounded-xl border p-1.5 text-left transition ${
                        active
                          ? 'border-cyan-300 bg-cyan-400/25 text-white'
                          : 'glass-subcard text-slate-200 hover:border-white/40'
                      }`}
                    >
                      <GroundThumbnail map={m} className="mb-1 h-10 w-full" />
                      <span className="truncate text-[10px] font-bold">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
            >
              {busy ? 'Finding Ground...' : 'Start Matchmaking'}
            </button>
          </form>
        </div>
      </div>
    </ArcadeBackdrop>
  );
}
