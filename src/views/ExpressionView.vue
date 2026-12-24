<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useSentences } from '@/store/useSentences';
import { countByMastery, MASTERY_LEVELS, masteryLabel } from '@/sentenceState';
import { distinctSourceSongs } from '@/musicImport';
import { filterByScene } from '@/scenes';
import { playQueue, speak, speechState, stop } from '@/speech';
import { emptyDoubaoFilters, filterDoubaoList, type DoubaoFilterState } from '@/doubaoSelect';
import {
  buildBlindPlayList,
  buildExpressionQueue,
  canPlayExpressionAudio,
  getExpressionCardFace,
  HINT_KINDS,
  HINT_KIND_LABELS,
  type ExpressionMode,
  type HintKind,
} from '@/expressionTrain';
import {
  appendExpressionHistory,
  clearExpressionSession,
  continueExpressionSession,
  EXPRESSION_SESSION_VERSION,
  loadExpressionHistory,
  restoreExpressionSession,
  saveExpressionSession,
  type ExpressionHistoryEntry,
  type ExpressionSession,
} from '@/expressionProgress';
import type { MasteryLevel, Sentence } from '@/types';

const MODE_LABELS: Record<ExpressionMode, string> = {
  listen: '盲听',
  speak: '主动表达',
  recall: '完整回忆',
};

const store = useSentences();

const filters = reactive<DoubaoFilterState>(emptyDoubaoFilters());
const randomOrder = ref(false);
const mode = ref<ExpressionMode>('listen');
const hintKind = ref<HintKind>('first-words');
const queue = ref<Sentence[]>([]);
const idx = ref(0);
const revealed = ref(false);
const rate = ref(1);

const pendingSession = ref<ExpressionSession | null>(null);
const sessionStartedAt = ref(Date.now());
const history = ref<ExpressionHistoryEntry[]>(loadExpressionHistory());
const notice = ref('');
const toast = ref('');
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(msg: string): void {
  toast.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
  }, 2200);
}

// 恢复 / 重置会话时抑制“筛选变化自动重建队列”，避免覆盖恢复的队列与位置
let suppressRebuild = true;

const byId = computed(() => new Map(store.sentences.map((s) => [s.id!, s] as const)));
const usedSceneList = computed(() => store.scenes.filter((n) => filterByScene(store.sentences, n).length > 0));
const musicSongs = computed(() => distinctSourceSongs(store.sentences));
const masteryStats = computed(() => countByMastery(store.sentences));

const pool = computed(() => filterDoubaoList(store.sentences, filters, byId.value));
const current = computed<Sentence | null>(() => queue.value[idx.value] ?? null);
/** 收藏 / 掌握程度以句库实时数据为准（队列是构建时的快照，标记后需同步）。 */
const currentLive = computed<Sentence | null>(() => {
  const c = current.value;
  if (!c || c.id == null) return null;
  return store.sentences.find((s) => s.id === c.id) ?? c;
});
const currentIsFavorite = computed(() => currentLive.value?.favorite === true);
const currentMastery = computed(() => currentLive.value?.mastery);
const face = computed(() =>
  current.value ? getExpressionCardFace(current.value, mode.value, hintKind.value, revealed.value) : null,
);
const canPlay = computed(() => canPlayExpressionAudio(mode.value, revealed.value));

function fmtTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 保存会话快照：只存句子 ID，不存原文；队列为空时清除会话。 */
function saveNow(): void {
  if (suppressRebuild) return;
  if (queue.value.length === 0) {
    clearExpressionSession();
    return;
  }
  const session: ExpressionSession = {
    version: EXPRESSION_SESSION_VERSION,
    mode: mode.value,
    hintKind: hintKind.value,
    filters: {
      keyword: filters.keyword,
      category: filters.category,
      scene: filters.scene,
      songId: filters.songId,
      favoriteOnly: filters.favoriteOnly,
      mastery: filters.mastery,
    },
    randomOrder: randomOrder.value,
    queueIds: queue.value
      .map((s) => s.id)
      .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0),
    idx: idx.value,
    startedAt: sessionStartedAt.value,
  };
  saveExpressionSession(session);
}

