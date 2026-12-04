import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial } from 'three';

const layers = [
  { radius: 61, height: 17.5, phase: .91, shade: '#354f67', crest: '#6c8980', air: '#8199a7' },
  { radius: 84, height: 25.5, phase: 2.37, shade: '#485d81', crest: '#778da4', air: '#9ca8c1' },
  { radius: 116, height: 36.5, phase: 4.21, shade: '#6879a4', crest: '#91a1bd', air: '#aab5ca' },
  { radius: 155, height: 47.0, phase: 5.23, shade: '#8692b1', crest: '#a8b1c9', air: '#bec5d4' },
];
const illustratedLayers = [
  ['#377d82', '#65ab88', '#a0c9a6'],
  ['#51928f', '#83b398', '#b1d1b3'],
  ['#75a8a6', '#9dc7af', '#bfdbc1'],
  ['#9cbbb2', '#b4d1b9', '#d1e0c4'],
];

function ridgeHeight(angle, phase, height) {
  const folds = .52 + .14 * Math.sin(angle * 3 + phase) + .16 * Math.sin(angle * 5 - phase * .7)
    + .12 * Math.cos(angle * 9 + phase * 1.4) + .064 * Math.sin(angle * 17 - phase * 1.3)
    + .032 * Math.sin(angle * 29 + phase * 1.5);
  const remoteBanks = .82 + .20 * Math.cos(angle + 1.98) + .15 * Math.cos(angle * 2 + .21);
  return height * Math.max(.13, folds * remoteBanks);
}

function createRidgeGeometry({ radius, phase, height }) {
  const slices = 168;
  const positions = [];
  const uvs = [];
  const indices = [];
  const slopes = [[-.25,-.45],[-.12,.35],[-.035,.82],[0,1],[.065,.78],[.20,-.30]];
  for (let row = 0; row < slopes.length; row++) {
    const [depth, rise] = slopes[row];
    for (let i = 0; i <= slices; i++) {
      const angle = i / slices * Math.PI * 2;
      const ridge = ridgeHeight(angle, phase, height);
      const undulation = radius * (1 + .047 * Math.sin(angle * 3 + phase) + .028 * Math.cos(angle * 7 - phase));
      const r = undulation + depth * radius;
      const y = ridge * rise + (row === 3 ? 2 : Math.sin(angle*10+phase) * 1.1);
      positions.push(-10 + r * Math.cos(angle), y, 13 + r * Math.sin(angle));
      uvs.push(i / slices, row / (slopes.length - 1));
      if (i === slices || row === slopes.length - 1) continue;
      const a = row * (slices + 1) + i;
      indices.push(a, a + 1, a + slices + 1, a + 1, a + slices + 2, a + slices + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const mountainVertex = /* glsl */`
  varying vec3 vPlace;
  varying vec3 vSlope;
  void main() {
    vPlace = position;
    vSlope = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const mountainFragment = /* glsl */`
  uniform sampler2D uBrush;
  uniform float uTime;
  uniform float uHeight;
  uniform float uDistance;
  uniform vec3 uShade;
  uniform vec3 uCrest;
  uniform vec3 uAir;
  uniform bool uIllustrated;
  varying vec3 vPlace;
  varying vec3 vSlope;

  void main() {
    vec2 block = (vPlace.xz * vec2(.76, .93) + vPlace.y * vec2(.35,-.71)) * .040;
    vec3 pigment = texture2D(uBrush, block + uDistance*.013).rgb;
    vec3 fine = texture2D(uBrush, block * 2.9 + vec2(.33,.71)).rgb;
    float facing = .5 + .5 * dot(normalize(vSlope), normalize(vec3(-.63,.48,.51)));
    float wash = smoothstep(.13,.78,pigment.r*.68 + facing*.42);
    vec3 painted = mix(uShade, uCrest, wash) * (.92 + fine.g * .17);
    float dryRidge = smoothstep(.51,.84,pigment.r) * smoothstep(.57,.91,facing)
      * smoothstep(2.0,uHeight*.81,vPlace.y) * (1.0 - smoothstep(63.0,108.0,uDistance));
    painted = mix(painted, vec3(.63,.42,.26), dryRidge * .36);
    float band = 0.5 + 0.5 * sin(vPlace.x*.023 + vPlace.z*.017 + uTime*.13);
    float mist = 1.0 - smoothstep(-3.0, uHeight * (.66 + band*.10), vPlace.y);
    float depth = smoothstep(35.0,151.0,distance(cameraPosition,vPlace));
    vec3 color = mix(painted, uAir, min(.80, mist * (.36 + .08 * band) + depth * .24));
    if (uIllustrated) {
      float pigmentBand = smoothstep(.32,.59,pigment.r*.51+facing*.53);
      vec3 paperColor = mix(uShade, uCrest, pigmentBand) * (.93 + fine.g*.12);
      color = mix(paperColor, uAir, .12 + mist*.35 + depth*.12);
      float crestInk = (1.0-smoothstep(.09,.27,abs(dot(normalize(vSlope),normalize(cameraPosition-vPlace)))))
        * (1.0-depth) * .24;
      color *= 1.0 - crestInk;
    }
    gl_FragColor = vec4(color,1.0);
    #include <colorspace_fragment>
  }
`;

export function createMountainLayers(brushTexture) {
  const group = new Group();
  group.name = '远山叠嶂与淡蓝雾带';
  const timeUniform = { value: 0 };
  const illustrated = { value: false };
  for (let index = 0; index < layers.length; index++) {
    const layer = layers[index];
    const mesh = new Mesh(createRidgeGeometry(layer), new ShaderMaterial({
      name: 'Mountain pigment', side: DoubleSide,
      uniforms: {
        uBrush: { value: brushTexture }, uTime: timeUniform, uHeight: { value: layer.height },
        uDistance: { value: layer.radius }, uShade: { value: new Color(layer.shade) }, uIllustrated: illustrated,
        uCrest: { value: new Color(layer.crest) }, uAir: { value: new Color(layer.air) },
      },
      vertexShader: mountainVertex, fragmentShader: mountainFragment,
    }));
    mesh.name = `山峦 · ${index + 1}`;
    group.add(mesh);
  }
  return {
    group, update: (time) => { timeUniform.value = time; }, layerCount: layers.length,
    setIllustrated(enabled) {
      illustrated.value = enabled;
      group.children.forEach(({ material }, index) => {
        const { shade, crest, air } = layers[index];
        const colors = enabled ? illustratedLayers[index] : [shade, crest, air];
        material.uniforms.uShade.value.set(colors[0]);
        material.uniforms.uCrest.value.set(colors[1]);
        material.uniforms.uAir.value.set(colors[2]);
      });
    },
  };
}
