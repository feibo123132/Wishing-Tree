import { BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, MathUtils, Object3D, Sphere, Vector3 } from 'three';
import { randomFrom } from '../palette.js';

export const FALLING_LEAF_COUNT = 26;

export function createFallingLeaves(material, seed, wind) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -0.51, 0.02, 0.00, -0.21, -0.34, 0.04, 0.25, -0.29, 0.01,
    0.53, 0.07, -0.03, 0.24, 0.29, 0.01, -0.15, 0.39, 0.02,
  ], 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([
    0, 0.51, 0.29, 0.16, 0.75, 0.21, 1, 0.57, 0.74, 0.79, 0.35, 0.89,
  ], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  geometry.computeVertexNormals();
  const random = randomFrom(seed);
  const pigments = [];
  const marks = [];
  const leaves = Array.from({ length: FALLING_LEAF_COUNT }, () => {
    const size = 0.060 + 0.102 * random() ** 1.5;
    const angle = random() * Math.PI * 2;
    const radius = 0.6 + 6.2 * Math.sqrt(random());
    const anchor = new Vector3(-2.25 + radius * Math.cos(angle), 4.7 + random() * 5.7, 0.5 + radius * 0.65 * Math.sin(angle));
    const cycle = 11.5 + random() * 12;
    pigments.push(0.22 + random() * 0.59, 0.46 + random() * 0.39, 0.37 + random() * 0.54);
    marks.push(random());
    return { anchor, size, cycle, offset: random() * cycle, twist: 0.8 + random() * 1.75, phase: angle };
  });
  geometry.setAttribute('aTone', new InstancedBufferAttribute(new Float32Array(pigments), 3));
  geometry.setAttribute('aMark', new InstancedBufferAttribute(new Float32Array(marks), 1));
  const mesh = new InstancedMesh(geometry, material, leaves.length);
  mesh.name = '缓落的碎色叶片';
  mesh.boundingSphere = new Sphere(new Vector3(-2.25, 5.25, .5), 10);
  const transform = new Object3D();
  const flow = new Vector3();

  function update(time) {
    for (let index = 0; index < mesh.count; index++) {
      const { anchor, size, cycle, offset, twist, phase } = leaves[index];
      const elapsed = (time + offset) % cycle;
      const progress = elapsed / cycle;
      wind.sample(anchor, time, 1, flow);
      transform.position.set(
        anchor.x + progress * (0.45 + 0.72 * (1 + Math.cos(phase))) + Math.sin(elapsed * 1.02 + phase) * 0.21 + flow.x * 1.85,
        MathUtils.lerp(anchor.y, 0.045, progress) + Math.sin(elapsed * 1.55) * 0.058 * (1 - progress),
        anchor.z + Math.sin(elapsed * 0.90 + phase) * 0.38 + flow.z * 2.4,
      );
      transform.rotation.set(
        phase + elapsed * twist * 0.64,
        Math.cos(elapsed * 0.92 + phase) * 0.83 + elapsed * 0.33,
        elapsed * twist * 0.47 + flow.x * 1.8,
      );
      const fade = MathUtils.smoothstep(progress, 0, 0.09) * (1 - MathUtils.smoothstep(progress, 0.93, 1));
      const diameter = Math.max(0.0001, size * fade);
      transform.scale.set(diameter, diameter * 0.79, diameter);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  update(0);
  return { mesh, update, get count() { return mesh.count; },
    setDensity(factor) { mesh.count = Math.round(leaves.length * factor); } };
}
