import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, Quaternion, Vector3,
} from 'three';
import { randomFrom } from '../palette.js';

const unitBox = new BoxGeometry(1, 1, 1);
const vertical = new Vector3(0, 1, 0);
const cylinders = new Map();

function cylinderGeometry(top, bottom, sides) {
  const key = `${top}/${bottom}/${sides}`;
  if (!cylinders.has(key)) cylinders.set(key, new CylinderGeometry(top, bottom, 1, sides, 1));
  return cylinders.get(key);
}

export function masonryZone(name, materials, { x = 0, z = 0, turn = 0 } = {}) {
  const group = new Group();
  group.name = name;
  group.position.set(x, 0, z);
  group.rotation.y = turn;
  const batches = new Map();
  const point = new Vector3();
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const direction = new Vector3();

  function append(kind, source, position, rotation, scale) {
    const batch = batches.get(kind) ?? { positions: [], uvs: [], indices: [] };
    batches.set(kind, batch);
    const offset = batch.positions.length / 3;
    const coords = source.getAttribute('position');
    const uv = source.getAttribute('uv');
    matrix.compose(position, rotation, scale);
    for (let i = 0; i < coords.count; i++) {
      point.fromBufferAttribute(coords, i).applyMatrix4(matrix);
      batch.positions.push(point.x, point.y, point.z);
      batch.uvs.push(uv.getX(i), uv.getY(i));
    }
    for (let i = 0; i < source.index.count; i++) batch.indices.push(offset + source.index.getX(i));
  }

  function panel(kind, center, dimensions, twist = 0) {
    append(kind, unitBox, new Vector3(...center), spin.setFromAxisAngle(vertical, twist), new Vector3(...dimensions));
  }

  function turned(kind, center, bottom, top, height, sides = 9) {
    append(kind, cylinderGeometry(top, bottom, sides), new Vector3(...center),
      spin.identity(), new Vector3(1, height, 1));
  }

  function bar(kind, a, b, width, depth = width, round = false) {
    const start = new Vector3(...a);
    direction.fromArray(b).sub(start);
    const length = direction.length();
    if (length < 0.0001) return;
    const rotation = spin.setFromUnitVectors(vertical, direction.multiplyScalar(1 / length));
    const center = start.addScaledVector(direction, length / 2);
    const source = round ? cylinderGeometry(0.5, 0.5, 6) : unitBox;
    append(kind, source, center, rotation, new Vector3(width, length, depth));
  }

  function surface(kind, rows, columns, evaluate, reverse = false) {
    const batch = batches.get(kind) ?? { positions: [], uvs: [], indices: [] };
    batches.set(kind, batch);
    const offset = batch.positions.length / 3;
    const stride = columns + 1;
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const u = column / columns;
        const v = row / rows;
        batch.positions.push(...evaluate(u, v));
        batch.uvs.push(u, v);
        if (column === columns || row === rows) continue;
        const a = offset + row * stride + column;
        const b = a + 1;
        const c = b + stride;
        const d = a + stride;
        if (reverse) batch.indices.push(a, c, b, a, d, c);
        else batch.indices.push(a, b, c, a, c, d);
      }
    }
  }

  function finish() {
    for (const [kind, batch] of batches) {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(batch.positions, 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(batch.uvs, 2));
      geometry.setIndex(batch.indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, materials[kind]);
      mesh.name = `${name} · ${kind}`;
      group.add(mesh);
    }
    return group;
  }

  return { panel, turned, bar, surface, finish };
}