function rebuild(): void {
  if (suppressRebuild) return;
  stop();
  queue.value = buildExpressionQueue(pool.value, randomOrder.value);
  idx.value = 0;
  revealed.value = false;
  saveNow();
}

// 筛选 / 顺序变化时重建并保存（同步触发；恢复会话期间被 suppressRebuild 抑制）
watch([filters, randomOrder], rebuild, { immediate: true, deep: true, flush: 'sync' });

watch(mode, () => {
  stop();
  revealed.value = false;
  saveNow();
});

/** 句库加载完成后：有可继续的未完成会话则提示，否则开始全新训练。 */
watch(
  () => store.loaded,
  (loaded) => {
    if (!loaded) return;
    const s = restoreExpressionSession();
    if (s && continueExpressionSession(s, store.sentences).length > 0) {
      pendingSession.value = s;
      sessionStartedAt.value = s.startedAt;
    } else {
      startFresh();
    }
  },
  { immediate: true },
);

function startFresh(): void {
  suppressRebuild = true;
  Object.assign(filters, emptyDoubaoFilters());
  randomOrder.value = false;
  mode.value = 'listen';
  hintKind.value = 'first-words';
  pendingSession.value = null;
  sessionStartedAt.value = Date.now();
  notice.value = '';
  suppressRebuild = false;
  stop();
  rebuild();
}

function resumeSession(): void {
  const s = pendingSession.value;
  if (!s) return;
  suppressRebuild = true;
  mode.value = s.mode;
  hintKind.value = s.hintKind;
  Object.assign(filters, emptyDoubaoFilters(), s.filters);
  randomOrder.value = s.randomOrder;
  queue.value = continueExpressionSession(s, store.sentences);
  idx.value = Math.min(Math.max(s.idx, 0), Math.max(0, queue.value.length - 1));
  revealed.value = false;
  sessionStartedAt.value = s.startedAt;
  notice.value = '';
  suppressRebuild = false;
  pendingSession.value = null;
  saveNow();
}

function playEn(): void {
  if (!current.value || !canPlay.value) return;
  stop();
  speak(current.value.en, 'en-US', rate.value);
}

function playContinuous(): void {
  if (queue.value.length === 0) return;
  stop();
  playQueue(buildBlindPlayList(queue.value, idx.value), rate.value);
}

function revealCard(): void {
  if (face.value?.showAnswer) return;
  revealed.value = true;
}

function chooseHint(k: HintKind): void {
  hintKind.value = k;
  revealed.value = false;
  stop();
  saveNow();
}

function next(): void {
  if (queue.value.length === 0) return;
  stop();
  idx.value = (idx.value + 1) % queue.value.length;
  revealed.value = false;
  saveNow();
}

function prev(): void {
  if (queue.value.length === 0) return;
  stop();
  idx.value = (idx.value - 1 + queue.value.length) % queue.value.length;
  revealed.value = false;
  saveNow();
}

/** 完成本次训练：写入历史、清除未完成会话；不把中途退出算作完成。 */
function completeTraining(): void {
  if (queue.value.length === 0) {
    notice.value = '当前没有可完成的训练，请调整筛选条件。';
    showToast(notice.value);
    return;
  }
  try {
    appendExpressionHistory({
      mode: mode.value,
      startedAt: sessionStartedAt.value,
      endedAt: Date.now(),
      sentenceCount: queue.value.length,
      queueIds: queue.value
        .map((s) => s.id)
        .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0),
    });
    history.value = loadExpressionHistory();
    clearExpressionSession();
    sessionStartedAt.value = Date.now();
    notice.value = `已完成本次训练（${queue.value.length} 句）`;
    showToast(notice.value);
  } catch (e) {
    notice.value = '完成训练失败：' + (e instanceof Error ? e.message : String(e));
    showToast(notice.value);
  }
}

async function toggleFav(): Promise<void> {
  const c = currentLive.value;
  if (!c || c.id == null) return;
  await store.toggleFavorite(c.id);
}

async function toggleMarkUnfamiliar(): Promise<void> {
  const c = currentLive.value;
  if (!c || c.id == null) return;
  if (c.mastery === 'unfamiliar') await store.setMastery(c.id, null);
  else await store.setMastery(c.id, 'unfamiliar');
}

