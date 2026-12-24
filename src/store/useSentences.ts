import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { db } from '@/db';
import {
  addCustomCategory,
  FALLBACK_CATEGORY,
  getCustomCategories,
  mergeCategories,
  removeCustomCategory,
} from '@/categories';
import {
  addLinkEntries,
  addLinkEntry,
  nextDialogOrder,
  removeLinkEntry,
  reorderDialog,
  stripLinksToDeleted,
} from '@/sentenceLinks';
import {
  addCustomScene,
  addScenes,
  getCustomScenes,
  mergeScenes,
  normalizeScenes,
  removeCustomScene,
  removeSceneFromList,
  removeScenes,
  renameCustomScene,
  renameSceneInList,
} from '@/scenes';
import {
  buildFormalReviewUpdate,
  computeStudyStats,
  filterFavorite,
  nextFavoriteState,
  practiceUpdate,
  type PracticeSource,
} from '@/sentenceState';
import { removeSentenceFromAllTopics } from '@/topic';
import type { LinkType, MasteryLevel, NewSentenceInput, ReviewGrade, Sentence } from '@/types';

export const useSentences = defineStore('sentences', () => {
  const sentences = ref<Sentence[]>([]);
  const loaded = ref(false);
  const categoriesVersion = ref(0);
  const scenesVersion = ref(0);

  async function load(): Promise<void> {
    sentences.value = await db.sentences.orderBy('createdAt').reverse().toArray();
    loaded.value = true;
  }

  async function add(input: NewSentenceInput): Promise<void> {
    const now = Date.now();
    await db.sentences.add({
      zh: input.zh.trim(),
      en: input.en.trim(),
      category: input.category.trim() || FALLBACK_CATEGORY,
      note: input.note.trim(),
      scenes: normalizeScenes(input.scenes),
      createdAt: now,
      updatedAt: now,
      interval: 0,
      ease: 2.5,
      reps: 0,
      lapses: 0,
      wrongCount: 0,
      nextReviewAt: now,
      reviewTotal: 0,
      favorite: false,
      links: [],
    });
    await load();
  }

  /** 从歌曲句子加入句库：写入句子并保留来源标记，返回新句子 id。 */
  async function addFromSong(input: {
    english: string;
    chinese: string;
    notes: string;
    sourceSongId: number;
    sourceSongTitle: string;
    sourceArtist: string;
    sourceSongSentenceId: number;
  }): Promise<number> {
    const now = Date.now();
    const id = await db.sentences.add({
      zh: input.chinese.trim(),
      en: input.english.trim(),
      category: FALLBACK_CATEGORY,
      note: input.notes.trim(),
      scenes: [],
      createdAt: now,
      updatedAt: now,
      interval: 0,
      ease: 2.5,
      reps: 0,
      lapses: 0,
      wrongCount: 0,
      nextReviewAt: now,
      reviewTotal: 0,
      favorite: false,
      links: [],
      sourceType: 'music',
      sourceSongId: input.sourceSongId,
      sourceSongTitle: input.sourceSongTitle,
      sourceArtist: input.sourceArtist,
      sourceSongSentenceId: input.sourceSongSentenceId,
    });
    await load();
    return id;
  }

  /**
   * 更新句子：逐字段白名单写入并规范化。
   * 不能直接 `{...patch}` 写库——patch.scenes 可能是 Vue 响应式 Proxy 数组，
   * IndexedDB 结构化克隆会抛 DataCloneError。
   */
  async function update(id: number, patch: Partial<NewSentenceInput>): Promise<void> {
    const data: Partial<Sentence> = { updatedAt: Date.now() };
    if (patch.zh !== undefined) data.zh = patch.zh.trim();
    if (patch.en !== undefined) data.en = patch.en.trim();
    if (patch.category !== undefined) data.category = patch.category.trim() || FALLBACK_CATEGORY;
    if (patch.note !== undefined) data.note = patch.note.trim();
    if (patch.scenes !== undefined) data.scenes = normalizeScenes(patch.scenes);
    await db.sentences.update(id, data);
    await load();
  }

  async function remove(id: number): Promise<void> {
    const affected = sentences.value.filter(
      (s) => s.id !== id && s.links?.some((l) => l.targetId === id),
    );
    for (const s of affected) {
      const links = s.links!.filter((l) => l.targetId !== id);
      await db.sentences.update(s.id!, { links });
    }
    await db.sentences.delete(id);
    removeSentenceFromAllTopics(id);
    await load();
  }

  async function review(id: number, grade: ReviewGrade): Promise<void> {
    const s = sentences.value.find((x) => x.id === id);
    if (!s) return;
    await db.sentences.update(id, buildFormalReviewUpdate(s, grade));
    await load();
  }

  /**
   * 随时练评分：不推进间隔复习计划。
   * source='quick'（默认，随机/分类）只在 Forgot 时累计错次；
   * source='wrong'（错句本重练）在 Good/Easy 时清除错句状态（wrongCount=0）。
   */
  async function practice(id: number, grade: ReviewGrade, source: PracticeSource = 'quick'): Promise<void> {
    const s = sentences.value.find((x) => x.id === id);
    if (!s) return;
    const patch = practiceUpdate(s.wrongCount ?? 0, grade, source);
    await db.sentences.update(id, patch);
    await load();
  }

  /** 切换收藏状态：只写 favorite 字段，不改变句子内容 / SM-2 / reviewTotal / links。 */
  async function toggleFavorite(id: number): Promise<void> {
    const s = sentences.value.find((x) => x.id === id);
    if (!s) return;
    await setFavorite(id, nextFavoriteState(s.favorite));
  }

  /** 设置使用场景：只写 scenes 字段，不改变句子内容 / SM-2 / reviewTotal / favorite / links。 */
  async function setScenes(id: number, scenes: string[]): Promise<void> {
    await db.sentences.update(id, { scenes: normalizeScenes(scenes) });
    await load();
  }

  /** 设置掌握程度（null=取消设置）。只写 mastery 字段。 */
  async function setMastery(id: number, level: MasteryLevel | null): Promise<void> {
    if (level == null) {
      const s = await db.sentences.get(id);
      if (s) {
        delete s.mastery;
        await db.sentences.put(s);
      }
    } else {
      await db.sentences.update(id, { mastery: level });
    }
    await load();
  }

  async function setFavorite(id: number, favorite: boolean): Promise<void> {
    await db.sentences.update(id, { favorite });
    await load();
  }

  async function batchSetCategory(ids: number[], category: string): Promise<void> {
    const cat = category.trim() || FALLBACK_CATEGORY;
    for (const id of ids) {
      if (!sentences.value.some((x) => x.id === id)) continue;
      await db.sentences.update(id, { category: cat, updatedAt: Date.now() });
    }
    await load();
  }

  async function batchSetFavorite(ids: number[], favorite: boolean): Promise<void> {
    for (const id of ids) {
      if (!sentences.value.some((x) => x.id === id)) continue;
      await db.sentences.update(id, { favorite });
    }
    await load();
  }

  async function batchAddScenes(ids: number[], scenesToAdd: string[]): Promise<void> {
    const add = normalizeScenes(scenesToAdd);
    if (add.length === 0) return;
    for (const id of ids) {
      const s = sentences.value.find((x) => x.id === id);
      if (!s) continue;
      await db.sentences.update(id, { scenes: addScenes(s.scenes ?? [], add) });
    }
    await load();
  }

  async function batchRemoveScenes(ids: number[], scenesToRemove: string[]): Promise<void> {
    const remove = normalizeScenes(scenesToRemove);
    if (remove.length === 0) return;
    for (const id of ids) {
      const s = sentences.value.find((x) => x.id === id);
      if (!s) continue;
      await db.sentences.update(id, { scenes: removeScenes(s.scenes ?? [], remove) });
    }
    await load();
  }

  async function addScene(name: string): Promise<void> {
    addCustomScene(name);
    scenesVersion.value++;
  }

  async function renameScene(oldName: string, newName: string): Promise<void> {
    renameCustomScene(oldName, newName);
    const targets = sentences.value.filter((s) => (s.scenes ?? []).includes(oldName));
    for (const s of targets) {
      await db.sentences.update(s.id!, { scenes: renameSceneInList(s.scenes ?? [], oldName, newName) });
    }
    scenesVersion.value++;
    await load();
  }

  async function removeScene(name: string): Promise<void> {
    removeCustomScene(name);
    const targets = sentences.value.filter((s) => (s.scenes ?? []).includes(name));
    for (const s of targets) {
      await db.sentences.update(s.id!, { scenes: removeSceneFromList(s.scenes ?? [], name) });
    }
    scenesVersion.value++;
    await load();
  }

  async function replaceAll(list: Sentence[]): Promise<void> {
    await db.transaction('rw', db.sentences, async () => {
      await db.sentences.clear();
      // bulkPut：保留备份中的主键 id，使恢复后的 links.targetId 仍指向有效句子；
      // 无 id 的记录（旧备份）由自动递增主键生成新 id。
      await db.sentences.bulkPut(list);
    });
    await load();
  }

  // ---- 句子关联 ----
  async function addLink(id: number, targetId: number, type: LinkType): Promise<void> {
    if (id === targetId) return;
    const s = sentences.value.find((x) => x.id === id);
    const t = sentences.value.find((x) => x.id === targetId);
    if (!s || !t) return;
    const sLink = { targetId, type, order: type === 'dialog' ? nextDialogOrder(s.links) : 0 };
    const tLink = { targetId: id, type, order: type === 'dialog' ? nextDialogOrder(t.links) : 0 };
    await db.sentences.update(id, { links: addLinkEntry(s.links, sLink) });
    await db.sentences.update(targetId, { links: addLinkEntry(t.links, tLink) });
    await load();
  }

  /**
   * 批量建立同一类型的关联（一个句子关联多句，可反复调用以持续添加）。
   * 两端都写（双向）；已存在的（同 targetId + type）跳过。返回本次新增关联数。
   */
  async function addLinks(id: number, targetIds: number[], type: LinkType): Promise<number> {
    const s = sentences.value.find((x) => x.id === id);
    if (!s) return 0;
    const valid = [...new Set(targetIds)].filter(
      (tid) => tid !== id && sentences.value.some((x) => x.id === tid),
    );
    if (valid.length === 0) return 0;
    const before = (s.links ?? []).length;
    const nextSource = addLinkEntries(s.links, valid, type);
    await db.sentences.update(id, { links: nextSource });
    for (const tid of valid) {
      const t = sentences.value.find((x) => x.id === tid);
      if (!t) continue;
      await db.sentences.update(tid, { links: addLinkEntries(t.links, [id], type) });
    }
    await load();
    return Math.max(0, nextSource.length - before);
  }

  async function removeLink(id: number, targetId: number, type: LinkType): Promise<void> {
    const s = sentences.value.find((x) => x.id === id);
    const t = sentences.value.find((x) => x.id === targetId);
    if (!s || !t) return;
    await db.sentences.update(id, { links: removeLinkEntry(s.links, targetId, type) });
    await db.sentences.update(targetId, { links: removeLinkEntry(t.links, id, type) });
    await load();
  }

  async function reorderLink(id: number, targetId: number, direction: 'up' | 'down'): Promise<void> {
    const s = sentences.value.find((x) => x.id === id);
    if (!s) return;
    await db.sentences.update(id, { links: reorderDialog(s.links, targetId, direction) });
    await load();
  }

  // ---- 分类 ----
  async function addCategory(name: string): Promise<void> {
    addCustomCategory(name);
    categoriesVersion.value++;
  }

  async function deleteCategory(name: string): Promise<void> {
    if (name === FALLBACK_CATEGORY) return;
    const targets = sentences.value.filter((s) => s.category === name);
    for (const s of targets) {
      await db.sentences.update(s.id!, { category: FALLBACK_CATEGORY, updatedAt: Date.now() });
    }
    removeCustomCategory(name);
    categoriesVersion.value++;
    await load();
  }

  /** 所有学习统计的唯一来源（首页 / 我的 / 复习按钮共用）。 */
  const studyStats = computed(() => computeStudyStats(sentences.value));

  const newCount = computed(() => studyStats.value.newCount);

  const reviewDueCount = computed(() => studyStats.value.reviewDueCount);

  const totalCount = computed(() => studyStats.value.total);

  const favoriteCount = computed(() => filterFavorite(sentences.value).length);

  const categories = computed(() => {
    void categoriesVersion.value;
    return mergeCategories(sentences.value.map((s) => s.category), getCustomCategories());
  });

  const scenes = computed(() => {
    void scenesVersion.value;
    const sentenceScenes: string[] = [];
    for (const s of sentences.value) for (const sc of s.scenes ?? []) sentenceScenes.push(sc);
    return mergeScenes(sentenceScenes, getCustomScenes());
  });

  return {
    sentences,
    loaded,
    load,
    add,
    addFromSong,
    update,
    remove,
    review,
    practice,
    toggleFavorite,
    setFavorite,
    setScenes,
    setMastery,
    batchSetCategory,
    batchSetFavorite,
    batchAddScenes,
    batchRemoveScenes,
    replaceAll,
    addLink,
    addLinks,
    removeLink,
    reorderLink,
    addCategory,
    deleteCategory,
    addScene,
    renameScene,
    removeScene,
    scenes,
    newCount,
    reviewDueCount,
    totalCount,
    favoriteCount,
    studyStats,
    categories,
  };
});
