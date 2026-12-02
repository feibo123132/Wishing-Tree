import { Color, Vector3 } from 'three';

export const SCENE_SEED = 85627;
export const SUN_DIRECTION = new Vector3(-0.55, 0.72, 0.53).normalize();

export const aestheticDefaults = Object.freeze({
  brushSize: 1,
  brushDensity: 0.78,
  warmth: 0.62,
  shadowColor: 0.72,
  dappleDensity: 0.68,
  foliageColor: 0.60,
});

// A cold body color, a cooler pigment, and two colors for sunlit paint.
const colorRamps = {
  wall: ['#586e9f', '#857fba', '#ffedc8', '#ffcd96'],
  stone: ['#495d79', '#7b7aad', '#ccbea4', '#efbe90'],
  bark: ['#16282d', '#465276', '#9c8156', '#daa477'],
  soil: ['#3c4d4d', '#66627e', '#927a5e', '#cfa678'],
  tile: ['#22334b', '#536487', '#87939a', '#bca183'],
  moss: ['#25413e', '#59755e', '#8ea354', '#c1bc76'],
  timber: ['#283147', '#475273', '#846247', '#b18d68'],
  lacquer: ['#623145', '#745275', '#a44b35', '#cc7950'],
  paper: ['#817c9b', '#9a8ca8', '#e6ca98', '#f5d8a3'],
  bronze: ['#3a3f50', '#625e72', '#9d8053', '#c9a367'],
  ceramic: ['#323c54', '#506b78', '#819384', '#bcab83'],
  landSoil: ['#344e50', '#606f81', '#8f8f61', '#c5ae80'],
  landStone: ['#405d6a', '#7e83a4', '#cbbb96', '#e1bc8b'],
  landMoss: ['#27483f', '#526866', '#819959', '#bebc83'],
};

export function paletteFor(surface) {
  return colorRamps[surface].map((hex) => new Color(hex));
}

export function randomFrom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}