/** 历史再练一次：按保存的句子 ID 重建队列，作为一次独立训练开始。 */
function repractice(h: ExpressionHistoryEntry): void {
  const ids = h.queueIds ?? [];
  if (ids.length === 0) {
    notice.value = '这条历史没有保存句子清单，无法再练。';
    return;
  }
  const pseudo: ExpressionSession = {
    version: EXPRESSION_SESSION_VERSION,
    mode: h.mode,
    hintKind: 'first-words',
    filters: emptyDoubaoFilters(),
    randomOrder: false,
    queueIds: ids,
    idx: 0,
    startedAt: Date.now(),
  };
  const sentences = continueExpressionSession(pseudo, store.sentences);
  if (sentences.length === 0) {
    notice.value = '这些句子已全部删除，无法再练。';
    return;
  }
  stop();
  suppressRebuild = true;
  mode.value = h.mode;
  hintKind.value = 'first-words';
  Object.assign(filters, emptyDoubaoFilters());
  randomOrder.value = false;
  queue.value = sentences;
  idx.value = 0;
  revealed.value = false;
  pendingSession.value = null;
  sessionStartedAt.value = Date.now();
  notice.value = `已开始再练：${MODE_LABELS[h.mode]} · ${sentences.length} 句`;
  suppressRebuild = false;
  saveNow();
}

function masteryStyle(m: MasteryLevel): string {
  if (m === 'unfamiliar') return 'background:#fee2e2;color:#b91c1c';
  if (m === 'basic') return 'background:#fef3c7;color:#92400e';
  return 'background:#dcfce7;color:#15803d';
}

onMounted(() => {
  window.addEventListener('pagehide', leaveCleanup);
  window.addEventListener('beforeunload', leaveCleanup);
});

onUnmounted(() => {
  leaveCleanup();
  window.removeEventListener('pagehide', leaveCleanup);
  window.removeEventListener('beforeunload', leaveCleanup);
});

