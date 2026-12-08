import {io,Socket} from 'socket.io-client';
export type NetPlayer={id:string;name:string;role:'runner'|'chaser';x:number;y:number;z:number;rot:number;frozen:boolean;score:number};
export const socket:Socket=io(import.meta.env.VITE_GAME_SERVER??'http://localhost:3001',{autoConnect:false,transports:['websocket']});
export function connectGame(){if(!socket.connected)socket.connect();return socket;}