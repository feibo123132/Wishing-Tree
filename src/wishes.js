import { anonymousNickname, plaqueStyles } from './scene/offerings.js';

const textLimit = 80;
const nicknameLimit = 12;
const hangSeconds = 1.65;
const dateLabel = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' });
const find = (id) => document.getElementById(id);
const clean = (value, limit = textLimit) => typeof value === 'string'
  ? Array.from(value.replace(/[\u0000-\u001f\u007f-\u009f\s]+/gu, ' ').trim()).slice(0, limit).join('') : '';

function wishDate(timestamp) {
  const date = new Date(timestamp);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function createWishes({ offerings, treeVersion, treeKey = treeVersion, previousTreeKey, worldMount, cameraControls, chime, notice, reducedMotion, syncCamera, sceneId }) {
  const storagePrefix = `impressionist-courtyard:wishes:v1:${sceneId ? `${sceneId}:` : ''}tree-`;
  const storageKey = storagePrefix + treeKey;
  const mounts = new Map(offerings.getMountPoints().filter((point) => point.reserved && point.ring)
    .map((point) => [point.id, point]));
  const placeMount = worldMount ?? ((point) => point);
  const limit = Math.min(8, mounts.size);
  const dialog = find('wish-dialog');
  const title = find('wish-title');
  const near = find('wish-near');
  const form = find('wish-form');
  const input = find('wish-text');
  const nicknameInput = find('wish-nickname');
  const count = find('wish-count');
  const list = find('wish-list');
  const error = find('wish-error');
  const styles = find('wish-style-options');
  const steps = [find('wish-styles'), form, find('wish-review'), find('wish-journal')];
  let items = [];
  let nearby = false;
  let draft = null;
  let ceremony = null;
  let loadMessage = '';

  function makeRecord({ id, text, nickname, createdAt, createdOn, style, mountId, yaw }) {
    const point = placeMount(mounts.get(mountId));
    const date = typeof createdOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(createdOn) ? createdOn : wishDate(createdAt);
    return { id, text, nickname: clean(nickname, nicknameLimit), createdAt, createdOn: date,
      style, mountId, position: point.position, direction: point.tangent, yaw };
  }

  try {
    const current = localStorage.getItem(storageKey);
    const firstVisit = treeKey === treeVersion && treeVersion >= 3 && current === null;
    const previous = current === null && previousTreeKey ? localStorage.getItem(storagePrefix + previousTreeKey) : null;
    const source = firstVisit ? localStorage.getItem(storagePrefix + (treeVersion - 1)) : current ?? previous;
    const saved = JSON.parse(source ?? '[]');
    if (!Array.isArray(saved)) throw new Error();
    const ids = new Set(), occupied = new Set();
    for (const item of saved) {
      if (items.length >= limit) break;
      if (typeof item?.id !== 'string' || ids.has(item.id) || !Object.hasOwn(plaqueStyles, item.style) ||
        typeof item.text !== 'string' || !clean(item.text) || !Number.isFinite(Date.parse(item.createdAt))) continue;
      let mountId = item.mountId;
      if ((!mounts.has(mountId) || occupied.has(mountId)) && firstVisit && treeVersion === 4) {
        const prior = Array.isArray(item.position) && item.position.length === 3 && item.position.every(Number.isFinite)
          ? item.position : [-2.6, 4.2, .67];
        const distance = ({ position: [x, y, z] }) => Math.hypot(x - prior[0], (y - prior[1]) * 1.4, z - prior[2]);
        mountId = [...mounts.values()].filter(({ id }) => !occupied.has(id)).map(placeMount)
          .sort((a, b) => distance(a) - distance(b))[0]?.id;
      }
      if (!mounts.has(mountId) || occupied.has(mountId)) continue;
      items.push(makeRecord({ ...item, mountId, text: clean(item.text),
        yaw: Number.isFinite(item.yaw) ? Math.max(-Math.PI, Math.min(Math.PI, item.yaw)) : 0 }));
      ids.add(item.id);
      occupied.add(mountId);
    }
    if (saved.length !== items.length) loadMessage = '有部分旧愿签无法读入。';
    offerings.setPlayerOfferings(items);
    if (firstVisit || previous !== null) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(items));
      } catch {
        loadMessage = '暂时无法保存新版古树的愿签副本。';
      }
    }
  } catch {
    items = [];
    loadMessage = '暂时无法读取以前的愿签。';
  }

  function save(next, activeId = null) {
    try {
      offerings.setPlayerOfferings(next, activeId);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch (failure) {
        offerings.setPlayerOfferings(items);
        throw failure;
      }
      items = next;
      loadMessage = '';
      return true;
    } catch {
      setError('愿签无法保存。请检查浏览器是否允许此页面使用本地存储。');
      return false;
    }
  }

  function setError(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  function showStep(index, heading, focus) {
    steps.forEach((section, key) => { section.hidden = key !== index; });
    title.textContent = heading;
    setError();
    if (!dialog.open) {
      cameraControls.releaseLook();
      dialog.showModal();
    }
    focus?.focus();
  }

  function updateText() {
    count.value = `${Array.from(input.value.trim()).length} / ${textLimit}`;
  }

  function openDraft(item = null) {
    draft = item ? { ...item } : { id: null, style: 'cedar', text: '', nickname: '' };
    input.value = draft.text;
    nicknameInput.value = draft.nickname;
    updateText();
    showStep(0, item ? '修改愿签' : '留一枚愿签', styles.querySelector(`[data-style="${draft.style}"]`));
  }

  for (const [style, design] of Object.entries(plaqueStyles)) {
    const button = document.createElement('button');
    const swatch = document.createElement('span');
    swatch.className = 'plaque-swatch';
    swatch.style.setProperty('--wood', design.face);
    swatch.style.setProperty('--wood-edge', design.rim);
    swatch.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.dataset.style = style;
    button.append(swatch, document.createTextNode(design.label));
    button.addEventListener('click', () => {
      draft.style = style;
      showStep(1, '写下心愿', input);
    });
    styles.append(button);
  }

  function openJournal() {
    if (ceremony) return;
    find('wish-storage-note').textContent = loadMessage ||
      (items.length ? `此浏览器已保存 ${items.length} / ${limit} 枚愿签。` : '这里还没有愿签。走到古树下，就可以留下一枚。');
    list.replaceChildren();
    for (const item of items) {
      const row = document.createElement('article');
      row.className = 'journal-entry';
      const heading = document.createElement('p');
      heading.className = 'paper-note';
      heading.textContent = [plaqueStyles[item.style].label, item.nickname, dateLabel.format(new Date(item.createdAt))]
        .filter(Boolean).join(' · ');
      const content = document.createElement('p');
      content.className = 'wish-inscription';
      content.textContent = item.text;
      const actions = document.createElement('div');
      actions.className = 'paper-actions';
      for (const [label, handler] of [
        ['看枝头', () => { dialog.close(); cameraControls.lookAtPoint(placeMount(mounts.get(item.mountId)).position); syncCamera(); }],
        ['编辑', () => openDraft(item)],
        ['取下', () => {
          heading.textContent = '取下后，这枚愿签会从本地删除。';
          actions.replaceChildren();
          const cancel = document.createElement('button');
          cancel.type = 'button';
          cancel.textContent = '保留';
          cancel.onclick = openJournal;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'seal-button';
          remove.dataset.remove = item.id;
          remove.textContent = '确认取下';
          remove.onclick = () => { if (save(items.filter(({ id }) => id !== item.id))) openJournal(); };
          actions.append(cancel, remove);
          cancel.focus();
        }],
      ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = handler;
        actions.append(button);
      }
      row.append(heading, content, actions);
      list.append(row);
    }
    showStep(3, '我的愿签', dialog.querySelector('[data-close]'));
  }

  function enterWish() {
    if (!nearby || ceremony || document.querySelector('dialog[open]')) return;
    if (items.length >= limit) {
      openJournal();
      setError('枝头的个人愿签已挂满，取下一枚后可以再写。');
      return;
    }
    openDraft();
  }

  find('wish-open').addEventListener('click', enterWish);
  find('journal-open').addEventListener('click', openJournal);
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  find('wish-back-style').addEventListener('click', () => showStep(0, '选择一块木牌', styles.querySelector(`[data-style="${draft.style}"]`)));
  find('wish-back-text').addEventListener('click', () => showStep(1, '写下心愿', input));
  input.addEventListener('input', updateText);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const length = Array.from(input.value.trim()).length;
    const text = clean(input.value);
    if (!text || length > textLimit) {
      setError(length > textLimit ? '心愿最多八十字。' : '请先写下你的心愿。');
      return;
    }
    if (Array.from(nicknameInput.value.trim()).length > nicknameLimit) {
      setError(`昵称最多 ${nicknameLimit} 字。`);
      nicknameInput.focus();
      return;
    }
    draft.text = text;
    draft.nickname = clean(nicknameInput.value, nicknameLimit);
    find('wish-review-style').textContent = plaqueStyles[draft.style].label;
    find('wish-review-text').textContent = text;
    const createdOn = draft.createdOn ?? wishDate(Date.now());
    find('wish-review-back').textContent = `背面 · ${draft.nickname || anonymousNickname} · ${createdOn}`;
    find('wish-confirm').textContent = draft.id ? '保存修改' : '系上枝头';
    showStep(2, '确认愿签', find('wish-confirm'));
  });

  find('wish-confirm').addEventListener('click', () => {
    if (draft.id) {
      if (save(items.map((item) => item.id === draft.id ? draft : item))) openJournal();
      return;
    }
    if (!nearby || items.length >= limit) {
      setError('请回到古树旁，确保枝头还有空位。');
      return;
    }
    const taken = new Set(items.map((item) => item.mountId));
    const { x, z } = cameraControls.camera.position;
    const rank = ({ position: [mx, my, mz] }) => Math.hypot(mx - x, mz - z) + my * 1.55;
    const mount = [...mounts.values()].filter((point) => !taken.has(point.id)).map(placeMount)
      .sort((a, b) => rank(a) - rank(b))[0];
    if (!mount) { setError('枝头的个人愿签已挂满。'); return; }
    const item = makeRecord({ ...draft, id: crypto.randomUUID?.() ?? `wish-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(), mountId: mount.id,
      yaw: Math.atan2(x - mount.position[0], z - mount.position[2]) });
    const animate = !reducedMotion.matches;
    if (!save([...items, item], animate ? item.id : null)) return;
    dialog.close();
    cameraControls.lookAtPoint(item.position);
    syncCamera();
    if (animate) ceremony = { item, elapsed: 0 };
    else chime(item.position);
    notice(animate ? '正在把愿签系上枝头…' : '愿签已系上枝头。');
  });

  document.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyE' || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, textarea, select, [contenteditable]') ||
      document.querySelector('dialog[open]')) return;
    if (nearby) {
      event.preventDefault();
      enterWish();
    }
  });

  return {
    update(delta) {
      const { x, y, z } = cameraControls.camera.position;
      nearby = y < 5.1 && (x + 2.6) ** 2 + (z - .67) ** 2 < 5.8 ** 2;
      const hidden = !nearby || Boolean(ceremony);
      if (near.hidden !== hidden) near.hidden = hidden;
      if (!ceremony) return false;
      ceremony.elapsed += delta;
      const progress = Math.min(ceremony.elapsed / hangSeconds, 1);
      offerings.setHangProgress(progress);
      if (progress === 1) {
        chime(placeMount(mounts.get(ceremony.item.mountId)).position);
        ceremony = null;
        notice('愿签已系上枝头。');
      }
      return true;
    },
    diagnostics: () => ({ count: items.length, capacity: limit, nearby, hanging: Boolean(ceremony) }),
  };
}
