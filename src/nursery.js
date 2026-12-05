import { Mesh, PlaneGeometry } from 'three';
import { createBrushTexture } from './brushes.js';
import { createCamera } from './camera.js';
import { bakeDapple } from './dapple.js';
import { mountThemePicker, readPreferences } from './experience.js';
import { createPainterMaterials } from './materials.js';
import { SCENE_SEED } from './palette.js';
import { qualityProfiles } from './render-quality.js';
import { createRenderer } from './renderer.js';
import { createOfferings } from './scene/offerings.js';
import { createTree } from './scene/tree.js';
import { normalizeTreeDesign, treeDesignFields } from './scene/tree-design.js';
import { placeSceneTree, placedTreeShade, readTreeDraft as readDraft, readWorkshop, workshopStorageKey as storageKey,
  workshopTreeKey, workshopTreeLimit as limit } from './tree-workshop.js';
import { createWind } from './wind.js';

const referencePresets = [
  { key: 'photo', reference: 1, label: '照片参考 · 许愿树第一版', name: '许愿树' },
  { key: 'photo-2', reference: 2, label: '照片参考 · 许愿树第二版', name: '许愿树第二版' },
  { key: 'photo-3', reference: 3, label: '照片参考 · 许愿树第三版', name: '许愿树第三版' },
  { key: 'photo-4', reference: 4, label: '照片参考 · 许愿树第四版', name: '许愿树第四版' },
];
const get = id => document.getElementById(id);

export function startNursery() {
  const panel = get('nursery-panel');
  const canvas = get('scene-canvas');
  const sceneStatus = get('scene-status');
  const status = get('nursery-status');
  const library = get('nursery-library');
  const useInCourtyard = get('nursery-use');
  const name = get('nursery-name');
  const workshop = readWorkshop();
  let saved = workshop.saved;
  const params = new URLSearchParams(location.search);
  const requestedPreset = referencePresets.find(({ key }) => key === params.get('preset'));
  let draft = readDraft(requestedPreset ?? workshop.draft ?? referencePresets.at(-1));
  if (!saved.some(({ id }) => id === draft.id)) draft.id = null;
  panel.hidden = false;
  get('nursery-header-actions').hidden = false;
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
  let texture;
  try {
    texture = createBrushTexture(SCENE_SEED + 1);
    graphics = createRenderer(canvas, texture);
    painter = createPainterMaterials(texture, { nursery: true });
  } catch (error) {
    sceneStatus.textContent = error.message || '无法启动三维预览。';
    return;
  }
  const preference = readPreferences();
  const quality = qualityProfiles[preference.quality === 'auto' ? 'balanced' : preference.quality];
  const ground = new Mesh(new PlaneGeometry(220, 220), painter.materials.moss);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.035;
  graphics.scene.add(ground);

  const framing = { position: [], target: [], fov: 47, portraitPosition: [] };
  function updateFraming() {
    const { height, width, bend } = draft.design;
    if (draft.reference) {
      const wide = draft.reference >= 2;
      const distance = Math.max(height * 1.59, width * (wide ? 1.26 : 1.17));
      const focus = -2.6 + bend * .46;
      framing.target = [focus, height * .54, .67];
      framing.position = [focus - distance * .11, height * .35, .67 + distance];
      framing.portraitPosition = [focus - distance * .14, height * .42, .67 + Math.max(distance, width * (wide ? 1.95 : 1.55))];
      return;
    }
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
  let offerings;
  mountThemePicker({
    preferences: preference, opener: get('nursery-theme-open'),
    setTheme(theme) {
      const illustrated = theme === 'illustrated';
      graphics.setIllustrated(illustrated);
      painter.setIllustrated(illustrated);
      offerings?.setIllustrated(illustrated);
    },
  });
  const wind = createWind();
  const referenceMaterials = { treeBark: painter.materials.referenceBark, treeFoliage: painter.materials.referenceFoliage };
  let pending = 0;
  let revision = 0;
  function rebuild() {
    const { design, reference } = draft;
    const next = createTree(reference ? referenceMaterials : painter.materials, draft.seed, { version: 4, design, reference });
    placeSceneTree(next, draft);
    const leaves = placedTreeShade(next);
    const dapple = bakeDapple(leaves, SCENE_SEED + 2, [], { size: 448 });
    painter.setDapple(dapple);
    if (tree) {
      graphics.scene.remove(tree.group);
      if (offerings) {
        tree.group.remove(offerings.group);
        offerings.dispose();
      }
      tree.group.traverse(object => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      shadow.dispose();
    }
    tree = next;
    shadow = dapple;
    offerings = reference && next.mountPoints.length
      ? createOfferings(next.mountPoints, draft.seed + 4, wind, texture, dapple, 4, [], { referenceSilk: true }) : null;
    if (offerings) {
      offerings.setIllustrated(preference.theme === 'illustrated');
      tree.group.add(offerings.group);
    }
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
    } catch {
      status.textContent = '浏览器无法保存，草稿暂时只在当前页面。';
      return false;
    }
    const url = new URL(location.href);
    if (referencePresets.some(({ key }) => key === url.searchParams.get('preset'))) {
      url.searchParams.delete('preset');
      history.replaceState(history.state, '', url);
    }
    return true;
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
      draft.design = normalizeTreeDesign({ ...draft.design, [spec.id]: input.valueAsNumber }, draft.reference);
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
    for (const { label, key } of referencePresets) library.add(new Option(label, key));
    for (const item of saved) library.add(new Option(item.name, item.id));
    library.value = draft.id ?? referencePresets.find(({ reference }) => reference === draft.reference)?.key ?? '';
    useInCourtyard.hidden = !draft.id;
    if (draft.id) {
      const destination = new URL(location.pathname, location.origin);
      destination.searchParams.set('tree', workshopTreeKey(draft.id));
      destination.searchParams.set('view', 'treeFull');
      useInCourtyard.href = destination.href;
    }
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
    const preset = referencePresets.find(({ key }) => key === library.value);
    if (preset) {
      load(preset, `已打开「${preset.label}」`);
      return;
    }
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
    const time = reducedMotion.matches ? 0 : now / 1000;
    painter.setGroveTime(time);
    offerings?.update(time);
    graphics.renderer.render(graphics.scene, controls.camera);
    frames++;
  });
  if (params.get('capture') === '1') {
    window.nurseryDiagnostics = () => ({
      revision, frames, sceneObjects: graphics.scene.children.map(object => object.name || object.type),
      draft: readDraft(draft), saved: saved.length, theme: preference.theme, tree: tree.getLod(),
      branches: tree.branches, ribbons: offerings?.getDiagnostics().mounted ?? 0,
      camera: controls.camera.position.toArray(), resources: { ...graphics.renderer.info.memory },
    });
  }
}
