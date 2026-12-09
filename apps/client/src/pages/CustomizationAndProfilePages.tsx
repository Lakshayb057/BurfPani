import { useState, type FormEvent } from 'react';
import {
  MASCOT_COLORS,
  passwordRuleSchema,
  type MascotAnimationState,
  type MascotColorId,
} from '@barf-pani/shared';
import { Check, Snowflake, Droplets, Award, Shield, Flame, HeartHandshake } from 'lucide-react';
import { ArcadeBackdrop, FairPlayBadge, PageBackHeader } from '../components/ArcadeDecor';
import { MascotPreview } from '../components/MascotPreview';
import { useGame } from '../context/GameContext';
import { apiClient } from '../services/apiClient';

const COLOR_LIST = Object.values(MASCOT_COLORS);

export function CharacterCustomizationScreen({
  inline = false,
  onBack,
}: {
  inline?: boolean;
  onBack?: () => void;
} = {}) {
  const { user, updateCustomization, setScreen } = useGame();
  const [barfAnim, setBarfAnim] = useState<MascotAnimationState>('chasing');
  const [paniAnim, setPaniAnim] = useState<MascotAnimationState>('running');
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const selectColor = async (team: 'barf' | 'pani', color: MascotColorId) => {
    setSaving(true);
    try {
      await updateCustomization(team === 'barf' ? { barfColor: color } : { paniColor: color });
    } catch {
      // Error surfaced cleanly via GameContext banner
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div className={inline ? 'w-full max-w-5xl' : 'mx-auto max-w-5xl px-4 py-8'}>
      <PageBackHeader
        title="Mascot Dressing Studio"
        subtitle="Pick independent colors for both BARF and PANI mascots."
        onBack={() => (onBack ? onBack() : setScreen('menu'))}
        rightSlot={
          <div className="flex items-center gap-2">
            {saving && (
              <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-xs font-bold text-cyan-300">
                Saving...
              </span>
            )}
            <FairPlayBadge />
          </div>
        }
      />

        <div className="grid gap-6 md:grid-cols-2">
          {/* BARF Dressing Stage */}
          <div className="arcade-card overflow-hidden rounded-3xl border-rose-500/30 p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-lg font-black text-rose-300">
                <Snowflake className="h-5 w-5" /> BARF (Chaser)
              </span>
              <div className="glass-subcard flex gap-1 rounded-xl p-1 text-xs">
                {(['idle', 'chasing', 'victory'] as MascotAnimationState[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => setBarfAnim(st)}
                    className={`rounded-lg px-2.5 py-1 font-bold capitalize transition ${
                      barfAnim === st ? 'bg-rose-500 text-white shadow' : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-subcard relative my-5 flex flex-col items-center justify-center overflow-hidden rounded-2xl border-rose-300/30 bg-gradient-to-b from-rose-500/18 via-slate-900/20 to-rose-950/30 py-7">
              <div className="pointer-events-none absolute bottom-3 h-10 w-36 rounded-full bg-rose-500/25 blur-xl" />
              <MascotPreview
                mascot="barf"
                color={user.customization.barfColor}
                state={barfAnim}
                size={168}
              />
              <span className="glass-subcard mt-2 rounded-full px-3 py-0.5 text-xs font-bold capitalize text-rose-100">
                {MASCOT_COLORS[user.customization.barfColor].label}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {COLOR_LIST.map((c) => {
                const selected = user.customization.barfColor === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => void selectColor('barf', c.id)}
                    className={`flex flex-col items-center rounded-2xl border p-2.5 backdrop-blur-md transition ${
                      selected
                        ? 'border-white bg-white/20 shadow-lg'
                        : 'glass-subcard hover:border-white/40'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/40 shadow-inner"
                      style={{ backgroundColor: c.primaryHex }}
                    >
                      {selected && <Check className="h-4 w-4 text-white" />}
                    </span>
                    <span className="mt-1.5 text-[11px] font-bold text-slate-200">
                      {c.id.toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PANI Dressing Stage */}
          <div className="arcade-card overflow-hidden rounded-3xl border-cyan-500/30 p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-lg font-black text-cyan-300">
                <Droplets className="h-5 w-5" /> PANI (Runner)
              </span>
              <div className="glass-subcard flex gap-1 rounded-xl p-1 text-xs">
                {(['idle', 'running', 'frozen', 'rescued'] as MascotAnimationState[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => setPaniAnim(st)}
                    className={`rounded-lg px-2 py-1 font-bold capitalize transition ${
                      paniAnim === st ? 'bg-cyan-400 text-slate-950 shadow' : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-subcard relative my-5 flex flex-col items-center justify-center overflow-hidden rounded-2xl border-cyan-300/30 bg-gradient-to-b from-cyan-500/18 via-slate-900/20 to-cyan-950/30 py-7">
              <div className="pointer-events-none absolute bottom-3 h-10 w-36 rounded-full bg-cyan-500/25 blur-xl" />
              <MascotPreview
                mascot="pani"
                color={user.customization.paniColor}
                state={paniAnim}
                size={168}
              />
              <span className="glass-subcard mt-2 rounded-full px-3 py-0.5 text-xs font-bold capitalize text-cyan-100">
                {MASCOT_COLORS[user.customization.paniColor].label}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {COLOR_LIST.map((c) => {
                const selected = user.customization.paniColor === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => void selectColor('pani', c.id)}
                    className={`flex flex-col items-center rounded-2xl border p-2.5 backdrop-blur-md transition ${
                      selected
                        ? 'border-white bg-white/20 shadow-lg'
                        : 'glass-subcard hover:border-white/40'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/40 shadow-inner"
                      style={{ backgroundColor: c.primaryHex }}
                    >
                      {selected && <Check className="h-4 w-4 text-white" />}
                    </span>
                    <span className="mt-1.5 text-[11px] font-bold text-slate-200">
                      {c.id.toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
  );

  return inline ? content : <ArcadeBackdrop>{content}</ArcadeBackdrop>;
}

export function ProfileScreen({
  inline = false,
  onBack,
}: {
  inline?: boolean;
  onBack?: () => void;
} = {}) {
  const { user, refreshProfile, setScreen, changePassword } = useGame();
  const [username, setUsername] = useState(user?.username ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  if (!user) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiClient.updateProfile({ username });
      await refreshProfile();
      setMsg('Profile updated!');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Update failed');
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    const check = passwordRuleSchema.safeParse(newPassword);
    if (!check.success) {
      setPwErr(check.error.issues[0]?.message ?? 'Invalid new password');
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password changed cleanly! All other sessions were signed out.');
    } catch (error) {
      setPwErr(error instanceof Error ? error.message : 'Password change failed');
    } finally {
      setPwBusy(false);
    }
  };

  const winRate =
    user.statistics.matchesPlayed > 0
      ? Math.round((user.statistics.matchesWon / user.statistics.matchesPlayed) * 100)
      : 0;

  const stats = [
    { label: 'Matches Played', value: user.statistics.matchesPlayed, icon: Flame, color: 'text-amber-300' },
    { label: 'Matches Won', value: `${user.statistics.matchesWon} (${winRate}%)`, icon: Award, color: 'text-emerald-300' },
    { label: 'Unique Freezes', value: user.statistics.totalFreezes, icon: Snowflake, color: 'text-rose-300' },
    { label: 'Teammates Rescued', value: user.statistics.totalRescues, icon: HeartHandshake, color: 'text-cyan-300' },
    { label: 'Survivals', value: user.statistics.totalSurvivals, icon: Shield, color: 'text-sky-300' },
    { label: 'MVP Chaser Awards', value: user.statistics.mvpCount, icon: Award, color: 'text-yellow-300' },
  ];

  const content = (
    <div className={inline ? 'w-full max-w-4xl' : 'mx-auto max-w-4xl px-4 py-8'}>
      <PageBackHeader
        title="Player Profile"
        subtitle="Your BARF-PANI career statistics and mascot identity"
        onBack={() => (onBack ? onBack() : setScreen('menu'))}
      />

        <div className="arcade-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-6">
            <div className="flex items-center gap-4">
              <div className="glass-subcard flex items-center gap-1 rounded-2xl p-2">
                <MascotPreview
                  mascot="barf"
                  color={user.customization.barfColor}
                  state="idle"
                  size={64}
                  animate={false}
                />
                <MascotPreview
                  mascot="pani"
                  color={user.customization.paniColor}
                  state="idle"
                  size={64}
                  animate={false}
                />
              </div>
              <div>
                <h2 className="text-2xl font-black text-white">{user.username}</h2>
                <p className="text-xs text-slate-200/80">
                  {user.isGuest ? 'Guest Session (temporary)' : user.email ?? 'Registered Competitor'}
                </p>
              </div>
            </div>
            <div className="glass-subcard rounded-2xl border-cyan-300/35 bg-gradient-to-br from-cyan-400/20 to-sky-900/25 px-5 py-3 text-right">
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-200">
                Total Career Score
              </div>
              <div className="text-3xl font-black text-white">{user.statistics.totalScore}</div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3">
            {stats.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.label}
                  className="glass-subcard rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-200/80">{s.label}</span>
                    <Icon className={`h-4 w-4 ${s.color}`} />
                  </div>
                  <div className="mt-1.5 text-2xl font-black text-white">{s.value}</div>
                </div>
              );
            })}
          </div>

          {!user.isGuest && (
            <>
              <form
                onSubmit={(e) => void save(e)}
                className="mt-6 space-y-3 border-t border-white/15 pt-6"
              >
                <label className="block text-xs font-semibold text-slate-100">
                  Update Username <span className="text-slate-300">(unique, min 8 characters)</span>
                </label>
                <div className="flex gap-3">
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    minLength={8}
                    maxLength={24}
                    className="glass-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-cyan-500 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-cyan-400"
                  >
                    Save
                  </button>
                </div>
                {msg && <p className="text-xs text-emerald-400">{msg}</p>}
                {err && <p className="text-xs text-red-400">{err}</p>}
              </form>

              <form
                onSubmit={(e) => void handlePasswordChange(e)}
                className="mt-6 space-y-3 border-t border-white/15 pt-6"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-cyan-200">
                  Account Security • Change Password
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current Password"
                    className="glass-input rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New Password (8+ chars, letter + number)"
                    className="glass-input rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-2.5 text-sm font-black text-slate-950 hover:brightness-110 disabled:opacity-50"
                >
                  {pwBusy ? 'Updating...' : 'Update Password'}
                </button>
                {pwMsg && <p className="text-xs text-emerald-400">{pwMsg}</p>}
                {pwErr && <p className="text-xs text-red-400">{pwErr}</p>}
              </form>
            </>
          )}
        </div>
      </div>
  );

  return inline ? content : <ArcadeBackdrop>{content}</ArcadeBackdrop>;
}
