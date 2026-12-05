import {
  BackSide, Color, Mesh, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, WebGLRenderer,
} from 'three';

function addSky(scene, brushTexture) {
  const sky = new Mesh(new SphereGeometry(225, 32, 16), new ShaderMaterial({
    name: 'Courtyard sky',
    side: BackSide,
    depthWrite: false,
    uniforms: {
      low: { value: new Color('#c7c6bc') },
      high: { value: new Color('#7795b5') },
      wash: { value: new Color('#a7a9bc') },
      grain: { value: brushTexture },
    },
    vertexShader: /* glsl */`
      varying vec3 vPosition;
      void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // Keep the back of the sky visible when the camera pulls away from the tree.
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 low;
      uniform vec3 high;
      uniform vec3 wash;
      uniform sampler2D grain;
      varying vec3 vPosition;
      void main() {
        vec3 direction = normalize(vPosition);
        float haze = smoothstep(-.10, .61, direction.y + direction.x * .16);
        vec3 pigment = texture2D(grain, vec2(direction.x - direction.z * .28, direction.y) * 1.15).rgb;
        vec3 color = mix(low, high, haze);
        color = mix(color, wash, pigment.r * .2);
        gl_FragColor = vec4(color * (.985 + pigment.b * .052), 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.renderOrder = -10;
  scene.add(sky);
  return sky.material.uniforms;
}

export function createRenderer(canvas, brushTexture, { shrine = false } = {}) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    powerPreference: 'default',
  });
  if (!context) throw new Error('需要启用 WebGL 2 才能打开庭院。');

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor('#a8afbf');
  const scene = new Scene();
  const sky = addSky(scene, brushTexture);
  const night = ['#849096', '#344961', '#626e83'].map((hex) => new Color(hex));
  const twilight = ['#e4ca9a', '#899baa', '#c2a6a0'].map((hex) => new Color(hex));
  const adapterInfo = context.getExtension('WEBGL_debug_renderer_info');
  const adapter = adapterInfo
    ? context.getParameter(adapterInfo.UNMASKED_RENDERER_WEBGL)
    : context.getParameter(context.RENDERER);

  function resize(width, height, profile, quality = 1) {
    const pixelRatio = Math.min(window.devicePixelRatio, profile.dpr,
      Math.sqrt(profile.pixels / (width * height))) * quality;
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    return pixelRatio;
  }

  return {
    renderer, scene, adapter, resize,
    setDusk(progress) {
      for (const [index, key] of ['low', 'high', 'wash'].entries()) {
        sky[key].value.copy(twilight[index]).lerp(night[index], progress);
      }
    },
    setIllustrated(enabled) {
      if (shrine) return;
      sky.low.value.set(enabled ? '#dceacb' : '#c7c6bc');
      sky.high.value.set(enabled ? '#9dcfc5' : '#7795b5');
      sky.wash.value.set(enabled ? '#d0e4c6' : '#a7a9bc');
    },
  };
}
