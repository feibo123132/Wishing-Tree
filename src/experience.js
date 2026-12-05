import { qualityProfiles } from './render-quality.js';
import { themes } from './themes.js';

const storageKey = 'impressionist-courtyard:preferences:v1';
const get = (id) => document.getElementById(id);
const level = (value) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : .65;

export function readPreferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage may be disabled. */ }
  return {
    quality: Object.hasOwn(qualityProfiles, saved?.quality) ? saved.quality : 'auto',
    theme: Object.hasOwn(themes, saved?.theme) ? saved.theme : 'impressionist',
    ambient: level(saved?.ambient),
    events: level(saved?.events),
  };
}

function savePreferences(preferences) {
  try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* In-memory settings still apply. */ }
}

export function mountThemePicker({ preferences, setTheme, opener = get('theme-open'), beforeOpen }) {
  const themeDialog = get('theme-dialog');
  const themeButtons = [...themeDialog.querySelectorAll('[data-theme]')];

  function chooseTheme(name) {
    preferences.theme = name;
    setTheme(name);
    opener.dataset.currentTheme = name;
    for (const button of themeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.theme === name));
    }
  }

  opener.onclick = () => {
    beforeOpen?.();
    themeDialog.showModal();
    themeButtons.find((button) => button.dataset.theme === preferences.theme)?.focus();
  };
  themeDialog.querySelector('[data-close]').onclick = () => themeDialog.close();
  for (const button of themeButtons) {
    button.onclick = () => {
      chooseTheme(button.dataset.theme);
      savePreferences({ ...readPreferences(), theme: preferences.theme });
      themeDialog.close();
    };
  }
  chooseTheme(preferences.theme);
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    const { theme } = readPreferences();
    if (theme !== preferences.theme) chooseTheme(theme);
  });
}

export function mountExperience({ preferences, sound, chooseQuality, setTheme, makeImage, cameraControls }) {
  const studio = document.querySelector('.studio');
  const canvas = get('scene-canvas');
  const settings = get('experience-dialog');
  const opener = get('experience-open');
  const noticeNode = get('experience-notice');
  const soundButton = get('audio-toggle');
  const showButton = get('reveal-interface');
  const fullButton = get('fullscreen-toggle');
  const settingsStatus = get('settings-status');
  const qualityButtons = [...settings.querySelectorAll('[data-quality]')];
  let clean = false;
  let audio = false;
  let noticeTimer = 0;

  const persist = () => savePreferences(preferences);
  mountThemePicker({ preferences, setTheme, beforeOpen: () => cameraControls.releaseLook() });

  function notice(message) {
    noticeNode.textContent = message;
    noticeNode.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { noticeNode.hidden = true; }, 3400);
  }

  function settingsMessage(message = '') {
    settingsStatus.textContent = message;
    settingsStatus.hidden = !message;
  }

  function setActualQuality(mode) {
    for (const button of qualityButtons) button.setAttribute('aria-pressed', String(button.dataset.quality === preferences.quality));
    const { label, fps } = qualityProfiles[mode];
    get('active-quality').textContent = `当前采用${label} · 目标 ${fps} FPS`;
  }

  for (const button of qualityButtons) {
    button.onclick = () => {
      preferences.quality = button.dataset.quality;
      setActualQuality(chooseQuality(preferences.quality));
      persist();
    };
  }

  opener.onclick = () => {
    cameraControls.releaseLook();
    settingsMessage();
    settings.showModal();
  };
  settings.querySelector('[data-close]').onclick = () => settings.close();
  soundButton.onclick = async () => {
    soundButton.disabled = true;
    try {
      await sound.setEnabled(!audio);
      audio = !audio;
      soundButton.textContent = audio ? '静音' : '开启声音';
      soundButton.setAttribute('aria-pressed', String(audio));
    } catch {
      settingsMessage('暂时无法播放声音。');
    } finally {
      soundButton.disabled = false;
    }
  };
  for (const [id, key] of [['ambient-volume', 'ambient'], ['event-volume', 'events']]) {
    const input = get(id);
    input.value = preferences[key];
    input.oninput = () => {
      preferences[key] = input.valueAsNumber;
      sound.setVolumes(preferences.ambient, preferences.events);
      persist();
    };
  }
  get('performance-toggle').onchange = ({ target }) => {
    get('diagnostics').hidden = !target.checked;
    studio.toggleAttribute('data-show-performance', target.checked);
  };

  fullButton.onclick = async () => {
    settingsMessage();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      settingsMessage('当前浏览器未允许全屏。');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    fullButton.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
  });

  function setClean(next) {
    clean = next;
    studio.toggleAttribute('data-clean-view', next);
    showButton.hidden = !next;
    (next ? canvas : get('hide-interface')).focus({ preventScroll: true });
  }

  async function saveImage() {
    try {
      const image = await makeImage();
      if (!image) throw new Error();
      const link = document.createElement('a');
      const url = URL.createObjectURL(image);
      link.href = url;
      link.download = `祈愿之树-${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (!clean) notice('已保存当前画面。');
    } catch {
      notice('当前画面无法保存，请稍后再试。');
    }
  }

  get('hide-interface').onclick = () => setClean(true);
  showButton.onclick = () => setClean(false);
  get('save-image').onclick = saveImage;
  document.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') ||
      event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (event.code === 'KeyP') saveImage();
    if (event.code === 'KeyH' || (clean && event.key === 'Escape' && !document.pointerLockElement)) setClean(!clean);
  });
  return { notice, setActualQuality };
}
