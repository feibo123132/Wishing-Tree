import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

function makeBatch(target, materials) {
  const parts = new Map()

  function add(kind, geometry, x = 0, y = 0, z = 0, angle = 0) {
    geometry.rotateY(angle)
    geometry.translate(x, y, z)
    if (geometry.index) geometry = geometry.toNonIndexed()
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals()
    if (!geometry.hasAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
        new Float32Array(geometry.getAttribute('position').count * 2), 2,
      ))
    }
    if (!parts.has(kind)) parts.set(kind, [])
    parts.get(kind).push(geometry)
  }

  function finish() {
    for (const [kind, geometries] of parts) {
      const geometry = mergeGeometries(geometries)
      const mesh = new THREE.Mesh(geometry, materials[kind])
      mesh.name = `${target.name} · ${kind}`
      geometry.computeBoundingSphere()
      target.add(mesh)
      for (const part of geometries) part.dispose()
    }
  }
  return { add, finish }
}

function localPlace(batch, x, z, angle, base = 0) {
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)

  function part(kind, geometry, dx, y, dz, yaw = 0) {
    batch.add(kind, geometry, x + cosine * dx + sine * dz, y + base, z + cosine * dz - sine * dx, angle + yaw)
  }

  function box(kind, width, height, depth, dx, y, dz, yaw = 0) {
    part(kind, new THREE.BoxGeometry(width, height, depth), dx, y, dz, yaw)
  }

  function lathe(kind, profile, dx, y, dz, sides = 14) {
    const points = profile.map(([radius, elevation]) => new THREE.Vector2(radius, elevation))
    part(kind, new THREE.LatheGeometry(points, sides), dx, y, dz)
  }
  return { part, box, lathe }
}

function windingRock(batch, x, z, rx, height, rz, angle, random) {
  const phase = random() * 6.2
  let rock = new THREE.IcosahedronGeometry(1, 2)
  const coordinates = rock.getAttribute('position')
  for (let i = 0; i < coordinates.count; i += 1) {
    const px = coordinates.getX(i)
    const py = coordinates.getY(i)
    const pz = coordinates.getZ(i)
    const cuts = 0.11 * Math.sin(px * 5.9 + py * 3.8 + pz * 3.3 + phase)
      + 0.075 * Math.cos(py * 11.3 + pz * 5.9 + phase * 0.7)
    const ledge = 0.25 + 0.70 * Math.pow(Math.max(0.06, 1 - Math.abs(py)), 0.3)
    coordinates.setXYZ(i,
      (px * (ledge + cuts) + py * 0.24) * rx,
      height * (0.40 + py * 0.56 + cuts * 0.44),
      (pz * (ledge + cuts) - py * 0.12) * rz,
    )
  }
  rock.deleteAttribute('normal')
  rock.deleteAttribute('uv')
  rock = mergeVertices(rock)
  rock.computeVertexNormals()

  const flat = rock.toNonIndexed()
  const pos = flat.getAttribute('position')
  const normals = flat.getAttribute('normal')
  const moss = []
  for (let i = 0; i < pos.count; i += 3) {
    const ax = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const ay = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / (3 * height)
    const az = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    const facing = (normals.getY(i) + normals.getY(i + 1) + normals.getY(i + 2)) / 3
    const broken = Math.sin(ax * 5.1 + az * 3.5 + phase) * Math.cos(az * 5.8 - ay * 5.4)
    const edge = Math.sin(ax * 13.7 + ay * 7.2 + phase)
    if (ay + facing * 0.25 + broken * 0.14 + edge * 0.04 < 0.81) continue
    for (let j = i; j < i + 3; j += 1) {
      moss.push(pos.getX(j) + normals.getX(j) * 0.012,
        pos.getY(j) + normals.getY(j) * 0.012, pos.getZ(j) + normals.getZ(j) * 0.012)
    }
  }
  batch.add('stone', flat, x, 0, z, angle)
  rock.dispose()
  if (moss.length) {
    const crust = new THREE.BufferGeometry()
    crust.setAttribute('position', new THREE.Float32BufferAttribute(moss, 3))
    batch.add('moss', crust, x, 0, z, angle)
  }
}

function stoneLantern(batch, x, z, scale, angle) {
  const { box, lathe } = localPlace(batch, x, z, angle)
  const form = (kind, profile) => lathe(kind, profile.map(([r, y]) => [r * scale, y * scale]), 0, 0, 0, 8)
  form('stone', [[0, 0], [0.36, 0], [0.36, 0.064], [0.30, 0.124], [0.24, 0.144],
    [0.17, 0.19], [0.12, 0.28], [0.095, 0.58], [0.15, 0.66], [0.25, 0.67], [0.26, 0.73], [0, 0.755]])
  for (const dx of [-0.144, 0.144]) {
    for (const dz of [-0.144, 0.144]) {
      box('stone', 0.058 * scale, 0.262 * scale, 0.058 * scale, dx * scale, 0.874 * scale, dz * scale)
    }
  }
  box('paper', 0.215 * scale, 0.21 * scale, 0.215 * scale, 0, 0.865 * scale, 0)
  form('stone', [[0, 0.989], [0.25, 0.989], [0.312, 1.021], [0.315, 1.056],
    [0.236, 1.084], [0.135, 1.141], [0.065, 1.206], [0, 1.219]])
  form('moss', [[0.099, 1.168], [0.066, 1.211], [0.049, 1.226], [0, 1.236]])
  form('stone', [[0, 1.216], [0.053, 1.226], [0.052, 1.257], [0.032, 1.302], [0, 1.332]])
}

