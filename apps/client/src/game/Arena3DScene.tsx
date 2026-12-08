import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import {
  GAME_CONFIG_DEFAULTS,
  MAPS,
  stepPlayerMovement,
  type GameStateSnapshot,
  type GroundRegion,
  type MapDefinition,
  type MapId,
  type MapObstacle,
  type MascotColorId,
  type PlayerInputPayload,
  type Team,
} from '@barf-pani/shared';
import { Character3D } from './Character3D';
import { FreezeBurst3D, WaterRing3D, type ActiveEffect3D } from './Effects3D';

const WORLD_SCALE = 0.05;

interface AtmosphereSpec {
  sky: string;
  fog: string;
  sunPos: [number, number, number];
  ambient: number;
  dirIntensity: number;
  night?: boolean;
}

const ATMOSPHERE_BY_MAP: Record<MapId, AtmosphereSpec> = {
  city_street: { sky: '#83c9f1', fog: '#83c9f1', sunPos: [60, 45, 30], ambient: 0.72, dirIntensity: 1.85 },
  city_road_only: { sky: '#9acdec', fog: '#9acdec', sunPos: [55, 50, 25], ambient: 0.75, dirIntensity: 1.9 },
  jungle_safari: { sky: '#a7d98b', fog: '#9cd281', sunPos: [70, 40, 20], ambient: 0.72, dirIntensity: 1.75 },
  tropical_jungle: { sky: '#76d5e9', fog: '#76d5e9', sunPos: [65, 55, 30], ambient: 0.78, dirIntensity: 1.85 },
  fun_park: { sky: '#8dd5ff', fog: '#8dd5ff', sunPos: [50, 50, 35], ambient: 0.78, dirIntensity: 1.85 },
  carnival_fun_park: {
    sky: '#182147',
    fog: '#1c2650',
    sunPos: [20, 12, -60],
    ambient: 0.48,
    dirIntensity: 0.95,
    night: true,
  },
  ice_valley: { sky: '#78b9e7', fog: '#9fd2f5', sunPos: [45, 38, 40], ambient: 0.8, dirIntensity: 1.7 },
  frozen_glacier: { sky: '#477db5', fog: '#6ba5da', sunPos: [40, 32, 45], ambient: 0.75, dirIntensity: 1.65 },
  mohalla_playground: { sky: '#88d0f5', fog: '#88d0f5', sunPos: [60, 48, 25], ambient: 0.75, dirIntensity: 1.8 },
};

function toWorldX(px: number, map: MapDefinition): number {
  return (px - map.dimensions.width / 2) * WORLD_SCALE;
}

function toWorldZ(py: number, map: MapDefinition): number {
  return (py - map.dimensions.height / 2) * WORLD_SCALE;
}

function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * (1 - Math.exp(-lambda * dt)));
}

