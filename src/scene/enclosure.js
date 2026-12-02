import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';

const westX = -14.45;
const eastX = 12.60;
const northZ = -14.12;
const southZ = 13.60;
const forestOpening = [3.78, 7.05];
const thickness = 0.28;

function quad(buffer, a, b, c, d) {
  buffer.push(...a, ...b, ...c, ...a, ...c, ...d);
}

function wallFrame(start, end, height, lift) {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const tx = (end[0] - start[0]) / length;
  const tz = (end[1] - start[1]) / length;
  const crown = (s) => height + lift * (Math.max(0, 1 - s / 1.2) ** 2 + Math.max(0, 1 - (length - s) / 1.2) ** 2);
  const point = (s, y, across) => [start[0] + tx * s - tz * across, y, start[1] + tz * s + tx * across];
  return { length, crown, point };
}

function roofStrip(tiles, { length, point, crown }) {
  const count = Math.max(2, Math.ceil(length / 0.215));
  const span = length / count;
  const courses = [-0.42, -0.31, -0.17, 0, 0.17, 0.31, 0.42];
  const roofHeight = (s, across, rib) => crown(s) + 0.072
    + 0.173 * (1 - Math.abs(across) / 0.42) ** 1.25 + rib;
  for (let column = 0; column < count; column++) {
    const s0 = column * span;
    const lines = [s0, s0 + span * 0.34, s0 + span * 0.64, s0 + span];
    const relief = [0.039, 0.008, 0.014, 0.039];
    for (let band = 0; band + 1 < lines.length; band++) {
      const a = lines[band];
      const b = lines[band + 1];
      for (let i = 0; i + 1 < courses.length; i++) {
        const d0 = courses[i];
        const d1 = courses[i + 1];
        quad(tiles,
          point(a, roofHeight(a, d0, relief[band]), d0),
          point(a, roofHeight(a, d1, relief[band]), d1),
          point(b, roofHeight(b, d1, relief[band + 1]), d1),
          point(b, roofHeight(b, d0, relief[band + 1]), d0));
      }
    }
  }
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < count; i++) {
      const a = i * span;
      const b = a + span;
      const edge = 0.42 * side;
      const inset = 0.20 * side;
      const roofLip = [point(a, crown(a) + 0.10, edge), point(b, crown(b) + 0.10, edge)];
      const soffit = [point(a, crown(a) - 0.037, inset), point(b, crown(b) - 0.037, inset)];
      if (side > 0) quad(tiles, roofLip[0], soffit[0], soffit[1], roofLip[1]);
      else quad(tiles, roofLip[1], soffit[1], soffit[0], roofLip[0]);
    }
  }
}

function plankWall(batch, start, end, height, lift) {
  const frame = wallFrame(start, end, height, lift);
  const { length, point, crown } = frame;
  const half = thickness / 2;
  const count = Math.ceil(length / 0.52);
  const span = length / count;
  for (let i = 0; i < count; i++) {
    const s0 = i * span;
    const s1 = s0 + span;
    quad(batch.wall, point(s0, 0.22, half), point(s1, 0.22, half),
      point(s1, crown(s1), half), point(s0, crown(s0), half));
    quad(batch.wall, point(s1, 0.22, -half), point(s0, 0.22, -half),
      point(s0, crown(s0), -half), point(s1, crown(s1), -half));
    const plinth = half + 0.034;
    const lip = 0.241 + Math.sin((s0 + 0.15) * 17.2) * 0.006;
    quad(batch.stone, point(s0, -0.01, plinth), point(s1 - 0.008, -0.01, plinth),
      point(s1 - 0.008, lip, plinth), point(s0, lip, plinth));
    quad(batch.stone, point(s1 - 0.008, -0.01, -plinth), point(s0, -0.01, -plinth),
      point(s0, lip, -plinth), point(s1 - 0.008, lip, -plinth));
    quad(batch.stone, point(s0, lip, half), point(s0, lip, plinth), point(s1, lip, plinth), point(s1, lip, half));
    quad(batch.stone, point(s0, lip, -plinth), point(s0, lip, -half), point(s1, lip, -half), point(s1, lip, -plinth));
  }
  quad(batch.wall, point(0, -0.01, -half), point(0, -0.01, half), point(0, crown(0), half), point(0, crown(0), -half));
  quad(batch.wall, point(length, -0.01, half), point(length, -0.01, -half),
    point(length, crown(length), -half), point(length, crown(length), half));
  roofStrip(batch.tile, frame);
}

