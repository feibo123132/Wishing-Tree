import * as THREE from 'three'
import { COURTYARD_GROUND } from './world-layout.js'
import { createGardenProps } from './garden-props.js'

const roots = { x: -2.6, z: 0.67 }
const connections = [
  { id: 'west-forest', position: [-14.9, 0, 5.45], direction: [-1, 0, 0] },
  { id: 'south-approach', position: [3.6, 0, 16.8], direction: [0, 0, 1] },
]

// Route coordinates are [x, z, half-width] from the approach toward each destination.
const routeProfiles = [
  [[3.6, 17.2, 0.98], [3.6, 13.6, 1.47], [4.11, 11.0, 1.25], [4.65, 8.0, 1.33],
    [3.37, 5.2, 1.59], [2.2, 4.0, 2.08], [2.26, 1.10, 2.98], [2.32, -1.32, 2.38],
    [1.86, -3.42, 1.63], [1.25, -5.96, 1.52]],
  [[2.73, 4.55, 1.21], [-0.6, 4.96, 1.20], [-3.5, 5.52, 1.00], [-5.46, 6.29, 0.86],
    [-8.72, 6.14, 0.78], [-11.64, 5.38, 0.76], [-15.6, 5.45, 0.93]],
  [[1.38, -2.98, 1.00], [-1.14, -3.67, 0.91], [-3.70, -3.44, 0.90], [-5.69, -2.25, 0.84],
    [-6.95, 0.15, 0.91], [-6.41, 2.70, 0.86], [-4.78, 5.03, 1.01]],
  [[3.88, 4.47, 0.94], [5.56, 5.44, 0.84], [7.09, 6.14, 0.98], [9.50, 6.22, 1.00]],
  [[3.12, -2.67, 1.05], [5.46, -2.48, 0.72], [7.43, -2.21, 0.65], [9.56, -2.30, 0.83]],
]

const routes = routeProfiles.map((profile) => {
  const curve = new THREE.CatmullRomCurve3(profile.map(([x, z]) => new THREE.Vector3(x, 0, z)))
  const steps = (profile.length - 1) * 7
  const samples = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const segment = Math.min(profile.length - 2, Math.floor(t * (profile.length - 1)))
    const width = THREE.MathUtils.lerp(profile[segment][2], profile[segment + 1][2],
      t * (profile.length - 1) - segment)
    return { ...curve.getPoint(t), width }
  })
  return samples.slice(1).map(({ x, z, width }, i) => {
    const a = samples[i]
    const dx = x - a.x
    const dz = z - a.z
    return { x: a.x, z: a.z, dx, dz, length2: dx * dx + dz * dz, width: a.width, spread: width - a.width }
  })
})

function pathClearance(x, z) {
  let best = -Infinity
  for (const legs of routes) {
    for (const leg of legs) {
      const dx = x - leg.x
      const dz = z - leg.z
      const t = THREE.MathUtils.clamp((dx * leg.dx + dz * leg.dz) / leg.length2, 0, 1)
      const clearance = leg.width + t * leg.spread - Math.hypot(dx - t * leg.dx, dz - t * leg.dz)
      best = Math.max(best, clearance)
    }
  }
  return best
}

function randomFrom(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function triangle(buffer, a, b, c) {
  buffer.push(...a, ...b, ...c)
}

function quad(buffer, a, b, c, d) {
  triangle(buffer, a, b, c)
  triangle(buffer, a, c, d)
}

function addSurface(parent, material, positions, name) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  parent.add(mesh)
  return mesh
}

function clipCell(polygon, site, other) {
  const [x, z] = site
  const dx = other[0] - x
  const dz = other[1] - z
  const limit = 0.5 * (other[0] ** 2 + other[1] ** 2 - x * x - z * z)
  const clipped = []

  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const da = dx * a[0] + dz * a[1] - limit
    const db = dx * b[0] + dz * b[1] - limit
    if (da <= 0) clipped.push(a)
    if ((da <= 0) !== (db <= 0)) {
      const t = da / (da - db)
      clipped.push([THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t)])
    }
  }

  return clipped
}