// Hipped ends meet the main roof slopes at their true corner seams.
export function tiledRoof(zone, { width, depth, eave, rise, endInset, lift, pairs, courses }, random) {
  const { surface, bar } = zone;
  const halfX = width / 2;
  const halfZ = depth / 2;
  const ridgeHalf = halfX - endInset;
  const corner = (u, v) => Math.abs(u) ** 6 * lift * (0.35 + 0.65 * v ** 2);
  const roofHeight = (u, v) => eave + rise * Math.max(0, 1 - v) ** 1.58 + corner(u, v);
  const slope = (side, u, v, delta = 0) => [
    u * (ridgeHalf + endInset * v), roofHeight(u, v) + delta, side * halfZ * v,
  ];
  const hip = (side, u, v, delta = 0) => [
    side * (ridgeHalf + endInset * v), roofHeight(side, v) + delta, u * v * halfZ,
  ];

  function roofCover(evaluate, columnCount, rowCount, reverse) {
    surface('tile', 14, 20, (u, v) => evaluate(u * 2 - 1, v, -0.028), reverse);
    surface('timber', 7, 14, (u, v) => evaluate(u * 2 - 1, v, -0.124), !reverse);
    for (let column = 0; column < columnCount; column++) {
      const cross = -1 + (column + 0.5) * 2 / columnCount;
      const halfTile = (0.48 + random() * 0.08) / columnCount;
      const rhythm = (random() - 0.5) * 0.026;
      for (let row = 0; row < rowCount; row++) {
        const from = row / rowCount;
        const to = Math.min(1.008, (row + 1.035) / rowCount);
        const end = row === rowCount - 1;
        const mortar = (row % 3 === 1 ? 0.007 : 0.002) * random();
        surface('tile', 1, 4, (u, v) => {
          const arc = -Math.cos(Math.PI * u);
          const lift = Math.sin(Math.PI * u) * (end ? 0.067 : 0.049) + mortar - v * 0.011 + rhythm * 0.15;
          return evaluate(cross + arc * halfTile, from + (to - from) * v, lift);
        }, reverse);
      }
    }
  }

  for (const side of [-1, 1]) {
    roofCover((u, v, h) => slope(side, u, v, h), pairs, courses, side === 1);
    roofCover((u, v, h) => hip(side, u, v, h), Math.round(pairs * halfZ / halfX * 0.58),
      Math.max(5, Math.round(courses * 0.70)), side === -1);

    // Three exposed roof lines: gray clay nose, dark fascia and a rafter band.
    for (let i = 0; i < 35; i++) {
      const a = i / 35 * 2 - 1;
      const b = (i + 1) / 35 * 2 - 1;
      bar('tile', slope(side, a, 1.005, 0.001), slope(side, b, 1.005, 0.001), 0.13, 0.10, true);
      bar('timber', slope(side, a, 0.987, -0.14), slope(side, b, 0.987, -0.14), 0.145, 0.14);
      const tip = slope(side, (a + b) / 2, 0.99, -0.21);
      bar('timber', tip, slope(side, (a + b) / 2, 0.73, -0.30), 0.13, 0.15);
    }
    for (let i = 0; i < 14; i++) {
      const a = i / 7 - 1;
      const b = (i + 1) / 7 - 1;
      bar('tile', hip(side, a, 0.999, 0.0), hip(side, b, 0.999, 0.0), 0.125, 0.10, true);
      bar('timber', hip(side, a, 0.983, -0.14), hip(side, b, 0.983, -0.14), 0.14, 0.14);
    }
    for (const toward of [-1, 1]) {
      for (let segment = 0; segment < 12; segment++) {
        const a = segment / 12;
        const b = (segment + 1) / 12;
        const lip = 0.10 + 0.18 * a ** 8;
        bar('tile', slope(toward, side, a, lip), slope(toward, side, b, lip),
          0.14 - a * 0.047, 0.13, true);
      }
    }
  }

  const broadCrest = (t, h) => [
    t * (ridgeHalf + 0.09), eave + rise + h + (0.035 + lift * 0.62) * Math.abs(t) ** 8, 0,
  ];
  for (let i = 0; i < 45; i++) {
    const a = i / 45 * 2 - 1;
    const b = (i + 1) / 45 * 2 - 1;
    bar('tile', broadCrest(a, 0.038), broadCrest(b, 0.038), 0.235, 0.20, true);
    bar('tile', broadCrest(a, 0.166), broadCrest(b, 0.166), 0.13, 0.10, true);
  }
  for (const side of [-1, 1]) {
    const tip = broadCrest(side, 0.19);
    const curl = [tip[0] + side * 0.19, tip[1] + 0.18 + lift * 0.23, 0];
    bar('tile', tip, curl, 0.16, 0.16, true);
    bar('tile', curl, [curl[0] - side * 0.048, curl[1] + 0.083, -0.017], 0.079, 0.12, true);
  }
}

