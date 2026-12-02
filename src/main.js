import { createBrushTexture } from './brushes.js';
import { createCamera } from './camera.js';
import { bakeDapple, LAND_LIGHT } from './dapple.js';
import { mountExperience, readPreferences } from './experience.js';
import { mountInterface } from './interface.js';
import { createPainterMaterials } from './materials.js';
import { aestheticDefaults, SCENE_SEED } from './palette.js';
import { createPerformanceMonitor } from './performance.js';
import { createRenderer } from './renderer.js';
import { createRenderQuality, qualityProfiles } from './render-quality.js';
import { createCourtyard } from './scene/courtyard.js';
import { createEnclosure } from './scene/enclosure.js';
import { createFallingLeaves } from './scene/falling-leaves.js';
import { createMountainLayers } from './scene/mountain-layers.js';
import { createNavigation } from './scene/navigation.js';
import { createOfferings } from './scene/offerings.js';
import { createPainterlyWater } from './scene/painterly-water.js';
import { createTempleArchitecture } from './scene/temple.js';
import { createTree } from './scene/tree.js';
import { COURTYARD_GROUND, exteriorWalkable, probeWorldRoutes, terrainHeight, WORLD_LIMITS } from './scene/world-layout.js';
import { createWorldTerrain } from './scene/world-terrain.js';
import { createWildGrove } from './scene/wild-grove.js';
import { createWind } from './wind.js';
import { createSoundscape } from './soundscape.js';
import { createWishes } from './wishes.js';

const canvas = document.querySelector('#scene-canvas');
const params = new URLSearchParams(window.location.search);
const treeVersion = params.get('tree') === '1' ? 1 : 2;
document.querySelector('#tree-version').textContent = treeVersion === 2 ? '古树②版' : '古树①版';
document.querySelector('[data-view="treeFull"]').textContent = treeVersion === 2 ? '古树②全景' : '古树①全景';