function makeGround(group, materials, random) {
  const { minX, maxX, minZ, maxZ, y } = COURTYARD_GROUND
  const earth = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ)
  earth.rotateX(-Math.PI / 2)
  earth.translate((minX + maxX) / 2, y, (minZ + maxZ) / 2)
  const earthMesh = new THREE.Mesh(earth, materials.soil)
  earthMesh.name = 'Courtyard soil'
  group.add(earthMesh)

  const siteRows = 32
  const siteColumns = 38
  const sites = []
  for (let j = 0; j < siteRows; j += 1) {
    for (let i = 0; i < siteColumns; i += 1) {
      const x = -18 + (i + 0.47 * (j % 2) + (random() - 0.5) * 0.59) * 0.88
      const z = -8.7 + (j + 0.5 + (random() - 0.5) * 0.56) * 0.84
      sites.push([x, z, i, j])
    }
  }

  const paving = []
  const slabs = []
  const moss = []
  for (const site of sites) {
    const [x, z, column, row] = site
    const pathEdge = pathClearance(x, z)
    const rootDistance = Math.hypot((x - roots.x) * 0.88, (z - roots.z) * 1.02)
    const angle = Math.atan2(z - roots.z, x - roots.x)
    const rootMargin = 2.93 + 0.34 * Math.cos(angle * 3 + 0.2) + 0.29 * Math.sin(angle + 0.55)
    const wornEdge = 0.16 * Math.sin(x * 3.95 + z * 2.62) + 0.082 * Math.cos(z * 5.82 - x)
    const paved = rootDistance > rootMargin && pathEdge + wornEdge > -0.08 + random() * 0.45
      && random() > (pathEdge < 0.57 ? 0.09 : 0.012)
    if (!paved) {
      const innerGarden = x > -14.25 && x < 12.0 && z > -7.65 && z < 13.55
      const wave = 0.48 + Math.sin(x * 0.61 + z * 0.27) * Math.cos(z * 0.60 - x * 0.18) * 0.33
      const threshold = x < -6.5 || rootDistance < 4.7 ? 0.31 : 0.56
      if (innerGarden && wave + random() * 0.35 > threshold && rootDistance > 0.78) {
        const patches = rootDistance < 4.7 || x < -6.4 ? 4 : 3
        for (let i = 0; i < patches; i += 1) {
          const dx = (random() - 0.5) * 0.79
          const dz = (random() - 0.5) * 0.83
          mossPatch(moss, x + dx, z + dz, 0.09 + (x < -6 ? 0.50 : 0.35) * random(), random)
        }
      }
      continue
    }

    let cell = [[x - 1.5, z - 1.35], [x + 1.5, z - 1.35], [x + 1.5, z + 1.35], [x - 1.5, z + 1.35]]
    for (let j = Math.max(0, row - 2); j <= Math.min(siteRows - 1, row + 2); j += 1) {
      for (let i = Math.max(0, column - 2); i <= Math.min(siteColumns - 1, column + 2); i += 1) {
        const other = sites[j * siteColumns + i]
        if (other !== site) cell = clipCell(cell, site, other)
      }
    }

    const rim = []
    const top = []
    const height = -0.004 + 0.023 * random() ** 1.4
    for (let i = 0; i < cell.length; i += 1) {
      const a = cell[i]
      const b = cell[(i + 1) % cell.length]
      const clippedCorner = THREE.MathUtils.lerp(0.06, 0.19, random())
      for (const t of [clippedCorner, 0.36 + 0.26 * random(), 1 - clippedCorner]) {
        const vx = THREE.MathUtils.lerp(a[0], b[0], t)
        const vz = THREE.MathUtils.lerp(a[1], b[1], t)
        const gap = 0.963 - 0.046 * random()
        const surface = gap - 0.037 - 0.048 * random()
        rim.push([THREE.MathUtils.lerp(x, vx, gap), -0.028, THREE.MathUtils.lerp(z, vz, gap)])
        top.push([THREE.MathUtils.lerp(x, vx, surface), height + (random() - 0.5) * 0.011, THREE.MathUtils.lerp(z, vz, surface)])
      }
    }

    const cap = [x, height + 0.002, z]
    slabs.push({ cap, rim, top })
    for (let i = 0; i < rim.length; i += 1) {
      const next = (i + 1) % rim.length
      quad(paving, rim[next], rim[i], top[i], top[next])
      triangle(paving, cap, top[next], top[i])
    }

    if (random() > 0.44) {
      const edge = cell[Math.floor(random() * cell.length)]
      if (edge) mossPatch(moss, edge[0], edge[1], 0.029 + random() * (pathEdge < 0.7 ? 0.21 : 0.11), random)
    }
  }

  addSurface(group, materials.stone, paving, 'Irregular fractured flagstones')
  addSurface(group, materials.moss, moss, 'Moss in joints and beneath the tree')
  return slabs
}

