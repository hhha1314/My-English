<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useSentences } from '@/store/useSentences';
import { loadTopics } from '@/topic';
import {
  collectExpressionGroups,
  collectDialogGroups,
  collectSceneGroups,
  groupByCategory,
  groupByScene,
  groupByTopic,
  searchByKeyword,
  type ExpressionGroup,
} from '@/expressionHub';
import SentenceDetail from '@/components/SentenceDetail.vue';
import type { Sentence } from '@/types';

type Dim = 'scene' | 'category' | 'topic' | 'relation' | 'sceneLink' | 'dialog' | 'keyword';

const store = useSentences();

const route = useRoute();
/** 支持 ?dim=relation 等直接打开对应维度（学习中心「相似 / 同义表达」入口使用）。 */
const DIM_QUERY: Record<string, Dim> = {
  scene: 'scene',
  category: 'category',
  topic: 'topic',
  relation: 'relation',
  similar: 'relation',
  synonym: 'relation',
  sceneLink: 'sceneLink',
  dialog: 'dialog',
  keyword: 'keyword',
};
const queryDim = typeof route.query.dim === 'string' ? DIM_QUERY[route.query.dim] : undefined;
const dim = ref<Dim>(queryDim ?? 'scene');
const keyword = ref('');
const collapsed = ref<Record<string, boolean>>({});
const detailId = ref<number | null>(null);

const byId = computed(() => new Map(store.sentences.map((s) => [s.id!, s] as const)));
const topics = computed(() => loadTopics());

const groups = computed<ExpressionGroup[]>(() => {
  if (dim.value === 'scene') return groupByScene(store.sentences);
  if (dim.value === 'category') return groupByCategory(store.sentences);
  if (dim.value === 'topic') return groupByTopic(store.sentences, topics.value);
  if (dim.value === 'relation') return collectExpressionGroups(store.sentences);
  if (dim.value === 'sceneLink') return collectSceneGroups(store.sentences);
  if (dim.value === 'dialog') return collectDialogGroups(store.sentences);
  return [];
});

const keywordResults = computed<Sentence[]>(() =>
  dim.value === 'keyword' ? searchByKeyword(store.sentences, keyword.value, byId.value) : [],
);

const topicNamesById = computed<Map<number, string[]>>(() => {
  const map = new Map<number, string[]>();
  for (const t of topics.value) {
    for (const id of t.sentenceIds) {
      const list = map.get(id) ?? [];
      list.push(t.name);
      map.set(id, list);
    }
  }
  return map;
});

function isCollapsed(key: string): boolean {
  return collapsed.value[key] ?? false;
}

function toggleCollapse(key: string): void {
  collapsed.value = { ...collapsed.value, [key]: !isCollapsed(key) };
}

function topicNames(s: Sentence): string[] {
  return s.id != null ? topicNamesById.value.get(s.id) ?? [] : [];
}