function GroundRegionMesh({ region, map }: { region: GroundRegion; map: MapDefinition }) {
  const w = region.width * WORLD_SCALE;
  const h = region.height * WORLD_SCALE;
  const cx = toWorldX(region.x + region.width / 2, map);
  const cz = toWorldZ(region.y + region.height / 2, map);

  if (region.kind === 'asphalt_h' || region.kind === 'asphalt_v') {
    const isH = region.kind === 'asphalt_h';
    const dashCount = Math.max(3, Math.floor((isH ? w : h) / 2.6));
    return (
      <group position={[cx, 0.02, cz]}>
        <mesh receiveShadow>
          <boxGeometry args={[w + 0.5, 0.04, h + 0.5]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[w, 0.04, h]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
        {Array.from({ length: dashCount }, (_, idx) => {
          const offset = ((idx + 0.5) / dashCount - 0.5) * (isH ? w : h);
          return (
            <mesh key={idx} position={[isH ? offset : 0, 0.045, isH ? 0 : offset]}>
              <boxGeometry args={[isH ? 1.2 : 0.2, 0.01, isH ? 0.2 : 1.2]} />
              <meshStandardMaterial color="#facc15" />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (region.kind === 'crosswalk_h' || region.kind === 'crosswalk_v') {
    return (
      <mesh position={[cx, 0.05, cz]} receiveShadow>
        <boxGeometry args={[w, 0.02, h]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.7} />
      </mesh>
    );
  }

  if (region.kind === 'river') {
    return (
      <group position={[cx, 0.01, cz]}>
        <mesh receiveShadow>
          <boxGeometry args={[w + 0.6, 0.04, h + 0.6]} />
          <meshStandardMaterial color="#78350f" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[w, 0.04, h]} />
          <meshStandardMaterial color="#0284c7" roughness={0.18} metalness={0.15} transparent opacity={0.9} />
        </mesh>
      </group>
    );
  }

  if (region.kind === 'bridge') {
    return (
      <group position={[cx, 0.16, cz]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, 0.24, h]} />
          <meshStandardMaterial color="#92400e" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.35, -h / 2 + 0.15]} castShadow>
          <boxGeometry args={[w, 0.45, 0.22]} />
          <meshStandardMaterial color="#78350f" />
        </mesh>
        <mesh position={[0, 0.35, h / 2 - 0.15]} castShadow>
          <boxGeometry args={[w, 0.45, 0.22]} />
          <meshStandardMaterial color="#78350f" />
        </mesh>
      </group>
    );
  }

  if (region.kind === 'ice_sheet') {
    return (
      <mesh position={[cx, 0.03, cz]} receiveShadow>
        <boxGeometry args={[w, 0.06, h]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.15} metalness={0.1} />
      </mesh>
    );
  }

  const color =
    region.kind === 'plaza'
      ? '#fef3c7'
      : region.kind === 'cobble'
        ? '#cbd5e1'
        : region.kind === 'dirt_path'
          ? '#b45309'
          : '#94a3b8';

  return (
    <mesh position={[cx, 0.025, cz]} receiveShadow>
      <boxGeometry args={[w, 0.05, h]} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

function CarouselObstacle({ cx, cz, w, night }: { cx: number; cz: number; w: number; night?: boolean }) {
  const spinRef = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (spinRef.current) spinRef.current.rotation.y += dt * 0.85;
  });
  const r = w * 0.48;
  return (
    <group position={[cx, 0, cz]}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r * 1.05, 0.5, 20]} />
        <meshStandardMaterial color="#fbbf24" />
      </mesh>
      <group ref={spinRef}>
        <mesh position={[0, 1.9, 0]} castShadow>
          <cylinderGeometry args={[0.25, 0.25, 3.0, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0, 3.5, 0]} castShadow>
          <coneGeometry args={[r * 1.04, 1.4, 14]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI * 2) / 6;
          return (
            <mesh key={i} position={[Math.cos(a) * r * 0.72, 1.8, Math.sin(a) * r * 0.72]} castShadow>
              <cylinderGeometry args={[0.08, 0.08, 2.6, 8]} />
              <meshStandardMaterial
                color="#fde047"
                emissive={night ? '#facc15' : '#000000'}
                emissiveIntensity={night ? 0.5 : 0}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function ObstacleMesh3D({
  obs,
  map,
  night,
}: {
  obs: MapObstacle;
  map: MapDefinition;
  night?: boolean;
}) {
  const w = obs.width * WORLD_SCALE;
  const d = obs.height * WORLD_SCALE;
  const cx = toWorldX(obs.x + obs.width / 2, map);
  const cz = toWorldZ(obs.y + obs.height / 2, map);

  if (obs.kind === 'tree' || obs.kind === 'bush') {
    const r = Math.max(w, d) * 0.44;
    const isTree = obs.kind === 'tree';
    return (
      <group position={[cx, 0, cz]}>
        {isTree && (
          <mesh position={[0, 1.0, 0]} castShadow>
            <cylinderGeometry args={[r * 0.22, r * 0.3, 2.0, 8]} />
            <meshStandardMaterial color="#78350f" roughness={0.9} />
          </mesh>
        )}
        <mesh position={[0, isTree ? 2.6 : r * 0.7, 0]} castShadow receiveShadow>
          <sphereGeometry args={[r, 12, 10]} />
          <meshStandardMaterial color={obs.color ?? '#16a34a'} roughness={0.75} />
        </mesh>
        {isTree && (
          <mesh position={[0, 3.6, 0]} castShadow>
            <sphereGeometry args={[r * 0.72, 10, 8]} />
            <meshStandardMaterial color="#22c55e" roughness={0.75} />
          </mesh>
        )}
      </group>
    );
  }

  if (obs.kind === 'city_block') {
    const bh = obs.variant === 'apartments' ? 5.2 : 3.6;
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 0.15, 0]} receiveShadow>
          <boxGeometry args={[w, 0.3, d]} />
          <meshStandardMaterial color="#cbd5e1" />
        </mesh>
        <mesh position={[-w * 0.22, bh / 2 + 0.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.42, bh, d * 0.74]} />
          <meshStandardMaterial color={obs.variant === 'market' ? '#0f766e' : '#475569'} roughness={0.6} />
        </mesh>
        <mesh position={[w * 0.22, bh * 0.42 + 0.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.42, bh * 0.84, d * 0.74]} />
          <meshStandardMaterial color={obs.variant === 'residential' ? '#dc2626' : '#334155'} roughness={0.6} />
        </mesh>
      </group>
    );
  }

  if (obs.kind === 'house') {
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 1.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.9, 2.8, d * 0.86]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.8} />
        </mesh>
        <mesh position={[0, 3.3, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[Math.max(w, d) * 0.68, 1.4, 4]} />
          <meshStandardMaterial color={obs.color ?? '#c2410c'} roughness={0.75} />
        </mesh>
      </group>
    );
  }

  if (obs.kind === 'car') {
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.94, 0.8, d * 0.86]} />
          <meshStandardMaterial color={obs.color ?? '#ef4444'} roughness={0.35} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.15, 0]} castShadow>
          <boxGeometry args={[w * 0.54, 0.6, d * 0.74]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.15} />
        </mesh>
      </group>
    );
  }

  if (obs.kind === 'temple') {
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[w, 1.2, d]} />
          <meshStandardMaterial color="#78716c" roughness={0.9} />
        </mesh>
        <mesh position={[0, 1.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.72, 0.9, d * 0.72]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.9} />
        </mesh>
        <mesh position={[0, 2.45, 0]} castShadow>
          <boxGeometry args={[w * 0.44, 0.8, d * 0.44]} />
          <meshStandardMaterial color="#d6d3d1" roughness={0.85} />
        </mesh>
      </group>
    );
  }

  if (obs.kind === 'carousel') {
    return <CarouselObstacle cx={cx} cz={cz} w={w} night={night} />;
  }

  if (obs.kind === 'fountain') {
    const r = Math.min(w, d) * 0.48;
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r * 1.06, 0.9, 18]} />
          <meshStandardMaterial color="#cbd5e1" />
        </mesh>
        <mesh position={[0, 0.92, 0]}>
          <cylinderGeometry args={[r * 0.8, r * 0.8, 0.1, 18]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.15} />
        </mesh>
        <mesh position={[0, 1.4, 0]} castShadow>
          <cylinderGeometry args={[0.3, 0.45, 1.2, 10]} />
          <meshStandardMaterial color="#e0f2fe" />
        </mesh>
      </group>
    );
  }

  if (obs.kind === 'igloo') {
    const r = Math.min(w, d) * 0.48;
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
          <sphereGeometry args={[r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.7} />
        </mesh>
        <mesh position={[0, r * 0.25, r * 0.85]} castShadow>
          <boxGeometry args={[r * 0.55, r * 0.5, r * 0.45]} />
          <meshStandardMaterial color="#e0f2fe" />
        </mesh>
      </group>
    );
  }

  if (obs.kind === 'ice_pillar') {
    return (
      <mesh position={[cx, 2.0, cz]} castShadow receiveShadow>
        <cylinderGeometry args={[Math.min(w, d) * 0.32, Math.min(w, d) * 0.45, 4.0, 6]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.15} transparent opacity={0.88} />
      </mesh>
    );
  }

  if (obs.kind === 'lamp') {
    return (
      <group position={[cx, 0, cz]}>
        <mesh position={[0, 1.8, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.22, 3.6, 8]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 3.7, 0]}>
          <sphereGeometry args={[0.35, 10, 10]} />
          <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={night ? 1.8 : 0.7} />
        </mesh>
        {night && <pointLight position={[0, 3.8, 0]} color="#fde047" intensity={12} distance={16} />}
      </group>
    );
  }

  const height =
    obs.kind === 'stall' || obs.kind === 'bus_stop' || obs.kind === 'slide'
      ? 2.4
      : obs.kind === 'boulder' || obs.kind === 'snow_mound'
        ? 1.6
        : 1.4;

  return (
    <mesh position={[cx, height / 2, cz]} castShadow receiveShadow>
      <boxGeometry args={[w, height, d]} />
      <meshStandardMaterial color={obs.color ?? map.theme.borderColor} roughness={0.7} />
    </mesh>
  );
}