function triangleHeight(x, z, a, b, c) {
  const denominator = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
  if (Math.abs(denominator) < 0.000001) return
  const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / denominator
  const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / denominator
  const w = 1 - u - v
  if (u >= 0 && v >= 0 && w >= 0) return u * a[1] + v * b[1] + w * c[1]
}

function pavingHeight(slabs, x, z) {
  for (const { cap, rim, top } of slabs) {
    if (Math.abs(x - cap[0]) > 1.05 || Math.abs(z - cap[2]) > 1.05) continue
    for (let i = 0; i < rim.length; i += 1) {
      const next = (i + 1) % rim.length
      const height = triangleHeight(x, z, cap, top[next], top[i])
        ?? triangleHeight(x, z, rim[next], rim[i], top[i])
        ?? triangleHeight(x, z, rim[next], top[i], top[next])
      if (height !== undefined) return height
    }
  }
  return -0.018
}

function mossPatch(buffer, x, z, radius, random) {
  const points = []
  const spread = 0.7 + 0.4 * random()
  const elevation = -0.019 + random() * 0.007
  for (let i = 0; i < 12; i += 1) {
    const angle = Math.PI * 2 * (i / 12)
    const distance = radius * (0.40 + 0.71 * random())
    points.push([x + Math.cos(angle) * distance, elevation - 0.003 + random() * 0.006, z + Math.sin(angle) * distance * spread])
  }
  for (let i = 0; i < points.length; i += 1) {
    triangle(buffer, [x, elevation + 0.004, z], points[(i + 1) % points.length], points[i])
  }
}

function brushGeometry() {
  const geometry = new THREE.BufferGeometry()
  const outline = [[-0.48, -0.12], [-0.38, -0.42], [0.07, -0.46], [0.53, -0.05], [0.26, 0.23], [-0.07, 0.38], [-0.45, 0.24]]
  const positions = []
  const uv = []
  for (let i = 0; i < outline.length; i += 1) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    positions.push(0.04, 0, 0.094, ...a, 0, ...b, 0)
    uv.push(0.54, 0.5, a[0] + 0.5, a[1] + 0.5, b[0] + 0.5, b[1] + 0.5)
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  return geometry
}

