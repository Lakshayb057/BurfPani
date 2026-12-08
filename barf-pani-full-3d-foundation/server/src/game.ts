export type Role='runner'|'chaser';
export type Player={id:string;name:string;role:Role;x:number;y:number;z:number;rot:number;frozen:boolean;score:number;lastMove:number};
export type Room={code:string;players:Map<string,Player>;endsAt:number;status:'waiting'|'playing'|'finished';durationMs:number};
export function createRoom(code:string):Room{return {code,players:new Map(),endsAt:0,status:'waiting',durationMs:180000};}
export function assignRoles(room:Room){
 const players=[...room.players.values()];const chaserCount=Math.max(1,Math.ceil(players.length*.3));
 players.forEach((p,i)=>{p.role=i<chaserCount?'chaser':'runner';p.frozen=false;p.score=0;});
}
export function startMatch(room:Room,now=Date.now()){assignRoles(room);room.status='playing';room.endsAt=now+room.durationMs;}
export function freezeTarget(room:Room,chaserId:string,targetId:string){
 const chaser=room.players.get(chaserId),target=room.players.get(targetId);
 if(!chaser||!target||chaser.role!=='chaser'||target.role!=='runner'||target.frozen)return false;
 const d=Math.hypot(chaser.x-target.x,chaser.z-target.z);
 if(d>2.25)return false;
 target.frozen=true;chaser.score+=1;return true;
}
export function rescueTarget(room:Room,rescuerId:string,targetId:string){
 const rescuer=room.players.get(rescuerId),target=room.players.get(targetId);
 if(!rescuer||!target||rescuer.role!=='runner'||target.role!=='runner'||!target.frozen)return false;
 if(Math.hypot(rescuer.x-target.x,rescuer.z-target.z)>2.5)return false;
 target.frozen=false;return true;
}
export function finishIfNeeded(room:Room,now=Date.now()){
 if(room.status!=='playing')return null;
 const runners=[...room.players.values()].filter(p=>p.role==='runner');
 if(runners.every(p=>p.frozen)||now>=room.endsAt){
  room.status='finished';
  const active=runners.filter(p=>!p.frozen);
  const chasers=[...room.players.values()].filter(p=>p.role==='chaser').sort((a,b)=>b.score-a.score);
  return {winner:active.length?'runners':'chasers',survivors:active.map(p=>p.id),topChasers:chasers};
 }
 return null;
}