import type { MapId } from './game.js';

export type ObstacleKind =
  | 'house'
  | 'city_block'
  | 'tree'
  | 'wall'
  | 'fountain'
  | 'slide'
  | 'bench'
  | 'carousel'
  | 'ice_pillar'
  | 'snow_mound'
  | 'igloo'
  | 'crate'
  | 'car'
  | 'bus_stop'
  | 'stall'
  | 'lamp'
  | 'boulder'
  | 'temple'
  | 'log'
  | 'bush';

export type GroundStyle = 'courtyard' | 'street' | 'jungle' | 'park' | 'ice';

export interface GroundRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  kind:
    | 'asphalt_h'
    | 'asphalt_v'
    | 'sidewalk'
    | 'crosswalk_h'
    | 'crosswalk_v'
    | 'dirt_path'
    | 'plaza'
    | 'river'
    | 'bridge'
    | 'cobble'
    | 'ice_sheet';
}

export interface MapObstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: ObstacleKind;
  label?: string;
  color?: string;
  variant?: 'residential' | 'market' | 'apartments' | 'villa_park';
}

export interface SpawnPoint {
  x: number;
  y: number;
}

export interface MapDecoration {
  x: number;
  y: number;
  radius: number;
  kind: 'patch' | 'carpet' | 'snowdrift' | 'puddle' | 'flowerbed' | 'moss' | 'crack';
  color: string;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  description: string;
  groundStyle: GroundStyle;
  theme: {
    groundColor: string;
    groundAccent: string;
    gridColor: string;
    borderColor: string;
    ambientLabel: string;
    skyColor?: string;
    roadColor?: string;
    accentColor?: string;
    nightMode?: boolean;
  };
  dimensions: {
    width: number;
    height: number;
  };
  playerRadius: number;
  groundRegions: GroundRegion[];
  obstacles: MapObstacle[];
  chaserSpawns: SpawnPoint[];
  runnerSpawns: SpawnPoint[];
  decorations: MapDecoration[];
}
