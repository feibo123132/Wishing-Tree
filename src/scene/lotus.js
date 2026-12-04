import { CircleGeometry, Color, Group, InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry } from 'three';
import { randomFrom } from '../palette.js';
import { lakePoint, WATER_LEVEL } from './world-layout.js';

export function createLotus(seed) {
  const random = randomFrom(seed);
  const group = new Group();
  group.name = '青溪绘本 · 荷塘';
  const leaves = [];
  const petals = [];
  const centers = [];
  const pose = new Object3D();
  const leafColors = ['#79a968', '#a7bd6d', '#599869', '#82b486'];
  const petalColors = ['#f5aa9e', '#f6bfab', '#fae0bb'];

  for (const [angle, reach, count] of [[-.55,.83,13],[.48,.81,10],[1.30,.82,19],[2.42,.79,24],[-2.83,.82,13],[-1.64,.81,11]]) {
    for (let index = 0; index < count; index++) {
      const [x,z] = lakePoint(angle + (random() - .5) * .23, reach + (random() - .55) * .18);
      const size = .29 + random() * .43;
      const turn = random() * Math.PI * 2;
      const level = WATER_LEVEL + .018 + random() * .012;
      leaves.push({ x, z, y: level, turn, scale: [size, 1, size * .86], color: leafColors[index % leafColors.length] });
      if (index % 7 !== 2) continue;
      centers.push({ x, z, y: level + .09, turn: 0, scale: [.11,.09,.11], color: '#eabd68' });
      for (let petal = 0; petal < 7; petal++) {
        const phi = petal * Math.PI * 2 / 7 + turn;
        petals.push({ x: x + Math.sin(phi) * .11, z: z + Math.cos(phi) * .11, y: level + .072,
          turn: phi, scale: [.114, .079 + random() * .046, .194], color: petalColors[petal % petalColors.length] });
      }
    }
  }

  function batch(geometry, items, rim = false) {
    const mesh = new InstancedMesh(geometry, new MeshBasicMaterial(), items.length);
    const color = new Color();
    items.forEach((item, index) => {
      pose.position.set(item.x, item.y - (rim ? .007 : 0), item.z);
      pose.rotation.y = item.turn;
      pose.scale.set(...item.scale);
      if (rim) pose.scale.multiplyScalar(1.065);
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      mesh.setColorAt(index, color.set(rim ? '#477a61' : item.color));
    });
    group.add(mesh);
  }

  const leaf = new CircleGeometry(.50, 22, .18, Math.PI * 2 - .36);
  leaf.rotateX(-Math.PI / 2);
  const flower = new SphereGeometry(.5, 8, 5);
  batch(leaf, leaves, true);
  batch(leaf, leaves);
  batch(flower, petals);
  batch(flower, centers);
  group.visible = false;
  return group;
}
