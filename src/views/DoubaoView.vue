<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useSentences } from '@/store/useSentences';
import { countByMastery, MASTERY_LEVELS, masteryLabel } from '@/sentenceState';
import { distinctSourceSongs } from '@/musicImport';
import { filterByScene } from '@/scenes';
import { copyText } from '@/clipboard';
import { buildDoubaoCopyText, buildDoubaoPrompt, dedupeSentences, DOUBAO_WEB_URL } from '@/doubao';
import {
  addAllSelection,
  emptyDoubaoFilters,
  filterDoubaoList,
  isAllSelected,
  removeFromSelection,
  resolveSelected,
  toggleSelection,
  type DoubaoFilterState,
} from '@/doubaoSelect';
import type { MasteryLevel, Sentence } from '@/types';

const store = useSentences();

const filters = reactive<DoubaoFilterState>(emptyDoubaoFilters());
const selected = ref<number[]>([]);
const promptText = ref('');
const toast = ref('');
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(msg: string): void {
  toast.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
  }, 2200);
}

const byId = computed(() => new Map(store.sentences.map((s) => [s.id!, s] as const)));
const usedSceneList = computed(() => store.scenes.filter((n) => filterByScene(store.sentences, n).length > 0));
const musicSongs = computed(() => distinctSourceSongs(store.sentences));
const masteryStats = computed(() => countByMastery(store.sentences));

const filtered = computed(() => filterDoubaoList(store.sentences, filters, byId.value));
const filteredIds = computed(() => filtered.value.map((s) => s.id!));
const allFilteredSelected = computed(() => isAllSelected(selected.value, filteredIds.value));
const selectedSentences = computed<Sentence[]>(() => resolveSelected(store.sentences, selected.value));
const selectedCount = computed(() => selectedSentences.value.length);

function isSelected(id: number): boolean {
  return selected.value.includes(id);
}

function toggleSelect(id: number): void {
  selected.value = toggleSelection(selected.value, id);
}

function toggleSelectAll(): void {
  const ids = filteredIds.value;
  if (ids.length === 0) return;
  selected.value = allFilteredSelected.value
    ? removeFromSelection(selected.value, ids)
    : addAllSelection(selected.value, ids);
}

function clearSelection(): void {
  selected.value = [];
}

function masteryStyle(m: MasteryLevel): string {
  if (m === 'unfamiliar') return 'background:#fee2e2;color:#b91c1c';
  if (m === 'basic') return 'background:#fef3c7;color:#92400e';
  return 'background:#dcfce7;color:#15803d';
}

/** 选择内容变化后，已生成的提示词自动重新生成；清空选择则清空提示词。 */
watch(
  selected,
  () => {
    if (!promptText.value) return;
    promptText.value = selectedCount.value > 0 ? buildDoubaoPrompt(selectedSentences.value) : '';
  },
  { deep: true },
);

async function copyToDoubao(): Promise<void> {
  const list = selectedSentences.value;
  if (list.length === 0) {
    showToast('请先选择句子');
    return;
  }
  const count = dedupeSentences(list).length;
  const text = buildDoubaoCopyText(list);
  const ok = await copyText(text);
  if (ok) {
    showToast(`已复制 ${count} 句到剪贴板，可粘贴到豆包`);
  } else {
    promptText.value = promptText.value || text;
    showToast('复制失败：请长按下方文本手动复制');
  }
}

function generatePrompt(): void {
  if (selectedCount.value === 0) {
    showToast('请先选择句子');
    return;
  }
  promptText.value = buildDoubaoPrompt(selectedSentences.value);
  showToast('已生成提示词');
}

async function copyPrompt(): Promise<void> {
  if (!promptText.value) return;
  const ok = await copyText(promptText.value);
  showToast(ok ? '已复制提示词，去豆包粘贴开始对话' : '复制失败：请长按文本框手动复制');
}

