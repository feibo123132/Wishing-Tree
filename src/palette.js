import { Color, Vector3 } from 'three';

export const SCENE_SEED = 85627;
export const SUN_DIRECTION = new Vector3(-0.55, 0.72, 0.53).normalize();

export const aestheticDefaults = Object.freeze({
  brushSize: 1,
  brushDensity: 0.84,
  warmth: 0.68,
  shadowColor: 0.78,
  dappleDensity: 0.70,
  foliageColor: 0.66,
});

// A cold body color, a cooler pigment, and two colors for sunlit paint.
const colorRamps = {
  wall: ['#526caa', '#867ec0', '#ffefc8', '#ffc587'],
  stone: ['#41567c', '#7378af', '#d5c2a8', '#efb780'],
  bark: ['#142e30', '#3c506f', '#98805b', '#d0a174'],
  soil: ['#32454b', '#5c6079', '#927b5f', '#ca9a6b'],
  tile: ['#1d304c', '#4a5c84', '#7e8993', '#b89b7f'],
  moss: ['#214643', '#4c7668', '#90ac65', '#bfc885'],
  timber: ['#242d43', '#3d4e70', '#866249', '#b58963'],
  lacquer: ['#562b3f', '#755173', '#af5039', '#d68156'],
  paper: ['#817c9b', '#9a8ca8', '#e6ca98', '#f5d8a3'],
  bronze: ['#3a3f50', '#625e72', '#9d8053', '#c9a367'],
  ceramic: ['#323c54', '#506b78', '#819384', '#bcab83'],
  landSoil: ['#2c4e4f', '#526982', '#89996b', '#c4af7b'],
  landStone: ['#3a536f', '#7380a6', '#d0bf9b', '#eab27d'],
  landMoss: ['#214e45', '#487369', '#8aa664', '#bac681'],
};

export const foliageRamp = Object.freeze({
  deep: '#153c38',
  cold: '#407774',
  mid: '#85ac79',
  lime: '#bdce88',
  cream: '#fff3c5',
  mauve: '#8796c7',
});

// Keep neighbouring leaf marks in related tones at every LOD.
export function foliageWash(x, y, z) {
  const pool = Math.sin(x * .91 + y * .54 + z * .83) * Math.cos(x * .63 - y * .74 - z * .58);
  const band = Math.sin(x * .34 + y * .44 - z * .32);
  return .48 + pool * .24 + band * .17;
}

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
