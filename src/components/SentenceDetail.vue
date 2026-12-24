<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useSentences } from '@/store/useSentences';
import { speak, stop } from '@/speech';
import { copyText } from '@/clipboard';
import { MASTERY_LEVELS, masteryLabel } from '@/sentenceState';
import type { LinkType, MasteryLevel, Sentence, SentenceLink } from '@/types';

const props = defineProps<{ sentenceId: number | null }>();
const emit = defineEmits<{ close: [] }>();

const store = useSentences();

const viewId = ref<number | null>(props.sentenceId);
watch(
  () => props.sentenceId,
  (v) => {
    viewId.value = v;
  },
);

const current = computed<Sentence | null>(() => store.sentences.find((s) => s.id === viewId.value) ?? null);
const currentScenes = computed<string[]>(() => current.value?.scenes ?? []);

const LINK_TYPES: { value: LinkType; label: string }[] = [
  { value: 'scene', label: '场景' },
  { value: 'dialog', label: '对话' },
  { value: 'expression', label: '表达' },
  { value: 'similar', label: '相似表达' },
  { value: 'synonym', label: '同义表达' },
];

function linkLabel(type: LinkType): string {
  return LINK_TYPES.find((t) => t.value === type)?.label ?? type;
}

interface LinkedItem {
  link: SentenceLink;
  sentence: Sentence;
}

const linked = computed<LinkedItem[]>(() => {
  const s = current.value;
  if (!s || !s.links) return [];
  return s.links
    .map((l) => ({ link: l, sentence: store.sentences.find((x) => x.id === l.targetId) }))
    .filter((x): x is LinkedItem => !!x.sentence);
});

const dialogLinks = computed(() =>
  linked.value.filter((x) => x.link.type === 'dialog').sort((a, b) => a.link.order - b.link.order),
);
const otherLinks = computed(() => linked.value.filter((x) => x.link.type !== 'dialog'));

const showAdd = ref(false);
const search = ref('');
const addType = ref<LinkType>('scene');

const candidates = computed<Sentence[]>(() => {
  const s = current.value;
  if (!s) return [];
  const linkedIds = new Set((s.links ?? []).map((l) => l.targetId));
  linkedIds.add(s.id!);
  const kw = search.value.trim().toLowerCase();
  let list = store.sentences.filter((x) => x.id != null && !linkedIds.has(x.id));
  if (kw) list = list.filter((x) => x.en.toLowerCase().includes(kw) || x.zh.toLowerCase().includes(kw));
  return list.slice(0, 50);
});

function goto(id: number): void {
  viewId.value = id;
}

function onClose(): void {
  stop();
  emit('close');
}

async function doAddLink(targetId: number): Promise<void> {
  if (current.value?.id == null) return;
  await store.addLink(current.value.id, targetId, addType.value);
  showAdd.value = false;
  search.value = '';
}

async function doRemoveLink(targetId: number, type: LinkType): Promise<void> {
  if (current.value?.id == null) return;
  await store.removeLink(current.value.id, targetId, type);
}

async function doReorder(targetId: number, dir: 'up' | 'down'): Promise<void> {
  if (current.value?.id == null) return;
  await store.reorderLink(current.value.id, targetId, dir);
}

function playEn(): void {
  if (current.value) speak(current.value.en, 'en-US');
}

function playZh(): void {
  if (current.value) speak(current.value.zh, 'zh-CN');
}

async function toggleFavorite(): Promise<void> {
  if (current.value?.id == null) return;
  await store.toggleFavorite(current.value.id);
}

async function toggleScene(name: string): Promise<void> {
  if (current.value?.id == null) return;
  const cur = current.value.scenes ?? [];
  const next = cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name];
  await store.setScenes(current.value.id, next);
}

async function copyZhEn(): Promise<void> {
  if (!current.value) return;
  await copyText(`${current.value.en}\n${current.value.zh}`);
}

async function setMastery(level: MasteryLevel | null): Promise<void> {
  if (current.value?.id == null) return;
  await store.setMastery(current.value.id, level);
}
</script>

