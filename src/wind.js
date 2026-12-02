import { Vector3 } from 'three';

export const windSettings = Object.freeze({
  rhythm: 0.79,
  ripple: 1.67,
  gustCycle: 0.30,
  east: 0.142,
  north: 0.078,
  lift: 0.033,
});

// Positions are rest-space world anchors. Giving adjacent parts the same
// anchor and response keeps them together even when one is updated on the CPU.
export function createWind() {
  const { rhythm, ripple, gustCycle, east, north, lift } = windSettings;
  return {
    sample(anchor, time, response = 1, target = new Vector3()) {
      const { x, y, z } = anchor;
      const phase = x * 0.34 + z * 0.27 - y * 0.12;
      const long = Math.sin(time * rhythm + phase);
      const short = Math.sin(time * ripple + phase * 1.75 + 0.8);
      const gust = 0.71 + 0.29 * Math.sin(time * gustCycle + x * 0.13 - z * 0.11);
      return target.set(
        east * (long + short * 0.33) + gust * 0.064,
        lift * Math.sin(time * rhythm * 1.12 + phase + 1.7) + short * 0.012,
        north * Math.sin(time * rhythm * 0.88 + phase + 0.7) - short * 0.027,
      ).multiplyScalar(gust * response);
    },
  };
}

const { rhythm, ripple, gustCycle, east, north, lift } = windSettings;

// Keep this expression equivalent to createWind().sample for mounted objects.
export const windFieldGLSL = /* glsl */`
  vec3 groveWind(vec3 anchor, float time) {
    float phase = anchor.x * .34 + anchor.z * .27 - anchor.y * .12;
    float slowWave = sin(time * ${rhythm} + phase);
    float shortWave = sin(time * ${ripple} + phase * 1.75 + .8);
    float gust = .71 + .29 * sin(time * ${gustCycle} + anchor.x * .13 - anchor.z * .11);
    return gust * vec3(
      ${east} * (slowWave + shortWave * .33) + gust * .064,
      ${lift} * sin(time * ${rhythm} * 1.12 + phase + 1.7) + shortWave * .012,
      ${north} * sin(time * ${rhythm} * .88 + phase + .7) - shortWave * .027
    );
  }
`;
