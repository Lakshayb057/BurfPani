import {create} from 'zustand';
import type {MapId} from './maps';
type GameState={mapId:MapId;playerId:string|null;role:'runner'|'chaser'|null;frozen:boolean;setMap:(id:MapId)=>void;setPlayer:(id:string,role:'runner'|'chaser')=>void;setFrozen:(v:boolean)=>void};
export const useGame=create<GameState>(set=>({mapId:'city-street',playerId:null,role:null,frozen:false,setMap:mapId=>set({mapId}),setPlayer:(playerId,role)=>set({playerId,role}),setFrozen:frozen=>set({frozen})}));