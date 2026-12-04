import { Mesh, PlaneGeometry } from 'three';
import { createBrushTexture } from './brushes.js';
import { createCamera } from './camera.js';
import { bakeDapple } from './dapple.js';
import { readPreferences } from './experience.js';
import { createPainterMaterials } from './materials.js';
import { SCENE_SEED } from './palette.js';
import { qualityProfiles } from './render-quality.js';
import { createRenderer } from './renderer.js';
import { createTree } from './scene/tree.js';
import { normalizeTreeDesign, treeDesignFields } from './scene/tree-design.js';

const storageKey = 'impressionist-courtyard:tree-workshop:v1';
const limit = 30;
const get = id => document.getElementById(id);

function readDraft(saved) {
  return {
    id: typeof saved?.id === 'string' ? saved.id : null,
    name: typeof saved?.name === 'string' ? saved.name.slice(0, 28) : '',
    seed: Number.isSafeInteger(saved?.seed) ? saved.seed >>> 0 : SCENE_SEED,
    design: normalizeTreeDesign(saved?.design),
  };
}

export function startNursery() {
  const panel = get('nursery-panel');
  const canvas = get('scene-canvas');
  const sceneStatus = get('scene-status');
  const status = get('nursery-status');
  const library = get('nursery-library');
  const name = get('nursery-name');
  let previous;
  try { previous = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Start with a fresh draft. */ }
  let saved = Array.isArray(previous?.saved) ? previous.saved.slice(0, limit).map(readDraft)
    .filter(item => item.id && item.name) : [];
  let draft = readDraft(previous?.draft);
  if (!saved.some(({ id }) => id === draft.id)) draft.id = null;
  panel.hidden = false;
  get('nursery-back').hidden = false;
  get('nursery-fit').hidden = false;
  document.title = '林场 · 祈愿之树';
  document.querySelector('h1').textContent = '林场';
  document.querySelector('.title-seal').textContent = '林';
  document.querySelector('.title-block p').hidden = true;
  get('scene-stage').setAttribute('aria-label', '林场空地');
  canvas.setAttribute('aria-label', '实时树形预览');
  sceneStatus.textContent = '正在种下树形';

  let graphics;
  let painter;
  try {
    const texture = createBrushTexture(SCENE_SEED + 1);
    graphics = createRenderer(canvas, texture);
    painter = createPainterMaterials(texture);
  } catch (error) {
    sceneStatus.textContent = error.message || '无法启动三维预览。';
    return;
  }
  const preference = readPreferences();
  const quality = qualityProfiles[preference.quality === 'auto' ? 'balanced' : preference.quality];
  const illustrated = preference.theme === 'illustrated';
  graphics.setIllustrated(illustrated);
  painter.setIllustrated(illustrated);
  const ground = new Mesh(new PlaneGeometry(220, 220), painter.materials.moss);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.035;
  graphics.scene.add(ground);

  const framing = { position: [], target: [], fov: 47, portraitPosition: [] };
  function updateFraming() {
    const { height, width, bend } = draft.design;
    const extent = Math.max(height, width);
    const focus = -2.6 + bend * .53;
    framing.target = [focus, height * .47, .67];
    framing.position = [focus - extent * .64, height * .55, .67 + extent * 1.32];
    framing.portraitPosition = [focus - extent * .78, height * .53, .67 + extent * 1.48];
  }
  updateFraming();
  const controls = createCamera(canvas, null, 4, { presets: { nursery: framing }, initialView: 'nursery' });
  const fit = (instant = false) => {
    updateFraming();
    controls.setView('nursery', { instant });
  };
  get('nursery-fit').onclick = () => fit();

  let tree;
  let shadow;
  let pending = 0;
  let revision = 0;
  function rebuild() {
    const design = draft.design;
    const next = createTree(painter.materials, draft.seed, { version: 4, design });
    const width = design.width / 20.9;
    const height = design.height / 21.8;
    next.group.scale.set(width, height, width);
    next.group.position.set(-2.6 * (1 - width), 0, .67 * (1 - width));
    const leaves = next.shadowLeaves.map(leaf => ({
      ...leaf,
      x: -2.6 + (leaf.x + 2.6) * width,
      y: leaf.y * height,
      z: .67 + (leaf.z - .67) * width,
      r: leaf.r * width,
    }));
    const dapple = bakeDapple(leaves, SCENE_SEED + 2, [], { size: 448 });
    painter.setDapple(dapple);
    if (tree) {
      graphics.scene.remove(tree.group);
      tree.group.traverse(object => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      shadow.dispose();
    }
    tree = next;
    shadow = dapple;
    graphics.scene.add(tree.group);
    updateFraming();
    controls.refreshPreset();
    sceneStatus.hidden = true;
    revision++;
  }

  function queueRebuild() {
    clearTimeout(pending);
    pending = setTimeout(rebuild, 125);
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ draft, saved }));
      return true;
    } catch {
      status.textContent = '浏览器无法保存，草稿暂时只在当前页面。';
      return false;
    }
  }

  const sliders = treeDesignFields.map(spec => {
    const row = document.createElement('div');
    const label = document.createElement('label');
    const output = document.createElement('output');
    const input = document.createElement('input');
    row.className = 'nursery-control';
    input.id = 'nursery-' + spec.id;
    input.type = 'range';
    input.min = spec.min;
    input.max = spec.max;
    input.step = spec.step;
    label.htmlFor = input.id;
    label.textContent = spec.label;
    output.htmlFor = input.id;
    output.setAttribute('aria-hidden', 'true');
    input.oninput = () => {
      draft.design = normalizeTreeDesign({ ...draft.design, [spec.id]: input.valueAsNumber });
      refreshValues();
      if (persist()) status.textContent = '草稿已保存';
      queueRebuild();
    };
    row.append(label, output, input);
    get('nursery-controls').append(row);
    return { spec, input, output };
  });

  function refreshValues() {
    for (const { spec, input, output } of sliders) {
      if (spec.id === 'firstBranch') input.max = Math.min(spec.max, Math.floor(draft.design.height * 4.5) / 10);
      input.value = draft.design[spec.id];
      const digits = spec.step < .1 ? 2 : spec.step < 1 ? 1 : 0;
      const label = draft.design[spec.id].toFixed(digits).replace(/\.0+$/, '') + spec.unit;
      output.value = label;
      input.setAttribute('aria-valuetext', label);
    }
  }

  function refreshLibrary() {
    library.replaceChildren(new Option('未命名草稿', ''));
    for (const item of saved) library.add(new Option(item.name, item.id));
    library.value = draft.id ?? '';
  }

  function load(item, message) {
    draft = readDraft(item);
    name.value = draft.name;
    refreshValues();
    refreshLibrary();
    if (persist()) status.textContent = message;
    queueRebuild();
    fit();
  }

  library.onchange = () => {
    const item = saved.find(({ id }) => id === library.value);
    load(item, item ? '已打开树形' : '已新建草稿');
  };
  get('nursery-new').onclick = () => load(null, '已新建草稿');
  get('nursery-reset').onclick = () => load({ ...draft, design: null, seed: SCENE_SEED }, '已恢复默认参数');
  get('nursery-variation').onclick = () => {
    draft.seed = Math.floor(Math.random() * 0x100000000);
    if (persist()) status.textContent = '已换一组细枝';
    queueRebuild();
  };
  name.oninput = () => {
    draft.name = name.value;
    persist();
  };
  get('nursery-save').onsubmit = event => {
    event.preventDefault();
    const title = name.value.trim();
    if (!title) {
      status.textContent = '请先给树形取个名字。';
      name.focus();
      return;
    }
    if (!draft.id && saved.length >= limit) {
      status.textContent = '本地树形已达 30 棵，可打开已有树形继续编辑。';
      return;
    }
    const oldDraft = draft;
    const oldSaved = saved;
    draft = readDraft({ ...draft, id: draft.id ?? (crypto.randomUUID?.() ?? `tree-${Date.now()}`), name: title });
    saved = oldDraft.id ? saved.map(item => item.id === draft.id ? readDraft(draft) : item) : [...saved, readDraft(draft)];
    if (!persist()) {
      draft = oldDraft;
      saved = oldSaved;
      return;
    }
    name.value = title;
    refreshLibrary();
    status.textContent = `已保存「${title}」`;
  };

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    controls.resize(width / height);
    graphics.resize(width, height, quality);
  }
  new ResizeObserver(resize).observe(canvas);
  name.value = draft.name;
  refreshValues();
  refreshLibrary();
  rebuild();
  resize();
  fit(true);
  let lastTime;
  const frameInterval = 1000 / quality.fps;
  let frames = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  graphics.renderer.setAnimationLoop(now => {
    if (document.hidden) return;
    if (lastTime !== undefined && now - lastTime + .95 < frameInterval) return;
    const delta = lastTime === undefined ? 0 : Math.min((now - lastTime) / 1000, .08);
    lastTime = now;
    controls.update(delta);
    painter.setGroveTime(reducedMotion.matches ? 0 : now / 1000);
    graphics.renderer.render(graphics.scene, controls.camera);
    frames++;
  });
  if (new URLSearchParams(location.search).get('capture') === '1') {
    window.nurseryDiagnostics = () => ({
      revision, frames, sceneObjects: graphics.scene.children.map(object => object.name || object.type),
      draft: readDraft(draft), saved: saved.length, tree: tree.getLod(),
      branches: tree.branches, resources: { ...graphics.renderer.info.memory },
    });
  }
}
