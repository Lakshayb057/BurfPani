import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface ActiveEffect3D {
  id: string;
  kind: 'freeze' | 'rescue';
  position: [number, number, number];
  createdAt: number;
}

export function FreezeBurst3D({ position }: { position: [number, number, number] }) {
  const groupRef = useRef<THREE.Group>(null);
  const ageRef = useRef(0);

  useFrame((_, dt) => {
    ageRef.current += dt;
    if (!groupRef.current) return;
    const t = Math.min(1, ageRef.current / 0.7);
    const s = 0.7 + t * 1.6;
    groupRef.current.scale.setScalar(s);
    groupRef.current.rotation.y += dt * 3.5;
  });

  return (
    <group ref={groupRef} position={position}>
      <mesh position={[0, 1.1, 0]}>
        <icosahedronGeometry args={[1.1, 1]} />
        <meshStandardMaterial
          color="#8feaff"
          transparent
          opacity={0.42}
          roughness={0.12}
          emissive="#38bdf8"
          emissiveIntensity={0.35}
        />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const angle = (i * Math.PI) / 4;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * 1.25, 1.1 + Math.sin(angle * 2) * 0.45, Math.sin(angle) * 1.25]}
          >
            <octahedronGeometry args={[0.24]} />
            <meshStandardMaterial color="#d9fbff" emissive="#56cfff" emissiveIntensity={0.8} />
          </mesh>
        );
      })}
    </group>
  );
}

export function WaterRing3D({ position }: { position: [number, number, number] }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const ageRef = useRef(0);

  useFrame((_, dt) => {
    ageRef.current += dt;
    if (!meshRef.current) return;
    const t = Math.min(1, ageRef.current / 0.65);
    const s = 0.8 + t * 2.2;
    meshRef.current.scale.set(s, s, 1);
    const mat = meshRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0, 0.9 * (1 - t));
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[position[0], 0.08, position[2]]}>
      <ringGeometry args={[0.55, 0.9, 28]} />
      <meshBasicMaterial color="#4eeaff" transparent opacity={0.9} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function SpeedBoostAura3D() {
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (meshRef.current) {
      meshRef.current.rotation.z += dt * 4;
    }
  });
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
      <ringGeometry args={[0.75, 0.98, 24]} />
      <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} />
    </mesh>
  );
}