function openDetail(s: Sentence): void {
  if (s.id != null) detailId.value = s.id;
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>常用表达</h1>
      <p class="sub">从你的句库归纳常用表达（实时计算，不复制数据）</p>
    </header>

    <div class="seg seg-review">
      <button :class="{ active: dim === 'scene' }" @click="dim = 'scene'">按场景</button>
      <button :class="{ active: dim === 'category' }" @click="dim = 'category'">按分类</button>
      <button :class="{ active: dim === 'topic' }" @click="dim = 'topic'">按专题</button>
      <button :class="{ active: dim === 'relation' }" @click="dim = 'relation'">按表达关联</button>
      <button :class="{ active: dim === 'sceneLink' }" @click="dim = 'sceneLink'">场景关联</button>
      <button :class="{ active: dim === 'dialog' }" @click="dim = 'dialog'">对话上下文</button>
      <button :class="{ active: dim === 'keyword' }" @click="dim = 'keyword'">按关键词</button>
    </div>

    <div v-if="dim === 'keyword'" class="toolbar">
      <input v-model="keyword" class="input" type="search" placeholder="搜索英文 / 中文 / 备注 / 分类 / 场景" />
    </div>

    <!-- 关键词结果（平铺列表） -->
    <template v-if="dim === 'keyword'">
      <div v-if="keyword.trim() && keywordResults.length === 0" class="empty">没有匹配的句子。</div>
      <div v-else-if="!keyword.trim()" class="empty">输入关键词开始搜索。</div>
      <div v-for="s in keywordResults" :key="s.id" class="sentence-card" @click="openDetail(s)">
        <div class="en">{{ s.en }}</div>
        <div class="zh">{{ s.zh }}</div>
        <div class="meta">
          <span class="badge">{{ s.category }}</span>
          <span v-for="sc in s.scenes ?? []" :key="sc" class="badge" style="background:#e0f2fe;color:#0369a1">📍 {{ sc }}</span>
          <span v-for="n in topicNames(s)" :key="n" class="badge" style="background:#fef3c7;color:#92400e">🗂 {{ n }}</span>
          <span v-if="s.favorite" class="badge" style="background:#fef9c3;color:#a16207">⭐</span>
        </div>
      </div>
    </template>

    <!-- 分组维度 -->
    <template v-else>
      <div v-if="groups.length === 0" class="empty">
        {{ (dim === 'relation' || dim === 'sceneLink' || dim === 'dialog') ? '还没有可归纳的句子关联（在句库详情里添加相应关联即可）。' : '没有可归纳的句子。' }}
      </div>

      <div v-for="g in groups" :key="g.key" class="panel" style="margin-bottom: 10px">
        <div class="row" style="justify-content: space-between; cursor: pointer" @click="toggleCollapse(g.key)">
          <strong>
            <template v-if="g.kind === 'expression'">🔁 {{ g.label }}</template>
            <template v-else-if="g.kind === 'similar'">≈ {{ g.label }}</template>
            <template v-else-if="g.kind === 'synonym'">≡ {{ g.label }}</template>
            <template v-else-if="g.kind === 'topic'">🗂 {{ g.label }}</template>
            <template v-else-if="g.kind === 'scene'">📍 {{ g.label }}</template>
            <template v-else-if="g.kind === 'scene-link'">🔗 {{ g.label }}</template>
            <template v-else-if="g.kind === 'dialog'">💬 {{ g.label }}</template>
            <template v-else>🏷 {{ g.label }}</template>
          </strong>
          <span class="muted">{{ g.count }} 句 {{ isCollapsed(g.key) ? '▸' : '▾' }}</span>
        </div>

        <template v-if="!isCollapsed(g.key)">
          <router-link
            v-if="g.topicId != null"
            :to="`/topics?topic=${g.topicId}`"
            class="btn small mt"
          >
            进入专题 →
          </router-link>
          <div v-for="s in g.sentences" :key="s.id" class="sentence-card" style="margin-top: 8px" @click="openDetail(s)">
            <div class="en">{{ s.en }}</div>
            <div class="zh">{{ s.zh }}</div>
            <div class="meta">
              <span class="badge">{{ s.category }}</span>
              <span v-for="sc in s.scenes ?? []" :key="sc" class="badge" style="background:#e0f2fe;color:#0369a1">📍 {{ sc }}</span>
              <span v-if="g.kind !== 'topic'" v-for="n in topicNames(s)" :key="n" class="badge" style="background:#fef3c7;color:#92400e">🗂 {{ n }}</span>
              <span v-if="s.sourceSongTitle" class="badge" style="background:#ecfdf5;color:#047857">🎵 {{ s.sourceSongTitle }}</span>
              <span v-if="s.favorite" class="badge" style="background:#fef9c3;color:#a16207">⭐</span>
            </div>
          </div>
        </template>
      </div>
    </template>

    <div class="panel">
      <h2>说明</h2>
      <p class="muted">
        所有表达均来自你的句库，实时归纳、不复制不持久化。同类/相似/同义表达在句库「关联」里建立；点句子可查看关联并跳转。
      </p>
    </div>

    <SentenceDetail :sentence-id="detailId" @close="detailId = null" />
  </section>
</template>
