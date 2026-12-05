import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DataTexture, DoubleSide,
  ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh, Path, ShaderMaterial,
  Shape, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
} from 'three';
import { LIGHT_MIN, LIGHT_SPAN } from '../dapple.js';
import { randomFrom, SUN_DIRECTION } from '../palette.js';
import { windFieldGLSL } from '../wind.js';

const kinds = new Set(['plaque', 'paper', 'ribbon', 'bell', 'knot']);
const inscriptions = ['平安喜乐', '长乐未央', '人间皆安', '家和岁安', '万事顺遂', '山河无恙', '心愿如初', '岁岁常安'];
const palette = {
  cord: ['#8e221f', '#ac3327', '#a92823'],
  ribbon: ['#bd3d29', '#c64030', '#aa2d22', '#cd4e31', '#982c24', '#b9302b'],
  referenceSilk: ['#b2291e', '#d94b32', '#a12b25', '#c63823', '#e86b45', '#83382e', '#b75042'],
  rim: ['#803f26', '#905131', '#9b5630'],
  timber: ['#c0854b', '#cc985e', '#b57547', '#d6a169'],
  paper: ['#e6cda0', '#f0dbb4', '#ead3a9'],
  brass: ['#9c7839', '#b18d53', '#795a36'],
  gold: ['#c89955', '#dba96b', '#d8b079'],
};
const down = new Vector3(0, -1, 0);
const playerPlaqueSize = { width: .34, height: .63 };
export const anonymousNickname = '佚名';
export const plaqueStyles = Object.freeze({
  cedar: { label: '桐木', face: '#c99259', rim: '#88502f' },
  walnut: { label: '深木', face: '#a37452', rim: '#684536' },
  cinnabar: { label: '朱漆', face: '#be6850', rim: '#853b32' },
});

function clonePoint(value, size) {
  if (!Array.isArray(value) || value.length !== size || !value.every(Number.isFinite)) return null;
  return Object.freeze(value.slice());
}

function mountRegistry(points) {
  const mounts = new Map();
  for (const point of points) {
    const position = clonePoint(point.position, 3);
    const tangent = clonePoint(point.tangent, 3);
    const wind = clonePoint(point.wind, 4);
    const ring = Array.isArray(point.ring) ? point.ring.map((corner) => clonePoint(corner, 3)) : null;
    if (typeof point.id !== 'string' || !point.id.trim() || mounts.has(point.id) ||
      !position || !tangent || !wind || Math.hypot(...tangent) < 0.1 ||
      !Number.isFinite(point.radius) || point.radius <= 0 || wind[3] < 0) {
      throw new Error(`无效的祈愿挂载点 ${point.id ?? ''}`);
    }
    mounts.set(point.id, Object.freeze({
      id: point.id, position, tangent, radius: point.radius, wind,
      featured: Boolean(point.featured), reserved: Boolean(point.reserved), support: Boolean(point.support),
      decoration: kinds.has(point.decoration) ? point.decoration : null,
      ring: ring?.length >= 3 && ring.every(Boolean) ? Object.freeze(ring) : null,
    }));
  }
  return mounts;
}

function seededOfferings(mounts, seed, version) {
  const random = randomFrom(seed);
  const available = [...mounts.values()].filter((point) => !point.reserved && !point.support);
  const featured = available.find((point) => point.featured);
  const planned = available.filter((point) => point.decoration && point !== featured);
  const others = available.filter((point) => point !== featured && !point.decoration);
  const taller = version >= 2;
  const selected = featured ? [featured] : [];
  const ordered = others.map((point) => {
    const [x, y, z] = point.position;
    const hangingBand = taller ? 7.15 : 5.0;
    return { point, weight: random() + Math.max(-0.25, Math.min(.25, z * .08)) - Math.max(0, y - hangingBand) * .05 - Math.abs(x - .25) * .012 };
  }).sort((a, b) => b.weight - a.weight);
  for (const { point } of ordered) {
    if (selected.length >= (taller ? 47 : 19)) break;
    if (selected.some(({ position }) => Math.hypot(...position.map((axis, i) => axis - point.position[i])) < .44)) continue;
    selected.push(point);
  }
  const sequence = taller
    ? ['plaque','ribbon','paper','plaque','ribbon','plaque','paper','ribbon','paper','plaque','ribbon','bell','paper','knot']
    : ['plaque', 'ribbon', 'paper', 'ribbon', 'plaque', 'bell', 'ribbon', 'paper',
    'plaque', 'ribbon', 'knot', 'ribbon', 'plaque', 'paper', 'ribbon', 'bell', 'plaque', 'ribbon', 'paper'];
  return [...selected, ...planned].map((point, index) => {
    const kind = point.decoration ?? sequence[index % sequence.length];
    const ink = kind === 'plaque' || kind === 'paper';
    return Object.freeze({
      mountId: point.id, kind, pairedSilk: point.featured, longSilk: version === 4,
      text: ink ? inscriptions[index % inscriptions.length] : '',
    });
  });
}

