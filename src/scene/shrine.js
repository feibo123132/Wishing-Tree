import { DoubleSide, Group, MathUtils, Mesh, PlaneGeometry } from 'three';
import { randomFrom } from '../palette.js';
import { createShrineDeer } from './shrine-deer.js';
import { createShrineLanterns } from './shrine-lanterns.js';
import { masonryZone, tiledRoof } from './temple.js';
import { cedar } from './wild-grove.js';

const { smoothstep } = MathUtils;
const pathCenter = (z) => 2.9 + 1.2 * Math.sin((z - 4) * .132) + .9 * Math.cos(z * .21);
const pathWidth = (z) => 1.24 + (1 - smoothstep(z, 6, 13)) * .68;
const trail = (x, z) => z > -4.1 ? Math.abs(x - pathCenter(z)) - pathWidth(z) + 1.25 : 9;

function heightAt(x, z) {
  const edge = smoothstep(Math.abs(x - 1), 9, 35);
  const front = smoothstep(z, 8, 16);
  const open = front * smoothstep(Math.abs(x - pathCenter(z)), 1.1, 4.6);
  const back = (1 - smoothstep(z, -38, -17));
  const folds = .25 * Math.sin(x * .41 + z * .22) + .19 * Math.cos(x * .24 - z * .35);
  const approach = front * (.25 + .21 * Math.sin(z * .14) + .014 * (z - 14));
  const galleryTerrace = (1 - smoothstep(Math.abs(x - 13.5), 2.05, 3.2))
    * smoothstep(z, -16, -14) * (1 - smoothstep(z, 9.7, 11.7));
  const height = approach + (open + edge) * folds + edge * (2.4 + 1.25 * Math.sin(z * .13))
    + back * (3.2 + 2.1 * Math.sin(x * .1) ** 2);
  return height * (1 - galleryTerrace);
}

export const shrineViews = {
  initialView: 'forest', orbitCenter: [4, 4, 14],
  presets: {
    forest: { position: [3.4, 1.64, 29.8], target: [3.0, 2.5, 13.8], fov: 57, walk: [3.4, 29.8], terrain: true },
    threshold: { position: [4.7, 1.65, 15.75], target: [4.1, 3.0, -7.9], fov: 55, walk: [4.7, 15.75], terrain: true },
    entrance: { position: [10.1, 2.35, 9.3], target: [1.9, 3.4, -5.8], fov: 56, walk: [10.1, 9.3] },
    treeFull: { position: [10.0, 5.4, 17.5], target: [-1.2, 9.1, .5], fov: 67, walk: [8.6, 9.6],
      portraitPosition: [12.8, 7.8, 23.4] },
    ornaments: { position: [1.7, 2.70, 4.35], target: [-2.3, 3.18, .9], fov: 52, walk: [1.7, 4.35] },
    corridor: { position: [13.5, 2.20, 7.1], target: [13.2, 2.57, -11.3], fov: 52, walk: [13.5, 7.1] },
    deer: { position: [-6.8, 2.75, 15.4], target: [-11.9, 1.45, 8.1], fov: 54, walk: [-6.8, 15.4] },
  },
};

