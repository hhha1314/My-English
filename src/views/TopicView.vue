<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useSentences } from '@/store/useSentences';
import { sentenceMatchesKeyword } from '@/search';
import {
  addSentenceToTopic,
  createTopic,
  deleteTopic,
  loadTopics,
  removeSentenceFromTopic,
  renameTopic,
  type Topic,
} from '@/topic';
import type { Sentence } from '@/types';

const store = useSentences();
const route = useRoute();

const topics = ref<Topic[]>(loadTopics());
const newName = ref('');
const editingId = ref<number | null>(null);
const editName = ref('');
const msg = ref('');
/** 页面内二次确认：先点「删除」变成「确认删除」，再点一次才真正删除（不依赖浏览器原生 confirm）。 */
const deletingId = ref<number | null>(null);

// 专题详情
const qTopic = typeof route.query.topic === 'string' ? Number(route.query.topic) : NaN;
const initialTopicId = Number.isInteger(qTopic) && qTopic > 0 ? qTopic : null;
const selectedId = ref<number | null>(
  initialTopicId != null && topics.value.some((t) => t.id === initialTopicId) ? initialTopicId : null,
);
const showAdd = ref(false);
const searchAdd = ref('');
const addSelected = ref<number[]>([]);

const byId = computed(() => new Map(store.sentences.map((s) => [s.id!, s] as const)));

const selectedTopic = computed<Topic | null>(() => topics.value.find((t) => t.id === selectedId.value) ?? null);

/** 专题已收录句子（按存储顺序解析，跳过已删除的句子）。 */
const topicSentences = computed<Sentence[]>(() => {
  const t = selectedTopic.value;
  if (!t) return [];
  const set = new Set(t.sentenceIds);
  return store.sentences.filter((s) => s.id != null && set.has(s.id));
});

/** 添加界面候选：按关键词搜索句库，最多 50 条。 */
const addCandidates = computed<Sentence[]>(() => {
  const kw = searchAdd.value.trim().toLowerCase();
  let list = store.sentences;
  if (kw) list = list.filter((s) => sentenceMatchesKeyword(s, kw, byId.value));
  return list.slice(0, 50);
});

function reload(): void {
  topics.value = loadTopics();
}

function showMsg(text: string): void {
  msg.value = text;
  window.setTimeout(() => {
    msg.value = '';
  }, 2200);
}

function existingCount(t: Topic): number {
  return t.sentenceIds.filter((id) => byId.value.has(id)).length;
}

// ---- 专题列表操作 ----
function onCreate(): void {
  const name = newName.value.trim();
  if (!name) {
    showMsg('请输入专题名称');
    return;
  }
  if (createTopic(name)) {
    newName.value = '';
    reload();
    showMsg('已新建专题');
  } else {
    showMsg('新建失败：名称无效');
  }
}

function startRename(t: Topic): void {
  deletingId.value = null;
  editingId.value = t.id;
  editName.value = t.name;
}

function cancelRename(): void {
  editingId.value = null;
  editName.value = '';
}

function saveRename(): void {
  const id = editingId.value;
  if (id == null) return;
  const name = editName.value.trim();
  if (!name) {
    showMsg('专题名称不能为空');
    return;
  }
  if (renameTopic(id, name)) {
    cancelRename();
    reload();
    showMsg('已重命名');
  } else {
    showMsg('重命名失败');
  }
}

function onDelete(t: Topic): void {
  if (deletingId.value !== t.id) {
    deletingId.value = t.id;
    showMsg(`再点一次「确认删除」删除专题「${t.name}」（句库句子不会被删除）`);
    return;
  }
  deleteTopic(t.id);
  deletingId.value = null;
  reload();
  showMsg('已删除专题');
}

// ---- 专题详情操作 ----
function openTopic(t: Topic): void {
  deletingId.value = null;
  selectedId.value = t.id;
  showAdd.value = false;
  searchAdd.value = '';
  addSelected.value = [];
}

function openTopicAdd(t: Topic): void {
  deletingId.value = null;
  selectedId.value = t.id;
  showAdd.value = true;
  searchAdd.value = '';
  addSelected.value = [];
}

function backToList(): void {
  selectedId.value = null;
  showAdd.value = false;
  searchAdd.value = '';
  addSelected.value = [];
}

function isInTopic(sentenceId: number): boolean {
  return selectedTopic.value?.sentenceIds.includes(sentenceId) ?? false;
}

function toggleAddSelect(id: number): void {
  if (isInTopic(id)) return; // 已添加不可重复
  const i = addSelected.value.indexOf(id);
  if (i >= 0) addSelected.value.splice(i, 1);
  else addSelected.value.push(id);
}

function confirmAdd(): void {
  const t = selectedTopic.value;
  if (!t || addSelected.value.length === 0) {
    showMsg('请先选择要添加的句子');
    return;
  }
  const count = addSelected.value.length;
  for (const id of addSelected.value) addSentenceToTopic(t.id, id);
  reload();
  addSelected.value = [];
  showAdd.value = false;
  searchAdd.value = '';
  showMsg(`已添加 ${count} 句`);
}