function start() {
  let cameraControls;
  let painter;
  const preferences = readPreferences();
  let qualityMode = preferences.quality === 'auto' ? 'balanced' : preferences.quality;
  let profile = qualityProfiles[qualityMode];
  let autoSamples = 0;
  let autoSlow = 0;
  let lastActivity = performance.now();
  let idle = false;
  let frameRequest = 0;
  let nextFrameAt = 0;
  let previousFrameAt = null;
  let totalFrames = 0;
  let pixelRatio = 1;
  let contextLost = false;
  let activeTime = 0;
  let displayedTime = -1;
  let capturedTime = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wind = createWind();
  const monitor = createPerformanceMonitor();
  const quality = createRenderQuality();
  const ui = mountInterface({
    defaults: aestheticDefaults,
    setView: (id) => cameraControls?.setView(id),
    setWalking: (enabled) => cameraControls?.setWalking(enabled),
    setWalkDirection: (direction, active) => cameraControls?.setWalkDirection(direction, active),
    setAesthetic: (key, value) => painter?.setAesthetic(key, value),
    resetAesthetics() {
      for (const [key, value] of Object.entries(aestheticDefaults)) painter?.setAesthetic(key, value);
    },
  });

  let graphics;
  let tree;
  let offerings;
  let fallingLeaves;
  let architecture;
  let navigation;
  let terrain;
  let grove;
  let water;
  let mountains;
  try {
    const brushTexture = createBrushTexture(SCENE_SEED + 1);
    graphics = createRenderer(canvas, brushTexture);
    painter = createPainterMaterials(brushTexture);
    tree = createTree(painter.materials, SCENE_SEED, { simplifyDistantMarks: true, version: treeVersion });
    const garden = createCourtyard(painter.materials, SCENE_SEED + 3);
    const temple = createTempleArchitecture(painter.materials, SCENE_SEED + 6);
    const enclosure = createEnclosure(painter.materials);
    terrain = createWorldTerrain(painter.materials, SCENE_SEED + 7);
    grove = createWildGrove(painter.materials, SCENE_SEED + 8, wind);
    mountains = createMountainLayers(brushTexture);
    water = createPainterlyWater({ brushTexture, wind, renderer: graphics.renderer, seed: SCENE_SEED + 9, treeVersion });
    const shadowVolumes = [...temple.shadowVolumes, ...enclosure.shadowVolumes];
    const colliders = [...temple.colliders, ...enclosure.colliders, ...garden.colliders];
    const floorPatches = [...temple.floorPatches, ...garden.floorPatches];
    navigation = createNavigation([...colliders, ...grove.colliders], floorPatches, {
      limits: WORLD_LIMITS, ground: (x,z) => terrainHeight(x,z) - COURTYARD_GROUND.y, walkable: exteriorWalkable,
    });
    cameraControls = createCamera(canvas, navigation, treeVersion);
    architecture = {
      colliders: colliders.length,
      floorPatches: floorPatches.length,
      shadowVolumes: shadowVolumes.length,
      connections: garden.connections,
    };
    const dapple = bakeDapple(tree.shadowLeaves, SCENE_SEED + 2, shadowVolumes);
    painter.setDapple(dapple);
    painter.setLandDapple(bakeDapple([...grove.shadowLeaves, ...tree.shadowLeaves.filter((_, index) => index % 5 === 0)],
      SCENE_SEED + 10, shadowVolumes, LAND_LIGHT));
    offerings = createOfferings(tree.mountPoints, SCENE_SEED + 4, wind, brushTexture, dapple, treeVersion);
    fallingLeaves = createFallingLeaves(painter.materials.foliage, SCENE_SEED + 5, wind);
    graphics.scene.add(garden.courtyard, enclosure.group, temple.group, tree.group, offerings.group, fallingLeaves.mesh);
    graphics.scene.add(terrain.group, grove.group, water.group, mountains.group);
  } catch (error) {
    console.error(error);
    ui.setError(error.message || '三维场景加载失败。');
    return;
  }

  const { renderer, scene } = graphics;
  const { camera } = cameraControls;
  const sound = createSoundscape(camera, preferences);
  const experience = mountExperience({ preferences, sound, chooseQuality, cameraControls,
    makeImage: () => new Promise((resolve) => {
      if (contextLost) { resolve(null); return; }
      onResize();
      renderer.render(scene, camera);
      canvas.toBlob(resolve, 'image/png');
    }),
  });
  const wishes = createWishes({ offerings, treeVersion, cameraControls, chime: sound.chime,
    notice: experience.notice, reducedMotion, syncCamera() {
      ui.setActiveView(cameraControls.currentView());
      ui.setWalking(cameraControls.isWalking());
    },
  });

  function applyQuality(mode) {
    qualityMode = mode;
    profile = qualityProfiles[mode];
    quality.reset();
    monitor.reset();
    ui.updatePerformance(null);
    fallingLeaves.setDensity(profile.particles);
    grove.setQuality(profile);
    water.setQuality(profile);
    displayedTime = -1;
    onResize();
    nextFrameAt = 0;
    experience.setActualQuality(mode);
  }

  function chooseQuality(mode) {
    autoSamples = autoSlow = 0;
    applyQuality(mode === 'auto' ? 'balanced' : mode);
    return qualityMode;
  }

  function activity() {
    lastActivity = performance.now();
    if (idle) nextFrameAt = 0;
  }

  for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'click']) {
    window.addEventListener(event, activity, { passive: true });
  }

  function updateScene(deltaSeconds) {
    if (capturedTime === null && !reducedMotion.matches) activeTime += deltaSeconds;
    const sceneTime = capturedTime ?? activeTime;
    const timeChanged = sceneTime !== displayedTime;
    if (timeChanged) {
      displayedTime = sceneTime;
      painter.setGroveTime(sceneTime);
      offerings.update(sceneTime);
      mountains.update(sceneTime);
    }
    const nearLeaves = (camera.position.x + 2.25) ** 2 + (camera.position.z - .5) ** 2 < 32 ** 2;
    if (nearLeaves && (timeChanged || !fallingLeaves.mesh.visible)) fallingLeaves.update(sceneTime);
    fallingLeaves.mesh.visible = nearLeaves;
    tree.updateLod(camera.position);
    grove.update(camera.position, sceneTime);
    return water.update(camera, sceneTime);
  }

  function onResize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    cameraControls.resize(width / height);
    pixelRatio = graphics.resize(width, height, profile, quality.scale());
  }

  function frame(now) {
    frameRequest = 0;
    if (document.hidden || contextLost) return;
    frameRequest = requestAnimationFrame(frame);
    const nextIdle = capturedTime === null && now - lastActivity > 25_000;
    if (idle !== nextIdle) {
      idle = nextIdle;
      monitor.reset();
      nextFrameAt = 0;
    }
    if (now + 0.95 < nextFrameAt) return;
    const interval = 1000 / (idle ? 20 : profile.fps);
    nextFrameAt = (nextFrameAt && now - nextFrameAt < interval - 1) ? nextFrameAt + interval : now + interval;

    const delta = previousFrameAt === null ? interval : Math.min(now - previousFrameAt, 120);
    previousFrameAt = now;
    cameraControls.update(delta / 1000);
    const moved = cameraControls.stepDistance();
    if (wishes.update(delta / 1000) || moved > .005) lastActivity = now;
    const renderStart = performance.now();
    const reflected = updateScene(delta / 1000);
    sound.update(moved);
    const reflectionCalls = reflected ? renderer.info.render.calls : 0;
    const reflectionTriangles = reflected ? renderer.info.render.triangles : 0;
    renderer.render(scene, camera);
    totalFrames++;
    const metrics = monitor.record({
      now,
      renderMs: performance.now() - renderStart,
      drawCalls: renderer.info.render.calls + reflectionCalls,
      triangles: renderer.info.render.triangles + reflectionTriangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      profile: profile.label,
      idle,
      pixelRatio,
      width: canvas.width,
      height: canvas.height,
    });
    if (metrics) {
      ui.updatePerformance(metrics);
      if (capturedTime !== null || idle) return;
      if (quality.observe(metrics.fps, profile.fps)) onResize();
      if (preferences.quality === 'auto' && qualityMode === 'balanced' && autoSamples < 7) {
        autoSamples++;
        if (autoSamples >= 3 && metrics.fps < 48) autoSlow++;
        if (autoSamples === 7 && autoSlow >= 4) applyQuality('eco');
      }
    }
  }

  function syncVisibility() {
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    previousFrameAt = null;
    nextFrameAt = 0;
    monitor.reset();
    ui.updatePerformance(null);
    sound.syncVisibility().catch(() => {});
    if (!document.hidden && !contextLost) {
      activity();
      frameRequest = requestAnimationFrame(frame);
    }
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    ui.setError('WebGL 已暂停，正在等待图形设备恢复。');
    syncVisibility();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    water.invalidate();
    onResize();
    ui.setReady();
    syncVisibility();
  });
  document.addEventListener('visibilitychange', syncVisibility);
  new ResizeObserver(onResize).observe(canvas);
  window.addEventListener('resize', onResize, { passive: true });

  // Read-only diagnostics for captures and hardware comparisons.
  window.courtyardDiagnostics = () => ({
    adapter: graphics.adapter,
    webgl: renderer.getContext().getParameter(renderer.getContext().VERSION),
    frameRate: profile.fps,
    quality: { selection: preferences.quality, active: qualityMode, idle },
    totalFrames,
    visible: !document.hidden,
    viewport: [canvas.width, canvas.height],
    view: cameraControls.currentView(),
    walking: cameraControls.isWalking(),
    camera: { position: camera.position.toArray(), direction: camera.getWorldDirection(camera.position.clone()).toArray() },
    tree: tree.getLod(),
    treeVersion,
    offerings: offerings.getDiagnostics(),
    wishes: wishes.diagnostics(),
    sound: sound.diagnostics(),
    resources: { ...renderer.info.memory },
    architecture,
    world: {
      terrain: terrain.info, grove: grove.info(), water: water.info(),
      mountains: mountains.layerCount, resolution: quality.scale(), connections: architecture.connections,
    },
    windTime: displayedTime,
    fallingLeaves: fallingLeaves.count,
    performance: monitor.getMetrics(),
  });
  if (params.get('capture') === '1') {
    window.courtyardCapture = Object.freeze({
      setTime(seconds) {
        if (seconds !== null && (!Number.isFinite(seconds) || seconds < 0)) return;
        if (capturedTime === null && seconds !== null && quality.scale() !== 1) {
          quality.reset();
          onResize();
        }
        capturedTime = seconds;
      },
      probePaths() { return probeWorldRoutes(navigation); },
      faceTrail(x, z) {
        cameraControls.lookAtPoint([x, camera.position.y + .42, z], true);
      },
      probeCollision(x, z, dx, dz) { return navigation.move(x, z, dx, dz); },
    });
  }

  applyQuality(qualityMode);
  updateScene(0);
  wishes.update(0);
  renderer.render(scene, camera);
  ui.setReady();
  syncVisibility();
}

requestAnimationFrame(start);
