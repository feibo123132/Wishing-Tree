import { SCENE_SEED } from './palette.js';
import { normalizeTreeDesign } from './scene/tree-design.js';
import { thirdReferenceDesign } from './scene/tree-reference-v3.js';

export const workshopStorageKey = 'impressionist-courtyard:tree-workshop:v1';
export const workshopTreeLimit = 30;
export const courtyardWorkshopTree = Object.freeze({
  key: 'wish-tree-4-2',
  name: '许愿树第四版②',
  reference: 4,
  design: Object.freeze({
    height: 28.4, width: 30, diameter: 3, bend: 0,
    firstBranch: 5.5, spread: 0, branches: 16, density: 105,
  }),
});

export function readTreeDraft(saved) {
  const reference = [1, 2, 3, 4].includes(saved?.reference) ? saved.reference : Number(saved?.reference === true);
  return {
    id: typeof saved?.id === 'string' ? saved.id : null,
    name: typeof saved?.name === 'string' ? saved.name.slice(0, 28) : '',
    seed: Number.isSafeInteger(saved?.seed) ? saved.seed >>> 0 : SCENE_SEED,
    reference,
    design: normalizeTreeDesign(saved?.design, reference),
  };
}

export function readWorkshop() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(workshopStorageKey)); } catch { /* Storage may be unavailable. */ }
  const saved = Array.isArray(stored?.saved) ? stored.saved.slice(0, workshopTreeLimit).map(readTreeDraft)
    .filter(item => item.id && item.name) : [];
  return { draft: stored?.draft, saved };
}

export function workshopTreeKey(id) {
  return `workshop:${id}`;
}

export function readCourtyardWorkshopTrees() {
  const { saved } = readWorkshop();
  const legacy = saved.findLast(item => item.name === courtyardWorkshopTree.name && item.reference === courtyardWorkshopTree.reference);
  const entries = saved.map(tree => ({
    key: workshopTreeKey(tree.id), tree,
    legacyKey: tree === legacy ? courtyardWorkshopTree.key : undefined,
  }));
  if (!legacy) entries.push({ key: courtyardWorkshopTree.key, tree: readTreeDraft(courtyardWorkshopTree) });
  return entries;
}

export const sceneTreeScaleRange = { min: 50, max: 150 };

function sceneTreeScaleKey(scene, treeKey) {
  return `impressionist-courtyard:tree-scale:v1:${scene}:${treeKey}`;
}

export function readSceneTreeScale(scene, treeKey) {
  try {
    const stored = Number(localStorage.getItem(sceneTreeScaleKey(scene, treeKey)));
    // Older sliders allowed 40–49%.
    if (Number.isInteger(stored) && stored >= 40 && stored <= sceneTreeScaleRange.max) {
      return Math.max(sceneTreeScaleRange.min, stored);
    }
  } catch { /* Storage may be unavailable. */ }
  return 100;
}

export function saveSceneTreeScale(scene, treeKey, scale) {
  try {
    localStorage.setItem(sceneTreeScaleKey(scene, treeKey), String(scale));
    return true;
  } catch { return false; }
}

export function placeSceneTree(tree, workshopTree, sceneScale = 1) {
  const { design, reference } = workshopTree ?? {};
  const width = sceneScale * (design ? design.width / 20.9 : 1);
  const height = sceneScale * (design ? design.height / (reference >= 3 ? thirdReferenceDesign.height : 21.8) : 1);
  tree.group.scale.set(width, height, width);
  tree.group.position.set(-2.6 * (1 - width), 0, .67 * (1 - width));
  tree.group.updateMatrixWorld(true);
}

export function placedTreeShade(tree) {
  const { scale, position } = tree.group;
  return tree.shadowLeaves.map(leaf => ({
    ...leaf,
    x: position.x + leaf.x * scale.x,
    y: position.y + leaf.y * scale.y,
    z: position.z + leaf.z * scale.z,
    r: leaf.r * scale.x,
  }));
}