function forestZones(random) {
  const zones = [];
  const cedarRow = (x, z, tall) => [cedar, x, z, tall + random() * 6.8];
  for (const side of [-1, 1]) {
    for (const [first, last] of [[11, 24], [25, 42]]) {
      const trees = [];
      const drifts = [];
      const rocks = [];
      for (let z = first; z <= last; z += 3.35) {
        const near = pathCenter(z) + side * (3.6 + random() * 1.65);
        trees.push(cedarRow(near, z + random() * 1.35, 16.3));
        trees.push(cedarRow(near + side * (3.3 + random() * 2.7), z + 1.6, 14));
        trees.push(cedarRow(near + side * (9.7 + random() * 5.1), z - 1.8, 16));
        drifts.push([near - side * .75, z - .7, 1.6 + random() * 1.4, 1.8]);
        const rockZ = side === 1 && z === 11 ? z + 1.1 : z - .6;
        rocks.push([near + side * 2.5, rockZ, .73 + random() * 1.1, .48 + random() * .7, .75 + random() * .84]);
      }
      zones.push({ name: '参道 · 高杉', center: [side * 9, (first + last) / 2], trees, drifts, rocks });
    }
  }
  zones.push(
    { name: '神木 · 鹿野', center: [-13, 6],
      trees: [[cedar,-15.6,12,20], [cedar,-10.8,4.2,16.3], [cedar,-15.3,1.6,21], [cedar,-14,-5.4,18],
        [cedar,-22,6.8,20], [cedar,-21,-2.3,22], [cedar,-19,16.2,19], ['常绿',-8.8,-4.6,6.1],
        ['花树',-6.1,-6.25,5.65], ['花树',-12.5,1.2,5.1], ['常绿',-19,10.4,4.7],
        ['常绿',-17.1,3.9,4.1], ['常绿',-16.8,-1.6,5.05]],
      drifts: [[-11.8,4,2.1,2.4],[-15.5,13,2.65,2.45],[-7.6,6,2.0,2.3],[-8.8,-5,2.1,2.55],[-17.8,7,3.3,2.1],
        [-15.2,8.7,1.9,2],[-17.4,10.5,2.7,2.8],[-9.0,10.9,1.4,2.2],[-10.0,13.8,1.48,2.27],[-5.7,5.9,1.15,.68]],
      rocks: [[-7.6,4.15,1.2,.65,1.02],[-11.3,3.6,1.08,.83,.91],[-14.8,15,1.5,.89,1.5],[-18.8,7.6,1.5,1.12,1.4]],
    },
    { name: '朱廊 · 后林', center: [9, -17],
      trees: [[cedar,-5.1,-18.1,18], [cedar,-10,-15.5,19], [cedar,-12.5,-21.3,21], [cedar,-5.8,-25,19],
        [cedar,1.5,-22,20], [cedar,5.6,-24,22], [cedar,10.3,-22,19], [cedar,15.8,-20.1,21], [cedar,21.6,-17,19],
        [cedar,20.7,-10.55,19], [cedar,20.3,-1,17], [cedar,21.5,6,20], [cedar,25,-3.8,25],
        [cedar,23.9,-25,22], [cedar,12,-32,25], [cedar,6,-29,21], [cedar,-.4,-31,19],
        ['花树',-3.3,-8.9,5.4], ['花树',17.55,1.65,5.3], ['常绿',18,-4.5,6.3], ['常绿',16.8,-16.8,4.0],
        ['常绿',12.9,-19.1,4.3], ['常绿',10.6,-18.4,5.0], ['常绿',18.8,-11,4.9], ['常绿',19.7,-19.1,4.4]],
      drifts: [[17.5,6,2,2.1],[17.3,-5,1.2,4.5],[-5.2,-10,2,2.4],[-10,-14,2.4,2.55],[20.3,-13,3.8,4.4],
        [10.2,-4.1,.9,2.1],[11,3.8,.45,1.3],[10.4,.72,.52,1.16],[14.2,-15,2.6,1.45]],
      rocks: [[17.3,7.7,.95,.62,1.29],[17.7,-3.6,1.5,1.1,.93],[-4.9,-11.7,1.4,1.13,1.15],[-9.1,-11,1.6,.9,1.15]],
    },
    { name: '雾杉 · 深林', center: [-24, -4],
      trees: [[cedar,-26,12,21], [cedar,-28,6,23], [cedar,-30.7,-.6,21], [cedar,-26.3,-6.6,22],
        [cedar,-22,-12,21], [cedar,-25.5,-15.65,25], [cedar,-20,-19.8,18], ['常绿',-26.6,9.7,5.9],
        ['常绿',-26.7,1.1,6.3], ['常绿',-25,-4.5,5.75], ['常绿',-21,-9.3,6.6], ['常绿',-25.3,-11.6,7.2]],
      drifts: [[-20.1,.8,3.1,4],[-17.5,-7.8,3.8,3.2],[-25.5,4.6,4.2,3.2]],
      rocks: [[-20,-4.7,1.67,1.25,1.9],[-23,1.3,2.1,1.32,1.65],[-19.3,-10.4,2.1,1.48,1.58]],
    },
  );
  return zones;
}