/** 离开 / 卸载：保存进度并立即停止音频。 */
function leaveCleanup(): void {
  saveNow();
  stop();
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>听说表达训练</h1>
      <p class="sub">盲听 · 主动表达 · 完整回忆（自检训练，不计入复习）</p>
    </header>

    <div v-if="pendingSession" class="panel">
      <h2>发现未完成的训练</h2>
      <p class="muted">
        上次模式：{{ MODE_LABELS[pendingSession.mode] }} · 练到第 {{ pendingSession.idx + 1 }} 句 · {{ fmtTime(pendingSession.startedAt) }}
      </p>
      <div class="row" style="flex-wrap: wrap">
        <button class="btn primary" @click="resumeSession">继续上次训练</button>
        <button class="btn" @click="startFresh">重新开始</button>
      </div>
    </div>

    <template v-else>
      <div class="seg seg-review">
        <button :class="{ active: mode === 'listen' }" @click="mode = 'listen'">盲听</button>
        <button :class="{ active: mode === 'speak' }" @click="mode = 'speak'">主动表达</button>
        <button :class="{ active: mode === 'recall' }" @click="mode = 'recall'">完整回忆</button>
      </div>

      <div v-if="mode === 'recall'" class="chips" style="margin-bottom: 10px">
        <span class="muted" style="margin-right: 4px">提示强度：</span>
        <button
          v-for="k in HINT_KINDS"
          :key="k"
          class="chip"
          :class="{ active: hintKind === k }"
          @click="chooseHint(k)"
        >
          {{ HINT_KIND_LABELS[k] }}
        </button>
      </div>

      <div v-if="mode === 'listen'" class="chips" style="margin-bottom: 10px">
        <span class="muted" style="margin-right: 4px">语速：</span>
        <button class="chip" :class="{ active: rate === 1 }" @click="rate = 1">正常 1.0×</button>
        <button class="chip" :class="{ active: rate === 0.6 }" @click="rate = 0.6">慢速 0.6×</button>
      </div>

      <div class="toolbar">
        <input v-model="filters.keyword" class="input" type="search" placeholder="搜索英文 / 中文 / 备注 / 分类 / 场景" />
        <div class="chips">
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
          <button class="chip" :class="{ active: filters.favoriteOnly }" @click="filters.favoriteOnly = !filters.favoriteOnly">⭐ 只看收藏</button>
          <button class="chip" :class="{ active: filters.mastery === '' }" @click="filters.mastery = ''">全部掌握</button>
          <button class="chip" :class="{ active: filters.mastery === 'unset' }" @click="filters.mastery = 'unset'">未设置 {{ masteryStats.unset }}</button>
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
        <div class="chips">
          <button class="chip" :class="{ active: !randomOrder }" @click="randomOrder = false">顺序</button>
          <button class="chip" :class="{ active: randomOrder }" @click="randomOrder = true">随机</button>
        </div>
      </div>

      <div v-if="pool.length === 0" class="empty">没有符合条件的句子，请调整筛选条件。</div>

      <template v-else>
        <div class="muted center" style="margin-bottom: 4px">第 {{ idx + 1 }} / {{ queue.length }} 句</div>

        <div class="flashcard" @click="revealCard">
          <div v-if="face?.prompt" class="prompt">{{ face.prompt }}</div>
          <div v-else-if="!face?.showAnswer" class="hint">🔊 先播放并理解句子，再点「显示答案」核对</div>
          <template v-if="face?.showAnswer">
            <div class="answer">{{ face.answer }}</div>
            <div v-if="face.answerZh" class="note">中文：{{ face.answerZh }}</div>
          </template>
          <div v-else-if="face?.prompt" class="hint">点按卡片或「显示答案」核对</div>
        </div>

        <div class="row" style="flex-wrap: wrap; margin-top: 8px">
          <button class="btn small" :class="{ active: currentIsFavorite }" @click="toggleFav">
            {{ currentIsFavorite ? '⭐ 已收藏' : '☆ 收藏' }}
          </button>
          <button class="btn small" :class="{ active: currentMastery === 'unfamiliar' }" @click="toggleMarkUnfamiliar">
            {{ currentMastery === 'unfamiliar' ? '已标记不熟悉' : '标记为不熟悉' }}
          </button>
        </div>

        <div class="play-bar">
          <button v-if="canPlay && !speechState.speaking" class="btn small primary" @click="playEn">🔊 播放英文</button>
          <button v-if="mode === 'listen' && !speechState.speaking" class="btn small" @click="playContinuous">▶ 连续</button>
          <button v-if="speechState.speaking" class="btn small danger" @click="stop">⏹ 停止</button>
          <button v-if="!face?.showAnswer" class="btn small" @click="revealCard">显示答案</button>
        </div>

        <div class="row" style="flex-wrap: wrap">
          <button class="btn" @click="prev">上一句</button>
          <button class="btn" @click="next">下一句</button>
          <button class="btn primary" @click="completeTraining">✅ 完成本次训练</button>
        </div>

        <p v-if="notice" class="muted">{{ notice }}</p>

        <div class="panel mt">
          <h2>训练说明</h2>
          <p class="muted">
            本训练为自检练习：只播放与揭示，不做对错评分，不计入正式复习统计。
            <template v-if="mode === 'listen'">盲听：先听后理解，再核对原文。</template>
            <template v-else-if="mode === 'speak'">主动表达：看着中文说出英文，再核对标准表达并跟读。</template>
            <template v-else>完整回忆：根据英文提示回忆整句，再核对原文。</template>
          </p>
        </div>
      </template>
    </template>

    <div class="panel mt">
      <h2>最近训练</h2>
      <div v-if="history.length === 0" class="muted">还没有已完成的训练。</div>
      <div v-for="(h, i) in history" :key="i" class="row" style="justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--border)">
        <span>{{ MODE_LABELS[h.mode] }}</span>
        <span class="muted">{{ fmtTime(h.startedAt) }} · {{ h.sentenceCount }} 句</span>
        <button v-if="(h.queueIds?.length ?? 0) > 0" class="btn small" @click="repractice(h)">再练一次</button>
      </div>
    </div>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </section>
</template>