function printAtlas(records, player = false) {
  if (typeof document === 'undefined') {
    const texture = new DataTexture(new Uint8Array(4), 1, 1);
    texture.needsUpdate = true;
    return { texture, slots: new Map() };
  }
  const prints = new Map();
  for (const { kind, text, mountId, nickname, createdOn } of records) {
    if (kind === 'plaque' || kind === 'paper') prints.set(`${kind}/${text}`, { kind, text });
    if (player) prints.set(`back/${mountId}`, { back: true, nickname, createdOn });
  }
  const canvas = document.createElement('canvas');
  const tileWidth = 128;
  const tileHeight = 224;
  const columns = 8;
  canvas.width = columns * tileWidth;
  canvas.height = 2 ** Math.ceil(Math.log2(Math.max(256, Math.ceil(prints.size / columns) * tileHeight)));
  const context = canvas.getContext('2d');
  const slots = new Map();
  const font = '"KaiTi", "STKaiti", "Kaiti SC", "Songti SC", "SimSun", serif';
  [...prints.entries()].forEach(([key, { kind, text, back, nickname, createdOn }], index) => {
    const x = (index % columns) * tileWidth;
    const y = Math.floor(index / columns) * tileHeight;
    const wood = kind === 'plaque';
    slots.set(key, [(x + 3) / canvas.width, (canvas.height - y - tileHeight + 3) / canvas.height,
      (tileWidth - 6) / canvas.width, (tileHeight - 6) / canvas.height]);
    context.save();
    context.translate(x + 3, y + 3);
    const w = tileWidth - 6;
    const h = tileHeight - 6;
    if (back) {
      const glyphs = Array.from(nickname?.trim() || anonymousNickname);
      const lines = glyphs.length > 6 ? [glyphs.slice(0, 6).join(''), glyphs.slice(6).join('')] : [glyphs.join('')];
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = 'rgba(65,26,22,.98)';
      context.font = `bold 23px ${font}`;
      lines.forEach((line, row) => context.fillText(line, w * .5, h * (.41 + row * .133), w * .82));
      if (createdOn) {
        context.font = `bold 16px ${font}`;
        context.fillText(createdOn, w * .5, h * (lines.length === 2 ? .70 : .61), w * .82);
      }
      context.restore();
      return;
    }
    context.strokeStyle = wood ? 'rgba(240,185,106,.61)' : 'rgba(177,66,46,.58)';
    context.lineWidth = wood ? 1.9 : 1.35;
    context.strokeRect(w * .145, h * .11, w * .71, h * .83);
    if (wood) {
      // Open clouds above the inscription and a cinnabar name seal below it.
      context.strokeStyle = 'rgba(130,46,30,.78)';
      context.lineWidth = 2.3;
      for (const mirror of [-1, 1]) {
        context.beginPath();
        context.moveTo(w * .5 + mirror * 31, h * .165);
        context.bezierCurveTo(w * .5 + mirror * 12, h * .205, w * .5 + mirror * 12, h * .108, w * .5 + mirror * 2, h * .164);
        context.stroke();
      }
    }
    const glyphs = Array.from(text);
    context.fillStyle = wood ? 'rgba(65,26,22,.98)' : 'rgba(103,41,31,.92)';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    if (player && glyphs.length) {
      const lines = glyphs.length > 6 ? [glyphs.slice(0, 6), glyphs.slice(6)] : [glyphs];
      const isPunctuation = glyph => '，。、；：！？,.!?;:'.includes(glyph);
      const advance = glyph => isPunctuation(glyph) ? .55 : 1;
      const longest = Math.max(...lines.map(line => line.reduce((length, glyph) => length + advance(glyph), 0)));
      const step = h * .585 / Math.max(4, longest);
      const fontSize = Math.min(32, step * 1.12);
      context.font = `bold ${fontSize}px ${font}`;
      lines.forEach((line, column) => {
        const centerX = w * (lines.length === 1 ? .5 : column === 0 ? .66 : .34);
        let top = h * .225;
        for (const glyph of line) {
          const height = step * advance(glyph);
          context.fillText(glyph, centerX + (isPunctuation(glyph) ? fontSize * .16 : 0), top + height / 2, fontSize * 1.12);
          top += height;
        }
      });
    } else {
      const rows = Math.min(glyphs.length, 6);
      const fontSize = rows > 4 ? 25 : wood ? 30 : 28;
      context.font = `bold ${fontSize}px ${font}`;
      glyphs.forEach((glyph, i) => {
        const column = Math.floor(i / 6);
        const line = i % 6;
        const centerX = glyphs.length > 6 ? w * (column === 0 ? .65 : .36) : w * .5;
        const centerY = h * (.267 + line * .55 / Math.max(4, rows));
        context.save();
        context.translate(centerX + Math.sin(i * 4 + index) * 1.4, centerY);
        context.rotate(Math.sin(i * 5.1 + index) * .095);
        context.fillText(glyph, 0, 0, fontSize * 1.19);
        context.restore();
      });
    }
    context.fillStyle = 'rgba(153,44,35,.89)';
    context.fillRect(w * .61, h * .826, wood ? 20 : 17, wood ? 21 : 18);
    context.fillStyle = 'rgba(255,221,164,.86)';
    context.font = `bold ${wood ? 16 : 13}px ${font}`;
    context.fillText('福', w * .61 + (wood ? 10 : 8.5), h * .826 + (wood ? 11 : 9));
    context.restore();
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, slots };
}

const vertexShader = /* glsl */`
  uniform float uTime;
  attribute vec4 aWind;
  attribute vec3 aPivot;
  attribute vec3 aPigment;
  // Rigid sway mode, bend weight, phase, palette family.
  attribute vec4 aStyle;
  attribute vec2 aPrint;
  #ifdef PLAYER_PLAQUES
  uniform float uHang;
  attribute float aHanging;
  #endif
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vPigment;
  varying vec4 vPaint;
  varying vec2 vPrint;
  ${windFieldGLSL}

  vec3 swing(vec3 p, vec3 angle) {
    vec3 cs = cos(angle), sn = sin(angle);
    p.xz = mat2(cs.y, -sn.y, sn.y, cs.y) * p.xz;
    p.yz = mat2(cs.x, sn.x, -sn.x, cs.x) * p.yz;
    p.xy = mat2(cs.z, sn.z, -sn.z, cs.z) * p.xy;
    return p;
  }

  void main() {
    vec3 p = position;
    vec3 n = normal;
    vec3 breeze = groveWind(aWind.xyz, uTime);
    float mode = aStyle.x;
    float bend = aStyle.y;
    float phase = aStyle.z;
    if (mode > .5) {
      float response = mode < 1.5 ? .41 : mode < 2.5 ? .82 : mode < 3.5 ? 1.23 : .31;
      float floatPitch = sin(uTime * (mode < 1.5 ? .86 : 1.17) + phase);
      float floatTurn = sin(uTime * (mode < 1.5 ? .65 : 1.34) + phase * 1.31);
      vec3 angle = response * vec3(breeze.z * .57 + floatPitch * .076,
        breeze.x * .58 + floatTurn * .12, breeze.x * 1.16 + floatPitch * .075);
      p = aPivot + swing(position - aPivot, angle);
      n = swing(normal, angle);
      if (mode > 1.5 && mode < 3.5) {
        float flutter = sin(uTime * 2.05 - bend * 5.3 + phase)
          * (.68 + .32 * sin(uTime * .94 + phase));
        p.x += bend * bend * (breeze.x * .45 + flutter * (mode > 2.5 ? .116 : .041));
        p.z += bend * bend * (breeze.z * .31 + flutter * (mode > 2.5 ? .100 : .061));
      }
    }
    p += breeze * aWind.w;
    #ifdef PLAYER_PLAQUES
    p += aHanging * (1.0 - uHang) * vec3(.52, -1.15, .72);
    #endif
    #ifdef TRANSFORMED_TREE
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vNormal = transpose(mat3(viewMatrix)) * normalMatrix * n;
    #else
      vWorld = position;
      vNormal = n;
    #endif
    vPigment = aPigment;
    vPaint = vec4(uv, aStyle.w, phase);
    vPrint = aPrint;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */`
  uniform sampler2D uBrush;
  uniform sampler2D uInk;
  uniform sampler2D uDapple;
  uniform float uUseDapple;
  uniform bool uIllustrated;
  uniform float uDusk;
  uniform vec3 uSun;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vPigment;
  varying vec4 vPaint;
  varying vec2 vPrint;

  void main() {
    float family = vPaint.z;
    vec2 uv = vPaint.xy;
    vec2 press = uv * (family > 1.5 && family < 2.5 ? vec2(1.18, .33) : vec2(.78, .54));
    press += fract(vPaint.w * vec2(.702, .589));
    vec3 rough = texture2D(uBrush, press).rgb;
    vec3 fiber = texture2D(uBrush, press * 3.15 + vec2(.22,.38)).rgb;
    float pigment = .88 + rough.r * .16 + rough.g * .16 + fiber.b * .13;
    float facing = dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), uSun);
    vec2 ray = vWorld.xz - vWorld.y * uSun.xz / uSun.y;
    vec4 layers = texture2D(uDapple, (ray - vec2(${LIGHT_MIN.toFixed(1)})) / ${LIGHT_SPAN.toFixed(1)});
    float light = mix(layers.r, layers.g, smoothstep(1.2, 3.85, vWorld.y));
    light = mix(light, layers.b, smoothstep(4.0, 7.3, vWorld.y));
    light = mix(light, layers.a, smoothstep(7.5, 10.9, vWorld.y));
    light = mix(.84, light, uUseDapple);
    light *= smoothstep(-.48, .92, facing + rough.g * .19);
    vec3 painted = vPigment;
    if (family < 1.5) {
      vec3 blueRed = painted * vec3(.84,.61,.94) + vec3(.033,.011,.016);
      vec3 sunRed = painted * vec3(1.34,1.40,1.12) + vec3(.047,.010,0.0);
      painted = mix(blueRed, sunRed, .24 + .66 * light);
      if (family > .5) {
        float selvedge = 1.0 - smoothstep(.035, .092, min(uv.x, 1.0 - uv.x));
        painted *= 1.0 - selvedge * .25;
        painted = mix(painted, sunRed, pow(max(0.0, facing), 5.0) * rough.r * .46);
      }
    } else if (family > 3.5) {
      vec3 wornBrass = mix(painted * .67, vec3(.27,.395,.294) * painted, rough.r * rough.g * .55);
      painted = mix(wornBrass, painted * 1.52, .21 + .62 * light);
    } else {
      if (vPrint.x >= 0.0) {
        vec4 ink = texture2D(uInk, vPrint);
        painted = mix(painted, ink.rgb, ink.a * (.87 + fiber.g * .13));
      }
      vec3 cool = painted * vec3(.70,.70,.87) + .026 * vec3(.75,.60,1.0);
      painted = mix(cool, painted * vec3(1.27,1.19,1.06), .28 + .68 * light);
    }
    if (uIllustrated) {
      painted = mix(vPigment, painted, .58) * (.94 + .10 * rough.g);
      if (vPrint.x >= 0.0) {
        vec4 ink = texture2D(uInk, vPrint);
        painted = mix(painted, ink.rgb * .85, ink.a);
      }
      pigment = .96 + rough.r * .10;
    }
    gl_FragColor = vec4(painted * pigment * mix(vec3(1.0), vec3(.40,.47,.64), uDusk), 1.0);
    #include <colorspace_fragment>
  }
