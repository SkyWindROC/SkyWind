import {DEFAULTS, SORTS, STATUSES, STORAGE_KEY, loadPreferences, matches, parseIndex, reorder,
  serializePreferences, sortTools, validateBackup} from './model.js';
import {icon} from './icons.js';
import {createStarfield} from './stars.js';

const get = (id) => document.getElementById(id);
const escape = (value = '') => String(value).replace(/[&<>"']/g, (character) =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[character]);
const pages = {
  home: ['首頁','home'], tools: ['全部工具','grid'], favorites: ['我的收藏','star'],
  roadmap: ['開發計畫','layers'], changelog: ['更新紀錄','history'],
  settings: ['網站設定','settings'], about: ['關於本站','info'],
};
const categories = {'工程':'engineering','遊戲':'game','運動':'sport','生活':'life'};
const darkMedia = matchMedia('(prefers-color-scheme: dark)');
const motionMedia = matchMedia('(prefers-reduced-motion: reduce)');
const listening = (media, handler) => media.addEventListener ? media.addEventListener('change', handler) : media.addListener(handler);
const dialog = get('dialog');
let prefs = loadPreferences();
let index = new Map();
let updates = [];
let loaded = false;
let indexFailed = false;
let updatesFailed = false;
let route = 'home';
let category = '';
let editing = '';
let drag;
let toastTimer;

const refreshStars = createStarfield(get('starfield'), () => prefs, darkMedia, motionMedia);
const optionTags = (choices, selected) => Object.entries(choices).map(([value,label]) =>
  '<option value="' + value + '"' + (selected === value ? ' selected' : '') + '>' + label + '</option>').join('');

function applyAppearance() {
  const theme = prefs.theme === 'system' ? (darkMedia.matches ? 'midnight' : 'daybreak') : prefs.theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'midnight' ? '#080B16' : '#EEF3FF';
  document.documentElement.style.setProperty('--nebula', prefs.animation ? prefs.glow / 100 : 0);
  document.documentElement.classList.toggle('reduced-motion', prefs.motion === 'reduced');
  const themeButton = get('theme-toggle');
  themeButton.innerHTML = icon(theme === 'midnight' ? 'sun' : 'moon');
  themeButton.setAttribute('aria-label', theme === 'midnight' ? '切換至晨曦天光' : '切換至深邃星空');
  get('english-subtitle').hidden = !prefs.english;
  refreshStars();
}

function say(message) {
  clearTimeout(toastTimer);
  get('status').textContent = message;
  toastTimer = setTimeout(() => { get('status').textContent = ''; }, 4200);
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, serializePreferences(prefs));
    return true;
  } catch {
    say('瀏覽器無法保存設定，本次開啟期間仍可使用。');
    return false;
  }
}

function navLinks(keys, compact = false) {
  return keys.map((key) => {
    const [label, symbol] = pages[key];
    return '<a href="#' + key + '">' + (compact ? icon(symbol) : '') + label + '</a>';
  }).join('');
}

get('desktop-nav').innerHTML = navLinks(Object.keys(pages));
get('mobile-nav').innerHTML = navLinks(['home','tools','favorites','settings'], true);
get('mobile-menu').querySelector('nav').innerHTML = navLinks(['roadmap','changelog','about']);
get('mobile-menu').querySelector('summary').innerHTML = icon('menu');
document.querySelectorAll('[data-icon]').forEach((node) => { node.innerHTML = icon(node.dataset.icon); });

