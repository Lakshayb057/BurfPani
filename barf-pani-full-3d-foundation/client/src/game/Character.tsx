import React from 'react';
/** Placeholder procedural mascot. Replace with a licensed/owned GLB rig and authored animation clips. */
export function Character({role,colour='#247ee8',frozen=false}:{role:'runner'|'chaser';colour?:string;frozen?:boolean}){
 const main=role==='chaser'?'#d92e46':colour;
 return <group>
  <mesh position={[0,1.25,0]} castShadow><capsuleGeometry args={[.42,.72,6,12]}/><meshStandardMaterial color={frozen?'#a9efff':main}/></mesh>
  <mesh position={[0,2.05,0]} castShadow><sphereGeometry args={[.43,20,16]}/><meshStandardMaterial color="#ffd0a8"/></mesh>
  <mesh position={[0,2.42,0]}><sphereGeometry args={[.46,16,10,0,Math.PI*2,0,Math.PI*.48]}/><meshStandardMaterial color={role==='chaser'?'#a21f35':'#1265ca'}/></mesh>
  <mesh position={[0,.65,0]} castShadow><boxGeometry args={[.62,.28,.42]}/><meshStandardMaterial color="#20283c"/></mesh>
  {frozen&&<mesh position={[0,1.2,0]}><icosahedronGeometry args={[1.05,1]}/><meshPhysicalMaterial color="#9beeff" transparent opacity={.38} roughness={.1}/></mesh>}
 </group>;
}