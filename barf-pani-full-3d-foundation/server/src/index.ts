import {createServer} from 'node:http';import {Server} from 'socket.io';import {randomUUID} from 'node:crypto';import {createRoom,startMatch,finishIfNeeded,freezeTarget,rescueTarget,type Room,type Player} from './game';
const http=createServer();const io=new Server(http,{cors:{origin:process.env.CLIENT_ORIGIN?.split(',')??['http://localhost:5173']}});
const rooms=new Map<string,Room>();
function safeName(v:unknown){return typeof v==='string'?v.slice(0,18).replace(/[<>]/g,''):'Player';}
io.on('connection',socket=>{
 socket.on('room:join',(data:{roomCode?:string;name?:string})=>{
  let code=(data?.roomCode||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
  if(!code)code=Math.random().toString(36).slice(2,7).toUpperCase();
  let room=rooms.get(code);if(!room){room=createRoom(code);rooms.set(code,room);}
  if(room.status!=='waiting'||room.players.size>=16){socket.emit('room:error',{message:'Room is full or match already started'});return;}
  const p:Player={id:socket.id,name:safeName(data?.name),role:'runner',x:(Math.random()-.5)*12,y:1,z:(Math.random()-.5)*12,rot:0,frozen:false,score:0,lastMove:Date.now()};
  room.players.set(socket.id,p);socket.join(code);socket.data.roomCode=code;
  socket.emit('room:joined',{roomCode:code,playerId:socket.id,players:[...room.players.values()]});
  io.to(code).emit('room:state',{players:[...room.players.values()],status:room.status});
  if(room.players.size>=2&&room.status==='waiting'){startMatch(room);io.to(code).emit('match:started',{endsAt:room.endsAt,players:[...room.players.values()]});}
 });
 socket.on('player:move',(v:{x:number;y:number;z:number;rot:number})=>{
  const code=socket.data.roomCode as string|undefined;const room=code&&rooms.get(code);const p=room?.players.get(socket.id);
  if(!room||!p||room.status!=='playing'||p.frozen)return;
  if(!v||![v.x,v.y,v.z,v.rot].every(Number.isFinite))return;
  const now=Date.now();const dt=Math.min(.1,(now-p.lastMove)/1000);p.lastMove=now;
  const dx=v.x-p.x,dz=v.z-p.z;if(Math.hypot(dx,dz)>9*dt+.8)return;
  p.x=Math.max(-22,Math.min(22,v.x));p.z=Math.max(-22,Math.min(22,v.z));p.rot=v.rot;
  socket.to(code!).volatile.emit('player:moved',{id:p.id,x:p.x,y:p.y,z:p.z,rot:p.rot});
 });
 socket.on('player:freeze',(targetId:string)=>{
  const code=socket.data.roomCode as string|undefined;const room=code&&rooms.get(code);if(!room)return;
  if(freezeTarget(room,socket.id,targetId)){io.to(code!).emit('player:frozen',{targetId,players:[...room.players.values()]});}
 });
 socket.on('player:rescue',(targetId:string)=>{
  const code=socket.data.roomCode as string|undefined;const room=code&&rooms.get(code);if(!room)return;
  if(rescueTarget(room,socket.id,targetId))io.to(code!).emit('player:rescued',{targetId});
 });
 socket.on('match:start',()=>{const code=socket.data.roomCode as string|undefined;const room=code&&rooms.get(code);if(room&&room.players.size>=2&&room.status==='waiting'){startMatch(room);io.to(code!).emit('match:started',{endsAt:room.endsAt,players:[...room.players.values()]});}});
 socket.on('disconnect',()=>{const code=socket.data.roomCode as string|undefined;const room=code&&rooms.get(code);if(room){room.players.delete(socket.id);io.to(code!).emit('room:state',{players:[...room.players.values()],status:room.status});if(!room.players.size)rooms.delete(code!);}});
});
setInterval(()=>{for(const [code,room] of rooms){const result=finishIfNeeded(room);if(result)io.to(code).emit('match:finished',result);}},250);
http.listen(Number(process.env.PORT||3001),()=>console.log('BARF-PANI game server listening on 3001'));