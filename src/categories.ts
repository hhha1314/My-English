export const PRESET_CATEGORIES = [
  '日常交流',
  '购物消费',
  '餐厅点餐',
  '工作沟通',
  '出行交通',
  '社交聊天',
  '家庭生活',
  '其他',
];

export const FALLBACK_CATEGORY = '其他';

const STORAGE_KEY = 'myenglish.customCategories';

export function getCustomCategories(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

export function addCustomCategory(name: string): string[] {
  const n = name.trim();
  if (!n) return getCustomCategories();
  const list = getCustomCategories();
  if (!list.includes(n) && !PRESET_CATEGORIES.includes(n)) list.push(n);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}

export function removeCustomCategory(name: string): string[] {
  const list = getCustomCategories().filter((x) => x !== name);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}

/** 合并「预设 + 自定义 + 句子中已存在的旧分类」，去重保序（纯函数，便于测试）。 */
export function mergeCategories(sentenceCategories: string[], customCategories: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of [...PRESET_CATEGORIES, ...customCategories, ...sentenceCategories]) {
    const t = (c || '').trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}
