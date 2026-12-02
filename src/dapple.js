import {
  ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat,
} from 'three';
import { randomFrom, SUN_DIRECTION } from './palette.js';

export const LIGHT_MIN = -22;
export const LIGHT_SPAN = 50;
export const LAND_LIGHT = { min: -58, span: 125, size: 832 };
export const DAPPLE_HEIGHTS = [0, 3.4, 6.75, 10.2];

function addBuiltShade(depth, volumes, size, scale, min, slopeX, slopeZ) {
  for (const { minX, maxX, minY, maxY, minZ, maxZ, strength = 2.75 } of volumes) {
    const projectedX = [minX - minY * slopeX, minX - maxY * slopeX, maxX - minY * slopeX, maxX - maxY * slopeX];
    const projectedZ = [minZ - minY * slopeZ, minZ - maxY * slopeZ, maxZ - minY * slopeZ, maxZ - maxY * slopeZ];
    const x0 = Math.max(0, Math.floor((Math.min(...projectedX) - min) * scale));
    const x1 = Math.min(size - 1, Math.ceil((Math.max(...projectedX) - min) * scale));
    const z0 = Math.max(0, Math.floor((Math.min(...projectedZ) - min) * scale));
    const z1 = Math.min(size - 1, Math.ceil((Math.max(...projectedZ) - min) * scale));
    for (let z = z0; z <= z1; z++) {
      const rayZ = min + z / scale;
      const zEntry = (minZ - rayZ) / slopeZ;
      const zExit = (maxZ - rayZ) / slopeZ;
      for (let x = x0; x <= x1; x++) {
        const rayX = min + x / scale;
        const xEntry = (maxX - rayX) / slopeX;
        const xExit = (minX - rayX) / slopeX;
        const entry = Math.max(minY, xEntry, zEntry);
        const exit = Math.min(maxY, xExit, zExit);
        if (exit <= entry) continue;
        const index = (z * size + x) * 4;
        for (let layer = 0; layer < DAPPLE_HEIGHTS.length; layer++) {
          const travel = exit - Math.max(entry, DAPPLE_HEIGHTS[layer]);
          if (travel <= 0) break;
          depth[index + layer] += strength * Math.min(1, travel / 0.16);
        }
      }
    }
  }
}

// Each texture channel stores transmittance above one reference elevation.
// Leaf stamps and roof blockers are evaluated in the same sun-ray coordinates.
export function bakeDapple(leaves, seed, shadowVolumes = [], { size = 896, span = LIGHT_SPAN, min = LIGHT_MIN } = {}) {
  const scale = size / span;
  const cutHeights = DAPPLE_HEIGHTS;
  const depth = new Float32Array(size * size * 4);
  const pixels = new Uint8Array(depth.length);
  const random = randomFrom(seed);
  const slopeX = SUN_DIRECTION.x / SUN_DIRECTION.y;
  const slopeZ = SUN_DIRECTION.z / SUN_DIRECTION.y;

  for (const leaf of leaves) {
    const cx = (leaf.x - leaf.y * slopeX - min) * scale;
    const cz = (leaf.z - leaf.y * slopeZ - min) * scale;
    const r = Math.max(1.1, leaf.r * scale * (0.87 + random() * 0.66));
    const aspect = 0.57 + random() * 0.56;
    const angle = random() * Math.PI;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const strength = (0.39 + random() * 0.49) * (leaf.branch ? 1.25 : 0.68);
    const bleed = 1.42;
    const startX = Math.max(0, Math.floor(cx - r * bleed));
    const startZ = Math.max(0, Math.floor(cz - r * bleed));
    const endX = Math.min(size - 1, Math.ceil(cx + r * bleed));
    const endZ = Math.min(size - 1, Math.ceil(cz + r * bleed));
    for (let z = startZ; z <= endZ; z++) {
      for (let x = startX; x <= endX; x++) {
        const dx = (x - cx) / r;
        const dz = (z - cz) / r;
        const u = c * dx - s * dz;
        const v = (s * dx + c * dz) / aspect;
        const dist = u * u + v * v;
        if (dist > 1.75) continue;
        const weight = Math.max(0, 1.75 - dist) * strength;
        const index = (z * size + x) * 4;
        for (let layer = 0; layer < 4 && leaf.y >= cutHeights[layer]; layer++) depth[index + layer] += weight;
      }
    }
  }

  addBuiltShade(depth, shadowVolumes, size, scale, min, slopeX, slopeZ);
  for (let i = 0; i < depth.length; i++) pixels[i] = Math.round(255 * Math.exp(-depth[i] * 0.66));
  const texture = new DataTexture(pixels, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
