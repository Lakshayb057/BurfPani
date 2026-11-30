import type { MapDefinition, MapObstacle } from '../types/map.js';

export interface NormalizedVector {
  dx: number;
  dy: number;
}

export function normalizeInput(dx: number, dy: number): NormalizedVector {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return { dx: 0, dy: 0 };
  }
  const clampedX = Math.max(-1, Math.min(1, dx));
  const clampedY = Math.max(-1, Math.min(1, dy));
  const mag = Math.hypot(clampedX, clampedY);
  if (mag < 0.001) {
    return { dx: 0, dy: 0 };
  }
  // Preserve analog magnitude <= 1 (for mobile virtual joystick), normalize if > 1 (diagonal WASD)
  if (mag > 1) {
    return { dx: clampedX / mag, dy: clampedY / mag };
  }
  return { dx: clampedX, dy: clampedY };
}

export function clampToArena(
  x: number,
  y: number,
  radius: number,
  width: number,
  height: number,
): { x: number; y: number } {
  return {
    x: Math.max(radius, Math.min(width - radius, x)),
    y: Math.max(radius, Math.min(height - radius, y)),
  };
}

export function resolveCircleRectCollision(
  cx: number,
  cy: number,
  radius: number,
  rect: MapObstacle,
): { x: number; y: number } {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));

  const distX = cx - closestX;
  const distY = cy - closestY;
  const distSq = distX * distX + distY * distY;

  if (distSq >= radius * radius) {
    return { x: cx, y: cy };
  }

  // Circle center is inside the rectangle
  if (distSq === 0) {
    const leftPen = cx - rect.x;
    const rightPen = rect.x + rect.width - cx;
    const topPen = cy - rect.y;
    const bottomPen = rect.y + rect.height - cy;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) return { x: rect.x - radius, y: cy };
    if (minPen === rightPen) return { x: rect.x + rect.width + radius, y: cy };
    if (minPen === topPen) return { x: cx, y: rect.y - radius };
    return { x: cx, y: rect.y + rect.height + radius };
  }

  const dist = Math.sqrt(distSq);
  const overlap = radius - dist;
  return {
    x: cx + (distX / dist) * overlap,
    y: cy + (distY / dist) * overlap,
  };
}

export function stepPlayerMovement(
  x: number,
  y: number,
  rawDx: number,
  rawDy: number,
  dtSec: number,
  speed: number,
  map: MapDefinition,
): { x: number; y: number; vx: number; vy: number } {
  const { dx, dy } = normalizeInput(rawDx, rawDy);
  const vx = dx * speed;
  const vy = dy * speed;

  let nextX = x + vx * dtSec;
  let nextY = y + vy * dtSec;

  // Two passes stabilize corner sliding cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const obstacle of map.obstacles) {
      const resolved = resolveCircleRectCollision(nextX, nextY, map.playerRadius, obstacle);
      nextX = resolved.x;
      nextY = resolved.y;
    }
    const clamped = clampToArena(
      nextX,
      nextY,
      map.playerRadius,
      map.dimensions.width,
      map.dimensions.height,
    );
    nextX = clamped.x;
    nextY = clamped.y;
  }

  return { x: nextX, y: nextY, vx, vy };
}

export function distanceBetween(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function isWithinRange(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  range: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= range * range;
}