function paintPlants(group, materials, slabs, random) {
  const grass = []
  const shrubMarks = []
  const clusters = [
    [-11.9, -4.96, 1.77, 0.61, 0.94], [-9.60, -3.37, 0.95, 0.58, 0.77],
    [-12.67, 0.86, 1.43, 0.62, 0.59], [-11.26, 1.18, 0.77, 0.65, 0.93],
    [-10.31, 3.02, 1.22, 0.59, 0.55], [-13.67, 2.76, 0.70, 0.86, 0.71],
    [-13.02, 8.45, 1.32, 0.75, 0.72], [-10.50, 7.36, 0.88, 0.47, 0.65], [-7.68, 8.32, 1.03, 0.64, 0.47],
    [-5.87, -4.66, 1.17, 0.47, 0.52], [-3.73, -4.83, 0.82, 0.57, 0.68],
    [-5.12, 1.68, 0.83, 0.55, 0.25], [-1.50, 2.11, 0.62, 0.47, 0.31],
    [-4.00, 3.73, 0.71, 0.48, 0.38], [-1.75, 3.13, 0.62, 0.38, 0.25],
    [4.36, -5.76, 1.20, 0.49, 0.47], [7.85, -4.09, 1.04, 0.58, 0.84],
    [8.15, -0.70, 0.69, 0.60, 0.67], [7.33, 0.23, 0.88, 0.56, 0.48],
    [6.85, 2.08, 0.52, 0.56, 0.45], [8.08, 7.42, 1.30, 0.49, 0.46],
    [6.92, 9.02, 1.13, 0.69, 0.71], [8.88, 10.09, 1.04, 0.58, 0.65],
    [1.05, 9.39, 1.19, 0.85, 0.51], [-2.58, 9.46, 1.31, 0.54, 0.47],
    [-5.57, 10.86, 1.74, 0.77, 0.77], [-8.18, 11.54, 1.78, 0.69, 0.65],
    [0.41, 12.68, 0.65, 0.62, 0.65], [7.16, 12.03, 1.22, 0.52, 0.54],
    [-16.30, 3.20, 1.77, 1.12, 1.58], [-16.54, 7.60, 1.78, 1.28, 2.17],
    [-10.42, -14.81, 2.77, 1.16, 5.30], [9.16, -14.96, 2.10, 1.37, 4.64],
    [0.08, 17.4, 1.64, 0.91, 2.45], [6.60, 17.55, 1.73, 1.07, 2.95],
    [7.91, 18.65, 1.46, 1.20, 1.84],
  ]

  for (const [x, z, rx, rz, height] of clusters) {
    const borrowed = x < -15 || z < -14 || z > 15
    const dark = borrowed ? 0.06 + random() * 0.12 : 0.12 + random() * 0.23
    const markCount = borrowed ? Math.round(145 + height * 64) : Math.round(96 + 84 * Math.min(1.32, rx * rz * 1.5))
    for (let i = 0; i < markCount; i += 1) {
      const theta = random() * Math.PI * 2
      const radius = Math.sqrt(random())
      const stagger = 0.79 + 0.16 * Math.sin(theta * 4) + 0.12 * Math.cos(theta * 7)
      const y = height * (0.16 + 0.86 * random()) * Math.sqrt(1 - 0.87 * radius ** 2) * (0.83 + 0.17 * stagger)
      const accent = random()
      const violet = !borrowed && accent > (z > 1 ? 0.81 : 0.92) && radius > 0.58
      const size = (0.028 + random() ** 1.3 * 0.123) * (borrowed ? 2.7 : 1)
      shrubMarks.push([
        x + Math.cos(theta) * radius * rx * stagger,
        y,
        z + Math.sin(theta) * radius * rz * stagger,
        size,
        [violet ? 0.87 + 0.13 * random() : dark + random() * 0.51,
          borrowed ? 0.10 + y / height * 0.28 : 0.23 + y / height * 0.54 + (violet ? 0.07 : 0),
          !borrowed && accent < 0.13 ? 0.76 + random() * 0.20 : random() * 0.65],
      ])
    }

    for (let i = 0; i < (borrowed ? 5 : 8); i += 1) {
      const dx = (random() - 0.5) * 2 * rx
      const dz = (random() - 0.5) * 2 * rz
      grassTuft(grass, x + dx, z + dz, (0.69 + height * 0.55) * (0.13 + 0.23 * random()), random)
    }
  }

  for (let i = 0; i < 470; i += 1) {
    const x = -14.12 + random() * 23.0
    const z = -6.2 + random() * 20.2
    const clearance = pathClearance(x, z)
    if (clearance < -1.26 || clearance > 0.12 || Math.hypot(x - roots.x, z - roots.z) < 1.6) continue
    grassTuft(grass, x, z, 0.07 + 0.20 * random() ** 1.7, random)
  }

  addSurface(group, materials.moss, grass, 'Slender clumps of courtyard grass')
  const geometry = brushGeometry()
  const shades = new Float32Array(shrubMarks.length * 3)
  const marks = new Float32Array(shrubMarks.length)
  const shrubs = new THREE.InstancedMesh(geometry, materials.foliage, shrubMarks.length)
  shrubs.name = 'Layered dry brush shrubs'
  const transform = new THREE.Object3D()

  shrubMarks.forEach(([x, y, z, size, tone], index) => {
    transform.position.set(x, y, z)
    transform.rotation.set((random() - 0.5) * 3.0, random() * Math.PI, random() * Math.PI * 2)
    transform.scale.set(size * (1.18 + random() * 0.45), size, size)
    transform.updateMatrix()
    shrubs.setMatrixAt(index, transform.matrix)
    shades.set(tone, index * 3)
    marks[index] = random()
  })

  geometry.setAttribute('aTone', new THREE.InstancedBufferAttribute(shades, 3))
  geometry.setAttribute('aMark', new THREE.InstancedBufferAttribute(marks, 1))
  shrubs.computeBoundingSphere()
  group.add(shrubs)

  const litterGeometry = brushGeometry()
  const litterMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const litter = new THREE.InstancedMesh(litterGeometry, litterMaterial, 2330)
  const litterColors = ['#a98555', '#cfaa64', '#b68063', '#ecd59b', '#dab983', '#dcb077', '#9a91b4', '#8a9169']
    .map((color) => new THREE.Color(color))
  const drifts = [[-4.6, 2.15], [-3.9, -1.7], [-2.71, 1.89], [0.2, -1.86], [1.88, 0.8], [3.14, 4.0],
    [5.6, -0.15], [6.22, 4.87], [7.85, 5.1], [4.81, 7.83], [2.41, -4.97], [-8.13, 6.57], [2.36, 13.15]]
  litter.name = 'Copper, straw and violet fallen leaves'
  for (let index = 0; index < litter.count; index += 1) {
    const pocket = random() > 0.27
    const drift = drifts[Math.floor(random() * drifts.length)]
    const angle = random() * Math.PI * 2
    const radius = 0.14 + 1.44 * random() ** 1.35
    const z = pocket ? drift[1] + Math.sin(angle) * radius * 0.68 : -5.1 + random() * 18.3
    const x = pocket ? drift[0] + Math.cos(angle) * radius : -2.40 + (random() - 0.5) * 19.5
    const size = 0.018 + 0.061 * random() ** 2.06
    transform.position.set(x, pavingHeight(slabs, x, z) + 0.009 + random() * 0.006, z)
    transform.rotation.set(-Math.PI / 2 + (random() - 0.5) * 0.28, random() * 0.16, random() * Math.PI * 2)
    transform.scale.set(size * (1.0 + random() * 0.77), size, size)
    transform.updateMatrix()
    litter.setMatrixAt(index, transform.matrix)
    litter.setColorAt(index, litterColors[Math.floor(random() * litterColors.length)])
  }
  litter.computeBoundingSphere()
  group.add(litter)
}

