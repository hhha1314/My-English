<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useSentences } from '@/store/useSentences';
import { buildExpressionQueue } from '@/expressionTrain';
import { filterByTopic, getTopicById, summarizeTopicResult, type TopicMark } from '@/topic';
import type { Sentence } from '@/types';

const store = useSentences();
const route = useRoute();

const topicId = computed<number | null>(() => {
  const q = route.query.topic;
  const n = typeof q === 'string' ? Number(q) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
});

const topic = computed(() => (topicId.value != null ? getTopicById(topicId.value) : null));
const pool = computed<Sentence[]>(() => filterByTopic(store.sentences, topic.value));

const queue = ref<Sentence[]>([]);
const idx = ref(0);
const revealed = ref(false);
const randomOrder = ref(false);
const ended = ref(false);
const marks = reactive<Record<number, TopicMark>>({});

const current = computed<Sentence | null>(() => queue.value[idx.value] ?? null);
const summary = computed(() => summarizeTopicResult(marks, queue.value.length));

function clearMarks(): void {
  Object.keys(marks).forEach((k) => delete marks[Number(k)]);
}

function rebuild(random = randomOrder.value): void {
  queue.value = buildExpressionQueue(pool.value, random);
  idx.value = 0;
  revealed.value = false;
  ended.value = false;
  clearMarks();
}

watch(pool, () => rebuild(), { immediate: true });

function currentMark(): TopicMark | undefined {
  const c = current.value;
  return c && c.id != null ? marks[c.id] : undefined;
}

function mark(m: TopicMark): void {
  const c = current.value;
  if (!c || c.id == null) return;
  marks[c.id] = m;
}

function next(): void {
  if (queue.value.length === 0) return;
  idx.value = (idx.value + 1) % queue.value.length;
  revealed.value = false;
}

function prev(): void {
  if (queue.value.length === 0) return;
  idx.value = (idx.value - 1 + queue.value.length) % queue.value.length;
  revealed.value = false;
}

function toggleRandom(): void {
  randomOrder.value = !randomOrder.value;
  rebuild(randomOrder.value);
}

function endPractice(): void {
  ended.value = true;
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>专题复习</h1>
      <p class="sub">{{ topic?.name ?? '专题' }}（自检练习，不计入正式复习）</p>
    </header>

    <div v-if="pool.length === 0" class="empty">这个专题还没有句子，请先在「表达专题」里添加句子。</div>

    <template v-else>
      <div class="row" style="justify-content: space-between; margin-bottom: 10px">
        <router-link to="/topics" class="btn small">← 返回专题</router-link>
        <button class="btn small" :class="{ primary: randomOrder }" @click="toggleRandom">随机练习</button>
      </div>

      <template v-if="ended">
        <div class="panel">
          <h2>本次练习结果</h2>
          <div class="stat-grid">
            <div class="stat-card"><div class="stat-num">{{ summary.total }}</div><div class="stat-label">总句数</div></div>
            <div class="stat-card"><div class="stat-num">{{ summary.known }}</div><div class="stat-label">会</div></div>
            <div class="stat-card"><div class="stat-num">{{ summary.again }}</div><div class="stat-label">还需练</div></div>
            <div class="stat-card"><div class="stat-num">{{ summary.unmarked }}</div><div class="stat-label">未标记</div></div>
          </div>
          <button class="btn primary block mt" @click="rebuild()">重新开始</button>
        </div>
      </template>

      <template v-else>
        <div class="muted center" style="margin-bottom: 4px">第 {{ idx + 1 }} / {{ queue.length }} 句</div>

        <div class="flashcard" @click="revealed = true">
          <div class="prompt">{{ current?.en }}</div>
          <template v-if="revealed">
            <div class="answer">{{ current?.zh }}</div>
            <div v-if="current?.note" class="note">📝 {{ current.note }}</div>
          </template>
          <div v-else class="hint">点按卡片或「查看中文」显示释义</div>
        </div>

        <div class="play-bar">
          <button v-if="!revealed" class="btn small primary" @click="revealed = true">查看中文</button>
          <button
            class="btn small"
            :class="{ primary: currentMark() === 'known' }"
            @click="mark('known')"
          >
            ✓ 会
          </button>
          <button
            class="btn small"
            :class="{ primary: currentMark() === 'again' }"
            @click="mark('again')"
          >
            ✗ 还需练
          </button>
        </div>

        <div class="row" style="flex-wrap: wrap">
          <button class="btn" @click="prev">上一句</button>
          <button class="btn" @click="next">下一句</button>
          <button class="btn primary" @click="endPractice">结束练习</button>
        </div>
      </template>

      <div class="panel mt">
        <h2>说明</h2>
        <p class="muted">
          专题复习只读取当前专题的有效句子，逐句自检；标记「会 / 还需练」仅记录本次会话，不写入正式复习、掌握程度或任何学习数据。
        </p>
      </div>
    </template>
  </section>
</template>