function column(zone, x, z, low, high, radius) {
  zone.turned('stone', [x, low + 0.073, z], radius * 1.38, radius * 1.23, 0.146, 10);
  zone.turned('timber', [x, (low + 0.13 + high) / 2, z], radius, radius * 0.86, high - low - 0.13, 10);
  const cap = high - 0.11;
  zone.panel('timber', [x, cap, z], [radius * 3.07, 0.173, radius * 2.76]);
  zone.panel('timber', [x, cap + 0.123, z], [radius * 4.08, 0.108, radius * 3.61]);
  zone.panel('lacquer', [x, cap + 0.244, z], [radius * 2.67, 0.061, radius * 3.0]);
}

function lattice(zone, startX, centerY, z, width, height, style = 'open') {
  const { panel, bar } = zone;
  const centerX = startX + width / 2;
  const frame = Math.min(0.092, width * 0.081);
  const bottom = centerY - height / 2;
  const top = centerY + height / 2;
  if (style === 'paper') panel('paper', [centerX, centerY, z - 0.049], [width, height, 0.035]);
  for (const x of [startX, startX + width]) panel('timber', [x, centerY, z], [frame, height + frame, 0.12]);
  for (const y of [bottom, top]) panel('timber', [centerX, y, z], [width + frame, frame, 0.12]);
  const unitX = width / 4;
  const unitY = height / 3;
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 3; row++) {
      const x = startX + (col + 0.5) * unitX;
      const y = bottom + (row + 0.5) * unitY;
      const dx = unitX * 0.24;
      const dy = unitY * 0.25;
      const d = Math.min(frame * 0.47, 0.04);
      const corners = [[x - dx, y - dy, z], [x + dx, y - dy, z], [x + dx, y + dy, z], [x - dx, y + dy, z]];
      for (let i = 0; i < 4; i++) bar('timber', corners[i], corners[(i + 1) % 4], d, d);
      bar('timber', [x - unitX / 2, y + dy, z], [x - dx, y + dy, z], d, d);
      bar('timber', [x + dx, y - dy, z], [x + unitX / 2, y - dy, z], d, d);
      bar('timber', [x - dx, y - unitY / 2, z], [x - dx, y - dy, z], d, d);
      bar('timber', [x + dx, y + dy, z], [x + dx, y + unitY / 2, z], d, d);
    }
  }
}

function redDoors(zone, centerX, front, low, top, width) {
  const { panel, turned } = zone;
  for (const side of [-1, 1]) {
    const cx = centerX + side * width * 0.25;
    const mid = (top + low) / 2;
    panel('lacquer', [cx, mid, front], [width * 0.47, top - low, 0.16]);
    for (const offset of [-0.218, 0.218]) panel('timber', [cx + width * offset, mid, front + 0.094], [0.082, top - low, 0.055]);
    for (let i = 1; i <= 4; i++) {
      const x = cx + width * (i * 0.091 - 0.227);
      panel('timber', [x, mid - 0.22, front + 0.081], [0.018, top - low - 0.575, 0.019]);
    }
    for (const y of [low + 0.28, low + 1.10, top - 0.22]) panel('timber', [cx, y, front + 0.093], [width * 0.46, 0.081, 0.055]);
    for (let i = 0; i < 3; i++) turned('bronze', [cx - side * (width * 0.18 + 0.052), low + 0.95 + i * 0.099,
      front + 0.124], 0.025, 0.018, 0.04, 6);
  }
}