<template>
  <div v-if="current" class="overlay">
    <div class="overlay-panel">
      <header class="overlay-head">
        <button class="btn small" @click="onClose">✕ 关闭</button>
        <div class="row">
          <button class="btn small primary" @click="playEn">🔊 英文</button>
          <button class="btn small" @click="playZh">中文</button>
          <button class="btn small" @click="copyZhEn">📋 中英</button>
          <button class="btn small fav-toggle" :class="{ active: current.favorite }" @click="toggleFavorite">
            {{ current.favorite ? '⭐' : '☆' }}
          </button>
        </div>
      </header>

      <div class="sentence-card">
        <div class="en">{{ current.en }}</div>
        <div class="zh">{{ current.zh }}</div>
        <div v-if="current.note" class="note">📝 {{ current.note }}</div>
        <div v-if="current.sourceType === 'music'" class="note">
          来源：<router-link :to="{ path: '/songs', query: { song: current.sourceSongId } }">
            {{ current.sourceSongTitle }}
          </router-link>
          <span v-if="current.sourceArtist"> · {{ current.sourceArtist }}</span>
        </div>
        <div class="meta">
          <span class="badge">{{ current.category }}</span>
        </div>
      </div>

      <div class="panel">
        <h2>使用场景</h2>
        <div class="chips">
          <button
            v-for="sc in store.scenes"
            :key="sc"
            class="chip"
            :class="{ active: currentScenes.includes(sc) }"
            @click="toggleScene(sc)"
          >
            {{ sc }}
          </button>
        </div>
        <div v-if="currentScenes.length === 0" class="muted">未设置使用场景。</div>
      </div>

      <div class="panel">
        <h2>掌握程度</h2>
        <div class="chips">
          <button
            v-for="m in MASTERY_LEVELS"
            :key="m"
            class="chip"
            :class="{ active: current.mastery === m }"
            @click="setMastery(m)"
          >
            {{ masteryLabel(m) }}
          </button>
        </div>
        <div class="row mt">
          <button v-if="current.mastery" class="btn small" @click="setMastery(null)">取消设置</button>
        </div>
        <div v-if="!current.mastery" class="muted">未设置掌握程度。</div>
      </div>

      <div class="panel">
        <h2>关联句子（{{ linked.length }}）</h2>

        <div v-if="dialogLinks.length" class="link-group">
          <div class="muted">对话关联（按顺序）</div>
          <div v-for="x in dialogLinks" :key="x.sentence.id" class="link-item">
            <div class="link-main" @click="goto(x.sentence.id!)">
              <div class="link-en">{{ x.sentence.en }}</div>
              <div class="link-zh">{{ x.sentence.zh }}</div>
            </div>
            <span class="type-badge dialog">对话</span>
            <span class="link-ops">
              <button class="btn small" @click="doReorder(x.sentence.id!, 'up')">↑</button>
              <button class="btn small" @click="doReorder(x.sentence.id!, 'down')">↓</button>
              <button class="btn small danger" @click="doRemoveLink(x.sentence.id!, 'dialog')">解除</button>
            </span>
          </div>
        </div>

        <div v-if="otherLinks.length" class="link-group">
          <div class="muted">其它关联</div>
          <div v-for="x in otherLinks" :key="x.sentence.id" class="link-item">
            <div class="link-main" @click="goto(x.sentence.id!)">
              <div class="link-en">{{ x.sentence.en }}</div>
              <div class="link-zh">{{ x.sentence.zh }}</div>
            </div>
            <span class="type-badge" :class="x.link.type">{{ linkLabel(x.link.type) }}</span>
            <span class="link-ops">
              <button class="btn small danger" @click="doRemoveLink(x.sentence.id!, x.link.type)">解除</button>
            </span>
          </div>
        </div>

        <div v-if="linked.length === 0" class="muted">还没有关联句子。</div>

        <button class="btn primary block mt" @click="showAdd = !showAdd">＋ 添加关联</button>

        <div v-if="showAdd" class="panel mt">
          <div class="chips">
            <button
              v-for="t in LINK_TYPES"
              :key="t.value"
              class="chip"
              :class="{ active: addType === t.value }"
              @click="addType = t.value"
            >
              {{ t.label }}
            </button>
          </div>
          <input v-model="search" class="input mt" type="search" placeholder="搜索要关联的句子" />
          <div class="candidate-list mt">
            <button v-for="c in candidates" :key="c.id" class="candidate" @click="doAddLink(c.id!)">
              <div class="link-en">{{ c.en }}</div>
              <div class="link-zh">{{ c.zh }}</div>
            </button>
            <div v-if="candidates.length === 0" class="muted">没有可关联的句子</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
