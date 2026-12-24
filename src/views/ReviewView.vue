<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useSentences } from '@/store/useSentences';
import { useTrainings } from '@/store/useTrainings';
import { pause, playQueue, resume, speak, speechState, stop } from '@/speech';
import { buildSceneQueue, filterByScene, type ScenePracticeOrder } from '@/scenes';
import { distinctSourceSongs, filterBySong } from '@/musicImport';
import { resolveTrainingSentences } from '@/training';
import {
  buildFavoriteQueue,
  canContinuousPlayAudio,
  canPlayReviewAudio,
  countByMastery,
  filterByMastery,
  filterFavorite,
  filterNewDue,
  filterReviewDue,
  filterWrong,
  getReviewCardFace,
  isMasteryLevel,
  MASTERY_LEVELS,
  masteryLabel,
  type FavoritePracticeMode,
  type ReviewDirection,
} from '@/sentenceState';
import type { MasteryLevel, ReviewGrade, Sentence, TrainingType } from '@/types';

const store = useSentences();
const trainings = useTrainings();
const route = useRoute();

type Mode = 'due' | 'new' | 'random' | 'category' | 'wrong' | 'favorite' | 'scene' | 'song' | 'mastery' | 'history';
const mode = ref<Mode>(
  route.query.mode === 'favorite' ? 'favorite'
  : route.query.mode === 'scene' ? 'scene'
  : route.query.mode === 'song' ? 'song'
  : route.query.mode === 'mastery' ? 'mastery'
  : route.query.mode === 'history' ? 'history'
  : 'due',
);
const direction = ref<ReviewDirection>('en-zh');
const category = ref('');
const favoriteSub = ref<FavoritePracticeMode>('random');
const sceneFilter = ref<string>(typeof route.query.scene === 'string' ? route.query.scene : '');
const sceneSub = ref<ScenePracticeOrder>('order');
const songQuery = typeof route.query.song === 'string' ? Number(route.query.song) : NaN;
const songFilter = ref<number | null>(Number.isFinite(songQuery) && songQuery > 0 ? songQuery : null);
const songFavoriteOnly = ref(false);
const masteryQuery = typeof route.query.mastery === 'string' ? route.query.mastery : '';
const masteryFilter = ref<MasteryLevel | null>(isMasteryLevel(masteryQuery) ? masteryQuery : null);
const historyQuery = typeof route.query.training === 'string' ? Number(route.query.training) : NaN;
const historyTrainingId = ref<number | null>(Number.isFinite(historyQuery) && historyQuery > 0 ? historyQuery : null);
const trainingId = ref<number | null>(null);
const visitedIds = ref(new Set<number>());
const trainingType = ref<TrainingType | null>(null);
const trainingScopeName = ref('');
const queue = ref<Sentence[]>([]);
const idx = ref(0);
const revealed = ref(false);
const done = ref(false);
const toast = ref('');
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(msg: string): void {
  toast.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
  }, 2200);
}

const current = computed<Sentence | null>(() => queue.value[idx.value] ?? null);
const progress = computed(() =>
  queue.value.length === 0 ? 0 : Math.min(idx.value + 1, queue.value.length),
);

/** 当前卡片内容（错句本始终双语，不受方向影响）。 */
const face = computed(() =>
  current.value
    ? getReviewCardFace(current.value, direction.value, revealed.value, mode.value === 'wrong')
    : null,
);

/** 中→英模式下，未揭示答案前禁止播放英文。 */
const canPlayAudio = computed(
  () =>
    !!current.value &&
    canPlayReviewAudio(direction.value, revealed.value, mode.value === 'wrong'),
);

/** 中→英模式不提供连续播放，避免提前播放后续句子的英文答案。 */
const allowContinuousAudio = computed(() =>
  canContinuousPlayAudio(direction.value, mode.value === 'wrong'),
);

