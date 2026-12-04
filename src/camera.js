import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const views = {
  forest: { position: [9.3, 2.12, 47.1], target: [5.4, 3.25, 36], fov: 50, walk: [9.5, 47.0], terrain: true },
  reveal: { position: [4.8, 2.05, 30.0], target: [-0.25, 4.6, 0], fov: 44, walk: [4.8, 30.0], terrain: true },
  flowers: { position: [-18.25, 2.05, 28.0], target: [-25.6, 0.20, 12.7], fov: 53, walk: [-18.25, 28.0], terrain: true },
  vista: { position: [-38.5, 1.85, 22.35], target: [-3.2, 4.45, -2.4], fov: 55, walk: [-38.5, 22.35], terrain: true },
  threshold: { position: [3.42, 2.3, 14.6], target: [-0.55, 4.8, -1.4], fov: 52, walk: [3.6, 15.2] },
  mountains: { position: [16.05, 2.02, -13.55], target: [-17, 13.2, -45], fov: 50, walk: [16.05, -13.55], terrain: true },
  willow: { position: [-33.5, 2.05, 27.6], target: [-8, 4, 3], fov: 54, walk: [-33.5, 27.6], terrain: true },
  entrance: { position: [3.42, 2.38, 13.68], target: [-0.55, 5.32, -1.4], fov: 54, walk: [3.6, 11.85] },
  sunwall: { position: [0.4, 2.12, 2.55], target: [8.5, 2.0, -6.9], fov: 47, walk: [0.4, 2.55] },
  corridor: { position: [11.52, 1.87, 3.25], target: [-2.55, 3.30, 0.60], fov: 49, walk: [11.52, 3.25] },
  stairs: { position: [1.55, 2.20, -7.18], target: [-0.70, 3.7, 6.0], fov: 56, walk: [1.55, -7.18] },
  tea: { position: [5.7, 2.06, 5.8], target: [8.5, .73, 3.45], fov: 47, walk: [6.2, 5.8] },
  monk: { position: [-2.22, 1.62, 1.78], target: [-.37, .78, .05], fov: 42, walk: [-2.53, 2.26] },
  treeFull: { position: [6.8, 4.6, 12.0], target: [-1.85, 5.9, 0.95], fov: 64, walk: [3.3, 11.7] },
  treeBack: { position: [-.85, 9.8, -16.8], target: [-2.8, 9.3, .5], fov: 61, walk: [.8, -7.3] },
  canopy: { position: [0.49, 1.17, 3.8], target: [-0.56, 8.45, -1.05], fov: 60, walk: [0.49, 3.8] },
  ornaments: { position: [1.79, 3.63, 4.62], target: [1.08, 3.82, 1.55], fov: 39.5, walk: [1.79, 4.62] },
}

const secondTreeViews = {
  reveal: { ...views.reveal, target: [-0.25, 6.1, 0], fov: 48 },
  treeFull: { position: [-8.5, 5.6, 18.9], target: [-1.9, 8.9, .5], fov: 68, walk: [3.3, 11.7] },
  canopy: { ...views.canopy, target: [-1.1, 12, -.9], fov: 63 },
  ornaments: { position: [2.6, 5.35, 4.95], target: [1.25, 5.70, 1.8], fov: 44, walk: [1.79, 4.62] },
}

const thirdTreeFull = {
  ...secondTreeViews.treeFull, target: [-1.9, 9.9, .5], fov: 73, portraitPosition: [-11.2, 9.8, 27],
}
const fourthTreeViews = {
  treeFull: { ...secondTreeViews.treeFull, position: [-8.0, 6.7, 20.5], target: [-2.5, 10.8, .58], fov: 73,
    portraitPosition: [-10.3, 9.9, 26.3] },
  treeBack: { ...views.treeBack, position: [-.85, 10.6, -18.2], target: [-2.3, 10.3, .4], fov: 68 },
  canopy: { ...views.canopy, position: [1.38, 1.48, 4.46], target: [-2.02, 8.32, .05], fov: 65 },
  ornaments: { ...views.ornaments, position: [3.67, 2.12, 5.6], target: [.01, 3.75, 2.29], fov: 48 },
}

const floor = 0.45
const eyeHeight = 1.66
const walkSpeed = 2.05
const orbitMoveSpeed = 3.2
const directionKeys = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
}
const movementKeys = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
}