function grassTuft(buffer, x, z, height, random) {
  for (let blade = 0; blade < 6; blade += 1) {
    const h = height * (0.52 + random() * 0.75)
    const angle = random() * Math.PI * 2
    const spread = 0.016 + random() * 0.045
    const lean = h * (0.28 + 0.66 * random())
    const x0 = x + Math.cos(angle) * spread
    const z0 = z + Math.sin(angle) * spread
    const dx = Math.cos(angle) * lean
    const dz = Math.sin(angle) * lean
    const w = 0.005 + 0.014 * random()
    const wx = -Math.sin(angle) * w
    const wz = Math.cos(angle) * w
    const a = [x0 - wx, -0.01, z0 - wz]
    const b = [x0 + wx, -0.01, z0 + wz]
    const c = [x0 + dx * 0.35 + wx * 0.83, h * 0.60, z0 + dz * 0.35 + wz * 0.83]
    const d = [x0 + dx * 0.35 - wx * 0.83, h * 0.60, z0 + dz * 0.35 - wz * 0.83]
    const tip = [x0 + dx, h, z0 + dz]
    quad(buffer, a, b, c, d)
    quad(buffer, b, a, d, c)
    triangle(buffer, d, c, tip)
    triangle(buffer, c, d, tip)
  }
}

export function createCourtyard(materials, seed) {
  const courtyard = new THREE.Group()
  courtyard.name = 'Paving, planting and courtyard furnishings'
  const random = randomFrom(seed ^ 0x2a17b95d)
  const slabs = makeGround(courtyard, materials, random)
  paintPlants(courtyard, materials, slabs, random)
  const { props, colliders, teaSeat } = createGardenProps(materials, randomFrom(seed ^ 0x1d983a4))
  courtyard.add(props)
  return { courtyard, colliders, floorPatches: [], connections, teaSeat }
}