/** 各模式可用数量（与实际队列构建规则一致；分类为当前所选分类的句子数）。 */
const modeCounts = computed(() => {
  const now = Date.now();
  const all = store.sentences;
  return {
    due: filterReviewDue(all, now).length,
    new: filterNewDue(all, now).length,
    random: Math.min(10, all.length),
    category: category.value ? all.filter((s) => s.category === category.value).length : 0,
    wrong: filterWrong(all).length,
    favorite: filterFavorite(all).length,
    scene: all.filter((s) => (s.scenes ?? []).length > 0).length,
    song: all.filter((s) => s.sourceType === 'music').length,
    mastery: all.filter((s) => s.mastery != null).length,
  };
});

const favoriteEmpty = computed(() => modeCounts.value.favorite === 0);
const usedSceneList = computed(() =>
  store.scenes.filter((n) => filterByScene(store.sentences, n).length > 0),
);
const songList = computed(() => distinctSourceSongs(store.sentences));
const currentSongTitle = computed(() => songList.value.find((m) => m.id === songFilter.value)?.title ?? '');
const masteryStats = computed(() => countByMastery(store.sentences));
const masterySetCount = computed(() => masteryStats.value.unfamiliar + masteryStats.value.basic + masteryStats.value.mastered);
const historyRecord = computed(() => (historyTrainingId.value != null ? trainings.records.find((r) => r.id === historyTrainingId.value) ?? null : null));
const historyMissing = computed(() => (historyRecord.value ? resolveTrainingSentences(historyRecord.value, store.sentences).missing : 0));
const noScore = computed(() => mode.value === 'favorite' || mode.value === 'scene' || mode.value === 'song' || mode.value === 'mastery' || mode.value === 'history');

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function currentTrainingScope(): { type: TrainingType; scopeName: string } | null {
  if (mode.value === 'favorite') {
    const name = favoriteSub.value === 'category' && category.value ? `收藏·${category.value}` : '收藏·随机';
    return { type: 'favorite', scopeName: name };
  }
  if (mode.value === 'scene') return { type: 'scene', scopeName: sceneFilter.value || '场景' };
  if (mode.value === 'song') return { type: 'song', scopeName: currentSongTitle.value || '歌曲' };
  if (mode.value === 'mastery') return { type: 'mastery', scopeName: masteryFilter.value ? masteryLabel(masteryFilter.value) : '掌握程度' };
  if (mode.value === 'history') {
    const rec = historyRecord.value;
    return rec ? { type: rec.type, scopeName: `复练·${rec.scopeName}` } : null;
  }
  return null;
}

function markVisited() {
  if (trainingId.value == null) return;
  const c = current.value;
  if (c && c.id != null) visitedIds.value.add(c.id);
}

async function startTrainingIfApplicable() {
  const scope = currentTrainingScope();
  if (!scope || queue.value.length === 0) {
    trainingId.value = null;
    return;
  }
  const changed = trainingId.value != null && (trainingType.value !== scope.type || trainingScopeName.value !== scope.scopeName);
  if (trainingId.value == null || changed) {
    trainingType.value = scope.type;
    trainingScopeName.value = scope.scopeName;
    try {
      trainingId.value = await trainings.startTraining({ type: scope.type, scopeName: scope.scopeName, sentenceIds: queue.value.map((s) => s.id!) });
      visitedIds.value = new Set();
    } catch (e) {
      trainingId.value = null;
      window.alert('训练记录保存失败：' + (e instanceof Error ? e.message : String(e)));
      return;
    }
  }
  markVisited();
}

async function completeTraining() {
  if (trainingId.value == null) return;
  markVisited();
  const count = visitedIds.value.size;
  try {
    await trainings.completeTraining(trainingId.value, count);
    trainingId.value = null;
    showToast(`已完成本次训练，共练习 ${count} 句`);
  } catch (e) {
    showToast('完成训练失败：' + (e instanceof Error ? e.message : String(e)));
  }
}

