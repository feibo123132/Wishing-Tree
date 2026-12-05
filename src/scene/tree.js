import * as THREE from 'three';
import { foliageWash } from '../palette.js';
import { fourthRibbonSpans, fourthTreeProfile } from './tree-v4.js';
import { designTreeProfile, trunkBend } from './tree-design.js';

const LIMBS = [
  {
    id: 'heart',
    points: [[-2.60, -.23, .67], [-2.87, .51, .70], [-2.98, 1.27, .68],
      [-2.65, 2.18, .61], [-2.76, 2.84, .57], [-3.17, 3.82, .36],
      [-3.77, 4.87, .12], [-3.59, 5.88, -.23], [-3.21, 6.90, -.56],
      [-3.28, 8.35, -.78], [-3.84, 9.58, -.87], [-3.57, 10.66, -.74], [-2.72, 11.54, -.31]],
    radii: [1.10, .99, .84, .68, .63, .60, .53, .46, .34, .27, .18, .105, .015],
    fan: 7, veil: true,
  },
  {
    id: 'prayer', parent: 0,
    points: [[-2.93, 3.28, .52], [-2.06, 3.67, .65], [-.83, 3.96, .91],
      [.55, 4.54, 1.44], [2.30, 4.87, 2.06], [4.30, 5.63, 2.30], [5.07, 5.52, 2.48]],
    radii: [.60, .48, .38, .32, .255, .16, .019],
    fan: 8, veil: true, mounts: [.39, .47, .53, .61, .69, .76, .84, .92],
  },
  {
    id: 'west', parent: 0,
    points: [[-3.20, 3.98, .37], [-3.94, 4.31, .54], [-4.69, 4.28, .78], [-5.49, 4.37, 1.00],
      [-6.41, 4.89, 1.16], [-7.42, 5.31, 1.27], [-8.39, 5.38, 1.38]],
    radii: [.44, .405, .32, .254, .185, .101, .015],
    fan: 6, veil: true, mounts: [.33, .46, .57, .67, .76, .86, .94],
  },
  {
    id: 'northwest', parent: 0,
    points: [[-3.62, 5.77, -.20], [-4.17, 6.47, -.84], [-4.89, 6.83, -1.63],
      [-5.62, 7.59, -2.69], [-6.87, 8.12, -3.48], [-7.43, 8.02, -3.75]],
    radii: [.319, .26, .204, .134, .077, .016],
    fan: 5,
  },
  {
    id: 'lantern', parent: 0,
    points: [[-3.74, 4.74, .14], [-2.96, 5.61, .32], [-2.35, 6.78, .64],
      [-1.33, 7.47, .91], [-.30, 7.78, 1.18], [1.12, 8.46, .94], [2.53, 8.74, .51], [3.93, 8.83, .54]],
    radii: [.47, .397, .307, .252, .195, .136, .065, .012],
    fan: 8, veil: true,
  },
  {
    id: 'southwest', parent: 2,
    points: [[-4.69, 4.28, .78], [-4.71, 4.60, 1.60], [-5.22, 4.96, 2.53],
      [-5.30, 5.15, 3.26], [-5.98, 5.49, 4.12], [-6.77, 5.32, 4.34]],
    radii: [.214, .176, .139, .104, .056, .010],
    fan: 5, veil: true, mounts: [.24, .42, .58, .73, .88],
  },
  {
    id: 'northeast', parent: 4,
    points: [[-2.35, 6.78, .64], [-1.65, 7.24, -.25], [-.96, 7.27, -1.40],
      [.08, 7.79, -2.38], [1.44, 8.18, -3.14], [2.73, 8.57, -3.92]],
    radii: [.216, .173, .138, .097, .058, .011],
    fan: 6,
  },
  {
    id: 'south', parent: 1,
    points: [[.55, 4.54, 1.44], [1.38, 5.04, 1.63], [2.06, 5.43, 2.42],
      [2.43, 5.76, 3.39], [3.51, 5.71, 4.40], [4.23, 5.59, 4.85]],
    radii: [.225, .183, .142, .085, .045, .010],
    fan: 6, veil: true, mounts: [.35, .52, .68, .81, .91],
  },
  {
    id: 'westcrest', parent: 0,
    points: [[-3.21, 6.90, -.56], [-4.08, 7.75, -.43], [-5.23, 8.29, -.18],
      [-6.24, 8.51, .23], [-7.32, 9.24, .28], [-8.18, 9.27, .54]],
    radii: [.295, .228, .174, .117, .063, .013],
    fan: 6,
  },
  {
    id: 'frontcrest', parent: 4,
    points: [[-1.33, 7.47, .91], [-.91, 8.15, 1.61], [-.51, 8.89, 2.15],
      [.16, 9.46, 2.75], [1.01, 9.75, 3.14], [1.84, 10.22, 3.15]],
    radii: [.233, .179, .132, .087, .051, .012],
    fan: 5,
  },
  {
    id: 'east', parent: 1,
    points: [[2.30, 4.87, 2.06], [3.18, 5.26, 1.32], [4.23, 5.91, .44], [4.98, 6.08, -.08],
      [6.04, 6.23, -.62], [6.79, 6.36, -.70]],
    radii: [.214, .179, .124, .082, .040, .010],
    fan: 6, veil: true, mounts: [.28, .43, .59, .73, .89],
  },
  {
    id: 'low', parent: 0,
    points: [[-2.73, 2.71, .58], [-3.24, 3.09, .14], [-3.77, 3.65, -.26],
      [-4.47, 3.79, -.81], [-5.13, 3.66, -1.15], [-5.82, 3.58, -1.24]],
    radii: [.259, .215, .16, .093, .049, .010],
    fan: 4, veil: true, mounts: [.38, .55, .69, .83],
  },
  {
    id: 'across', parent: 0,
    points: [[-3.28, 8.35, -.78], [-2.34, 9.05, -.88], [-1.46, 10.01, -1.08],
      [-.26, 10.88, -1.44], [.93, 10.91, -1.87], [2.30, 11.3, -2.13]],
    radii: [.221, .187, .146, .093, .061, .011],
    fan: 6,
  },
  {
    id: 'bend', parent: 0,
    points: [[-3.84, 9.58, -.87], [-4.40, 10.22, -.59], [-5.26, 10.49, -.43],
      [-5.99, 10.95, -.30], [-6.70, 11.12, .01]],
    radii: [.155, .120, .078, .037, .009],
    fan: 5,
  },
];

