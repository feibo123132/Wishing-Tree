import { BufferGeometry, Float32BufferAttribute, Group, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomFrom } from '../palette.js';
import { COURTYARD_GROUND, terrainHeight, trails } from './world-layout.js';

const xChunks = [-56, -44, -36, -26, -16, COURTYARD_GROUND.minX, -4, 5, COURTYARD_GROUND.maxX, 24, 38, 52];
const zChunks = [-46, -31, COURTYARD_GROUND.minZ, -5, 6, COURTYARD_GROUND.maxZ, 25, 35, 46, 57, 66];

function terrainTile(x0, z0, x1, z1) {
  const columns = Math.max(1, Math.ceil((x1 - x0) / (x0 < -14 && x1 > -40 ? .54 : .86)));
  const rows = Math.max(1, Math.ceil((z1 - z0) / (z0 < 27 && z1 > 1 ? .54 : .86)));
  const stride = columns + 1;
  const positions = new Float32Array(stride * (rows + 1) * 3);
  const normals = new Float32Array(positions.length);
  const indices = [];
  const normal = new Vector3();
  const sample = .15;
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const x = x0 + (x1 - x0) * column / columns;
      const z = z0 + (z1 - z0) * row / rows;
      const index = row * stride + column;
      positions.set([x, terrainHeight(x, z), z], index * 3);
      normal.set(terrainHeight(x - sample, z) - terrainHeight(x + sample, z), sample * 2,
        terrainHeight(x, z - sample) - terrainHeight(x, z + sample)).normalize();
      normals.set([normal.x, normal.y, normal.z], index * 3);
      if (row === rows || column === columns) continue;
      indices.push(index, index + stride, index + 1, index + 1, index + stride, index + stride + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function stonePath(parent, material, seed) {
  const random = randomFrom(seed);
  const placed = new Map();
  const batches = new Map();
  const tangent = new Vector3();
  const binSize = .66;
  for (const { curve, width } of trails) {
    const steps = Math.ceil(curve.getLength() / .72);
    const lanes = width > 1 ? 3 : 2;
    for (let row = 0; row <= steps; row++) {
      const center = curve.getPointAt(row / steps);
      curve.getTangentAt(row / steps, tangent);
      const yaw = Math.atan2(tangent.z, tangent.x);
      for (let lane = 0; lane < lanes; lane++) {
        const side = (((lane + .5) / lanes) * 2 - 1) * width + (random() - .5) * .16;
        const along = (random() - .5) * .12;
        const x = center.x - tangent.z * side + tangent.x * along;
        const z = center.z + tangent.x * side + tangent.z * along;
        const bx = Math.floor(x / binSize);
        const bz = Math.floor(z / binSize);
        let near = false;
        for (let i = -1; i <= 1 && !near; i++) {
          for (let j = -1; j <= 1 && !near; j++) {
            near = placed.get(`${bx+i},${bz+j}`)?.some(([px, pz]) => Math.hypot(px - x, pz - z) < .55);
          }
        }
        if (near || (lane !== Math.floor(lanes / 2) && random() < .035)) continue;
        const slot = placed.get(`${bx},${bz}`) || [];
        slot.push([x, z]);
        placed.set(`${bx},${bz}`, slot);
        const chunkKey = `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
        if (!batches.has(chunkKey)) batches.set(chunkKey, []);
        const positions = batches.get(chunkKey);
        const ring = [];
        const base = [];
        const length = .29 + random() * .056;
        const breadth = (width / lanes) * (.77 + random() * .17);
        const axes = yaw + (random() - .5) * .25;
        const f = Math.cos(axes);
        const g = Math.sin(axes);
        const y = terrainHeight(x,z) + .03 + random() * .021;
        const facets = 7;
        for (let corner = 0; corner < facets; corner++) {
          const azimuth = (corner + .29 + (random() - .5) * .2) * Math.PI * 2 / facets;
          const u = Math.cos(azimuth) * length * (1 + .12 * random());
          const v = Math.sin(azimuth) * breadth;
          const px = x + u * f - v * g;
          const pz = z + u * g + v * f;
          const elevation = terrainHeight(px, pz);
          ring.push([px, elevation + .027 + random() * .016, pz]);
          base.push([x + (px - x) * 1.07, elevation - .015, z + (pz - z) * 1.07]);
        }
        for (let corner = 0; corner < facets; corner++) {
          const next = (corner + 1) % facets;
          positions.push(x,y,z,...ring[next],...ring[corner]);
          positions.push(...ring[corner],...ring[next],...base[next],...ring[corner],...base[next],...base[corner]);
        }
      }
    }
  }
  for (const positions of batches.values()) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, material);
    mesh.name = '山径手凿石板';
    parent.add(mesh);
  }
  return batches.size;
}

export function createWorldTerrain(materials, seed) {
  const group = new Group();
  group.name = '山谷地形与连续参道';
  const sectors = new Map();
  for (let z = 0; z < zChunks.length - 1; z++) {
    const z0 = zChunks[z], z1 = zChunks[z+1];
    for (let x = 0; x < xChunks.length - 1; x++) {
      const x0 = xChunks[x], x1 = xChunks[x+1];
      if (x0 >= COURTYARD_GROUND.minX && x1 <= COURTYARD_GROUND.maxX
        && z0 >= COURTYARD_GROUND.minZ && z1 <= COURTYARD_GROUND.maxZ) continue;
      const key = `${Math.floor(((x0+x1)/2+56)/22)},${Math.floor(((z0+z1)/2+46)/22)}`;
      if (!sectors.has(key)) sectors.set(key, []);
      sectors.get(key).push(terrainTile(x0,z0,x1,z1));
    }
  }
  for (const geometries of sectors.values()) {
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, materials.landSoil);
    mesh.name = '连续山地';
    group.add(mesh);
  }
  const pavingBatches = stonePath(group, materials.landStone, seed);
  return { group, info: { chunks: sectors.size, pavingBatches, trails: trails.map(({ name, curve }) => ({
    name, metres: Math.round(curve.getLength()),
  })) } };
}
