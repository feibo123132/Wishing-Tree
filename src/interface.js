const parameters = [
  { key: 'brushSize', label: '笔触大小', min: 0.6, max: 1.8, multiplier: true },
  { key: 'brushDensity', label: '碎色密度', min: 0, max: 1 },
  { key: 'warmth', label: '日照暖度', min: 0, max: 1 },
  { key: 'shadowColor', label: '阴影蓝紫', min: 0, max: 1 },
  { key: 'dappleDensity', label: '光斑密度', min: 0, max: 1 },
  { key: 'foliageColor', label: '树冠嫩绿', min: 0, max: 1 },
]

export function mountInterface({ setView, setAesthetic, resetAesthetics, defaults, setWalking, setWalkDirection }) {
  const stageStatus = document.querySelector('#scene-status')
  const toggle = document.querySelector('#parameters-toggle')
  const panel = document.querySelector('#parameters-panel')
  const controls = document.querySelector('#parameter-controls')
  const close = document.querySelector('#parameters-close')
  const reset = document.querySelector('#parameters-reset')
  const liveLight = document.querySelector('#live-light')
  const liveFps = document.querySelector('#live-fps')
  const diagnostics = document.querySelector('#diagnostics')
  const viewButtons = Array.from(document.querySelectorAll('[data-view]')).filter(button => !button.closest('nav[hidden]'))
  const courtyardViews = document.querySelector('#courtyard-views')
  const walkToggle = document.querySelector('#walk-toggle')
  const walkPad = document.querySelector('#walk-pad')
  const walkHint = document.querySelector('#walk-hint')
  const orbitHint = document.querySelector('#orbit-hint')
  const stage = document.querySelector('#scene-stage')
  const walkButtons = Array.from(document.querySelectorAll('[data-walk-direction]'))
  const formatCount = new Intl.NumberFormat('zh-CN')

  function setPanelOpen(open, returnFocus = false) {
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
    if (open) close.focus()
    if (returnFocus) toggle.focus()
  }

  function updateActiveView(view) {
    for (const button of viewButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view))
    }
  }

  function selectView(view) {
    if (walkToggle.getAttribute('aria-pressed') === 'true') updateWalking(false)
    if (courtyardViews.open) {
      const restoreFocus = courtyardViews.contains(document.activeElement)
      courtyardViews.open = false
      if (restoreFocus) courtyardViews.querySelector('summary').focus()
    }
    setView(view)
    updateActiveView(view)
  }

  function updateWalking(enabled) {
    walkToggle.setAttribute('aria-pressed', String(enabled))
    walkToggle.textContent = enabled ? '自由观赏' : '步行漫游'
    walkPad.hidden = !enabled
    walkHint.hidden = !enabled
    orbitHint.hidden = enabled
    stage.toggleAttribute('data-walking', enabled)
    if (!enabled) {
      for (const button of walkButtons) button.removeAttribute('data-held')
    }
  }

  function changeWalking(enabled) {
    updateWalking(Boolean(setWalking?.(enabled)))
  }

  walkToggle.addEventListener('click', () => changeWalking(walkHint.hidden))
  for (const button of walkButtons) {
    const direction = button.dataset.walkDirection
    function hold(active) {
      setWalkDirection?.(direction, active)
      button.toggleAttribute('data-held', active)
    }
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      hold(true)
    })
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) {
      button.addEventListener(eventName, () => hold(false))
    }
    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        hold(true)
      }
    })
    button.addEventListener('keyup', event => {
      if (event.key === 'Enter' || event.key === ' ') hold(false)
    })
  }

  const sliders = parameters.map(({ key, label, min, max, multiplier }) => {
    const row = document.createElement('div')
    row.className = 'parameter'
    const heading = document.createElement('div')
    heading.className = 'parameter-label'
    const name = document.createElement('label')
    name.htmlFor = `parameter-${key}`
    name.textContent = label
    const value = document.createElement('output')
    value.setAttribute('for', name.htmlFor)
    const slider = document.createElement('input')
    slider.id = name.htmlFor
    slider.type = 'range'
    slider.min = min
    slider.max = max
    slider.step = '0.01'

    function showValue(current) {
      value.value = multiplier ? `${current.toFixed(2)}×` : `${Math.round(current * 100)}%`
      slider.setAttribute('aria-valuetext', value.value)
    }

    function restore() {
      slider.value = defaults[key]
      showValue(slider.valueAsNumber)
    }

    slider.addEventListener('input', () => {
      const current = slider.valueAsNumber
      showValue(current)
      setAesthetic(key, current)
    })
    heading.append(name, value)
    row.append(heading, slider)
    controls.append(row)
    restore()
    return { restore }
  })

  toggle.addEventListener('click', () => setPanelOpen(panel.hidden))
  close.addEventListener('click', () => setPanelOpen(false, true))
  reset.addEventListener('click', () => {
    resetAesthetics()
    for (const slider of sliders) slider.restore()
  })

  for (const button of viewButtons) button.addEventListener('click', () => selectView(button.dataset.view))
  document.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]')) return
    if (event.key === 'Escape') {
      if (!panel.hidden) setPanelOpen(false, true)
      else if (courtyardViews.open) {
        courtyardViews.open = false
        courtyardViews.querySelector('summary').focus()
      }
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, textarea, select, [contenteditable]')) return
    const shortcut = viewButtons.find(button => event.key === button.getAttribute('aria-keyshortcuts'))
    if (shortcut) selectView(shortcut.dataset.view)
  })

  return {
    setActiveView: updateActiveView,
    setWalking: updateWalking,
    setReady() {
      stageStatus.hidden = true
      liveLight.dataset.ready = ''
    },
    setError(message) {
      stageStatus.textContent = message
      stageStatus.hidden = false
      delete liveLight.dataset.ready
      liveFps.textContent = '— FPS'
    },
    updatePerformance(metrics) {
      if (!metrics) {
        liveFps.textContent = '— FPS'
        diagnostics.textContent = '等待首个性能采样'
        return
      }

      const { fps, width, height, drawCalls, triangles, frameP95Ms, averageFrameMs, renderMs,
        frameJitterMs, geometries, textures, profile, idle } = metrics
      liveFps.textContent = `${fps.toFixed(1)} FPS`
      if (diagnostics.hidden) return
      diagnostics.textContent = [
        `${profile}${idle ? ' · 闲置' : ''}  ${fps.toFixed(1)} FPS  ${width} × ${height}`,
        `平均 ${averageFrameMs.toFixed(1)} ms  P95 ${frameP95Ms.toFixed(1)} ms  变化 ${frameJitterMs.toFixed(1)} ms`,
        `CPU 提交 ${renderMs.toFixed(1)} ms  ·  GPU 未测`,
        `${drawCalls} 次绘制  ${formatCount.format(triangles)} 个三角形`,
        `${geometries} 个几何资源  ${textures} 张纹理`,
      ].join('\n')
    },
  }
}