function lantern(zone, x, knotY, z, scale) {
  const { surface, bar, turned } = zone;
  const y = knotY - 0.64 * scale;
  bar('timber', [x, knotY, z], [x, y + 0.27 * scale, z], 0.019, 0.019, true);
  surface('lacquer', 10, 26, (u, v) => {
    const angle = u * 2 * Math.PI;
    const fullness = (0.37 + 0.63 * Math.sin(Math.PI * v) ** 0.64) * 0.27 * scale;
    const radius = fullness * (1 + 0.044 * Math.cos(angle * 10));
    return [x + Math.sin(angle) * radius, y + (v - 0.5) * 0.49 * scale, z + Math.cos(angle) * radius];
  });
  for (const sign of [-1, 1]) turned('bronze', [x, y + sign * 0.239 * scale, z],
    0.113 * scale, 0.108 * scale, 0.052 * scale, 11);
  bar('lacquer', [x, y - 0.26 * scale, z], [x + 0.01, y - 0.44 * scale, z + 0.024], 0.029 * scale, 0.024 * scale, true);
}

function hall(materials, seed) {
  const random = randomFrom(seed);
  const zone = masonryZone('北殿', materials, { x: 1.2, z: -10.57 });
  const { panel, bar } = zone;
  const posts = [-5.68, -3.48, -1.25, 1.09, 3.32, 5.62];
  tiledRoof(zone, { width: 14.36, depth: 8.14, eave: 4.51, rise: 1.62,
    endInset: 1.48, lift: 0.40, pairs: 62, courses: 12 }, random);
  panel('stone', [0, 0.32, 0.07], [12.6, 0.70, 5.85]);
  panel('stone', [0, 0.683, 0.08], [12.71, 0.102, 5.93]);
  panel('wall', [0, 2.30, -2.64], [11.94, 3.10, 0.23]);
  for (const side of [-1, 1]) {
    panel('wall', [side * 5.94, 2.28, -0.64], [0.24, 3.04, 4.22]);
    panel('stone', [side * 5.96, 0.87, -0.68], [0.257, 0.25, 4.27]);
    panel('wall', [side * 5.26, 2.29, 1.27], [1.37, 3.1, 0.18]);
    panel('timber', [side * 5.83, 3.91, 0.03], [0.32, 0.32, 6.12]);
  }
  for (const x of posts) {
    column(zone, x, 2.47, 0.72, 3.94, 0.185);
    column(zone, x, 1.27, 0.72, 3.86, 0.132);
    bar('timber', [x, 3.90, 2.51], [x, 4.08, 3.51], 0.14, 0.145);
    for (const side of [-1, 1]) {
      bar('timber', [x, 3.34, 2.46], [x + side * 0.44, 3.70, 2.46], 0.15, 0.155);
    }
    panel('timber', [x, 4.17, 2.66], [0.37, 0.19, 0.65]);
    panel('timber', [x, 4.34, 2.88], [0.26, 0.17, 0.89]);
    bar('timber', [x, 4.38, 2.43], [x, 4.65, 1.36], 0.143, 0.175);
  }
  for (const band of [3.76, 4.06]) {
    panel('timber', [0, band, 2.47], [12.28, 0.23, 0.24]);
    panel('timber', [0, band, 1.27], [12.11, 0.24, 0.26]);
  }
  panel('lacquer', [0, 3.59, 2.539], [11.8, 0.063, 0.08]);
  panel('timber', [0, 4.41, 2.92], [12.18, 0.17, 0.22]);
  panel('timber', [-0.08, 3.49, 2.63], [2.38, 0.39, 0.144]);
  panel('bronze', [-0.08, 3.49, 2.708], [2.22, 0.027, 0.030]);
  for (const x of [-3.47, 3.29]) {
    panel('wall', [x, 1.03, 1.26], [2.23, 0.62, 0.19]);
    lattice(zone, x - 1.04, 2.35, 1.42, 2.08, 1.85, 'paper');
  }
  redDoors(zone, -1.22, 1.39, 0.75, 3.38, 2.22);
  redDoors(zone, 1.11, 1.39, 0.75, 3.38, 2.26);
  lantern(zone, -4.63, 3.77, 2.66, 0.78);
  lantern(zone, 4.53, 3.76, 2.66, 0.87);

  const floorPatches = [{ minX: -5.15, maxX: 7.55, minZ: -13.46, maxZ: -7.53, y: 0.734 }];
  const stairWidth = 5.44;
  for (let step = 0; step < 5; step++) {
    const y = 0.146 * (step + 1);
    const z = 4.56 - step * 0.40;
    const width = stairWidth + (4 - step) * 0.075;
    floorPatches.push({ minX: 1.2 - width / 2, maxX: 1.2 + width / 2,
      minZ: z - 0.44 - 10.57, maxZ: z + 0.34 - 10.57, y });
    for (let slab = 0; slab < 4; slab++) {
      const block = width / 4;
      const x = (slab - 1.5) * block + (random() - 0.5) * 0.061;
      panel('stone', [x, y / 2 - 0.029, z + (random() - 0.5) * 0.053],
        [block - 0.019, y + 0.058, 0.72], (random() - 0.5) * 0.052);
    }
  }
  const colliders = [
    { minX: -4.88, maxX: 7.26, minZ: -9.43, maxZ: -9.10 },
    { minX: -4.97, maxX: -4.57, minZ: -13.34, maxZ: -8.54 },
    { minX: 6.91, maxX: 7.31, minZ: -13.34, maxZ: -8.54 },
    { minX: -4.97, maxX: 7.31, minZ: -13.42, maxZ: -13.06 },
  ];
  for (const x of posts) colliders.push({ minX: x + 1.0, maxX: x + 1.4, minZ: -8.31, maxZ: -7.89 });
  return {
    group: zone.finish(), colliders, floorPatches,
    shadowVolumes: [{ minX: -5.81, maxX: 8.21, minY: 4.36, maxY: 4.71, minZ: -14.35, maxZ: -6.63, strength: 0.91 }],
  };
}