function setRoute({focus = false} = {}) {
  const fragment = location.hash.slice(1);
  route = !fragment ? 'home' : Object.hasOwn(pages, fragment) ? fragment : 'missing';
  editing = '';
  clearDrag();
  for (const section of document.querySelectorAll('[data-view]')) {
    section.hidden = section.id !== 'view-' + route;
  }
  document.querySelectorAll('nav a[href^="#"]').forEach((link) => {
    if (link.hash === '#' + route) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  document.title = route === 'home'
    ? "SkyWind's Toolbox｜天風的個人工具箱"
    : (pages[route]?.[0] ?? '找不到頁面') + "｜SkyWind's Toolbox";
  get('mobile-menu').open = false;
  if (dialog.open) dialog.close();
  render();
  if (focus) {
    window.scrollTo(0, 0);
    get('main').focus({preventScroll: true});
  }
}

function empty(message, symbol = 'info') {
  return '<p class="glass empty">' + icon(symbol) + '<span>' + escape(message) + '</span></p>';
}

function getPublished() {
  return [...index.values()].filter((tool) => tool.status === 'published');
}

function card(tool, {editable = false, up = false, down = false} = {}) {
  const available = tool.status === 'published';
  const name = escape(tool.name);
  const id = escape(tool.id);
  const favorite = prefs.favorites.includes(tool.id);
  const pinned = prefs.pins.includes(tool.id);
  const categoryStyle = tool.id === 'cycling-calculator' ? 'cycling' :
    Object.hasOwn(categories, tool.category) ? categories[tool.category] : '';
  const openInNew = prefs.opening === 'new';
  const action = (key, symbol, label, pressed) => '<button class="icon-button' + (pressed ? ' active' : '') +
    '" type="button" data-action="' + key + '" aria-label="' + label + '「' + name + '」" title="' + label + '"' +
    (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') + '>' + icon(symbol) + '</button>';
  const controls = available ? action('favorite','star', favorite ? '取消收藏' : '收藏', favorite) +
    action('pin','pin', pinned ? '取消置頂' : '置頂', pinned) + action('more','more','更多操作') : '';
  const title = available
    ? '<a class="card-link" data-open="' + id + '" href="' + escape(tool.url) + '"' +
      (openInNew ? ' target="_blank" rel="noopener" aria-label="' + name + '（另開分頁）"' : '') + '>' + name + '</a>'
    : name;
  const badge = available ? '' : '<span class="badge">' + STATUSES[tool.status] + '</span>';
  const meta = available ? '<span>v' + escape(tool.version) + '</span><time datetime="' + escape(tool.updatedAt) +
    '">' + escape(tool.updatedAt) + '</time>' : '';
  const arrangement = editable ? '<div class="card-actions sort-actions">' +
    '<button type="button" class="icon-button drag-handle" aria-label="拖曳排列「' + name + '」" data-drag>' + icon('grip') + '</button>' +
    '<button type="button" class="icon-button" data-action="up" aria-label="上移「' + name + '」"' + (up ? '' : ' disabled') + '>' + icon('arrow-up') + '</button>' +
    '<button type="button" class="icon-button" data-action="down" aria-label="下移「' + name + '」"' + (down ? '' : ' disabled') + '>' + icon('arrow-down') + '</button></div>' : '';
  return '<article class="glass card ' + (available ? 'available ' : '') + 'category-' + categoryStyle + '" data-id="' + id + '">' +
    '<div class="card-top"><span class="category-icon">' + icon(tool.icon) + '</span>' + badge +
    (controls ? '<div class="card-actions">' + controls + '</div>' : '') + '</div>' +
    '<h3>' + title + '</h3><p>' + escape(tool.summary) + '</p><div class="card-meta"><span>' + escape(tool.category) + '</span>' + meta + '</div>' + arrangement + '</article>';
}

function showCards(target, tools, fallback, {editable = false, symbol = 'info'} = {}) {
  get(target).innerHTML = tools.length ? tools.map((tool, slot) => {
    const pinStatus = prefs.pins.includes(tool.id);
    return card(tool, {
      editable,
      up: slot > 0 && prefs.pins.includes(tools[slot - 1].id) === pinStatus,
      down: slot < tools.length - 1 && prefs.pins.includes(tools[slot + 1].id) === pinStatus,
    });
  }).join('') : empty(indexFailed ? '工具索引載入失敗，請重新整理頁面。' :
    !loaded ? '正在載入工具…' : fallback, symbol);
}

function getVisible(source) {
  const published = getPublished();
  if (source === 'favorites') {
    return sortTools(published.filter((tool) => prefs.favorites.includes(tool.id)), 'custom', prefs, prefs.favoritesOrder);
  }
  return sortTools(published.filter((tool) => (!category || tool.category === category) &&
    matches(tool, get('tool-query').value)), prefs.sort, prefs);
}

function renderHome() {
  const published = getPublished();
  const unpinned = {...prefs, pins: []};
  const used = published.filter((tool) => Object.hasOwn(prefs.usage, tool.id));
  const showLatest = published.length > 0 && !used.length;
  get('frequent-title').innerHTML = showLatest ? icon('grid') + '最新上架' : icon('activity') + '常用工具';
  const featured = showLatest ? sortTools(published, 'newest', unpinned) : sortTools(used, 'popular', unpinned);
  showCards('frequent', featured.slice(0, 3), '工具正式發布後，即可從全部工具開啟。', {symbol:'grid'});
  get('recent-section').hidden = !prefs.showRecent;
  if (prefs.showRecent) showCards('recent', sortTools(used, 'used', unpinned).slice(0, 3), '最近開啟的工具會顯示於此。', {symbol:'history'});
  const planned = [...index.values()].filter((tool) => tool.status !== 'published').length;
  get('home-roadmap').innerHTML = empty(indexFailed ? '開發進度暫時無法載入。' :
    loaded ? '目前有 ' + planned + ' 項工具列於開發計畫。' : '正在載入開發進度…', 'layers');
}

function renderCatalog({filters = true} = {}) {
  const published = getPublished();
  const availableCategories = [...new Set(published.map((tool) => tool.category))];
  if (!availableCategories.includes(category)) category = '';
  if (filters) get('categories').innerHTML = [['','全部'], ...availableCategories.map((item) => [item,item])]
    .map(([value, label]) => '<button type="button" class="secondary-button icon-button' + (category === value ? ' active' : '') +
      '" aria-pressed="' + (category === value) + '" data-category="' + escape(value) + '">' + escape(label) + '</button>').join('');
  get('categories').hidden = !availableCategories.length;

  const visible = getVisible('catalog');
  get('tool-sort').innerHTML = optionTags(SORTS, prefs.sort);
  get('catalog').classList.toggle('list', prefs.layout === 'list');
  const layout = get('layout-toggle');
  layout.innerHTML = icon(prefs.layout === 'cards' ? 'list' : 'grid');
  layout.setAttribute('aria-label', prefs.layout === 'cards' ? '切換列表' : '切換卡片');
  get('tools-edit').hidden = visible.length < 2;
  get('tools-edit').textContent = editing === 'catalog' ? '完成排列' : '編輯排列';
  get('catalog-count').textContent = loaded && !indexFailed
    ? visible.length + ' 項工具' + (editing === 'catalog' ? ' · 拖曳把手或使用上移、下移按鈕' : '') : '';
  showCards('catalog', visible, published.length ? '找不到符合條件的工具。' : '目前尚無正式發布的工具。', {editable: editing === 'catalog'});
}

function renderFavorites() {
  const visible = getVisible('favorites');
  get('favorites-edit').hidden = visible.length < 2;
  get('favorites-edit').textContent = editing === 'favorites' ? '完成排列' : '編輯排列';
  get('favorite-order-hint').hidden = editing !== 'favorites';
  get('favorites').classList.toggle('list', prefs.layout === 'list');
  showCards('favorites', visible, '目前沒有收藏的工具。', {editable: editing === 'favorites', symbol:'star'});
}

function renderUpdates() {
  const releases = getPublished().flatMap((tool) => [
    {at: tool.publishedAt, version: tool.publishedVersion || tool.version, title: tool.name + ' · 最新上架',
      summary: tool.summary, href: tool.url},
    ...(Array.isArray(tool.changelog) ? tool.changelog.filter((entry) => entry?.date && entry?.version && entry?.summary)
      .map((entry) => ({at: entry.date, version: entry.version, title: tool.name, summary: entry.summary, href: tool.url})) : []),
  ]);
  const entries = [...updates, ...releases].sort((a,b) => (b.at ?? '').localeCompare(a.at ?? ''));
  get('changelog').innerHTML = (updatesFailed ? empty('主網站更新紀錄載入失敗。') : '') +
    entries.map((entry) => '<article class="glass"><h2>' + escape(entry.title) + '</h2><div class="card-meta">' +
      (entry.at ? '<time datetime="' + escape(entry.at) + '">' + escape(entry.at) + '</time>' : '') +
      '<span>v' + escape(entry.version) + '</span></div><p>' + escape(entry.summary) + '</p>' +
      (entry.href ? '<a class="text-link" href="' + escape(entry.href) + '">開啟工具</a>' : '') + '</article>').join('');
}

function render() {
  if (route === 'home') renderHome();
  if (route === 'tools') renderCatalog();
  if (route === 'favorites') renderFavorites();
  if (route === 'roadmap') showCards('roadmap', [...index.values()].filter((tool) => tool.status !== 'published'), '目前沒有開發中的工具。');
  if (route === 'changelog') renderUpdates();
  if (route === 'settings') renderSettings();
}

function select(key, label, options) {
  return '<label class="setting-row"><span id="label-' + key + '">' + label + '</span><select aria-labelledby="label-' + key + '" data-pref="' + key + '">' +
    optionTags(options, prefs[key]) + '</select></label>';
}

function checkbox(key, label) {
  return '<label class="setting-row"><span id="label-' + key + '">' + label + '</span><input aria-labelledby="label-' + key + '" data-pref="' + key + '" type="checkbox"' +
    (prefs[key] ? ' checked' : '') + '></label>';
}

function range(key, label, max, suffix) {
  return '<label class="setting-row"><span id="label-' + key + '">' + label + '</span><input aria-labelledby="label-' + key + '" data-pref="' + key + '" id="pref-' + key +
    '" type="range" min="0" max="' + max + '" value="' + prefs[key] + '"><output for="pref-' + key +
    '" data-suffix="' + suffix + '">' + prefs[key] + suffix + '</output></label>';
}

function settingsPanel(title, content) {
  return '<section class="glass settings-card"><h2>' + title + '</h2>' + content + '</section>';
}

function renderSettings() {
  get('settings').innerHTML =
    settingsPanel('外觀',
      select('theme','主題',{midnight:'Midnight｜深邃星空', daybreak:'Daybreak｜晨曦天光', system:'跟隨系統'})) +
    settingsPanel('星空背景',
      checkbox('animation','動態背景') + checkbox('meteors','偶發流星') +
      range('particles','粒子數',500,'') + range('speed','移動速度',100,'%') + range('glow','星雲光暈',100,'%') +
      select('performance','動畫效能',{auto:'自動',smooth:'流暢',balanced:'均衡',low:'省電'}) +
      select('motion','動態效果',{system:'跟隨系統',reduced:'減少動態'})) +
    settingsPanel('工具顯示',
      select('layout','顯示方式',{cards:'卡片', list:'列表'}) + select('sort','工具排序',SORTS)) +
    settingsPanel('使用偏好',
      select('opening','工具開啟方式',{same:'目前分頁',new:'新分頁'}) +
      checkbox('showRecent','顯示最近使用') + checkbox('english','顯示英文副標')) +
    settingsPanel('資料管理',
      '<p>匯出收藏、排列、使用紀錄與網站設定。</p><div class="data-actions">' +
      '<button class="secondary-button" type="button" data-data="export">匯出 JSON</button>' +
      '<button class="secondary-button" type="button" data-data="import">匯入 JSON</button>' +
      '<button class="secondary-button" type="button" data-data="clear">清除紀錄</button>' +
      '<button class="secondary-button" type="button" data-data="reset">恢復預設</button></div>' +
      '<input type="file" id="import-file" accept=".json,application/json" hidden>');
}

function showDialog(title, content) {
  get('dialog-title').textContent = title;
  get('dialog-content').innerHTML = content;
  if (!dialog.open) dialog.showModal();
  get('dialog-close').focus();
}

function toggleTool(key, id) {
  const items = prefs[key];
  const removing = items.includes(id);
  prefs[key] = removing ? items.filter((item) => item !== id) : [...items,id];
  if (save()) say(key === 'favorites' ? (removing ? '已取消收藏' : '已加入收藏') : (removing ? '已取消置頂' : '已置頂'));
}

function refocus(id, action) {
  const active = get('view-' + route);
  const button = active?.querySelector('[data-id="' + id + '"] [data-action="' + action + '"]:not(:disabled)');
  const cardControl = active?.querySelector('[data-id="' + id + '"] button:not(:disabled)');
  (button ?? cardControl ?? get('main'))?.focus({preventScroll: true});
}

function moveTool(from, to, where, action) {
  if (!to || from === to || prefs.pins.includes(from) !== prefs.pins.includes(to)) return;
  const key = where === 'favorites' ? 'favoritesOrder' : 'order';
  prefs[key] = reorder(prefs[key], getVisible(where).map((tool) => tool.id), from, to);
  if (save()) say('已更新「' + index.get(from).name + '」的排列位置');
  render();
  if (action) refocus(from, action);
}

function moreTool(tool) {
  showDialog(tool.name, '<p>' + escape(tool.summary) + '</p><p>' + escape(tool.category) +
    ' · v' + escape(tool.version) + ' · 更新於 ' + escape(tool.updatedAt) + '</p>' +
    '<label>工具網址<input class="share-url" aria-label="工具網址" readonly value="' + escape(tool.url) + '"></label>' +
    '<div class="dialog-content-actions"><button class="secondary-button" type="button" data-share="share" data-tool="' + tool.id +
    '">分享</button><button class="secondary-button" type="button" data-share="copy" data-tool="' + tool.id +
    '">複製網址</button></div><p id="share-feedback" role="status"></p>');
}

async function shareTool(button) {
  const tool = index.get(button.dataset.tool);
  if (!tool) return;
  const feedback = get('share-feedback');
  if (button.dataset.share === 'share' && typeof navigator.share === 'function') {
    try {
      await navigator.share({title: tool.name, text: tool.summary, url: tool.url});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(tool.url);
    feedback.textContent = button.dataset.share === 'share' ? '網址已複製，可貼到訊息中分享。' : '已複製網址。';
  } catch {
    const field = dialog.querySelector('input');
    field.focus();
    field.select();
    feedback.textContent = '已選取網址，請使用瀏覽器的複製功能。';
  }
}

function recordOpen(id) {
  const count = Object.hasOwn(prefs.usage, id) ? prefs.usage[id].count : 0;
  prefs.usage[id] = {count: Math.min(count + 1, Number.MAX_SAFE_INTEGER), at: Date.now()};
  save();
  // Keep the activated anchor mounted until the browser has handled navigation.
  setTimeout(() => { if (route === 'home') renderHome(); }, 0);
}

function downloadBackup() {
  const blob = new Blob([serializePreferences(prefs)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'skywind-toolbox-backup.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function confirmData(action) {
  const clearing = action === 'clear';
  showDialog(clearing ? '清除使用紀錄' : '恢復預設設定',
    '<p>' + (clearing ? '這將刪除最近使用時間與開啟次數。' :
      '這將重設外觀、收藏、置頂、排列及使用紀錄。') + '</p>' +
    '<div class="dialog-content-actions"><button type="button" class="secondary-button" data-data="cancel">取消</button>' +
    '<button type="button" class="primary-button" data-data="confirm-' + action + '">確認' + (clearing ? '清除' : '重設') + '</button></div>');
}

function dataAction(action) {
  if (action === 'export') downloadBackup();
  if (action === 'import') get('import-file').click();
  if (action === 'clear' || action === 'reset') confirmData(action);
  if (action === 'cancel') dialog.close();
  if (action === 'confirm-clear' || action === 'confirm-reset') {
    if (action === 'confirm-clear') prefs.usage = {};
    else prefs = structuredClone(DEFAULTS);
    dialog.close();
    applyAppearance();
    renderSettings();
    get('settings').querySelector('[data-data="' + (action === 'confirm-clear' ? 'clear' : 'reset') + '"]').focus();
    if (save()) say(action === 'confirm-clear' ? '已清除使用紀錄' : '已恢復預設設定');
  }
}

function changePref(input, persist) {
  const {pref} = input.dataset;
  if (input.type === 'range') {
    prefs[pref] = Number(input.value);
    const output = input.nextElementSibling;
    output.value = input.value + output.dataset.suffix;
  } else prefs[pref] = input.type === 'checkbox' ? input.checked : input.value;
  if (['theme','particles','speed','glow','animation','meteors','performance','motion','english'].includes(pref)) applyAppearance();
  if (persist) save();
}

function clearDrag() {
  if (!drag) return;
  drag.from.classList.remove('dragging');
  drag.target?.classList.remove('drop-target');
  if (drag.handle.hasPointerCapture(drag.pointer)) drag.handle.releasePointerCapture(drag.pointer);
  drag = undefined;
}

document.addEventListener('pointerdown', (event) => {
  const handle = event.target.closest('[data-drag]');
  if (!handle || !event.isPrimary || event.button !== 0 || drag) return;
  drag = {handle, from: handle.closest('[data-id]'), pointer: event.pointerId, x: event.clientX, y: event.clientY};
  handle.setPointerCapture(event.pointerId);
  event.preventDefault();
});

document.addEventListener('pointermove', (event) => {
  if (!drag || event.pointerId !== drag.pointer ||
      (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5)) return;
  drag.moved = true;
  drag.from.classList.add('dragging');
  const hovered = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-id]');
  const target = hovered && hovered !== drag.from && hovered.parentElement === drag.from.parentElement &&
    prefs.pins.includes(hovered.dataset.id) === prefs.pins.includes(drag.from.dataset.id) ? hovered : null;
  if (target === drag.target) return;
  drag.target?.classList.remove('drop-target');
  drag.target = target;
  target?.classList.add('drop-target');
});

document.addEventListener('pointerup', (event) => {
  if (!drag || event.pointerId !== drag.pointer) return;
  const from = drag.from.dataset.id;
  const to = drag.target?.dataset.id;
  const where = drag.from.parentElement.id;
  clearDrag();
  moveTool(from, to, where);
});

document.addEventListener('pointercancel', (event) => {
  if (drag?.pointer === event.pointerId) clearDrag();
});

document.addEventListener('lostpointercapture', (event) => {
  if (drag?.pointer === event.pointerId) clearDrag();
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  const link = event.target.closest('[data-open]');
  if (link) recordOpen(link.dataset.open);
  const toolAction = button?.dataset.action;
  if (toolAction) {
    const element = button.closest('[data-id]');
    const id = element.dataset.id;
    if (toolAction === 'more') moreTool(index.get(id));
    if (toolAction === 'favorite' || toolAction === 'pin') {
      toggleTool(toolAction === 'favorite' ? 'favorites' : 'pins', id);
      render();
      refocus(id, toolAction);
    }
    if (toolAction === 'up' || toolAction === 'down') {
      const where = element.parentElement.id;
      const visible = getVisible(where);
      const other = visible[visible.findIndex((tool) => tool.id === id) + (toolAction === 'up' ? -1 : 1)];
      moveTool(id, other?.id, where, toolAction);
    }
  }
  if (button?.dataset.category !== undefined) {
    category = button.dataset.category;
    renderCatalog();
    [...get('categories').children].find((item) => item.dataset.category === category)?.focus();
  }
  if (button?.dataset.share) void shareTool(button);
  if (button?.dataset.data) dataAction(button.dataset.data);
  if (!event.target.closest('#mobile-menu')) get('mobile-menu').open = false;
});

document.addEventListener('auxclick', (event) => {
  const link = event.target.closest('[data-open]');
  if (link && event.button === 1) recordOpen(link.dataset.open);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && get('mobile-menu').open) {
    get('mobile-menu').open = false;
    get('mobile-menu').querySelector('summary').focus();
  }
});

get('home-search').addEventListener('submit', (event) => {
  event.preventDefault();
  get('tool-query').value = get('home-query').value;
  category = '';
  location.hash = 'tools';
});
get('tool-query').addEventListener('input', () => renderCatalog({filters:false}));
get('tool-sort').addEventListener('change', (event) => {
  prefs.sort = event.target.value;
  if (prefs.sort !== 'custom') editing = '';
  save();
  renderCatalog();
});
get('layout-toggle').addEventListener('click', () => {
  prefs.layout = prefs.layout === 'cards' ? 'list' : 'cards';
  save();
  renderCatalog();
});
get('theme-toggle').addEventListener('click', () => {
  prefs.theme = document.documentElement.dataset.theme === 'midnight' ? 'daybreak' : 'midnight';
  save();
  applyAppearance();
  if (route === 'settings') renderSettings();
});
for (const [buttonId, target] of [['tools-edit','catalog'], ['favorites-edit','favorites']]) {
  get(buttonId).addEventListener('click', () => {
    editing = editing === target ? '' : target;
    if (editing === 'catalog') {
      prefs.sort = 'custom';
      save();
    }
    render();
  });
}

get('settings').addEventListener('input', (event) => {
  if (event.target.matches('input[type="range"][data-pref]')) changePref(event.target, false);
});
get('settings').addEventListener('change', async (event) => {
  const input = event.target;
  if (input.dataset.pref) changePref(input, true);
  if (input.id === 'import-file' && input.files.length) {
    const file = input.files[0];
    input.value = '';
    try {
      if (file.size > 2_000_000) throw new Error('備份檔案須小於 2 MB。');
      const imported = validateBackup(JSON.parse(await file.text()));
      prefs = imported;
      applyAppearance();
      if (route === 'settings') {
        renderSettings();
        get('settings').querySelector('[data-data="import"]').focus();
      }
      if (save()) say('已匯入設定與使用資料。');
    } catch (error) {
      say(error instanceof SyntaxError ? 'JSON 格式錯誤，已保留現有資料。' : error.message);
    }
  }
});

get('dialog-close').addEventListener('click', () => dialog.close());
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  get('main').focus();
});
window.addEventListener('hashchange', () => setRoute({focus:true}));
listening(darkMedia, applyAppearance);
listening(motionMedia, applyAppearance);

applyAppearance();
setRoute();

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

const [toolsResult, updatesResult] = await Promise.allSettled([
  fetchJson(new URL('../data/tools.json', import.meta.url)).then(parseIndex),
  fetchJson(new URL('../data/updates.json', import.meta.url)).then((data) => {
    if (!Array.isArray(data)) throw new Error('更新紀錄格式錯誤。');
    return data;
  }),
]);
if (toolsResult.status === 'fulfilled') index = toolsResult.value;
else indexFailed = true;
if (updatesResult.status === 'fulfilled') updates = updatesResult.value;
else updatesFailed = true;
loaded = true;
if (route !== 'settings') render();
