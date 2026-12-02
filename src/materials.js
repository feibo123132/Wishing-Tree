import { Color, DoubleSide, ShaderMaterial } from 'three';
import { aestheticDefaults, paletteFor, SUN_DIRECTION } from './palette.js';
import { DAPPLE_HEIGHTS, LAND_LIGHT, LIGHT_MIN, LIGHT_SPAN } from './dapple.js';
import { windFieldGLSL } from './wind.js';

const vertexShader = /* glsl */`
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec2 vUvs;

  #ifdef TREE_WIND
    uniform float uGroveTime;
    attribute vec4 aWind;
    ${windFieldGLSL}
  #endif

  #ifdef FOLIAGE
    attribute vec3 aTone;
    attribute float aMark;
    uniform float uBrushSize;
    uniform float uBrushDensity;
    varying vec3 vTone;
    varying float vMark;
  #endif

  void main() {
    vec4 local = vec4(position, 1.0);
    vec3 localNormal = normal;
    #ifdef TREE_WIND
      vec3 breezeDistance = cameraPosition - aWind.xyz;
      float windVisibility = 1.0 - smoothstep(729.0, 1764.0, dot(breezeDistance,breezeDistance));
      vec3 sway = vec3(0.0);
      if (aWind.w > .0001 && windVisibility > .001) {
        sway = groveWind(aWind.xyz, uGroveTime) * aWind.w * windVisibility;
      }
    #endif
    #ifdef FOLIAGE
      float scale = pow(uBrushSize, .54) * (1.0 + (uBrushDensity - .78) * .24 * aMark);
      local.xyz *= scale;
      #ifdef TREE_WIND
        float tilt = sway.x * (0.75 + 0.45 * aMark) - sway.z * .57;
        local.z += tilt * local.y;
      #endif
    #endif
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      mat3 instanceNormal = mat3(instanceMatrix);
      localNormal /= vec3(dot(instanceNormal[0], instanceNormal[0]),
        dot(instanceNormal[1], instanceNormal[1]), dot(instanceNormal[2], instanceNormal[2]));
      localNormal = instanceNormal * localNormal;
    #endif
    #ifdef FOLIAGE
      vTone = aTone;
      vMark = aMark;
    #endif
    vec4 world = modelMatrix * local;
    vWorld = world.xyz;
    vNormal = normalize(transpose(mat3(viewMatrix)) * normalMatrix * localNormal);
    vUvs = uv;
    #ifdef TREE_WIND
      world.xyz += sway;
    #endif
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */`
  uniform sampler2D uBrush;
  uniform sampler2D uDapple;
  uniform vec3 uSun;
  uniform vec3 uShade;
  uniform vec3 uBlue;
  uniform vec3 uLight;
  uniform vec3 uGold;
  uniform float uBrushSize;
  uniform float uBrushDensity;
  uniform float uWarmth;
  uniform float uShadowColor;
  uniform float uDappleDensity;
  uniform float uFoliageColor;
  #ifdef LANDSCAPE
    uniform vec3 uAirColor;
  #endif

  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec2 vUvs;

  #ifdef FOLIAGE
    uniform vec3 uLeafDeep;
    uniform vec3 uLeafCold;
    uniform vec3 uLeafMid;
    uniform vec3 uLeafLime;
    uniform vec3 uLeafCream;
    uniform vec3 uLeafMauve;
    varying vec3 vTone;
    varying float vMark;
  #endif

  float transmittance(vec3 point) {
    vec2 lightRay = point.xz - point.y * uSun.xz / uSun.y;
    #ifdef LANDSCAPE
      vec2 lightUV = (lightRay - vec2(${LAND_LIGHT.min.toFixed(1)})) / ${LAND_LIGHT.span.toFixed(1)};
    #else
      vec2 lightUV = (lightRay - vec2(${LIGHT_MIN.toFixed(1)})) / ${LIGHT_SPAN.toFixed(1)};
    #endif
    vec4 layers = texture2D(uDapple, lightUV);
    float value = mix(layers.r, layers.g, smoothstep(1.2, ${DAPPLE_HEIGHTS[1] + 0.45}, point.y));
    value = mix(value, layers.b, smoothstep(4.0, ${DAPPLE_HEIGHTS[2] + 0.55}, point.y));
    value = mix(value, layers.a, smoothstep(7.5, ${DAPPLE_HEIGHTS[3] + 0.7}, point.y));
    return mix(value, 1.0, smoothstep(10.70, 13.80, point.y));
  }

  float lightLeak(vec3 point) {
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), uSun));
    vec3 along = cross(uSun, across);
    vec2 ray = vec2(dot(point, across), dot(point, along));
    float wash = texture2D(uBrush, ray * .23 + vec2(.61, .26)).r;
    vec3 flecks = texture2D(uBrush, ray * .71 + vec2(.21, .72)).rgb;
    float pools = smoothstep(.47, .76, wash) * smoothstep(.49, .80, flecks.g + flecks.b * .10);
    float pinpoints = smoothstep(.61, .84, flecks.b) * smoothstep(.51, .74, wash);
    return clamp(pools + pinpoints * .29, 0.0, 1.0);
  }

  vec3 surfacePaint(vec3 normal) {
    vec2 surfaceUV;
    #ifdef BARK
      surfaceUV = vec2(vUvs.x * 1.55 + vWorld.x * .07, vUvs.y * .16);
    #else
      vec3 weights = abs(normal);
      surfaceUV = weights.y > .63 ? vWorld.xz : (weights.x > weights.z ? vWorld.zy : vWorld.xy);
      surfaceUV /= 2.72;
      #if defined(TIMBER) || defined(LACQUER)
        surfaceUV *= vec2(1.9, .55);
      #endif
    #endif
    surfaceUV /= uBrushSize;
    vec3 broad = texture2D(uBrush, surfaceUV * .44 + vec2(.183, .619)).rgb;
    vec3 grain = texture2D(uBrush, surfaceUV * 1.42).rgb;
    vec3 scatter = texture2D(uBrush, surfaceUV.yx * 2.75 + vec2(.618, .31)).rgb;
    return vec3(broad.r, grain.g, scatter.b);
  }

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 color;
    float rays = transmittance(vWorld);
    #ifdef FOLIAGE
      vec3 pulp = texture2D(uBrush, vUvs * .31 / uBrushSize + vec2(vMark * .89, vMark * .54)).rgb;
      float incidence = abs(dot(normal, uSun));
      float border = smoothstep(3.6, 6.45, abs(vWorld.x)) * smoothstep(2.5, 6.4, vWorld.z);
      #ifdef LANDSCAPE
        border *= .25;
      #endif
      float upper = clamp(vTone.y * .75 + incidence * .16 + rays * .25 - .12 - border * .35, 0.0, 1.0);
      float light = smoothstep(.15, .80, upper);
      float selection = vTone.x;
      vec3 shadow = mix(uLeafDeep, uLeafCold, smoothstep(.10, .89, selection));
      shadow = mix(shadow, uLeafMauve,
        smoothstep(.80, .98, selection) * (.38 + uShadowColor * .48) * (1.0 - light * .85));
      vec3 mid = mix(uLeafMid, uLeafLime, smoothstep(.18, .90, selection) * (.44 + .52 * uFoliageColor));
      color = mix(shadow, mid, light * (.84 + .16 * uFoliageColor));
      float flecks = smoothstep(.71, .99, vTone.z) * (.54 + .46 * light);
      vec3 flakeColor = mix(uLeafCream, uLeafMauve, smoothstep(.90, .99, selection) * (1.0 - light * .83) * .94);
      color = mix(color, flakeColor, flecks * (.79 + .21 * uWarmth));
      color *= .83 + .32 * vMark + (pulp.g - .24) * .48 * uBrushDensity;
      color = mix(color, mix(uLeafMauve, uLeafCream, upper),
        max(pulp.b - .43, 0.0) * .53 * uBrushDensity);
    #else
      vec3 paint = surfacePaint(normal);
      float pressure = .31 + .69 * uBrushDensity;
      float facing = max(dot(normal, uSun), 0.0);
      float edgeGrain = (paint.g - .26) * .23 + (paint.b - .28) * .23;
      float cutoff = .72 - .36 * uDappleDensity;
      float lit = smoothstep(cutoff - .21, cutoff + .32, rays + edgeGrain * pressure);
      #ifdef LANDSCAPE
        float leak = smoothstep(.56,.9,paint.g) * paint.r * .52;
      #else
        float leak = lightLeak(vWorld);
      #endif
      lit = max(lit, leak * (.48 + .43 * uDappleDensity));
      float wash = smoothstep(.13, .71, paint.r * .73 + paint.g * .30) * pressure;
      vec3 shade = mix(uShade, uBlue, (.08 + wash * .81) * (.35 + uShadowColor * .65));
      vec3 sunlight = mix(uLight, uGold, (.1 + wash * .62) * (.27 + .73 * uWarmth));
      #ifdef WALL
        float basePatina = 1.0 - smoothstep(.04, .76, vWorld.y + paint.r * .35);
        shade *= 1.0 - basePatina * .19;
        lit *= smoothstep(.07, .36, facing) * .94;
      #elif defined(BARK)
        lit *= smoothstep(.17, .86, facing + (paint.g - .38) * .16) * .78;
      #elif defined(STONE)
        lit *= .05 + .72 * smoothstep(.05, .85, facing + (paint.r - .37) * .25);
      #elif defined(TIMBER)
        lit *= .06 + .67 * smoothstep(.07, .72, facing);
      #elif defined(LACQUER)
        lit *= .10 + .80 * smoothstep(.04, .80, facing);
      #else
        lit *= smoothstep(.06, .90, facing) * .81;
      #endif
      #if !defined(LANDSCAPE) && (defined(SOIL) || defined(MOSS) || defined(STONE))
        float border = smoothstep(3.6, 7.0, abs(vWorld.x)) * smoothstep(2.8, 7.4, vWorld.z);
        lit *= 1.0 - border * .64;
        float distanceToRoots = length((vWorld.xz - vec2(-2.6, .67)) * vec2(.87, 1.0));
        float contact = 1.0 - smoothstep(.45, 2.25, distanceToRoots + paint.r * .42);
        shade *= 1.0 - contact * .17;
        lit *= 1.0 - contact * .66;
      #endif
      color = mix(shade, sunlight, lit);
      #if defined(LANDSCAPE) && defined(SOIL)
        vec3 meadow = mix(vec3(.048,.096,.099), vec3(.250,.325,.144), lit);
        float washEdge = smoothstep(.29,.72, texture2D(uBrush,vWorld.xz*.038 + vec2(.34,.71)).r + paint.r*.20);
        color = mix(color, meadow, washEdge*.71);
        float wetStone = (1.0 - smoothstep(-.55, .10, vWorld.y)) * smoothstep(3.,5., abs(vWorld.x));
        color = mix(color, mix(vec3(.052,.112,.114),color,.46), wetStone*.42);
      #endif
      float worn = (paint.g - .36) * .32 + (paint.b - .25) * .39 + (paint.r - .52) * .24;
      color *= 1.0 + worn * pressure;
      float fleck = smoothstep(.53, .90, paint.b) * (0.10 + .32 * lit) * pressure;
      color = mix(color, mix(uBlue, uLight, .15 + .70 * lit), fleck);
      #ifdef BARK
        vec3 salt = texture2D(uBrush, (vWorld.xy + vWorld.zy * vec2(.42,.06)) * .68 / uBrushSize).rgb;
        float lichen = smoothstep(.48, .8, salt.g) * smoothstep(.46, .73, salt.r) * pressure;
        color = mix(color, mix(uBlue * 1.25, uLight * 1.05, lit), lichen * .31);
      #endif
      #if defined(TIMBER) || defined(LACQUER)
        float wornEdge = smoothstep(.59, .84, paint.g) * smoothstep(.48, .74, paint.r) * pressure;
        color = mix(color, mix(uBlue, uLight * 1.2, .32 + lit * .63), wornEdge * .31);
      #endif
    #endif
    #ifdef LANDSCAPE
      float farAir = smoothstep(17.0, 111.0, distance(cameraPosition, vWorld));
      float heightAir = 1.0 - smoothstep(2.0, 23.0, vWorld.y);
      color = mix(color, uAirColor, farAir * (.51 + .28 * heightAir));
    #endif
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const parameterUniforms = {
  brushSize: 'uBrushSize',
  brushDensity: 'uBrushDensity',
  warmth: 'uWarmth',
  shadowColor: 'uShadowColor',
  dappleDensity: 'uDappleDensity',
  foliageColor: 'uFoliageColor',
};

