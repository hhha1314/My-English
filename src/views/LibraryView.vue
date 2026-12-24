<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue';
import { useSentences } from '@/store/useSentences';
import { speak } from '@/speech';
import { FALLBACK_CATEGORY, PRESET_CATEGORIES } from '@/categories';
import { filterByScene, toggleScene } from '@/scenes';
import { sentenceMatchesKeyword } from '@/search';
import { distinctSourceSongs } from '@/musicImport';
import { countByMastery, filterByMastery, filterUnsetMastery, masteryLabel } from '@/sentenceState';
import { filterByTopic, loadTopics } from '@/topic';
import { copyText } from '@/clipboard';
import SentenceDetail from '@/components/SentenceDetail.vue';
import type { LinkType, MasteryLevel, NewSentenceInput, Sentence } from '@/types';

const store = useSentences();

const q = ref('');
const activeCategory = ref('');
const activeScene = ref('');
const activeSongId = ref<number | null>(null);
const activeMastery = ref<'' | 'unset' | MasteryLevel>('');
const activeTopicId = ref<number | null>(null);
const activeFavoriteOnly = ref(false);
const activeLinkType = ref<'' | LinkType>('');
const editing = ref(false);
const editingId = ref<number | null>(null);
const editorEl = ref<HTMLElement | null>(null);
const form = reactive<NewSentenceInput>({ zh: '', en: '', category: FALLBACK_CATEGORY, note: '', scenes: [] });
const detailId = ref<number | null>(null);
const showCatManage = ref(false);
const newCat = ref('');

const selecting = ref(false);
const selected = ref<number[]>([]);
const batchCategory = ref('');
const batchAddSel = ref<string[]>([]);
const batchRemoveSel = ref<string[]>([]);
const toast = ref('');
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(msg: string) {
  toast.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
  }, 2200);
}

const byId = computed(() => new Map(store.sentences.map((s) => [s.id!, s] as const)));
const topics = computed(() => loadTopics());

const filtered = computed(() => {
  let list = store.sentences;
  if (activeCategory.value) list = list.filter((s) => s.category === activeCategory.value);
  if (activeScene.value) list = filterByScene(list, activeScene.value);
  if (activeSongId.value != null) list = list.filter((s) => s.sourceSongId === activeSongId.value);
  if (activeMastery.value === 'unset') list = filterUnsetMastery(list);
  else if (activeMastery.value !== '') list = filterByMastery(list, activeMastery.value);
  if (activeTopicId.value != null) {
    const topic = topics.value.find((t) => t.id === activeTopicId.value) ?? null;
    list = filterByTopic(list, topic);
  }
  if (activeFavoriteOnly.value) list = list.filter((s) => s.favorite === true);
  if (activeLinkType.value) {
    const lt = activeLinkType.value;
    list = list.filter((s) => (s.links ?? []).some((l) => l.type === lt && byId.value.has(l.targetId)));
  }
  const kw = q.value.trim();
  if (kw) list = list.filter((s) => sentenceMatchesKeyword(s, kw, byId.value));
  return list;
});

const usedSceneList = computed(() =>
  store.scenes.filter((n) => filterByScene(store.sentences, n).length > 0),
);

const musicSongs = computed(() => distinctSourceSongs(store.sentences));
const masteryStats = computed(() => countByMastery(store.sentences));

/** 句库内「关联」筛选（整合原常用表达的关联检索能力，纯读取 links）。 */
const LINK_FILTERS: { type: LinkType; label: string; icon: string }[] = [
  { type: 'expression', label: '同类表达', icon: '🔁' },
  { type: 'similar', label: '相似表达', icon: '≈' },
  { type: 'synonym', label: '同义表达', icon: '≡' },
  { type: 'scene', label: '场景关联', icon: '🔗' },
  { type: 'dialog', label: '对话上下文', icon: '💬' },
];

const favoriteCount = computed(() => store.sentences.filter((s) => s.favorite === true).length);

