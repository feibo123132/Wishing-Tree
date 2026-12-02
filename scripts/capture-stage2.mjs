import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const chromePath = process.env.COURTYARD_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = new URL(process.env.COURTYARD_URL || 'http://127.0.0.1:5186/');
url.searchParams.set('capture', '1');
const port = Number(process.env.COURTYARD_CDP_PORT || 9338);
const output = fileURLToPath(new URL('../captures/stage-2/', import.meta.url));
const temporaryDirectory = await realpath(tmpdir());
const profilePrefix = 'prayer-tree-stage-2-';
const profile = await mkdtemp(join(temporaryDirectory, profilePrefix));
const shotsOnly = process.argv.includes('--shots-only');
const presets = [
  ['courtyard', '01-front'],
  ['angle', '02-angle'],
  ['roots', '03-roots'],
  ['ornaments', '04-offerings'],
  ['canopy', '05-look-up'],
  ['wall', '06-wall'],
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

  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', viewport);
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await call('Page.navigate', { url: url.href });
  const initial = await waitFor(async () => {
    const report = await stats();
    return report?.performance ? report : null;
  }, 'No WebGL frames reported.');
  const browserAgent = await evaluate('navigator.userAgent');
  const canvas = await evaluate(`(() => {
    const { x, y, width, height } = document.querySelector('canvas').getBoundingClientRect();
    const rect = (fx, fy, fw, fh) => ({ x: Math.ceil(x + width * fx), y: Math.ceil(y + height * fy),
      width: Math.floor(width * fw), height: Math.floor(height * fh), scale: 1 });
    return { pointer: { x: (x + width * .52) | 0, y: (y + height * .54) | 0 },
      trim: rect(.004, .006, .983, .982), offering: rect(.34, .24, .32, .53) };
  })()`);

  await setTime(frozenTime);
  const views = [];
  for (const [view, name] of presets) {
    const frame = await select(view);
    const screenshot = await capture(name);
    views.push({ view, screenshot: screenshot.file, position: frame.camera.position,
      direction: frame.camera.direction, tree: frame.tree });
  }

  await select('ornaments');
  const windAtFirst = await setTime(frozenTime);
  const offeringFirst = await capture(null, canvas.offering);
  const windAtSecond = await setTime(9.1);
  await capture('08-wind-later');
  const offeringSecond = await capture(null, canvas.offering);
  await setTime(frozenTime);
  const offeringRestored = await capture(null, canvas.offering);

  const beforeOrbit = await select('courtyard');
  const originalCanvas = await capture(null, canvas.trim);
  await mouseDrag(canvas.pointer, (step) => [step * 12, step], 8, 23);
  await delay(560);
  const rotated = await stats();
  await capture('07-orbit');
  const afterOrbit = await select('courtyard');
  const restoredCanvas = await capture(null, canvas.trim);

  await mouseDrag(canvas.pointer, (step) => [step * 51, 0], 12, 22);
  const rear = await waitFor(async () => {
    const now = await stats();
    return now.camera.position[2] < -3.68 && now.wallVisible === false ? now : null;
  }, 'Rear orbit did not reveal the tree behind the wall.', 3500);
  await delay(480);
  await capture('09-rear');
  const frontAfterRear = await select('courtyard');

  const near = await select('canopy');
  const regular = await select('courtyard');
  for (let index = 0; index < 6; index++) {
    await call('Input.dispatchMouseEvent', {
      type: 'mouseWheel', ...canvas.pointer, deltaX: 0, deltaY: 480,
    });
    await delay(75);
  }
  const far = await stats();
  await select('courtyard');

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
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true }))");
  const keyboardView = (await stats()).view;
  await select('courtyard');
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
    };
  }

  const performanceModes = [];
  if (!shotsOnly) {
    performanceModes.push(await measure(60, 'front', () => delay(4800)));
    performanceModes.push(await measure(30, 'front', () => delay(4800)));
    performanceModes.push(await measure(60, 'orbit', () => mouseDrag(canvas.pointer,
      (step) => [step * 2, Math.sin(step / 11) * 11], 58, 55)));
  }
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await select('courtyard');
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
  await delay(250);
  const mobileLayout = await evaluate(`(() => {
    const toggle = document.querySelector('#parameters-toggle');
    toggle.click();
    const panel = document.querySelector('#parameters-panel').getBoundingClientRect();
    const bounds = document.querySelector('canvas').getBoundingClientRect();
    const viewButtons = Array.from(document.querySelectorAll('[data-view]'));
    const result = {
      width: innerWidth, height: innerHeight, canvas: [bounds.width, bounds.height],
      panelFits: panel.left >= 0 && panel.right <= innerWidth && panel.bottom <= innerHeight,
      noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
      allSixViewsFit: viewButtons.length === 6 && viewButtons.every(button => {
        const rect = button.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.width >= 36;
      }),
    };
    toggle.click();
    return result;
  })()`);

  const sharedTieMotion = distance(windAtFirst.offerings.hero.animatedTie, windAtSecond.offerings.hero.animatedTie);
  const bindingsVerified = windAtFirst.offerings.reserved > 0 && ['ribbon', 'plaque', 'paper', 'bell', 'knot']
    .every((kind) => windAtFirst.offerings.kinds[kind] > 0) && sharedTieMotion > 0.0001 && sharedTieMotion < 0.35;
  const lodVerified = near.tree.level === 'near' && far.tree.level === 'far' &&
    near.tree.triangleCount >= regular.tree.triangleCount && regular.tree.triangleCount > far.tree.triangleCount;
  const report = {
    browserAgent, webgl: initial.webgl, adapter: initial.adapter,
    viewport: [viewport.width, viewport.height], drawingBuffer: initial.viewport,
    views,
    orbit: {
      movement: distance(beforeOrbit.camera.position, rotated.camera.position),
      restoredPosition: distance(beforeOrbit.camera.position, afterOrbit.camera.position),
      identicalFrozenCanvasAfterOrbit: originalCanvas.sha256 === restoredCanvas.sha256,
      rearCameraZ: rear.camera.position[2],
      wallHiddenFromRear: rear.wallVisible === false,
      wallRestoredFromFront: frontAfterRear.wallVisible === true,
    },
    wind: {
      times: [windAtFirst.windTime, windAtSecond.windTime],
      changesOfferingArea: offeringFirst.sha256 !== offeringSecond.sha256,
      offeringAreaMatchesAfterReset: offeringFirst.sha256 === offeringRestored.sha256,
      sharedTieMotion, bindingsVerified,
      samples: [windAtFirst.offerings, windAtSecond.offerings],
      fallingLeaves: windAtFirst.fallingLeaves,
    },
    lod: { near: near.tree, front: regular.tree, far: far.tree, verified: lodVerified,
      farCameraMovement: distance(regular.camera.position, far.camera.position) },
    panelBehavior, keyboardView, backgroundPause, mobileLayout, performanceModes, runtimeErrors,
  };
  if (!shotsOnly) await writeFile(join(output, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (report.orbit.movement < 0.3 || report.orbit.restoredPosition > 1e-5 ||
    !report.orbit.wallRestoredFromFront ||
    !report.orbit.identicalFrozenCanvasAfterOrbit || !report.wind.changesOfferingArea ||
    !report.wind.offeringAreaMatchesAfterReset || !bindingsVerified || !lodVerified ||
    report.lod.farCameraMovement < 10 || performanceModes.some((sample) => sample.windProgress <= 0.5) ||
    runtimeErrors.length || !panelBehavior || keyboardView !== 'canopy' || backgroundPause === false ||
    !mobileLayout.panelFits || !mobileLayout.noHorizontalOverflow || !mobileLayout.allSixViewsFit) {
    throw new Error('One or more stage-2 checks failed. See the report above.');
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
