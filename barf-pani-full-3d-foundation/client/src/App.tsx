import React,{useMemo,useState} from 'react';
import {ArenaScene} from './game/ArenaScene';import {MAPS} from './game/maps';import {useGame} from './game/store';import {VirtualControls} from './game/VirtualControls';import {connectGame} from './game/network';
export default function App(){
 const mapId=useGame(s=>s.mapId),setMap=useGame(s=>s.setMap);const map=useMemo(()=>MAPS.find(m=>m.id===mapId)!,[mapId]);
 const [move,setMove]=useState({x:0,y:0});const [jump,setJump]=useState(false);const [room,setRoom]=useState('');const [status,setStatus]=useState('OFFLINE DEMO');const [mobile,setMobile]=useState(false);
 const join=()=>{const s=connectGame();s.emit('room:join',{roomCode:room||undefined,name:'Player'});setStatus('CONNECTING…');s.once('room:joined',()=>setStatus('CONNECTED'));s.on('connect_error',()=>setStatus('SERVER UNAVAILABLE'));};
 return <main className="app"><div className="scene"><ArenaScene map={map} move={move} jump={jump} onPosition={p=>{if(status==='CONNECTED'){} }}/></div>
 <header><b>❄ BARF-<i>PANI</i> 3D</b><span>{status} · 0/16</span></header>
 <section className="panel"><h1>CHOOSE YOUR ARENA</h1><select value={mapId} onChange={e=>setMap(e.target.value as any)}>{MAPS.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select><p>{map.description}</p><div className="room"><input value={room} onChange={e=>setRoom(e.target.value.toUpperCase())} placeholder="ROOM CODE (optional)"/><button onClick={join}>CONNECT / JOIN</button></div><small>Movement: WASD / Arrow keys · Space: jump</small></section>
 <div className="desktop-hint">WASD / ARROWS · SPACE TO JUMP</div>
 <VirtualControls onMove={setMove} onJump={()=>{setJump(true);setTimeout(()=>setJump(false),100)}} onAction={()=>{}}/>
 </main>;
}