const SECOND_TREE_LIMBS = [
  {
    id: 'stream', parent: 0,
    points: [[-3.77,4.87,.12],[-3.40,5.12,1.30],[-2.97,5.37,2.65],[-2.65,5.85,3.56],[-1.66,6.13,4.50],[-.78,6.09,4.90]],
    radii: [.32,.263,.211,.142,.077,.013], fan: 6, veil: true, mounts: [.19,.30,.42,.54,.66,.77,.89],
  },
  {
    id: 'outer-west', parent: 2,
    points: [[-6.41,4.89,1.16],[-7.08,5.09,1.65],[-7.83,5.60,2.17],[-8.75,6.16,2.91],[-9.72,6.43,3.20]],
    radii: [.183,.137,.104,.054,.012], fan: 5, veil: true, mounts: [.24,.38,.51,.66,.80,.90],
  },
  {
    id: 'eastern-arc', parent: 4,
    points: [[-.30,7.78,1.18],[.68,8.19,1.85],[1.95,8.47,2.91],[3.43,9.20,3.33],[4.70,9.66,3.68],[5.74,9.72,3.74]],
    radii: [.194,.166,.120,.087,.046,.010], fan: 6, mounts: [.24,.38,.53,.66,.80,.90],
  },
  {
    id: 'north-sweep', parent: 3,
    points: [[-5.62,7.59,-2.69],[-6.29,8.32,-3.21],[-7.34,8.98,-3.46],[-8.43,9.15,-4.07],[-9.36,9.60,-4.74]],
    radii: [.128,.098,.068,.037,.008], fan: 5,
  },
  {
    id: 'high-fork', parent: 0,
    points: [[-3.57,10.66,-.74],[-3.89,11.05,-.91],[-4.30,11.64,-1.03],[-4.42,12.38,-.93],[-4.10,12.93,-.72]],
    radii: [.117,.101,.067,.035,.008], fan: 5,
  },
  {
    id: 'low-veiling', parent: 11,
    points: [[-3.77,3.65,-.26],[-4.17,3.84,.23],[-4.58,4.02,.86],[-5.23,4.44,1.51],[-5.84,4.39,1.95]],
    radii: [.154,.133,.084,.054,.009], fan: 4, veil: true, mounts: [.23,.36,.49,.61,.73,.86],
  },
  {
    id: 'garden-sweep', parent: 7,
    points: [[2.06,5.43,2.42],[2.50,5.62,3.04],[2.42,5.90,3.99],[2.17,6.61,5.01],[1.83,6.91,5.81]],
    radii: [.142,.123,.084,.048,.009], fan: 5, veil: true, mounts: [.25,.40,.55,.69,.81,.90],
  },
];

function secondTreeProfile() {
  const { smoothstep } = THREE.MathUtils;
  return [...LIMBS, ...SECOND_TREE_LIMBS].map(limb => ({
    ...limb,
    points: limb.points.map(([x,y,z]) => {
      const reach = smoothstep(y, 2.6, 7.8);
      return [
        -2.6 + (x+2.6) * (1 + reach * .26),
        y + Math.max(0, y - .68) * .47,
        .67 + (z-.67) * (1 + reach * .20),
      ];
    }),
    radii: limb.radii.map((radius,index) => radius * (1 + .19 * smoothstep(limb.points[index][1], .68, 3.4))),
  }));
}

const THIRD_TREE_LIMBS = [
  {
    // Keep the original mount IDs so saved wishes follow this bough to the back of the trunk.
    id: 'mid-west-fan', from: 'heart', joint: 6.4,
    points: [[-3.63,7.68,-1.18],[-3.25,8.09,-2.62],[-2.59,8.73,-4.43],[-1.96,8.95,-5.88],[-1.23,8.78,-7.28]],
    radii: [.52,.445,.31,.22,.12,.018], fan: 8, veil: true,
    mounts: [.22,.35,.44,.57,.69,.76,.86,.93],
    decorations: ['plaque','ribbon',null,'plaque','plaque',null,'paper','ribbon'],
  },
  {
    id: 'mid-east-arc', from: 'heart', joint: 8,
    points: [[-2.48,10.07,-1.32],[-.74,10.31,-1.91],[1.47,10.84,-2.28],[3.74,11.23,-2.97],[5.81,11.53,-2.87],[6.97,11.96,-2.47]],
    radii: [.42,.343,.265,.208,.146,.078,.014], fan: 8, veil: true,
    mounts: [.25,.37,.46,.57,.68,.76,.85,.92],
    decorations: ['plaque','ribbon',null,'plaque','paper',null,'plaque','ribbon'],
  },
  {
    id: 'mid-north-arc', from: 'heart', joint: 9,
    points: [[-4.25,12.20,-2.00],[-4.72,12.49,-3.35],[-5.57,13.09,-4.66],[-6.19,13.56,-6.02],[-7.35,13.95,-7.04],[-7.89,14.12,-7.32]],
    radii: [.315,.278,.228,.174,.124,.064,.013], fan: 7, veil: true,
    mounts: [.24,.37,.45,.56,.67,.77,.86,.94],
    decorations: ['plaque','ribbon',null,'plaque','plaque',null,'bell','paper'],
  },
  {
    id: 'crown-east', from: 'heart', joint: 10,
    points: [[-3.55,14.76,-.79],[-2.36,16.04,.53],[-.74,16.70,1.36],[.91,17.03,1.87],[2.13,17.41,1.61]],
    radii: [.185,.162,.123,.083,.050,.012], fan: 8, lush: true,
  },
  {
    id: 'crown-north', from: 'heart', joint: 10,
    points: [[-3.91,14.49,-2.29],[-3.56,15.77,-3.25],[-2.82,16.75,-4.35],[-1.97,17.58,-5.03],[-1.25,18.11,-5.17]],
    radii: [.195,.168,.131,.089,.056,.012], fan: 7, lush: true,
  },
  {
    id: 'crown-front', from: 'heart', joint: 11,
    points: [[-2.99,16.05,.28],[-2.24,16.95,1.85],[-2.48,17.52,3.16],[-3.25,17.72,4.08],[-4.13,18.08,4.42]],
    radii: [.118,.109,.086,.066,.039,.010], fan: 7, lush: true,
  },
  {
    id: 'crown-west', from: 'bend', joint: 2,
    points: [[-6.49,15.75,.24],[-7.16,16.11,1.46],[-8.46,16.46,2.49],[-9.46,16.92,2.57],[-10.32,16.94,2.27]],
    radii: [.084,.077,.061,.043,.025,.007], fan: 7, lush: true,
  },
  {
    id: 'crown-back-east', from: 'across', joint: 3,
    points: [[.69,15.94,-2.75],[1.49,16.34,-3.68],[2.67,16.84,-4.35],[4.04,17.21,-4.78],[4.82,17.25,-4.50]],
    radii: [.105,.092,.073,.053,.030,.008], fan: 7, lush: true,
  },
  {
    id: 'crown-tip', from: 'high-fork', joint: 2,
    points: [[-4.63,17.29,-.66],[-3.93,18.15,.13],[-3.02,18.61,.83],[-2.12,19.20,.97],[-1.52,19.45,.75]],
    radii: [.075,.067,.053,.036,.022,.006], fan: 6, lush: true,
  },
];

