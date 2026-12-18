export const STORAGE_KEY = 'skywind.toolbox.preferences.v1';

export const SORTS = {
  custom: '自訂排列', updated: '最近更新', used: '最近使用',
  popular: '使用頻率', name: '名稱', newest: '最新上架',
};

export const STATUSES = {
  planned: '計畫中', design: '設計中', development: '開發中', testing: '測試中', published: '正式發布',
};

export const DEFAULTS = {
  theme: 'midnight', particles: 250, speed: 25, glow: 50,
  animation: true, meteors: true, performance: 'auto', motion: 'system',
  layout: 'cards', sort: 'custom', opening: 'same', showRecent: true,
  english: false, favorites: [], pins: [], order: [], favoritesOrder: [], usage: {},
};

const options = {
  theme: ['midnight', 'daybreak', 'system'],
  performance: ['auto', 'smooth', 'balanced', 'low'],
  motion: ['system', 'reduced'],
  layout: ['cards', 'list'],
  sort: Object.keys(SORTS),
  opening: ['same', 'new'],
};

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isId = (value) => typeof value === 'string' && idPattern.test(value);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function validateBackup(value) {
  if (!isObject(value) || value.version !== 1 || !isObject(value.preferences)) {
    throw new Error('備份格式或版本不相容。');
  }

  const data = value.preferences;
  const preferences = structuredClone(DEFAULTS);

  for (const [key, choices] of Object.entries(options)) {
    if (!Object.hasOwn(data, key)) continue;
    if (!choices.includes(data[key])) throw new Error('備份含有無效的設定選項。');
    preferences[key] = data[key];
  }

  for (const key of ['animation', 'meteors', 'showRecent', 'english']) {
    if (!Object.hasOwn(data, key)) continue;
    if (typeof data[key] !== 'boolean') throw new Error('備份含有無效的開關設定。');
    preferences[key] = data[key];
  }

  for (const [key, max] of [['particles', 500], ['speed', 100], ['glow', 100]]) {
    if (!Object.hasOwn(data, key)) continue;
    if (!Number.isInteger(data[key]) || data[key] < 0 || data[key] > max) {
      throw new Error('背景設定超出可用範圍。');
    }
    preferences[key] = data[key];
  }

  for (const key of ['favorites', 'pins', 'order', 'favoritesOrder']) {
    if (!Object.hasOwn(data, key)) continue;
    if (!Array.isArray(data[key]) || !data[key].every(isId)) throw new Error('工具清單格式有誤。');
    preferences[key] = [...new Set(data[key])];
  }

  if (Object.hasOwn(data, 'usage')) {
    if (!isObject(data.usage)) throw new Error('使用紀錄格式有誤。');
    for (const [id, record] of Object.entries(data.usage)) {
      if (!isId(id) || !isObject(record) || !Number.isSafeInteger(record.count) || record.count < 1
          || !Number.isInteger(record.at) || record.at < 0 || record.at > 8.64e15) {
        throw new Error('使用紀錄格式有誤。');
      }
      preferences.usage[id] = {count: record.count, at: record.at};
    }
  }
  return preferences;
}

export function loadPreferences() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return validateBackup(JSON.parse(saved));
  } catch {
    // Storage may be unavailable or the cached preferences may be damaged.
  }
  return structuredClone(DEFAULTS);
}

export function serializePreferences(preferences) {
  return JSON.stringify({version: 1, preferences});
}

export function parseIndex(value) {
  if (!Array.isArray(value)) throw new Error('工具索引必須是清單。');
  const index = new Map();
  for (const tool of value) {
    if (!isObject(tool) || !isId(tool.id) || index.has(tool.id)
        || !Object.hasOwn(STATUSES, tool.status) || ![tool.name, tool.summary, tool.category]
          .every((field) => typeof field === 'string') || !Array.isArray(tool.keywords)
        || !tool.keywords.every((keyword) => typeof keyword === 'string')) {
      throw new Error('工具索引有無效或重複的項目。');
    }
    if (tool.status === 'published') {
      const url = new URL(tool.url);
      const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
      if (!(url.protocol === 'https:' || local) || url.username || url.password
          || !/^\d+\.\d+\.\d+(?:[-+].+)?$/.test(tool.version)
          || !isDate(tool.publishedAt) || !isDate(tool.updatedAt)
          || tool.updatedAt < tool.publishedAt) {
        throw new Error('已發布工具缺少有效網址、版本或日期。');
      }
    }
    index.set(tool.id, tool);
  }
  return index;
}

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function matches(tool, query) {
  const normalize = (value) => value.normalize('NFKC').toLocaleLowerCase('zh-Hant');
  const haystack = normalize([tool.name, tool.summary, tool.category, ...tool.keywords].join(' '));
  return normalize(query).trim().split(/\s+/).every((term) => haystack.includes(term));
}

const nameOrder = new Intl.Collator('zh-Hant-TW', {numeric: true});

export function sortTools(tools, mode, prefs, custom = prefs.order) {
  const positions = new Map(custom.map((id, index) => [id, index]));
  const rank = (id) => positions.get(id) ?? Infinity;
  const pinned = new Set(prefs.pins);
  const number = (tool, key) => (Object.hasOwn(prefs.usage, tool.id) ? prefs.usage[tool.id][key] : 0);
  const compare = {
    custom: (a,b) => rank(a.id) - rank(b.id),
    updated: (a,b) => b.updatedAt.localeCompare(a.updatedAt),
    used: (a,b) => number(b,'at') - number(a,'at'),
    popular: (a,b) => number(b,'count') - number(a,'count') || number(b,'at') - number(a,'at'),
    name: (a,b) => nameOrder.compare(a.name,b.name),
    newest: (a,b) => b.publishedAt.localeCompare(a.publishedAt),
  }[mode];
  return [...tools].sort((a,b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)) || compare(a,b));
}

export function reorder(order, visible, from, to) {
  if (!visible.includes(from) || !visible.includes(to) || from === to) return order;
  const sequence = [...visible];
  sequence.splice(sequence.indexOf(from), 1);
  sequence.splice(visible.indexOf(to), 0, from);
  const full = [...new Set([...order, ...visible])];
  const visibleSet = new Set(visible);
  let next = 0;
  return full.map((id) => visibleSet.has(id) ? sequence[next++] : id);
}
