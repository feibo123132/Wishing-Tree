import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedMesh, Mesh, Object3D, Quaternion, Vector3,
} from 'three';
import { foliageWash, randomFrom } from '../palette.js';
import { lakeMetric, terrainHeight, trailDistance, WATER_LEVEL } from './world-layout.js';

const TAU = Math.PI * 2;
const normalAxis = new Vector3(0, 0, 1);
const pine = '苍松';
const willow = '垂柳';
const blossoms = '花树';
const evergreen = '常绿';
export const cedar = '杉木';
const habitats = [
  {
    name: '松径 · 林口', center: [7, 43],
    trees: [[pine, 1.2, 46.4, 8.3], [pine, 11.7, 42.2, 7.2], [evergreen, 6.3, 49.3, 7.4],
      [evergreen, 14.2, 47.8, 8.6], [blossoms, 1.0, 41, 5.7], [evergreen, -5.1, 46.2, 6.7],
      [pine, 16.0, 37.9, 8.15], [pine, -4.8, 37.4, 8.9],
      [evergreen, 8.65, 41.45, 7.8]],
    drifts: [[0.9, 45.5, 3.2, 3.4], [11.4, 44.0, 3.8, 3.5], [2, 40.4, 3.2, 4.0]],
    rocks: [[3.1, 44.8, 1.6, 1.05, 1.2], [11.3, 40.0, 1.8, 1.2, 1.10], [3.5, 39.5, 1.28, 0.54, 1.0]],
  },
  {
    name: '斜径 · 见寺', center: [2, 28],
    trees: [[pine, -3.35, 30.2, 9.8], [evergreen, 9.0, 29.4, 7.95], [blossoms, -2.1, 25.2, 5.75],
      [pine, 9.0, 22.4, 8.1], [evergreen, -5.5, 20.2, 7.1], [blossoms, 7.8, 19.0, 5.4]],
    drifts: [[-1.65, 31.6, 2.7, 4.8], [9.3, 26.5, 2.7, 4.4], [-1.0, 22.4, 2.5, 3.2]],
    rocks: [[-2.6, 29.2, 1.92, 1.54, 1.35], [8.5, 26.2, 1.6, 0.90, 1.18], [-5.7, 21.1, 1.16, .82, 1.18]],
  },
  {
    name: '花岸 · 石间', center: [-18, 25],
    trees: [[blossoms, -20.8, 26.0, 5.7], [blossoms, -17.1, 23.4, 6.55], [pine, -11.78, 22.2, 8.3],
      [evergreen, -14.1, 31.3, 8.25], [blossoms, -24.0, 32.1, 5.25], [evergreen, -7.4, 27.9, 6.45]],
    drifts: [[-18.1, 26.5, 3.5, 1.8], [-22.5, 27.1, 3.5, 1.6], [-14.2, 22.25, 2.3, 2.9],
      [-20.5, 23.25, 1.5, 1.4], [-13.3, 28.9, 3.0, 2.7]],
    rocks: [[-21.7, 24.72, 1.50, 0.84, 1.15], [-17.8, 25.2, 1.15, 0.94, 0.9],
      [-22.92, 27.0, .94, 0.42, 0.90], [-24.8, 25.5, 1.30, .62, .83], [-11.25, 23.1, 1.64, .70, .89]],
  },
  {
    name: '柳阴 · 南汀', center: [-34, 26],
    trees: [[willow, -34.0, 24.45, 8.5], [evergreen, -38.5, 26.05, 8.45], [blossoms, -29.9, 29.7, 5.35],
      [pine, -33.55, 32.0, 7.8], [evergreen, -41.2, 21.35, 6.75]],
    drifts: [[-33.2, 26.4, 2.3, 2.3], [-37.5, 23.5, 2.6, 2.35], [-29.0, 27.0, 2.3, 1.7],
      [-35.8, 21.6, 1.5, 1.5]],
    rocks: [[-34.9, 23.18, 1.96, 0.85, 1.08], [-32.1, 24.6, 1.34, 0.68, 1.08],
      [-36.2, 21.9, 1.7, 0.66, 1.12], [-30.6, 26.21, .94, .47, .81], [-37.2, 25.0, 1.5, .88, 1.3]],
  },
  {
    name: '柳阴 · 西岸', center: [-39, 10],
    trees: [[willow, -36.2, 8.0, 7.3], [pine, -41.25, 12.0, 8.2], [blossoms, -36.55, 16.5, 5.55],
      [evergreen, -42.0, 5.9, 7.5], [evergreen, -41.2, 18.85, 6.7]],
    drifts: [[-38.4, 8.2, 2.0, 3.2], [-38.5, 13.8, 2.45, 2.4], [-39.1, 19.25, 2.35, 2.65]],
    rocks: [[-36.65, 5.88, 1.35, .74, 1.05], [-37.65, 11.5, 1.36, .65, 1.25],
      [-36.86, 14.4, 1.27, 0.73, .94], [-40.38, 8.4, 1.42, .96, 1.33], [-37.9, 19.1, .99, .47, .79]],
  },
  {
    name: '山寺 · 北汀', center: [-24, 1],
    trees: [[pine, -25.8, -1.95, 8.2], [evergreen, -20.5, -1.85, 6.5], [pine, -31.5, -2.45, 8.0],
      [blossoms, -29.7, 1.7, 5.65], [evergreen, -35.4, 0.00, 7.1],
      [blossoms, -16.0, 1.2, 5.2], [evergreen, -19.95, -6.4, 8.2]],
    drifts: [[-23, 1.6, 2.7, 1.9], [-28.6, 1.2, 2.4, 1.7], [-17.0, 3.3, 2.0, 2.05],
      [-31.5, 1.9, 2.5, 1.8]],
    rocks: [[-22.9, 3.22, 1.5, .82, .96], [-26.5, 1.38, 1.8, .87, .99], [-29.26, 2.8, 1.52, 1.01, .88],
      [-18.23, 5.35, .99, .72, 1.0], [-17.85, .55, 1.22, 1.34, 1.30]],
  },
  {
    name: '山寺 · 回望', center: [-12, -10],
    trees: [[pine, -17.9, -7.55, 8.3], [evergreen, -16.7, -12.25, 9.25], [evergreen, -10.4, -17.9, 7.4],
      [pine, 4.35, -17.7, 8.45], [blossoms, 10.6, -16.68, 6.5], [evergreen, 15.8, -10.2, 8.6]],
    drifts: [[-18.8, -8.25, 3.4, 3.5], [-15.9, -15.22, 2.3, 2.6], [14.9, -7.4, 3.2, 4.4]],
    rocks: [[-18.3, -7.2, 1.68, .89, 1.14], [-17.15, -11.4, 1.44, .90, 1.35],
      [14.6, -5.2, 1.82, 1.11, 1.35]],
  },
];

