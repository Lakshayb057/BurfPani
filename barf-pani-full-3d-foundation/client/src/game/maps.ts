export type MapId='city-street'|'city-road-only'|'jungle-safari'|'tropical-jungle'|'fun-park'|'carnival-fun-park'|'ice-valley'|'frozen-glacier';
export type MapDef={id:MapId;name:string;biome:'city'|'jungle'|'park'|'ice';ground:string;road:string;sky:string;accent:string;description:string;obstacles:number;spawnRadius:number};
export const MAPS:MapDef[]=[
{id:'city-street',name:'City Street Road',biome:'city',ground:'#769b62',road:'#343b47',sky:'#83c9f1',accent:'#ffd36a',description:'Town square, sidewalks, lamps, shopfronts and plaza fountain.',obstacles:12,spawnRadius:18},
{id:'city-road-only',name:'Road-Only City Streets',biome:'city',ground:'#414b59',road:'#252d39',sky:'#9acdec',accent:'#ffca4f',description:'Wide asphalt loop, traffic islands, barriers and road furniture.',obstacles:16,spawnRadius:20},
{id:'jungle-safari',name:'Jungle Safari',biome:'jungle',ground:'#4c7d3d',road:'#98774b',sky:'#a7d98b',accent:'#e6b65b',description:'Safari trail, ancient stone ruins, logs and dense forest.',obstacles:14,spawnRadius:19},
{id:'tropical-jungle',name:'Tropical Jungle',biome:'jungle',ground:'#328b58',road:'#b69b67',sky:'#76d5e9',accent:'#4ce1d1',description:'Palm groves, lagoon, waterfalls, bridges and shallow water.',obstacles:13,spawnRadius:20},
{id:'fun-park',name:'Fun Park',biome:'park',ground:'#79a85f',road:'#c8aa7a',sky:'#8dd5ff',accent:'#ff72ba',description:'Ferris wheel, bumper-car plaza, gardens and colourful rides.',obstacles:14,spawnRadius:18},
{id:'carnival-fun-park',name:'Carnival Fun Park',biome:'park',ground:'#353c61',road:'#55516a',sky:'#202d57',accent:'#ffd34f',description:'Night carnival, illuminated tents, string lights and midway.',obstacles:15,spawnRadius:18},
{id:'ice-valley',name:'Ice Valley',biome:'ice',ground:'#b7e4f2',road:'#78b8d4',sky:'#78b9e7',accent:'#74efff',description:'Frozen lake, snowy pines, mountain paths and ice boulders.',obstacles:14,spawnRadius:20},
{id:'frozen-glacier',name:'Frozen Glacier',biome:'ice',ground:'#8ac7e3',road:'#639fc2',sky:'#477db5',accent:'#b3f8ff',description:'Crystal caverns, glacier arches, ice bridges and crevasses.',obstacles:17,spawnRadius:20}
];