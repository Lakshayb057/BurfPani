import React from 'react';
import {Canvas} from '@react-three/fiber';
import {Environment,Sky} from '@react-three/drei';
import {Physics,RigidBody,CuboidCollider} from '@react-three/rapier';
import type {MapDef} from './maps';
import {PlayerController} from './PlayerController';
import {Character} from './Character';
function Props({map}:{map:MapDef}){
 const items=Array.from({length:map.obstacles},(_,i)=>{const a=i*2.399,r=13+(i%4)*2;return [Math.cos(a)*r,0,Math.sin(a)*r] as [number,number,number];});
 return <>{items.map((p,i)=><RigidBody key={i} type="fixed" colliders="cuboid" position={p}>
  <mesh castShadow receiveShadow position={[0,.8,0]}><boxGeometry args={[1.4,1.6,1.4]}/><meshStandardMaterial color={map.biome==='ice'?'#9be7ff':map.biome==='jungle'?'#795c3a':map.biome==='park'?'#e85e91':'#d39b62'}/></mesh>
 </RigidBody>)}</>;
}
export function ArenaScene({map,move,jump,onPosition}:{map:MapDef;move:{x:number;y:number};jump:boolean;onPosition?:(p:{x:number;y:number;z:number;rot:number})=>void}){
 return <Canvas shadows dpr={[1,1.6]} camera={{position:[6,8,10],fov:55}}>
  <color attach="background" args={[map.sky]}/><fog attach="fog" args={[map.sky,35,90]}/><Sky sunPosition={[70,30,20]}/>
  <ambientLight intensity={.7}/><directionalLight position={[15,24,10]} intensity={2} castShadow/>
  <Physics gravity={[0,-9.81,0]}>
   <RigidBody type="fixed" colliders={false}><mesh rotation={[-Math.PI/2,0,0]} position={[0,-.15,0]} receiveShadow><planeGeometry args={[48,48]}/><meshStandardMaterial color={map.ground}/></mesh><CuboidCollider args={[24,.2,24]} position={[0,-.3,0]}/></RigidBody>
   <RigidBody type="fixed" colliders={false}><CuboidCollider args={[24,2,.4]} position={[0,2,-24]}/><CuboidCollider args={[24,2,.4]} position={[0,2,24]}/><CuboidCollider args={[.4,2,24]} position={[-24,2,0]}/><CuboidCollider args={[.4,2,24]} position={[24,2,0]}/></RigidBody>
   <PlayerController move={move} jump={jump} onPosition={onPosition}/>
   <Props map={map}/>
  </Physics><Environment preset={map.biome==='ice'?'sunset':map.biome==='park'?'sunset':'forest'}/>
 </Canvas>;
}