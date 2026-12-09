import { describe, expect, it } from 'vitest';
import {
  allocateTeams,
  calculateChaserCount,
  GAME_CONFIG_DEFAULTS,
  MAP_LIST,
  MAPS,
  normalizeInput,
  resolveCircleRectCollision,
  stepPlayerMovement,
} from '../index.js';

describe('Team Allocation (SRS 3.3 & AC-06)', () => {
  it('computes expected chaser/runner counts for 3..12 players', () => {
    const expected: Array<[number, number]> = [
      [3, 1],
      [4, 1],
      [5, 2],
      [6, 2],
      [7, 2],
      [8, 2],
      [9, 3],
      [10, 3],
      [11, 3],
      [12, 4],
    ];
    for (const [total, chasers] of expected) {
      expect(calculateChaserCount(total, 0.3)).toBe(chasers);
    }
  });

  it('assigns exactly 4 chasers and 8 runners in a 12-player match', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `p${i + 1}`);
    const result = allocateTeams(ids, 0.3);
    expect(result.chaserIds).toHaveLength(4);
    expect(result.runnerIds).toHaveLength(8);
    expect(result.assignments.size).toBe(12);
  });
});

describe('Movement & Collision Physics (SRS 7.3)', () => {
  it('normalizes diagonal input so speed does not exceed 1x', () => {
    const vec = normalizeInput(1, 1);
    const mag = Math.hypot(vec.dx, vec.dy);
    expect(mag).toBeCloseTo(1, 5);
  });

  it('preserves analog joystick vectors below magnitude 1', () => {
    const vec = normalizeInput(0.4, 0.3);
    expect(vec.dx).toBeCloseTo(0.4, 5);
    expect(vec.dy).toBeCloseTo(0.3, 5);
  });

  it('pushes circle outside obstacle and clamps inside arena', () => {
    const map = MAPS.mohalla_playground;
    const obs = map.obstacles[0];
    const resolved = resolveCircleRectCollision(
      obs.x + obs.width / 2,
      obs.y + 2,
      map.playerRadius,
      obs,
    );
    expect(resolved.y).toBeLessThanOrEqual(obs.y - map.playerRadius + 0.001);

    const clamped = stepPlayerMovement(5, 5, -1, -1, 1, GAME_CONFIG_DEFAULTS.MOVE_SPEED, map);
    expect(clamped.x).toBeGreaterThanOrEqual(map.playerRadius);
    expect(clamped.y).toBeGreaterThanOrEqual(map.playerRadius);
  });

  it('prevents players on City Street Road from walking over building blocks', () => {
    const streetMap = MAPS.city_street;
    const nwBlock = streetMap.obstacles.find((o) => o.id === 'cs-block-nw')!;
    // Try walking right from left street (x=265) into NW residential building block (x=280..1080)
    const stepped = stepPlayerMovement(
      nwBlock.x - streetMap.playerRadius,
      nwBlock.y + nwBlock.height / 2,
      1,
      0,
      0.5,
      GAME_CONFIG_DEFAULTS.MOVE_SPEED,
      streetMap,
    );
    expect(stepped.x).toBeLessThanOrEqual(nwBlock.x - streetMap.playerRadius + 0.001);
  });
});

describe('Arena Maps Integrity (SRS 6.1 - 6.3)', () => {
  it('provides all 4 standalone 3D arenas with valid non-overlapping spawns', () => {
    expect(MAP_LIST).toHaveLength(4);
    for (const map of MAP_LIST) {
      expect(map.chaserSpawns.length).toBeGreaterThanOrEqual(5);
      expect(map.runnerSpawns.length).toBeGreaterThanOrEqual(11);

      const allSpawns = [...map.chaserSpawns, ...map.runnerSpawns];
      for (const spawn of allSpawns) {
        expect(spawn.x).toBeGreaterThanOrEqual(map.playerRadius);
        expect(spawn.x).toBeLessThanOrEqual(map.dimensions.width - map.playerRadius);
        expect(spawn.y).toBeGreaterThanOrEqual(map.playerRadius);
        expect(spawn.y).toBeLessThanOrEqual(map.dimensions.height - map.playerRadius);

        for (const obs of map.obstacles) {
          const outsideX =
            spawn.x + map.playerRadius <= obs.x || spawn.x - map.playerRadius >= obs.x + obs.width;
          const outsideY =
            spawn.y + map.playerRadius <= obs.y || spawn.y - map.playerRadius >= obs.y + obs.height;
          expect(outsideX || outsideY).toBe(true);
        }
      }
    }
  });
});