`;

function batchGeometry(player = false) {
  const positions = [], normals = [], texcoords = [], winds = [], pivots = [];
  const colors = [], styles = [], prints = [], indices = [], hanging = [];

  function add(geometry, {
    pivot, wind, phase, color, mode = 0, family = 0, yaw = 0, slot = null, bend = null,
    printUv = null, animate = false,
  }) {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const start = positions.length / 3;
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
      positions.push(pivot.x + x * cosine + z * sine, pivot.y + y, pivot.z + z * cosine - x * sine);
      normals.push(nx * cosine + nz * sine, ny, nz * cosine - nx * sine);
      const u = uv ? uv.getX(i) : .5;
      const v = uv ? uv.getY(i) : .5;
      texcoords.push(u, v);
      winds.push(...(typeof wind === 'function' ? wind(u) : wind));
      pivots.push(pivot.x, pivot.y, pivot.z);
      colors.push(color.r, color.g, color.b);
      styles.push(mode, bend ? bend(y, u, v) : 0, phase, family);
      if (player) hanging.push(Number(animate));
      const printed = slot && printUv?.(x, y, z, nz, u, v);
      if (printed) prints.push(slot[0] + printed[0] * slot[2], slot[1] + printed[1] * slot[3]);
      else prints.push(-1, -1);
    }
    if (geometry.index) {
      for (const index of geometry.index.array) indices.push(start + index);
    } else {
      for (let i = 0; i < position.count; i++) indices.push(start + i);
    }
    geometry.dispose();
  }

  function finish() {
    const mesh = new BufferGeometry();
    for (const [name, data, width] of [
      ['position', positions, 3], ['normal', normals, 3], ['uv', texcoords, 2],
      ['aWind', winds, 4], ['aPivot', pivots, 3], ['aPigment', colors, 3], ['aStyle', styles, 4], ['aPrint', prints, 2],
    ]) {
      mesh.setAttribute(name, new Float32BufferAttribute(data, width));
    }
    mesh.setIndex(indices);
    if (player) mesh.setAttribute('aHanging', new Float32BufferAttribute(hanging, 1));
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += player ? 1.7 : .6;
    return mesh;
  }

  return { add, finish };
}

function tube(points, thickness, along = 14, across = 5, closed = false) {
  const curve = new CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new Vector3(...p) : p)), closed);
  return new TubeGeometry(curve, along, thickness, across, closed);
}

function wovenStrip(length, width, side, phase, paper = false, drift = .21) {
  const positions = [], texcoords = [], indices = [];
  const rows = paper ? 12 : 20;
  const columns = 6;
  for (let row = 0; row <= rows; row++) {
    const along = row / rows;
    for (let column = 0; column <= columns; column++) {
      const across = column / columns;
      const u = across - .5;
      const narrowing = paper ? .87 + .1 * Math.sin(along * Math.PI)
        : .56 + .39 * Math.sin(along * 2.33) + .10 * Math.cos(along * 7.3 + phase);
      const span = u * width * narrowing * (paper ? 1 : .78 + .22 * Math.cos(along * 5.5 + phase));
      const taper = paper ? along * along * (.91 + .09 * Math.sin(across * 5)) : along;
      const notch = !paper && row === rows ? (.5 - Math.abs(u)) * width * .62 : 0;
      const height = -length * (along - (paper ? 0 : .045 * along ** 3)) + notch;
      const bow = (paper ? .036 : .105) * Math.sin(along * 4.65 + phase) * along;
      const crease = Math.sin(across * Math.PI * 2.7 + along * 6.3 + phase) * width * (paper ? .075 : .21);
      const tx = paper ? 0 : side * (width * .34 + length * taper * drift);
      positions.push(span + tx * (paper ? 0 : Math.min(1, along * 5.5)), height,
        bow + crease * Math.min(1, along * 9) + .042 * along * side);
      texcoords.push(across, 1 - along);
      if (row === rows || column === columns) continue;
      const ix = row * (columns + 1) + column;
      indices.push(ix, ix + columns + 1, ix + 1, ix + 1, ix + columns + 1, ix + columns + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(texcoords, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function ropeProfile(point, branch, radial, across, cordWidth) {
  const ring = point.ring?.map((corner) => {
    const offset = new Vector3(...corner).sub(branch);
    return [offset.dot(radial), offset.dot(across)];
  });
  const nominal = point.radius * 1.045 + cordWidth * .5;
  if (!ring) return () => nominal;

  return (cosine, sine) => {
    let boundary = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      const neighbour = ring[(i + 1) % ring.length];
      const dx = neighbour[0] - x, dy = neighbour[1] - y;
      const divisor = cosine * dy - sine * dx;
      if (Math.abs(divisor) < .00001) continue;
      const along = (x * sine - y * cosine) / divisor;
      const radius = (x * dy - y * dx) / divisor;
      if (along >= 0 && along <= 1 && radius > 0) boundary = Math.min(boundary, radius);
    }
    return Number.isFinite(boundary) ? boundary + cordWidth * .54 : nominal;
  };
}

function addAssembly(batch, point, spec, slot, random, backSlot = slot) {
  const { kind } = spec;
  const chapter = 7 + random() * 37;
  const branch = new Vector3(...point.position);
  const axis = new Vector3(...point.tangent).normalize();
  const radial = down.clone().addScaledVector(axis, -down.dot(axis)).normalize();
  if (radial.lengthSq() < .05) radial.set(0, 0, 1).addScaledVector(axis, -axis.z).normalize();
  const across = new Vector3().crossVectors(axis, radial).normalize();
  const cordWidth = Math.min(.019, Math.max(.007, point.radius * .118));
  const radiusOf = ropeProfile(point, branch, radial, across, cordWidth);
  const downDistance = radiusOf(1, 0) + cordWidth * 1.25;
  const pivot = branch.clone().addScaledVector(radial, downDistance);
  const yaw = spec.yaw ?? (point.featured ? .13 : (random() - .5) * (spec.referenceSilk ? Math.PI : 1.77));
  const finish = Object.hasOwn(plaqueStyles, spec.style) ? plaqueStyles[spec.style] : null;
  const pick = (family) => new Color(finish && family === 'rim' ? finish.rim : finish && family === 'timber'
    ? finish.face : palette[family][Math.floor(random() * palette[family].length)]);
  const same = { pivot, wind: point.wind, phase: chapter, yaw, animate: spec.animate };
  const binder = { ...same, color: pick('cord') };
  const wrap = [];
  const turns = spec.referenceSilk ? 1.27 : point.featured ? 2.17 : 1.89;
  const wrapSamples = spec.referenceSilk ? 30 : point.ring ? 65 : 41;
  for (let i = 0; i <= wrapSamples; i++) {
    const t = i / wrapSamples;
    const angle = Math.PI * 2 * (t * turns - (turns - Math.floor(turns)));
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const radius = radiusOf(cosine, sine);
    wrap.push(radial.clone().multiplyScalar(cosine * radius - downDistance)
      .addScaledVector(across, sine * radius)
      .addScaledVector(axis, (t - .55) * cordWidth * 5.4));
  }
  wrap.push(new Vector3());
  batch.add(tube(wrap, cordWidth, spec.referenceSilk ? 24 : point.ring ? 52 : 36, 6), { ...binder, yaw: 0 });
  batch.add(tube([[-cordWidth * 1.24, .011, .004], [0, .016, .017],
    [cordWidth * .9, 0, .009], [.001, -.012, 0], [-cordWidth * 1.24, .011, .004]],
  cordWidth * .63, 10), binder);

  const freeSlack = point.featured ? .44 : .19 + random() * .29;
  const slack = spec.longSilk ? Math.min(freeSlack, Math.max(.08, pivot.y - 3.18)) : freeSlack;
  const mode = kind === 'plaque' ? 1 : kind === 'paper' ? 2 : 4;
  const suspended = { ...same, mode };
  const baseSilkLength = point.featured ? 1.16 : .50 + random() * .99;
  const silkLength = spec.referenceSilk ? Math.max(.16, Math.min(pivot.y - .55, .43 + random() ** .82 * 2.0))
    : spec.longSilk ? Math.min(baseSilkLength * 1.65, pivot.y - 2.47) : baseSilkLength;
  const silkWidth = (point.featured ? .118 : .062 + random() * .074) * (spec.referenceSilk ? 1.3 : spec.longSilk ? 1.22 : 1);
  if (kind === 'ribbon' || spec.pairedSilk) {
    for (const side of [-1, 1]) {
      const length = silkLength * (side > 0 ? 1 : .54 + random() * .34);
      const ribbon = wovenStrip(length, silkWidth * (side > 0 ? 1 : .82), side, random() * 7, false,
        spec.referenceSilk ? .012 + random() ** 2 * .12 : undefined);
      batch.add(ribbon, { ...same, color: pick(spec.referenceSilk ? 'referenceSilk' : 'ribbon'), mode: 3, family: 1, bend: (y) => Math.min(1, -y / length) });
    }
  }

  let lowerTip = 0;
  if (kind === 'plaque') {
    const width = spec.playerPlaque ? playerPlaqueSize.width : point.featured ? .41 : .26 + random() * .10;
    const height = spec.playerPlaque ? playerPlaqueSize.height : point.featured ? .75 : .50 + random() * .15;
    const half = width / 2;
    const top = -slack + .052;
    const bottom = top - height;
    const depth = point.featured ? .036 : .023;
    const holeY = top - .065;
    const shape = new Shape();
    shape.moveTo(-half * .87, bottom + .015);
    shape.lineTo(-half, bottom + .050);
    shape.lineTo(-half, top - .12);
    shape.quadraticCurveTo(-half * .94, top - .078, -half * .78, top - .064);
    shape.quadraticCurveTo(-half * .46, top - .045, -half * .40, top - .019);
    shape.quadraticCurveTo(0, top + .014, half * .44, top - .021);
    shape.quadraticCurveTo(half * .47, top - .047, half * .79, top - .064);
    shape.quadraticCurveTo(half, top - .093, half, top - .126);
    shape.lineTo(half, bottom + .047);
    shape.lineTo(half * .83, bottom + .015);
    shape.quadraticCurveTo(0, bottom - .020, -half * .87, bottom + .015);
    const hole = new Path();
    hole.absarc(0, holeY, .015, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const board = new ExtrudeGeometry(shape, { depth, steps: 1, curveSegments: 5,
      bevelEnabled: true, bevelSegments: 2, bevelSize: .006, bevelThickness: .005 });
    board.translate(0, 0, -depth * .5);
    const edgeColor = pick('rim');
    batch.add(board, { ...suspended, color: edgeColor, family: 2 });
    for (const face of [-1, 1]) {
      const panel = new ExtrudeGeometry(shape, { depth: .001, steps: 1, curveSegments: 5, bevelEnabled: false });
      panel.scale(.963, .986, 1);
      panel.translate(0, (top + bottom) * .007, face * (depth * .5 + .0058));
      const panelColor = face > 0 ? pick('timber') : pick('rim').lerp(pick('timber'), .67);
      batch.add(panel, {
        ...suspended, color: panelColor, family: 2, slot: face > 0 ? slot : backSlot,
        printUv: (x, y, z, normalZ) => (Math.abs(normalZ) > .98
          ? [face > 0 ? x / width + .5 : .5 - x / width, (y - bottom) / height]
          : null),
      });
    }
    const h = depth * .61 + .007;
    const c = point.featured ? .012 : .007;
    batch.add(tube([[0,.005,0],[c,-slack * .31,-h * .74],[c * .87,holeY + .048,-h],
      [0,holeY,-h * .75],[0,holeY,h * .82],[-c,holeY + .044,h],[-c,-slack * .30,h * .72],[0,.005,0]], c * .48, 24, 6),
    { ...suspended, color: pick('cord') });
    lowerTip = bottom;
  }

  if (kind === 'paper') {
    const height = .40 + random() * .21;
    const width = .16 + random() * .08;
    const sheet = wovenStrip(height, width, 1, chapter, true);
    sheet.translate(0, -slack, 0);
    batch.add(sheet, { ...suspended, color: pick('paper'), family: 3, slot,
      printUv: (x, y, z, nz, u, v) => [u, v],
      bend: (y) => Math.max(0, (-y - slack) / height) });
    batch.add(tube([[0, .007, 0], [.016, -slack * .42, -.018], [.009, -slack, -.009],
      [.001, -slack - .035, .006], [-.012, -slack * .83, .017], [0, -.007, 0]], .0054, 17),
    { ...suspended, color: pick('cord') });
    lowerTip = -slack - height;
  }

  if (kind === 'bell') {
    const size = .72 + random() * .34;
    const top = -slack;
    const bellProfile = [[.016,-.005],[.042,-.025],[.064,-.068],[.071,-.134],[.096,-.172],
      [.092,-.180],[.077,-.177],[.062,-.145],[.057,-.083],[.03,-.032],[.015,-.009]];
    const bell = new LatheGeometry(bellProfile.map(([x, y]) => new Vector2(size * x, size * y)), 16);
    bell.translate(0, top, 0);
    batch.add(bell, { ...suspended, color: pick('brass'), family: 4 });
    batch.add(tube([[0,.007,0],[.023,top * .43,-.019],[.003,top,0],[0,top - .167 * size,0], [.008,top - .203 * size,.005]],
      .0066, 12), { ...suspended, color: pick('gold'), family: 4 });
    const bead = new LatheGeometry([[0,-.016],[.013,-.014],[.017,0],[.011,.013],[0,.015]]
      .map(([x, y]) => new Vector2(x, y)), 9);
    bead.translate(.008, top - .209 * size, .005);
    batch.add(bead, { ...suspended, color: pick('brass'), family: 4 });
    lowerTip = top - .225 * size;
  }

  if (kind === 'knot') {
    const center = -slack - .105;
    const points = [];
    for (let i = 0; i < 48; i++) {
      const angle = i / 48 * Math.PI * 2;
      const lobe = .064 + Math.sin(angle * 4) * .032;
      points.push([Math.cos(angle) * lobe, center + Math.sin(angle) * lobe * 1.36,
        Math.sin(angle * 3) * .009]);
    }
    batch.add(tube(points, .010, 42, 6, true), { ...suspended, color: pick('ribbon') });
    for (const side of [-1, 1]) {
      batch.add(tube([[0,.007,0],[side * .024,-slack * .75,0],[side * .030,center + .04,side * .009],
        [side * .027,center - .105,0],[side * .042,center - .31,side * .02]], .0085, 15),
      { ...suspended, color: pick('cord') });
      for (let i = 0; i < 4; i++) {
        const x = side * .038 + (i - 1.5) * .008;
        batch.add(tube([[side * .027,center - .14,0],[x,center - .235,side * .02],
          [x + side * .013,center - .32 - i * .026,side * .012]], .0038, 9),
        { ...suspended, color: pick('ribbon') });
      }
    }
    lowerTip = center - .41;
  }

  return { mountId: point.id, kind, tie: pivot, lowerTip: Math.min(lowerTip, kind === 'ribbon' || spec.pairedSilk ? -silkLength : 0),
    wind: new Vector3(...point.wind.slice(0, 3)), response: point.wind[3], featured: point.featured };
}

function addRibbonSpans(batch, spans, mounts, random) {
  const origin = new Vector3();
  return spans.map(({ from, to, sag, count }) => {
    const first = mounts.get(from), last = mounts.get(to);
    const start = addAssembly(batch, first, { kind: 'span' }, null, random).tie;
    const end = addAssembly(batch, last, { kind: 'span' }, null, random).tie;
    const points = Array.from({ length: 13 }, (_, index) => {
      const along = index / 12;
      const point = start.clone().lerp(end, along);
      point.y -= Math.sin(Math.PI * along) * sag;
      return point;
    });
    const curve = new CatmullRomCurve3(points);
    const windAt = along => first.wind.map((value, axis) => value * (1 - along) + last.wind[axis] * along);
    const cord = new TubeGeometry(curve, 42, .011, 5, false);
    const phase = random() * Math.PI * 2;
    batch.add(cord, { pivot: origin, wind: windAt, phase, color: new Color('#782c25') });
    let minimumY = Infinity;
    for (let i = 0; i < count; i++) {
      const along = .07 + (i + random() * .6) / count * .86;
      const pivot = curve.getPointAt(along);
      const length = Math.min(.68 + random() ** .82 * 1.64, pivot.y - 2.46);
      const width = .085 + random() * .088;
      const twist = (random() - .5) * 2.25;
      const color = new Color(palette.ribbon[Math.floor(random() * palette.ribbon.length)]);
      const geometry = wovenStrip(length, width, i % 2 ? 1 : -1, phase + twist);
      batch.add(geometry, { pivot, wind: windAt(along), phase: phase + twist * 2, color, yaw: twist,
        mode: 3, family: 1, bend: (y) => Math.min(1, -y / length) });
      minimumY = Math.min(minimumY, pivot.y - length);
    }
    return { from, to, count, minimumY, endpoints: [start.toArray(), end.toArray()] };
  });
}

/**
 * getMountPoints() and getOfferings() provide serializable, stable snapshots.
 * hang({ mountId, kind, text }) accepts one offering per free tree mount and
 * returns its stored record. A reserved mount is available to this API.
 */
export function createOfferings(points, seed, wind, brushTexture, dappleTexture, version = 1, ribbonSpans = [],
  { referenceSilk = false, transformed = referenceSilk } = {}) {
  const mounts = mountRegistry(points);
  const seeded = referenceSilk ? [...mounts.values()].filter(point => !point.reserved && !point.support)
    .map(({ id }) => ({ mountId: id, kind: 'ribbon', text: '', referenceSilk }))
    : seededOfferings(mounts, seed, version);
  const records = new Map(seeded.map(record => [record.mountId, record]));
  const group = new Group();
  group.name = '古树祈愿挂饰';
  const state = { time: 0, attachments: [], spans: [], mesh: null, atlas: null };
  const illustrated = { value: false };
  const dusk = { value: 0 };

  const makeMaterial = (player = false) => new ShaderMaterial({
    name: 'Pigment / prayer offerings',
    side: DoubleSide,
    defines: { ...(player && { PLAYER_PLAQUES: 1 }), ...(transformed && { TRANSFORMED_TREE: 1 }) },
    uniforms: {
      uTime: { value: 0 }, uBrush: { value: brushTexture }, uInk: { value: null },
      uDapple: { value: dappleTexture || brushTexture }, uUseDapple: { value: dappleTexture ? 1 : 0 },
      uSun: { value: SUN_DIRECTION }, uHang: { value: 1 },
      uIllustrated: illustrated,
      uDusk: dusk,
    },
    vertexShader,
    fragmentShader,
  });
  const material = makeMaterial();
  const players = new Map();
  let playerMesh = null;
  let playerMaterial = null;
  let hangProgress = 1;

  function setPlayerOfferings(items, activeId = null) {
    const next = new Map();
    for (const item of items) {
      if (!mounts.get(item.mountId)?.reserved || records.has(item.mountId) || next.has(item.mountId)) {
        throw new Error('该树枝挂点不可用。');
      }
      next.set(item.mountId, { ...item, kind: 'plaque', playerPlaque: true, longSilk: version === 4, text: Array.from(item.text).slice(0, 12).join(''),
        animate: item.id === activeId });
    }
    const batch = batchGeometry(true);
    const { texture, slots } = next.size ? printAtlas([...next.values()], true) : { texture: null };
    for (const item of next.values()) {
      // The mount ID keeps an individual tag's silhouette stable after edits and reloads.
      const hash = Array.from(item.mountId).reduce((value, char) => Math.imul(value, 31) + char.charCodeAt(0), seed);
      addAssembly(batch, mounts.get(item.mountId), item, slots.get(`plaque/${item.text}`), randomFrom(hash), slots.get(`back/${item.mountId}`));
    }
    const geometry = next.size ? batch.finish() : null;
    if (playerMesh) {
      group.remove(playerMesh);
      playerMesh.geometry.dispose();
      playerMaterial.uniforms.uInk.value.dispose();
      playerMesh = null;
    }
    if (geometry) {
      playerMaterial ??= makeMaterial(true);
      playerMaterial.uniforms.uTime.value = state.time;
      playerMaterial.uniforms.uInk.value = texture;
      playerMesh = new Mesh(geometry, playerMaterial);
      playerMesh.name = '玩家祈愿木牌';
      group.add(playerMesh);
    } else if (playerMaterial) {
      playerMaterial.dispose();
      playerMaterial = null;
    }
    players.clear();
    for (const [id, item] of next) players.set(id, item);
    setHangProgress(activeId ? 0 : 1);
  }

  function setHangProgress(progress) {
    hangProgress = progress;
    if (playerMaterial) playerMaterial.uniforms.uHang.value = progress * progress * (3 - 2 * progress);
  }

  function rebuild(additionalRecord) {
    const nextRecords = [...records.values()];
    if (additionalRecord) nextRecords.push(additionalRecord);
    const { texture, slots } = printAtlas(nextRecords);
    const batch = batchGeometry();
    const random = randomFrom(seed ^ 0xcd0d2a1);
    const attachments = nextRecords.map((record) =>
      addAssembly(batch, mounts.get(record.mountId), record, slots.get(`${record.kind}/${record.text}`), random));
    state.spans = addRibbonSpans(batch, ribbonSpans, mounts, random);
    const geometry = batch.finish();
    if (state.mesh) {
      state.mesh.geometry.dispose();
      state.mesh.geometry = geometry;
      state.atlas.dispose();
    } else {
      state.mesh = new Mesh(geometry, material);
      state.mesh.name = '绕枝红绳、木牌、纸签、丝带和古铜祈福铃';
      group.add(state.mesh);
    }
    material.uniforms.uInk.value = texture;
    state.atlas = texture;
    state.attachments = attachments;
  }

  function hang({ mountId, kind, text = '' }) {
    if (!mounts.has(mountId) || mounts.get(mountId).support) throw new Error('该树枝挂载点不存在');
    if (records.has(mountId) || players.has(mountId)) throw new Error('该树枝挂载点已有挂饰');
    if (!kinds.has(kind)) throw new Error('不支持此类祈愿挂饰');
    if (typeof text !== 'string' || Array.from(text.trim()).length > 12) throw new Error('祈愿题字最多十二字');
    const record = Object.freeze({ mountId, kind, text: text.trim(), pairedSilk: false });
    rebuild(record);
    records.set(mountId, record);
    return record;
  }

  rebuild();
  return {
    group,
    dispose() {
      state.mesh.geometry.dispose();
      state.atlas.dispose();
      material.dispose();
      playerMesh?.geometry.dispose();
      playerMaterial?.uniforms.uInk.value?.dispose();
      playerMaterial?.dispose();
    },
    setIllustrated(enabled) { illustrated.value = enabled; },
    setDusk(progress) { dusk.value = progress; },
    hang,
    setPlayerOfferings,
    setHangProgress,
    getMountPoints: () => [...mounts.values()],
    getOfferings: () => [...records.values()],
    update(time) {
      state.time = time;
      material.uniforms.uTime.value = time;
      if (playerMaterial) playerMaterial.uniforms.uTime.value = time;
    },
    getDiagnostics() {
      const kinds = {};
      for (const item of records.values()) kinds[item.kind] = (kinds[item.kind] || 0) + 1;
      const hero = state.attachments.find(({ featured }) => featured);
      const offset = hero && wind.sample(hero.wind, state.time, hero.response);
      return {
        mounted: records.size + players.size,
        available: [...mounts.values()].filter(point => !point.support).length - records.size - players.size,
        reserved: [...mounts.values()].filter((point) => point.reserved && !records.has(point.id) && !players.has(point.id)).length,
        contourFitted: state.attachments.filter(({ mountId }) => mounts.get(mountId).ring).length,
        kinds,
        ribbonSpans: state.spans,
        lowestHangingY: Math.min(...state.attachments.map(({ tie, lowerTip }) => tie.y + lowerTip),
          ...state.spans.map(({ minimumY }) => minimumY)),
        triangles: (state.mesh.geometry.index.count + (playerMesh?.geometry.index.count ?? 0)) / 3,
        playerPlaques: [...players.values()].map(({ id, mountId, style }) => ({
          id, mountId, style, branch: mounts.get(mountId).position, contourFitted: Boolean(mounts.get(mountId).ring),
        })),
        hangProgress,
        hero: hero ? { id: hero.mountId, tie: hero.tie.toArray(), animatedTie: hero.tie.clone().add(offset).toArray(),
          lowerY: hero.tie.y + hero.lowerTip } : null,
      };
    },
  };
}
