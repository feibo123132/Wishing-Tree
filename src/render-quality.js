export function createRenderQuality() {
  let scale = 1;
  let slowWindows = 0;
  let fastWindows = 0;

  function reset() {
    slowWindows = 0;
    fastWindows = 0;
    scale = 1;
  }

  function observe(fps, target) {
    slowWindows = fps < target * .90 ? slowWindows + 1 : 0;
    fastWindows = fps > target * .975 ? fastWindows + 1 : 0;
    const oldScale = scale;
    if (slowWindows >= 2) {
      scale = Math.max(.67, scale - .11);
      slowWindows = 0;
    }
    if (fastWindows >= 6) {
      scale = Math.min(1, scale + .055);
      fastWindows = 0;
    }
    return oldScale !== scale;
  }

  return { observe, reset, scale: () => scale };
}
export const qualityProfiles = Object.freeze({
  eco: { label: '省电', fps: 30, dpr: .85, pixels: 950_000, particles: .55, groveDistance: 18, reflection: 192, reflectMs: 240 },
  balanced: { label: '平衡', fps: 60, dpr: 1.45, pixels: 1_950_000, particles: 1, groveDistance: 26, reflection: 320, reflectMs: 135 },
  high: { label: '高画质', fps: 60, dpr: 1.8, pixels: 2_650_000, particles: 1, groveDistance: 34, reflection: 448, reflectMs: 105 },
});