export const teaCupProfile = [[0, 0], [0.031, 0], [0.047, 0.031], [0.054, 0.061],
  [0.049, 0.061], [0.040, 0.038], [0.029, 0.015], [0, 0.016]]

function teaSetting(batch, x, z, yaw, cup) {
  const { box, lathe, part } = localPlace(batch, x, z, yaw)
  box('timber', 1.50, 0.076, 0.82, 0, 0.74, 0)
  for (const dx of [-0.61, 0.61]) {
    for (const dz of [-0.28, 0.28]) {
      box('timber', 0.085, 0.718, 0.085, dx, 0.355, dz)
      box('timber', 0.105, 0.105, 0.105, dx, 0.635, dz)
    }
    box('timber', 0.092, 0.089, 0.56, dx, 0.637, 0)
    box('timber', 0.08, 0.054, 0.51, dx, 0.197, 0)
  }
  for (const dz of [-0.29, 0.29]) box('timber', 1.20, 0.098, 0.065, 0, 0.632, dz)
  box('timber', 1.21, 0.047, 0.082, 0, 0.21, 0)

  // A tea tray, two cups with visible openings, and a body, lid, spout and handle.
  box('lacquer', 0.66, 0.021, 0.40, -0.22, 0.786, 0.045)
  lathe('ceramic', [[0, 0], [0.081, 0], [0.123, 0.037], [0.139, 0.081], [0.130, 0.122],
    [0.103, 0.153], [0.077, 0.163], [0.062, 0.149]], -0.28, 0.800, -0.02)
  lathe('ceramic', [[0, 0], [0.092, 0], [0.088, 0.014], [0.053, 0.027], [0.028, 0.03], [0, 0.031]],
    -0.28, 0.955, -0.02)
  lathe('bronze', [[0, 0], [0.025, 0.009], [0.022, 0.027], [0, 0.033]], -0.28, 0.978, -0.02)
  const spout = new THREE.LatheGeometry([
    [0.047, 0], [0.039, 0.081], [0.025, 0.158], [0.023, 0.173], [0.015, 0.172], [0.019, 0.151],
  ].map(([radius, y]) => new THREE.Vector2(radius, y)), 10)
  spout.rotateZ(-0.98)
  part('ceramic', spout, -0.179, 0.852, -0.02)
  const handle = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.109, 0.122, 0), new THREE.Vector3(-0.178, 0.155, 0),
    new THREE.Vector3(-0.217, 0.115, 0), new THREE.Vector3(-0.201, 0.049, 0),
    new THREE.Vector3(-0.123, 0.041, 0),
  ])
  part('ceramic', new THREE.TubeGeometry(handle, 10, 0.014, 7), -0.28, 0.800, -0.02)

  for (const [dx, dz] of [[cup.x, cup.z], [0.35, 0.145]]) {
    lathe('stone', [[0, 0], [0.063, 0], [0.075, 0.012], [0.066, 0.022], [0, 0.022]],
      dx, cup.y - 0.022, dz, 12)
  }
  lathe('ceramic', teaCupProfile, 0.35, cup.y, 0.145)
  lathe('bronze', [[0, 0], [0.038, 0]], 0.35, cup.y + 0.034, 0.145)
}

function bench(batch, x, z, yaw, length = 1.65, back = true) {
  const { box } = localPlace(batch, x, z, yaw)
  for (let row = -1; row <= 1; row += 1) box('timber', length, 0.046, 0.12, 0, 0.455, row * 0.127)
  for (const dx of [-length * 0.38, length * 0.38]) {
    for (const dz of [-0.148, 0.148]) box('timber', 0.079, 0.438, 0.082, dx, 0.218, dz)
    box('timber', 0.08, 0.058, 0.35, dx, 0.26, 0)
    if (back) box('timber', 0.065, 0.58, 0.07, dx, 0.588, -0.16)
  }
  if (back) box('timber', length, 0.132, 0.048, 0, 0.83, -0.167)
}