const linkTypeCounts = computed<Record<LinkType, number>>(() => {
  const counts: Record<LinkType, number> = { scene: 0, dialog: 0, expression: 0, similar: 0, synonym: 0 };
  for (const s of store.sentences) {
    const seen = new Set<LinkType>();
    for (const l of s.links ?? []) {
      if (byId.value.has(l.targetId)) seen.add(l.type);
    }
    for (const t of seen) counts[t] += 1;
  }
  return counts;
});

const totalLinkCount = computed(() => Object.values(linkTypeCounts.value).reduce((a, b) => a + b, 0));

function masteryStyle(m: MasteryLevel): string {
  if (m === 'unfamiliar') return 'background:#fee2e2;color:#b91c1c';
  if (m === 'basic') return 'background:#fef3c7;color:#92400e';
  return 'background:#dcfce7;color:#15803d';
}

function toggleFormScene(name: string) {
  form.scenes = toggleScene(form.scenes, name);
}

function isPreset(name: string): boolean {
  return PRESET_CATEGORIES.includes(name);
}

function openAdd() {
  editingId.value = null;
  form.zh = '';
  form.en = '';
  form.category = FALLBACK_CATEGORY;
  form.note = '';
  form.scenes = [];
  editing.value = true;
  void scrollToEditor();
}

function openEdit(s: Sentence) {
  editingId.value = s.id ?? null;
  form.zh = s.zh;
  form.en = s.en;
  form.category = s.category || FALLBACK_CATEGORY;
  form.note = s.note;
  form.scenes = [...(s.scenes ?? [])];
  editing.value = true;
  void scrollToEditor();
}

