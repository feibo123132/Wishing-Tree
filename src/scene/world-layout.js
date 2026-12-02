import { CatmullRomCurve3, MathUtils, Vector3 } from 'three';

export const WATER_LEVEL = -0.40;
export const LAKE = { x: -26, z: 13.8, rx: 10.4, rz: 11.7 };
export const COURTYARD_GROUND = { minX: -14.57, maxX: 12.68, minZ: -14.25, maxZ: 15.00, y: -0.032 };
export const WORLD_LIMITS = { minX: -43, maxX: 21, minZ: -14.4, maxZ: 52.5 };

export const templePath = [[10.3,49.2],[8.2,46.1],[5.6,42.7],[7.2,38.6],[4.4,34.7],[4.65,29.9],[2.8,24.0],[3.6,19.4],[3.6,16.8]];
export const shorePath = [[3.1,24],[-2.8,25.1],[-9.3,24.2],[-16.1,26.15],[-23.9,28.1],[-31.5,27.8],[-37.1,24.5],[-39.0,20.2]];
export const westPath = [[-14.9,5.45],[-17.1,5.15],[-20.0,3.1],[-24.9,.05],[-30.6,.10],[-36.3,4.4],[-38.9,10.9],[-39.0,20.2]];
export const bankPath = [[-14.9,5.45],[-15.25,8.15],[-15.58,12.0],[-15.60,17.7],[-15.03,22.0],[-16.1,26.15]];
export const trailhead = templePath[0];

function shoreRadius(angle) {
  return 1 + 0.077 * Math.sin(angle * 3 + 0.45)
    + 0.044 * Math.cos(angle * 5 - 0.6) + 0.025 * Math.sin(angle * 8 + 1.1)
    - 0.265 * Math.max(0, Math.cos(angle)) ** 5;
}

export function lakeMetric(x, z) {
  const dx = (x - LAKE.x) / LAKE.rx;
  const dz = (z - LAKE.z) / LAKE.rz;
  return Math.hypot(dx, dz) / shoreRadius(Math.atan2(dz, dx));
}

export function lakePoint(angle, ratio = 1) {
  const radius = shoreRadius(angle) * ratio;
  return [LAKE.x + LAKE.rx * radius * Math.cos(angle), LAKE.z + LAKE.rz * radius * Math.sin(angle)];
}

export const lakeMetricGLSL = /* glsl */`
  float landscapeLakeMetric(vec2 p) {
    vec2 q = (p - vec2(-26.0, 13.8)) / vec2(10.4, 11.7);
    float theta = atan(q.y, q.x + .00001);
    float rim = 1.0 + .077*sin(theta*3.0+.45)+.044*cos(theta*5.0-.6)+.025*sin(theta*8.0+1.1)
      - .265*pow(max(0.0,cos(theta)),5.0);
    return length(q) / rim;
  }
`;

const track = (name, positions, elevations, width) => {
  const curve = new CatmullRomCurve3(positions.map(([x, z], index) => new Vector3(x, elevations[index], z)), false, 'centripetal');
  const points = curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.58));
  const segments = points.slice(1).map((b, index) => {
    const a = points[index];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    return { a, b, dx, dz, lengthSquared: dx * dx + dz * dz };
  });
  return { name, curve, width, segments };
};

export const trails = [
  track('south-approach', templePath, [2.4,2.04,1.50,1.15,.78,.47,.20,.02,-.032], 1.26),
  track('south-bank', shorePath, [.20,.44,.62,.44,.37,.54,.64,.73], .86),
  track('west-forest', westPath, [-.032,.0,.36,.97,1.43,1.41,1.26,.73], .84),
  track('east-bank', bankPath, [-.032,.05,.19,.30,.37,.44], .75),
];

const terrainRidges = [
  [-43, -7, 7.3, 12.4, 13.1], [-30, -15, 6.8, 9.0, 10.2],
  [-19, -23, 9.9, 11.5, 9.1], [1.7, -23, 7.7, 15.8, 8.7],
  [21, -13, 8.3, 11.2, 14.2], [23, 15, 5.4, 10.8, 16.1],
  [18, 38, 5.9, 12.8, 12.2], [1, 53, 3.6, 12.0, 9.1],
  [-29, 39.5, 4.2, 12.1, 8.8], [-44, 29, 4.3, 9.5, 11.8],
  [-45, 11, 5.1, 9.7, 10.8], [-9.9, 34, 2.9, 6.5, 6.7],
  [-.4, 40.5, 2.3, 4.6, 5.8], [11.9, 32.9, 2.6, 4.8, 5.5],
  [10.25, 41.35, 1.65, 3.8, 3.45],
];

