import { useEffect, useState, type FormEvent } from 'react';
import {
  GAME_CONFIG_DEFAULTS,
  MAP_LIST,
  MAPS,
  type MapId,
  type RoomVisibility,
} from '@barf-pani/shared';
import {
  Copy,
  Check,
  Crown,
  Users,
  Play,
  Sliders,
  LogOut,
  Clock,
  Shuffle,
} from 'lucide-react';
import { ArcadeBackdrop, PageBackHeader } from '../components/ArcadeDecor';
import { GroundThumbnail, MapSelectionModal } from '../components/MapSelectionModal';
import { MascotPreview } from '../components/MascotPreview';
import { useGame } from '../context/GameContext';

export function PublicMatchmakingScreen() {
  const { room, user, leaveRoom } = useGame();
  const connectedPlayers = room?.players ?? [];
  const minPlayers = room?.settings.minPlayers ?? 4;
  const maxPlayers = room?.settings.maxPlayers ?? 12;
  const mapLabel =
    room && room.settings.mapId !== 'random'
      ? MAPS[room.settings.mapId]?.name ?? 'Selected Ground'
      : 'Random Ground';

  return (
    <ArcadeBackdrop>
      <div className="flex min-h-screen items-center justify-center px-4 py-8">
        <div className="arcade-card w-full max-w-xl rounded-3xl p-6 text-center sm:p-8">
          <div className="mb-4 flex justify-center gap-3">
            <MascotPreview
              mascot="barf"
              color={user?.customization.barfColor ?? 'red'}
              state="chasing"
              size={84}
            />
            <MascotPreview
              mascot="pani"
              color={user?.customization.paniColor ?? 'blue'}
              state="running"
              size={84}
              facing="left"
            />
          </div>

          <h2 className="text-2xl font-black text-white">Matching Players...</h2>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
            {mapLabel} • 5-Minute Round
          </p>

          <div className="glass-subcard mt-5 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-200">
              <span>Players Ready in Ground</span>
              <span className="font-mono text-sm font-black text-cyan-300">
                {connectedPlayers.length} / {minPlayers} min (max {maxPlayers})
              </span>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-950/60">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((connectedPlayers.length / minPlayers) * 100))}%`,
                }}
              />
            </div>

            {connectedPlayers.length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {connectedPlayers.map((p) => (
                  <span
                    key={p.userId}
                    className={`rounded-xl px-3 py-1 text-xs font-bold ${
                      p.userId === user?.id
                        ? 'border border-cyan-300/60 bg-cyan-400/20 text-cyan-100'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {p.username}
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={leaveRoom}
            className="glass-btn mt-6 inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-rose-200 hover:border-rose-400/50 hover:bg-rose-500/20"
          >
            <LogOut className="h-4 w-4" /> Cancel Matchmaking
          </button>
        </div>
      </div>
    </ArcadeBackdrop>
  );
}

export function CreateRoomPanel({ onBack }: { onBack: () => void }) {
  const { user, createRoom } = useGame();
  const [visibility, setVisibility] = useState<RoomVisibility>('private');
  const [mapId, setMapId] = useState<MapId | 'random'>('random');
  const [duration, setDuration] = useState<number>(GAME_CONFIG_DEFAULTS.MATCH_DURATION_SEC);
  const [maxPlayers, setMaxPlayers] = useState<number>(GAME_CONFIG_DEFAULTS.MAX_PLAYERS);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const effectiveVisibility: RoomVisibility = !user?.isGuest ? 'private' : visibility;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createRoom(effectiveVisibility, {
        mapId,
        matchDurationSec: duration,
        maxPlayers,
      });
    } catch {
      // Error banner is displayed by GameContext
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-3xl">
      <PageBackHeader
        title="Create Private Room"
        subtitle="Generate a unique Room ID & customize ground theme, duration, and capacity."
        onBack={onBack}
      />

      <form onSubmit={(e) => void submit(e)} className="arcade-card space-y-5 rounded-3xl p-6 sm:p-7">
        {user?.isGuest && (
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-300">
              Room Visibility
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['private', 'public'] as RoomVisibility[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibility(v)}
                  className={`rounded-2xl border py-3 text-sm font-black capitalize backdrop-blur-md transition ${
                    visibility === v
                      ? 'border-cyan-300 bg-cyan-400/25 text-white shadow-[0_0_20px_rgba(34,211,238,0.18)]'
                      : 'glass-subcard text-slate-200/80 hover:border-white/40 hover:text-white'
                  }`}
                >
                  {v === 'private' ? '🔒 Private (Room Code)' : '🌐 Public (Open Lobby)'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-100">
              Ground Theme
            </label>
            <button
              type="button"
              onClick={() => setMapModalOpen(true)}
              className="text-xs font-bold text-cyan-300 hover:underline"
            >
              Preview All Grounds
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <button
              type="button"
              onClick={() => setMapId('random')}
              className={`flex flex-col rounded-2xl border p-2.5 text-left text-xs font-bold backdrop-blur-md transition ${
                mapId === 'random'
                  ? 'border-cyan-300 bg-cyan-400/25 text-white shadow-[0_0_18px_rgba(34,211,238,0.18)]'
                  : 'glass-subcard text-slate-100 hover:border-white/40'
              }`}
            >
              <div className="glass-subcard mb-2 flex h-16 w-full items-center justify-center rounded-lg border-dashed border-cyan-300/45">
                <Shuffle className="h-6 w-6 text-cyan-300" />
              </div>
              <div>Random Ground</div>
              <div className="mt-0.5 text-[10px] font-normal text-slate-200/75">
                Any of {MAP_LIST.length} arenas
              </div>
            </button>
            {MAP_LIST.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMapId(m.id)}
                className={`flex flex-col rounded-2xl border p-2.5 text-left text-xs font-bold backdrop-blur-md transition ${
                  mapId === m.id
                    ? 'border-cyan-300 bg-cyan-400/25 text-white shadow-[0_0_18px_rgba(34,211,238,0.18)]'
                    : 'glass-subcard text-slate-100 hover:border-white/40'
                }`}
              >
                <GroundThumbnail map={m} className="mb-2 h-16 w-full" />
                <div className="truncate">{m.name}</div>
                <div className="mt-0.5 text-[10px] font-normal text-slate-200/75">
                  {m.theme.ambientLabel}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100">
              <Clock className="h-3.5 w-3.5 text-amber-300" /> Match Duration
            </label>
            <div className="grid grid-cols-4 gap-2">
              {GAME_CONFIG_DEFAULTS.MATCH_DURATION_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDuration(sec)}
                  className={`rounded-xl border py-2 text-xs font-black backdrop-blur-md transition ${
                    duration === sec
                      ? 'border-cyan-300 bg-cyan-400/25 text-white'
                      : 'glass-subcard text-slate-200/80 hover:text-white'
                  }`}
                >
                  {sec / 60}m
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
              <span>Max Players</span>
              <span className="text-cyan-300">{maxPlayers}</span>
            </div>
            <input
              type="range"
              min={GAME_CONFIG_DEFAULTS.MIN_PLAYERS}
              max={GAME_CONFIG_DEFAULTS.MAX_PLAYERS}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 py-3.5 text-sm font-black text-slate-950 shadow-xl shadow-cyan-500/25 hover:brightness-110 disabled:opacity-50"
        >
          {busy ? 'Creating Room...' : 'Create Room Lobby'}
        </button>
      </form>

      <MapSelectionModal
        open={mapModalOpen}
        selectedMapId={mapId}
        onSelect={setMapId}
        onClose={() => setMapModalOpen(false)}
      />
    </div>
  );
}

export function CreatePrivateRoomScreen() {
  const { setScreen } = useGame();
  return (
    <ArcadeBackdrop>
      <div className="mx-auto flex max-w-3xl justify-center px-4 py-8">
        <CreateRoomPanel onBack={() => setScreen('menu')} />
      </div>
    </ArcadeBackdrop>
  );
}

export function JoinRoomPanel({ onBack }: { onBack: () => void }) {
  const { joinRoom, pendingRoomCode, clearPendingRoomCode } = useGame();
  const [code, setCode] = useState(pendingRoomCode ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pendingRoomCode) {
      setCode(pendingRoomCode);
      clearPendingRoomCode();
    }
  }, [pendingRoomCode, clearPendingRoomCode]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await joinRoom(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="arcade-card w-full max-w-md rounded-3xl p-6 sm:p-8">
      <PageBackHeader
        title="Join Private Room"
        subtitle="Enter the 6-character code shared by your room host."
        onBack={onBack}
      />

      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <input
          required
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABC123"
          className="glass-input w-full rounded-2xl px-4 py-4 text-center font-mono text-3xl font-black tracking-[0.35em] text-cyan-200 uppercase"
        />

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || code.trim().length < 6}
          className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
        >
          {busy ? 'Joining...' : 'Join Lobby'}
        </button>
      </form>
    </div>
  );
}

export function JoinPrivateRoomScreen() {
  const { setScreen } = useGame();
  return (
    <ArcadeBackdrop>
      <div className="flex min-h-screen items-center justify-center p-4">
        <JoinRoomPanel onBack={() => setScreen('menu')} />
      </div>
    </ArcadeBackdrop>
  );
}

export function RoomLobbyScreen() {
  const {
    user,
    room,
    countdown,
    leaveRoom,
    toggleReady,
    updateRoomSettings,
    startMatch,
  } = useGame();
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  if (!room || !user) return null;

  const isHost = room.hostId === user.id;
  const me = room.players.find((p) => p.userId === user.id);
  const waitingPlayers = room.players.filter((p) => !p.isHost && (!p.isReady || p.state !== 'ready'));
  const hasEnoughPlayers = room.players.length >= room.settings.minPlayers;
  const allReady = waitingPlayers.length === 0;
  const canStart = isHost && hasEnoughPlayers && allReady && room.status === 'waiting';

  const copyCode = async () => {
    await navigator.clipboard.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const copyInviteLink = async () => {
    const inviteUrl = `${window.location.origin}/room/${room.roomCode}`;
    await navigator.clipboard.writeText(inviteUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleStart = async () => {
    setStarting(true);
    try {
      await startMatch();
    } catch {
      // Error banner is displayed by GameContext
    } finally {
      setStarting(false);
    }
  };

  return (
    <ArcadeBackdrop>
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Room Header */}
        <div className="arcade-card mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-white">
                {room.visibility} Room
              </span>
              <span>•</span>
              <span className="text-cyan-300">
                {room.players.length} / {room.settings.maxPlayers} Players Connected
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-3xl font-black tracking-widest text-cyan-300">
                {room.roomCode}
              </span>
              <button
                onClick={() => void copyCode()}
                className="glass-btn flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy Code'}
              </button>
              {room.visibility === 'private' && (
                <button
                  onClick={() => void copyInviteLink()}
                  className="glass-btn flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-cyan-200"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Link Copied!' : 'Copy Link'}
                </button>
              )}
            </div>
          </div>

          <button
            onClick={leaveRoom}
            className="flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-2.5 text-xs font-bold text-rose-100 backdrop-blur-md hover:bg-rose-500/30"
          >
            <LogOut className="h-4 w-4" /> Leave Room
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Players Grid */}
          <div className="arcade-card rounded-3xl p-5 lg:col-span-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-100">
                Arena Roster ({room.players.length}/{room.settings.maxPlayers})
              </h2>
              <span className="text-xs text-slate-200/75">
                Minimum {room.settings.minPlayers} players to launch
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {room.players.map((p) => (
                <div
                  key={p.userId}
                  className={`flex items-center justify-between rounded-2xl border p-3 backdrop-blur-md transition ${
                    p.userId === user.id
                      ? 'border-cyan-300/60 bg-cyan-400/18'
                      : 'glass-subcard'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="glass-subcard rounded-xl p-1">
                      <MascotPreview
                        mascot="pani"
                        color={p.customization.paniColor}
                        state={p.isReady ? 'running' : 'idle'}
                        size={48}
                        animate={p.isReady}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-black text-white">
                        {p.username}
                        {p.isBot && (
                          <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                            BOT
                          </span>
                        )}
                        {p.isHost && <Crown className="h-4 w-4 text-amber-400" />}
                      </div>
                      <div className="text-[11px] text-slate-200/75">
                        {p.userId === user.id ? 'You' : p.isGuest ? 'Guest' : 'Player'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-black ${
                      p.isHost
                        ? 'bg-amber-400/25 text-amber-200'
                        : p.isReady
                          ? 'bg-emerald-400/25 text-emerald-200'
                          : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {p.isHost ? 'HOST' : p.isReady ? 'READY' : 'WAITING'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Match Controls & Ground Theme */}
          <div className="arcade-card flex flex-col justify-between rounded-3xl p-5 lg:col-span-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-100">
                <Sliders className="h-4 w-4 text-cyan-300" /> Match Settings
              </div>

              <div className="glass-subcard rounded-2xl p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-200/80">Ground Theme</span>
                  {isHost && (
                    <button
                      onClick={() => setMapModalOpen(true)}
                      className="text-xs font-bold text-cyan-300 hover:underline"
                    >
                      Expand Previews
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {isHost && (
                    <button
                      onClick={() => void updateRoomSettings(undefined, { mapId: 'random' })}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left text-[11px] font-bold backdrop-blur-md transition ${
                        room.settings.mapId === 'random'
                          ? 'border-cyan-300 bg-cyan-400/25 text-white'
                          : 'glass-subcard text-slate-200 hover:border-white/40'
                      }`}
                    >
                      <Shuffle className="h-4 w-4 shrink-0 text-cyan-300" />
                      <span className="truncate">Random</span>
                    </button>
                  )}
                  {MAP_LIST.map((m) => {
                    const active = room.settings.mapId === m.id;
                    return isHost ? (
                      <button
                        key={m.id}
                        onClick={() => void updateRoomSettings(undefined, { mapId: m.id })}
                        className={`flex flex-col rounded-xl border p-1.5 text-left transition ${
                          active
                            ? 'border-cyan-300 bg-cyan-400/25 text-white'
                            : 'glass-subcard text-slate-200 hover:border-white/40'
                        }`}
                      >
                        <GroundThumbnail map={m} className="mb-1 h-11 w-full" />
                        <span className="truncate text-[10px] font-bold">{m.name}</span>
                      </button>
                    ) : (
                      <div
                        key={m.id}
                        className={`flex flex-col rounded-xl border p-1.5 text-left ${
                          active
                            ? 'border-cyan-300 bg-cyan-400/20 text-white'
                            : 'glass-subcard opacity-75'
                        }`}
                      >
                        <GroundThumbnail map={m} className="mb-1 h-11 w-full" />
                        <span className="truncate text-[10px] font-bold">{m.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="glass-subcard rounded-2xl p-4 text-sm">
                <div className="text-xs font-bold uppercase text-slate-200/80">Duration</div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="font-black text-white">{room.settings.matchDurationSec}s</span>
                  {isHost && (
                    <div className="flex gap-1">
                      {GAME_CONFIG_DEFAULTS.MATCH_DURATION_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          onClick={() =>
                            void updateRoomSettings(undefined, { matchDurationSec: sec })
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            room.settings.matchDurationSec === sec
                              ? 'bg-cyan-400 text-slate-950'
                              : 'bg-white/10 text-slate-100 hover:bg-white/20'
                          }`}
                        >
                          {sec / 60}m
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {!isHost && me && (
                <button
                  onClick={() => toggleReady(!me.isReady)}
                  className={`w-full rounded-2xl py-3.5 text-sm font-black transition ${
                    me.isReady
                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : 'bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 shadow-lg'
                  }`}
                >
                  {me.isReady ? 'Ready! (Click to Unready)' : 'Mark Ready'}
                </button>
              )}

              {isHost && (
                <button
                  onClick={() => void handleStart()}
                  disabled={!canStart || starting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400 py-4 text-sm font-black text-slate-950 shadow-xl shadow-cyan-500/25 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  {!hasEnoughPlayers
                    ? 'Start Match'
                    : !allReady
                      ? `Waiting for ${waitingPlayers.length} Player(s) Ready`
                      : starting
                        ? 'Launching Arena...'
                        : 'Start Match Instantly'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <MapSelectionModal
        open={mapModalOpen}
        selectedMapId={room.settings.mapId}
        onSelect={(mapId) => void updateRoomSettings(undefined, { mapId })}
        onClose={() => setMapModalOpen(false)}
      />

      {countdown && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md">
          <div className="glass-modal w-full max-w-md rounded-3xl p-8 text-center">
            <div className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-cyan-300">
              {MAPS[countdown.mapId].name}
            </div>
            <div className="mt-4 text-7xl font-black text-amber-300 drop-shadow">
              {countdown.secondsRemaining}
            </div>
            <div className="mt-4 flex justify-center">
              <MascotPreview
                mascot={countdown.myTeam}
                color={
                  countdown.myTeam === 'barf'
                    ? user.customization.barfColor
                    : user.customization.paniColor
                }
                state={countdown.myTeam === 'barf' ? 'chasing' : 'running'}
                size={140}
              />
            </div>
            <div
              className={`mt-3 text-2xl font-black ${
                countdown.myTeam === 'barf' ? 'text-rose-400' : 'text-cyan-300'
              }`}
            >
              {countdown.myTeam === 'barf'
                ? '❄ YOU ARE BARF (CHASER)'
                : '💧 YOU ARE PANI (RUNNER)'}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {countdown.myTeam === 'barf'
                ? 'Chase & tag active PANI runners to freeze them all before time expires!'
                : 'Outrun BARF chasers on the ground and touch frozen teammates to rescue them!'}
            </p>
          </div>
        </div>
      )}
    </ArcadeBackdrop>
  );
}