function thirdTreeProfile() {
  const limbs = secondTreeProfile();
  const low = limbs.find(({ id }) => id === 'low');
  low.points = [low.points[0], [-3.89,4.32,-.25], [-5.21,4.72,-1.05], [-6.94,5.32,-2.35],
    [-8.72,6.08,-3.35], [-10.45,6.58,-3.7], [-11.88,6.85,-3.25]];
  low.radii = [.69,.56,.43,.31,.205,.111,.018];
  low.fan = 9;
  low.mounts = [.25,.41,.55,.65,.78,.89];
  low.decorations = ['plaque','ribbon',null,'plaque','plaque',null];
  const veil = limbs.find(({ id }) => id === 'low-veiling');
  veil.points = [low.points[2], [-5.65,5.08,-.48], [-6.38,5.49,.10], [-7.12,5.58,.77], [-7.94,5.85,.82]];
  for (const { from, joint, points, ...branch } of THIRD_TREE_LIMBS) {
    const parent = limbs.findIndex(({ id }) => id === from);
    const parentPoints = limbs[parent].points;
    const start = parentPoints[joint] ?? new THREE.CatmullRomCurve3(parentPoints.map(vector))
      .getPoint(joint / (parentPoints.length - 1)).toArray();
    limbs.push({ ...branch, parent, points: [start, ...points] });
  }
  return limbs;
}

