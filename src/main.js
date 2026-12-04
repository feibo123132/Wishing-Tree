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
import { createLotus } from './scene/lotus.js';
import { createMountainLayers } from './scene/mountain-layers.js';
import { createCourtyardMonk } from './scene/monk.js';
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
const inNursery = params.get('scene') === 'nursery';
const inShrine = params.get('scene') === 'shrine';
const requestedTree = params.get('tree');
const treeVersion = ['1', '2', '3'].includes(requestedTree) ? Number(requestedTree) : 4;
const treeLabel = ['①', '②', '③', '④'][treeVersion - 1];
document.querySelector('#tree-version').textContent = `${inShrine ? '春日神林 · ' : ''}古树${treeLabel}版`;
document.querySelector('[data-view="treeFull"]').textContent = `古树${treeLabel}全景`;
if (inShrine) {
  document.title = '祈愿之树 · 春日神林';
  document.querySelector('#courtyard-nav').hidden = true;
  document.querySelector('#shrine-nav').hidden = false;
  document.querySelector('#scene-status').textContent = '杉林正在载入';
  document.querySelector('#scene-stage').ariaLabel = '春日神林三维场景';
  canvas.ariaLabel = '实时春日神林场景';
}

function mountTreePicker(cameraControls) {
  const dialog = document.querySelector('#tree-picker');
  const options = document.querySelector('#tree-options');
  for (const [version, name, description] of [[3, '古树③', '曲干长枝'], [4, '古树④', '挺拔华盖']]) {
    const url = new URL(location.href);
    url.searchParams.set('tree', version);
    url.searchParams.set('view', 'treeFull');
    const link = document.createElement('a');
    link.href = url.href;
    const title = document.createElement('strong');
    title.textContent = name;
    const caption = document.createElement('span');
    caption.textContent = description;
    link.append(title, caption);
    if (version === treeVersion) link.setAttribute('aria-current', 'true');
    options.append(link);
  }
  document.querySelector('#tree-picker-open').onclick = () => {
    cameraControls.releaseLook();
    dialog.showModal();
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  const nursery = new URL(location.href);
  nursery.searchParams.set('scene', 'nursery');
  if (inShrine) nursery.searchParams.set('returnScene', 'shrine');
  document.querySelector('#nursery-open').href = nursery.href;
}

function mountScenePicker(cameraControls) {
  const dialog = document.querySelector('#scene-picker');
  const current = inShrine ? 'shrine' : 'courtyard';
  for (const link of dialog.querySelectorAll('[data-scene-option]')) {
    const id = link.dataset.sceneOption;
    if (id === current) {
      link.setAttribute('aria-current', 'true');
      link.onclick = (event) => {
        event.preventDefault();
        dialog.close();
      };
    } else link.removeAttribute('aria-current');
    const destination = new URL(location.href);
    if (id === 'courtyard') destination.searchParams.delete('scene');
    else destination.searchParams.set('scene', id);
    destination.searchParams.delete('view');
    link.href = destination.href;
  }
  document.querySelector('#scene-open').onclick = () => {
    cameraControls.releaseLook();
    dialog.showModal();
  };
}

function start(shrineModule) {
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
  let lotus;
  let shrine;
  let monk;
  try {
    const brushTexture = createBrushTexture(SCENE_SEED + 1);
    graphics = createRenderer(canvas, brushTexture, { shrine: inShrine });
    painter = createPainterMaterials(brushTexture, { shrine: inShrine });
    tree = createTree(painter.materials, SCENE_SEED, { simplifyDistantMarks: true, version: treeVersion });
    let shadowVolumes, colliders, floorPatches, connections, navigationLayout, garden;
    if (shrineModule) {
      shrine = shrineModule.createShrineScene(painter.materials, SCENE_SEED + 72, tree.trunkRingAt(2.56));
      ({ shadowVolumes, colliders, floorPatches } = shrine);
      navigationLayout = shrine.navigation;
      painter.setLanternLight(shrine.light);
      graphics.scene.add(shrine.group);
    } else {
      garden = createCourtyard(painter.materials, SCENE_SEED + 3);
      const temple = createTempleArchitecture(painter.materials, SCENE_SEED + 6);
      const enclosure = createEnclosure(painter.materials);
      terrain = createWorldTerrain(painter.materials, SCENE_SEED + 7);
      mountains = createMountainLayers(brushTexture);
      water = createPainterlyWater({ brushTexture, wind, renderer: graphics.renderer, seed: SCENE_SEED + 9, treeVersion });
      lotus = createLotus(SCENE_SEED + 11);
      shadowVolumes = [...temple.shadowVolumes, ...enclosure.shadowVolumes];
      colliders = [...temple.colliders, ...enclosure.colliders, ...garden.colliders];
      floorPatches = [...temple.floorPatches, ...garden.floorPatches];
      connections = garden.connections;
      navigationLayout = {
        limits: WORLD_LIMITS, ground: (x,z) => terrainHeight(x,z) - COURTYARD_GROUND.y, walkable: exteriorWalkable,
      };
      graphics.scene.add(garden.courtyard, enclosure.group, temple.group, terrain.group, water.group, mountains.group, lotus);
    }
    grove = createWildGrove(painter.materials, SCENE_SEED + 8, wind, shrine?.groveLayout);
    navigation = createNavigation([...colliders, ...grove.colliders], floorPatches, navigationLayout);
    cameraControls = createCamera(canvas, navigation, treeVersion, shrineModule?.shrineViews);
    architecture = {
      colliders: colliders.length,
      floorPatches: floorPatches.length,
      shadowVolumes: shadowVolumes.length,
      connections,
    };
    const dapple = bakeDapple(tree.shadowLeaves, SCENE_SEED + 2, shadowVolumes);
    painter.setDapple(dapple);
    if (garden) {
      monk = createCourtyardMonk(brushTexture, dapple, garden.teaSeat);
      monk.update(0);
      cameraControls.setViewAnchor('monk', monk.position);
      graphics.scene.add(monk.group);
    }
    painter.setLandDapple(bakeDapple([...grove.shadowLeaves, ...tree.shadowLeaves.filter((_, index) => index % 5 === 0)],
      SCENE_SEED + 10, shadowVolumes, LAND_LIGHT));
    offerings = createOfferings(tree.mountPoints, SCENE_SEED + 4, wind, brushTexture, dapple, treeVersion, tree.ribbonSpans);
    fallingLeaves = createFallingLeaves(painter.materials.foliage, SCENE_SEED + 5, wind);
    graphics.scene.add(tree.group, offerings.group, fallingLeaves.mesh, grove.group);
  } catch (error) {
    console.error(error);
    ui.setError(error.message || '三维场景加载失败。');
    return;
  }

  const { renderer, scene } = graphics;
  const { camera } = cameraControls;
  mountTreePicker(cameraControls);
  mountScenePicker(cameraControls);
  if (params.has('view')) cameraControls.setView(params.get('view'), { instant: true });
  ui.setActiveView(cameraControls.currentView());
  const nightButton = document.querySelector('#shrine-night');
  let manualDusk = null;
  let dusk = 0;
  if (shrine) {
    nightButton.onclick = () => {
      manualDusk = nightButton.getAttribute('aria-pressed') === 'true' ? 0 : 1;
      nightButton.setAttribute('aria-pressed', String(Boolean(manualDusk)));
    };
  }
  const sound = createSoundscape(camera, preferences, shrine?.sound);
  const experience = mountExperience({ preferences, sound, chooseQuality, cameraControls, setTheme,
    makeImage: () => new Promise((resolve) => {
      if (contextLost) { resolve(null); return; }
      onResize();
      renderer.render(scene, camera);
      canvas.toBlob(resolve, 'image/png');
    }),
  });

  function setTheme(name) {
    const illustrated = name === 'illustrated';
    for (const part of [graphics, painter, water, mountains, offerings]) part?.setIllustrated(illustrated);
    if (lotus) lotus.visible = illustrated;
  }
  const wishes = createWishes({ offerings, treeVersion, cameraControls, chime: sound.chime, sceneId: shrine ? 'shrine' : undefined,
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
    water?.setQuality(profile);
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
      monk?.update(sceneTime);
      painter.setGroveTime(sceneTime);
      offerings.update(sceneTime);
      mountains?.update(sceneTime);
    }
    if (shrine) {
      const fade = Math.min(1, Math.max(0, (sceneTime - 5) / 38));
      const target = manualDusk ?? fade * fade * (3 - 2 * fade);
      dusk = reducedMotion.matches || capturedTime !== null ? target
        : dusk + (target - dusk) * (1 - Math.exp(-3.1 * deltaSeconds));
      if (manualDusk === null) {
        const pressed = String(dusk >= .6);
        if (nightButton.getAttribute('aria-pressed') !== pressed) nightButton.setAttribute('aria-pressed', pressed);
      }
      graphics.setDusk(dusk);
      painter.setDusk(dusk);
      offerings.setDusk(dusk);
      shrine.update(sceneTime, dusk);
    }
    const nearLeaves = (camera.position.x + 2.25) ** 2 + (camera.position.z - .5) ** 2 < 32 ** 2;
    if (nearLeaves && (timeChanged || !fallingLeaves.mesh.visible)) fallingLeaves.update(sceneTime);
    fallingLeaves.mesh.visible = nearLeaves;
    tree.updateLod(camera.position);
    grove.update(camera.position, sceneTime);
    return water?.update(camera, sceneTime) ?? false;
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
    water?.invalidate();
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
    theme: preferences.theme,
    scene: shrine ? 'shrine' : 'courtyard',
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
      terrain: terrain?.info, grove: grove.info(), water: water?.info(),
      mountains: mountains?.layerCount, resolution: quality.scale(), connections: architecture.connections,
      ...(shrine && { shrine: { ...shrine.info(), dusk } }),
      ...(monk && { monk: monk.info() }),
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
      probePaths() { return shrine ? null : probeWorldRoutes(navigation); },
      treeBranches() { return tree.branches; },
      mountedDecorations() { return offerings.getOfferings(); },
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

if (inNursery) {
  document.documentElement.dataset.nursery = '';
  const yard = new URL(location.href);
  yard.searchParams.delete('scene');
  if (params.get('returnScene') === 'shrine') {
    yard.searchParams.set('scene', 'shrine');
    document.querySelector('#nursery-back').textContent = '回神林';
  }
  yard.searchParams.delete('returnScene');
  document.querySelector('#nursery-back').href = yard.href;
  import('./nursery.js').then(({ startNursery }) => requestAnimationFrame(startNursery)).catch(console.error);
} else if (inShrine) {
  import('./scene/shrine.js').then((module) => requestAnimationFrame(() => start(module))).catch((error) => {
    console.error(error);
    document.querySelector('#scene-status').textContent = '春日神林加载失败，请刷新后重试。';
  });
} else requestAnimationFrame(() => start());