function stoneApproach(materials, random) {
  const geometry = new PlaneGeometry(132, 134, 164, 167);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, 9);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) points.setY(i, heightAt(points.getX(i), points.getZ(i)));
  geometry.computeVertexNormals();
  const ground = new Mesh(geometry, materials.landSoil);
  ground.name = '杉林地形';
  const stone = masonryZone('不规则石板参道', materials);

  function slab(x, z, rx, rz) {
    const angle = (random() - .5) * .23;
    const scale = Array.from({ length: 9 }, () => .88 + random() * .15);
    scale[8] = scale[0];
    const center = heightAt(x, z);
    stone.surface('landStone', 3, 8, (u, v) => {
      const t = u * Math.PI * 2 + angle;
      const perimeter = scale[Math.round(u * 8)];
      const r = Math.min(v * 1.63, 1) * (v === 1 ? 1 : .98);
      const px = x + Math.cos(t) * rx * r * perimeter;
      const pz = z + Math.sin(t) * rz * r * perimeter;
      const surface = heightAt(px, pz);
      const y = Math.max(center - .21, surface) + (v < 1 ? .052 : -.042);
      return [px, y, pz];
    });
  }

  for (let z = -4.23, row = 0; z < 41; z += .73, row++) {
    const width = pathWidth(z);
    const lanes = row % 3 ? 4 : 3;
    for (let i = 0; i < lanes; i++) {
      slab(pathCenter(z) + ((i + .5) / lanes * 2 - 1) * width + (random() - .5) * .08,
        z + (random() - .5) * .17, width / lanes * (.93 + random() * .16), .38 + random() * .10);
    }
  }
  for (let i = 0; i < 280; i++) {
    const x = -6.3 + random() * 18.1;
    const z = -5 + random() * 13.3;
    if (trail(x,z) < 1.12 || (x + 2.6) ** 2 + (z - .67) ** 2 < 7.5) continue;
    slab(x, z, .11 + random() * .26, .095 + random() * .24);
  }
  for (let i = 0; i < 105; i++) {
    const x = 8.2 + random() * 4.28;
    const z = 5.6 + random() * 3.4;
    slab(x, z, .13 + random() * .25, .12 + random() * .15);
  }
  return { ground, path: stone.finish() };
}

function addTorii(zone, colliders) {
  const center = 3.1;
  const z = 12.05;
  for (const side of [-1, 1]) {
    const x = center + side * 2.22;
    zone.turned('stone', [x, .40, z], .54, .42, .63, 10);
    zone.bar('lacquer', [x,.47,z], [center + side * 2.12,4.14,z], .66,.66,true);
    zone.turned('tile', [x,.73,z], .35,.33,.33, 12);
    colliders.push({ minX:x-.39, maxX:x+.39, minZ:z-.39, maxZ:z+.39 });
  }
  zone.panel('lacquer', [center, 3.18, z], [5.9, .25, .29]);
  zone.panel('lacquer', [center, 3.55, z], [.43, .65, .26]);
  zone.panel('tile', [center, 3.59, z + .16], [.30, .47, .07]);
  zone.panel('bronze', [center, 3.59, z + .206], [.21, .34, .03]);
  const crest = (u, lift) => [center + u * 3.45, 4.16 + Math.abs(u) ** 3 * .37 + lift, z];
  for (let i = 0; i < 14; i++) {
    const a = i / 7 - 1;
    const b = (i + 1) / 7 - 1;
    zone.bar('lacquer', crest(a, 0), crest(b, 0), .29, .42);
    zone.bar('tile', crest(a, .19), crest(b, .19), .14, .56);
  }
}

