import React from 'react';
export function FreezeBurst({position=[0,0,0]}:{position?:[number,number,number]}){
 return <group position={position}><mesh><icosahedronGeometry args={[1.1,1]}/><meshPhysicalMaterial color="#8feaff" transparent opacity={.38} roughness={.08} transmission={.25}/></mesh>{Array.from({length:8},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/4)*1.2,Math.sin(i*Math.PI/4)*1.2,0]}><octahedronGeometry args={[.22]}/><meshStandardMaterial color="#d9fbff" emissive="#56cfff" emissiveIntensity={.5}/></mesh>)}</group>;
}
export function WaterRing(){return <mesh rotation={[-Math.PI/2,0,0]} position={[0,.06,0]}><ringGeometry args={[.55,.8,32]}/><meshBasicMaterial color="#4eeaff" transparent opacity={.8}/></mesh>;}
