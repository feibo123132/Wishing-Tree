import { MathUtils } from 'three';

const courtyardLimits = { minX: -18, maxX: 15.5, minZ: -14.4, maxZ: 19.2 };
const playerRadius = 0.27;
const maximumRise = 0.34;
const probeStep = 0.13;
const rootCore = { minX: -3.64, maxX: -1.55, minZ: -0.37, maxZ: 1.69 };
const { clamp } = MathUtils;

export function createNavigation(colliders, floorPatches, {
  limits = courtyardLimits, ground = () => 0, walkable = () => true,
} = {}) {
  const treeBounds = { ...rootCore };
  const obstacles = [...colliders, treeBounds];

  function setTreeScale(scale) {
    const x = -2.6, z = .67;
    treeBounds.minX = x + (rootCore.minX - x) * scale;
    treeBounds.maxX = x + (rootCore.maxX - x) * scale;
    treeBounds.minZ = z + (rootCore.minZ - z) * scale;
    treeBounds.maxZ = z + (rootCore.maxZ - z) * scale;
  }

  function floorAt(x, z) {
    let floor = ground(x, z);
    for (const patch of floorPatches) {
      if (x >= patch.minX && x <= patch.maxX && z >= patch.minZ && z <= patch.maxZ) {
        floor = Math.max(floor, patch.y);
      }
    }
    return floor;
  }

  function blocked(x, z) {
    if (x < limits.minX || x > limits.maxX || z < limits.minZ || z > limits.maxZ) return true;
    return !walkable(x, z) || obstacles.some(({ minX, maxX, minZ, maxZ }) => {
      const dx = x - clamp(x, minX, maxX);
      const dz = z - clamp(z, minZ, maxZ);
      return dx * dx + dz * dz < playerRadius * playerRadius;
    });
  }

  function place(x, z) {
    x = clamp(x, limits.minX, limits.maxX);
    z = clamp(z, limits.minZ, limits.maxZ);
    if (!blocked(x, z)) return { x, z, y: floorAt(x, z) };
    for (let ring = 1; ring <= 16; ring++) {
      for (let spoke = 0; spoke < 16; spoke++) {
        const angle = spoke * Math.PI / 8;
        const nextX = x + Math.cos(angle) * ring * 0.24;
        const nextZ = z + Math.sin(angle) * ring * 0.24;
        if (!blocked(nextX, nextZ)) return { x: nextX, z: nextZ, y: floorAt(nextX, nextZ) };
      }
    }
    return { x: 3.6, z: 15.2, y: floorAt(3.6, 15.2) };
  }

  function move(x, z, dx, dz) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / probeStep));
    const stepX = dx / steps;
    const stepZ = dz / steps;
    let y = floorAt(x, z);
    for (let i = 0; i < steps; i++) {
      const xCandidate = x + stepX;
      const yAtX = floorAt(xCandidate, z);
      if (!blocked(xCandidate, z) && yAtX <= y + maximumRise) {
        x = xCandidate;
        y = yAtX;
      }
      const zCandidate = z + stepZ;
      const yAtZ = floorAt(x, zCandidate);
      if (!blocked(x, zCandidate) && yAtZ <= y + maximumRise) {
        z = zCandidate;
        y = yAtZ;
      }
    }
    return { x, z, y };
  }

  return { floorAt, place, move, setTreeScale };
}