async function build() {
  stop();
  const now = Date.now();
  let list: Sentence[];
  if (mode.value === 'due') list = filterReviewDue(store.sentences, now);
  else if (mode.value === 'new') list = filterNewDue(store.sentences, now);
  else if (mode.value === 'random') list = shuffle(store.sentences).slice(0, 10);
  else if (mode.value === 'category') list = store.sentences.filter((s) => s.category === category.value);
  else if (mode.value === 'wrong') list = filterWrong(store.sentences);
  else if (mode.value === 'scene') list = buildSceneQueue(store.sentences, sceneFilter.value, sceneSub.value);
  else if (mode.value === 'song') {
    list = songFilter.value == null ? [] : filterBySong(store.sentences, songFilter.value);
    if (songFavoriteOnly.value) list = list.filter((s) => s.favorite === true);
  }
  else if (mode.value === 'mastery') {
    list = masteryFilter.value == null ? [] : filterByMastery(store.sentences, masteryFilter.value);
  }
  else if (mode.value === 'history') {
    if (!historyRecord.value) {
      list = [];
      window.alert('训练记录不存在。');
    } else {
      const res = resolveTrainingSentences(historyRecord.value, store.sentences);
      list = res.sentences;
      if (res.sentences.length === 0 && historyRecord.value.sentenceIds.length > 0) {
        window.alert('本次训练的句子已全部删除，无法重新练习。');
      }
    }
  }
  else list = buildFavoriteQueue(store.sentences, favoriteSub.value, category.value);
  queue.value = list;
  idx.value = 0;
  revealed.value = false;
  done.value = false;
  await startTrainingIfApplicable();
}

/** 切换复习模式：立即按新模式重建队列，避免残留旧队列内容。 */
function switchMode(m: Mode) {
  mode.value = m;
  stop();
  build();
}

/** 切换记忆方向：错句本双语显示不受影响。 */
function switchDirection(d: ReviewDirection) {
  if (direction.value === d) return;
  direction.value = d;
  if (mode.value === 'wrong') return;
  stop();
  revealed.value = false;
}

/** 点按卡片揭示/隐藏答案；中→英隐藏时停止英文播放。 */
function toggleReveal() {
  if (mode.value === 'wrong' || !current.value) return;
  revealed.value = !revealed.value;
  if (revealed.value) markVisited();
  if (!revealed.value) stop();
}

/** 在队列内切换句子（不评分，不改变复习算法）。 */
function goTo(i: number) {
  if (queue.value.length === 0) return;
  stop();
  idx.value = ((i % queue.value.length) + queue.value.length) % queue.value.length;
  revealed.value = false;
  markVisited();
}

function next() {
  goTo(idx.value + 1);
}

function prev() {
  goTo(idx.value - 1);
}

function random() {
  if (queue.value.length <= 1) return;
  stop();
  let n = idx.value;
  while (n === idx.value) n = Math.floor(Math.random() * queue.value.length);
  idx.value = n;
  revealed.value = false;
  markVisited();
}

function playEn() {
  if (!current.value || !canPlayAudio.value) return;
  stop();
  speak(current.value.en, 'en-US');
}

function playContinuous() {
  if (!allowContinuousAudio.value || !canPlayAudio.value) return;
  if (queue.value.length === 0 || idx.value >= queue.value.length) return;
  const items = queue.value.slice(idx.value).map((s) => ({ text: s.en, lang: 'en-US' as const }));
  playQueue(items);
}

