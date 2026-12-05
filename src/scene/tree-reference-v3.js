import { secondReferenceDesign, secondReferenceProfile } from './tree-reference-v2.js';

export const thirdReferenceDesign = Object.freeze({ ...secondReferenceDesign, height: 25.6 });

const centralRise = {
  heart: { start: 12, lift: [.26, 1.70, 3.34] },
  'west-crest': { start: 2, lift: [.42, 1.46, 2.30] },
  'north-crest': { start: 2, lift: [.59, 1.58, 2.98] },
  'front-crest': { start: 1, lift: [.40, 1.05, 1.55, 2.20], depthScale: [1, 1, .83, .64] },
};

export function thirdReferenceProfile(branchCount) {
  return secondReferenceProfile(branchCount).map(limb => {
    const rise = centralRise[limb.id];
    if (!rise) return limb;
    return {
      ...limb,
      raisedCrown: true,
      points: limb.points.map(([x, y, z], index) => {
        const offset = index - rise.start;
        const lift = rise.lift[offset] ?? 0;
        const depthScale = rise.depthScale?.[offset] ?? 1;
        return [x, y + lift, depthScale === 1 ? z : .67 + (z - .67) * depthScale];
      }),
    };
  });
}