function removeFromTopic(sentenceId: number): void {
  const t = selectedTopic.value;
  if (!t) return;
  removeSentenceFromTopic(t.id, sentenceId);
  reload();
  showMsg('已从专题移除');
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>表达专题</h1>
      <p class="sub">把句子按用途、主题整理成专题</p>
    </header>

    <!-- 列表视图 -->
    <template v-if="!selectedId">
      <div class="panel">
        <h2>新建专题</h2>
        <div class="row">
          <input v-model="newName" class="input" placeholder="专题名称，例如：点餐常用句" @keyup.enter="onCreate" />
          <button class="btn primary" @click="onCreate">新建</button>
        </div>
        <p v-if="msg" class="muted">{{ msg }}</p>
      </div>

      <div class="panel">
        <h2>专题列表</h2>
        <div v-if="topics.length === 0" class="muted">还没有专题，先新建一个吧。</div>
        <div
          v-for="t in topics"
          :key="t.id"
          class="sentence-card"
          style="margin-bottom: 8px; cursor: pointer"
          @click="openTopic(t)"
        >
          <div class="row" style="justify-content: space-between">
            <template v-if="editingId === t.id">
              <input v-model="editName" class="input" style="flex: 1" @click.stop />
              <button class="btn small primary" @click.stop="saveRename">保存</button>
              <button class="btn small" @click.stop="cancelRename">取消</button>
            </template>
            <template v-else>
              <strong>{{ t.name }}</strong>
              <span class="muted">{{ existingCount(t) }} 句</span>
              <span class="row" style="gap: 6px" @click.stop>
                <button class="btn small primary" @click="openTopicAdd(t)">添加句子</button>
                <router-link :to="`/topic-review?topic=${t.id}`" class="btn small">复习</router-link>
                <button class="btn small" @click="startRename(t)">重命名</button>
                <button class="btn small danger" @click="onDelete(t)">
                  {{ deletingId === t.id ? '确认删除' : '删除' }}
                </button>
              </span>
            </template>
          </div>
        </div>
      </div>
    </template>

    <!-- 详情视图 -->
    <template v-else>
      <div class="row" style="justify-content: space-between; margin-bottom: 10px">
        <button class="btn small" @click="backToList">← 返回</button>
      </div>
      <button class="btn primary block" @click="showAdd = !showAdd">＋ 添加句子</button>
      <router-link :to="`/topic-review?topic=${selectedId}`" class="btn block mt">🔁 开始复习</router-link>

      <div class="panel">
        <h2>{{ selectedTopic?.name }}</h2>
        <p class="muted">共 {{ topicSentences.length }} 句</p>

        <div v-if="showAdd" class="panel mt">
          <h2>添加句子</h2>
          <input v-model="searchAdd" class="input" type="search" placeholder="搜索英文 / 中文 / 备注 / 分类 / 场景" />
          <div class="chips mt" style="margin-bottom: 8px">
            <span class="muted">已选 {{ addSelected.length }} 句</span>
          </div>
          <div class="candidate-list mt">
            <button
              v-for="c in addCandidates"
              :key="c.id"
              class="candidate"
              :class="{ disabled: isInTopic(c.id!) }"
              @click="toggleAddSelect(c.id!)"
            >
              <span class="check">{{ isInTopic(c.id!) ? '已添加' : addSelected.includes(c.id!) ? '☑' : '☐' }}</span>
              <span>
                <span class="link-en">{{ c.en }}</span>
                <span class="link-zh">{{ c.zh }}</span>
              </span>
            </button>
            <div v-if="addCandidates.length === 0" class="muted">没有可添加的句子</div>
          </div>
          <div class="row mt" style="flex-wrap: wrap">
            <button class="btn primary" @click="confirmAdd">确认添加（{{ addSelected.length }}）</button>
            <button class="btn" @click="showAdd = false; addSelected = []; searchAdd = ''">取消</button>
          </div>
        </div>

        <div v-if="topicSentences.length === 0" class="muted">这个专题还没有句子，点「＋ 添加句子」。</div>
        <div v-for="s in topicSentences" :key="s.id" class="sentence-card" style="margin-bottom: 8px">
          <div class="en">{{ s.en }}</div>
          <div class="zh">{{ s.zh }}</div>
          <div class="row" style="justify-content: flex-end">
            <button class="btn small danger" @click="removeFromTopic(s.id!)">移除</button>
          </div>
        </div>
      </div>

      <p v-if="msg" class="muted">{{ msg }}</p>
    </template>

    <div class="panel">
      <h2>说明</h2>
      <p class="muted">
        专题只保存句子 ID，不复制句库原文；一个句子可属于多个专题。移除句子仅解除专题关联，不会删除句库原句。
      </p>
    </div>
  </section>
</template>

<style scoped>
.candidate {
  width: 100%;
  display: flex;
  gap: 8px;
  align-items: flex-start;
  text-align: left;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  margin-bottom: 6px;
  cursor: pointer;
}
.candidate.disabled {
  opacity: 0.55;
  cursor: not-allowed;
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
