import type { MapId } from '../types/game.js';
import type { MapDefinition } from '../types/map.js';
import { GAME_CONFIG_DEFAULTS } from './config.js';

const PLAYER_RADIUS = GAME_CONFIG_DEFAULTS.PLAYER_RADIUS;

const MAP_SCALE = 0.6;

function scaleMap(map: MapDefinition, s: number): MapDefinition {
  const r = (n: number) => Math.round(n * s);
  return {
    ...map,
    dimensions: {
      width: r(map.dimensions.width),
      height: r(map.dimensions.height),
    },
    groundRegions: map.groundRegions.map((reg) => ({
      ...reg,
      x: r(reg.x),
      y: r(reg.y),
      width: r(reg.width),
      height: r(reg.height),
    })),
    obstacles: map.obstacles.map((obs) => ({
      ...obs,
      x: r(obs.x),
      y: r(obs.y),
      width: r(obs.width),
      height: r(obs.height),
    })),
    decorations: map.decorations.map((d) => ({
      ...d,
      x: r(d.x),
      y: r(d.y),
      radius: r(d.radius),
    })),
    chaserSpawns: map.chaserSpawns.map((pt) => ({ x: r(pt.x), y: r(pt.y) })),
    runnerSpawns: map.runnerSpawns.map((pt) => ({ x: r(pt.x), y: r(pt.y) })),
  };
}