function makeWood() {
  const positions = [];
  const uvs = [];
  const winds = [];
  const indices = [];

  function curve(points, start, end, anchor, windStart, windEnd, sides = 6, sections = 7) {
    const line = new CatmullRomCurve3(points);
    const frames = line.computeFrenetFrames(sections, false);
    const length = line.getLength();
    const offset = positions.length / 3;
    const point = new Vector3();
    for (let row = 0; row <= sections; row++) {
      const t = row / sections;
      const r = end + (start - end) * (1 - t) ** 1.16;
      const center = line.getPointAt(t);
      for (let column = 0; column <= sides; column++) {
        const u = column / sides;
        const angle = u * TAU;
        const flute = r * (1 + (0.09 * Math.sin(angle * 3 + t * 4) + 0.055 * Math.cos(angle * 5 - t * 7)));
        point.copy(center).addScaledVector(frames.normals[row], Math.cos(angle) * flute);
        point.addScaledVector(frames.binormals[row], Math.sin(angle) * flute * 0.92);
        positions.push(point.x, point.y, point.z);
        uvs.push(u, t * length);
        winds.push(...anchor, windStart + (windEnd - windStart) * t * t);
        if (row === sections || column === sides) continue;
        const vertex = offset + row * (sides + 1) + column;
        const next = vertex + sides + 1;
        indices.push(vertex, vertex + 1, next, next, vertex + 1, next + 1);
      }
    }
    return line;
  }

  function mesh(material) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('aWind', new Float32BufferAttribute(winds, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 0.28;
    const result = new Mesh(geometry, material);
    result.name = '山林枝干';
    return result;
  }

  return { curve, mesh };
}

function point(x, ground, z, dx, y, dz) { return new Vector3(x + dx, ground + y, z + dz); }

function addMark(marks, random, x, y, z, size, aspect, tone, anchor, weight, narrow = false) {
  marks.push({ x, y, z, size, aspect, tone, anchor, weight, narrow, phase: random(), angle: random() * TAU,
    tilt: random(), yaw: random() * TAU });
}

function dabCloud(marks, random, center, spread, n, species, anchor, weight, skew = 0) {
  const flowering = species === blossoms;
  const needle = species === pine || species === cedar;
  const count = flowering ? Math.ceil(n * 1.25) : n;
  for (let i = 0; i < count; i++) {
    const a = random() * TAU;
    const r = Math.sqrt(random());
    const y = random() - 0.52;
    const skirt = (0.85 + 0.18 * Math.cos(a * 3 + skew) + 0.12 * Math.sin(a * 5)) * Math.sqrt(1 - y * y);
    const dx = Math.cos(a) * r * spread[0] * skirt;
    const dz = Math.sin(a) * r * spread[2] * skirt;
    const litSide = Math.max(0, Math.min(1, 0.47 - dx / spread[0] * .37 + y * .6 + dz / spread[2] * .16));
    const bloom = flowering && random() < .58 + .21 * Math.sin(a * 2.5 + skew) ** 2;
    const dew = random();
    const tone = bloom ? [0.56 + dew * .43, .48 + litSide * .39, .64 + random() * .36]
      : [needle ? .13 + dew * .48 : .12 + dew * .77,
        (needle ? .28 : .38) + litSide * .39 + random() * .14,
        dew > .91 ? .78 + random() * .18 : random() * .65];
    const size = ((needle ? .16 : .15) + random() ** .85 * (species === evergreen ? .38 : .27))
      * (flowering ? .62 + dew * .14 : species === evergreen ? .78 : .85);
    addMark(marks, random, center.x + dx, center.y + y * spread[1], center.z + dz, size,
      needle ? .30 + random() * .45 : .68 + random() * .36, tone, anchor, weight, needle);
  }
}

function ramifiedTree(wood, marks, random, x, base, z, height, species) {
  const isPine = species === pine;
  const isBlossom = species === blossoms;
  const isCedar = species === cedar;
  const radius = height * (isCedar ? .034 : isBlossom ? .037 : .052);
  const lean = (random() - .5) * height * (isCedar ? .085 : isPine ? .35 : .25);
  const zLean = (random() - .50) * height * (isCedar ? .075 : .27);
  const anchor = [x + lean * .65, base + height * .73, z + zLean * .65];
  const local = (dx, dy, dz) => point(x, base, z, dx, dy, dz);
  const trunk = wood.curve([
    local(0, -.10, 0), local(-lean * .28, height * .24, zLean * .10),
    local(lean * .12, height * .47, zLean * .61), local(lean * .80, height * .73, zLean * .77),
    local(lean, height * .94, zLean),
  ], radius, radius * .055, anchor, 0, .44, 9, 15);
  const phase = random() * TAU;
  if (species === evergreen && x > 8 && x < 9.3 && z > 40 && z < 45) {
    // Lower boughs interrupt the initial sightline without obstructing walking.
    for (let i = 0; i < 6; i++) {
      const shoulder = trunk.getPointAt(.16 + i * .068);
      const turn = phase + 2.4 * i;
      const tip = shoulder.clone().add(new Vector3(Math.cos(turn) * 1.32, .18, Math.sin(turn) * 1.13));
      wood.curve([shoulder, shoulder.clone().lerp(tip,.55).add(new Vector3(0,.06,0)), tip],
        radius * .38, .019, anchor, .10 + i * .025, .51, 6, 7);
      dabCloud(marks, random, tip, [1.38, .97, .97], 94, evergreen, anchor, .55, turn);
    }
  }
  const branches = isCedar ? 9 : isPine ? 7 : 5;
  for (let i = 0; i < branches; i++) {
    const angle = i * 2.39996 + phase + random() * .33;
    const t = (isCedar ? .49 : .32) + (i + random() * .34) / branches * (isCedar ? .44 : .49);
    const root = trunk.getPointAt(t);
    const length = height * (isCedar ? .205 : isPine ? .39 : .28) * (1 - i * (isCedar ? .082 : .057)) * (.79 + random() * .37);
    const dx = Math.cos(angle) * length;
    const dz = Math.sin(angle) * length;
    const elbow = root.clone().add(new Vector3(dx * .46, height * .045, dz * .40));
    const tip = root.clone().add(new Vector3(dx, height * (.075 + random() * .11), dz));
    wood.curve([root, elbow, tip], radius * (.45 - i * .04), .017, anchor, t * .31, .58, 6, 7);
    for (let fork = 0; fork < (isPine || isCedar ? 2 : 3); fork++) {
      const sign = fork % 2 ? 1 : -1;
      const shoulder = elbow.clone().lerp(tip, (fork + 1) * .23);
      const spur = shoulder.clone().add(new Vector3(dx * .31 + dz * sign * .25,
        height * (.065 + random() * .080), dz * .31 - dx * sign * .25));
      wood.curve([shoulder, shoulder.clone().lerp(spur, .54).add(new Vector3(0, .10, 0)), spur],
        radius * .16, .009, anchor, .34, .65, 4, 4);
      const breadth = height * (isCedar ? .111 : isPine ? .15 : .126) * (.79 + random() * .43);
      dabCloud(marks, random, spur, [breadth * 1.25, breadth * (isPine ? .56 : 1.46), breadth],
        isPine ? 30 : 38, species, anchor, .69, angle);
    }
    const breadth = height * (isCedar ? .115 : isPine ? .14 : .13);
    dabCloud(marks, random, tip, [breadth * 1.26, breadth * (isPine ? .57 : 1.5), breadth],
      isPine ? 39 : 44, species, anchor, .70, angle * .5);
  }
  const crown = trunk.getPointAt(.96).add(new Vector3(0, .3, 0));
  const crownRadius = height * (isCedar ? .093 : isPine ? .183 : .15);
  dabCloud(marks, random, crown, [crownRadius, crownRadius * (isPine ? .69 : 1.52), crownRadius * .84],
    isPine ? 72 : 118, species, anchor, .74, phase);
}

function weepingTree(wood, marks, random, x, base, z, height) {
  const inward = new Vector3(-26 - x, 0, 13.8 - z).normalize();
  const lean = inward.clone().multiplyScalar(height * .22);
  const anchor = [x + lean.x, base + height * .70, z + lean.z];
  const local = (dx, dy, dz) => point(x, base, z, dx, dy, dz);
  const trunk = wood.curve([
    local(0, -.15, 0), local(-lean.x * .20, height * .24, -lean.z * .20),
    local(lean.x * .58, height * .51, lean.z * .61), local(lean.x * .71, height * .70, lean.z * .89),
    local(lean.x * .82, height * .89, lean.z * .89),
  ], height * .057, .045, anchor, 0, .42, 10, 17);
  const phase = Math.atan2(inward.z, inward.x) - .62;
  for (let branch = 0; branch < 7; branch++) {
    const angle = phase + branch * 2.39996;
    const extent = height * (.34 + random() * .17) * (branch < 3 ? 1.12 : .82);
    const dx = Math.cos(angle) * extent;
    const dz = Math.sin(angle) * extent;
    const root = trunk.getPointAt(.44 + branch * .060);
    const elbow = root.clone().add(new Vector3(dx * .50 + lean.x * .14, height * .23, dz * .5 + lean.z * .12));
    const tip = elbow.clone().add(new Vector3(dx * .56, height * (.065 + random() * .05), dz * .52));
    const bow = wood.curve([root, elbow, tip], height * (.039 - branch * .0033), .014, anchor, .16, .65, 6, 10);
    const wr = height * .139;
    dabCloud(marks, random, elbow, [wr * 1.20, wr, wr], 62, evergreen, anchor, .65, angle);
    dabCloud(marks, random, tip, [wr, wr, wr], 56, evergreen, anchor, .74, angle);
    for (let droop = 0; droop < 5; droop++) {
      const origin = bow.getPointAt(.53 + droop * .105);
      const side = droop % 2 === 0 ? 1 : -1;
      const fall = height * (.38 + random() * .30) * (droop % 3 === 0 ? .78 : 1);
      const out = new Vector3(dx * (.13 + random() * .10) + dz * side * .10, 0, dz * .15 - dx * side * .10);
      const elbow = origin.clone().addScaledVector(out, .74).add(new Vector3(0, -fall * .21, 0));
      const end = origin.clone().add(out).add(new Vector3(0, -fall, 0));
      end.y = Math.max(end.y, terrainHeight(end.x, end.z) + .46, WATER_LEVEL + .63);
      const strand = wood.curve([origin, elbow, end.clone().lerp(elbow, .43), end],
        .018, .004, anchor, .45, 1.18, 4, 9);
      for (let node = 1; node <= 19; node++) {
        const depth = node / 20;
        const leaf = strand.getPointAt(depth);
        for (let leaflet = 0; leaflet < 3; leaflet++) {
          const side = leaflet % 2 ? 1 : -1;
          const spread = .09 + random() * .15;
          const tone = [.41 + random() * .46, .51 + random() * .40, random() > .79 ? .83 + random() * .17 : .49];
          addMark(marks, random, leaf.x + side * spread * Math.cos(angle + leaflet),
            leaf.y + (random() - .5) * .36, leaf.z + spread * Math.sin(angle + leaflet),
            .19 + random() * .24, .19 + random() * .22, tone, anchor, .62 + depth * .61, true);
        }
      }
    }
  }
}

function shape(stroke, simple = false) {
  const outlines = simple ? [[[-.50,-.15],[-.14,-.40],[.49,.11],[.03,.39]]]
    : stroke ? [[[-.49,-.03],[-.28,-.33],[.26,-.28],[.49,.04],[.23,.22],[-.34,.28]]]
      : [
        [[-.49,-.09],[-.31,-.34],[.06,-.41],[.33,-.19],[.25,.13],[-.01,.27],[-.35,.22]],
        [[.03,.34],[.27,.17],[.51,.15],[.48,.35],[.24,.46]],
      ];
  const vertices = [];
  const uvs = [];
  const faces = [];
  for (const outline of outlines) {
    const start = vertices.length / 3;
    for (let i = 0; i < outline.length; i++) {
      const [x, y] = outline[i];
      vertices.push(x, y, Math.sin((start + i) * 2.1) * .035);
      uvs.push(x + .5, y + .5);
      if (i > 1) faces.push(start, start + i - 1, start + i);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function paintBatch(material, geometry, marks, scale) {
  if (marks.length === 0) return null;
  geometry = geometry.clone();
  const mesh = new InstancedMesh(geometry, material, marks.length);
  const tones = new Float32Array(marks.length * 3);
  const phases = new Float32Array(marks.length);
  const winds = new Float32Array(marks.length * 4);
  const pose = new Object3D();
  const normal = new Vector3();
  const rotation = new Quaternion();
  marks.forEach((mark, i) => {
    pose.position.set(mark.x, mark.y, mark.z);
    normal.set(Math.cos(mark.yaw), mark.narrow ? mark.tilt * 1.10 : .20 + mark.tilt * 1.85, Math.sin(mark.yaw)).normalize();
    pose.quaternion.setFromUnitVectors(normalAxis, normal);
    rotation.setFromAxisAngle(normalAxis, mark.angle);
    pose.quaternion.multiply(rotation);
    pose.scale.set(mark.size * scale, mark.size * mark.aspect * scale, mark.size * scale);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    const [pigment, exposure, fleck] = mark.tone;
    const wash = foliageWash(mark.x, mark.y, mark.z);
    tones.set([pigment * .83 + wash * .18, exposure + (wash - .41) * .25, fleck], i * 3);
    phases[i] = mark.phase;
    winds.set([...mark.anchor, mark.weight], i * 4);
  });
  geometry.setAttribute('aTone', new InstancedBufferAttribute(tones, 3));
  geometry.setAttribute('aMark', new InstancedBufferAttribute(phases, 1));
  geometry.setAttribute('aWind', new InstancedBufferAttribute(winds, 4));
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += .28;
  return mesh;
}

function bed(marks, random, x0, z0, rx, rz, count, heightAt, trailAt, lakeAt) {
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const radius = Math.sqrt(random());
    const x = x0 + Math.cos(angle) * radius * rx;
    const z = z0 + Math.sin(angle) * radius * rz;
    if (lakeAt(x, z) < 1.01 || trailAt(x, z) < 1.34) continue;
    const ground = heightAt(x, z);
    const anchor = [x, ground, z];
    const height = .20 + random() * .36;
    const fern = random() < .62;
    for (let frond = 0; frond < (fern ? 4 : 3); frond++) {
      const direction = angle + TAU * frond / 4 + random() * .60;
      for (let leaf = 1; leaf <= (fern ? 5 : 2); leaf++) {
        const depth = leaf / 6;
        const rx = Math.cos(direction) * depth * height * 1.72;
        const rz = Math.sin(direction) * depth * height * 1.72;
        const y = ground + Math.sin(depth * 1.52) * height;
        const leafTone = [.24 + random() * .53, .47 + random() * .39, random() > .94 ? .81 : .25];
        addMark(marks, random, x + rx, y, z + rz, .11 + random() * .10, .36, leafTone, anchor, depth * .76, true);
      }
    }
    if (!fern) {
      for (let petals = 0; petals < 5; petals++) {
        const seed = random();
        addMark(marks, random, x + Math.cos(petals * 1.2566) * .055, ground + height * .80 + random() * .03,
          z + Math.sin(petals * 1.2566) * .055, .10 + seed * .07, .72,
          [.86 + seed * .14, .65 + seed * .31, .80 + random() * .20], anchor, .81);
      }
    }
  }
}

function stoneBatches(unit, rocks, random, materials, colliders, group, heightAt, trailAt, lakeAt) {
  const vertices = [], normals = [], moss = [];
  const source = unit.getAttribute('position');
  const a = new Vector3(), b = new Vector3(), cVec = new Vector3();
  const faceNormal = new Vector3(), softened = new Vector3();
  for (const [x, z, rx, ry, rz] of rocks) {
    if (trailAt(x, z) < Math.max(rx, rz) * .74 + .84) continue;
    const base = heightAt(x, z);
    const center = base + ry * .42;
    const angle = random() * TAU;
    const grain = random() * 36;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const positions = [];
    for (let i = 0; i < source.count; i++) {
      const px = source.getX(i);
      const py = source.getY(i);
      const pz = source.getZ(i);
      const ragged = .90 + .113 * Math.sin(px * 4.1 + pz * 4.5 + grain) + .072 * Math.cos(py * 4.3 - pz * 3.1);
      const dx = (px * rx + py * ry * .20) * ragged;
      const dz = pz * rz * ragged;
      positions.push([x + dx * c + dz * s, center + Math.max(-.54, py) * ry * ragged, z - dx * s + dz * c]);
    }
    for (let i = 0; i < positions.length; i += 3) {
      const face = positions.slice(i, i + 3);
      a.fromArray(face[0]); b.fromArray(face[1]); cVec.fromArray(face[2]);
      faceNormal.crossVectors(b.sub(a), cVec.sub(a)).normalize();
      for (const [px, py, pz] of face) {
        softened.set((px - x) / (rx * rx), (py - center) / (ry * ry), (pz - z) / (rz * rz))
          .normalize().lerp(faceNormal, .27).normalize();
        vertices.push(px, py, pz);
        normals.push(softened.x, softened.y, softened.z);
        const mottling = Math.sin(px * 2.7 + pz * 2.3 + grain) * .17;
        moss.push(.34 + ((py - center) / ry) * .49 + mottling);
      }
    }
    if (lakeAt(x, z) > .99) colliders.push({
      minX: x - rx * .73, maxX: x + rx * .73, minZ: z - rz * .73, maxZ: z + rz * .73,
    });
  }
  if (!vertices.length) return;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('aStoneMoss', new Float32BufferAttribute(moss, 1));
  const mesh = new Mesh(geometry, materials.landBoulder);
  mesh.name = '墨青山石与石上湿苔';
  group.add(mesh);
}

function petals(material, geometry, wind, points, random) {
  const rest = points.flatMap(([x, y, z]) => Array.from({ length: 6 }, () => ({
    anchor: new Vector3(x + (random() - .5) * 4.9, y - random() * 1.4, z + (random() - .5) * 3.7),
    offset: random(), spin: (random() - .5) * 2.2, size: .06 + random() * .05,
  })));
  const marks = rest.map(({ anchor: p, size }) => ({
    x: p.x, y: p.y, z: p.z, size, aspect: .68, tone: [.95, .88, 1], anchor: p.toArray(), weight: .2, narrow: false,
    phase: random(), angle: random() * TAU, tilt: random(), yaw: random() * TAU,
  }));
  const mesh = paintBatch(material, geometry, marks, 1);
  mesh.name = '微风落瓣';
  mesh.boundingSphere.radius += 7;
  const pose = new Object3D();
  const breeze = new Vector3();
  let prior = -1;

  function update(cameraPosition, time) {
    mesh.visible = rest.some(({ anchor }) => cameraPosition.distanceToSquared(anchor) < 22 ** 2);
    if (!mesh.visible || time === prior) return;
    prior = time;
    for (let i = 0; i < mesh.count; i++) {
      const { anchor, offset, spin, size } = rest[i];
      const fall = ((time * (.049 + i % 3 * .006)) + offset) % 1;
      wind.sample(anchor, time, 1.25, breeze);
      pose.position.copy(anchor).add(breeze);
      pose.position.x += .59 * Math.sin(fall * TAU + offset * 8) + fall * .58;
      pose.position.y -= fall * 4.1;
      pose.position.z += .34 * Math.cos(fall * TAU);
      pose.rotation.set(time * spin + i, fall * 7.2, time * spin * .63);
      const fade = Math.max(.001, Math.min(1, fall * 15, (1 - fall) * 10));
      pose.scale.set(size, size * .68, size).multiplyScalar(fade);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, update, setDensity(factor) { mesh.count = Math.ceil(rest.length * factor); prior = -1; } };
}

export function createWildGrove(materials, seed, wind, {
  zones = habitats, heightAt = terrainHeight, trailAt = trailDistance, lakeAt = lakeMetric, petalSources,
} = {}) {
  const group = new Group();
  group.name = '外围山林与花木';
  const colliders = [];
  const shadowLeaves = [];
  const chunks = [];
  const broad = shape(false);
  const narrow = shape(true);
  const distantCard = shape(false, true);
  const rockUnit = new IcosahedronGeometry(1, 2);
  const blossomsAt = [];
  let trees = 0;

  for (const [index, habitat] of zones.entries()) {
    const random = randomFrom(seed ^ (0x711c62a + index * 143577));
    const chunk = new Group();
    chunk.name = habitat.name;
    group.add(chunk);
    const wood = makeWood();
    const marks = [];
    for (const [species, x, z, height] of habitat.trees) {
      if (lakeAt(x, z) < .995 || trailAt(x, z) < 1.23) continue;
      const ground = heightAt(x, z);
      const firstMark = marks.length;
      if (species === willow) weepingTree(wood, marks, random, x, ground, z, height);
      else ramifiedTree(wood, marks, random, x, ground, z, height, species);
      const radius = Math.max(.23, height * (species === cedar ? .036 : .051));
      colliders.push({ minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius });
      for (let i = firstMark; i < marks.length; i += 22) {
        const mark = marks[i];
        shadowLeaves.push({ x: mark.x, y: mark.y, z: mark.z, r: mark.size * 1.25 });
      }
      if (species === blossoms && (index === 2 && x < -20 || index === 1 && x < 0)) {
        blossomsAt.push([x, ground + height * .86, z]);
      }
      trees++;
    }
    chunk.add(wood.mesh(materials.landscapeBark));
    stoneBatches(rockUnit, habitat.rocks, random, materials, colliders, chunk, heightAt, trailAt, lakeAt);
    const canopyCount = marks.length;
    for (const [x, z, rx, rz] of habitat.drifts) bed(marks, random, x, z, rx, rz, 40, heightAt, trailAt, lakeAt);
    const near = new Group();
    near.name = '完整近景笔触';
    const far = new Group();
    far.name = '合并远景笔触';
    for (const [isNarrow, geometry] of [[false, broad], [true, narrow]]) {
      const details = paintBatch(materials.landscapeFoliage, geometry, marks.filter(mark => mark.narrow === isNarrow), 1);
      if (details) near.add(details);
    }
    const distanceMarks = marks.slice(0, canopyCount).filter((_, i) => i % 3 === 0);
    const simplified = paintBatch(materials.landscapeFoliage, distantCard, distanceMarks, 1.73);
    if (simplified) far.add(simplified);
    chunk.add(near, far);
    far.visible = false;
    chunks.push({ near, far, center: habitat.center, nearCount: marks.length, farCount: distanceMarks.length, detailed: true });
  }

  if (!blossomsAt.length) blossomsAt.push([-20.8, terrainHeight(-20.8, 26) + 4.1, 26]);
  const flutter = petals(materials.landscapeFoliage, broad, wind, petalSources ?? blossomsAt, randomFrom(seed + 117));
  group.add(flutter.mesh);
  let detailDistance = 26;

  function update(cameraPosition, time) {
    for (const chunk of chunks) {
      const [x, z] = chunk.center;
      const distance = Math.hypot(cameraPosition.x - x, cameraPosition.z - z);
      chunk.detailed = distance < (chunk.detailed ? detailDistance : detailDistance - 4);
      chunk.near.visible = chunk.detailed;
      chunk.far.visible = !chunk.detailed && distance < 92;
    }
    flutter.update(cameraPosition, time);
  }

  function info() {
    const near = chunks.filter(chunk => chunk.near.visible);
    const far = chunks.filter(chunk => chunk.far.visible);
    return { trees, chunks: chunks.length, nearChunks: near.length, farChunks: far.length,
      activeMarks: near.reduce((sum, chunk) => sum + chunk.nearCount, 0) + far.reduce((sum, chunk) => sum + chunk.farCount, 0),
      petals: flutter.mesh.count, detailDistance };
  }

  return { group, colliders, shadowLeaves, update, info,
    setQuality(profile) { detailDistance = profile.groveDistance; flutter.setDensity(profile.particles); } };
}
