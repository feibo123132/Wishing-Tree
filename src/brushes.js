import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat,
} from 'three';
import { randomFrom } from './palette.js';

// Three raster scales of hand-shaped pigment marks. The texture repeats in
// surface coordinates and hardware mips average pigment coverage at distance.
export function createBrushTexture(seed) {
  const size = 512;
  const pixels = new Uint8Array(size * size * 4);
  const random = randomFrom(seed);

  for (let pixel = 0; pixel < size * size; pixel++) pixels[pixel * 4 + 3] = 255;

  function stamp(channel, radius, aspect, opacity) {
    const x = random() * size;
    const y = random() * size;
    const angle = (random() - 0.5) * Math.PI * 2;
    const skew = (random() - 0.5) * 0.85;
    const roughness = random() * 0.20;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const extent = Math.ceil(radius * 1.35);
    for (let py = Math.floor(y) - extent; py <= y + extent; py++) {
      for (let px = Math.floor(x) - extent; px <= x + extent; px++) {
        const dx = (px - x) / radius;
        const dy = (py - y) / radius;
        const u = dx * cosine - dy * sine;
        const v = (dx * sine + dy * cosine) * aspect + u * skew;
        const contour = Math.abs(u) ** 2.5 + Math.abs(v) ** 1.7;
        if (contour > 1.12) continue;
        const edge = Math.min(1, Math.max(0, (1.04 - contour + (random() - 0.5) * roughness) * 3.9));
        const coverage = opacity * edge * (0.72 + random() * 0.28);
        const index = (((py & (size - 1)) * size) + (px & (size - 1))) * 4 + channel;
        pixels[index] = Math.max(pixels[index], Math.round(255 * coverage));
      }
    }
  }

  for (let i = 0; i < 550; i++) stamp(0, 5 + random() * 34, 1.2 + random() * 2, 0.24 + random() * 0.65);
  for (let i = 0; i < 3100; i++) stamp(1, 2 + random() * 13, 1.25 + random() * 2.1, 0.38 + random() * 0.61);
  for (let i = 0; i < 17500; i++) stamp(2, 0.9 + random() * 3.8, 1 + random() * 2.5, 0.38 + random() * 0.6);

  const texture = new DataTexture(pixels, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
