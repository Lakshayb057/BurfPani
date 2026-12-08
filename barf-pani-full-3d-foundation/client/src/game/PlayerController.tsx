import React,{useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {RigidBody,CapsuleCollider} from '@react-three/rapier';
import * as THREE from 'three';
import {Character} from './Character';
import {useGame} from './store';
type Props={move:{x:number;y:number};jump:boolean;frozen?:boolean;onPosition?:(p:{x:number;y:number;z:number;rot:number})=>void};
export function PlayerController({move,jump,frozen=false,onPosition}:Props){
 const body=useRef<any>(null); const group=useRef<THREE.Group>(null); const last=useRef(0);
 const camera=useThree(s=>s.camera); const dir=new THREE.Vector3();
 useFrame((state,dt)=>{
  if(!body.current)return;
  const rb=body.current; const vel=rb.linvel();
  const input=new THREE.Vector3(move.x,0,-move.y);
  if(input.lengthSq()>1)input.normalize();
  const forward=new THREE.Vector3(input.x,0,input.z);
  const speed=frozen?0:7.2;
  const next=new THREE.Vector3(forward.x*speed,vel.y,forward.z*speed);
  rb.setLinvel(next,true);
  if(jump&&!frozen&&Math.abs(vel.y)<.12)rb.applyImpulse({x:0,y:5.5,z:0},true);
  if(forward.lengthSq()>.02&&group.current){
    const target=Math.atan2(forward.x,forward.z);
    group.current.rotation.y=THREE.MathUtils.damp(group.current.rotation.y,target,12,dt);
  }
  const p=rb.translation();
  const target=new THREE.Vector3(p.x+6, p.y+8, p.z+10);
  camera.position.lerp(target,1-Math.exp(-5*dt));
  camera.lookAt(p.x,p.y+1,p.z);
  if(state.clock.elapsedTime-last.current>.05){last.current=state.clock.elapsedTime;onPosition?.({x:p.x,y:p.y,z:p.z,rot:group.current?.rotation.y??0});}
 });
 return <RigidBody ref={body} colliders={false} position={[0,1,0]} enabledRotations={[false,false,false]} linearDamping={4} friction={1}>
  <CapsuleCollider args={[.72,.42]} />
  <group ref={group}><Character role="runner"/></group>
 </RigidBody>;
}