const StaticArenaWorld = React.memo(function StaticArenaWorld({ map }: { map: MapDefinition }) {
  const atmo = ATMOSPHERE_BY_MAP[map.id] ?? ATMOSPHERE_BY_MAP.city_street;
  const arenaW = map.dimensions.width * WORLD_SCALE;
  const arenaD = map.dimensions.height * WORLD_SCALE;

  return (
    <>
      <color attach="background" args={[atmo.sky]} />
      <fog attach="fog" args={[atmo.fog, 42, 115]} />
      {!atmo.night && <Sky sunPosition={atmo.sunPos} />}
      <ambientLight intensity={atmo.ambient} />
      <hemisphereLight args={[atmo.sky, map.theme.groundColor, 0.45]} />
      <directionalLight
        position={atmo.sunPos}
        intensity={atmo.dirIntensity}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
      />

      {/* Base Terrain Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[arenaW, arenaD]} />
        <meshStandardMaterial color={map.theme.groundColor} roughness={0.85} />
      </mesh>

      {/* Outer Surroundings Skirt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]}>
        <planeGeometry args={[arenaW + 80, arenaD + 80]} />
        <meshStandardMaterial color={map.theme.groundAccent} roughness={0.95} />
      </mesh>

      {/* Arena Perimeter Border Walls */}
      <mesh position={[0, 1.1, -arenaD / 2 - 0.4]} castShadow receiveShadow>
        <boxGeometry args={[arenaW + 1.2, 2.2, 0.8]} />
        <meshStandardMaterial color={map.theme.borderColor} />
      </mesh>
      <mesh position={[0, 1.1, arenaD / 2 + 0.4]} castShadow receiveShadow>
        <boxGeometry args={[arenaW + 1.2, 2.2, 0.8]} />
        <meshStandardMaterial color={map.theme.borderColor} />
      </mesh>
      <mesh position={[-arenaW / 2 - 0.4, 1.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.8, 2.2, arenaD]} />
        <meshStandardMaterial color={map.theme.borderColor} />
      </mesh>
      <mesh position={[arenaW / 2 + 0.4, 1.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.8, 2.2, arenaD]} />
        <meshStandardMaterial color={map.theme.borderColor} />
      </mesh>

      {/* Ground Regions */}
      {map.groundRegions.map((reg, idx) => (
        <GroundRegionMesh key={`reg-${idx}`} region={reg} map={map} />
      ))}

      {/* Decorations */}
      {map.decorations.map((dec, idx) => (
        <mesh
          key={`dec-${idx}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[toWorldX(dec.x, map), 0.02, toWorldZ(dec.y, map)]}
        >
          <circleGeometry args={[dec.radius * WORLD_SCALE, 16]} />
          <meshStandardMaterial color={dec.color} transparent opacity={0.55} />
        </mesh>
      ))}

      {/* 3D Obstacles */}
      {map.obstacles.map((obs) => (
        <ObstacleMesh3D key={obs.id} obs={obs} map={map} night={atmo.night} />
      ))}
    </>
  );
});

interface PlayerMetaItem {
  userId: string;
  username: string;
  team: Team;
  colorId: MascotColorId;
  isFrozen: boolean;
  isBoosted: boolean;
  isLocal: boolean;
}

interface PendingInputEntry {
  seq: number;
  dx: number;
  dy: number;
  dtSec: number;
  speed: number;
}

interface Arena3DInnerProps {
  map: MapDefinition;
  localUserId: string;
  snapshotRef: React.MutableRefObject<GameStateSnapshot>;
  playerMetaList: PlayerMetaItem[];
  getJoystickVector: () => { dx: number; dy: number };
  jumpSignal: number;
  onSendInput: (input: PlayerInputPayload) => void;
  onPauseRequest: () => void;
  effects: ActiveEffect3D[];
}

function Arena3DInner({
  map,
  localUserId,
  snapshotRef,
  playerMetaList,
  getJoystickVector,
  jumpSignal,
  onSendInput,
  onPauseRequest,
  effects,
}: Arena3DInnerProps) {
  const { camera } = useThree();
  const keysRef = useRef<Record<string, boolean>>({});
  const seqRef = useRef(0);
  const lastEmitRef = useRef(0);
  const lastJumpSignalRef = useRef(jumpSignal);

  // Sequence-acknowledged client-side prediction state
  const localSimRef = useRef<{ x: number; y: number } | null>(null);
  const lastReconciledTickRef = useRef<number>(-1);
  const pendingInputsRef = useRef<PendingInputEntry[]>([]);
  const errorOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Camera state: auto-rotating third-person yaw + smoothly damped look target
  const camYawRef = useRef<number>(0);
  const camYawInitRef = useRef<boolean>(false);
  const camPosRef = useRef<THREE.Vector3 | null>(null);
  const camLookRef = useRef<THREE.Vector3 | null>(null);

  const interpRef = useRef<Map<string, { x: number; z: number; rot: number }>>(new Map());
  const movingRef = useRef<Map<string, boolean>>(new Map());
  const localJumpRef = useRef({ y: 0, vy: 0 });
  const playerRefs = useRef<Map<string, THREE.Group>>(new Map());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onPauseRequest();
        return;
      }
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      if (e.code === 'Space' && localJumpRef.current.y <= 0.02) {
        localJumpRef.current.vy = 9.5;
      }
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [onPauseRequest]);

  useEffect(() => {
    if (jumpSignal !== lastJumpSignalRef.current) {
      lastJumpSignalRef.current = jumpSignal;
      if (localJumpRef.current.y <= 0.02) {
        localJumpRef.current.vy = 9.5;
      }
    }
  }, [jumpSignal]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const snap = snapshotRef.current;

    // 1. Read local player's spawn/initial orientation so camera starts facing inward toward arena center
    const localSnap = snap.players.find((pl) => pl.userId === localUserId);
    if (localSnap && !camYawInitRef.current) {
      camYawInitRef.current = true;
      const toCenterX = map.dimensions.width / 2 - localSnap.x;
      const toCenterZ = map.dimensions.height / 2 - localSnap.y;
      camYawRef.current = Math.atan2(-toCenterX, -toCenterZ);
    }

    // 2. Read raw local input (keyboard WASD/Arrows or mobile virtual joystick)
    const k = keysRef.current;
    let rawX = 0;
    let rawY = 0;
    if (k.KeyW || k.ArrowUp) rawY -= 1;
    if (k.KeyS || k.ArrowDown) rawY += 1;
    if (k.KeyA || k.ArrowLeft) rawX -= 1;
    if (k.KeyD || k.ArrowRight) rawX += 1;
    if (rawX === 0 && rawY === 0) {
      const joy = getJoystickVector();
      rawX = joy.dx;
      rawY = joy.dy;
    }

    // Normalize input vector cleanly
    const rawMag = Math.hypot(rawX, rawY);
    if (rawMag > 1) {
      rawX /= rawMag;
      rawY /= rawMag;
    }

    // 3. Transform input from Camera Space into World/Server Space (dx, dy)
    // Camera forward = (-sin(yaw), -cos(yaw)), Camera right = (cos(yaw), -sin(yaw))
    const yaw = camYawRef.current;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const forwardInput = -rawY; // +1 = W/Up, -1 = S/Down
    const rightInput = rawX; // +1 = D/Right, -1 = A/Left

    const worldDx = rightInput * cosY - forwardInput * sinY;
    const worldDz = -rightInput * sinY - forwardInput * cosY;

    // 4. Auto-rotate camera yaw smoothly as the player steers left/right/forward (never whip 180 on pure backpedal)
    if (rawMag > 0.05 && localSnap?.state !== 'frozen') {
      const targetWorldYaw = Math.atan2(-worldDx, -worldDz);
      // Only auto-rotate when player isn't holding almost pure backward (S/Down)
      if (forwardInput > -0.75) {
        const turnRate = Math.abs(rightInput) > 0.2 ? 2.4 : 1.3;
        camYawRef.current = dampAngle(camYawRef.current, targetWorldYaw, turnRate, dt);
      }
    }

    // Optional Q / E gentle manual camera peek
    if (k.KeyQ) camYawRef.current = normalizeAngle(camYawRef.current + 1.8 * dt);
    if (k.KeyE) camYawRef.current = normalizeAngle(camYawRef.current - 1.8 * dt);

    // 5. Reconcile client prediction when a new server tick arrives
    if (localSnap && snap.tick !== lastReconciledTickRef.current) {
      lastReconciledTickRef.current = snap.tick;
      // Drop already-acknowledged inputs
      pendingInputsRef.current = pendingInputsRef.current.filter(
        (entry) => entry.seq > localSnap.lastProcessedInputSeq,
      );

      let rx = localSnap.x;
      let ry = localSnap.y;
      if (localSnap.state !== 'frozen' && localSnap.state !== 'finished' && localSnap.state !== 'disconnected') {
        for (const pending of pendingInputsRef.current) {
          const stepped = stepPlayerMovement(rx, ry, pending.dx, pending.dy, pending.dtSec, pending.speed, map);
          rx = stepped.x;
          ry = stepped.y;
        }
      }

      if (!localSimRef.current) {
        localSimRef.current = { x: rx, y: ry };
      } else {
        const errX = rx - localSimRef.current.x;
        const errY = ry - localSimRef.current.y;
        const errDist = Math.hypot(errX, errY);
        if (errDist > 120) {
          localSimRef.current.x = rx;
          localSimRef.current.y = ry;
          errorOffsetRef.current.x = 0;
          errorOffsetRef.current.y = 0;
        } else if (errDist > 0.5) {
          errorOffsetRef.current.x += localSimRef.current.x - rx;
          errorOffsetRef.current.y += localSimRef.current.y - ry;
          localSimRef.current.x = rx;
          localSimRef.current.y = ry;
        }
      }
    }

    // Decay visual prediction correction smoothly
    const errDecay = Math.exp(-12 * dt);
    errorOffsetRef.current.x *= errDecay;
    errorOffsetRef.current.y *= errDecay;

    // 6. Step local prediction every frame at 60/120fps & emit 30Hz input to server
    const teamMult =
      localSnap && snap.speedBoost?.activeTeam === localSnap.team ? snap.speedBoost.multiplier : 1;
    const moveSpeed = GAME_CONFIG_DEFAULTS.MOVE_SPEED * teamMult;
    const canMoveLocal =
      localSnap &&
      localSnap.state !== 'frozen' &&
      localSnap.state !== 'finished' &&
      localSnap.state !== 'disconnected';

    if (localSimRef.current && canMoveLocal && (worldDx !== 0 || worldDz !== 0)) {
      const stepped = stepPlayerMovement(
        localSimRef.current.x,
        localSimRef.current.y,
        worldDx,
        worldDz,
        dt,
        moveSpeed,
        map,
      );
      localSimRef.current.x = stepped.x;
      localSimRef.current.y = stepped.y;
    }

    const nowMs = state.clock.elapsedTime * 1000;
    if (nowMs - lastEmitRef.current >= 33) {
      lastEmitRef.current = nowMs;
      seqRef.current += 1;
      const seq = seqRef.current;
      if (canMoveLocal && (worldDx !== 0 || worldDz !== 0)) {
        pendingInputsRef.current.push({
          seq,
          dx: worldDx,
          dy: worldDz,
          dtSec: 0.033,
          speed: moveSpeed,
        });
        if (pendingInputsRef.current.length > 45) {
          pendingInputsRef.current.shift();
        }
      }
      onSendInput({
        seq,
        dx: worldDx,
        dy: worldDz,
        dtMs: 33,
        clientTime: Date.now(),
      });
    }

    // 7. Local jump arc physics
    const j = localJumpRef.current;
    if (j.y > 0 || j.vy > 0) {
      j.y += j.vy * dt;
      j.vy -= 26 * dt;
      if (j.y <= 0) {
        j.y = 0;
        j.vy = 0;
      }
    }

    // 8. Position & rotate all characters + smoothly update auto-rotating 3rd-person camera
    for (const p of snap.players) {
      let tx: number;
      let tz: number;

      if (p.userId === localUserId && localSimRef.current) {
        tx = toWorldX(localSimRef.current.x + errorOffsetRef.current.x, map);
        tz = toWorldZ(localSimRef.current.y + errorOffsetRef.current.y, map);
      } else {
        tx = toWorldX(p.x, map);
        tz = toWorldZ(p.y, map);
      }

      let entry = interpRef.current.get(p.userId);
      if (!entry) {
        entry = { x: tx, z: tz, rot: 0 };
        interpRef.current.set(p.userId, entry);
      }
      const prevX = entry.x;
      const prevZ = entry.z;
      if (p.userId === localUserId) {
        entry.x = tx;
        entry.z = tz;
      } else {
        const alpha = 1 - Math.exp(-16 * dt);
        entry.x = THREE.MathUtils.lerp(entry.x, tx, alpha);
        entry.z = THREE.MathUtils.lerp(entry.z, tz, alpha);
      }

      const vx = entry.x - prevX;
      const vz = entry.z - prevZ;
      const speedSq = vx * vx + vz * vz;
      const isMoving =
        p.userId === localUserId
          ? rawMag > 0.05 && p.state !== 'frozen'
          : speedSq > 0.0001 || Math.hypot(p.vx, p.vy) > 8;
      movingRef.current.set(p.userId, isMoving);

      const dirX = p.userId === localUserId && rawMag > 0.05 ? worldDx : vx;
      const dirZ = p.userId === localUserId && rawMag > 0.05 ? worldDz : vz;
      if (dirX * dirX + dirZ * dirZ > 0.0001) {
        const targetRot = Math.atan2(dirX, dirZ);
        entry.rot = dampAngle(entry.rot, targetRot, 14, dt);
      }

      const grp = playerRefs.current.get(p.userId);
      if (grp) {
        grp.position.set(entry.x, p.userId === localUserId ? j.y : 0, entry.z);
        grp.rotation.y = entry.rot;
      }

      if (p.userId === localUserId) {
        const camDist = 16.5;
        const camHeight = 12.2;
        const camY = camYawRef.current;
        const desiredCamPos = new THREE.Vector3(
          entry.x + Math.sin(camY) * camDist,
          camHeight,
          entry.z + Math.cos(camY) * camDist,
        );
        const desiredLook = new THREE.Vector3(entry.x, 1.35, entry.z);

        if (!camPosRef.current) camPosRef.current = desiredCamPos.clone();
        if (!camLookRef.current) camLookRef.current = desiredLook.clone();

        camPosRef.current.lerp(desiredCamPos, 1 - Math.exp(-10 * dt));
        camLookRef.current.lerp(desiredLook, 1 - Math.exp(-14 * dt));

        camera.position.copy(camPosRef.current);
        camera.lookAt(camLookRef.current);
      }
    }
  });

  return (
    <>
      <StaticArenaWorld map={map} />

      {/* Multiplayer 3D Characters */}
      {playerMetaList.map((p) => (
        <group
          key={p.userId}
          ref={(el) => {
            if (el) playerRefs.current.set(p.userId, el);
            else playerRefs.current.delete(p.userId);
          }}
        >
          <Character3D
            userId={p.userId}
            username={p.username}
            team={p.team}
            colorId={p.colorId}
            isFrozen={p.isFrozen}
            isBoosted={p.isBoosted}
            isLocal={p.isLocal}
            movingRef={movingRef}
          />
        </group>
      ))}

      {/* 3D Freeze & Rescue Visual Effects */}
      {effects.map((fx) =>
        fx.kind === 'freeze' ? (
          <FreezeBurst3D key={fx.id} position={fx.position} />
        ) : (
          <WaterRing3D key={fx.id} position={fx.position} />
        ),
      )}
    </>
  );
}

export interface Arena3DSceneProps {
  localUserId: string;
  snapshot: GameStateSnapshot;
  getJoystickVector: () => { dx: number; dy: number };
  jumpSignal: number;
  lastFreezeEvent: { x: number; y: number; ts: number } | null;
  lastRescueEvent: { x: number; y: number; ts: number } | null;
  onSendInput: (input: PlayerInputPayload) => void;
  onPauseRequest: () => void;
}

export function Arena3DScene({
  localUserId,
  snapshot,
  getJoystickVector,
  jumpSignal,
  lastFreezeEvent,
  lastRescueEvent,
  onSendInput,
  onPauseRequest,
}: Arena3DSceneProps) {
  const map = useMemo(() => MAPS[snapshot.mapId] ?? MAPS.city_street, [snapshot.mapId]);
  const snapshotRef = useRef<GameStateSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  // Only re-render character list when membership, team, color, frozen state, or speed boost changes
  const playerMetaSig = snapshot.players
    .map(
      (p) =>
        `${p.userId}:${p.team}:${p.color}:${p.state === 'frozen' ? 1 : 0}:${
          snapshot.speedBoost?.activeTeam === p.team ? 1 : 0
        }`,
    )
    .join('|');

  const playerMetaList = useMemo<PlayerMetaItem[]>(
    () =>
      snapshotRef.current.players.map((p) => ({
        userId: p.userId,
        username: p.username,
        team: p.team,
        colorId: p.color ?? (p.team === 'barf' ? 'red' : 'blue'),
        isFrozen: p.state === 'frozen',
        isBoosted: snapshotRef.current.speedBoost?.activeTeam === p.team,
        isLocal: p.userId === localUserId,
      })),
    [playerMetaSig, localUserId],
  );

  const [effects, setEffects] = useState<ActiveEffect3D[]>([]);

  useEffect(() => {
    if (!lastFreezeEvent) return;
    const fx: ActiveEffect3D = {
      id: `frz-${lastFreezeEvent.ts}-${Math.random()}`,
      kind: 'freeze',
      position: [toWorldX(lastFreezeEvent.x, map), 0, toWorldZ(lastFreezeEvent.y, map)],
      createdAt: Date.now(),
    };
    setEffects((prev) => [...prev.slice(-8), fx]);
    const t = window.setTimeout(() => {
      setEffects((prev) => prev.filter((item) => item.id !== fx.id));
    }, 700);
    return () => window.clearTimeout(t);
  }, [lastFreezeEvent, map]);

  useEffect(() => {
    if (!lastRescueEvent) return;
    const fx: ActiveEffect3D = {
      id: `rsc-${lastRescueEvent.ts}-${Math.random()}`,
      kind: 'rescue',
      position: [toWorldX(lastRescueEvent.x, map), 0, toWorldZ(lastRescueEvent.y, map)],
      createdAt: Date.now(),
    };
    setEffects((prev) => [...prev.slice(-8), fx]);
    const t = window.setTimeout(() => {
      setEffects((prev) => prev.filter((item) => item.id !== fx.id));
    }, 650);
    return () => window.clearTimeout(t);
  }, [lastRescueEvent, map]);

  return (
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 14, 18], fov: 52 }}>
      <Arena3DInner
        map={map}
        localUserId={localUserId}
        snapshotRef={snapshotRef}
        playerMetaList={playerMetaList}
        getJoystickVector={getJoystickVector}
        jumpSignal={jumpSignal}
        onSendInput={onSendInput}
        onPauseRequest={onPauseRequest}
        effects={effects}
      />
    </Canvas>
  );
}
