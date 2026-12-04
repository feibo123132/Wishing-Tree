import { ClampToEdgeWrapping, Color, DataTexture, LinearFilter, RGBAFormat, ShaderMaterial } from 'three';
import { masonryZone } from './temple.js';

export function createShrineLanterns(materials) {
  const warm = new Color('#ffe0a2');
  const unlit = new Color('#9c8056');
  const paper = new ShaderMaterial({
    uniforms: { wash: materials.paper.uniforms.uBrush, tint: { value: unlit.clone() }, dusk: { value: 0 } },
    vertexShader: `varying vec2 st;
      void main() { st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D wash;
      uniform vec3 tint;
      uniform float dusk;
      varying vec2 st;
      void main() {
        vec3 pigment=texture2D(wash,st*.73).rgb;
        vec2 center=st-vec2(.5,.39);
        float ember=1.0-smoothstep(.04,.61,length(center));
        vec3 light=tint*(.83+pigment.r*.23)*mix(1.0,.61+ember*.43,dusk);
        gl_FragColor=vec4(light,1.0);
        #include <colorspace_fragment>
      }`,
  });
  const zone = masonryZone('苔石灯笼与铜吊灯', { ...materials, lanternPaper: paper });
  const points = [];

  function stone(x, y, z, scale) {
    const { turned, panel } = zone;
    const disc = (kind, level, bottom, top, height, sides = 8) =>
      turned(kind, [x, y + level * scale, z], bottom * scale, top * scale, height * scale, sides);
    const slab = (kind, level, width, height, depth = width) =>
      panel(kind, [x, y + level * scale, z], [width * scale, height * scale, depth * scale]);
    disc('landStone', .10, .49, .41, .22);
    disc('landMoss', .22, .41, .31, .11);
    disc('landStone', .36, .26, .16, .23);
    disc('landStone', .71, .13, .15, .65);
    disc('landStone', 1.02, .15, .28, .13);
    slab('landStone', 1.14, .69, .106);
    slab('lanternPaper', 1.35, .31, .34, .31);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      panel('landStone', [x + dx * .218 * scale, y + 1.36 * scale, z + dz * .218 * scale],
        [.15 * scale, .38 * scale, .15 * scale]);
    }
    slab('landStone', 1.49, .57, .10);
    disc('landStone', 1.62, .49, .46, .16, 6);
    disc('landMoss', 1.75, .475, .13, .20, 6);
    disc('landStone', 1.89, .115, .075, .11, 6);
    disc('landMoss', 1.99, .104, .012, .12, 6);
    points.push({ x, z, channel: 0, range: 3.0 * scale, strength: .77 });
  }

  function hanging(x, ceiling, z, scale = 1) {
    const { turned, panel, bar } = zone;
    const y = ceiling - .80 * scale;
    const metal = (height, bottom, top, thickness) =>
      turned('bronze', [x, y + height * scale, z], bottom * scale, top * scale, thickness * scale, 4);
    bar('bronze', [x, ceiling, z], [x, y + .32 * scale, z], .046, .046, true);
    metal(.305, .46, .13, .29);
    metal(.185, .39, .43, .10);
    metal(-.29, .20, .33, .14);
    panel('lanternPaper', [x, y - .023 * scale, z], [.385 * scale, .41 * scale, .385 * scale]);
    for (const side of [-1, 1]) {
      const edge = side * .204 * scale;
      for (const cross of [-1, -.35, .35, 1]) {
        const offset = cross * .203 * scale;
        panel('bronze', [x + edge, y - .02 * scale, z + offset], [.027, .43 * scale, .034]);
        panel('bronze', [x + offset, y - .02 * scale, z + edge], [.034, .43 * scale, .027]);
      }
      panel('bronze', [x + edge, y - .03 * scale, z], [.027, .043, .43 * scale]);
      panel('bronze', [x, y - .03 * scale, z + edge], [.43 * scale, .043, .027]);
    }
    metal(-.41, .072, .092, .13);
    points.push({ x, z, channel: 1, range: 3.55 * scale, strength: .91 });
  }

  function finish() {
    const size = 256;
    const span = 84;
    const min = -32;
    const data = new Uint8Array(size * size * 4);
    for (const { x, z, channel, range, strength } of points) {
      const toPixel = (value) => (value - min) * size / span;
      const toWorld = (pixel) => min + (pixel + .5) * span / size;
      const distanceSquared = range * range;
      for (let row = Math.max(0, Math.floor(toPixel(z - range))); row < Math.min(size, toPixel(z + range)); row++) {
        for (let col = Math.max(0, Math.floor(toPixel(x - range))); col < Math.min(size, toPixel(x + range)); col++) {
          const separation = (toWorld(col) - x) ** 2 + (toWorld(row) - z) ** 2;
          if (separation >= distanceSquared) continue;
          const index = (row * size + col) * 4 + channel;
          const power = (1 - separation / distanceSquared) ** 2;
          data[index] = Math.min(255, data[index] + Math.round(255 * strength * power));
        }
      }
    }
    const light = new DataTexture(data, size, size, RGBAFormat);
    light.wrapS = light.wrapT = ClampToEdgeWrapping;
    light.minFilter = light.magFilter = LinearFilter;
    light.needsUpdate = true;
    return { group: zone.finish(), light,
      stoneCount: points.filter(point => point.channel === 0).length,
      hangingCount: points.filter(point => point.channel === 1).length,
      update(dusk) {
        paper.uniforms.dusk.value = dusk;
        paper.uniforms.tint.value.copy(unlit).lerp(warm, .12 + dusk * .88);
      },
    };
  }

  return { stone, hanging, finish };
}