async function grade(g: ReviewGrade) {
  stop();
  const s = current.value;
  if (!s || s.id == null) return;
  if (mode.value === 'due' || mode.value === 'new') await store.review(s.id, g);
  else if (mode.value === 'wrong') await store.practice(s.id, g, 'wrong');
  else if (!noScore.value) await store.practice(s.id, g);
  // 收藏/场景专项复习为独立练习：不评分、不写入任何进度（不改 SM-2 / reviewTotal / wrongCount）。
  revealed.value = false;
  if (idx.value + 1 >= queue.value.length) {
    done.value = true;
    idx.value = queue.value.length;
  } else {
    idx.value += 1;
  }
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>复习</h1>
      <p class="sub">到期 · 新句 · 随机 · 分类 · 错句 · 收藏 · 场景 · 歌曲 · 掌握</p>
    </header>

    <div class="seg seg-dir" role="group" aria-label="记忆方向">
      <button :class="{ active: direction === 'en-zh' }" @click="switchDirection('en-zh')">
        英 → 中
      </button>
      <button :class="{ active: direction === 'zh-en' }" @click="switchDirection('zh-en')">
        中 → 英
      </button>
    </div>

    <div class="seg seg-review">
      <button :class="{ active: mode === 'due' }" @click="switchMode('due')">
        到期复习 <span class="seg-count">{{ modeCounts.due }}</span>
      </button>
      <button :class="{ active: mode === 'new' }" @click="switchMode('new')">
        新句学习 <span class="seg-count">{{ modeCounts.new }}</span>
      </button>
      <button :class="{ active: mode === 'random' }" @click="switchMode('random')">
        随机 <span class="seg-count">{{ modeCounts.random }}</span>
      </button>
      <button :class="{ active: mode === 'category' }" @click="switchMode('category')">
        分类 <span class="seg-count">{{ modeCounts.category }}</span>
      </button>
      <button :class="{ active: mode === 'wrong' }" @click="switchMode('wrong')">
        错句 <span class="seg-count">{{ modeCounts.wrong }}</span>
      </button>
      <button :class="{ active: mode === 'favorite' }" @click="switchMode('favorite')">
        收藏 <span class="seg-count">{{ modeCounts.favorite }}</span>
      </button>
      <button :class="{ active: mode === 'scene' }" @click="switchMode('scene')">
        场景 <span class="seg-count">{{ modeCounts.scene }}</span>
      </button>
      <button :class="{ active: mode === 'song' }" @click="switchMode('song')">
        歌曲 <span class="seg-count">{{ modeCounts.song }}</span>
      </button>
      <button :class="{ active: mode === 'mastery' }" @click="switchMode('mastery')">
        掌握 <span class="seg-count">{{ modeCounts.mastery }}</span>
      </button>
    </div>

    <div v-if="mode === 'favorite'" class="seg seg-dir" role="group" aria-label="收藏复习方式">
      <button :class="{ active: favoriteSub === 'random' }" @click="favoriteSub = 'random'; build()">
        随机练习
      </button>
      <button :class="{ active: favoriteSub === 'category' }" @click="favoriteSub = 'category'; build()">
        按分类
      </button>
    </div>

    <div v-if="mode === 'scene'" class="toolbar">
      <div class="chips">
        <button
          v-for="sc in usedSceneList"
          :key="sc"
          class="chip"
          :class="{ active: sceneFilter === sc }"
          @click="sceneFilter = sc; build()"
        >
          📍 {{ sc }}
        </button>
      </div>
    </div>

    <div v-if="mode === 'scene'" class="seg seg-dir" role="group" aria-label="场景练习方式">
      <button :class="{ active: sceneSub === 'order' }" @click="sceneSub = 'order'; build()">顺序</button>
      <button :class="{ active: sceneSub === 'random' }" @click="sceneSub = 'random'; build()">随机</button>
    </div>

    <div v-if="mode === 'song'" class="toolbar">
      <div class="chips">
        <button
          v-for="m in songList"
          :key="m.id"
          class="chip"
          :class="{ active: songFilter === m.id }"
          @click="songFilter = m.id; build()"
        >
          🎵 {{ m.title }} <span class="seg-count">{{ m.count }}</span>
        </button>
      </div>
      <div class="row">
        <button class="btn small" :class="{ primary: songFavoriteOnly }" @click="songFavoriteOnly = !songFavoriteOnly; build()">
          {{ songFavoriteOnly ? '★ 只看收藏' : '☆ 只看收藏' }}
        </button>
      </div>
    </div>

    <div v-if="mode === 'mastery'" class="toolbar">
      <div class="chips">
        <button
          v-for="m in MASTERY_LEVELS"
          :key="m"
          class="chip"
          :class="{ active: masteryFilter === m }"
          @click="masteryFilter = m; build()"
        >
          {{ masteryLabel(m) }} <span class="seg-count">{{ masteryStats[m] }}</span>
        </button>
      </div>
    </div>

    <div v-if="mode === 'category' || (mode === 'favorite' && favoriteSub === 'category')" class="toolbar">
      <div class="chips">
        <button
          v-for="c in store.categories"
          :key="c"
          class="chip"
          :class="{ active: category === c }"
          @click="category = c; build()"
        >
          {{ c }}
        </button>
      </div>
    </div>

    <div v-if="mode === 'wrong' && queue.length === 0" class="empty">暂无需要重练的错句</div>
    <div v-else-if="mode === 'favorite' && favoriteEmpty" class="empty">还没有收藏句子，去句库点击 ⭐ 收藏吧。</div>
    <div v-else-if="mode === 'scene' && usedSceneList.length === 0" class="empty">还没有句子设置使用场景。</div>
    <div v-else-if="mode === 'song' && songList.length === 0" class="empty">还没有音乐来源的句子。</div>
    <div v-else-if="mode === 'mastery' && masterySetCount === 0" class="empty">还没有设置掌握程度的句子。</div>
    <button v-else-if="queue.length === 0 || done" class="btn primary block" @click="build">
      {{ done ? '再来一组' : '开始复习' }}
    </button>

    <template v-else>
      <div v-if="mode === 'scene'" class="muted center" style="margin-bottom: 4px">
        📍 {{ sceneFilter }} · 共 {{ queue.length }} 句
      </div>
      <div v-if="mode === 'song'" class="muted center" style="margin-bottom: 4px">
        🎵 {{ currentSongTitle }} · 共 {{ queue.length }} 句
      </div>
      <div v-if="mode === 'mastery'" class="muted center" style="margin-bottom: 4px">
        📊 {{ masteryFilter ? masteryLabel(masteryFilter) : '' }} · 共 {{ queue.length }} 句
      </div>
      <div v-if="mode === 'history'" class="muted center" style="margin-bottom: 4px">
        📋 {{ historyRecord?.scopeName }} · 共 {{ queue.length }} 句<template v-if="historyMissing > 0">（缺失 {{ historyMissing }} 句）</template>
      </div>
      <div class="muted center" style="margin-bottom: 8px">第 {{ progress }} / {{ queue.length }} 句</div>

      <div class="flashcard" @click="toggleReveal">
        <span
          v-if="mode === 'wrong'"
          class="badge"
          style="background:#fee2e2;color:#b91c1c;margin-bottom:8px"
        >
          错 {{ current?.wrongCount ?? 0 }} 次
        </span>
        <div class="prompt">{{ face?.prompt }}</div>
        <template v-if="face?.showAnswer">
          <div class="answer">{{ face.answer }}</div>
          <div v-if="current?.note" class="note">📝 {{ current.note }}</div>
          <div v-if="(current?.scenes ?? []).length" class="note">📍 {{ (current?.scenes ?? []).join(' · ') }}</div>
        </template>
        <div v-else class="hint">{{ face?.hint }}</div>
      </div>

      <div class="play-bar">
        <template v-if="canPlayAudio">
          <button class="btn small primary" @click="playEn">🔊 播放</button>
          <button v-if="allowContinuousAudio" class="btn small" @click="playContinuous">▶ 连续</button>
          <button v-if="speechState.speaking && !speechState.paused" class="btn small" @click="pause">⏸ 暂停</button>
          <button v-else-if="speechState.paused" class="btn small" @click="resume">▶ 继续</button>
          <button v-if="speechState.speaking" class="btn small danger" @click="stop">⏹ 停止</button>
        </template>
        <span v-else class="muted">点按卡片揭示答案后可播放英文</span>
      </div>

      <div class="row" style="flex-wrap: wrap; margin-bottom: 12px">
        <button class="btn small" @click="prev">上一句</button>
        <button class="btn small" @click="next">下一句</button>
        <button class="btn small" @click="random">随机</button>
      </div>

      <div v-if="!noScore" class="grade-grid">
        <button class="grade-btn again" @click="grade('again')">Forgot</button>
        <button class="grade-btn hard" @click="grade('hard')">Difficult</button>
        <button class="grade-btn good" @click="grade('good')">Remembered</button>
        <button class="grade-btn easy" @click="grade('easy')">Easy</button>
      </div>
      <div v-else class="row" style="flex-wrap: wrap">
        <button class="btn block" @click="build">🔀 再来一组</button>
        <button v-if="trainingId != null" class="btn primary block" @click="completeTraining">✅ 完成本次训练</button>
      </div>
    </template>

    <div v-if="toast" class="toast">{{ toast }}</div>
  </section>
</template>