function coveredWalk(materials, seed) {
  // Rotate the reusable linear assembly so its bays open towards the tree.
  const zone = masonryZone('东廊', materials, { x: 10.80, z: 1.25, turn: -Math.PI / 2 });
  const { panel, bar } = zone;
  const random = randomFrom(seed);
  tiledRoof(zone, { width: 13.39, depth: 3.39, eave: 3.28, rise: 0.85,
    endInset: 0.67, lift: 0.265, pairs: 51, courses: 7 }, random);
  panel('stone', [0, 0.07, 0], [12.44, 0.23, 2.66]);
  for (let i = 0; i < 29; i++) {
    const x = -6.1 + i * 0.428;
    panel('stone', [x, 0.180, (i % 2 - 0.5) * 0.078], [0.410, 0.035, 2.645], (random() - 0.5) * 0.018);
  }
  const posts = [-6.05, -3.93, -1.52, 0.77, 3.14, 5.99];
  for (const x of posts) {
    column(zone, x, 1.12, 0.193, 2.97, 0.137);
    column(zone, x, -1.18, 0.193, 2.97, 0.130);
    bar('timber', [x, 2.87, -1.38], [x, 3.03, 1.38], 0.163, 0.17);
    const arm = x < 5.0 ? 0.36 : -0.36;
    bar('timber', [x, 2.56, 1.12], [x + arm, 2.89, 1.12], 0.12, 0.14);
  }
  for (const z of [-1.18, 1.12]) panel('timber', [0, 2.96, z], [12.58, 0.218, 0.222]);
  panel('timber', [0, 2.714, 1.12], [12.33, 0.084, 0.118]);
  panel('wall', [0, 0.514, -1.295], [12.29, 0.95, 0.218]);
  panel('wall', [0, 2.60, -1.30], [12.28, 0.54, 0.22]);
  for (let bay = 0; bay < posts.length - 1; bay++) {
    const from = posts[bay];
    const to = posts[bay + 1];
    const cx = (from + to) / 2;
    panel('timber', [from, 1.71, -1.281], [0.20, 1.42, 0.24]);
    if (bay !== 3) lattice(zone, from + 0.125, 1.699, -1.21, to - from - 0.25, 1.29, bay === 0 ? 'paper' : 'open');
    panel('stone', [cx, 0.965, -1.21], [to - from, 0.096, 0.38]);
  }
  lantern(zone, 4.87, 2.75, 0.14, 0.59);
  const colliders = [{ minX: 12.0, maxX: 12.34, minZ: -4.93, maxZ: 7.40 }];
  for (const localX of posts) colliders.push({ minX: 9.50, maxX: 9.86, minZ: localX + 1.07, maxZ: localX + 1.43 });
  return {
    group: zone.finish(), colliders,
    floorPatches: [{ minX: 9.46, maxX: 12.14, minZ: -4.96, maxZ: 7.46, y: 0.198 }],
    shadowVolumes: [{ minX: 9.22, maxX: 12.42, minY: 3.13, maxY: 3.46, minZ: -5.31, maxZ: 7.79, strength: 0.88 }],
  };
}