/** 打开豆包网页版：打开前确保已生成的提示词在剪贴板。 */
async function openWebDoubao(): Promise<void> {
  if (promptText.value) {
    await copyText(promptText.value);
  }
  const w = window.open(DOUBAO_WEB_URL, '_blank', 'noopener');
  showToast(
    w
      ? '正在打开豆包网页版，粘贴提示词即可开始陪练'
      : '请手动打开 https://www.doubao.com/chat/',
  );
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>豆包陪练</h1>
      <p class="sub">选择句子 → 生成提示词 → 复制 → 打开豆包</p>
    </header>

    <div v-if="store.sentences.length === 0" class="empty">句库为空，请先到「我的句库」添加句子。</div>

    <template v-else>
      <div class="toolbar">
        <input v-model="filters.keyword" class="input" type="search" placeholder="搜索英文 / 中文 / 备注 / 分类 / 场景" />
        <div v-if="store.categories.length" class="chips">
          <button class="chip" :class="{ active: filters.category === '' }" @click="filters.category = ''">全部分类</button>
          <button
            v-for="c in store.categories"
            :key="c"
            class="chip"
            :class="{ active: filters.category === c }"
            @click="filters.category = c"
          >
            {{ c }}
          </button>
        </div>
        <div class="chips">
          <button class="chip" :class="{ active: filters.favoriteOnly }" @click="filters.favoriteOnly = !filters.favoriteOnly">
            ⭐ 只看收藏
          </button>
          <button class="chip" :class="{ active: filters.mastery === '' }" @click="filters.mastery = ''">全部掌握</button>
          <button class="chip" :class="{ active: filters.mastery === 'unset' }" @click="filters.mastery = 'unset'">
            未设置 {{ masteryStats.unset }}
          </button>
          <button
            v-for="m in MASTERY_LEVELS"
            :key="m"
            class="chip"
            :class="{ active: filters.mastery === m }"
            @click="filters.mastery = m"
          >
            {{ masteryLabel(m) }} {{ masteryStats[m] }}
          </button>
        </div>
        <div v-if="usedSceneList.length" class="chips">
          <button class="chip" :class="{ active: filters.scene === '' }" @click="filters.scene = ''">全部场景</button>
          <button
            v-for="sc in usedSceneList"
            :key="sc"
            class="chip"
            :class="{ active: filters.scene === sc }"
            @click="filters.scene = sc"
          >
            📍 {{ sc }}
          </button>
        </div>
        <div v-if="musicSongs.length" class="chips">
          <button class="chip" :class="{ active: filters.songId === null }" @click="filters.songId = null">全部歌曲</button>
          <button
            v-for="m in musicSongs"
            :key="m.id"
            class="chip"
            :class="{ active: filters.songId === m.id }"
            @click="filters.songId = m.id"
          >
            🎵 {{ m.title }} · {{ m.count }}
          </button>
        </div>
        <div class="row" style="flex-wrap: wrap">
          <button class="btn small" @click="toggleSelectAll">
            {{ allFilteredSelected ? '取消全选当前' : `全选当前（${filteredIds.length}）` }}
          </button>
          <button v-if="selected.length" class="btn small" @click="clearSelection">取消全部选择</button>
        </div>
      </div>

      <div v-if="filtered.length === 0" class="empty">没有符合条件的句子。</div>

      <div
        v-for="s in filtered"
        :key="s.id"
        class="sentence-card"
        :class="{ selected: isSelected(s.id!) }"
        @click="toggleSelect(s.id!)"
      >
        <div class="en">{{ isSelected(s.id!) ? '☑' : '☐' }} {{ s.en }}</div>
        <div class="zh">{{ s.zh }}</div>
        <div class="meta">
          <span class="badge">{{ s.category }}</span>
          <span v-if="s.mastery" class="badge" :style="masteryStyle(s.mastery)">{{ masteryLabel(s.mastery) }}</span>
          <span v-if="s.favorite" class="badge" style="background:#fef9c3;color:#a16207">⭐ 收藏</span>
          <span v-if="s.sourceSongTitle" class="badge" style="background:#e0f2fe;color:#0369a1">🎵 {{ s.sourceSongTitle }}</span>
        </div>
      </div>

      <div class="action-bar">
        <div class="muted">已选 {{ selectedCount }} 句</div>
        <div class="row" style="flex-wrap: wrap">
          <button class="btn primary" @click="copyToDoubao">📋 复制到豆包</button>
          <button class="btn" @click="generatePrompt">✨ 生成陪练提示词</button>
        </div>
      </div>

      <div v-if="promptText" class="panel mt">
        <h2>豆包陪练提示词</h2>
        <textarea class="input" rows="14" readonly :value="promptText"></textarea>
        <div class="row mt" style="flex-wrap: wrap">
          <button class="btn primary" @click="openWebDoubao">打开豆包网页版</button>
          <button class="btn" @click="copyPrompt">📋 复制提示词</button>
        </div>
        <p class="muted">进入豆包网页版后，粘贴提示词即可开始陪练。点击「打开豆包网页版」前会自动把提示词复制到剪贴板。</p>
      </div>

      <div v-if="toast" class="toast">{{ toast }}</div>
    </template>
  </section>
</template>

<style scoped>
.action-bar {
  position: sticky;
  bottom: calc(var(--nav-h) + env(safe-area-inset-bottom, 0px) + 8px);
  z-index: 40;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px 12px;
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
