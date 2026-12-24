import type { Sentence } from './types';

/** 预设使用场景（固定清单，独立于知识分类）。 */
export const PRESET_SCENES = [
  '日常交流',
  '工作沟通',
  '购物消费',
  '餐厅点餐',
  '旅行出行',
  '表达观点',
  '情绪表达',
  '电话沟通',
  '社交聊天',
  '其他',
];

/** 规范化场景数组：只保留非空字符串、去重、保序；非法值返回空数组。 */
export function normalizeScenes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of value) {
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

/** 多选场景切换：已选中则移除，未选中则加入（返回新数组）。 */
export function toggleScene(selected: string[], name: string): string[] {
  return selected.includes(name) ? selected.filter((s) => s !== name) : [...selected, name];
}

/** 按场景筛选句子。 */
export function filterByScene(sentences: Sentence[], scene: string): Sentence[] {
  return sentences.filter((s) => (s.scenes ?? []).includes(scene));
}

/** 已使用过的预设场景（按预设顺序），用于筛选入口。 */
export function usedScenes(sentences: Sentence[]): string[] {
  const set = new Set<string>();
  for (const s of sentences) for (const sc of s.scenes ?? []) set.add(sc);
  return PRESET_SCENES.filter((sc) => set.has(sc));
}

const STORAGE_KEY = 'myenglish.customScenes';

export function getCustomScenes(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

export function addCustomScene(name: string): string[] {
  const n = name.trim();
  if (!n) return getCustomScenes();
  const list = getCustomScenes();
  if (!list.includes(n) && !PRESET_SCENES.includes(n)) list.push(n);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}

export function renameCustomScene(oldName: string, newName: string): string[] {
  const n = newName.trim();
  if (!n || !oldName) return getCustomScenes();
  const list = getCustomScenes().map((x) => (x === oldName ? n : x));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}

export function removeCustomScene(name: string): string[] {
  const list = getCustomScenes().filter((x) => x !== name);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  return list;
}

/** 合并场景：预设 + 自定义 + 句子中已存在的场景，去重保序。 */
export function mergeScenes(sentenceScenes: string[], customScenes: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of [...PRESET_SCENES, ...customScenes, ...sentenceScenes]) {
    const t = (s || '').trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

/** 改名时替换句子里的场景名。 */
export function renameSceneInList(scenes: string[], oldName: string, newName: string): string[] {
  return scenes.map((s) => (s === oldName ? newName : s));
}

/** 删除场景时从句子移除该场景。 */
export function removeSceneFromList(scenes: string[], name: string): string[] {
  return scenes.filter((s) => s !== name);
}

/** 未设置场景的句子。 */
export function filterUnassigned(sentences: Sentence[]): Sentence[] {
  return sentences.filter((s) => (s.scenes ?? []).length === 0);
}

/** 场景专项练习顺序：order=按句库顺序，random=随机打乱。 */
export type ScenePracticeOrder = 'order' | 'random';

function shuffleArr<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 构建场景专项练习队列（仅当前场景；random 时打乱，否则保持句库顺序）。 */
export function buildSceneQueue(sentences: Sentence[], scene: string, order: ScenePracticeOrder): Sentence[] {
  const list = filterByScene(sentences, scene);
  return order === 'random' ? shuffleArr(list) : list;
}

/** 批量添加场景（并集去重）。 */
export function addScenes(current: string[], add: string[]): string[] {
  return normalizeScenes([...(current ?? []), ...add]);
}

/** 批量移除场景（差集）。 */
export function removeScenes(current: string[], remove: string[]): string[] {
  const set = new Set(remove);
  return (current ?? []).filter((x) => !set.has(x));
}
