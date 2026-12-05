import { thirdReferenceProfile } from './tree-reference-v3.js';

const depthScales = {
  'south-low': 1.55,
  'north-low': 1.52,
  'south-split': 1.14,
  'south-mid-low': 1.57,
  'north-mid-low': 1.63,
  'south-mid-high': 1.54,
  'north-mid-high': 1.60,
};

export function fourthReferenceProfile(branchCount) {
  const profile = [];
  for (const limb of thirdReferenceProfile(branchCount)) {
    const scale = depthScales[limb.id];
    if (!scale) {
      profile.push(limb);
      continue;
    }
    const parent = profile[limb.parent];
    const jointDepth = parent.points[limb.attachIndex][2];
    const originalDepth = limb.points[0][2];
    // Extend the wooden centerline along the front-back axis from its actual joint.
    const points = limb.points.map(([x, y, z]) => [x, y, jointDepth + (z - originalDepth) * scale]);
    const radii = limb.radii.map(radius => radius * Math.sqrt(scale));
    profile.push({ ...limb, points, radii });
  }
  return profile;
}