function addShimenawa(zone,{ center,ring }) {
  const { lerp } = MathUtils;
  const cord = (t, bearing = .045) => {
    const index = Math.floor(t * ring.length);
    const a = ring[index % ring.length];
    const b = ring[(index + 1) % ring.length];
    const progress = t * ring.length - index;
    const x = lerp(a[0],b[0],progress);
    const z = lerp(a[2],b[2],progress);
    const angle = Math.atan2(z - center.z, x - center.x);
    return [x + Math.cos(angle) * bearing, lerp(a[1],b[1],progress) - .11*Math.max(0,Math.sin(angle)),
      z + Math.sin(angle) * bearing];
  };
  const rope = Array.from({length:65},(_,i)=>cord(i/64));
  for (let i = 1; i < rope.length; i++) zone.bar('rope', rope[i - 1], rope[i], .205, .205, true);
  for (let i = 0; i < 79; i++) {
    const t = i / 79;
    const start = cord(t,.139);
    const next = cord(t + .008,.126);
    zone.bar('ropeShade', [start[0], start[1] + .067, start[2]], [next[0], next[1] - .068, next[2]], .036, .037, true);
  }
  for (const [t, length] of [[.07,.69],[.225,.78],[.38,.81],[.54,.58],[.71,.63],[.88,.65]]) {
    const p = cord(t,.137);
    const angle = Math.atan2(p[2] - center.z, p[0] - center.x);
    zone.bar('rope', p, [p[0] + .02,p[1] - .14,p[2]], .026, .027, true);
    const tilt = angle - Math.PI / 2;
    // Successive folds alternate their free edge, creating the white lightning shape.
    const corners = [[-.32,0],[.36,0],[.22,.31],[.54,.31],[.07,.70],[.32,.70],[-.39,1]];
    const widths = [.128,.128,.109,.105,.097,.078,.013];
    const paper = (u, v) => {
      const index = Math.round(v * 6);
      const across = corners[index][0] * .27 + (u * 2 - 1) * widths[index];
      const fold = index % 2 * .046;
      return [p[0] + Math.cos(tilt) * across + Math.cos(angle) * fold,
        p[1] - .12 - corners[index][1] * length, p[2] - Math.sin(tilt) * across + Math.sin(angle) * fold];
    };
    zone.surface('whitePaper', 6, 1, paper);
  }
}

