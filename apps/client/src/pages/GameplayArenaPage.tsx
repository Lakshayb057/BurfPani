import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlayerInputPayload } from '@barf-pani/shared';
import { SettingsModal } from '../components/SettingsModal';
import { VictoryCrackersOverlay } from '../components/VictoryCrackersOverlay';
import { VirtualJoystick } from '../components/VirtualJoystick';
import { useGame } from '../context/GameContext';
import { Arena3DScene } from '../game/Arena3DScene';
import { audioManager } from '../game/AudioManager';
import { VoiceChatManager, type VoiceStateSnapshot } from '../game/VoiceChatManager';
import { useNetworkStats } from '../hooks/useNetworkStats';
import { getSocket } from '../services/socketClient';
import { isFullscreenActive, toggleFullscreenLandscape } from '../utils/fullscreen';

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

  const joystickVecRef = useRef({ dx: 0, dy: 0 });
  const [jumpSignal, setJumpSignal] = useState(0);

  const [pauseOpen, setPauseOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  const [roleBannerVisible, setRoleBannerVisible] = useState(true);
  const netStats = useNetworkStats(snapshot);
  const [controlsOpacity, setControlsOpacity] = useState(() => audioManager.getSettings().controlsOpacity);
  const voiceRef = useRef<VoiceChatManager | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceStateSnapshot>({
    micMuted: true,
    speakerEnabled: true,
    micError: null,
    localSpeaking: false,
    peerStates: {},
    mutedPeerIds: {},
  });
  const [isTouchDevice] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
      : false,
  );

  useEffect(() => {
    return audioManager.subscribe((s) => setControlsOpacity(s.controlsOpacity));
  }, []);

  // In-Arena WebRTC Voice Chat ("Talk Mode") — active only while inside the arena
  useEffect(() => {
    const sock = getSocket();
    const roomCode = snapshot?.roomCode;
    const userId = user?.id;
    if (!sock || !roomCode || !userId) return;

    const mgr = new VoiceChatManager(sock, roomCode, userId, setVoiceState);
    voiceRef.current = mgr;
    void mgr.start();

    const onVoiceKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') void mgr.toggleMic();
      if (e.code === 'KeyN') mgr.toggleSpeaker();
    };
    window.addEventListener('keydown', onVoiceKey);

    return () => {
      window.removeEventListener('keydown', onVoiceKey);
      mgr.destroy();
      if (voiceRef.current === mgr) voiceRef.current = null;
    };
  }, [snapshot?.roomCode, user?.id]);

  useEffect(() => {
    setRoleBannerVisible(true);
    const t = window.setTimeout(() => setRoleBannerVisible(false), 3200);
    return () => window.clearTimeout(t);
  }, [snapshot?.matchId]);

  const handleSendInput = useCallback((input: PlayerInputPayload) => {
    getSocket()?.emit('player:input', input);
  }, []);

  const handlePauseRequest = useCallback(() => {
    setPauseOpen((prev) => !prev);
  }, []);

  const toggleFullscreen = async () => {
    const active = await toggleFullscreenLandscape();
    setIsFullscreen(active);
  };

  if (!user || !snapshot) return null;

  const me = snapshot.players.find((p) => p.userId === user.id);
  const mins = Math.floor(snapshot.remainingSec / 60);
  const secs = String(snapshot.remainingSec % 60).padStart(2, '0');
  const sortedHits = [...snapshot.players].sort(
    (a, b) => b.freezes + b.rescues - (a.freezes + a.rescues) || a.username.localeCompare(b.username),
  );

  return (
    <div className="relative h-[100svh] w-screen overflow-hidden bg-slate-950 select-none">
      {/* Full 3D Three.js Arena Canvas */}
      <div className="h-full w-full">
        <Arena3DScene
          localUserId={user.id}
          snapshot={snapshot}
          getJoystickVector={() => joystickVecRef.current}
          jumpSignal={jumpSignal}
          lastFreezeEvent={lastFreezeEvent}
          lastRescueEvent={lastRescueEvent}
          onSendInput={handleSendInput}
          onPauseRequest={handlePauseRequest}
        />
      </div>

      {/* Top-Left Excel-Style Hits Table (Player | Burf | Pani) */}
      <div className="glass-subcard pointer-events-none absolute top-2 left-2 z-20 max-h-40 overflow-hidden rounded-xl border border-white/25 sm:top-3 sm:left-3 sm:max-h-56">
        <table className="w-44 border-collapse text-left text-[11px] sm:w-56 sm:text-xs">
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
            {sortedHits.slice(0, 12).map((p, idx) => {
              const isMe = p.userId === user.id;
              const peerSpeaking = isMe
                ? voiceState.localSpeaking
                : Boolean(voiceState.peerStates[p.userId]?.speaking);
              const peerMuted = Boolean(voiceState.mutedPeerIds[p.userId]);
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
                  <td className="max-w-[96px] truncate border-r border-b border-white/15 px-2 py-1 sm:max-w-[128px]">
                    <span className="inline-flex items-center gap-1">
                      {peerSpeaking && (
                        <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
                      )}
                      {!isMe && !p.isBot && (
                        <button
                          type="button"
                          onClick={() => voiceRef.current?.togglePeerMute(p.userId)}
                          className="pointer-events-auto text-slate-300 hover:text-white"
                          title={peerMuted ? 'Unmute player' : 'Mute player'}
                        >
                          {peerMuted ? (
                            <VolumeX className="h-3 w-3 text-rose-400" />
                          ) : (
                            <Volume2 className="h-3 w-3 text-cyan-300" />
                          )}
                        </button>
                      )}
                      <span className="truncate">{p.username}</span>
                    </span>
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

      {/* Center Match Timer + Team Counts + Speed Boost Pill */}
      <div className="pointer-events-none absolute top-2 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-3">
        <div className="glass-subcard pointer-events-auto flex items-center gap-2 rounded-2xl px-2.5 py-1.5 shadow-xl sm:gap-4 sm:px-5 sm:py-2">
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

        {/* BGMI-Style Live Ping & Network Speed Pill */}
        <div
          className="glass-subcard flex items-center gap-2 rounded-full px-3 py-0.5 font-mono text-[10px] font-bold shadow-md sm:text-[11px]"
          title="Live Ping & Network Throughput"
        >
          <span className="flex items-end gap-[2px]" aria-hidden="true">
            {[6, 8, 10, 12].map((h, i) => {
              const active =
                netStats.quality === 'good'
                  ? true
                  : netStats.quality === 'fair'
                    ? i < 3
                    : i < 1;
              const barColor =
                netStats.quality === 'good'
                  ? 'bg-emerald-400'
                  : netStats.quality === 'fair'
                    ? 'bg-amber-400'
                    : 'bg-rose-500';
              return (
                <span
                  key={h}
                  style={{ height: `${h}px` }}
                  className={`w-[3px] rounded-sm ${active ? barColor : 'bg-white/20'}`}
                />
              );
            })}
          </span>
          <span
            className={
              netStats.quality === 'good'
                ? 'text-emerald-300'
                : netStats.quality === 'fair'
                  ? 'text-amber-300'
                  : 'text-rose-400'
            }
          >
            {netStats.connected ? `${netStats.pingMs} ms` : 'OFFLINE'}
          </span>
          <span className="text-white/30">•</span>
          <span className="text-cyan-200">{netStats.rxKBps.toFixed(1)} KB/s</span>
          {netStats.downlinkMbps !== null && (
            <>
              <span className="hidden text-white/30 sm:inline">•</span>
              <span className="hidden text-slate-200/80 sm:inline">{netStats.downlinkMbps} Mbps</span>
            </>
          )}
        </div>
      </div>

      {/* Top-Right Controls: Voice (Mic + Speaker), Fullscreen & Menu */}
      <div className="pointer-events-auto absolute top-2 right-2 z-20 flex flex-col items-end gap-1.5 sm:top-3 sm:right-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void voiceRef.current?.toggleMic()}
            className={`glass-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold transition sm:px-3 ${
              voiceState.micMuted
                ? 'border-rose-400/40 text-rose-200'
                : voiceState.localSpeaking
                  ? 'border-emerald-300 bg-emerald-500/30 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
            }`}
            title={voiceState.micMuted ? 'Unmute Mic (M)' : 'Mute Mic (M)'}
          >
            {voiceState.micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            <span className="hidden sm:inline">{voiceState.micMuted ? 'Mic Off' : 'Mic On'}</span>
          </button>
          <button
            type="button"
            onClick={() => voiceRef.current?.toggleSpeaker()}
            className={`glass-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold transition sm:px-3 ${
              voiceState.speakerEnabled
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                : 'border-amber-400/40 text-amber-200'
            }`}
            title={voiceState.speakerEnabled ? 'Speaker Off (N)' : 'Speaker On (N)'}
          >
            {voiceState.speakerEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">
              {voiceState.speakerEnabled ? 'Speaker' : 'Deafened'}
            </span>
          </button>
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
        {voiceState.micError && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-950/85 px-3 py-1 text-[11px] font-semibold text-rose-200 shadow-lg backdrop-blur">
            {voiceState.micError}
          </div>
        )}
      </div>

      {/* Freeze / Rescue Notifications (hidden on small screens) */}
      <div className="pointer-events-none absolute top-16 right-2 z-20 hidden max-w-[210px] flex-col items-end gap-1 sm:right-3 sm:max-w-xs md:flex">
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

      {/* Bottom-Left Mobile / Touch Virtual Joystick (default 70% opacity, adjustable in Settings) */}
      <div
        style={{ opacity: controlsOpacity }}
        className={`fixed bottom-4 left-4 z-20 sm:bottom-5 sm:left-5 ${
          isTouchDevice ? '' : 'lg:hidden'
        }`}
      >
        <VirtualJoystick
          onChange={(vec) => {
            joystickVecRef.current = vec;
          }}
        />
      </div>

      {/* Bottom-Right Mobile / Touch Action, Fullscreen & Settings Buttons (default 70% opacity, adjustable in Settings) */}
      <div
        style={{ opacity: controlsOpacity }}
        className={`fixed right-4 bottom-4 z-20 flex items-end gap-2.5 sm:right-5 sm:bottom-5 ${
          isTouchDevice ? '' : 'lg:hidden'
        }`}
      >
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label="Toggle full screen"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-slate-900/75 text-slate-100 shadow-lg backdrop-blur active:scale-95"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setPauseOpen(true)}
          aria-label="Touch settings"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-slate-900/75 text-slate-100 shadow-lg backdrop-blur active:scale-95"
        >
          <Settings className="h-4 w-4" />
        </button>
        <button
          type="button"
          onPointerDown={() => setJumpSignal((n) => n + 1)}
          className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-cyan-300/80 bg-cyan-500/85 text-xs font-black tracking-wider text-slate-950 shadow-xl backdrop-blur active:scale-95"
        >
          JUMP
        </button>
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
