export function createPerformanceMonitor({ reportInterval = 750 } = {}) {
  let previousTime = null
  let intervals = []
  let elapsed = 0
  let renderTotal = 0
  let latest = null

  function record({ now, renderMs, drawCalls, triangles, pixelRatio, width, height, geometries, textures, profile, idle }) {
    if (previousTime === null) {
      previousTime = now
      return null
    }

    const interval = now - previousTime
    previousTime = now
    if (interval <= 0) return null

    intervals.push(interval)
    elapsed += interval
    renderTotal += renderMs
    if (elapsed < reportInterval) return null

    intervals.sort((a, b) => a - b)
    const frames = intervals.length
    latest = {
      fps: frames * 1000 / elapsed,
      averageFrameMs: elapsed / frames,
      frameP95Ms: intervals[Math.ceil(frames * 0.95) - 1],
      frameJitterMs: intervals[Math.ceil(frames * 0.95) - 1] - intervals[Math.floor((frames - 1) / 2)],
      renderMs: renderTotal / frames,
      drawCalls,
      triangles,
      pixelRatio,
      width,
      height,
      geometries,
      textures,
      profile,
      idle,
      frames,
      elapsedMs: elapsed,
    }
    intervals = []
    renderTotal = 0
    elapsed = 0
    return latest
  }

  function reset() {
    previousTime = null
    intervals = []
    elapsed = 0
    renderTotal = 0
    latest = null
  }

  return { record, reset, getMetrics: () => latest }
}