function shrineArchitecture(materials, random, lanterns, trunkRing) {
  const group = new Group();
  const colliders = [];
  const floorPatches = [];
  const shadowVolumes = [];
  const footing = (x,z,width,depth,y,solid=false) => {
    const bound = { minX:x-width/2,maxX:x+width/2,minZ:z-depth/2,maxZ:z+depth/2 };
    if (solid) colliders.push(bound);
    else floorPatches.push({ ...bound, y });
  };
  const column = (zone, x, z, base, top, radius) => {
    zone.turned('stone', [x,base+.095,z],radius*1.48,radius*1.3,.19,10);
    zone.turned('lacquer', [x,(base+top+.19)/2,z],radius,radius*.87,top-base-.19,12);
    zone.panel('lacquer', [x,top-.13,z], [radius*3.5,.26,radius*3.5]);
  };
  const brackets = (zone, x, z, top) => {
    for (let i = 0; i < 3; i++) {
      zone.panel(i === 0 ? 'timber' : 'lacquer',[x,top+i*.13,z],[.52 + i*.21,.14,.39 + i*.23]);
    }
  };
  function platform(zone, x,z,width,depth,y) {
    zone.panel('landStone',[x,y/2-.055,z],[width,y+.11,depth]);
    zone.panel('timber',[x,y-.057,z],[width+.09,.114,depth+.09]);
  }
  function planks(zone, x,z,width,depth,y) {
    for (let i=0; i<Math.ceil(width/.28); i++) {
      zone.panel('timber',[x-width/2+(i+.5)*.28,y-.025,z],[.271,.059,depth]);
    }
  }
  function stairs(zone,x,front,width,count,run,rise,worldX=0,worldZ=0) {
    for (let step=0; step<count; step++) {
      const y = (step + 1) * rise;
      const z = front - (step + .5) * run;
      zone.panel('landStone',[x,y*.5-.046,z],[width,y+.092,run+.025]);
      footing(x+worldX,z+worldZ,width,run+.024,y);
    }
  }

  const hallX = 4.8;
  const hallZ = -11.4;
  const hall = masonryZone('朱红本殿',materials,{ x:hallX,z:hallZ });
  platform(hall,0,0,11.5,8.4,.84);
  planks(hall,0,2.15,11.3,4.02,.843);
  stairs(hall,0,6.35,5.2,5,.43,.168,hallX,hallZ);
  for (const x of [-4.95,-2.46,0,2.46,4.95]) {
    for (const z of [-3.28,3.20]) {
      column(hall,x,z,.84,4.41,.22);
      brackets(hall,x,z,4.25);
      if (z > 0) footing(hallX+x,hallZ+z,.48,.48,0,true);
    }
  }
  for (const z of [-3.3,-.78,3.24]) {
    hall.panel('lacquer',[0,4.23,z],[11.3,.38,.33]);
    hall.panel('wall',[0,3.91,z],[10.6,.16,.29]);
  }
  for (const x of [-4.98,4.98]) {
    hall.panel('wall',[x,2.40,-1.38],[.28,3.13,4.10]);
    for (let beam=0;beam<6;beam++) hall.panel('lacquer',[x,1.28+beam*.52,-1.38],[.37,.12,4.19]);
  }
  hall.panel('wall',[0,2.33,-3.32],[10.17,2.97,.25]);
  for (const x of [-3.75,-1.25,1.25,3.75]) {
    hall.panel('wall',[x,2.65,-.65],[2.32,2.42,.135]);
    hall.panel('tile',[x,1.34,-.55],[2.40,.72,.14]);
    for (let slat=0;slat<10;slat++) hall.panel('lacquer',[x-.99+slat*.22,2.59,-.54],[.047,2.40,.097]);
    for (let rail=0;rail<5;rail++) hall.panel('lacquer',[x,1.49+rail*.552,-.49],[2.43,.077,.110]);
    for (const edge of [-1.21,1.21]) hall.panel('lacquer',[x+edge,2.65,-.49],[.145,2.52,.18]);
  }
  for (const z of [-3.68,3.67]) {
    for (let i=0;i<31;i++) {
      const x=(i-15)*.36;
      hall.bar('lacquer',[x,4.34,z*.79],[x,4.57,z],.10,.093);
    }
  }
  const roof = { width:13.8, depth:9.4, eave:4.71, rise:2.63, endInset:2.11, lift:.45, pairs:44, courses:13 };
  tiledRoof(hall,roof,random);
  // The little forward gable sits on the sweep of the main roof.
  const porch = masonryZone('本殿前唐破风',materials,{x:hallX,z:hallZ+3.88});
  const rim = (u,v,lift=0) => [u*2.45,5.03 + (1-u*u)**1.7*.88 + Math.abs(u)**5*.20 + v*.78 + lift,1.20-v*3.0];
  porch.surface('tile', 9, 26, (u,v)=>rim(u*2-1,v));
  porch.surface('timber', 7, 23, (u,v)=>rim(u*2-1,v,-.12), true);
  for (let i=0;i<24;i++) {
    const u = i/12 - 1;
    const v = (i+1)/12 - 1;
    porch.bar('tile',rim(u,0,.065),rim(v,0,.065),.146,.21);
    porch.bar('lacquer',rim(u,0,-.17),rim(v,0,-.17),.19,.16);
    porch.bar('wall',rim(u,0,-.29),rim(v,0,-.29),.078,.14);
    porch.bar('tile',rim((u+v)*.5,0,.08),rim((u+v)*.5,1,.07),.07,.071,true);
  }
  group.add(hall.finish(),porch.finish());
  footing(hallX,hallZ,11.51,8.42,.84);
  footing(hallX,hallZ-1.9,10.2,3.5,0,true);
  footing(hallX-3.98,hallZ+4.24,2.75,.25,0,true);
  footing(hallX+3.98,hallZ+4.24,2.75,.25,0,true);
  for (const side of [-1,1]) {
    lanterns.hanging(hallX+side*3.55,4.31,hallZ+2.91,.98);
    lanterns.hanging(hallX+side*1.39,4.31,hallZ+2.99,.79);
  }
  shadowVolumes.push({ minX:hallX-6.8,maxX:hallX+6.8,minZ:hallZ-4.5,maxZ:hallZ+4.55,minY:4.65,maxY:5.6 });

  const eastX = 13.5;
  const eastZ = -2.56;
  const gallery = masonryZone('朱红灯廊',materials,{x:eastX,z:eastZ,turn:Math.PI/2});
  platform(gallery,0,0,21.5,3.65,.36);
  planks(gallery,0,0,21.4,3.53,.369);
  for (let bay=0;bay<=10;bay++) {
    const x=-10.3+bay*2.06;
    for (const side of [-1,1]) {
      const z=side*1.57;
      column(gallery,x,z,.36,3.91,.144);
      brackets(gallery,x,z,3.72);
      footing(eastX+z,eastZ-x,.34,.34,0,true);
    }
    if (bay===10) continue;
    for (const side of [-1,1]) {
      lanterns.hanging(eastX+side*.74,3.85,eastZ-x-.91,.76 + (bay%3)*.067);
    }
  }
  for (const z of [-1.60,1.60]) {
    gallery.panel('lacquer',[0,3.62,z],[21.1,.38,.225]);
    gallery.panel('timber',[0,1.21,z],[20.81,.09,.18]);
    gallery.panel('lacquer',[0,.62,z],[20.88,.19,.168]);
    for(let i=0;i<73;i++) gallery.panel('lacquer',[(i-36)*.283,.90,z],[.062,.64,.073]);
  }
  // Staggered dark rafters are visible above the lamps.
  for (let i=0;i<81;i++) {
    const x=(i-40)*.264;
    gallery.bar('lacquer',[x,4.47,0],[x,3.94,-2.13],.088,.094);
    gallery.bar('lacquer',[x,4.47,0],[x,3.94,2.13],.088,.094);
  }
  tiledRoof(gallery,{width:22.8,depth:4.85,eave:4.16,rise:1.32,endInset:1.55,lift:.33,pairs:70,courses:8},random);
  const galleryStair = masonryZone('灯廊石阶',materials);
  stairs(galleryStair,eastX,8.95,3.62,3,.25,.12);
  group.add(gallery.finish(),galleryStair.finish());
  footing(eastX,eastZ,3.65,21.52,.36);
  for(const x of [eastX-1.60,eastX+1.60]) footing(x,eastZ,.17,20.74,0,true);
  shadowVolumes.push({ minX:eastX-2.1,maxX:eastX+2.1,minZ:-13.4,maxZ:8.62,minY:4.05,maxY:4.52 });

  const entry = masonryZone('朱红鸟居',materials);
  const trunkDecor = masonryZone('神木注连绳',materials);
  addTorii(entry,colliders);
  addShimenawa(trunkDecor,trunkRing);
  group.add(entry.finish());
  return { group, colliders, floorPatches, shadowVolumes, trunkDecor: trunkDecor.finish() };
}