function gardenPot(batch, x, z, size, angle) {
  const { lathe, part } = localPlace(batch, x, z, angle)
  const profile = [[0, 0], [0.14, 0], [0.16, 0.04], [0.23, 0.145], [0.25, 0.25],
    [0.238, 0.35], [0.254, 0.37], [0.255, 0.394], [0.225, 0.399], [0.215, 0.33], [0.191, 0.21]]
  lathe('ceramic', profile.map(([r, y]) => [r * size, y * size]), 0, 0, 0, 15)
  lathe('soil', [[0, 0], [0.223 * size, 0]], 0, 0.357 * size, 0)
  const positions = []
  for (let i = 0; i < 10; i += 1) {
    const t = i * Math.PI * 2 / 10
    const dx = Math.cos(t) * size
    const dz = Math.sin(t) * size
    const h = (0.32 + 0.16 * Math.sin(i * 3.2)) * size
    const y = 0.355 * size
    const a = [dx * 0.04, y, dz * 0.04]
    const b = [dx * 0.19 + dz * 0.036, y + h * 0.78, dz * 0.19 - dx * 0.036]
    const c = [dx * 0.19 - dz * 0.036, y + h * 0.78, dz * 0.19 + dx * 0.036]
    const d = [dx * 0.35, y + h * 0.84, dz * 0.35]
    positions.push(...a, ...b, ...c, ...a, ...c, ...b, ...b, ...d, ...c, ...c, ...d, ...b)
  }
  const leaves = new THREE.BufferGeometry()
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  part('moss', leaves, 0, 0, 0)
}

function footprint(x, z, rx, rz) {
  return { minX: x - rx, maxX: x + rx, minZ: z - rz, maxZ: z + rz }
}

export function createGardenProps(materials, random) {
  const props = new THREE.Group()
  props.name = 'Courtyard furnishings and rocks'
  const colliders = []

  const west = new THREE.Group()
  west.name = 'West rock garden'
  props.add(west)
  const western = makeBatch(west, materials)
  const rocks = [
    [-10.7, 2.04, 1.34, 1.42, 0.90, 0.35], [-11.83, 1.95, 0.82, 0.84, 0.56, -0.54],
    [-10.08, 2.82, 0.72, 0.58, 0.60, 0.97], [-10.44, -2.51, 1.06, 1.22, 1.02, -0.91],
    [-11.88, -3.46, 1.14, 0.72, 0.57, 0.74], [-12.9, 8.58, 0.91, 1.08, 0.60, 0.16],
    [-12.09, 8.78, 0.58, 0.51, 0.47, -0.56], [-7.44, 9.45, 0.68, 0.46, 0.45, -0.42],
    [-7.75, -3.72, 0.73, 0.34, 0.55, 1.10],
  ]
  for (const [x, z, rx, height, rz, angle] of rocks) {
    windingRock(western, x, z, rx, height, rz, angle, random)
    const halfX = Math.hypot(rx * Math.cos(angle), rz * Math.sin(angle)) * 0.88
    const halfZ = Math.hypot(rx * Math.sin(angle), rz * Math.cos(angle)) * 0.88
    colliders.push(footprint(x, z, halfX, halfZ))
  }
  stoneLantern(western, -8.38, 4.28, 0.96, 0.14)
  colliders.push(footprint(-8.38, 4.28, 0.29, 0.29))
  bench(western, -9.35, -0.23, 0.41, 1.34, false)
  colliders.push(footprint(-9.35, -0.23, 0.65, 0.34))
  western.finish()

  const east = new THREE.Group()
  east.name = 'Tea garden'
  props.add(east)
  const eastern = makeBatch(east, materials)
  const tableX = 8.31, seatX = 9.12, teaZ = 3.44, yaw = -Math.PI / 2
  const cup = new THREE.Vector3(0.25, 0.800, -0.265)
  teaSetting(eastern, tableX, teaZ, yaw, cup)
  bench(eastern, seatX, teaZ, yaw, 1.50)
  const teaSeat = { position: [seatX, 0, teaZ], yaw, cup: cup.add(new THREE.Vector3(0, 0, seatX - tableX)) }
  gardenPot(eastern, 8.41, 1.86, 1.02, 0.28)
  gardenPot(eastern, 7.83, 1.76, 0.67, -0.45)
  colliders.push(footprint(tableX, teaZ, 0.41, 0.75), footprint(seatX, teaZ, 0.2, 0.75),
    footprint(8.41, 1.86, 0.23, 0.23), footprint(7.83, 1.76, 0.15, 0.15))
  eastern.finish()

  const entrance = new THREE.Group()
  entrance.name = 'Entrance garden'
  props.add(entrance)
  const southern = makeBatch(entrance, materials)
  stoneLantern(southern, 6.71, 10.25, 0.80, -0.08)
  gardenPot(southern, -4.32, 10.19, 1.20, 0.88)
  windingRock(southern, -5.33, 10.68, 0.66, 0.42, 0.54, 0.11, random)
  colliders.push(footprint(6.71, 10.25, 0.25, 0.25), footprint(-4.32, 10.19, 0.29, 0.29),
    footprint(-5.33, 10.68, 0.62, 0.48))
  southern.finish()
  return { props, colliders, teaSeat }
}