const BASE_MAPS: Record<MapId, MapDefinition> = {
  city_street: {
    id: 'city_street',
    name: 'City Street Road',
    description:
      'Race strictly along real multi-lane neighborhood roads & crosswalks winding between residential homes, shops, and parked cars.',
    groundStyle: 'street',
    theme: {
      groundColor: '#1E293B',
      groundAccent: '#334155',
      gridColor: '#334155',
      borderColor: '#0F172A',
      ambientLabel: 'Road-Only City Streets',
    },
    dimensions: { width: 2400, height: 1600 },
    playerRadius: PLAYER_RADIUS,
    groundRegions: [
      // Horizontal asphalt avenues
      { x: 40, y: 40, width: 2320, height: 240, kind: 'asphalt_h' },
      { x: 40, y: 680, width: 2320, height: 240, kind: 'asphalt_h' },
      { x: 40, y: 1320, width: 2320, height: 240, kind: 'asphalt_h' },
      // Vertical asphalt streets
      { x: 40, y: 40, width: 240, height: 1520, kind: 'asphalt_v' },
      { x: 1080, y: 40, width: 240, height: 1520, kind: 'asphalt_v' },
      { x: 2120, y: 40, width: 240, height: 1520, kind: 'asphalt_v' },
      // Zebra crosswalks at the 6 street intersections
      { x: 1010, y: 695, width: 60, height: 210, kind: 'crosswalk_v' },
      { x: 1330, y: 695, width: 60, height: 210, kind: 'crosswalk_v' },
      { x: 1095, y: 610, width: 210, height: 60, kind: 'crosswalk_h' },
      { x: 1095, y: 930, width: 210, height: 60, kind: 'crosswalk_h' },
      { x: 1095, y: 290, width: 210, height: 56, kind: 'crosswalk_h' },
      { x: 1095, y: 1254, width: 210, height: 56, kind: 'crosswalk_h' },
      { x: 290, y: 695, width: 56, height: 210, kind: 'crosswalk_v' },
      { x: 2054, y: 695, width: 56, height: 210, kind: 'crosswalk_v' },
    ],
    decorations: [],
    obstacles: [
      // Outer perimeter sidewalk curbs so players stay strictly on the street roads
      { id: 'cs-perim-n', x: 0, y: 0, width: 2400, height: 40, kind: 'wall' },
      { id: 'cs-perim-s', x: 0, y: 1560, width: 2400, height: 40, kind: 'wall' },
      { id: 'cs-perim-w', x: 0, y: 40, width: 40, height: 1520, kind: 'wall' },
      { id: 'cs-perim-e', x: 2360, y: 40, width: 40, height: 1520, kind: 'wall' },
      // 4 Solid Neighborhood Building Blocks (impassable — players move only on streets between homes!)
      {
        id: 'cs-block-nw',
        x: 280,
        y: 280,
        width: 800,
        height: 400,
        kind: 'city_block',
        variant: 'residential',
      },
      {
        id: 'cs-block-ne',
        x: 1320,
        y: 280,
        width: 800,
        height: 400,
        kind: 'city_block',
        variant: 'market',
      },
      {
        id: 'cs-block-sw',
        x: 280,
        y: 920,
        width: 800,
        height: 400,
        kind: 'city_block',
        variant: 'apartments',
      },
      {
        id: 'cs-block-se',
        x: 1320,
        y: 920,
        width: 800,
        height: 400,
        kind: 'city_block',
        variant: 'villa_park',
      },
      // Parked vehicles along street curbs (leaving wide 168px driving lanes)
      { id: 'cs-car-n1', x: 520, y: 52, width: 130, height: 60, kind: 'car', color: '#EF4444' },
      { id: 'cs-car-n2', x: 1620, y: 208, width: 130, height: 60, kind: 'car', color: '#FACC15' },
      { id: 'cs-car-s1', x: 540, y: 1488, width: 130, height: 60, kind: 'car', color: '#3B82F6' },
      { id: 'cs-car-s2', x: 1660, y: 1332, width: 130, height: 60, kind: 'car', color: '#22C55E' },
      { id: 'cs-car-m1', x: 480, y: 692, width: 130, height: 60, kind: 'car', color: '#F97316' },
      { id: 'cs-car-m2', x: 1780, y: 848, width: 130, height: 60, kind: 'car', color: '#A855F7' },
      { id: 'cs-car-w1', x: 52, y: 450, width: 60, height: 130, kind: 'car', color: '#06B6D4' },
      { id: 'cs-car-e1', x: 2288, y: 1020, width: 60, height: 130, kind: 'car', color: '#EC4899' },
    ],
    chaserSpawns: [
      { x: 1140, y: 740 },
      { x: 1260, y: 740 },
      { x: 1140, y: 860 },
      { x: 1260, y: 860 },
      { x: 1200, y: 800 },
      { x: 1200, y: 600 },
    ],
    runnerSpawns: [
      { x: 160, y: 160 },
      { x: 160, y: 800 },
      { x: 160, y: 1440 },
      { x: 840, y: 160 },
      { x: 1200, y: 160 },
      { x: 1460, y: 160 },
      { x: 2240, y: 160 },
      { x: 2240, y: 800 },
      { x: 2240, y: 1440 },
      { x: 840, y: 1440 },
      { x: 1200, y: 1440 },
      { x: 1460, y: 1440 },
    ],
  },

  jungle_safari: {
    id: 'jungle_safari',
    name: 'Jungle Safari',
    description:
      'A lush tropical jungle with winding dirt trails, ancient temple ruins, fallen logs, river bridges, and mossy boulders.',
    groundStyle: 'jungle',
    theme: {
      groundColor: '#166534',
      groundAccent: '#14532D',
      gridColor: '#15803D',
      borderColor: '#052E16',
      ambientLabel: 'Tropical Jungle',
    },
    dimensions: { width: 2400, height: 1600 },
    playerRadius: PLAYER_RADIUS,
    groundRegions: [
      // Winding dirt trails across the jungle
      { x: 160, y: 730, width: 2080, height: 140, kind: 'dirt_path' },
      { x: 1130, y: 140, width: 140, height: 1320, kind: 'dirt_path' },
      // Shallow jungle stream running diagonally/vertically on east & west flanks
      { x: 520, y: 0, width: 110, height: 1600, kind: 'river' },
      { x: 1770, y: 0, width: 110, height: 1600, kind: 'river' },
      // Wooden bridges over the streams
      { x: 500, y: 720, width: 150, height: 160, kind: 'bridge' },
      { x: 1750, y: 720, width: 150, height: 160, kind: 'bridge' },
      { x: 500, y: 240, width: 150, height: 120, kind: 'bridge' },
      { x: 1750, y: 1240, width: 150, height: 120, kind: 'bridge' },
    ],
    decorations: [
      { x: 1200, y: 800, radius: 220, kind: 'moss', color: '#22C55E' },
      { x: 320, y: 360, radius: 130, kind: 'moss', color: '#4ADE80' },
      { x: 2080, y: 1240, radius: 130, kind: 'moss', color: '#4ADE80' },
      { x: 2080, y: 360, radius: 110, kind: 'flowerbed', color: '#FACC15' },
      { x: 320, y: 1240, radius: 110, kind: 'flowerbed', color: '#FB7185' },
    ],
    obstacles: [
      // Ancient temple ruins
      { id: 'js-temple-nw', x: 230, y: 200, width: 200, height: 150, kind: 'temple', label: 'Sun Ruins' },
      { id: 'js-temple-se', x: 1970, y: 1250, width: 200, height: 150, kind: 'temple', label: 'Moss Shrine' },
      // Jungle boulders
      { id: 'js-boulder-1', x: 850, y: 450, width: 120, height: 100, kind: 'boulder' },
      { id: 'js-boulder-2', x: 1430, y: 450, width: 120, height: 100, kind: 'boulder' },
      { id: 'js-boulder-3', x: 850, y: 1050, width: 120, height: 100, kind: 'boulder' },
      { id: 'js-boulder-4', x: 1430, y: 1050, width: 120, height: 100, kind: 'boulder' },
      // Fallen logs
      { id: 'js-log-1', x: 740, y: 745, width: 160, height: 56, kind: 'log' },
      { id: 'js-log-2', x: 1500, y: 795, width: 160, height: 56, kind: 'log' },
      // Dense jungle trees
      { id: 'js-tree-1', x: 260, y: 1080, width: 120, height: 120, kind: 'tree' },
      { id: 'js-tree-2', x: 2020, y: 220, width: 120, height: 120, kind: 'tree' },
      { id: 'js-tree-3', x: 940, y: 220, width: 110, height: 110, kind: 'tree' },
      { id: 'js-tree-4', x: 1350, y: 1270, width: 110, height: 110, kind: 'tree' },
      // Tropical bushes
      { id: 'js-bush-1', x: 240, y: 540, width: 100, height: 85, kind: 'bush' },
      { id: 'js-bush-2', x: 2060, y: 980, width: 100, height: 85, kind: 'bush' },
    ],
    chaserSpawns: [
      { x: 1130, y: 730 },
      { x: 1270, y: 730 },
      { x: 1130, y: 870 },
      { x: 1270, y: 870 },
      { x: 1200, y: 800 },
      { x: 1200, y: 620 },
    ],
    runnerSpawns: [
      { x: 120, y: 120 },
      { x: 120, y: 480 },
      { x: 120, y: 1120 },
      { x: 120, y: 1480 },
      { x: 720, y: 120 },
      { x: 1200, y: 110 },
      { x: 1660, y: 120 },
      { x: 2280, y: 120 },
      { x: 2280, y: 480 },
      { x: 2280, y: 1120 },
      { x: 2280, y: 1480 },
      { x: 1200, y: 1490 },
    ],
  },

  mohalla_playground: {
    id: 'mohalla_playground',
    name: 'Mohalla Playground',
    description:
      'A sunlit North Indian neighbourhood courtyard with brick gallis, houses, neem trees, walls, and an open chowk.',
    groundStyle: 'courtyard',
    theme: {
      groundColor: '#E9D5A1',
      groundAccent: '#D8BE83',
      gridColor: '#D4B97B',
      borderColor: '#9A5B25',
      ambientLabel: 'Sunlit Neighbourhood',
    },
    dimensions: { width: 2400, height: 1600 },
    playerRadius: PLAYER_RADIUS,
    groundRegions: [
      { x: 860, y: 580, width: 680, height: 440, kind: 'cobble' },
      { x: 140, y: 740, width: 2120, height: 120, kind: 'dirt_path' },
      { x: 1140, y: 120, width: 120, height: 1360, kind: 'dirt_path' },
    ],
    decorations: [
      { x: 1200, y: 800, radius: 190, kind: 'patch', color: '#DEC389' },
      { x: 520, y: 420, radius: 110, kind: 'flowerbed', color: '#84CC16' },
      { x: 1880, y: 420, radius: 110, kind: 'flowerbed', color: '#84CC16' },
      { x: 520, y: 1180, radius: 110, kind: 'flowerbed', color: '#84CC16' },
      { x: 1880, y: 1180, radius: 110, kind: 'flowerbed', color: '#84CC16' },
    ],
    obstacles: [
      { id: 'mp-house-nw', x: 340, y: 240, width: 240, height: 160, kind: 'house', label: 'Sharma Niwas' },
      { id: 'mp-house-ne', x: 1820, y: 240, width: 240, height: 160, kind: 'house', label: 'Verma Bhavan' },
      { id: 'mp-house-sw', x: 340, y: 1200, width: 240, height: 160, kind: 'house', label: 'Kiran Villa' },
      { id: 'mp-house-se', x: 1820, y: 1200, width: 240, height: 160, kind: 'house', label: 'Gupta House' },
      { id: 'mp-wall-n', x: 1040, y: 520, width: 320, height: 48, kind: 'wall' },
      { id: 'mp-wall-s', x: 1040, y: 1032, width: 320, height: 48, kind: 'wall' },
      { id: 'mp-wall-w', x: 780, y: 690, width: 48, height: 220, kind: 'wall' },
      { id: 'mp-wall-e', x: 1572, y: 690, width: 48, height: 220, kind: 'wall' },
      { id: 'mp-tree-1', x: 740, y: 280, width: 92, height: 92, kind: 'tree' },
      { id: 'mp-tree-2', x: 1568, y: 280, width: 92, height: 92, kind: 'tree' },
      { id: 'mp-tree-3', x: 740, y: 1228, width: 92, height: 92, kind: 'tree' },
      { id: 'mp-tree-4', x: 1568, y: 1228, width: 92, height: 92, kind: 'tree' },
      { id: 'mp-crate-w', x: 240, y: 740, width: 110, height: 120, kind: 'crate' },
      { id: 'mp-crate-e', x: 2050, y: 740, width: 110, height: 120, kind: 'crate' },
    ],
    chaserSpawns: [
      { x: 1120, y: 740 },
      { x: 1280, y: 740 },
      { x: 1120, y: 860 },
      { x: 1280, y: 860 },
      { x: 1200, y: 800 },
      { x: 1000, y: 800 },
    ],
    runnerSpawns: [
      { x: 150, y: 150 },
      { x: 150, y: 480 },
      { x: 150, y: 1120 },
      { x: 150, y: 1450 },
      { x: 640, y: 150 },
      { x: 1200, y: 150 },
      { x: 1760, y: 150 },
      { x: 2250, y: 150 },
      { x: 2250, y: 480 },
      { x: 2250, y: 1120 },
      { x: 2250, y: 1450 },
      { x: 1200, y: 1450 },
    ],
  },

  fun_park: {
    id: 'fun_park',
    name: 'Fun Park',
    description:
      'A vibrant recreational amusement park packed with cobblestone walkways, slides, a central carousel, fountains, and carnival stalls.',
    groundStyle: 'park',
    theme: {
      groundColor: '#86EFAC',
      groundAccent: '#4ADE80',
      gridColor: '#6EE7B7',
      borderColor: '#15803D',
      ambientLabel: 'Carnival Fun Park',
    },
    dimensions: { width: 2400, height: 1600 },
    playerRadius: PLAYER_RADIUS,
    groundRegions: [
      { x: 920, y: 560, width: 560, height: 480, kind: 'plaza' },
      { x: 120, y: 750, width: 2160, height: 100, kind: 'cobble' },
      { x: 1150, y: 120, width: 100, height: 1360, kind: 'cobble' },
    ],
    decorations: [
      { x: 1200, y: 800, radius: 240, kind: 'carpet', color: '#FDE68A' },
      { x: 600, y: 400, radius: 130, kind: 'puddle', color: '#BAE6FD' },
      { x: 1800, y: 1200, radius: 130, kind: 'puddle', color: '#BAE6FD' },
      { x: 1800, y: 400, radius: 100, kind: 'flowerbed', color: '#F472B6' },
      { x: 600, y: 1200, radius: 100, kind: 'flowerbed', color: '#F472B6' },
    ],
    obstacles: [
      { id: 'fp-carousel', x: 1120, y: 720, width: 160, height: 160, kind: 'carousel', label: 'Carousel' },
      { id: 'fp-slide-nw', x: 420, y: 280, width: 200, height: 110, kind: 'slide', label: 'Rainbow Slide' },
      { id: 'fp-slide-se', x: 1780, y: 1210, width: 200, height: 110, kind: 'slide', label: 'Rocket Slide' },
      { id: 'fp-fountain-ne', x: 1780, y: 280, width: 150, height: 150, kind: 'fountain' },
      { id: 'fp-fountain-sw', x: 470, y: 1170, width: 150, height: 150, kind: 'fountain' },
      { id: 'fp-bench-n1', x: 960, y: 310, width: 150, height: 54, kind: 'bench' },
      { id: 'fp-bench-n2', x: 1290, y: 310, width: 150, height: 54, kind: 'bench' },
      { id: 'fp-bench-s1', x: 960, y: 1236, width: 150, height: 54, kind: 'bench' },
      { id: 'fp-bench-s2', x: 1290, y: 1236, width: 150, height: 54, kind: 'bench' },
      { id: 'fp-tree-w1', x: 260, y: 730, width: 100, height: 100, kind: 'tree' },
      { id: 'fp-tree-e1', x: 2040, y: 730, width: 100, height: 100, kind: 'tree' },
      { id: 'fp-tree-mw', x: 740, y: 740, width: 96, height: 96, kind: 'tree' },
      { id: 'fp-tree-me', x: 1564, y: 740, width: 96, height: 96, kind: 'tree' },
    ],
    chaserSpawns: [
      { x: 1020, y: 660 },
      { x: 1380, y: 660 },
      { x: 1020, y: 940 },
      { x: 1380, y: 940 },
      { x: 1200, y: 610 },
      { x: 1200, y: 990 },
    ],
    runnerSpawns: [
      { x: 140, y: 140 },
      { x: 140, y: 520 },
      { x: 140, y: 1080 },
      { x: 140, y: 1460 },
      { x: 700, y: 140 },
      { x: 1200, y: 140 },
      { x: 1700, y: 140 },
      { x: 2260, y: 140 },
      { x: 2260, y: 520 },
      { x: 2260, y: 1080 },
      { x: 2260, y: 1460 },
      { x: 1200, y: 1460 },
    ],
  },

  ice_valley: {
    id: 'ice_valley',
    name: 'Ice Valley',
    description:
      'A crisp glacial arena with frozen ice sheets, crystal ice pillars, snow mounds, igloos, and wide flanking lanes.',
    groundStyle: 'ice',
    theme: {
      groundColor: '#E0F2FE',
      groundAccent: '#BAE6FD',
      gridColor: '#7DD3FC',
      borderColor: '#0369A1',
      ambientLabel: 'Frozen Glacier',
    },
    dimensions: { width: 2400, height: 1600 },
    playerRadius: PLAYER_RADIUS,
    groundRegions: [
      { x: 760, y: 420, width: 880, height: 760, kind: 'ice_sheet' },
    ],
    decorations: [
      { x: 1200, y: 800, radius: 220, kind: 'snowdrift', color: '#F0F9FF' },
      { x: 450, y: 450, radius: 140, kind: 'snowdrift', color: '#F0F9FF' },
      { x: 1950, y: 450, radius: 140, kind: 'snowdrift', color: '#F0F9FF' },
      { x: 450, y: 1150, radius: 140, kind: 'snowdrift', color: '#F0F9FF' },
      { x: 1950, y: 1150, radius: 140, kind: 'snowdrift', color: '#F0F9FF' },
    ],
    obstacles: [
      { id: 'iv-igloo-nw', x: 350, y: 250, width: 170, height: 170, kind: 'igloo', label: 'North Igloo' },
      { id: 'iv-igloo-se', x: 1880, y: 1180, width: 170, height: 170, kind: 'igloo', label: 'South Igloo' },
      { id: 'iv-igloo-ne', x: 1880, y: 250, width: 170, height: 170, kind: 'igloo' },
      { id: 'iv-igloo-sw', x: 350, y: 1180, width: 170, height: 170, kind: 'igloo' },
      { id: 'iv-pillar-1', x: 910, y: 510, width: 100, height: 100, kind: 'ice_pillar' },
      { id: 'iv-pillar-2', x: 1390, y: 510, width: 100, height: 100, kind: 'ice_pillar' },
      { id: 'iv-pillar-3', x: 910, y: 990, width: 100, height: 100, kind: 'ice_pillar' },
      { id: 'iv-pillar-4', x: 1390, y: 990, width: 100, height: 100, kind: 'ice_pillar' },
      { id: 'iv-mound-w', x: 260, y: 730, width: 160, height: 140, kind: 'snow_mound' },
      { id: 'iv-mound-e', x: 1980, y: 730, width: 160, height: 140, kind: 'snow_mound' },
      { id: 'iv-mound-n', x: 1120, y: 260, width: 160, height: 90, kind: 'snow_mound' },
      { id: 'iv-mound-s', x: 1120, y: 1250, width: 160, height: 90, kind: 'snow_mound' },
    ],
    chaserSpawns: [
      { x: 1130, y: 740 },
      { x: 1270, y: 740 },
      { x: 1130, y: 860 },
      { x: 1270, y: 860 },
      { x: 1200, y: 800 },
      { x: 1200, y: 650 },
    ],
    runnerSpawns: [
      { x: 140, y: 140 },
      { x: 140, y: 540 },
      { x: 140, y: 1060 },
      { x: 140, y: 1460 },
      { x: 760, y: 140 },
      { x: 1200, y: 140 },
      { x: 1640, y: 140 },
      { x: 2260, y: 140 },
      { x: 2260, y: 540 },
      { x: 2260, y: 1060 },
      { x: 2260, y: 1460 },
      { x: 1200, y: 1460 },
    ],
  },
};

export const MAPS: Record<MapId, MapDefinition> = {
  city_street: scaleMap(BASE_MAPS.city_street, MAP_SCALE),
  jungle_safari: scaleMap(BASE_MAPS.jungle_safari, MAP_SCALE),
  mohalla_playground: scaleMap(BASE_MAPS.mohalla_playground, MAP_SCALE),
  fun_park: scaleMap(BASE_MAPS.fun_park, MAP_SCALE),
  ice_valley: scaleMap(BASE_MAPS.ice_valley, MAP_SCALE),
};

export const MAP_LIST: MapDefinition[] = Object.values(MAPS);

export function resolveMap(mapId: MapId | 'random', rng: () => number = Math.random): MapDefinition {
  if (mapId !== 'random' && mapId in MAPS) {
    return MAPS[mapId];
  }
  const index = Math.floor(rng() * MAP_LIST.length) % MAP_LIST.length;
  return MAP_LIST[index] ?? MAPS.mohalla_playground;
}