export function createPainterMaterials(brushTexture) {
  const shared = {
    uBrush: { value: brushTexture },
    uDapple: { value: null },
    uSun: { value: SUN_DIRECTION },
  };
  for (const [key, uniform] of Object.entries(parameterUniforms)) {
    shared[uniform] = { value: aestheticDefaults[key] };
  }

  const materials = {};
  for (const kind of ['wall', 'stone', 'bark', 'soil', 'tile', 'moss', 'timber', 'lacquer', 'paper', 'bronze', 'ceramic']) {
    const [shade, blue, light, gold] = paletteFor(kind);
    materials[kind] = new ShaderMaterial({
      name: `Pigment / ${kind}`,
      uniforms: {
        ...shared,
        uShade: { value: shade },
        uBlue: { value: blue },
        uLight: { value: light },
        uGold: { value: gold },
      },
      defines: { [kind.toUpperCase()]: 1 },
      vertexShader,
      fragmentShader,
    });
  }

  materials.foliage = new ShaderMaterial({
    name: 'Pigment / leaf marks',
    side: DoubleSide,
    defines: { FOLIAGE: 1 },
    uniforms: {
      ...shared,
      uLeafDeep: { value: new Color('#163335') },
      uLeafCold: { value: new Color('#405b71') },
      uLeafMid: { value: new Color('#83a856') },
      uLeafLime: { value: new Color('#c7cf7c') },
      uLeafCream: { value: new Color('#fff2bc') },
      uLeafMauve: { value: new Color('#929ac9') },
    },
    vertexShader,
    fragmentShader,
  });

  const groveTime = { value: 0 };
  for (const [target, base] of [['treeBark', 'bark'], ['treeFoliage', 'foliage']]) {
    const material = materials[base];
    materials[target] = new ShaderMaterial({
      name: `${material.name} / moving branches`,
      side: material.side,
      uniforms: { ...material.uniforms, uGroveTime: groveTime },
      defines: { ...material.defines, TREE_WIND: 1 },
      vertexShader,
      fragmentShader,
    });
  }
  const landDapple = { value: null };
  const airColor = { value: new Color('#8499b1') };
  for (const [name, kind, source] of [
    ['landSoil', 'SOIL', null], ['landStone', 'STONE', null], ['landMoss', 'MOSS', null],
    ['landscapeBark', 'BARK', 'treeBark'], ['landscapeFoliage', 'FOLIAGE', 'treeFoliage'],
  ]) {
    const material = materials[source];
    const uniforms = { ...(material?.uniforms ?? shared), uDapple: landDapple, uAirColor: airColor };
    if (kind === 'FOLIAGE') {
      uniforms.uLeafCream = { value: new Color('#f5edce') };
      uniforms.uLeafMid = { value: new Color('#779a56') };
    }
    if (!source) {
      const [shade, blue, light, gold] = paletteFor(name);
      Object.assign(uniforms, { uShade: { value: shade }, uBlue: { value: blue }, uLight: { value: light }, uGold: { value: gold } });
    }
    materials[name] = new ShaderMaterial({
      name, ...(material ? { side: material.side } : {}), uniforms,
      defines: { ...(material?.defines ?? { [kind]: 1 }), LANDSCAPE: 1 },
      vertexShader, fragmentShader,
    });
  }

  return {
    materials,
    setDapple(texture) { shared.uDapple.value = texture; },
    setLandDapple(texture) { landDapple.value = texture; },
    setGroveTime(time) { groveTime.value = time; },
    setAesthetic(key, value) {
      if (Object.hasOwn(parameterUniforms, key) && Number.isFinite(value)) shared[parameterUniforms[key]].value = value;
    },
  };
}