export function createShrineScene(materials, seed, trunkRing) {
  const random = randomFrom(seed);
  const rope = materials.wall.clone();
  for (const [uniform, color] of Object.entries({uShade:'#6e634a',uBlue:'#827556',uLight:'#debd7b',uGold:'#f1d198'})) {
    rope.uniforms[uniform] = { value: rope.uniforms[uniform].value.clone().set(color) };
  }
  const whitePaper = materials.paper.clone();
  for (const [uniform, color] of Object.entries({uShade:'#b8bbab',uBlue:'#9faeb0',uLight:'#f7ebd1',uGold:'#ffefcc'})) {
    whitePaper.uniforms[uniform] = { value: whitePaper.uniforms[uniform].value.clone().set(color) };
  }
  for (const material of [rope,whitePaper]) {
    // Use the same live dusk, lamp atlas and art controls as the surrounding materials.
    for (const [key, uniform] of Object.entries(materials.wall.uniforms)) {
      if (!['uShade','uBlue','uLight','uGold'].includes(key)) material.uniforms[key] = uniform;
    }
  }
  whitePaper.side = DoubleSide;
  const props = { ...materials, rope, ropeShade: materials.timber, whitePaper };
  const lanterns = createShrineLanterns(materials);
  const { group, colliders, floorPatches, shadowVolumes, trunkDecor } = shrineArchitecture(props,random,lanterns,trunkRing);
  const addLamp = (x,z,scale) => {
    lanterns.stone(x,heightAt(x,z)-.01,z,scale);
    const r=.39*scale;
    colliders.push({minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r});
  };
  for(let i=0;i<17;i++) for(const side of [-1,1]) {
    const z = 11.25 + i*1.70 + (side === -1 ? .12 + random()*.22 : random()*.12);
    if (Math.abs(z-12.05)<.51) continue;
    addLamp(pathCenter(z)+side*(1.89 + random()*.40),z,.69+random()*.31+(i%5===2 ? .15 : 0));
    if (i>2) addLamp(pathCenter(z)+side*(3.03+random()*.62),z+.44,.58+random()*.30);
  }
  for(const [x,z,scale] of [[.71,8.7,1.05],[6.53,9.02,1.0],[-6.11,3.95,.91],[-5.5,-2.77,1.14],[-6.5,-.72,.75],
    [-3.74,-3.59,.77],[.52,-1.98,1.06],[8.52,-3.12,1.10],[1.0,-5.21,1.03],[8.84,-5.37,.98],[10.4,7.8,.86],
    [16.31,7.8,.89],[-7.5,9.5,.70],[-7.81,11.5,.68]]) addLamp(x,z,scale);
  const lamps = lanterns.finish();
  const { ground, path } = stoneApproach(materials,random);
  const deer = createShrineDeer(heightAt, materials);
  group.add(ground,path,lamps.group,deer.group);
  return {
    group, colliders, floorPatches, shadowVolumes, trunkDecor, light: lamps.light,
    groveLayout: { zones:forestZones(random),heightAt,trailAt:trail,lakeAt:()=>2,petalSources:[[-6.1,4.8,-6.25],[17.55,4.2,1.65]] },
    navigation: { limits:{minX:-22,maxX:21,minZ:-18,maxZ:41.5}, ground:heightAt,
      walkable:(x,z)=>z<11 || Math.abs(x-pathCenter(z))<11.3 },
    sound: { stoneAt:(x,z)=>trail(x,z)<1.28 || (x>10.4&&x<16.5&&z<9), hasWater:false, bell:[4.8,3.8,-10.1] },
    update(time,dusk) { lamps.update(dusk); deer.update(time); },
    info: () => ({ stoneLanterns:lamps.stoneCount,hangingLanterns:lamps.hangingCount, deer:deer.count }),
  };
}
