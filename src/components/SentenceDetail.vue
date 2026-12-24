<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useSentences } from '@/store/useSentences';
import { speak, stop } from '@/speech';
import { copyText } from '@/clipboard';
import { MASTERY_LEVELS, masteryLabel } from '@/sentenceState';
import { linkCandidates } from '@/sentenceLinks';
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
const OTHER_LINK_ORDER: LinkType[] = ['similar', 'synonym', 'expression', 'scene'];
const otherLinkGroups = computed(() =>
  OTHER_LINK_ORDER.map((t) => ({
    type: t,
    label: linkLabel(t),
    items: otherLinks.value.filter((x) => x.link.type === t),
  })).filter((g) => g.items.length > 0),
);

const showAdd = ref(false);
const search = ref('');
const addType = ref<LinkType>('scene');
const addSelected = ref<number[]>([]);
const addMsg = ref('');

const candidates = computed<Sentence[]>(() => {
  const s = current.value;
  if (!s || s.id == null) return [];
  return linkCandidates(store.sentences, s.id, s.links, addType.value, search.value).slice(0, 50);
});

// 切换查看的句子 / 关联类型 / 打开面板时，清掉上一次的勾选与提示
watch(viewId, () => {
  addSelected.value = [];
  addMsg.value = '';
});
watch(addType, () => {
  addSelected.value = [];
  addMsg.value = '';
});

function goto(id: number): void {
  viewId.value = id;
}

function onClose(): void {
  stop();
  emit('close');
}

/** 批量添加：把当前勾选的多个句子按 addType 一次性与当前句子建立关联（双向）。 */
async function confirmAddLinks(): Promise<void> {
  const cur = current.value;
  if (!cur || cur.id == null) return;
  if (addSelected.value.length === 0) {
    addMsg.value = '请先勾选要关联的句子';
    return;
  }
  const type = addType.value;
  const n = await store.addLinks(cur.id, addSelected.value.slice(), type);
  addSelected.value = [];
  addMsg.value = n > 0 ? `已添加 ${n} 句（${linkLabel(type)}）` : '这些句子已建立过同类关联';
}

function toggleCandidate(id: number): void {
  const i = addSelected.value.indexOf(id);
  if (i >= 0) addSelected.value.splice(i, 1);
  else addSelected.value.push(id);
}

function chooseAddType(t: LinkType): void {
  addType.value = t;
  addSelected.value = [];
  addMsg.value = '';
}

function toggleAddPanel(): void {
  showAdd.value = !showAdd.value;
  addSelected.value = [];
  addMsg.value = '';
  if (!showAdd.value) search.value = '';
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
          <div v-for="g in otherLinkGroups" :key="g.type" class="link-group">
            <div class="muted">{{ g.label }}（{{ g.items.length }}）</div>
            <div v-for="x in g.items" :key="`${x.sentence.id}-${x.link.type}`" class="link-item">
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
        </div>

        <div v-if="linked.length === 0" class="muted">还没有关联句子。</div>

        <button class="btn primary block mt" @click="toggleAddPanel">＋ 添加关联</button>

        <div v-if="showAdd" class="panel mt">
          <div class="chips">
            <button
              v-for="t in LINK_TYPES"
              :key="t.value"
              class="chip"
              :class="{ active: addType === t.value }"
              @click="chooseAddType(t.value)"
            >
              {{ t.label }}
            </button>
          </div>
          <p class="muted">
            当前类型：{{ linkLabel(addType) }} · 可勾选多个句子批量建立关联；建立后可继续勾选再添加。
            同一句子可分别建立「相似表达」「同义表达」等不同类型。
          </p>
          <input v-model="search" class="input mt" type="search" placeholder="搜索要关联的句子" />
          <div class="candidate-list mt">
            <button
              v-for="c in candidates"
              :key="c.id"
              class="candidate"
              :class="{ active: addSelected.includes(c.id!) }"
              @click="toggleCandidate(c.id!)"
            >
              <span class="check">{{ addSelected.includes(c.id!) ? '☑' : '☐' }}</span>
              <span>
                <span class="link-en">{{ c.en }}</span>
                <span class="link-zh">{{ c.zh }}</span>
              </span>
            </button>
            <div v-if="candidates.length === 0" class="muted">没有可关联的句子（已建立过「{{ linkLabel(addType) }}」的句子不会重复出现）</div>
          </div>
          <div class="row mt" style="flex-wrap: wrap">
            <button class="btn primary" @click="confirmAddLinks">确认添加（{{ addSelected.length }}）</button>
            <button class="btn" @click="addSelected = []">取消勾选</button>
          </div>
          <p v-if="addMsg" class="muted">{{ addMsg }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.candidate {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  width: 100%;
}
.candidate.active {
  border-color: var(--primary);
}
.candidate .check {
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--muted);
}
.candidate .link-en {
  display: block;
  font-size: 15px;
  font-weight: 600;
}
.candidate .link-zh {
  display: block;
  font-size: 13px;
  color: var(--muted);
}
</style>
