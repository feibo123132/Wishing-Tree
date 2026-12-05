import { Color, DoubleSide, ShaderMaterial } from 'three';
import { aestheticDefaults, foliageRamp, paletteFor, SUN_DIRECTION } from './palette.js';
import { DAPPLE_HEIGHTS, LAND_LIGHT, LIGHT_MIN, LIGHT_SPAN } from './dapple.js';
import { windFieldGLSL } from './wind.js';
import { illustratedFoliage, illustratedRamps } from './themes.js';

const vertexShader = /* glsl */`
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec2 vUvs;
  #ifdef BOULDER
    attribute float aStoneMoss;
    varying float vStoneMoss;
  #endif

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
      vec3 breezeDistance = cameraPosition - (modelMatrix * vec4(aWind.xyz, 1.0)).xyz;
      float windVisibility = 1.0 - smoothstep(729.0, 1764.0, dot(breezeDistance,breezeDistance));
      #ifdef NURSERY_TREE
        windVisibility = 1.0;
      #endif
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
    #ifdef BOULDER
      vStoneMoss = aStoneMoss;
    #endif
    #ifdef TREE_WIND
      world.xyz += mat3(modelMatrix) * sway;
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
  uniform bool uIllustrated;
  #ifdef SHRINE
    uniform float uDusk;
    uniform sampler2D uLanternLight;
  #endif
  #ifdef LANDSCAPE
    uniform vec3 uAirColor;
  #endif
  #ifdef BOULDER
    uniform vec3 uMossShade;
    uniform vec3 uMossSun;
    varying float vStoneMoss;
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
    #if defined(NURSERY_TREE) || defined(NURSERY_GROUND)
      vec2 mapMargin = min(lightUV, 1.0 - lightUV);
      value = mix(1.0, value, smoothstep(0.0, .035, min(mapMargin.x, mapMargin.y)));
    #endif
    return mix(value, 1.0, smoothstep(10.70, 13.80, point.y));
  }

  float lightLeak(vec3 point) {
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), uSun));
    vec3 along = cross(uSun, across);
    vec2 ray = vec2(dot(point, across), dot(point, along));
    float wash = texture2D(uBrush, ray * .23 + vec2(.61, .26)).r;
    vec3 flecks = texture2D(uBrush, ray * .71 + vec2(.21, .72)).rgb;
    float pools = smoothstep(.40, .72, wash) * smoothstep(.42, .76, flecks.g + flecks.b * .10);
    float pinpoints = smoothstep(.55, .86, flecks.b) * smoothstep(.44, .74, wash);
    return clamp(pools + pinpoints * .42, 0.0, 1.0);
  }

  vec3 surfacePaint(vec3 normal) {
    #ifdef BOULDER
      vec3 blend = pow(abs(normal), vec3(4.0));
      blend /= blend.x + blend.y + blend.z;
      float scale = .68 / uBrushSize;
      vec3 side = texture2D(uBrush, vWorld.zy * scale + vec2(.19, .71)).rgb;
      vec3 top = texture2D(uBrush, vWorld.xz * scale + vec2(.38, .13)).rgb;
      vec3 front = texture2D(uBrush, vWorld.xy * scale + vec2(.61, .41)).rgb;
      return side * blend.x + top * blend.y + front * blend.z;
    #else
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
    #endif
  }

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 color;
    float rays = transmittance(vWorld);
    #ifdef FOLIAGE
      vec3 pulp = texture2D(uBrush, vUvs * .31 / uBrushSize + vec2(vMark * .89, vMark * .54)).rgb;
      float incidence = abs(dot(normal, uSun));
      if (uIllustrated) {
        float shade = vTone.y * .64 + incidence * .13 + rays * mix(.14,.30,uDappleDensity);
        float green = smoothstep(.36,.49,shade) * .53 + smoothstep(.62,.74,shade) * .40;
        vec3 inkGreen = mix(uLeafDeep, uLeafCold, vTone.x);
        vec3 sunGreen = mix(uLeafMid, uLeafLime, smoothstep(.27,.86,vTone.x) * (.46 + .54*uFoliageColor));
        color = mix(inkGreen, sunGreen, green);
        float bloom = smoothstep(.80, .97, vTone.z) * smoothstep(.24,.67,shade);
        vec3 petals = mix(uLeafCream, uLeafMauve, smoothstep(.59,.78,vMark) * .86);
        color = mix(color, petals, bloom * .87);
        float crease = abs(vUvs.y - .51 + (vMark - .5) * (vUvs.x - .5) * .60);
        float vein = (1.0 - smoothstep(.015,.063,crease)) * smoothstep(.07,.31,vUvs.x)
          * (1.0 - smoothstep(.74,.94,vUvs.x));
        float paintedEdge = smoothstep(.30,.51,length((vUvs - .50) * vec2(1.0,1.06)));
        float detail = 1.0 - smoothstep(.065,.24,max(fwidth(vUvs.x),fwidth(vUvs.y)));
        float ink = detail * (paintedEdge * .30 + vein * (.13 + pulp.r * .15));
        color = mix(color, inkGreen * .52, ink) * (.94 + pulp.g * .09 + pulp.b * .05 * uBrushDensity);
      } else {
      float border = smoothstep(3.6, 6.45, abs(vWorld.x)) * smoothstep(2.5, 6.4, vWorld.z);
      #ifdef LANDSCAPE
        border *= .25;
      #endif
      float upper = clamp(vTone.y * .74 + incidence * .13 + rays * .24 - .11 - border * .34, 0.0, 1.0);
      float light = smoothstep(.19, .82, upper);
      float selection = vTone.x;
      vec3 shadow = mix(uLeafDeep, uLeafCold, smoothstep(.12, .84, selection + (pulp.r - .45) * .16));
      shadow = mix(shadow, uLeafMauve,
        smoothstep(.79, .99, selection) * (.28 + uShadowColor * .42) * (1.0 - light));
      vec3 mid = mix(uLeafMid, uLeafLime, smoothstep(.24, .98, selection) * (.36 + .56 * uFoliageColor));
      color = mix(shadow, mid, light * (.9 + .10 * uFoliageColor));

      // Individual bright chips sit inside each irregular patch of green.
      float flecks = smoothstep(.73, .98, vTone.z);
      float sunThrough = smoothstep(.26, .72, light + rays * .11);
      vec3 flakeColor = mix(uLeafMauve, uLeafCream, sunThrough);
      float grainLight = smoothstep(.44, .78, pulp.b) * smoothstep(.22, .58, pulp.g);
      color = mix(color, flakeColor, flecks * (.52 + .44 * sunThrough) * (.75 + .25 * uWarmth));
      color = mix(color, flakeColor, grainLight * (.13 + .29 * flecks) * uBrushDensity);
      color *= .87 + .23 * vMark + (pulp.g - .32) * .34 * uBrushDensity;
      }
    #else
      vec3 paint = surfacePaint(normal);
      float pressure = .31 + .69 * uBrushDensity;
      float facing = max(dot(normal, uSun), 0.0);
      if (uIllustrated) {
        float lighting = facing * .60 + rays * mix(.17,.35,uDappleDensity) + paint.r * .11;
        float wash = smoothstep(.19,.35,lighting) * .51 + smoothstep(.53,.76,lighting) * .47;
        vec3 shade = mix(uShade, uBlue, .29 + uShadowColor*.21 + paint.r * .22);
        vec3 sunlit = mix(uLight, uGold, (.22 + paint.r * .30) * uWarmth);
        color = mix(shade, sunlit, wash);
        #ifdef BOULDER
          float moss = smoothstep(.39,.70,vStoneMoss + (paint.r - .39) * .65 + (paint.g - .4) * .25);
          color = mix(color, mix(uMossShade,uMossSun,wash*.82), moss*.81);
        #endif
        float grazing = abs(dot(normal, normalize(cameraPosition - vWorld)));
        float edge = 1.0 - smoothstep(.06,.26,grazing);
        float pigment = .94 + (.12 * paint.g + .07 * paint.b - .04) * pressure;
        #if defined(TILE) || defined(TIMBER) || defined(LACQUER)
          // Each tile and piece of joinery carries UVs spanning its own surface.
          vec2 uvStep = fwidth(vUvs);
          vec2 border = min(vUvs, vec2(1.0) - vUvs) / max(uvStep, vec2(.0001));
          float ink = (1.0 - smoothstep(.13,1.20,min(border.x,border.y)))
            * (1.0 - smoothstep(.13,.43,max(uvStep.x,uvStep.y)))
            * smoothstep(.0001,.0003,uvStep.x + uvStep.y);
          color = mix(color, uShade * .68, ink * .54);
          pigment *= 1.0 - edge * .29;
        #elif defined(BARK)
          pigment *= 1.0 - edge * .32;
        #else
          pigment *= 1.0 - edge * .13;
        #endif
        color *= pigment;
      } else {
      float edgeGrain = (paint.g - .30) * .29 + (paint.b - .32) * .27;
      float cutoff = .76 - .36 * uDappleDensity;
      float lit = smoothstep(cutoff - .17, cutoff + .29, rays + edgeGrain * pressure);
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
        lit = min(1.0, lit * smoothstep(.06, .37, facing) * .93 + leak * rays * .16);
      #elif defined(BARK)
        lit *= smoothstep(.17, .86, facing + (paint.g - .38) * .16) * .78;
      #elif defined(STONE)
        lit *= .035 + .80 * smoothstep(.13, .81, facing + (paint.r - .39) * .31);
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
        vec3 meadow = mix(mix(uShade, uBlue, .13), uLight * vec3(.95, 1.17, .98), lit);
        float washEdge = smoothstep(.29,.72, texture2D(uBrush,vWorld.xz*.038 + vec2(.34,.71)).r + paint.r*.20);
        color = mix(color, meadow, washEdge*.71);
        float wetStone = (1.0 - smoothstep(-.55, .10, vWorld.y)) * smoothstep(3.,5., abs(vWorld.x));
        color = mix(color, mix(vec3(.052,.112,.114),color,.46), wetStone*.42);
      #endif
      float worn = (paint.g - .36) * .32 + (paint.b - .25) * .39 + (paint.r - .52) * .24;
      #ifdef BOULDER
        float growth = smoothstep(.45, .74, vStoneMoss + (paint.r - .39) * .56 + (paint.g - .40) * .32);
        color = mix(color, mix(uMossShade, uMossSun, lit), growth * .88);
      #endif
      color *= 1.0 + worn * pressure;
      float fleck = smoothstep(.53, .90, paint.b) * (0.10 + .32 * lit) * pressure;
      color = mix(color, mix(uBlue, uLight, .15 + .70 * lit), fleck);
      #if defined(WALL) || defined(STONE)
        float glint = smoothstep(.49, .83, paint.b) * smoothstep(.38, .67, paint.g);
        float veil = smoothstep(.1, .72, lit + leak * rays * .63);
        color = mix(color, mix(uGold, uLight, .68), glint * veil * (.24 + uWarmth * .25));
      #endif
      #ifdef BARK
        vec3 salt = texture2D(uBrush, (vWorld.xy + vWorld.zy * vec2(.42,.06)) * .68 / uBrushSize).rgb;
        float lichen = smoothstep(.48, .8, salt.g) * smoothstep(.46, .73, salt.r) * pressure;
        color = mix(color, mix(uBlue * 1.25, uLight * 1.05, lit), lichen * .31);
      #endif
      #if defined(TIMBER) || defined(LACQUER)
        float wornEdge = smoothstep(.59, .84, paint.g) * smoothstep(.48, .74, paint.r) * pressure;
        color = mix(color, mix(uBlue, uLight * 1.2, .32 + lit * .63), wornEdge * .31);
      #endif
      }
    #endif
    #ifdef LANDSCAPE
      float farAir = smoothstep(17.0, 111.0, distance(cameraPosition, vWorld));
      float heightAir = 1.0 - smoothstep(2.0, 23.0, vWorld.y);
      color = mix(color, uAirColor, farAir * (.51 + .28 * heightAir));
    #endif
    #ifdef SHRINE
      color *= mix(vec3(1.0), vec3(.27,.40,.60), uDusk);
      vec2 light = texture2D(uLanternLight, (vWorld.xz + vec2(32.0)) / 84.0).rg;
      light *= vec2(1.0 - smoothstep(.75, 3.2, abs(vWorld.y - 1.3)),
        1.0 - smoothstep(.65, 4.6, abs(vWorld.y - 3.1)));
      float glow = max(light.r * .72, light.g) * (.14 + uDusk * .86);
      vec3 goldMix = vec3(.72,.32,.095);
      #if defined(LACQUER) || defined(TIMBER)
        goldMix = vec3(.72,.17,.054);
      #elif defined(FOLIAGE)
        goldMix = vec3(.53,.48,.14);
      #endif
      color += goldMix * glow * (.09 + .31 * max(max(color.r, color.g), color.b));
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

const shrineRamps = {
  wall: ['#73675d', '#8c756f', '#eed6a6', '#eec691'],
  bark: ['#2c382d', '#516252', '#8d795b', '#b69466'],
  stone: ['#43575a', '#6a796c', '#b6b399', '#c4a380'],
  tile: ['#212d38', '#405454', '#7c8c70', '#aa9269'],
  timber: ['#3e3134', '#695044', '#936745', '#d48c55'],
  lacquer: ['#85392e', '#a94934', '#d26343', '#f18b55'],
  bronze: ['#242e2d', '#515750', '#917150', '#ba9559'],
  landSoil: ['#344d45', '#4e6558', '#938668', '#b79b76'],
  landStone: ['#425955', '#607369', '#a4a990', '#b8a689'],
  landMoss: ['#2e5145', '#456e50', '#81965f', '#9da873'],
  landBoulder: ['#425955', '#607369', '#a4a990', '#b8a689'],
};
const shrineFoliage = { deep: '#17372e', cold: '#355f50', mid: '#698956', lime: '#9cac68', cream: '#dcce92', mauve: '#829398' };

export function createPainterMaterials(brushTexture, { shrine = false, nursery = false, referenceTree = nursery } = {}) {
  const dusk = { value: 0 };
  const lanternLight = { value: null };
  const shared = {
    uBrush: { value: brushTexture },
    uDapple: { value: null },
    uSun: { value: SUN_DIRECTION },
    uIllustrated: { value: false },
    ...(shrine && { uDusk: dusk, uLanternLight: lanternLight }),
  };
  for (const [key, uniform] of Object.entries(parameterUniforms)) {
    shared[uniform] = { value: aestheticDefaults[key] };
  }

  const materials = {};
  const surfaceColors = new Map();
  for (const kind of ['wall', 'stone', 'bark', 'soil', 'tile', 'moss', 'timber', 'lacquer', 'paper', 'bronze', 'ceramic']) {
    const [shade, blue, light, gold] = paletteFor(kind);
    surfaceColors.set(kind, [shade, blue, light, gold]);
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

  const leafColors = Object.fromEntries(Object.entries(foliageRamp).map(([key, hex]) => [
    `uLeaf${key[0].toUpperCase()}${key.slice(1)}`, { value: new Color(hex) },
  ]));
  materials.foliage = new ShaderMaterial({
    name: 'Pigment / leaf marks',
    side: DoubleSide,
    defines: { FOLIAGE: 1 },
    uniforms: {
      ...shared,
      ...leafColors,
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
  if (nursery) materials.moss.defines.NURSERY_GROUND = 1;
  if (referenceTree) {
    for (const [name, base] of [['referenceBark', 'treeBark'], ['referenceFoliage', 'treeFoliage']]) {
      const material = materials[base];
      materials[name] = new ShaderMaterial({
        name: material.name, side: material.side, uniforms: material.uniforms,
        defines: { ...material.defines, NURSERY_TREE: 1 }, vertexShader, fragmentShader,
      });
    }
  }
  const landDapple = { value: null };
  const airColor = { value: new Color('#8599b9') };
  for (const [name, kind, source] of [
    ['landSoil', 'SOIL', null], ['landStone', 'STONE', null], ['landMoss', 'MOSS', null],
    ['landscapeBark', 'BARK', 'treeBark'], ['landscapeFoliage', 'FOLIAGE', 'treeFoliage'],
  ]) {
    const material = materials[source];
    const uniforms = { ...(material?.uniforms ?? shared), uDapple: landDapple, uAirColor: airColor };
    if (kind === 'FOLIAGE') {
      uniforms.uLeafCream = { value: new Color('#fff0c1') };
    }
    if (!source) {
      const [shade, blue, light, gold] = paletteFor(name);
      surfaceColors.set(name, [shade, blue, light, gold]);
      Object.assign(uniforms, { uShade: { value: shade }, uBlue: { value: blue }, uLight: { value: light }, uGold: { value: gold } });
    }
    materials[name] = new ShaderMaterial({
      name, ...(material ? { side: material.side } : {}), uniforms,
      defines: { ...(material?.defines ?? { [kind]: 1 }), LANDSCAPE: 1 },
      vertexShader, fragmentShader,
    });
  }

  const [mossShade, mossTone, mossLight] = paletteFor('landMoss');
  const boulderColors = paletteFor('landStone');
  surfaceColors.set('landBoulder', boulderColors);
  const wetMoss = mossShade.lerp(mossTone, .58);
  const originalMoss = wetMoss.clone();
  materials.landBoulder = new ShaderMaterial({
    name: 'Pigment / river stones and moss',
    uniforms: {
      ...materials.landStone.uniforms,
      uShade: { value: boulderColors[0] }, uBlue: { value: boulderColors[1] },
      uLight: { value: boulderColors[2] }, uGold: { value: boulderColors[3] },
      uMossShade: { value: wetMoss },
      uMossSun: { value: mossLight },
    },
    defines: { ...materials.landStone.defines, BOULDER: 1 },
    vertexShader,
    fragmentShader,
  });

  if (shrine) for (const material of Object.values(materials)) material.defines.SHRINE = 1;

  return {
    materials,
    setIllustrated(enabled) {
      shared.uIllustrated.value = enabled;
      for (const [kind, colors] of surfaceColors) {
        const ramp = shrine ? shrineRamps[kind] : enabled ? illustratedRamps[kind] : null;
        if (ramp) colors.forEach((color, index) => color.set(ramp[index]));
        else paletteFor(kind === 'landBoulder' ? 'landStone' : kind).forEach((color, index) => colors[index].copy(color));
      }
      for (const [name, color] of Object.entries(shrine ? shrineFoliage : enabled ? illustratedFoliage : foliageRamp)) {
        leafColors[`uLeaf${name[0].toUpperCase()}${name.slice(1)}`].value.set(color);
      }
      materials.landscapeFoliage.uniforms.uLeafCream.value.set(enabled ? '#fbe5a3' : '#fff0c1');
      airColor.value.set(shrine ? '#7e9697' : enabled ? '#9ccab8' : '#8599b9');
      if (shrine) wetMoss.set('#3c654a');
      else if (enabled) wetMoss.set('#379778');
      else wetMoss.copy(originalMoss);
      mossLight.set(shrine ? '#84955e' : enabled ? '#8fc478' : '#8aa664');
    },
    setLanternLight(texture) { lanternLight.value = texture; },
    setDusk(value) { dusk.value = value; },
    setDapple(texture) { shared.uDapple.value = texture; },
    setLandDapple(texture) { landDapple.value = texture; },
    setGroveTime(time) { groveTime.value = time; },
    setAesthetic(key, value) {
      if (Object.hasOwn(parameterUniforms, key) && Number.isFinite(value)) shared[parameterUniforms[key]].value = value;
    },
  };
}
