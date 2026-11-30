import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { MAPS } from '@barf-pani/shared';
import { Maximize2, Minimize2, Pause, Snowflake, Droplets, Zap } from 'lucide-react';
import { SettingsModal } from '../components/SettingsModal';
import { VictoryCrackersOverlay } from '../components/VictoryCrackersOverlay';
import { VirtualJoystick } from '../components/VirtualJoystick';
import { useGame } from '../context/GameContext';
import { ArenaScene } from '../game/ArenaScene';
import { getSocket } from '../services/socketClient';

export function GameplayArenaPage() {
  const {
    user,
    snapshot,
    results,
    feed,
    leaveRoom,
    lastFreezeEvent,
    lastRescueEvent,
  } = useGame();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const joystickVecRef = useRef({ dx: 0, dy: 0 });
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const [pauseOpen, setPauseOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [roleBannerVisible, setRoleBannerVisible] = useState(true);
  const [isTouchDevice] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
      : false,
  );

  useEffect(() => {
    setRoleBannerVisible(true);
    const t = window.setTimeout(() => setRoleBannerVisible(false), 3200);
    return () => window.clearTimeout(t);
  }, [snapshot?.matchId]);

  // Mount Phaser 3 game once when entering arena
  useEffect(() => {
    const el = containerRef.current;
    const initialSnap = snapshotRef.current;
    if (!el || !user || !initialSnap) return;

    el.innerHTML = '';

    const scene = new ArenaScene({
      localUserId: user.id,
      initialMapId: initialSnap.mapId,
      initialSnapshot: initialSnap,
      getJoystickVector: () => joystickVecRef.current,
      onSendInput: (input) => {
        getSocket()?.emit('player:input', input);
      },
      onPauseRequest: () => setPauseOpen((prev) => !prev),
    });
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: el,
      width: el.clientWidth || window.innerWidth,
      height: el.clientHeight || window.innerHeight,
      scale: {
        mode: Phaser.Scale.RESIZE,
      },
      render: {
        antialias: true,
        powerPreference: 'high-performance',
      },
      fps: {
        target: 60,
        forceSetTimeOut: false,
      },
      scene: [scene],
      backgroundColor: '#020617',
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
      el.innerHTML = '';
    };
    // Intentionally mount once per matchId
  }, [user?.id, snapshot?.matchId]);

  useEffect(() => {
    if (snapshot && sceneRef.current) {
      sceneRef.current.applySnapshot(snapshot);
    }
  }, [snapshot]);

  useEffect(() => {
    if (lastFreezeEvent && sceneRef.current) {
      sceneRef.current.triggerFreezeEffect(lastFreezeEvent.x, lastFreezeEvent.y);
    }
  }, [lastFreezeEvent]);

  useEffect(() => {
    if (lastRescueEvent && sceneRef.current) {
      sceneRef.current.triggerRescueEffect(lastRescueEvent.x, lastRescueEvent.y);
    }
  }, [lastRescueEvent]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen unsupported in some mobile browsers
    }
  };

  if (!user || !snapshot) return null;

  const me = snapshot.players.find((p) => p.userId === user.id);
  const mins = Math.floor(snapshot.remainingSec / 60);
  const secs = String(snapshot.remainingSec % 60).padStart(2, '0');
  const mapName = MAPS[snapshot.mapId]?.name ?? snapshot.mapId;
  const activeBoostTeam = snapshot.speedBoost?.activeTeam ?? null;
  const boostSecLeft =
    activeBoostTeam && snapshot.speedBoost?.endsAt
      ? Math.max(1, Math.ceil((snapshot.speedBoost.endsAt - snapshot.serverTime) / 1000))
      : null;
  const sortedHits = [...snapshot.players].sort(
    (a, b) => b.freezes + b.rescues - (a.freezes + a.rescues) || a.username.localeCompare(b.username),
  );

  return (
    <div className="relative h-[100svh] w-screen overflow-hidden bg-slate-950 select-none">
      {/* Phaser Canvas Mount */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Top HUD Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-1.5 p-2 sm:gap-2 sm:p-3">
        {/* Team & Player Status */}
        <div className="glass-subcard pointer-events-auto flex items-center gap-2 rounded-2xl px-2.5 py-1.5 sm:gap-3 sm:px-3.5 sm:py-2">
          {me && (
            <div
              className={`flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-black sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                me.team === 'barf'
                  ? 'bg-rose-500/25 text-rose-200'
                  : 'bg-cyan-500/25 text-cyan-200'
              }`}
            >
              {me.team === 'barf' ? (
                <Snowflake className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              ) : (
                <Droplets className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
              <span>{me.team.toUpperCase()}</span>
            </div>
          )}
          <div className="text-[11px] sm:text-xs">
            <div className="hidden font-bold text-white sm:block">{mapName}</div>
            <div className="text-slate-200">
              <span
                className={`font-bold uppercase ${
                  me?.state === 'frozen' ? 'text-sky-300' : 'text-emerald-300'
                }`}
              >
                {me?.state ?? 'playing'}
              </span>
              {me && ` • ${me.score}p`}
            </div>
          </div>
        </div>

        {/* Center Match Timer + Team Counts + Speed Boost Pill */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          <div className="glass-subcard flex items-center gap-2 rounded-2xl px-2.5 py-1.5 shadow-xl sm:gap-4 sm:px-5 sm:py-2">
            <div className="text-center">
              <div className="text-[9px] font-bold uppercase text-rose-200 sm:text-[10px]">❄</div>
              <div className="text-xs font-black text-white sm:text-base">{snapshot.counts.barfActive}</div>
            </div>
            <div className="glass-subcard rounded-xl px-2.5 py-0.5 text-center sm:px-3.5 sm:py-1">
              <div
                className={`font-mono text-lg font-black sm:text-2xl ${
                  snapshot.remainingSec <= 15 ? 'animate-pulse text-rose-400' : 'text-amber-300'
                }`}
              >
                {mins}:{secs}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[9px] font-bold uppercase text-cyan-200 sm:text-[10px]">💧</div>
              <div className="text-xs font-black text-white sm:text-base">
                {snapshot.counts.paniActive}{' '}
                <span className="text-[10px] font-semibold text-sky-200 sm:text-xs">
                  ({snapshot.counts.paniFrozen})
                </span>
              </div>
            </div>
          </div>

          {activeBoostTeam && (
            <div
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-[10px] font-black uppercase tracking-wider shadow-lg backdrop-blur-md sm:text-xs ${
                activeBoostTeam === 'barf'
                  ? 'border-rose-300/60 bg-rose-500/35 text-rose-100'
                  : 'border-cyan-300/60 bg-cyan-500/35 text-cyan-100'
              }`}
            >
              <Zap className="h-3 w-3 text-amber-300" />
              {activeBoostTeam === 'barf' ? 'BURF' : 'PANI'} 1.2x SPEED
              {boostSecLeft !== null ? ` • ${boostSecLeft}s` : ''}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => void toggleFullscreen()}
            className="glass-btn rounded-xl p-2 text-white sm:p-2.5"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setPauseOpen(true)}
            className="glass-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold text-white sm:gap-1.5 sm:px-3"
          >
            <Pause className="h-4 w-4" /> <span className="hidden sm:inline">Menu</span>
          </button>
        </div>
      </div>

      {/* Top-Left Excel-Style Hits Table (Player | Burf | Pani) */}
      <div className="glass-subcard pointer-events-none absolute top-14 left-2 z-20 max-h-40 overflow-hidden rounded-xl border border-white/25 sm:top-16 sm:left-3 sm:max-h-56">
        <table className="w-48 border-collapse text-left text-[11px] sm:w-60 sm:text-xs">
          <thead>
            <tr className="bg-slate-950/70 text-[10px] font-black uppercase tracking-wider text-slate-200">
              <th className="border-r border-b border-white/20 px-2 py-1">Player</th>
              <th className="border-r border-b border-white/20 px-2 py-1 text-center text-rose-300">
                Burf
              </th>
              <th className="border-b border-white/20 px-2 py-1 text-center text-cyan-300">
                Pani
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedHits.slice(0, 8).map((p, idx) => {
              const isMe = p.userId === user.id;
              return (
                <tr
                  key={p.userId}
                  className={
                    isMe
                      ? 'bg-cyan-500/20 font-bold text-white'
                      : idx % 2 === 0
                        ? 'bg-slate-900/35 text-slate-100'
                        : 'bg-slate-950/30 text-slate-200'
                  }
                >
                  <td className="max-w-[96px] truncate border-r border-b border-white/15 px-2 py-1 sm:max-w-[130px]">
                    {p.username}
                  </td>
                  <td className="border-r border-b border-white/15 px-2 py-1 text-center font-mono font-bold text-rose-300">
                    {p.freezes}
                  </td>
                  <td className="border-b border-white/15 px-2 py-1 text-center font-mono font-bold text-cyan-300">
                    {p.rescues}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Freeze / Rescue Notifications */}
      <div className="pointer-events-none absolute top-16 right-2 z-20 flex max-w-[210px] flex-col items-end gap-1 sm:right-3 sm:max-w-xs">
        {feed.map((item) => (
          <div
            key={item.id}
            className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md sm:px-3 sm:py-1.5 sm:text-xs ${
              item.kind === 'freeze'
                ? 'border-rose-400/30 bg-rose-950/70 text-rose-200'
                : item.kind === 'rescue'
                  ? 'border-cyan-400/30 bg-cyan-950/70 text-cyan-200'
                  : 'border-amber-400/30 bg-slate-900/75 text-amber-200'
            }`}
          >
            {item.text}
          </div>
        ))}
      </div>

      {/* Instant-Start Role Callout */}
      {roleBannerVisible && me && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex justify-center px-4 sm:top-20">
          <div
            className={`glass-subcard rounded-full px-5 py-2 text-center text-xs font-black tracking-wide shadow-xl sm:text-sm ${
              me.team === 'barf'
                ? 'border-rose-400/50 bg-rose-950/60 text-rose-100'
                : 'border-cyan-400/50 bg-cyan-950/60 text-cyan-100'
            }`}
          >
            {me.team === 'barf'
              ? '❄ YOU ARE BARF (CHASER) — Freeze all PANI runners!'
              : '💧 YOU ARE PANI (RUNNER) — Dodge chasers & rescue frozen teammates!'}
          </div>
        </div>
      )}

      {/* Frozen Overlay Reminder */}
      {me?.state === 'frozen' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-40 z-20 flex justify-center px-3 sm:bottom-44 lg:bottom-10">
          <div className="rounded-full border border-sky-300/50 bg-sky-950/85 px-4 py-2 text-center text-xs font-black tracking-wide text-sky-200 shadow-lg backdrop-blur">
            ❄ YOU ARE FROZEN — Wait for an active PANI teammate to touch &amp; rescue you!
          </div>
        </div>
      )}

      {/* Centered Mobile / Touch Virtual Joystick */}
      <div
        className={`fixed bottom-4 left-1/2 z-20 -translate-x-1/2 sm:bottom-5 ${
          isTouchDevice ? '' : 'lg:hidden'
        }`}
      >
        <VirtualJoystick
          onChange={(vec) => {
            joystickVecRef.current = vec;
          }}
        />
      </div>

      {/* Main-Screen End-of-Match Victory Symbol + Crackers Celebration */}
      {results && results.matchId === snapshot.matchId && (
        <VictoryCrackersOverlay results={results} />
      )}

      <SettingsModal
        open={pauseOpen}
        onClose={() => setPauseOpen(false)}
        inMatch
        onLeaveMatch={() => {
          setPauseOpen(false);
          leaveRoom();
        }}
      />
    </div>
  );
}
