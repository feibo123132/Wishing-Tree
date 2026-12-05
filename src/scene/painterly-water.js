import {
  Box3, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Frustum, Group,
  IcosahedronGeometry, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NoColorSpace, Object3D,
  PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget,
} from 'three';
import { randomFrom } from '../palette.js';
import { lakePoint, terrainHeight, WATER_LEVEL } from './world-layout.js';

const reflectionWidth = 320;
const reflectionHeight = 180;

function lakeGeometry() {
  const sides = 128;
  const rings = 15;
  const positions = [];
  const bank = [];
  const faces = [];
  const [centerX, centerZ] = lakePoint(0, 0);
  positions.push(centerX, WATER_LEVEL, centerZ);
  bank.push(0);
  for (let ring = 1; ring <= rings; ring++) {
    const ratio = ring / rings * 1.075;
    const offset = 1 + (ring - 1) * sides;
    for (let side = 0; side < sides; side++) {
      const [x, z] = lakePoint(side / sides * Math.PI * 2, ratio);
      positions.push(x, WATER_LEVEL, z);
      bank.push(ratio);
      const next = offset + (side + 1) % sides;
      const here = offset + side;
      if (ring === 1) faces.push(0, next, here);
      else faces.push(here - sides, next, here, here - sides, next - sides, next);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aBank', new Float32BufferAttribute(bank, 1));
  geometry.setIndex(faces);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function lakeSectors() {
  const [x, z] = lakePoint(0, 0);
  const center = new Vector3(x, WATER_LEVEL, z);
  const point = new Vector3();
  return Array.from({ length: 16 }, (_, sector) => {
    const bounds = new Box3(center.clone(), center.clone());
    for (let step = 0; step <= 8; step++) {
      const [px, pz] = lakePoint((sector * 8 + step) / 128 * Math.PI * 2, 1.075);
      bounds.expandByPoint(point.set(px, WATER_LEVEL, pz));
    }
    return bounds;
  });
}

function buildReflectionProxy(seed, treeVersion) {
  const proxy = new Scene();
  proxy.background = new Color('#a5b6ca');
  const positions = [];
  const pigments = [];
  const random = randomFrom(seed ^ 0x63a035d1);
  const dummy = new Object3D();
  const point = new Vector3();
  const direction = new Vector3();
  const vertical = new Vector3(0, 1, 0);
  const pigment = new Color();
  const cloud = new IcosahedronGeometry(1, 1);
  const twig = new CylinderGeometry(0.64, 1, 1, 6, 1, false);

  function triangle(a, b, c, color) {
    positions.push(...a, ...b, ...c);
    pigments.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
  }

  function quad(a, b, c, d, color) {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  }

  function batchPrimitive(geometry, hex, scatter) {
    dummy.updateMatrix();
    const attribute = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index ? index.count : attribute.count;
    const base = new Color(hex);
    for (let i = 0; i < count; i += 3) {
      pigment.copy(base).multiplyScalar(1 + (random() - 0.5) * scatter);
      for (let vertex = 0; vertex < 3; vertex++) {
        point.fromBufferAttribute(attribute, index ? index.getX(i + vertex) : i + vertex).applyMatrix4(dummy.matrix);
        positions.push(point.x, point.y, point.z);
        pigments.push(pigment.r, pigment.g, pigment.b);
      }
    }
  }

  function mass(x, y, z, sx, sy, sz, hex, scatter = .24) {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, random() * 3, random() * 0.32 - 0.16);
    batchPrimitive(cloud, hex, scatter);
  }

  function branch(a, b, r, hex = '#394c58') {
    const from = new Vector3(...a);
    const to = new Vector3(...b);
    dummy.position.copy(from).add(to).multiplyScalar(0.5);
    direction.subVectors(to, from);
    dummy.scale.set(r, direction.length(), r);
    dummy.quaternion.setFromUnitVectors(vertical, direction.normalize());
    batchPrimitive(twig, hex, 0.15);
  }

  function panel(x0, x1, z0, z1, bottom, top, colors) {
    const [south, east, north, west] = colors.map((hex) => new Color(hex));
    quad([x0, bottom, z1], [x1, bottom, z1], [x1, top, z1], [x0, top, z1], south);
    quad([x1, bottom, z1], [x1, bottom, z0], [x1, top, z0], [x1, top, z1], east);
    quad([x1, bottom, z0], [x0, bottom, z0], [x0, top, z0], [x1, top, z0], north);
    quad([x0, bottom, z0], [x0, bottom, z1], [x0, top, z1], [x0, top, z0], west);
  }

  // The façade and roof volumes are kept at the same coordinates as the courtyard.
  panel(-5.10, 7.5, -13.32, -7.58, 0.0, 0.72, ['#a5a3a8', '#7b849b', '#8389a1', '#a9abb2']);
  panel(-4.8, 7.1, -13.25, -9.14, 0.72, 4.19, ['#c5b2a0', '#7c85a7', '#8389a1', '#bab0b3']);
  for (const x of [-4.5, -2.28, -0.07, 2.27, 4.5, 6.8]) {
    branch([x, .74, -8.15], [x, 4.22, -8.15], 0.15, '#665d6d');
  }
  panel(-1.14, 3.49, -9.18, -8.94, 0.76, 3.34, ['#ab5c52', '#786174', '#786174', '#796378']);
  function roofPoint(s, across) {
    const pitch = 1 - Math.abs(across);
    const width = 7.20 - pitch * 1.48;
    return [
      1.20 + s * width,
      4.51 + 1.62 * pitch ** 1.45 + 0.4 * Math.abs(s) ** 7,
      -10.57 + across * 4.08,
    ];
  }
  for (let i = 0; i < 28; i++) {
    const a = i / 14 - 1;
    const b = (i + 1) / 14 - 1;
    for (let j = 0; j < 10; j++) {
      const across0 = j / 5 - 1;
      const across1 = (j + 1) / 5 - 1;
      const shade = (j >= 5 ? '#687c96' : '#556b8e');
      pigment.set(shade).multiplyScalar(0.88 + random() * 0.22);
      quad(roofPoint(a, across0), roofPoint(a, across1), roofPoint(b, across1), roofPoint(b, across0), pigment);
    }
  }

  const seaWall = ['#a0a5c5', '#adb3ce', '#909aba', '#9ea7cd'];
  panel(-14.60, -14.30, -14.10, 3.76, 0, 3.26, seaWall);
  panel(-14.60, -14.30, 7.06, 13.6, 0, 3.26, seaWall);
  panel(-14.60, -14.30, 3.76, 7.06, 2.87, 3.26, seaWall);
  panel(-14.74, -14.15, -14.10, 13.6, 3.26, 3.49, ['#566985', '#526780', '#536686', '#526483']);

  // Sparse trees are painted with simple overlapping forms. Each uses the same
  // landmarks and largest crowns as the visible shoreline.
  const banks = [
    [-34.0, 24.45, 8.50, 3.2, -.72, -1.0, 'willow'],
    [-36.2, 8.0, 7.3, 2.95, .91, -.1, 'willow'],
    [-20.8, 26.0, 5.7, 2.45, -.44, -1.35, 'flower'],
    [-17.1, 23.4, 6.55, 2.25, -.45, -.96, 'flower'],
    [-25.8, -1.95, 8.20, 3.25, .45, .50, 'pine'],
    [-20.5, 0, 6.50, 2.40, -.70, .22, 'pine'],
    [-32.1, -0.98, 7.85, 3.45, .19, .68, 'pine'],
    [-16.4, -1.68, 6.2, 2.0, -.60, .15, 'flower'],
    [-2.6, .67, treeVersion >= 2 ? 20 : 12.92, treeVersion === 4 ? 9.0 : treeVersion === 3 ? 8.35 : treeVersion === 2 ? 7.35 : 5.85, -.22, -.52, 'ancient'],
  ];
  const plantColors = {
    willow: ['#587e72', '#76a089', '#96b58a', '#b6cb90'],
    pine: ['#355e68', '#477575', '#678a79', '#88a989'],
    flower: ['#698c7a', '#91af86', '#bfc58f', '#f2e2bb'],
    ancient: ['#446f70', '#649083', '#93af83', '#d9cf94'],
  };
  const reflectedTree = new Group();
  reflectedTree.name = '许愿树倒影';
  for (const [x, z, height, width, leanX, leanZ, kind] of banks) {
    const ground = terrainHeight(x, z);
    const plantStart = positions.length;
    const base = [x, ground, z];
    const neck = [x + leanX * .45, ground + height * .58, z + leanZ * .48];
    const crown = [x + leanX, ground + height * .83, z + leanZ];
    const [dark, cool, middle, light] = plantColors[kind];
    branch(base, neck, height * .037);
    branch(neck, crown, height * .028);
    for (let bough = 0; bough < 5; bough++) {
      const a = bough / 5 * Math.PI * 2 + .4;
      const dx = Math.cos(a) * width * (.60 + random() * .22);
      const dz = Math.sin(a) * width * (.45 + random() * .30);
      const level = crown[1] - random() * height * .25;
      const tip = [crown[0] + dx, level, crown[2] + dz];
      branch(neck, tip, height * .0135);
      const isPine = kind === 'pine';
      const isWillow = kind === 'willow';
      const ySize = width * (isPine ? .20 : .40);
      mass(tip[0], level, tip[2], width * .56, ySize, width * .48, isPine ? dark : cool);
      mass(tip[0] + .19, level + ySize * .50, tip[2] + .14, width * .45, ySize * .51, width * .39, middle);
      mass(tip[0] - .38, level + ySize * .88, tip[2] + .25, width * .27, ySize * .38, width * .31, light);
      if (isWillow) {
        for (let hanging = 0; hanging < 5; hanging++) {
          const strandX = tip[0] + (random() - .5) * width * .9;
          const strandZ = tip[2] + (random() - .5) * width * .60;
          const fall = 2.0 + random() * 2.5;
          const below = level - fall * .55;
          branch([strandX, level, strandZ], [strandX + .12, level - fall, strandZ - .09], .057, dark);
          mass(strandX, below, strandZ, .12 + random() * .23, fall * .46, .18, hanging % 2 ? cool : middle);
        }
      }
    }
    if (kind === 'ancient') {
      const treePositions = positions.splice(plantStart);
      const treePigments = pigments.splice(plantStart);
      const treeGeometry = new BufferGeometry();
      treeGeometry.setAttribute('position', new Float32BufferAttribute(treePositions, 3));
      treeGeometry.setAttribute('color', new Float32BufferAttribute(treePigments, 3));
      const tree = new Mesh(treeGeometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
      tree.position.set(-x, -ground, -z);
      reflectedTree.position.set(x, ground, z);
      reflectedTree.add(tree);
      proxy.add(reflectedTree);
    }
  }
  const rocks = ['#34465f', '#586881', '#7a8791', '#9a9e8d'];
  for (let i = 0; i < 31; i++) {
    const angle = i / 31 * Math.PI * 2 + random() * .13;
    const [x, z] = lakePoint(angle, 1.0 + random() * .043);
    mass(x, .07 + random() * .31, z, .43 + random() * .80, .35 + random() * .59,
      .38 + random() * .76, rocks[i % rocks.length], .29);
  }

  cloud.dispose();
  twig.dispose();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(pigments, 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  mesh.name = '简化倒影 · 瓦殿／粉墙／花柳／岸石';
  proxy.add(mesh);
  const treeVertices = reflectedTree.children[0].geometry.attributes.position.count;
  return { proxy, reflectedTree, triangleCount: positions.length / 9 + treeVertices / 3 };
}

const vertexShader = /* glsl */`
  attribute float aBank;
  uniform mat4 uReflectionMatrix;
  varying vec3 vWorld;
  varying vec4 vReflection;
  varying float vBank;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vBank = aBank;
    vReflection = uReflectionMatrix * world;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */`
  uniform sampler2D uBrush;
  uniform sampler2D uReflection;
  uniform float uHasReflection;
  uniform bool uIllustrated;
  uniform float uTime;
  uniform vec2 uWind;
  uniform vec3 uDeep;
  uniform vec3 uJade;
  uniform vec3 uBank;
  uniform vec3 uViolet;
  uniform vec3 uGold;
  uniform vec3 uLight;
  varying vec3 vWorld;
  varying vec4 vReflection;
  varying float vBank;

  float paintedWave(float phase) {
    return sin(phase) * (1.0 - smoothstep(.64, 2.85, fwidth(phase)));
  }

  void main() {
    vec2 p = vWorld.xz;
    float slowCurrent = uTime * .23;
    vec2 melt = vec2(.053 * sin(p.y * 1.1 + slowCurrent), .025 * cos(p.x * 1.15 - slowCurrent));
    vec3 broad = texture2D(uBrush, p * vec2(.082, .212) + melt + vec2(.7, .29)).rgb;
    vec3 strokes = texture2D(uBrush, p * vec2(.19, .91) + vec2(uWind.x * .16, uWind.y * .11 + slowCurrent * .025)).rgb;
    vec3 dust = texture2D(uBrush, p * vec2(.47, 1.48) + vec2(.12, .71)).rgb;
    float band = paintedWave(p.y * 14.0 + sin(p.x * 1.27) * 1.73 + broad.r * 2.7 + slowCurrent * 2.3);
    float crest = paintedWave(p.y * 7.2 - p.x * .58 - slowCurrent * 1.76 + strokes.r * 2.0);
    float painterlyRipple = .52 * band + .30 * crest + .18 * paintedWave(p.y * 27.5 + p.x * .56 + slowCurrent * 2.1);
    float violetWash = smoothstep(.25, .80, broad.r * .89 + strokes.g * .33);
    float shallow = smoothstep(.69, 1.015, vBank);
    float edgeGrain = strokes.g * .63 + dust.b * .37;
    if (uIllustrated) {
      // A matte, turquoise wash with short broken ink-and-paper wave marks.
      vec3 color = mix(vec3(.075,.375,.468), vec3(.285,.681,.730), .48 + .32 * broad.r);
      color = mix(color, vec3(.31,.64,.49), shallow * (.32 + broad.r * .24));
      float washStreak = smoothstep(.46,.83,strokes.r) * (.35 + .65 * max(band,0.0));
      color = mix(color, vec3(.45,.79,.78), washStreak * .23);
      float glintPhase = p.y * 23.0 + p.x * .32 + slowCurrent * 2.4 + broad.r * 1.25;
      float glint = smoothstep(.73,.94,paintedWave(glintPhase))
        * smoothstep(.29,.55,strokes.g * .65 + dust.b * .35) * smoothstep(.29,.61,broad.r);
      color = mix(color, vec3(.82,.94,.84), glint * .57);
      float seam = (smoothstep(.950,.981,vBank) - smoothstep(.991,1.017,vBank)) * (.26 + broad.r*.60);
      color = mix(color, vec3(.18,.41,.33), seam * .64);
      color *= .97 + .072 * dust.b;
      gl_FragColor = vec4(color,1.0);
    } else {
    vec3 wash = mix(uDeep, uJade, .30 + (.44 + .23 * crest) * broad.r);
    wash = mix(wash, uViolet, violetWash * (.47 - shallow * .16));
    wash = mix(wash, uBank, shallow * (.45 + .18 * edgeGrain));

    vec2 reflectedUV = vReflection.xy / max(vReflection.w, .001) * .5 + .5;
    vec2 shift = vec2(
      painterlyRipple * .007 + (strokes.g - .45) * .013,
      band * .003 + (broad.g - .24) * .003
    );
    vec2 uv = reflectedUV + shift;
    vec2 blur = vec2(.0055 + abs(painterlyRipple) * .005, .0055);
    vec3 reflection = texture2D(uReflection, uv).rgb * .40;
    reflection += texture2D(uReflection, uv - vec2(blur.x,.0017)).rgb * .19;
    reflection += texture2D(uReflection, uv + vec2(blur.x,-.0017)).rgb * .19;
    reflection += texture2D(uReflection, uv - vec2(0.0,blur.y)).rgb * .11;
    reflection += texture2D(uReflection, uv + vec2(0.0,blur.y)).rgb * .11;
    float valid = smoothstep(.0,.036,uv.x) * smoothstep(.0,.036,uv.y)
      * (1.0 - smoothstep(.964,1.0,uv.x)) * (1.0 - smoothstep(.964,1.0,uv.y));
    valid *= step(.001, vReflection.w);
    vec3 eye = normalize(cameraPosition - vWorld);
    float glaze = .34 + .39 * pow(1.0 - max(eye.y,0.0),1.8);
    vec3 color = mix(wash, reflection * vec3(.82,.97,.96), glaze * valid * uHasReflection * (1.0 - shallow * .55));

    float dryStreak = smoothstep(.59,.94, edgeGrain + painterlyRipple * .15);
    float glitter = smoothstep(.38,.66,broad.r) * smoothstep(.36,.84,crest) * dryStreak;
    float ochre = clamp(.12 + .51 * broad.r + .16 * dust.g,0.0,1.0);
    vec3 brokenLight = mix(mix(uViolet,uLight,.52),uGold,ochre);
    color = mix(color, brokenLight, glitter * (.58 + .17 * shallow));
    float fineStreak = smoothstep(.53,.86,dust.b) * smoothstep(.21,.78,painterlyRipple);
    color = mix(color, mix(uLight, uGold, smoothstep(.43,.79,broad.r)), fineStreak * .31);
    color *= .91 + .13 * strokes.g + .105 * dust.b + .027 * band;
    float rim = (smoothstep(.94,.986,vBank) - smoothstep(.998,1.035,vBank));
    color = mix(color, mix(uJade,uGold,.45), rim * smoothstep(.25,.83,broad.r + dust.g * .20) * .46);
    gl_FragColor = vec4(color,1.0);
    }
    #include <colorspace_fragment>
  }
`;

export function createPainterlyWater({ brushTexture, wind, renderer, seed, treeVersion = 1 }) {
  const group = new Group();
  group.name = '泼色浅湖';
  const geometry = lakeGeometry();
  const target = new WebGLRenderTarget(reflectionWidth, reflectionHeight, {
    colorSpace: NoColorSpace, minFilter: LinearFilter, magFilter: LinearFilter,
    depthBuffer: true, stencilBuffer: false,
  });
  target.texture.name = '山寺浅湖低分辨率倒影';
  const reflectionMatrix = new Matrix4();
  const uniforms = {
    uBrush: { value: brushTexture },
    uReflection: { value: target.texture },
    uReflectionMatrix: { value: reflectionMatrix },
    uHasReflection: { value: 0 },
    uIllustrated: { value: false },
    uTime: { value: 0 },
    uWind: { value: new Vector2() },
    uDeep: { value: new Color('#2e5b72') },
    uJade: { value: new Color('#78a88d') },
    uBank: { value: new Color('#8da479') },
    uViolet: { value: new Color('#868bb7') },
    uGold: { value: new Color('#e3c58d') },
    uLight: { value: new Color('#abc9c8') },
  };
  const material = new ShaderMaterial({
    name: '水彩 · 稳定碎色与柔化倒影',
    uniforms, vertexShader, fragmentShader,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = '世界坐标水面笔触';
  group.add(mesh);

  const { proxy, reflectedTree, triangleCount } = buildReflectionProxy(seed, treeVersion);
  const mirror = new PerspectiveCamera();
  const frustum = new Frustum();
  const projection = new Matrix4();
  const sectors = lakeSectors();
  const direction = new Vector3();
  const lookAt = new Vector3();
  const mirroredUp = new Vector3();
  const eye = new Vector3();
  const lastEye = new Vector3(Infinity, Infinity, Infinity);
  const lastDirection = new Vector3();
  const lastLens = new Vector2();
  const windAtLake = new Vector3();
  const windVector = new Vector3();
  const vertical = new Vector3(0, 1, 0);
  const [x, z] = lakePoint(0, 0);
  windAtLake.set(x, WATER_LEVEL, z);
  let lastRenderedAt = -Infinity;
  let renderCount = 0;
  let visible = false;
  let refreshInterval = 135;

  function update(camera, time) {
    camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    camera.getWorldPosition(eye);
    visible = eye.y > WATER_LEVEL && frustum.intersectsBox(geometry.boundingBox)
      && sectors.some((bounds) => frustum.intersectsBox(bounds));
    if (!visible) return;
    uniforms.uTime.value = time;
    wind.sample(windAtLake, time, 1, windVector);
    uniforms.uWind.value.set(windVector.x, windVector.z);
    if (uniforms.uIllustrated.value) return;
    camera.getWorldDirection(direction);
    const difference = lastEye.distanceToSquared(eye);
    const directionAgreement = lastDirection.dot(direction);
    const lens = camera.projectionMatrix.elements;
    const lensChanged = Math.abs(lens[0] - lastLens.x) + Math.abs(lens[5] - lastLens.y) > .0004;
    if (!lensChanged && difference < .0036 && directionAgreement > .9998) return;
    const now = performance.now();
    if (!lensChanged && difference < 2.56 && directionAgreement > .988 && now - lastRenderedAt < refreshInterval) return;

    mirror.position.copy(eye);
    mirror.position.y = 2 * WATER_LEVEL - eye.y;
    lookAt.copy(eye).add(direction);
    lookAt.y = 2 * WATER_LEVEL - lookAt.y;
    mirroredUp.copy(vertical).transformDirection(camera.matrixWorld).reflect(vertical);
    mirror.up.copy(mirroredUp);
    mirror.lookAt(lookAt);
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    reflectionMatrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);

    const previousTarget = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(proxy, mirror);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
    uniforms.uHasReflection.value = 1;
    lastEye.copy(eye);
    lastDirection.copy(direction);
    lastLens.set(lens[0], lens[5]);
    lastRenderedAt = now;
    renderCount++;
    return true;
  }

  function invalidate() {
    lastLens.set(0, 0);
    uniforms.uHasReflection.value = 0;
  }

  return {
    group,
    update,
    invalidate,
    setTreeScale(scale) {
      reflectedTree.scale.copy(scale);
      invalidate();
    },
    setIllustrated(enabled) {
      if (uniforms.uIllustrated.value === enabled) return;
      uniforms.uIllustrated.value = enabled;
      invalidate();
    },
    setQuality({ reflection, reflectMs }) {
      refreshInterval = reflectMs;
      if (reflection === target.width) return;
      target.setSize(reflection, Math.round(reflection * reflectionHeight / reflectionWidth));
      invalidate();
    },
    info() {
      return {
        visible, reflectionPasses: renderCount,
        reflectionSize: [target.width, target.height],
        reflectionTriangles: triangleCount,
        surfaceTriangles: geometry.index.count / 3,
      };
    },
  };
}
