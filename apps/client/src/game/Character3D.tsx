import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MASCOT_COLORS, type MascotColorId, type Team } from '@barf-pani/shared';
import { SpeedBoostAura3D } from './Effects3D';

export interface Character3DProps {
  username: string;
  team: Team;
  colorId: MascotColorId;
  isFrozen: boolean;
  isBoosted: boolean;
  isLocal: boolean;
  movingRef: { current: Map<string, boolean> };
  userId: string;
}

function createNameplateTexture(
  username: string,
  team: Team,
  isFrozen: boolean,
  isLocal: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const label = isFrozen ? `❄ ${username}` : username;
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    const textWidth = Math.min(276, ctx.measureText(label).width);
    const pillW = Math.max(110, textWidth + 36);
    const pillH = 48;
    const x = (canvas.width - pillW) / 2;
    const y = (canvas.height - pillH) / 2;

    ctx.fillStyle = isFrozen
      ? 'rgba(8, 47, 73, 0.9)'
      : isLocal
        ? 'rgba(15, 23, 42, 0.92)'
        : team === 'barf'
          ? 'rgba(76, 5, 25, 0.88)'
          : 'rgba(12, 74, 110, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 24);
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = isFrozen
      ? '#7dd3fc'
      : isLocal
        ? '#fcd34d'
        : team === 'barf'
          ? '#fda4af'
          : '#7dd3fc';
    ctx.stroke();

    ctx.fillStyle = isFrozen ? '#bae6fd' : isLocal ? '#fef08a' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 1, pillW - 24);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function Character3D({
  username,
  team,
  colorId,
  isFrozen,
  isBoosted,
  isLocal,
  movingRef,
  userId,
}: Character3DProps) {
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const phaseRef = useRef(0);

  const palette = MASCOT_COLORS[colorId] ?? MASCOT_COLORS[team === 'barf' ? 'red' : 'blue'];
  const mainHex = isFrozen ? '#bae6fd' : palette.primaryHex;
  const trimHex = isFrozen ? '#7dd3fc' : palette.secondaryHex;
  const accentHex = palette.accentHex;

  const nameplateTex = useMemo(
    () => createNameplateTexture(username, team, isFrozen, isLocal),
    [username, team, isFrozen, isLocal],
  );

  useEffect(() => {
    return () => {
      nameplateTex.dispose();
    };
  }, [nameplateTex]);

  useFrame((state, dt) => {
    if (!bodyGroupRef.current) return;
    if (isFrozen) {
      bodyGroupRef.current.position.y = 0;
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0;
      if (rightLegRef.current) rightLegRef.current.rotation.x = 0;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -0.3;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -0.3;
      return;
    }

    const isMoving = movingRef.current.get(userId) ?? false;
    if (isMoving) {
      const freq = isBoosted ? 15 : 11;
      phaseRef.current += dt * freq;
      const swing = Math.sin(phaseRef.current) * 0.65;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.85;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.85;
      bodyGroupRef.current.position.y = Math.abs(Math.sin(phaseRef.current)) * 0.12;
    } else {
      const idleBob = Math.sin(state.clock.elapsedTime * 3.2) * 0.04;
      if (leftLegRef.current)
        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, 0, dt * 10);
      if (rightLegRef.current)
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, 0, dt * 10);
      if (leftArmRef.current)
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, 0, dt * 10);
      if (rightArmRef.current)
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, 0, dt * 10);
      bodyGroupRef.current.position.y = idleBob;
    }
  });

  return (
    <group>
      {/* Ground Shadow Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[0.72, 20]} />
        <meshBasicMaterial color={isLocal ? '#38bdf8' : '#020617'} transparent opacity={isLocal ? 0.44 : 0.34} />
      </mesh>

      {isBoosted && <SpeedBoostAura3D />}

      <group ref={bodyGroupRef}>
        {/* Legs */}
        <mesh ref={leftLegRef} position={[-0.22, 0.38, 0]} castShadow>
          <capsuleGeometry args={[0.14, 0.38, 4, 8]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh ref={rightLegRef} position={[0.22, 0.38, 0]} castShadow>
          <capsuleGeometry args={[0.14, 0.38, 4, 8]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>

        {/* Torso */}
        <mesh position={[0, 1.08, 0]} castShadow>
          <capsuleGeometry args={[0.42, 0.62, 6, 10]} />
          <meshStandardMaterial color={mainHex} roughness={0.45} />
        </mesh>

        {/* Chest Emblem */}
        <mesh position={[0, 1.12, 0.42]}>
          <octahedronGeometry args={[0.14]} />
          <meshStandardMaterial
            color={team === 'barf' ? '#ffffff' : '#e0f2fe'}
            emissive={team === 'barf' ? '#f43f5e' : '#38bdf8'}
            emissiveIntensity={0.45}
          />
        </mesh>

        {/* Arms */}
        <mesh ref={leftArmRef} position={[-0.56, 1.08, 0]} castShadow>
          <capsuleGeometry args={[0.12, 0.44, 4, 8]} />
          <meshStandardMaterial color={trimHex} />
        </mesh>
        <mesh ref={rightArmRef} position={[0.56, 1.08, 0]} castShadow>
          <capsuleGeometry args={[0.12, 0.44, 4, 8]} />
          <meshStandardMaterial color={trimHex} />
        </mesh>

        {/* Head */}
        <mesh position={[0, 1.88, 0]} castShadow>
          <sphereGeometry args={[0.42, 16, 12]} />
          <meshStandardMaterial color="#ffd0a8" roughness={0.55} />
        </mesh>

        {/* Eyes */}
        <mesh position={[-0.14, 1.9, 0.37]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.14, 1.9, 0.37]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>

        {/* Team Headgear */}
        {team === 'barf' ? (
          <group position={[0, 2.24, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.38, 0.42, 0.2, 10]} />
              <meshStandardMaterial color={trimHex} />
            </mesh>
            <mesh position={[0, 0.2, 0]} castShadow>
              <coneGeometry args={[0.32, 0.38, 6]} />
              <meshStandardMaterial color={accentHex} />
            </mesh>
          </group>
        ) : (
          <group position={[0, 2.18, 0]}>
            <mesh castShadow>
              <sphereGeometry args={[0.44, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshStandardMaterial color={trimHex} />
            </mesh>
            <mesh position={[0, -0.02, 0.36]} rotation={[0.15, 0, 0]} castShadow>
              <boxGeometry args={[0.46, 0.06, 0.32]} />
              <meshStandardMaterial color={accentHex} />
            </mesh>
          </group>
        )}

        {/* Frozen 3D Ice Crystal Shell */}
        {isFrozen && (
          <mesh position={[0, 1.15, 0]}>
            <icosahedronGeometry args={[1.05, 1]} />
            <meshStandardMaterial
              color="#9beeff"
              transparent
              opacity={0.44}
              roughness={0.12}
              emissive="#38bdf8"
              emissiveIntensity={0.25}
            />
          </mesh>
        )}
      </group>

      {/* Pure GPU Sprite Nameplate (no React DOM portal) */}
      <sprite position={[0, 3.05, 0]} scale={[3.4, 0.78, 1]}>
        <spriteMaterial map={nameplateTex} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}