function southGate(materials, seed) {
  const zone = masonryZone('南山门', materials, { x: 3.6, z: 13.6 });
  const { panel, bar } = zone;
  tiledRoof(zone, { width: 6.79, depth: 3.03, eave: 3.60, rise: 0.918,
    endInset: 0.65, lift: 0.273, pairs: 29, courses: 7 }, randomFrom(seed));
  panel('stone', [0, 0.030, 0], [5.21, 0.118, 2.1]);
  for (const side of [-1, 1]) {
    for (const z of [-0.74, 0.72]) column(zone, side * 2.35, z, 0.08, 3.27, 0.19);
    panel('wall', [side * 2.74, 1.47, 0.0], [0.81, 2.85, 0.39]);
    panel('stone', [side * 2.73, 0.18, 0], [0.85, 0.37, 0.63]);
    panel('timber', [side * 2.35, 3.14, 0], [0.25, 0.22, 2.03]);
    bar('timber', [side * 2.35, 2.65, 0.72], [side * 1.89, 3.06, 0.72], 0.13, 0.17);
    bar('timber', [side * 2.35, 2.65, -0.74], [side * 1.89, 3.06, -0.74], 0.13, 0.17);
  }
  for (const z of [-0.74, 0.72]) {
    panel('timber', [0, 3.20, z], [5.5, 0.28, 0.26]);
    panel('lacquer', [0, 3.33, z], [4.91, 0.08, 0.20]);
  }
  lantern(zone, 1.81, 3.09, -0.41, 0.54);
  const colliders = [];
  for (const x of [1.25, 5.95]) for (const z of [12.86, 14.32]) {
    colliders.push({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.24, maxZ: z + 0.24 });
  }
  colliders.push(
    { minX: 0.45, maxX: 1.25, minZ: 13.39, maxZ: 13.81 },
    { minX: 5.94, maxX: 6.75, minZ: 13.39, maxZ: 13.81 },
  );
  return {
    group: zone.finish(), colliders,
    floorPatches: [{ minX: 1.00, maxX: 6.2, minZ: 12.55, maxZ: 14.65, y: 0.089 }],
    shadowVolumes: [{ minX: 0.36, maxX: 6.84, minY: 3.43, maxY: 3.74, minZ: 12.14, maxZ: 15.06, strength: 0.89 }],
  };
}

export function createTempleArchitecture(materials, seed) {
  const group = new Group();
  group.name = '寺庙木构';
  const buildings = [hall(materials, seed + 1), coveredWalk(materials, seed + 2), southGate(materials, seed + 3)];
  group.add(...buildings.map((part) => part.group));
  return {
    group,
    colliders: buildings.flatMap((part) => part.colliders),
    floorPatches: buildings.flatMap((part) => part.floorPatches),
    shadowVolumes: buildings.flatMap((part) => part.shadowVolumes),
  };
}
