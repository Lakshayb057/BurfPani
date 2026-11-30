import crypto from 'node:crypto';
import type { MatchEventRecord } from '@barf-pani/shared';
import { gameConfig } from '../../config/gameConfig.js';
import type { ActiveMatchPlayer, ActiveMatchState } from './types.js';

export class ReconnectionManager {
  handleDisconnect(
    match: ActiveMatchState,
    userId: string,
    onGraceExpired: (match: ActiveMatchState, player: ActiveMatchPlayer) => void,
  ): ActiveMatchPlayer | null {
    const player = match.players.get(userId);
    if (!player || match.ended || player.permanentlyDisconnected) return null;

    if (!player.connected) return player;

    player.preDisconnectState = player.state;
    player.connected = false;
    player.state = 'disconnected';
    player.vx = 0;
    player.vy = 0;
    player.inputDx = 0;
    player.inputDy = 0;
    player.disconnectedAt = Date.now();

    const event: MatchEventRecord = {
      id: crypto.randomUUID(),
      matchId: match.matchId,
      eventType: 'disconnect',
      actorId: player.userId,
      actorName: player.username,
      timestamp: new Date().toISOString(),
    };
    match.events.push(event);

    const existingTimer = match.reconnectTimers.get(userId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(() => {
      match.reconnectTimers.delete(userId);
      if (match.ended || player.connected) return;
      player.permanentlyDisconnected = true;
      player.state = 'disconnected';
      onGraceExpired(match, player);
    }, gameConfig.reconnectGraceSec * 1000);

    match.reconnectTimers.set(userId, timer);
    return player;
  }

  handleReconnect(match: ActiveMatchState, userId: string): ActiveMatchPlayer | null {
    const player = match.players.get(userId);
    if (!player || match.ended || player.permanentlyDisconnected) return null;

    const timer = match.reconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      match.reconnectTimers.delete(userId);
    }

    player.connected = true;
    player.disconnectedAt = undefined;
    player.state =
      player.preDisconnectState && player.preDisconnectState !== 'disconnected'
        ? player.preDisconnectState
        : player.team === 'barf'
          ? 'chaser'
          : 'running';
    player.preDisconnectState = undefined;
    player.animation = player.state === 'frozen' ? 'frozen' : 'idle';

    const event: MatchEventRecord = {
      id: crypto.randomUUID(),
      matchId: match.matchId,
      eventType: 'reconnect',
      actorId: player.userId,
      actorName: player.username,
      timestamp: new Date().toISOString(),
    };
    match.events.push(event);

    return player;
  }

  clearAllTimers(match: ActiveMatchState): void {
    for (const timer of match.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    match.reconnectTimers.clear();
  }
}