function randomSource(seed) {
  let state = (seed ^ 0xba86b371) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function vector(points) {
  return new THREE.Vector3(...points);
}

const still = [0, 0, 0, 0];
const stillWind = () => still;

function bendWind(start, tip, response) {
  return (along) => {
    const easing = THREE.MathUtils.smoothstep(along, 0, 1);
    return [
      THREE.MathUtils.lerp(start[0], tip.x, easing),
      THREE.MathUtils.lerp(start[1], tip.y, easing),
      THREE.MathUtils.lerp(start[2], tip.z, easing),
      THREE.MathUtils.lerp(start[3], response, easing),
    ];
  };
}

function radiusAt(curve, radii, distance) {
  const mapped = curve.getUtoTmapping(distance) * (radii.length - 1);
  const before = Math.min(Math.floor(mapped), radii.length - 2);
  return THREE.MathUtils.lerp(radii[before], radii[before + 1], mapped - before);
}

function closestDistance(curve, point) {
  let bestSquare = Infinity;
  let distance = 0;
  const candidate = new THREE.Vector3();
  for (let step = 0; step <= 180; step++) {
    curve.getPointAt(step / 180, candidate);
    const square = candidate.distanceToSquared(point);
    if (square < bestSquare) {
      bestSquare = square;
      distance = step / 180;
    }
  }
  return distance;
}

function makeWoodSurface() {
  const positions = [];
  const uvs = [];
  const winds = [];
  const indices = [];
  const seams = [];

  function add(curve, radii, ringSides, segments, phase, roughness, windAt = stillWind, flare = false) {
    const frames = curve.computeFrenetFrames(segments, false);
    const offset = positions.length / 3;
    const stride = ringSides + 1;
    const arcLength = curve.getLength();
    const around = new THREE.Vector3();
    const point = new THREE.Vector3();

    for (let row = 0; row <= segments; row++) {
      const along = row / segments;
      const center = curve.getPointAt(along);
      const radius = radiusAt(curve, radii, along);
      const wind = windAt(along);
      const rowStart = offset + row * stride;
      seams.push([rowStart, rowStart + ringSides]);
      for (let ring = 0; ring <= ringSides; ring++) {
        const angle = ring / ringSides * Math.PI * 2;
        const twist = angle + along * 0.62 + Math.sin(along * 15.1 + phase) * 0.09;
        const flute = Math.sin(twist * 5 + phase + along * 2.6) * 0.11;
        const knot = Math.sin(twist * 3 - phase + along * 8.7) * 0.09;
        const rib = Math.cos(twist * 8 - phase + along * 4.1) * 0.05;
        const basalFlare = flare ? (1 - THREE.MathUtils.smoothstep(along, 0, .23))
          * (0.10 + 0.09 * Math.sin(angle * 6 + .30) + .055 * Math.sin(angle * 3 - .8)) : 0;
        const profile = radius * (1 + (flute + knot + rib) * roughness + basalFlare);
        around.copy(frames.normals[row]).multiplyScalar(Math.cos(angle));
        around.addScaledVector(frames.binormals[row], Math.sin(angle) * (0.90 + along * 0.10));
        point.copy(center).addScaledVector(around, profile);
        positions.push(point.x, point.y, point.z);
        uvs.push(ring / ringSides, along * arcLength);
        winds.push(...wind);
        if (row < segments && ring < ringSides) {
          const a = rowStart + ring;
          const b = a + 1;
          indices.push(a, b, b + stride, a, b + stride, a + stride);
        }
      }
    }
    return {
      getRing(along) {
        const row = THREE.MathUtils.clamp(along, 0, 1) * segments;
        const first = Math.min(segments - 1, Math.floor(row));
        const blend = row - first;
        return Array.from({ length: ringSides }, (_, ring) => {
          const position = (offset + first * stride + ring) * 3;
          const next = position + stride * 3;
          return [0, 1, 2].map((axis) => THREE.MathUtils.lerp(positions[position + axis], positions[next + axis], blend));
        });
      },
    };
  }

  function geometry() {
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    result.setAttribute('aWind', new THREE.Float32BufferAttribute(winds, 4));
    result.setIndex(indices);
    result.computeVertexNormals();
    const normals = result.getAttribute('normal');
    const left = new THREE.Vector3();
    const right = new THREE.Vector3();
    for (const [a, b] of seams) {
      left.fromBufferAttribute(normals, a).add(right.fromBufferAttribute(normals, b)).normalize();
      normals.setXYZ(a, left.x, left.y, left.z);
      normals.setXYZ(b, left.x, left.y, left.z);
    }
    return result;
  }

  return { add, geometry };
}

function createPaintMark(outline) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (const [x, y, z] of outline) {
    positions.push(x, y, z);
    uvs.push(x + 0.5, y + 0.5);
  }
  for (let i = 1; i < outline.length - 1; i++) {
    indices.push(0, i, i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const MARK_OUTLINES = [
  [[-0.49, -0.02, 0.01], [-0.33, -0.31, -0.022], [-0.02, -0.44, 0.00],
    [0.34, -0.30, 0.02], [0.48, 0.08, -0.014], [0.22, 0.37, 0.007], [-0.25, 0.39, -0.012]],
  [[-0.47, -0.08, -0.021], [-0.16, -0.36, 0.012], [0.24, -0.33, 0.01],
    [0.46, -0.06, 0.006], [0.33, 0.26, -0.012], [0.02, 0.39, 0.002], [-0.37, 0.24, 0.008]],
  [[-0.45, 0.09, -0.009], [-0.26, -0.26, 0.008], [0.18, -0.31, -0.012],
    [0.46, -0.15, 0.01], [0.36, 0.23, 0.005], [-0.07, 0.39, -0.007], [-0.35, 0.25, 0.006]],
];

const FLECK_OUTLINE = [[-0.48, -0.04, 0], [-0.29, -0.36, 0], [0.11, -0.42, 0],
  [0.46, -0.20, 0], [0.47, 0.22, 0], [0.15, 0.43, 0], [-0.28, 0.33, 0]];

function makeRoots(wood, random, slender) {
  const flares = [
    { theta: .30, length: 2.19, kink: -.44, height: .58, girth: .48, fork: true },
    { theta: 1.43, length: 2.58, kink: .29, height: .67, girth: .53, fork: true },
    { theta: 2.46, length: 3.19, kink: -.25, height: .51, girth: .47, fork: true },
    { theta: 3.46, length: 2.42, kink: .38, height: .67, girth: .43 },
    { theta: 4.47, length: 2.13, kink: -.31, height: .49, girth: .37 },
    { theta: 5.56, length: 2.39, kink: -.19, height: .43, girth: .42, fork: true },
    { theta: 5.94, length: 1.41, kink: .16, height: .71, girth: .31 },
  ];
  function rootPoint(theta, length, y) {
    const spread = slender ? length * .77 : length;
    return new THREE.Vector3(-2.68 + Math.cos(theta) * spread, slender ? y * .73 : y, .67 + Math.sin(theta) * spread);
  }
  for (const { theta, length, kink, height, girth: rootGirth, fork } of flares) {
    const girth = slender ? rootGirth * .72 : rootGirth;
    const root = new THREE.CatmullRomCurve3([
      rootPoint(theta, .43, height),
      rootPoint(theta - kink * .16, .87, height * .63),
      rootPoint(theta + kink * .33, length * .53, .16),
      rootPoint(theta + kink * 1.22, length * .77, .062),
      rootPoint(theta + kink * .85, length, -.19),
    ]);
    wood.add(root, [girth, girth * .84, girth * .52, girth * .25, .012], 16, 24, random() * 7, 1.28);
    if (fork) {
      const start = root.getPointAt(.40);
      const direction = root.getTangentAt(.40);
      const split = new THREE.CatmullRomCurve3([start, start.clone().addScaledVector(direction, length * .12),
        rootPoint(theta - kink * .67, length * .72, .043), rootPoint(theta - kink * 1.11, length * .96, -.14)]);
      wood.add(split, [girth * .40, girth * .35, girth * .17, .012], 11, 15, random() * 7, .82);
    }
  }
}

function growFourthShoots(wood, random, curve, windAt, limb, puff, reference, hangSilk) {
  const upper = limb.layer === 'upper';
  const low = limb.layer === 'low';
  const trunk = limb.id === 'heart';
  const branching = reference >= 2;
  const crownAllowance = limb.raisedCrown ? 3.76 : 0;
  const first = trunk ? .72 : low ? (branching ? .21 : reference ? .36 : .50) : .24;
  for (let index = 0; index < limb.fan; index++) {
    const fraction = (index + .36 + random() * .53) / limb.fan;
    const along = THREE.MathUtils.lerp(first, .995, fraction);
    const root = curve.getPointAt(along);
    const tangent = curve.getTangentAt(along);
    const heading = trunk ? index * 2.39996 : Math.atan2(tangent.z, tangent.x)
      + (index % 2 === 0 ? -1 : 1) * (.43 + random() * .91);
    const length = ((low ? .70 : 1.07) + random() * (upper ? 1.96 : 1.26)) * (reference && low ? 1.35 : 1);
    const lift = random();
    const end = root.clone().add(new THREE.Vector3(Math.cos(heading) * length,
      reference ? -.24 + lift * (low ? 2.02 : 2.7) : .14 + lift * (upper ? 1.21 : .83), Math.sin(heading) * length));
    end.y = Math.min(end.y, 20.83 + crownAllowance);
    const elbow = root.clone().lerp(end, .48).addScaledVector(tangent, .21);
    elbow.y -= .09;
    const shoot = new THREE.CatmullRomCurve3([root, elbow, end]);
    const shootWind = bendWind(windAt(along), end, upper ? .72 : .61);
    const radius = Math.min(radiusAt(curve, limb.radii, along) * .68, .049 + random() * .034) * (branching ? 1.38 : 1);
    const shootRadii = [radius, radius * .57, .005];
    const surface = wood.add(shoot, shootRadii, 7, 10, random() * 7, .55, shootWind);
    if (hangSilk && index % (branching ? 5 : 3) === 1 && root.y > 1.65) {
      for (const at of [.24, .45, .67]) hangSilk(shoot, shootRadii, shootWind, surface, at);
    }

    const spread = ((upper ? 1.66 : low ? .89 : 1.24) + random() * (upper ? .57 : .43))
      * (limb.raisedCrown ? 1.04 : branching && upper ? .78 : 1);
    const thickness = (upper ? .77 : .46) + random() * (upper ? .38 : .26)
      + (reference ? (upper ? .23 : branching && low ? .32 : .57) : 0) + (limb.raisedCrown ? .29 : 0);
    const bias = .37 + random() * .50;
    const cluster = end.clone().add(new THREE.Vector3(0, branching && low ? .48 : upper ? .36 : .28, 0));
    puff(cluster, heading, spread, thickness, spread * .81, bias, shootWind(1));
    const shoulder = shoot.getPointAt(.59);
    const side = heading + (index % 3 === 0 ? 1 : -1) * (.69 + random() * .60);
    const tip = shoulder.clone().add(new THREE.Vector3(Math.cos(side) * length * .62,
      upper ? .44 + random() * .54 : .25, Math.sin(side) * length * .62));
    tip.y = Math.min(tip.y, 20.92 + crownAllowance);
    const fork = new THREE.CatmullRomCurve3([shoulder, shoulder.clone().lerp(tip, .54).addScaledVector(tangent, .14), tip]);
    const forkWind = bendWind(shootWind(.59), tip, .86);
    wood.add(fork, [radius * .47, radius * .26, .003], 6, 8, random() * 7, .44, forkWind);
    puff(tip, side, spread * .84, thickness * .87, spread * .69, bias * .95, forkWind(1));
    if (branching && index % 3 !== 2) {
      const base = shoot.getPointAt(.32);
      const direction = heading - (side - heading) * .82;
      const reach = length * (.49 + random() * .39);
      const tip = base.clone().add(new THREE.Vector3(Math.cos(direction) * reach,
        (low ? -.28 : .20) + random() * 1.36, Math.sin(direction) * reach));
      tip.y = Math.min(20.98 + crownAllowance, tip.y);
      const kink = base.clone().lerp(tip, .46).addScaledVector(tangent, .18);
      kink.y -= .12;
      const spray = new THREE.CatmullRomCurve3([base, kink, tip]);
      const sprayWind = bendWind(shootWind(.32), tip, .89);
      wood.add(spray, [radius * .48, radius * .25, .003], 6, 9, random() * 7, .48, sprayWind);
      puff(tip, direction, spread * .72, thickness * .65, spread * .55, bias * .91, sprayWind(1));
    }
    if (upper && index % 2 === 0) {
      puff(shoot.getPointAt(.44), heading - .34, spread * .94, thickness * .93, spread * .78, bias * .88, shootWind(.44));
    }
  }
}

function createCanopy(wood, random, shadowBranches, mountPoints, limbs, taller, fourth, reference, reserveWishes) {
  const puffs = [];
  const upward = new THREE.Vector3(0, 1, 0);
  const stems = [];
  let trunkSurface;

  function puff(center, heading, width, height, depth, bias, wind, veil = false) {
    puffs.push({ center, heading, width, height, depth, bias, wind, veil, phase: random() * 33 });
  }

  for (let limbIndex = 0; limbIndex < limbs.length; limbIndex++) {
    const limb = limbs[limbIndex];
    const curve = new THREE.CatmullRomCurve3(limb.points.map(vector));
    const thick = limb.radii[0] > 0.25;
    const parent = stems[limb.parent];
    const jointWind = parent
      ? parent.windAt(closestDistance(parent.curve, curve.getPoint(0))) : still;
    const tip = curve.getPointAt(.81);
    const windAt = bendWind(jointWind, tip, limbIndex === 0 ? .055 : thick ? .37 : .53);
    stems.push({ curve, windAt });
    const surface = wood.add(curve, limb.radii, limbIndex === 0 ? 32 : thick ? 19 : 14,
      limb.points.length * 5, random() * 7, fourth && !reference ? .66 : thick ? 1.30 : .79, windAt, limbIndex === 0);
    if (limbIndex === 0) trunkSurface = surface;
    const length = curve.getLength();
    for (let distance = 0.07; distance < length; distance += 0.16) {
      const along = distance / length;
      const radius = radiusAt(curve, limb.radii, along);
      const { x, y, z } = curve.getPointAt(along);
      if (y > 0.10 && radius > 0.036) shadowBranches.push({ x, y, z, r: radius, branch: true });
    }

    function mount(along, index, purpose = 'offering', branch = curve, radii = limb.radii, branchWind = windAt, contour = surface) {
      const support = purpose === 'support';
      const player = purpose === 'player';
      const featured = !support && limb.id === 'prayer' && index === 1;
      const reserved = player || (!reference && !support && !featured && (limb.reservedMounts?.includes(index) ?? (index === 2 || index === 5)));
      mountPoints.push({
        id: `${limb.id}-${support ? 'span-' : player ? 'wish-' : ''}${String(index + 1).padStart(2, '0')}`,
        position: branch.getPointAt(along).toArray(),
        tangent: branch.getTangentAt(along).toArray(),
        radius: radiusAt(branch, radii, along),
        ring: contour.getRing(along),
        wind: branchWind(along),
        featured,
        reserved, support,
        decoration: player || support ? null : reference ? 'ribbon' : limb.decorations?.[index],
      });
    }
    limb.mounts?.forEach((along, index) => mount(along, index));
    limb.spanMounts?.forEach((along, index) => mount(along, index, 'support'));
    let ribbonIndex = 0;
    for (const [start, end, count] of limb.ribbonClusters ?? []) {
      for (let i = 0; i < count; i++) {
        const along = THREE.MathUtils.lerp(start, end, (i + random()) / count);
        if (curve.getPointAt(along).y > 1.75) mount(along, ribbonIndex++);
      }
    }

    if (fourth) {
      const hangSilk = limb.ribbonClusters && ((branch, radii, branchWind, contour, at) => {
        mount(at, ribbonIndex++, 'offering', branch, radii, branchWind, contour);
      });
      if (reserveWishes && limb.parent === 0 && (limb.ribbonClusters || (!reference && limb.layer === 'low'))) {
        [.16, .22].forEach((at, index) => {
          if (curve.getPointAt(at).y > 2.5) mount(at, index, 'player');
        });
      }
      growFourthShoots(wood, random, curve, windAt, limb, puff, reference, hangSilk);
      continue;
    }
    for (let forkIndex = 0; forkIndex < limb.fan; forkIndex++) {
      const isTip = forkIndex === limb.fan - 1;
      const floor = limbIndex === 0 ? .64 : limb.mounts ? .48 : limb.lush ? .19 : .32;
      const along = isTip ? 0.97 : floor + ((forkIndex + random() * .75) / limb.fan) * (.98 - floor);
      const attach = curve.getPointAt(along);
      const tangent = curve.getTangentAt(along);
      const alongXY = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
      const across = new THREE.Vector3().crossVectors(upward, alongXY).multiplyScalar(forkIndex % 2 === 0 ? -1 : 1);
      const extent = (isTip ? .32 + random() * .49 : .42 + random() * .85) * (taller ? 1.21 : 1);
      const reach = isTip ? .42 : .66 + random() * .93;
      const tip = attach.clone().addScaledVector(alongXY, extent).addScaledVector(across, reach);
      tip.y += isTip ? -.04 : -.28 + random() * .87;
      const bend = attach.clone().lerp(tip, .57).addScaledVector(tangent, .25);
      bend.y += .16 + random() * .29;
      const twig = new THREE.CatmullRomCurve3([attach, bend, tip]);
      const base = (isTip ? .035 : .048) + (1 - along) * (.12 + random() * .074);
      const twigWind = bendWind(windAt(along), tip, .73);
      wood.add(twig, [base, base * .67, .006], 8, 12, random() * 7, .68, twigWind);

      const heading = Math.atan2(tip.z - attach.z, tip.x - attach.x);
      const bias = .23 + random() * .60;
      const spread = limb.lush ? 1.28 : 1;
      const size = (.96 + random() * .66) * spread;
      puff(tip.clone().add(new THREE.Vector3(0, .20, 0)), heading, size, (.52 + random() * .31) * spread,
        (.65 + random() * .44) * spread, bias, twigWind(1));
      const spurAt = .42 + random() * .30;
      const spurStart = twig.getPointAt(spurAt);
      const spurEnd = spurStart.clone().addScaledVector(alongXY, .48 + random() * .92).addScaledVector(across, -.43 - random() * .38);
      spurEnd.y += .15 + random() * .38;
      const spurBend = spurStart.clone().lerp(spurEnd, .53);
      spurBend.y += .15;
      const spur = new THREE.CatmullRomCurve3([spurStart, spurBend, spurEnd]);
      const spurWind = bendWind(twigWind(spurAt), spurEnd, .88);
      wood.add(spur, [base * .48, base * .26, .004], 6, 9, random() * 7, .48, spurWind);
      puff(spurEnd.clone().add(new THREE.Vector3(0, .18, 0)), Math.atan2(spurEnd.z - spurStart.z, spurEnd.x - spurStart.x),
        size * .73, (.37 + random() * .29) * spread, (.53 + random() * .28) * spread, bias * .92, spurWind(1));

      if (limb.veil && random() < .62) {
        const droop = tip.clone().addScaledVector(alongXY, .18 + random() * .32).addScaledVector(across, .19);
        droop.y -= .54 + random() * .92;
        const droopBend = tip.clone().lerp(droop, .38).addScaledVector(alongXY, .24);
        const shoot = new THREE.CatmullRomCurve3([tip, droopBend, droop]);
        const shootWind = bendWind(twigWind(1), droop, .95);
        wood.add(shoot, [.019, .011, .002], 6, 10, random() * 7, .40, shootWind);
        puff(droop.clone().lerp(droopBend, .38), heading, .40 + random() * .31, .62 + random() * .25,
          .32 + random() * .18, bias * .78, shootWind(.68), true);
      }
    }
  }
  // Long fringes flank the lower boughs, leaving a clear window for the prayer board.
  const hanging = [[2, .67, -.66, 1.32], [2, .91, -.61, 1.07], [5, .79, -.40, 1.19],
    [1, .87, .34, 1.19], [7, .74, .46, 1.45], [10, .74, .48, 1.4], [10, .91, .34, 1.47]];
  for (const [limbIndex, along, sweep, drop] of fourth ? [] : hanging) {
    const stem = stems[limbIndex];
    const start = stem.curve.getPointAt(along);
    const arc = new THREE.CatmullRomCurve3([
      start,
      start.clone().add(new THREE.Vector3(sweep * .61, -drop * .20, .20)),
      start.clone().add(new THREE.Vector3(sweep, -drop * .59, .27)),
      start.clone().add(new THREE.Vector3(sweep + .04, -drop, .36)),
    ]);
    const arcWind = bendWind(stem.windAt(along), arc.getPointAt(1), 1.04);
    wood.add(arc, [.026, .017, .008, .002], 7, 12, random() * 7, .42, arcWind);
    puff(arc.getPointAt(.31), .28, .39, drop * .30, .25, .48, arcWind(.31), true);
    puff(arc.getPointAt(.67), .56, .29, drop * .31, .23, .46, arcWind(.67), true);
  }

  // Overlapping fans hide some branch tips and break the spacing between the crown's upper arms.
  // Each fan starts on an existing limb and keeps a different horizontal tilt and depth.
  const crowns = [
    [13, .53, [1.12, .48, 1.23], [1.71, .76, 1.04], .49],
    [13, .73, [.12, -.43, 1.42], [1.53, .66, .94], .41],
    [8, .71, [1.19, .28, 1.06], [1.69, .56, .91], .47],
    [3, .81, [.08, 1.05, .86], [1.48, .60, 1.05], .46],
    [0, .85, [.80, .47, .98], [1.40, .81, .99], .52],
    [12, .70, [-.66, -.18, 1.52], [1.70, .74, 1.16], .46],
    [9, .69, [-.08, .72, -.89], [1.54, .76, .89], .52],
    [4, .78, [-.52, .73, 1.12], [1.69, .61, .91], .43],
    [6, .77, [1.20, .62, .36], [1.40, .59, .91], .47],
  ];
  for (const [limbIndex, along, reach, [width, height, depth], bias] of fourth ? [] : crowns) {
    const stem = stems[limbIndex];
    const start = stem.curve.getPointAt(along);
    const tangent = stem.curve.getTangentAt(along);
    const end = start.clone().add(vector(reach));
    const shoulder = start.clone().lerp(end, .58).addScaledVector(tangent, .27);
    const arc = new THREE.CatmullRomCurve3([start, shoulder, end]);
    const wind = bendWind(stem.windAt(along), end, .85);
    const heading = Math.atan2(reach[2], reach[0]);
    wood.add(arc, [.054, .032, .004], 7, 11, random() * 7, .48, wind);
    puff(end, heading, width, height, depth, bias, wind(1));
    const fringe = end.clone().lerp(shoulder, .42).add(new THREE.Vector3(reach[2] * .29, -.38, -reach[0] * .28));
    puff(fringe, heading + .57, width * .62, height * .71, depth * .72, bias * .88, wind(.79), true);
  }
  const branches = limbs.map(({ id, radii, layer }, index) => {
    const { curve } = stems[index];
    return { id, layer, length: curve.getLength(), baseDiameter: radii[0] * 2, start: curve.getPoint(0).toArray(),
      tip: curve.getPoint(1).toArray() };
  });
  function trunkRingAt(height) {
    const trunk = stems[0].curve;
    let lower = 0, upper = 1;
    for (let i = 0; i < 14; i++) {
      const middle = (lower + upper) / 2;
      if (trunk.getPointAt(middle).y < height) lower = middle;
      else upper = middle;
    }
    const along = (lower + upper) / 2;
    return { center: trunk.getPointAt(along), ring: trunkSurface.getRing(along) };
  }
  return { puffs, branches, trunkRingAt };
}

function insideFourthCanopy(x, y, z, design, reference) {
  const bend = design ? trunkBend(design, y) : 0;
  const radius = reference >= 2 ? 10.9 + 2.95 * (1 - THREE.MathUtils.smoothstep(y, 7, 15)) : 10.73;
  const top = reference >= 3 ? 25.6 : 21.66;
  return y >= (design ? .95 : 3.12) && y <= top && (x + 2.6 - bend) ** 2 + (z - .67) ** 2 <= radius ** 2;
}

function pigmentFlecks(puffs, random, fuller, fourth, design, reference) {
  const marks = [];
  const patchWeights = puffs.map(({ center, width, veil, phase }) => {
    const wash = Math.sin(center.x * 1.54 + center.z * 1.38 + 1.7)
      * Math.cos(center.y * 1.18 - center.z * 1.08);
    const litWindward = THREE.MathUtils.smoothstep(center.z - center.x * 0.41, -1.1, 1.8);
    const focus = THREE.MathUtils.smoothstep(center.x, -1.75, 0.89);
    const patch = 0.16 + Math.max(0, wash + 0.42) ** 2 * 0.58;
    return patch * (0.71 + litWindward * 0.46 + focus * 0.34) * (0.55 + width)
      * (veil ? 0.70 : 1.0) * (0.85 + Math.sin(phase) * 0.15);
  });
  const pigmentBudget = (design ? design.density * 61 : fourth ? 28200 : fuller ? 25300 : 22200)
    / patchWeights.reduce((total, weight) => total + weight, 0);
  puffs.forEach(({ center, heading, width, height, depth, wind, veil, phase }, index) => {
    const amount = Math.round(patchWeights[index] * pigmentBudget);
    const east = Math.cos(heading);
    const south = Math.sin(heading);
    for (let i = 0; i < amount; i++) {
      const azimuth = random() * Math.PI * 2;
      const vertical = random() * 1.80 - 0.78;
      const planar = Math.sqrt(Math.max(0.03, 1 - vertical * vertical));
      const reach = (0.54 + Math.sqrt(random()) * 0.50)
        * (1.0 + Math.sin(azimuth * 3.0 + phase) * 0.13);
      const u = Math.cos(azimuth) * planar * reach;
      const v = vertical * reach;
      const w = Math.sin(azimuth) * planar * reach;
      const localX = u * width * east - w * depth * south;
      const localZ = u * width * south + w * depth * east;
      const sunward = 0.64 * v + 0.60 * localZ - 0.43 * localX;
      if (sunward < -0.25 && random() < 0.76) continue;
      const brokenEdge = Math.sin(u * 12.7 + v * 8.9 + phase) * Math.cos(w * 12.4 - v * 6.2);
      if (brokenEdge < -0.46 && random() < 0.66) continue;
      const angle = random() * Math.PI * 2;
      const paint = random();
      const diameter = (veil ? .88 : 1) * (.024 + paint ** 1.48 * .092);
      const x = center.x + localX - 0.07;
      const y = center.y + v * height + 0.055 - Math.max(0, u) ** 2 * (veil ? 0.16 : 0.09);
      const z = center.z + localZ + 0.14 + paint * 0.08;
      if (fourth && !insideFourthCanopy(x, y, z, design, reference)) continue;
      marks.push({
        x, y, z,
        diameter,
        stretch: 0.53 + random() * 0.45,
        seed: random(),
        pigment: random(),
        exposed: 0.66 + random() * 0.32,
        flake: 0.89 + random() * 0.11,
        wind,
        nx: Math.cos(angle) * 0.63 - 0.18,
        ny: 0.39 + random() * 0.46,
        nz: Math.sin(angle) * 0.54 + 0.48,
        tilt: random() * Math.PI * 2,
      });
    }
  });
  return marks;
}

function placeMarks(group, material, puffs, random, simplifyDistantMarks, taller, fuller, fourth, design, reference) {
  const bins = MARK_OUTLINES.map(() => []);
  const shadowLeaves = [];
  let shadowTurn = 0;
  const weights = puffs.map(({ center, width, height, depth, bias, veil }) =>
    (width * height * depth + .14) * (veil ? 1.48 : .87 + bias * .32)
    * (fuller ? 1 + THREE.MathUtils.smoothstep(center.y, 10.4, 16.0) * .37 : 1));
  const distribution = (design ? design.density * (reference >= 3 ? 965 : reference ? 875 : 450)
    : fourth ? 164000 : fuller ? 118000 : taller ? 87500 : 75200)
    / weights.reduce((total, weight) => total + weight, 0);

  for (const [puffIndex, puff] of puffs.entries()) {
    const { center, heading, width, height, depth, bias, veil, phase, wind } = puff;
    const amount = Math.round(weights[puffIndex] * distribution);
    const east = Math.cos(heading);
    const south = Math.sin(heading);
    for (let i = 0; i < amount; i++) {
      const azimuth = random() * Math.PI * 2;
      const vertical = random() * 2 - 1;
      const planar = Math.sqrt(1 - vertical * vertical);
      const lobes = 0.93 + Math.sin(azimuth * 3.0 + phase) * 0.14 + Math.cos(azimuth * 5.0 - phase * 0.39) * 0.08;
      const reach = Math.cbrt(random()) * lobes;
      const u = Math.cos(azimuth) * planar * reach;
      const v = vertical * reach;
      const w = Math.sin(azimuth) * planar * reach;
      const tear = Math.sin(u * 15 + w * 9 - phase) * Math.cos(v * 11 - w * 5 + phase);
      if (tear > 0.31 && random() < 0.62) continue;

      const x = center.x + u * width * east - w * depth * south;
      const y = center.y + v * height - Math.max(0, u) ** 2 * (veil ? 0.20 : 0.12);
      const z = center.z + u * width * south + w * depth * east;
      if (fourth && !insideFourthCanopy(x, y, z, design, reference)) continue;
      const wash = foliageWash(x, y, z);
      const pigment = THREE.MathUtils.clamp(random() * .52 + bias * .26 + tear * .11 + wash * .19, 0, 1);
      const exposed = THREE.MathUtils.clamp(0.47 + v * 0.38 - u * 0.14 + (bias - 0.50) * 0.30
        + (random() - 0.5) * .25 + (wash - .41) * .24, 0, 1);
      const speckle = random();
      const flake = speckle > 0.86 - exposed * 0.09 ? 0.72 + random() * 0.17 : random() * 0.61;
      const diameter = (veil ? .72 : 1) * (.041 + random() ** 1.43 * .148) * (design ? 1.68 : fourth ? 1.35 : taller ? 1.11 : 1);
      const stretch = 0.57 + random() * 0.40;
      const seed = random();
      const direction = random() * Math.PI * 2;
      const rise = 0.18 + random() * 0.76;
      const horizontal = Math.sqrt(1 - rise * rise);
      bins[Math.floor(random() * bins.length)].push({
        x, y, z, diameter, stretch, seed, pigment, exposed, flake, wind,
        nx: Math.cos(direction) * horizontal, ny: rise, nz: Math.sin(direction) * horizontal,
        tilt: random() * Math.PI * 2,
      });

      if ((shadowTurn++ % 4) === 0) {
        shadowLeaves.push({ x, y, z, r: Math.max(.042, diameter * 1.03) });
      }
    }
  }

  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3(0, 0, 1);
  const normal = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  const tiers = [
    { level: 'near', fraction: 1.0, spread: 1.0 },
    { level: 'mid', fraction: fourth ? .58 : fuller ? .66 : .74, spread: fourth ? 1.25 : 1.135 },
    { level: 'far', fraction: fourth ? .34 : fuller ? .40 : .44, spread: simplifyDistantMarks ? 1.48 : 1.37 },
  ];
  if (design && !simplifyDistantMarks) tiers.length = 1;
  for (const tier of tiers) {
    tier.group = new THREE.Group();
    tier.group.name = `树冠 · ${tier.level}`;
    tier.group.visible = false;
    tier.markCount = 0;
    tier.triangleCount = 0;
    group.add(tier.group);
  }
  bins.push(pigmentFlecks(puffs, random, fuller, fourth, design, reference));
  bins.forEach((marks, index) => {
    const isFleck = index === MARK_OUTLINES.length;
    const outline = isFleck ? FLECK_OUTLINE : MARK_OUTLINES[index];
    // Shuffle once so every shorter LOD prefix spans the same full crown.
    for (let i = marks.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [marks[i], marks[j]] = [marks[j], marks[i]];
    }
    for (const tier of tiers) {
      const count = Math.round(marks.length * tier.fraction);
      const distantOutline = simplifyDistantMarks && tier.level === 'far' ? [outline[0], outline[2], outline[4], outline[6]] : outline;
      const geometry = createPaintMark(distantOutline);
      const tones = new Float32Array(count * 3);
      const seeds = new Float32Array(count);
      const winds = new Float32Array(count * 4);
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.name = isFleck ? '树冠 · 光斑碎色' : '树冠 · 碎色';
      for (let markIndex = 0; markIndex < count; markIndex++) {
        const mark = marks[markIndex];
        dummy.position.set(mark.x, mark.y, mark.z);
        normal.set(mark.nx, mark.ny, mark.nz).normalize();
        roll.setFromAxisAngle(axis, mark.tilt);
        dummy.quaternion.setFromUnitVectors(axis, normal).multiply(roll);
        const diameter = mark.diameter * tier.spread;
        dummy.scale.set(diameter, diameter * mark.stretch, diameter);
        dummy.updateMatrix();
        mesh.setMatrixAt(markIndex, dummy.matrix);
        tones.set([mark.pigment, mark.exposed, mark.flake], markIndex * 3);
        seeds[markIndex] = mark.seed;
        winds.set(mark.wind, markIndex * 4);
      }
      geometry.setAttribute('aTone', new THREE.InstancedBufferAttribute(tones, 3));
      geometry.setAttribute('aMark', new THREE.InstancedBufferAttribute(seeds, 1));
      geometry.setAttribute('aWind', new THREE.InstancedBufferAttribute(winds, 4));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += .25;
      tier.group.add(mesh);
      tier.markCount += count;
      tier.triangleCount += count * geometry.index.count / 3;
    }
  });
  return { shadowLeaves, tiers };
}

export function createTree(materials, seed, { simplifyDistantMarks = false, version = 1, design = null, reference = false, reserveWishes = false } = {}) {
  const taller = version >= 2;
  const fuller = version >= 3;
  const fourth = version === 4;
  const group = new THREE.Group();
  group.name = reference >= 2 ? `照片参考许愿树第${['二', '三', '四'][reference - 2]}版`
    : reference ? '照片参考许愿树' : `许愿树${['①', '②', '③', '④'][version - 1]}版`;
  const random = randomSource(seed);
  const wood = makeWoodSurface();
  const shadowBranches = [];
  const mountPoints = [];
  makeRoots(wood, random, fourth && !reference);
  const limbs = design ? designTreeProfile(design, reference)
    : fourth ? fourthTreeProfile() : fuller ? thirdTreeProfile() : taller ? secondTreeProfile() : LIMBS;
  const { puffs, branches, trunkRingAt } = createCanopy(wood, random, shadowBranches, mountPoints, limbs, taller, fourth, reference, reserveWishes);
  const bark = new THREE.Mesh(wood.geometry(), materials.treeBark ?? materials.bark);
  bark.name = '树干 · 根 · 枝';
  group.add(bark);
  const { shadowLeaves, tiers } = placeMarks(group, materials.treeFoliage ?? materials.foliage, puffs, random, simplifyDistantMarks, taller, fuller, fourth, design, reference);
  shadowLeaves.push(...shadowBranches);
  const barkTriangles = bark.geometry.index.count / 3;
  const focus = new THREE.Vector3(-1.6, 5.7, .60);
  let current = 0;
  tiers[current].group.visible = true;

  function updateLod(cameraPosition) {
    if (tiers.length === 1) return;
    const distance = cameraPosition.distanceTo(focus);
    let next = current;
    if (distance > (current === 2 ? 26.5 : 29)) next = 2;
    else if (distance > (current === 0 ? 18.5 : 16.5)) next = 1;
    else next = 0;
    if (next === current) return;
    tiers[current].group.visible = false;
    tiers[next].group.visible = true;
    current = next;
  }

  function getLod() {
    const { level, markCount, triangleCount } = tiers[current];
    return { level, markCount, triangleCount: triangleCount + barkTriangles };
  }

  return { group, branches, shadowLeaves, mountPoints, trunkRingAt,
    ribbonSpans: fourth && !design ? fourthRibbonSpans : [], updateLod, getLod };
}
