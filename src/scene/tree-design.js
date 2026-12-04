import { MathUtils } from 'three';
import { fourthTreeProfile } from './tree-v4.js';

export const treeDesignFields = [
  { id: 'height', label: '树高', min: 8, max: 30, step: .1, unit: ' m', initial: 21.8 },
  { id: 'width', label: '冠幅', min: 7, max: 30, step: .1, unit: ' m', initial: 20.9 },
  { id: 'diameter', label: '主干直径', min: .6, max: 3, step: .05, unit: ' m', initial: 1.7 },
  { id: 'bend', label: '主干偏移', min: -4, max: 4, step: .1, unit: ' m', initial: 0 },
  { id: 'firstBranch', label: '首枝高度', min: 1.4, max: 8, step: .1, unit: ' m', initial: 3.1 },
  { id: 'spread', label: '枝条上扬', min: -22, max: 32, step: 1, unit: '°', initial: 0 },
  { id: 'branches', label: '主枝数量', min: 5, max: 16, step: 1, unit: ' 根', initial: 16 },
  { id: 'density', label: '枝叶密度', min: 25, max: 145, step: 5, unit: '%', initial: 100 },
];

export function normalizeTreeDesign(values) {
  const design = Object.fromEntries(treeDesignFields.map(({ id, min, max, initial }) => [
    id, Number.isFinite(values?.[id]) ? MathUtils.clamp(values[id], min, max) : initial,
  ]));
  design.branches = Math.round(design.branches);
  design.firstBranch = Math.min(design.firstBranch, Math.floor(design.height * 4.5) / 10);
  return design;
}

const branchOrder = [
  'prayer', 'western-bough', 'crown-west', 'crown-east', 'crown-south',
  'northeast-bough', 'southwest-bough', 'crown-crest', 'northwest-bough',
  'crown-back', 'east-bough', 'northern-spread', 'south-bough',
  'crown-west-fan', 'crown-east-fan', 'southeast-fan',
];

export function designTreeProfile(design) {
  const firstHeight = design.firstBranch / (design.height / 21.8);
  const girth = design.diameter / 1.68;
  const rise = Math.tan(MathUtils.degToRad(design.spread));
  const selected = new Set(branchOrder.slice(0, design.branches));

  return fourthTreeProfile().filter(({ id }) => id === 'heart' || selected.has(id)).map((limb) => {
    const isTrunk = limb.id === 'heart';
    const [baseX, baseY, baseZ] = limb.points[0];
    return {
      ...limb,
      points: limb.points.map(([x, y, z]) => {
        const lifted = isTrunk ? y : y + Math.hypot(x - baseX, z - baseZ) * rise
          * (1 - MathUtils.smoothstep(baseY, 9.5, 20.2));
        const height = lifted < 3.05 ? lifted / 3.05 * firstHeight
          : firstHeight + (lifted - 3.05) / (20.16 - 3.05) * (20.16 - firstHeight);
        const bend = trunkBend(design, height);
        return [x + bend, Math.min(20.75, height), z];
      }),
      radii: limb.radii.map(radius => radius * (isTrunk ? girth : Math.sqrt(girth))),
      mounts: undefined,
      spanMounts: undefined,
    };
  });
}

export function trunkBend(design, height) {
  return design.bend * (20.9 / design.width) * MathUtils.smoothstep(height, 0, 20.16);
}
