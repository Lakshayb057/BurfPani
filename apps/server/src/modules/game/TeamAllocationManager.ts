import {
  allocateTeams,
  type LobbyPlayer,
  type MapDefinition,
  type SpawnPoint,
  type Team,
} from '@barf-pani/shared';
import { getPlayerColorForTeam, type ActiveMatchPlayer } from './types.js';

export class TeamAllocationManager {
  allocateMatchPlayers(
    lobbyPlayers: LobbyPlayer[],
    chaserRatio: number,
    map: MapDefinition,
    rng: () => number = Math.random,
  ): Map<string, ActiveMatchPlayer> {
    const ids = lobbyPlayers.map((p) => p.userId);
    const { assignments } = allocateTeams(ids, chaserRatio, rng);

    const chaserSpawns = shuffleSpawns(map.chaserSpawns, rng);
    const runnerSpawns = shuffleSpawns(map.runnerSpawns, rng);

    let chaserIdx = 0;
    let runnerIdx = 0;

    const result = new Map<string, ActiveMatchPlayer>();
    for (const lp of lobbyPlayers) {
      const team: Team = assignments.get(lp.userId) ?? 'pani';
      const spawn =
        team === 'barf'
          ? chaserSpawns[chaserIdx++ % chaserSpawns.length]
          : runnerSpawns[runnerIdx++ % runnerSpawns.length];

      result.set(lp.userId, {
        userId: lp.userId,
        username: lp.username,
        isGuest: lp.isGuest,
        isBot: lp.isBot,
        team,
        state: team === 'barf' ? 'chaser' : 'running',
        color: getPlayerColorForTeam(lp, team),
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        facing: team === 'barf' ? 'right' : 'left',
        animation: 'idle',
        inputDx: 0,
        inputDy: 0,
        lastProcessedInputSeq: 0,
        freezes: 0,
        uniqueFreezes: 0,
        frozenRunnerIds: new Set<string>(),
        rescues: 0,
        score: 0,
        rescueImmunityUntil: 0,
        connected: lp.connected,
        permanentlyDisconnected: false,
      });
    }
    return result;
  }
}

function shuffleSpawns(spawns: SpawnPoint[], rng: () => number): SpawnPoint[] {
  const copy = [...spawns];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