/** 打开编辑面板后自动滚动到面板位置（列表较长时无需手动上滑）。 */
async function scrollToEditor(): Promise<void> {
  await nextTick();
  editorEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeEditor() {
  editing.value = false;
}

async function save() {
  if (!form.zh.trim() || !form.en.trim()) {
    window.alert('中文和英文都必填');
    return;
  }
  // 传纯对象给 store，避免把响应式代理写进 IndexedDB
  const payload: NewSentenceInput = {
    zh: form.zh,
    en: form.en,
    category: form.category,
    note: form.note,
    scenes: form.scenes.slice(),
  };
  try {
    if (editingId.value != null) await store.update(editingId.value, payload);
    else await store.add(payload);
    editing.value = false;
  } catch (e) {
    window.alert('保存失败：' + (e instanceof Error ? e.message : String(e)));
  }
}

async function del(s: Sentence) {
  if (s.id == null) return;
  if (window.confirm(`删除「${s.en}」？关联关系会一并清理。`)) {
    try {
      await store.remove(s.id);
    } catch (e) {
      window.alert('删除失败：' + (e instanceof Error ? e.message : String(e)));
    }
  }
}

async function toggleFavorite(id: number) {
  await store.toggleFavorite(id);
}

async function doAddCategory() {
  const n = newCat.value.trim();
  if (!n) return;
  if (isPreset(n)) {
    window.alert('该分类已是预设分类');
    return;
  }
  await store.addCategory(n);
  newCat.value = '';
}

async function doDeleteCategory(name: string) {
  const count = store.sentences.filter((s) => s.category === name).length;
  const msg =
    count > 0
      ? `分类「${name}」下有 ${count} 句，删除后这些句子将归入「${FALLBACK_CATEGORY}」，继续？`
      : `删除分类「${name}」？`;
  if (!window.confirm(msg)) return;
  await store.deleteCategory(name);
  if (activeCategory.value === name) activeCategory.value = '';
}

// ---- 多选 / 批量 ----
function enterSelect() {
  selecting.value = true;
  selected.value = [];
}
function exitSelect() {
  selecting.value = false;
  selected.value = [];
}
function toggleSelect(id: number) {
  const i = selected.value.indexOf(id);
  if (i >= 0) selected.value.splice(i, 1);
  else selected.value.push(id);
}
function isSelected(id: number) {
  return selected.value.includes(id);
}
function selectedSentences(): Sentence[] {
  const map = byId.value;
  return selected.value.map((id) => map.get(id)).filter((s): s is Sentence => !!s);
}

async function batchFavorite(fav: boolean) {
  await store.batchSetFavorite(selected.value, fav);
  showToast(`已${fav ? '收藏' : '取消收藏'} ${selected.value.length} 句`);
}
async function batchCopyEn() {
  const list = selectedSentences();
  const text = list.map((s) => s.en).join('\n');
  const ok = await copyText(text);
  showToast(ok ? `已复制 ${list.length} 句英文` : '复制失败');
}
async function applyBatchCategory() {
  if (!batchCategory.value) {
    showToast('请先选择分类');
    return;
  }
  await store.batchSetCategory(selected.value, batchCategory.value);
  showToast(`已更新分类（${selected.value.length} 句）`);
}
async function applyBatchAddScenes() {
  if (batchAddSel.value.length === 0) {
    showToast('请先选择要添加的场景');
    return;
  }
  await store.batchAddScenes(selected.value, batchAddSel.value);
  showToast(`已添加场景（${selected.value.length} 句）`);
  batchAddSel.value = [];
}
async function applyBatchRemoveScenes() {
  if (batchRemoveSel.value.length === 0) {
    showToast('请先选择要移除的场景');
    return;
  }
  await store.batchRemoveScenes(selected.value, batchRemoveSel.value);
  showToast(`已移除场景（${selected.value.length} 句）`);
  batchRemoveSel.value = [];
}

async function copyEn(s: Sentence) {
  const ok = await copyText(s.en);
  showToast(ok ? '已复制英文' : '复制失败');
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>我的句库</h1>
      <p class="sub">共 {{ store.totalCount }} 句</p>
    </header>

    <div class="toolbar">
      <input v-model="q" class="input" type="search" placeholder="搜索英文 / 中文 / 分类 / 场景 / 关联" />
      <div class="chips">
        <button class="chip" :class="{ active: activeFavoriteOnly }" @click="activeFavoriteOnly = !activeFavoriteOnly">
          ⭐ 只看收藏 {{ favoriteCount }}
        </button>
      </div>
      <div v-if="totalLinkCount > 0" class="chips">
        <button class="chip" :class="{ active: activeLinkType === '' }" @click="activeLinkType = ''">全部关联</button>
        <button
          v-for="lt in LINK_FILTERS"
          :key="lt.type"
          class="chip"
          :class="{ active: activeLinkType === lt.type }"
          @click="activeLinkType = lt.type"
        >
          {{ lt.icon }} {{ lt.label }} {{ linkTypeCounts[lt.type] }}
        </button>
      </div>
      <div class="chips">
        <button class="chip" :class="{ active: activeCategory === '' }" @click="activeCategory = ''">全部</button>
        <button
          v-for="c in store.categories"
          :key="c"
          class="chip"
          :class="{ active: activeCategory === c }"
          @click="activeCategory = c"
        >
          {{ c }}
        </button>
      </div>
      <div v-if="usedSceneList.length" class="chips">
        <button class="chip" :class="{ active: activeScene === '' }" @click="activeScene = ''">全部场景</button>
        <button
          v-for="sc in usedSceneList"
          :key="sc"
          class="chip"
          :class="{ active: activeScene === sc }"
          @click="activeScene = sc"
        >
          📍 {{ sc }}
        </button>
      </div>
      <div v-if="musicSongs.length" class="chips">
        <button class="chip" :class="{ active: activeSongId === null }" @click="activeSongId = null">全部歌曲</button>
        <button
          v-for="m in musicSongs"
          :key="m.id"
          class="chip"
          :class="{ active: activeSongId === m.id }"
          @click="activeSongId = m.id"
        >
          🎵 {{ m.title }} · {{ m.count }}
        </button>
      </div>
      <div class="chips">
        <button class="chip" :class="{ active: activeMastery === '' }" @click="activeMastery = ''">全部掌握</button>
        <button class="chip" :class="{ active: activeMastery === 'unset' }" @click="activeMastery = 'unset'">未设置 {{ masteryStats.unset }}</button>
        <button class="chip" :class="{ active: activeMastery === 'unfamiliar' }" @click="activeMastery = 'unfamiliar'">不熟悉 {{ masteryStats.unfamiliar }}</button>
        <button class="chip" :class="{ active: activeMastery === 'basic' }" @click="activeMastery = 'basic'">基本掌握 {{ masteryStats.basic }}</button>
        <button class="chip" :class="{ active: activeMastery === 'mastered' }" @click="activeMastery = 'mastered'">熟练掌握 {{ masteryStats.mastered }}</button>
      </div>
      <div v-if="topics.length" class="chips">
        <button class="chip" :class="{ active: activeTopicId === null }" @click="activeTopicId = null">全部专题</button>
        <button
          v-for="t in topics"
          :key="t.id"
          class="chip"
          :class="{ active: activeTopicId === t.id }"
          @click="activeTopicId = t.id"
        >
          🗂 {{ t.name }}
        </button>
      </div>
      <div v-if="activeSongId != null" class="row">
        <router-link :to="`/review?mode=song&song=${activeSongId}`" class="btn primary">
          🔁 复习此歌曲
        </router-link>
      </div>
      <div v-if="activeScene" class="row">
        <router-link :to="`/review?mode=scene&scene=${encodeURIComponent(activeScene)}`" class="btn primary">
          🔁 复习此场景
        </router-link>
      </div>
      <div class="row">
        <button class="btn primary" @click="openAdd">＋ 新增句子</button>
        <button class="btn" :class="{ active: selecting }" @click="selecting ? exitSelect() : enterSelect()">
          ☑ 批量
        </button>
        <button class="btn" @click="showCatManage = !showCatManage">⚙ 管理分类</button>
        <router-link to="/favorites" class="btn">⭐ 收藏</router-link>
        <router-link to="/scenes" class="btn">📍 场景</router-link>
      </div>
    </div>

    <div v-if="selecting" class="panel batch-panel">
      <div class="row" style="justify-content: space-between; margin-bottom: 8px">
        <strong>已选 {{ selected.length }} 句</strong>
        <button class="btn small" @click="exitSelect">取消选择</button>
      </div>
      <div class="row" style="flex-wrap: wrap">
        <button class="btn small" @click="batchFavorite(true)">⭐ 收藏</button>
        <button class="btn small" @click="batchFavorite(false)">☆ 取消收藏</button>
        <button class="btn small" @click="batchCopyEn">📋 复制英文</button>
      </div>
      <div class="field" style="margin-top: 10px">
        <label>批量修改分类</label>
        <div class="row">
          <select v-model="batchCategory" class="input">
            <option value="">选择分类…</option>
            <option v-for="c in store.categories" :key="c" :value="c">{{ c }}</option>
          </select>
          <button class="btn small" @click="applyBatchCategory">应用</button>
        </div>
      </div>
      <div class="field">
        <label>批量添加场景</label>
        <div class="chips">
          <button
            v-for="sc in store.scenes"
            :key="sc"
            class="chip"
            :class="{ active: batchAddSel.includes(sc) }"
            @click="batchAddSel = toggleScene(batchAddSel, sc)"
          >
            {{ sc }}
          </button>
        </div>
        <button class="btn small mt" @click="applyBatchAddScenes">应用添加</button>
      </div>
      <div class="field">
        <label>批量移除场景</label>
        <div class="chips">
          <button
            v-for="sc in store.scenes"
            :key="sc"
            class="chip"
            :class="{ active: batchRemoveSel.includes(sc) }"
            @click="batchRemoveSel = toggleScene(batchRemoveSel, sc)"
          >
            {{ sc }}
          </button>
        </div>
        <button class="btn small mt" @click="applyBatchRemoveScenes">应用移除</button>
      </div>
    </div>

    <div v-if="showCatManage" class="panel">
      <h2>管理分类</h2>
      <div class="cat-manage-list">
        <div v-for="c in store.categories" :key="c" class="cat-manage-item">
          <span class="badge">{{ c }}</span>
          <span v-if="isPreset(c)" class="muted">预设</span>
          <button v-else class="btn small danger" @click="doDeleteCategory(c)">删除</button>
        </div>
      </div>
      <div class="row mt">
        <input v-model="newCat" class="input" placeholder="新分类名称" />
        <button class="btn" @click="doAddCategory">添加</button>
      </div>
    </div>

    <div v-if="editing" ref="editorEl" class="panel">
      <h2>{{ editingId == null ? '新增句子' : '编辑句子' }}</h2>
      <div class="field">
        <label>中文</label>
        <input v-model="form.zh" class="input" placeholder="例如：很高兴认识你" />
      </div>
      <div class="field">
        <label>英文表达</label>
        <textarea v-model="form.en" class="input" placeholder="例如：Nice to meet you."></textarea>
      </div>
      <div class="field">
        <label>分类</label>
        <select v-model="form.category" class="input">
          <option v-for="c in store.categories" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <div class="field">
        <label>备注（可选）</label>
        <input v-model="form.note" class="input" placeholder="用法、场景、易错点…" />
      </div>
      <div class="field">
        <label>使用场景（可选）</label>
        <div class="chips">
          <button
            v-for="sc in store.scenes"
            :key="sc"
            class="chip"
            :class="{ active: form.scenes.includes(sc) }"
            @click="toggleFormScene(sc)"
          >
            {{ sc }}
          </button>
        </div>
      </div>
      <div class="row">
        <button class="btn primary" @click="save">保存</button>
        <button class="btn" @click="closeEditor">取消</button>
      </div>
    </div>

    <div v-if="filtered.length === 0" class="empty">
      {{ store.totalCount === 0 ? '还没有句子，点「新增句子」开始记录吧。' : '没有符合条件的句子，请调整搜索或筛选条件。' }}
    </div>

    <div
      v-for="s in filtered"
      :key="s.id"
      class="sentence-card"
      :class="{ selected: selecting && isSelected(s.id!) }"
    >
      <div class="en">{{ s.en }}</div>
      <div class="zh">{{ s.zh }}</div>
      <div v-if="s.note" class="note">📝 {{ s.note }}</div>
      <div v-if="(s.scenes ?? []).length" class="note">📍 {{ (s.scenes ?? []).join(' · ') }}</div>
      <div class="meta">
        <span class="badge">{{ s.category }}</span>
        <span v-if="s.mastery" class="badge" :style="masteryStyle(s.mastery)">{{ masteryLabel(s.mastery) }}</span>
        <span v-if="s.sourceType === 'music'" class="badge" style="background:#fef3c7;color:#92400e">
          🎵 {{ s.sourceSongTitle }}
        </span>
        <span v-if="s.wrongCount > 0" class="badge" style="background:#fee2e2;color:#b91c1c">
          错 {{ s.wrongCount }}
        </span>
        <span v-if="s.links?.length" class="badge" style="background:#ecfdf5;color:#047857">
          关联 {{ s.links.length }}
        </span>
        <div class="card-actions">
          <button v-if="selecting" class="btn small" :class="{ primary: isSelected(s.id!) }" @click="toggleSelect(s.id!)">
            {{ isSelected(s.id!) ? '☑' : '☐' }}
          </button>
          <button class="btn small fav-toggle" :class="{ active: s.favorite }" @click="toggleFavorite(s.id!)">
            {{ s.favorite ? '⭐' : '☆' }}
          </button>
          <button class="btn small" @click="speak(s.en, 'en-US')">🔊</button>
          <button class="btn small" @click="speak(s.zh, 'zh-CN')">中文</button>
          <button class="btn small" @click="copyEn(s)">📋</button>
          <button class="btn small" @click="openEdit(s)">编辑</button>
          <button class="btn small" @click="detailId = s.id ?? null">关联</button>
          <button class="btn small danger" @click="del(s)">删除</button>
        </div>
      </div>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>

    <SentenceDetail :sentence-id="detailId" @close="detailId = null" />
  </section>
</template>
