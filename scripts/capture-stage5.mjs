import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const chromePath = process.env.COURTYARD_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = new URL(process.env.COURTYARD_URL || 'http://127.0.0.1:5186/');
url.searchParams.set('capture', '1');
if (!url.searchParams.has('tree')) url.searchParams.set('tree', '2');
const port = Number(process.env.COURTYARD_CDP_PORT || 9339);
const output = fileURLToPath(new URL('../captures/stage-5/', import.meta.url));
const temporaryDirectory = await realpath(tmpdir());
const profilePrefix = 'prayer-tree-stage-5-';
const profile = await mkdtemp(join(temporaryDirectory, profilePrefix));
const viewport = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
const soakSeconds = process.argv.includes('--soak') ? 120 : 27;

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

  async function startWalking() {
    await click('#walk-toggle');
    return waitFor(async () => {
      const now = await stats();
      return now.walking ? now : null;
    }, 'Walking mode did not activate.');
  }

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  async function trustedClick(selector) {
    const position = await evaluate(`(() => {
      const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    })()`);
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...position });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...position });
  }

  async function key(type, letter, code, vk, modifiers = 0) {
    await call('Input.dispatchKeyEvent', { type, key: letter, code, windowsVirtualKeyCode: vk, modifiers });
  }

  async function quality(mode) {
    await click('[data-quality="' + mode + '"]');
    await delay(1700);
    return stats();
  }

  async function measure(scenario, run) {
    const before = await stats();
    const start = performance.now();
    await run();
    const after = await stats();
    const seconds = (performance.now() - start) / 1000;
    return { scenario, quality: after.quality, meanFps: (after.totalFrames - before.totalFrames) / seconds,
      seconds, lastWindow: after.performance, cameraMovement: distance(before.camera.position, after.camera.position),
      reflectionPasses: after.world.water.reflectionPasses - before.world.water.reflectionPasses,
      reflectionSize: after.world.water.reflectionSize, particles: [after.fallingLeaves, after.world.grove.petals] };
  }

  async function ready() {
    return waitFor(async () => {
      const report = await stats();
      return report?.performance ? report : null;
    }, 'No WebGL frames reported.');
  }

  async function saveView(view, name) {
    await select(view);
    await delay(900);
    return capture(name);
  }

  await call('Page.enable');
  await call('Runtime.enable');
  await call('Performance.enable');
  await call('Emulation.setDeviceMetricsOverride', viewport);
  await call('Page.navigate', { url: url.href });
  const initial = await ready();
  const browserAgent = await evaluate('navigator.userAgent');
  await delay(5300);
  const auto = await stats();
  const captures = [];
  const measurements = [];
  for (const mode of ['eco', 'balanced', 'high']) {
    const report = await quality(mode);
    assert(report.quality.active === mode, 'Unexpected quality: ' + mode);
    measurements.push(await measure('forest-still', () => delay(3500)));
  }
  await quality('balanced');
  await setTime(3.2);
  captures.push(await saveView('forest', '01-forest'));
  captures.push(await saveView('reveal', '02-temple-reveal'));
  captures.push(await saveView('vista', '03-lake'));
  captures.push(await saveView('sunwall', '04-courtyard-light'));
  captures.push(await saveView('canopy', '05-canopy'));
  await select('vista');
  await delay(900);
  const waterAtTime = await capture();
  await setTime(5.6);
  const waterLater = await capture();
  await setTime(3.2);
  const waterBack = await capture();
  assert(waterAtTime.sha256 !== waterLater.sha256 && waterAtTime.sha256 === waterBack.sha256, 'Frozen water repeatability failed.');
  const cropped = await evaluate(`(() => { const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: r.x + 5, y: r.y + 5, width: r.width - 10, height: r.height - 10, scale: 1 }; })()`);
  await select('canopy');
  await delay(860);
  const beforeOrbit = await stats();
  const startOrbit = await capture(null, cropped);
  await mouseDrag({ x: 775, y: 429 }, (index) => [index * 8, index * -2], 9, 20);
  await delay(520);
  const afterOrbit = await stats();
  await select('canopy');
  await delay(860);
  const restoredOrbit = await capture(null, cropped);
  assert(distance(beforeOrbit.camera.position, afterOrbit.camera.position) > .5 &&
    startOrbit.sha256 === restoredOrbit.sha256, 'Orbit or stable brush check failed.');
  await setTime(null);
  await select('vista');
  await delay(820);
  measurements.push(await measure('lake-still', () => delay(3600)));
  await select('canopy');
  await delay(840);
  measurements.push(await measure('canopy-still', () => delay(3600)));

  await click('#experience-open');
  await delay(240);
  await trustedClick('#audio-toggle');
  await waitFor(async () => (await stats()).sound.context === 'running', 'Audio did not unlock.');
  await trustedClick('#fullscreen-toggle');
  const fullscreen = await waitFor(() => evaluate(`document.fullscreenElement ?
    { entered: true } : (!document.querySelector('#settings-status').hidden
      ? { entered: false, browserSupported: document.fullscreenEnabled, message: document.querySelector('#settings-status').textContent } : null)`),
    'Fullscreen button did not produce a result.', 4500);
  if (fullscreen.entered) {
    await trustedClick('#fullscreen-toggle');
    await waitFor(() => evaluate('!document.fullscreenElement'), 'Fullscreen did not close.');
  }
  await trustedClick('#performance-toggle');
  await click('#experience-dialog [data-close]');
  await waitFor(() => evaluate('document.querySelector("#diagnostics").textContent.includes("GPU 未测")'), 'Performance panel did not update.');
  await click('#experience-open');
  await click('#performance-toggle');
  await click('#experience-dialog [data-close]');

  await select('forest');
  await delay(810);
  const forestStart = await startWalking();
  await trustedClick('#scene-canvas');
  await delay(130);
  const pointerLock = await evaluate('document.pointerLockElement === document.querySelector("canvas")');
  const lookBefore = (await stats()).camera.direction;
  if (pointerLock) {
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 774, y: 454 });
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 818, y: 438 });
    await delay(250);
    await key('rawKeyDown', 'Escape', 'Escape', 27);
    await key('keyUp', 'Escape', 'Escape', 27);
    if (await evaluate('Boolean(document.pointerLockElement)')) {
      // The headless DevTools key path may omit browser-level shortcuts.
      await evaluate('document.exitPointerLock()');
    }
  } else await mouseDrag({ x: 755, y: 446 }, (index) => [index * 9, 0], 6, 20);
  await delay(360);
  const lookChange = distance(lookBefore, (await stats()).camera.direction);
  assert(lookChange > .03, 'Mouse look did not change camera direction.');

  const path = [[8.2,46.1],[5.6,42.7],[7.2,38.6],[4.4,34.7],[4.65,29.9],[2.8,24],[3.6,19.4],
    [3.6,16.8],[3.6,12],[3.3,8.8],[2.3,5.5],[.5,3.8]];
  const walked = [];
  measurements.push(await measure('forest-to-tree-walking', async () => {
    await key('rawKeyDown', 'Shift', 'ShiftLeft', 16, 8);
    try {
      for (const [x, z] of path) {
        await evaluate(`window.courtyardCapture.faceTrail(${x},${z})`);
        await delay(140);
        await key('rawKeyDown', 'w', 'KeyW', 87, 8);
        const at = await waitFor(async () => {
          const now = await stats();
          const [px, , pz] = now.camera.position;
          return Math.hypot(px - x, pz - z) < .62 ? now : null;
        }, `Failed to walk to ${x},${z}`, 6500);
        await key('keyUp', 'w', 'KeyW', 87, 8);
        walked.push(at.camera.position);
      }
    } finally {
      await key('keyUp', 'w', 'KeyW', 87, 8);
      await key('keyUp', 'Shift', 'ShiftLeft', 16);
    }
  }));
  const treeArrival = await stats();
  assert(treeArrival.wishes.nearby, 'Wish prompt did not show after walking from the trailhead.');
  assert(treeArrival.sound.counts.steps > 8, 'Moving did not trigger footsteps.');
  const routes = await evaluate('window.courtyardCapture.probePaths()');
  assert(routes.passed && routes.waterBlocked, 'World route probe did not pass.');
  const colliders = await evaluate(`[window.courtyardCapture.probeCollision(.48,3.8,-3.35,-3.13),
    window.courtyardCapture.probeCollision(7,12.3,0,4)]`);
  assert(Math.hypot(colliders[0].x + 2.87, colliders[0].z - .67) > .52 && colliders[1].z < 14.3, 'Tree or courtyard wall collision did not stop walking.');

  const nearCopy = await evaluate('document.querySelector("#wish-near p").textContent');
  assert(nearCopy === '在这里，留下一个愿望吧。', 'Unexpected wish prompt.');
  await key('rawKeyDown', 'e', 'KeyE', 69);
  await key('keyUp', 'e', 'KeyE', 69);
  assert(await evaluate('document.querySelector("#wish-dialog").open'), 'E did not open the wish modal.');
  await click('[data-style="cedar"]');
  await call('Input.insertText', { text: '山风常在，所念的人皆平安。' });
  await click('#wish-form button[type=submit]');
  await delay(250);
  captures.push(await capture('06-wish-review'));
  await click('#wish-back-text');
  await key('rawKeyDown', 'a', 'KeyA', 65, 2);
  await key('keyUp', 'a', 'KeyA', 65, 2);
  await call('Input.insertText', { text: '山风常在，所念的人皆平安。<svg onload=alert(1)>' });
  await click('#wish-form button[type=submit]');
  assert(await evaluate('document.querySelector("#wish-review-text").textContent.includes("<svg") && !document.querySelector("#wish-review-text svg")'), 'Wish input was not treated as plain text.');
  let startedHanging = false;
  measurements.push(await measure('hang-wish', async () => {
    await click('#wish-confirm');
    const during = await stats();
    startedHanging = during.wishes.hanging && during.offerings.hangProgress < 1;
    await waitFor(async () => {
      const value = await stats();
      return value.wishes.count === 1 && !value.wishes.hanging && value.offerings.hangProgress === 1;
    }, 'Hanging animation did not finish.');
  }));
  const hung = await stats();
  const mount = hung.offerings.playerPlaques[0];
  assert(startedHanging && mount?.contourFitted && hung.sound.counts.wishes === 1, 'Plaque animation, mount or chime missing.');
  const keyName = `impressionist-courtyard:wishes:v1:tree-${initial.treeVersion}`;
  const readWish = () => evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(keyName)}) ?? '[]')[0]`);
  const record = await readWish();
  assert(record.mountId === mount.mountId && record.position.length === 3 && record.direction.length === 3 &&
    record.text.includes('<svg') && Number.isFinite(Date.parse(record.createdAt)), 'Incomplete saved record.');

  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  await call('Target.activateTarget', { targetId });
  const hidden = await waitFor(async () => {
    const value = await stats();
    return !value.visible && value.sound.context === 'suspended' ? value : null;
  }, 'Background did not suspend audio and visibility.');
  const hiddenSample = await measure('background', () => delay(1500));
  const stillHidden = await stats();
  assert(hidden.totalFrames === stillHidden.totalFrames && hidden.windTime === stillHidden.windTime, 'Background continued rendering.');
  measurements.push(hiddenSample);
  await call('Target.closeTarget', { targetId });
  await call('Page.bringToFront');
  await waitFor(async () => {
    const value = await stats();
    return value.visible && value.totalFrames > hidden.totalFrames && value.sound.context === 'running';
  }, 'Foreground did not resume animation and audio.');

  await call('Page.reload');
  await waitFor(async () => {
    const value = await stats();
    return value?.wishes.count === 1 && value.offerings.playerPlaques[0]?.id === record.id && value.performance;
  }, 'Saved plaque did not restore after reload.');
  const restored = await readWish();
  assert(JSON.stringify(record) === JSON.stringify(restored), 'Saved wish changed after reload.');
  await click('#journal-open');
  const escapedAfterReload = await evaluate('document.querySelector("#wish-list").textContent.includes("<svg") && !document.querySelector("#wish-list svg")');
  const clickJournalAction = (label) => evaluate(`Array.from(document.querySelectorAll("#wish-list button")).find(b => b.textContent === ${JSON.stringify(label)}).click()`);
  await clickJournalAction('编辑');
  await click('[data-style="cinnabar"]');
  await key('rawKeyDown', 'a', 'KeyA', 65, 2);
  await key('keyUp', 'a', 'KeyA', 65, 2);
  await call('Input.insertText', { text: '愿山风常在，所念的人皆平安。' });
  await click('#wish-form button[type=submit]');
  await click('#wish-confirm');
  const edited = await readWish();
  const editedCleanly = edited.mountId === record.mountId && edited.createdAt === record.createdAt &&
    edited.style === 'cinnabar' && edited.text === '愿山风常在，所念的人皆平安。';
  assert(escapedAfterReload && editedCleanly, 'Journal reload or edit failed.');
  await clickJournalAction('看枝头');
  await delay(1050);
  captures.push(await capture('07-hung-plaque'));
  await click('#journal-open');
  await delay(240);
  captures.push(await capture('08-journal'));
  await clickJournalAction('取下');
  await clickJournalAction('确认取下');
  assert((await stats()).wishes.count === 0 && !await readWish(), 'Wish deletion did not update storage and tree.');
  await click('#wish-dialog [data-close]');

  await select('vista');
  await delay(850);
  await click('#hide-interface');
  await delay(260);
  assert(await evaluate('getComputedStyle(document.querySelector(".studio-header")).display === "none"'),
    'Clean view failed to hide the main UI.');
  const downloadFolder = join(profile, 'prayer-tree-downloads');
  await mkdir(downloadFolder);
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadFolder });
  await key('rawKeyDown', 'p', 'KeyP', 80);
  await key('keyUp', 'p', 'KeyP', 80);
  const download = await waitFor(async () => (await readdir(downloadFolder)).find((name) => /^祈愿之树-.+\.png$/u.test(name)), 'PNG did not download.');
  const png = await readFile(join(downloadFolder, download));
  assert(png.readUInt32BE(16) === (await stats()).viewport[0], 'Downloaded PNG does not match the canvas.');
  await writeFile(join(output, '09-clean-view.png'), png);
  captures.push({ file: '09-clean-view.png', bytes: png.length, sha256: createHash('sha256').update(png).digest('hex') });
  await key('rawKeyDown', 'h', 'KeyH', 72);
  await key('keyUp', 'h', 'KeyH', 72);
  assert(await evaluate('!document.querySelector(".studio").hasAttribute("data-clean-view")'), 'H did not restore the interface.');

  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await click('#experience-open');
  await delay(240);
  const mobile = await evaluate(`(() => { const rect = document.querySelector('#experience-dialog').getBoundingClientRect();
    return { width: innerWidth, height: innerHeight, noOverflow: document.documentElement.scrollWidth <= innerWidth,
      dialogFits: rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight }; })()`);
  assert(mobile.noOverflow && mobile.dialogFits, 'Mobile settings layout overflowed.');
  captures.push(await capture('10-mobile-settings'));
  const mobileHigh = await quality('high');
  const mobileEco = await quality('eco');
  assert(mobileHigh.viewport[0] > mobileEco.viewport[0] && mobileHigh.world.water.reflectionSize[0] > mobileEco.world.water.reflectionSize[0],
    'High and eco settings did not change resolution or reflection cost.');
  mobile.drawingBuffers = { high: mobileHigh.viewport, eco: mobileEco.viewport };
  await quality('balanced');
  await click('#experience-dialog [data-close]');
  await call('Emulation.setTouchEmulationEnabled', { enabled: false });
  await call('Emulation.setDeviceMetricsOverride', viewport);
  await select('canopy');
  await delay(900);
  const heap = async () => {
    const result = await call('Performance.getMetrics');
    return Object.fromEntries(result.metrics.filter(({ name }) => ['JSHeapUsedSize', 'JSHeapTotalSize', 'Nodes'].includes(name))
      .map(({ name, value }) => [name, value]));
  };
  const memoryBefore = { ...(await heap()), resources: (await stats()).resources };
  const soakStart = performance.now();
  const soakSamples = [];
  if (soakSeconds === 120) {
    await click('#experience-open');
    await delay(230);
    await trustedClick('#audio-toggle');
    await click('#experience-dialog [data-close]');
    for (let index = 0; index < 4; index++) {
      await delay(30_000);
      const { resources, sound } = await stats();
      soakSamples.push({ seconds: (performance.now() - soakStart) / 1000, resources, ...(await heap()), sound });
    }
  } else await delay(soakSeconds * 1000);
  const idle = await measure('idle-canopy', () => delay(2500));
  measurements.push(idle);
  const memoryAfter = { ...(await heap()), resources: (await stats()).resources };
  const observedSeconds = (performance.now() - soakStart) / 1000;
  assert(idle.quality.idle && idle.meanFps > 0 && idle.meanFps < 24, 'Idle frame cap did not engage.');
  await click('#experience-open');
  await waitFor(async () => !(await stats()).quality.idle, 'Input did not exit idle mode.');
  await click('#experience-dialog [data-close]');
  await call('Page.reload');
  await ready();
  assert((await stats()).wishes.count === 0, 'Deleted plaque returned after reload.');
  assert(runtimeErrors.length === 0, 'Browser console reported errors.');

  const report = {
    browserAgent, webgl: initial.webgl, adapter: initial.adapter,
    viewport: [viewport.width, viewport.height], auto: auto.quality, captures, measurements,
    visualStability: { waterChanged: waterAtTime.sha256 !== waterLater.sha256, waterRestored: true,
      orbitRestoredExactly: true, orbitMovement: distance(beforeOrbit.camera.position, afterOrbit.camera.position) },
    route: { probed: routes, forestStart: forestStart.camera.position, walked,
      arrival: treeArrival.camera.position, colliders, pointerLock, lookChange },
    interaction: { fullscreen, storageRestored: true, escapedAfterReload, editedCleanly, deletedAfterReload: true,
      toastAndHang: startedHanging, mount: { branch: mount.branch, mountId: mount.mountId }, sound: hung.sound, backgroundAudioSuspended: true },
    mobile, memory: { memoryBefore, memoryAfter, observedSeconds, soakSamples },
    runtimeErrors,
  };
  await writeFile(join(output, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ auto: report.auto, adapter: report.adapter,
    measurements: measurements.map(({ scenario, quality, meanFps, lastWindow, particles }) => ({
      scenario, quality: quality.active, fps: Number(meanFps.toFixed(2)), lastWindow, particles,
    })), memory: report.memory, pointerLock, captures: captures.length, runtimeErrors }, null, 2));
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
  await delay(250);
  const resolvedProfile = await realpath(profile).catch(() => null);
  if (resolvedProfile && dirname(resolvedProfile) === temporaryDirectory && basename(resolvedProfile).startsWith(profilePrefix)) {
    await rm(resolvedProfile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
}
