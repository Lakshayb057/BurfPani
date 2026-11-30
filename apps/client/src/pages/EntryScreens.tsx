import { useEffect, useState, type FormEvent } from 'react';
import { passwordRuleSchema, usernameRuleSchema } from '@barf-pani/shared';
import { ArrowLeft } from 'lucide-react';
import {
  ArcadeBackdrop,
  BrandTitle,
} from '../components/ArcadeDecor';
import BarfPaniHomeScreen from '../components/BarfPaniHomeScreen';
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
        <div className="arcade-card grid w-full max-w-3xl overflow-hidden rounded-3xl md:grid-cols-5">
          {/* Mascot Side Banner */}
          <div className="flex flex-col items-center justify-between border-b border-white/15 bg-gradient-to-b from-rose-500/20 via-slate-900/25 to-cyan-500/20 p-6 text-center md:col-span-2 md:border-r md:border-b-0">
            <BrandTitle size="sm" />
            <div className="my-4 flex items-center justify-center gap-2">
              <MascotPreview mascot="barf" color="red" state="victory" size={88} />
              <MascotPreview mascot="pani" color="blue" state="running" size={88} facing="left" />
            </div>
            <p className="text-xs leading-relaxed text-slate-200/90">
              Save your custom mascot colors, track match history, and climb the global
              leaderboard!
            </p>
          </div>

          {/* Form */}
          <div className="p-6 sm:p-8 md:col-span-3">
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
                        ? 'Min 8 chars, include _ @ . - !'
                        : 'player_one@1 or email'
                    }
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  {mode === 'register' && (
                    <p className="mt-1 text-[11px] text-cyan-200/80">
                      Must be unique, at least 8 characters, and contain a special character (e.g.{' '}
                      <code>_</code>, <code>@</code>, <code>.</code>, <code>-</code>, <code>!</code>).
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
      </div>
    </ArcadeBackdrop>
  );
}

export function GuestEntryScreen() {
  const { setScreen, enterAsGuest } = useGame();
  const [name, setName] = useState(`Runner${Math.floor(100 + Math.random() * 899)}`);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await enterAsGuest(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enter as guest');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ArcadeBackdrop>
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="arcade-card w-full max-w-md rounded-3xl p-6 sm:p-8">
          <button
            onClick={() => setScreen('welcome')}
            className="glass-btn mb-4 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          <div className="glass-subcard mb-4 flex items-center justify-center gap-4 rounded-2xl py-4">
            <MascotPreview mascot="barf" color="red" state="chasing" size={82} />
            <div className="text-xs font-black text-amber-300">VS</div>
            <MascotPreview mascot="pani" color="blue" state="running" size={82} facing="left" />
          </div>

          <h2 className="text-2xl font-black text-white">Quick Guest Entry</h2>
          <p className="mt-1 text-xs text-slate-200/80">
            Enter your name to drop straight into an active public arena anytime — endless 10s
            auto-restarting rounds!
          </p>

          <form onSubmit={(e) => void submit(e)} className="mt-5 space-y-4">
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
              {busy ? 'Joining Live Arena...' : 'Enter Random Public Room'}
            </button>
          </form>
        </div>
      </div>
    </ArcadeBackdrop>
  );
}
