import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const chromePath = process.env.COURTYARD_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = new URL(process.env.COURTYARD_URL || 'http://127.0.0.1:5186/');
url.searchParams.set('capture', '1');
const port = Number(process.env.COURTYARD_CDP_PORT || 9338);
const output = fileURLToPath(new URL('../captures/stage-4/', import.meta.url));
const temporaryDirectory = await realpath(tmpdir());
const profilePrefix = 'prayer-tree-stage-4-';
const profile = await mkdtemp(join(temporaryDirectory, profilePrefix));
const shotsOnly = process.argv.includes('--shots-only');
const presets = [
  ['forest', '01-forest-path'],
  ['reveal', '02-temple-reveal'],
  ['flowers', '03-flower-bank'],
  ['vista', '04-across-water'],
  ['threshold', '05-sunlit-courtyard'],
  ['mountains', '06-distant-peaks'],
  ['willow', '07-under-willow'],
];
const viewport = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
const frozenTime = 3.2;
const browser = spawn(chromePath, [
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  '--no-proxy-server',
  '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { windowsHide: true, stdio: 'ignore' });
let socket;
let browserError;
browser.on('error', (error) => { browserError = error; });

async function findTarget() {
  for (let attempt = 0; attempt < 65; attempt++) {
    if (browserError) throw browserError;
    if (browser.exitCode !== null) throw new Error(`Chrome exited with status ${browser.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Chrome has yet to bind its debugging port.
    }
    await delay(100);
  }
  throw new Error('Chrome DevTools did not open a page.');
}

const distance = (a, b) => Math.hypot(...a.map((axis, index) => axis - b[index]));

try {
  await mkdir(output, { recursive: true });
  socket = new WebSocket(await findTarget());
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let serial = 0;
  const pending = new Map();
  const runtimeErrors = [];
  socket.addEventListener('message', ({ data }) => {
    const event = JSON.parse(data);
    if (event.method === 'Runtime.exceptionThrown') {
      const detail = event.params.exceptionDetails;
      runtimeErrors.push(detail.exception?.description || detail.text);
    }
    if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') {
      runtimeErrors.push(event.params.args.map((arg) => arg.value || arg.description).join('\n'));
    }
    const request = pending.get(event.id);
    if (!request) return;
    pending.delete(event.id);
    if (event.error) request.reject(new Error(event.error.message));
    else request.resolve(event.result);
  });

  function call(method, params = {}) {
    const id = ++serial;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout: ${method}`));
      }, 15_000);
      pending.set(id, {
        resolve(value) { clearTimeout(timer); resolve(value); },
        reject(error) { clearTimeout(timer); reject(error); },
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }

  const stats = () => evaluate('window.courtyardDiagnostics?.() || null');
  async function waitFor(check, failure, timeout = 15_000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const result = await check();
      if (runtimeErrors.length) throw new Error(runtimeErrors.join('\n'));
      if (result) return result;
      await delay(70);
    }
    throw new Error(failure);
  }

  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function select(view) {
    const before = (await stats()).totalFrames;
    await click(`[data-view="${view}"]`);
    return waitFor(async () => {
      const now = await stats();
      return now.view === view && now.totalFrames >= before + 2 ? now : null;
    }, `View ${view} was not rendered.`);
  }

  async function setTime(seconds) {
    const before = (await stats()).totalFrames;
    await evaluate(`window.courtyardCapture.setTime(${seconds === null ? 'null' : seconds})`);
    return waitFor(async () => {
      const now = await stats();
      return now.totalFrames >= before + 2 && (seconds === null || Math.abs(now.windTime - seconds) < 1e-5)
        ? now
        : null;
    }, `Wind time did not update to ${seconds}.`);
  }

  async function capture(name, clip) {
    const { data } = await call('Page.captureScreenshot', {
      format: 'png', ...(clip && { clip }), captureBeyondViewport: false,
    });
    const bytes = Buffer.from(data, 'base64');
    if (name) await writeFile(join(output, `${name}.png`), bytes);
    return { file: name && `${name}.png`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }

  async function mouseDrag(pointer, offsetAt, steps, interval) {
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...pointer });
    let last = pointer;
    try {
      const start = performance.now();
      for (let index = 1; index <= steps; index++) {
        const [x, y] = offsetAt(index);
        last = { x: pointer.x + x, y: pointer.y + y };
        await call('Input.dispatchMouseEvent', { type: 'mouseMoved', buttons: 1, ...last });
        await delay(Math.max(0, start + index * interval - performance.now()));
      }
    } finally {
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, ...last });
    }
  }

  async function holdForward(duration) {
    const event = { key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 };
    await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
    try {
      await delay(duration);
    } finally {
      await call('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    }
  }

  async function startWalking() {
    await click('#walk-toggle');
    return waitFor(async () => {
      const now = await stats();
      return now.walking ? now : null;
    }, 'Walking mode did not activate.');
  }

  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', viewport);
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await call('Page.navigate', { url: url.href });
  const initial = await waitFor(async () => {
    const report = await stats();
    return report?.performance ? report : null;
  }, 'No WebGL frames reported.');
  await delay(920);
  const browserAgent = await evaluate('navigator.userAgent');
  const canvas = await evaluate(`(() => {
    const { x, y, width, height } = document.querySelector('canvas').getBoundingClientRect();
    const rect = (fx, fy, fw, fh) => ({ x: Math.ceil(x + width * fx), y: Math.ceil(y + height * fy),
      width: Math.floor(width * fw), height: Math.floor(height * fh), scale: 1 });
    return { pointer: { x: (x + width * .52) | 0, y: (y + height * .54) | 0 },
      trim: rect(.004, .006, .983, .982), water: rect(.32, .64, .34, .16) };
  })()`);

  await setTime(frozenTime);
  const views = [];
  for (const [view, name] of presets) {
    const frame = await select(view);
    const screenshot = await capture(name);
    views.push({ view, screenshot: screenshot.file, position: frame.camera.position,
      direction: frame.camera.direction, tree: frame.tree });
  }

  await select('vista');
  const waterAtStart = await capture(null, canvas.water);
  await setTime(frozenTime + 2.35);
  const waterLater = await capture(null, canvas.water);
  await setTime(frozenTime);
  const waterRestored = await capture(null, canvas.water);

  const beforeOrbit = await select('entrance');
  const originalCanvas = await capture(null, canvas.trim);
  await mouseDrag(canvas.pointer, (step) => [step * 5, step], 8, 23);
  await delay(560);
  const rotated = await stats();
  const afterOrbit = await select('entrance');
  const restoredCanvas = await capture(null, canvas.trim);

  await select('forest');
  const beforeWalk = await startWalking();
  await holdForward(840);
  const afterWalk = await stats();
  const beforeWalkLook = afterWalk.camera.direction;
  await mouseDrag(canvas.pointer, (step) => [step * 9, step * -2], 6, 24);
  const afterWalkLook = (await stats()).camera.direction;
  const afterWalkReset = await select('threshold');
  const beforeGate = await startWalking();
  await holdForward(1240);
  const afterGate = await stats();
  const gateCrossed = beforeGate.camera.position[2] > 13.6 && afterGate.camera.position[2] < 13.6;
  await select('flowers');

  const panelBehavior = await evaluate(`(() => {
    const toggle = document.querySelector('#parameters-toggle');
    const panel = document.querySelector('#parameters-panel');
    toggle.click();
    const opened = !panel.hidden && toggle.getAttribute('aria-expanded') === 'true';
    const slider = document.querySelector('#parameter-brushSize');
    slider.value = 1.4;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    const adjusted = document.querySelector('output[for=parameter-brushSize]').value === '1.40×';
    document.querySelector('#parameters-reset').click();
    const reset = slider.value === '1';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return opened && adjusted && reset && panel.hidden && document.activeElement === toggle;
  })()`);
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: '3', bubbles: true }))");
  const keyboardView = (await stats()).view;
  await evaluate("document.querySelector('#courtyard-views summary').click()");
  const menuOpened = await evaluate("document.querySelector('#courtyard-views').open");
  const retainedView = (await select('tea')).view;
  const courtyardMenu = menuOpened && retainedView === 'tea' &&
    await evaluate("!document.querySelector('#courtyard-views').open");
  const probedRoutes = await evaluate('window.courtyardCapture.probePaths?.() ?? null');
  await select('forest');
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await setTime(null);

  async function measure(target, scenario, sample) {
    await click(`[data-frame-rate="${target}"]`);
    await delay(800);
    const before = await stats();
    const start = performance.now();
    await sample();
    const after = await stats();
    const sampleSeconds = (performance.now() - start) / 1000;
    return {
      target, scenario,
      meanFps: (after.totalFrames - before.totalFrames) / sampleSeconds,
      sampleSeconds,
      lastWindow: after.performance,
      cameraMovement: distance(before.camera.position, after.camera.position),
      windProgress: after.windTime - before.windTime,
      resolutionScale: after.world?.resolution,
      reflectionPasses: (after.world?.water?.reflectionPasses ?? 0) - (before.world?.water?.reflectionPasses ?? 0),
    };
  }

  const performanceModes = [];
  if (!shotsOnly) {
    performanceModes.push(await measure(60, 'forest', () => delay(4200)));
    performanceModes.push(await measure(30, 'forest', () => delay(4200)));
    await startWalking();
    performanceModes.push(await measure(60, 'forest-walking', () => holdForward(3300)));
    await click('#walk-toggle');
    await select('vista');
    performanceModes.push(await measure(60, 'water-vista', () => delay(4200)));
    await select('entrance');
    performanceModes.push(await measure(60, 'courtyard-entrance', () => delay(4200)));
  }
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await select('forest');
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  let backgroundPause = null;
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  await call('Target.activateTarget', { targetId });
  for (let index = 0; index < 9; index++) {
    await delay(100);
    const hidden = await stats();
    if (hidden.visible) continue;
    await delay(450);
    const after = await stats();
    backgroundPause = hidden.totalFrames === after.totalFrames && hidden.windTime === after.windTime;
    break;
  }
  await call('Target.closeTarget', { targetId });
  await call('Page.bringToFront');
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await delay(280);
  const mobileLayout = await evaluate(`(() => {
    const toggle = document.querySelector('#parameters-toggle');
    toggle.click();
    const panel = document.querySelector('#parameters-panel').getBoundingClientRect();
    const bounds = document.querySelector('canvas').getBoundingClientRect();
    const viewButtons = Array.from(document.querySelectorAll('.views > button[data-view]'));
    const courtyard = document.querySelector('#courtyard-views');
    courtyard.open = true;
    const menu = courtyard.querySelector('.courtyard-view-list').getBoundingClientRect();
    const result = {
      width: innerWidth, height: innerHeight, canvas: [bounds.width, bounds.height],
      panelFits: panel.left >= 0 && panel.right <= innerWidth && panel.bottom <= innerHeight,
      noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
      courtyardMenuFits: menu.left >= 0 && menu.right <= innerWidth && menu.top >= 0 && menu.height > 30,
      allViewsFit: viewButtons.length === ${presets.length} && viewButtons.every(button => {
        const rect = button.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.width >= 36;
      }),
    };
    courtyard.open = false;
    toggle.click();
    return result;
  })()`);

  const touchStart = await startWalking();
  const touchPad = await evaluate(`(() => {
    const { x,y,width,height } = document.querySelector('[data-walk-direction="forward"]').getBoundingClientRect();
    return width > 0 && height > 0 ? { x: Math.round(x + width / 2), y: Math.round(y + height / 2) } : null;
  })()`);
  if (touchPad) {
    await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPad] });
    await delay(630);
    await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const touchEnd = await stats();
  await click('#walk-toggle');
  const mobileWalking = touchPad !== null && distance(touchStart.camera.position, touchEnd.camera.position) > 0.5;

  const previous = JSON.parse(await readFile(new URL('../captures/stage-3/measurements.json', import.meta.url), 'utf-8'));
  const report = {
    browserAgent, webgl: initial.webgl, adapter: initial.adapter,
    viewport: [viewport.width, viewport.height], drawingBuffer: initial.viewport,
    referenceStage3: { browserAgent: previous.browserAgent, adapter: previous.adapter,
      drawingBuffer: previous.drawingBuffer, performanceModes: previous.performanceModes },
    views, architecture: initial.architecture, world: initial.world, probedRoutes,
    waterViewCropChangesWithTime: waterAtStart.sha256 !== waterLater.sha256,
    waterViewCropRestoresAtFixedTime: waterAtStart.sha256 === waterRestored.sha256,
    orbit: {
      movement: distance(beforeOrbit.camera.position, rotated.camera.position),
      restoredPosition: distance(beforeOrbit.camera.position, afterOrbit.camera.position),
      identicalFrozenCanvasAfterOrbit: originalCanvas.sha256 === restoredCanvas.sha256,
    },
    walking: {
      before: beforeWalk.camera.position,
      after: afterWalk.camera.position,
      keyboardDistance: distance(beforeWalk.camera.position, afterWalk.camera.position),
      dragLookChange: distance(beforeWalkLook, afterWalkLook),
      presetExitedWalk: afterWalkReset.walking === false && afterWalkReset.view === 'threshold',
      gateCrossed,
      mobileWalking,
    },
    panelBehavior, keyboardView, courtyardMenu, backgroundPause, mobileLayout, performanceModes, runtimeErrors,
  };
  if (!shotsOnly) await writeFile(join(output, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (report.orbit.movement < 0.3 || report.orbit.restoredPosition > 1e-5 ||
    !report.orbit.identicalFrozenCanvasAfterOrbit ||
    report.walking.keyboardDistance < 0.7 || report.walking.dragLookChange < 0.08 ||
    !report.walking.presetExitedWalk || !gateCrossed || !mobileWalking ||
    performanceModes.some((sample) => sample.windProgress <= 0.5 || (sample.scenario === 'forest-walking' && sample.cameraMovement < 2)) ||
    runtimeErrors.length || !panelBehavior || keyboardView !== 'flowers' || !courtyardMenu ||
    !report.waterViewCropChangesWithTime || !report.waterViewCropRestoresAtFixedTime ||
    probedRoutes?.passed !== true || !probedRoutes.waterBlocked || backgroundPause === false ||
    !mobileLayout.panelFits || !mobileLayout.noHorizontalOverflow || !mobileLayout.allViewsFit || !mobileLayout.courtyardMenuFits) {
    throw new Error('One or more stage-4 checks failed. See the report above.');
  }
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
  await delay(250);
  const resolvedProfile = await realpath(profile).catch(() => null);
  if (resolvedProfile && dirname(resolvedProfile) === temporaryDirectory && basename(resolvedProfile).startsWith(profilePrefix)) {
    await rm(resolvedProfile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
}