export function createCamera(canvas, navigation, treeVersion = 1, sceneViews = null) {
  const presets = sceneViews?.presets ?? (treeVersion >= 2 ? { ...views, ...secondTreeViews } : views)
  if (!sceneViews && treeVersion === 3) presets.treeFull = thirdTreeFull
  if (!sceneViews && treeVersion === 4) Object.assign(presets, fourthTreeViews)
  const camera = new PerspectiveCamera(45, 1, 0.08, 260)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.105
  controls.rotateSpeed = 0.62
  controls.panSpeed = 0.75
  controls.zoomSpeed = 0.85
  controls.minDistance = 1.45
  controls.maxDistance = 62
  controls.maxTargetRadius = 92
  controls.cursor.set(...(sceneViews?.orbitCenter ?? [-12, 5, 14]))
  controls.listenToKeyEvents(canvas)

  let activeView = sceneViews?.initialView ?? 'forest'
  let transition = null
  let atPreset = true
  let walking = false
  let orbitPose = null
  let walkPointer = null
  let yaw = 0
  let pitch = 0
  let targetYaw = 0
  let targetPitch = 0
  let speedX = 0
  let speedZ = 0
  let stepDistance = 0
  let walkGround = 0
  const heldKeys = new Set()
  const heldDirections = new Set()
  const walkLook = new Vector3()
  const orbitOffset = new Vector3()
  const viewAnchors = new Map()
  const previousAnchor = new Vector3()
  const anchorDelta = new Vector3()

  controls.addEventListener('start', () => {
    transition = null
    atPreset = false
  })
  canvas.addEventListener('keydown', event => {
    if (!walking && event.key.startsWith('Arrow')) {
      transition = null
      atPreset = false
    }
  })

  function destination(id) {
    const view = presets[id]
    const position = new Vector3(...view.position)
    if (view.terrain) position.y += navigation?.floorAt(position.x, position.z) ?? 0
    const target = new Vector3(...view.target)
    const portrait = MathUtils.clamp((0.92 - camera.aspect) / 0.44, 0, 1)
    if (view.portraitTarget) target.lerp(new Vector3(...view.portraitTarget), portrait)
    if (view.portraitPosition) position.lerp(new Vector3(...view.portraitPosition), portrait)
    const anchor = viewAnchors.get(id)
    if (anchor) {
      position.add(anchor)
      target.add(anchor)
    }
    return { position, target, fov: view.fov + portrait * 18 }
  }

  function updateControls(deltaSeconds) {
    const distance = camera.position.distanceTo(controls.target)
    controls.maxPolarAngle = Math.acos(MathUtils.clamp(
      (floor - controls.target.y) / Math.max(distance, controls.minDistance), -1, 1,
    ))
    controls.update(deltaSeconds)
    // A wheel or pinch can increase the radius before the next orbit update.
    const localFloor = Math.max(floor, (navigation?.floorAt(camera.position.x, camera.position.z) ?? 0) + floor)
    if (camera.position.y < localFloor) {
      camera.position.y = localFloor
      camera.lookAt(controls.target)
    }
  }

  function applyView(view) {
    camera.position.copy(view.position)
    controls.target.copy(view.target)
    camera.fov = view.fov
    camera.updateProjectionMatrix()
    updateControls()
  }

  function setView(id, { instant = false } = {}) {
    if (!Object.hasOwn(presets, id)) return
    if (walking) setWalking(false)
    controls.enableDamping = false
    updateControls()
    controls.enableDamping = true
    activeView = id
    atPreset = true
    const anchor = viewAnchors.get(id)
    if (anchor) previousAnchor.copy(anchor)
    const end = destination(id)

    if (instant || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      transition = null
      applyView(end)
      return
    }

    transition = {
      elapsed: 0,
      startPosition: camera.position.clone(),
      startTarget: controls.target.clone(),
      startFov: camera.fov,
      end,
    }
  }

  function resize(aspect) {
    if (!Number.isFinite(aspect) || aspect <= 0 || camera.aspect === aspect) return
    camera.aspect = aspect
    if (walking) camera.fov = walkFov()
    camera.updateProjectionMatrix()
    refreshPreset()
  }

  function refreshPreset() {
    if (walking) return
    const anchor = viewAnchors.get(activeView)
    if (anchor && (transition || atPreset)) previousAnchor.copy(anchor)
    if (transition) transition.end = destination(activeView)
    else if (atPreset) applyView(destination(activeView))
  }

  function walkFov() {
    return 56 + MathUtils.clamp((0.92 - camera.aspect) / 0.44, 0, 1) * 12
  }

  function orientWalkCamera() {
    const level = Math.cos(pitch)
    walkLook.set(Math.sin(yaw) * level, Math.sin(pitch), -Math.cos(yaw) * level).add(camera.position)
    camera.lookAt(walkLook)
  }

  function releaseMovementInput() {
    heldKeys.clear()
    heldDirections.clear()
    if (walkPointer && canvas.hasPointerCapture(walkPointer.id)) canvas.releasePointerCapture(walkPointer.id)
    walkPointer = null
    speedX = speedZ = 0
  }

  function releaseLook() {
    releaseMovementInput()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function steer(dx, dy) {
    if (!dx && !dy) return
    atPreset = false
    targetYaw += dx * .0034
    targetPitch = MathUtils.clamp(targetPitch - dy * .0034, -1.42, 1.42)
  }

  function setWalking(enabled) {
    const next = Boolean(enabled)
    if (!navigation || walking === next) return walking
    releaseLook()
    if (next) {
      transition = null
      controls.enableDamping = false
      updateControls()
      controls.enableDamping = true
      orbitPose = { position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov }
      const view = presets[activeView]
      const ground = navigation.floorAt(camera.position.x, camera.position.z)
      const anchor = viewAnchors.get(activeView)
      const [x, z] = atPreset || camera.position.y - ground > 4.5
        ? [view.walk[0] + (anchor?.x ?? 0), view.walk[1] + (anchor?.z ?? 0)]
        : [camera.position.x, camera.position.z]
      const start = navigation.place?.(x, z) ?? { x, z, y: navigation.floorAt(x, z) }
      walkGround = start.y
      camera.position.set(start.x, walkGround + eyeHeight, start.z)
      if (atPreset) {
        walkLook.set(...view.target)
        if (anchor) walkLook.add(anchor)
      } else walkLook.copy(orbitPose.target)
      walkLook.sub(camera.position).normalize()
      yaw = Math.atan2(walkLook.x, -walkLook.z)
      pitch = MathUtils.clamp(Math.asin(walkLook.y), -1.1, 1.1)
      targetYaw = yaw
      targetPitch = pitch
      controls.enabled = false
      walking = true
      camera.fov = walkFov()
      camera.updateProjectionMatrix()
      orientWalkCamera()
      canvas.focus({ preventScroll: true })
    } else {
      walking = false
      controls.enabled = true
      if (atPreset) applyView(destination(activeView))
      else {
        const target = camera.getWorldDirection(walkLook).multiplyScalar(4).add(camera.position)
        applyView({ position: camera.position, target, fov: orbitPose.fov })
      }
      orbitPose = null
      const anchor = viewAnchors.get(activeView)
      if (anchor) previousAnchor.copy(anchor)
    }
    return walking
  }

  function setWalkDirection(direction, active) {
    if (!walking || !Object.hasOwn(directionKeys, direction)) return
    if (active) heldDirections.add(direction)
    else heldDirections.delete(direction)
  }

  window.addEventListener('keydown', event => {
    const movementKey = Object.hasOwn(movementKeys, event.code)
    const supported = walking
      ? movementKey || event.code.startsWith('Shift')
      : movementKey && event.code.startsWith('Key')
    if (!supported ||
      event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]') ||
      event.target.closest?.('input, textarea, select, [contenteditable]')) return
    heldKeys.add(event.code)
    if (!walking) {
      transition = null
      atPreset = false
    }
    event.preventDefault()
  })
  window.addEventListener('keyup', event => heldKeys.delete(event.code))
  window.addEventListener('blur', releaseLook)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseLook()
  })
  document.addEventListener('pointerlockchange', () => {
    canvas.toggleAttribute('data-look-locked', document.pointerLockElement === canvas)
    if (document.pointerLockElement !== canvas) releaseMovementInput()
  })
  document.addEventListener('mousemove', (event) => {
    if (walking && document.pointerLockElement === canvas) steer(event.movementX, event.movementY)
  })

  canvas.addEventListener('pointerdown', event => {
    if (!walking || walkPointer || event.button !== 0 || document.pointerLockElement === canvas) return
    walkPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove', event => {
    if (walkPointer?.id !== event.pointerId) return
    const dx = event.clientX - walkPointer.x
    const dy = event.clientY - walkPointer.y
    walkPointer.moved ||= Math.abs(dx) + Math.abs(dy) > 1
    steer(dx, dy)
    walkPointer.x = event.clientX
    walkPointer.y = event.clientY
  })
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'mouse' || walkPointer?.id !== event.pointerId || walkPointer.moved) return
    try {
      canvas.requestPointerLock?.()?.catch(() => {})
    } catch {
      // Drag look remains available when the host does not grant pointer lock.
    }
  })
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(eventName, event => {
      if (walkPointer?.id === event.pointerId) walkPointer = null
    })
  }

  function updateWalk(deltaSeconds) {
    yaw = MathUtils.lerp(yaw, targetYaw, 1 - Math.exp(-28 * deltaSeconds))
    pitch = MathUtils.lerp(pitch, targetPitch, 1 - Math.exp(-28 * deltaSeconds))
    const forward = Number(walkDirectionHeld('forward')) - Number(walkDirectionHeld('back'))
    const right = Number(walkDirectionHeld('right')) - Number(walkDirectionHeld('left'))
    const speed = walkSpeed * (heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight') ? 1.68 : 1)
    const rate = speed / Math.max(1, Math.hypot(forward, right))
    const blend = 1 - Math.exp(-15 * deltaSeconds)
    speedX = MathUtils.lerp(speedX, (Math.sin(yaw) * forward + Math.cos(yaw) * right) * rate, blend)
    speedZ = MathUtils.lerp(speedZ, (-Math.cos(yaw) * forward + Math.sin(yaw) * right) * rate, blend)
    if (Math.abs(speedX) + Math.abs(speedZ) > .012) {
      const moved = navigation.move(camera.position.x, camera.position.z, speedX * deltaSeconds, speedZ * deltaSeconds)
      stepDistance = Math.hypot(camera.position.x - moved.x, camera.position.z - moved.z)
      if (stepDistance > .0001) atPreset = false
      camera.position.x = moved.x
      camera.position.z = moved.z
      walkGround = moved.y
    }
    const eye = walkGround + eyeHeight
    camera.position.y = MathUtils.lerp(camera.position.y, eye, 1 - Math.exp(-16 * deltaSeconds))
    orientWalkCamera()
  }

  function walkDirectionHeld(direction) {
    const [letter, arrow] = directionKeys[direction]
    return heldDirections.has(direction) || heldKeys.has(letter) || heldKeys.has(arrow)
  }

  function updateOrbitMovement(deltaSeconds) {
    const forward = Number(heldKeys.has('KeyW')) - Number(heldKeys.has('KeyS'))
    const right = Number(heldKeys.has('KeyD')) - Number(heldKeys.has('KeyA'))
    if (!forward && !right) return
    const x = controls.target.x - camera.position.x
    const z = controls.target.z - camera.position.z
    const headingLength = Math.hypot(x, z)
    if (headingLength < 1e-6) return
    const rate = orbitMoveSpeed * deltaSeconds / (headingLength * Math.hypot(forward, right))
    orbitOffset.set((x * forward - z * right) * rate, 0, (z * forward + x * right) * rate)
    orbitOffset.add(controls.target).sub(controls.cursor).clampLength(0, controls.maxTargetRadius)
      .add(controls.cursor).sub(controls.target)
    camera.position.add(orbitOffset)
    controls.target.add(orbitOffset)
  }

  function update(deltaSeconds = 1 / 60) {
    stepDistance = 0
    if (walking) {
      updateWalk(deltaSeconds)
      return
    }
    const anchor = viewAnchors.get(activeView)
    if (anchor) {
      anchorDelta.subVectors(anchor, previousAnchor)
      previousAnchor.copy(anchor)
      if (transition) {
        transition.end.position.add(anchorDelta)
        transition.end.target.add(anchorDelta)
      } else {
        camera.position.add(anchorDelta)
        controls.target.add(anchorDelta)
      }
    }
    if (transition) {
      transition.elapsed += Math.max(0, deltaSeconds)
      const fraction = Math.min(transition.elapsed / 0.72, 1)
      const eased = MathUtils.smootherstep(fraction, 0, 1)
      camera.position.lerpVectors(transition.startPosition, transition.end.position, eased)
      controls.target.lerpVectors(transition.startTarget, transition.end.target, eased)
      camera.fov = MathUtils.lerp(transition.startFov, transition.end.fov, eased)
      camera.updateProjectionMatrix()
      if (fraction === 1) transition = null
    }
    updateOrbitMovement(deltaSeconds)
    updateControls(deltaSeconds)
  }

  function lookAtPoint(point, keepWalking = false) {
    const target = new Vector3(...point)
    target.y -= .42
    const local = Math.hypot(camera.position.x - target.x, camera.position.z - target.z) < 10
    if (walking && (local || keepWalking)) {
      target.sub(camera.position)
      const angle = Math.atan2(target.x, -target.z)
      targetYaw = yaw + Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw))
      targetPitch = MathUtils.clamp(Math.atan2(target.y, Math.hypot(target.x, target.z)), -1.42, 1.42)
      return
    }
    if (walking) setWalking(false)
    const view = destination('ornaments')
    const position = local ? camera.position.clone() : target.clone().add(new Vector3(1.4, -.55, 3.4))
    position.y = Math.max(position.y, navigation.floorAt(position.x, position.z) + .55)
    const end = { position, target, fov: local ? camera.fov : view.fov }
    atPreset = false
    activeView = 'ornaments'
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      transition = null
      applyView(end)
    } else {
      transition = { elapsed: 0, startPosition: camera.position.clone(), startTarget: controls.target.clone(),
        startFov: camera.fov, end }
    }
  }

  setView(activeView, { instant: true })
  return { camera, setView, resize, refreshPreset, update, setWalking, isWalking: () => walking, setWalkDirection,
    setViewAnchor: (id, position) => viewAnchors.set(id, position),
    currentView: () => activeView, releaseLook, lookAtPoint, stepDistance: () => stepDistance }
}
