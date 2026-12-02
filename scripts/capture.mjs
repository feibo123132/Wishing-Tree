import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const chromePath = process.env.COURTYARD_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = process.env.COURTYARD_URL || 'http://127.0.0.1:5186/';
const output = fileURLToPath(new URL('../captures/', import.meta.url));
const port = 9338;
const temporaryDirectory = await realpath(tmpdir());
const profilePrefix = 'prayer-tree-capture-';
const profile = await mkdtemp(join(temporaryDirectory, profilePrefix));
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

  async function call(method, params = {}) {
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
  async function waitFor(check, failure, timeout = 18000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const result = await check();
      if (runtimeErrors.length) throw new Error(runtimeErrors.join('\n'));
      if (result) return result;
      await delay(110);
    }
    throw new Error(failure);
  }

  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const select = (view) => click(`[data-view="${view}"]`);
  async function capture(name) {
    const { data } = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const bytes = Buffer.from(data, 'base64');
    await writeFile(join(output, `${name}.png`), bytes);
    return bytes;
  }

  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await call('Page.navigate', { url });
  const initial = await waitFor(async () => {
    const report = await stats();
    return report?.performance ? report : null;
  }, 'No WebGL frames reported.');
  const browserAgent = await evaluate('navigator.userAgent');
  const initialShot = await capture('01-courtyard');
  for (const [view, name] of [['canopy', '02-canopy'], ['wall', '03-wall'], ['brush', '04-brush']]) {
    await select(view);
    await delay(430);
    await capture(name);
  }

  await select('courtyard');
  await delay(300);
  const position = (await stats()).camera.position;
  const canvas = await evaluate(`(() => {
    const { x, y, width, height } = document.querySelector('canvas').getBoundingClientRect();
    const pointer = { x: (x + width * 0.58) | 0, y: (y + height * 0.54) | 0 };
    const trim = { x: Math.ceil(x) + 3, y: Math.ceil(y) + 3, width: Math.floor(width) - 6, height: Math.floor(height) - 6, scale: 1 };
    return { pointer, trim };
  })()`);
  const canvasImage = async () => (await call('Page.captureScreenshot', {
    format: 'png', clip: canvas.trim, captureBeyondViewport: false,
  })).data;
  const originalCanvas = await canvasImage();
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...canvas.pointer });
  for (let step = 1; step <= 8; step++) {
    await call('Input.dispatchMouseEvent', {
      type: 'mouseMoved', buttons: 1, x: canvas.pointer.x + step * 11, y: canvas.pointer.y + step * 2,
    });
    await delay(24);
  }
  await call('Input.dispatchMouseEvent', {
    type: 'mouseReleased', button: 'left', buttons: 0, x: canvas.pointer.x + 88, y: canvas.pointer.y + 16,
  });
  await delay(450);
  const rotated = await stats();
  await capture('05-orbit');
  await select('courtyard');
  await waitFor(async () => {
    const current = (await stats()).camera.position;
    const displacement = Math.hypot(...current.map((axis, i) => axis - position[i]));
    return displacement < 1e-5;
  }, 'The orbit camera did not return to its preset.');
  await delay(200);
  const identicalCanvasAfterOrbit = originalCanvas === await canvasImage();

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

  async function measure(rate) {
    await click(`[data-frame-rate="${rate}"]`);
    await delay(750);
    const before = await stats();
    const start = performance.now();
    await delay(4800);
    const after = await stats();
    return {
      target: rate,
      meanFps: (after.totalFrames - before.totalFrames) * 1000 / (performance.now() - start),
      sampleSeconds: (performance.now() - start) / 1000,
      lastWindow: after.performance,
    };
  }

  const performanceModes = [];
  if (!process.argv.includes('--shots-only')) {
    performanceModes.push(await measure(60), await measure(30));
  }
  let backgroundPause = null;
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  await call('Target.activateTarget', { targetId });
  for (let attempt = 0; attempt < 8; attempt++) {
    await delay(100);
    const hidden = await stats();
    if (hidden.visible) continue;
    await delay(500);
    backgroundPause = hidden.totalFrames === (await stats()).totalFrames;
    break;
  }
  await call('Target.closeTarget', { targetId });
  await call('Page.bringToFront');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await delay(450);
  const mobileLayout = await evaluate(`(() => {
    const toggle = document.querySelector('#parameters-toggle');
    toggle.click();
    const panel = document.querySelector('#parameters-panel').getBoundingClientRect();
    const bounds = document.querySelector('canvas').getBoundingClientRect();
    const noHorizontalOverflow = document.documentElement.scrollWidth <= innerWidth;
    const result = { width: innerWidth, height: innerHeight, canvas: [bounds.width, bounds.height],
      panelFits: panel.left >= 0 && panel.right <= innerWidth && panel.bottom <= innerHeight,
      noHorizontalOverflow };
    toggle.click();
    return result;
  })()`);
  const report = {
    browserAgent,
    webgl: initial.webgl,
    adapter: initial.adapter,
    viewport: [1440, 900],
    firstScreenshotBytes: initialShot.length,
    orbitDisplacement: Math.hypot(...rotated.camera.position.map((axis, i) => axis - position[i])),
    identicalCanvasAfterOrbit,
    panelBehavior,
    backgroundPause,
    mobileLayout,
    performanceModes,
    runtimeErrors,
  };
  if (report.orbitDisplacement < 0.3 || runtimeErrors.length || !panelBehavior || !mobileLayout.panelFits || !mobileLayout.noHorizontalOverflow) {
    throw new Error(JSON.stringify(report, null, 2));
  }
  await writeFile(join(output, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
  await delay(250);
  const resolvedProfile = await realpath(profile).catch(() => null);
  if (resolvedProfile && dirname(resolvedProfile) === temporaryDirectory && basename(resolvedProfile).startsWith(profilePrefix)) {
    await rm(resolvedProfile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
}
