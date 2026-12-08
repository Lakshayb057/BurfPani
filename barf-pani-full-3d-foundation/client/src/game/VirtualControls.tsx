import React,{useRef,useState} from 'react';
type Props={onMove:(v:{x:number;y:number})=>void;onJump:()=>void;onAction:()=>void};
export function VirtualControls({onMove,onJump,onAction}:Props){
 const [active,setActive]=useState(false);const origin=useRef<{x:number;y:number}|null>(null);
 const update=(e:React.PointerEvent<HTMLDivElement>)=>{if(!origin.current)return;const r=e.currentTarget.getBoundingClientRect();const dx=e.clientX-origin.current.x,dy=e.clientY-origin.current.y;const max=42;onMove({x:Math.max(-1,Math.min(1,dx/max)),y:Math.max(-1,Math.min(1,dy/max))});};
 const end=()=>{origin.current=null;setActive(false);onMove({x:0,y:0});};
 return <div className="touch-controls">
  <div className="joystick" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);const r=e.currentTarget.getBoundingClientRect();origin.current={x:r.left+r.width/2,y:r.top+r.height/2};setActive(true);update(e);}} onPointerMove={e=>active&&update(e)} onPointerUp={end} onPointerCancel={end}><span>●</span></div>
  <div className="action-stack"><button onPointerDown={e=>e.preventDefault()} onClick={onJump}>JUMP</button><button onClick={onAction}>RESCUE</button></div>
 </div>;
}