function archOverPassage(batch, start, end) {
  const frame = wallFrame(start, end, 3.27, 0);
  const { length, point, crown } = frame;
  const half = thickness / 2;
  const curve = (s) => 1.22 + Math.sqrt(Math.max(0, 1 - (2 * s / length - 1) ** 2)) * 1.63;
  const sections = 32;
  for (let i = 0; i < sections; i++) {
    const s0 = (1 - Math.cos(i / sections * Math.PI)) * length / 2;
    const s1 = (1 - Math.cos((i + 1) / sections * Math.PI)) * length / 2;
    const low0 = curve(s0);
    const low1 = curve(s1);
    quad(batch.wall, point(s0, low0, half), point(s1, low1, half), point(s1, crown(s1), half), point(s0, crown(s0), half));
    quad(batch.wall, point(s1, low1, -half), point(s0, low0, -half), point(s0, crown(s0), -half), point(s1, crown(s1), -half));
    quad(batch.stone, point(s0, low0, -half), point(s1, low1, -half), point(s1, low1, half), point(s0, low0, half));
    const rim = half + 0.019;
    const width = 0.118;
    quad(batch.stone, point(s0, low0, rim), point(s1, low1, rim), point(s1, low1 + width, rim), point(s0, low0 + width, rim));
    quad(batch.stone, point(s1, low1, -rim), point(s0, low0, -rim), point(s0, low0 + width, -rim), point(s1, low1 + width, -rim));
  }
  roofStrip(batch.tile, frame);
}

function batchedSection(parent, name, materials, build) {
  const section = new Group();
  section.name = name;
  const buffers = { stone: [], wall: [], tile: [] };
  build(buffers);
  for (const [kind, positions] of Object.entries(buffers)) {
    if (positions.length === 0) continue;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, materials[kind]);
    mesh.name = `${name} · ${kind}`;
    section.add(mesh);
  }
  parent.add(section);
}

export function createEnclosure(materials) {
  const group = new Group();
  group.name = '粉墙、青瓦与西侧林径拱口';
  const colliders = [];
  const shadowVolumes = [];
  function segment(batch, start, end, height, lift = 0, shade = 1.9) {
    plankWall(batch, start, end, height, lift);
    const margin = thickness / 2 + 0.03;
    const bounds = {
      minX: Math.min(start[0], end[0]) - margin, maxX: Math.max(start[0], end[0]) + margin,
      minZ: Math.min(start[1], end[1]) - margin, maxZ: Math.max(start[1], end[1]) + margin,
    };
    colliders.push(bounds);
    shadowVolumes.push({ ...bounds, minY: 0, maxY: height + 0.08, strength: shade });
  }

  batchedSection(group, '南侧入口粉墙', materials, (batch) => {
    segment(batch, [westX, southZ], [1.06, southZ], 2.85, 0.08);
    segment(batch, [6.14, southZ], [eastX, southZ], 2.85, 0.08);
  });
  batchedSection(group, '西侧林径与拱口', materials, (batch) => {
    segment(batch, [westX, northZ], [westX, forestOpening[0]], 3.27);
    archOverPassage(batch, [westX, forestOpening[0]], [westX, forestOpening[1]]);
    segment(batch, [westX, forestOpening[1]], [westX, southZ], 3.27);
  });
  batchedSection(group, '主殿背墙', materials, (batch) => {
    segment(batch, [westX, northZ], [eastX, northZ], 3.18, 0.10);
  });
  batchedSection(group, '东廊两端院墙', materials, (batch) => {
    segment(batch, [eastX, northZ], [eastX, -4.69], 3.10, 0.05);
    segment(batch, [eastX, 7.28], [eastX, southZ], 3.10, 0.05);
    segment(batch, [12.18, -4.87], [eastX, -4.87], 2.72, 0, 1.2);
    segment(batch, [12.18, 7.36], [eastX, 7.36], 2.72, 0, 1.2);
  });
  batchedSection(group, '树影粉墙', materials, (batch) => {
    segment(batch, [7.86, -6.80], [eastX, -6.80], 3.12, 0.20, 1.25);
  });
  return { group, colliders, shadowVolumes };
}