const { clamp, lerp, smoothstep } = MathUtils;

function distanceOutside(x, z) {
  return Math.hypot(
    Math.max(COURTYARD_GROUND.minX - x, x - COURTYARD_GROUND.maxX, 0),
    Math.max(COURTYARD_GROUND.minZ - z, z - COURTYARD_GROUND.maxZ, 0),
  );
}

export function trailDistance(x, z) {
  let distance = Infinity;
  for (const { segments } of trails) {
    for (const { a, dx, dz, lengthSquared } of segments) {
      const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / lengthSquared, 0, 1);
      distance = Math.min(distance, (x - a.x - dx * u) ** 2 + (z - a.z - dz * u) ** 2);
    }
  }
  return Math.sqrt(distance);
}

export function terrainHeight(x, z) {
  const outside = distanceOutside(x, z);
  if (outside === 0) return COURTYARD_GROUND.y;
  let relief = .40 * Math.sin(x * .163 + z * .106) * Math.cos(z * .17 - x * .095)
    + .19 * Math.sin(x * .47 + z * .33);
  for (const [cx, cz, height, rx, rz] of terrainRidges) {
    const radial = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    relief += height * Math.exp(-radial * 1.65);
  }
  let height = lerp(COURTYARD_GROUND.y, relief, smoothstep(outside, 0, 5.4));
  let nearest = 15.21;
  let grade = height;
  for (const { segments } of trails) {
    for (const { a, b, dx, dz, lengthSquared } of segments) {
      if (Math.abs(x - a.x) > 4.6 || Math.abs(z - a.z) > 4.6) continue;
      const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / lengthSquared, 0, 1);
      const distance = (x - a.x - dx * u) ** 2 + (z - a.z - dz * u) ** 2;
      if (distance >= nearest) continue;
      nearest = distance;
      grade = lerp(a.y, b.y, u);
    }
  }
  height = lerp(height, grade, (1 - smoothstep(Math.sqrt(nearest), .68, 3.90)) * smoothstep(outside, 0, 1.7));

  if (x < -12 && x > -41 && z < 29 && z > -2) {
    const rim = lakeMetric(x, z);
    if (rim <= 1.0) return WATER_LEVEL - (1 - rim) ** 1.02 * 2.23;
    if (rim < 1.16) {
      const bank = WATER_LEVEL + (rim - 1) * 4.8;
      height = lerp(bank, Math.max(height, bank), smoothstep(rim, 1.01, 1.16));
    }
  }
  return height;
}

export function exteriorWalkable(x, z) {
  if (x < -14 && lakeMetric(x, z) < 1.014) return false;
  // The far ridges enclose the explorable trails and glades.
  return terrainHeight(x, z) <= 4.65 || trailDistance(x, z) <= 2.1;
}

export function probeWorldRoutes(navigation) {
  const namedPaths = trails.map(({ name, curve }) =>
    [name, curve.getSpacedPoints(Math.ceil(curve.getLength() / .30)).map(({ x, z }) => [x, z])]);
  namedPaths.push(['south-gate', [[3.6,16.8],[3.6,15],[3.6,13.6],[3.6,12]]]);
  namedPaths.push(['west-arch', [[-14.9,5.45],[-14.4,5.45],[-13.3,5.45]]]);
  const routes = namedPaths.map(([name, points]) => {
    let [x,z] = points[0];
    let y = navigation.floorAt(x,z);
    let drift = 0;
    for (const [goalX,goalZ] of points.slice(1)) {
      ({x,z,y} = navigation.move(x,z,goalX-x,goalZ-z));
      drift = Math.max(drift, Math.hypot(x-goalX,z-goalZ));
    }
    return { name, completed: drift < .36, drift: Number(drift.toFixed(3)), samples: points.length, end: [x,y,z] };
  });
  const [bankX, bankZ] = lakePoint(0, 1.14);
  const start = navigation.place(bankX, bankZ);
  const end = navigation.move(start.x, start.z, LAKE.x-start.x, LAKE.z-start.z);
  const lakeStop = lakeMetric(end.x,end.z);
  const waterBlocked = !exteriorWalkable(LAKE.x, LAKE.z) && lakeStop > 1 && Math.abs(end.x-LAKE.x) > 1;
  return { routes, waterBlocked, lakeStop, passed: routes.every((route) => route.completed) };
}
