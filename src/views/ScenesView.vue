<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSentences } from '@/store/useSentences';
import { speak } from '@/speech';
import { filterByScene, filterUnassigned, PRESET_SCENES } from '@/scenes';
import SentenceDetail from '@/components/SentenceDetail.vue';

const UNASSIGNED = '__unassigned__';

const store = useSentences();
const activeScene = ref('');
const showManage = ref(false);
const newScene = ref('');
const detailId = ref<number | null>(null);

const sceneList = computed(() =>
  store.scenes.map((name) => ({
    name,
    count: filterByScene(store.sentences, name).length,
    isPreset: PRESET_SCENES.includes(name),
  })),
);

const unassignedCount = computed(() => filterUnassigned(store.sentences).length);

const sceneSentences = computed(() => {
  if (!activeScene.value) return [];
  if (activeScene.value === UNASSIGNED) return filterUnassigned(store.sentences);
  return filterByScene(store.sentences, activeScene.value);
});

async function removeFromScene(id: number) {
  const s = store.sentences.find((x) => x.id === id);
  if (!s || !activeScene.value || activeScene.value === UNASSIGNED) return;
  await store.setScenes(id, (s.scenes ?? []).filter((x) => x !== activeScene.value));
}

async function addScene() {
  const n = newScene.value.trim();
  if (!n) return;
  if (store.scenes.includes(n)) {
    window.alert('该场景已存在');
    return;
  }
  await store.addScene(n);
  newScene.value = '';
}

async function renameScene(oldName: string) {
  const n = window.prompt('新场景名', oldName);
  if (!n) return;
  const nn = n.trim();
  if (!nn || nn === oldName) return;
  if (store.scenes.includes(nn)) {
    window.alert('该场景已存在');
    return;
  }
  await store.renameScene(oldName, nn);
  if (activeScene.value === oldName) activeScene.value = nn;
}

async function deleteScene(name: string) {
  const count = filterByScene(store.sentences, name).length;
  const msg = count > 0 ? `删除场景「${name}」？将从 ${count} 句句子中移除该场景。` : `删除场景「${name}」？`;
  if (!window.confirm(msg)) return;
  await store.removeScene(name);
  if (activeScene.value === name) activeScene.value = '';
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>使用场景</h1>
      <p class="sub">共 {{ store.scenes.length }} 个场景 · 未设置 {{ unassignedCount }} 句</p>
    </header>

    <div class="toolbar">
      <div class="row">
        <button class="btn" @click="showManage = !showManage">⚙ 管理场景</button>
      </div>
      <div class="chips">
        <button class="chip" :class="{ active: activeScene === UNASSIGNED }" @click="activeScene = UNASSIGNED">
          未设置场景 <span class="seg-count">{{ unassignedCount }}</span>
        </button>
        <button
          v-for="sc in sceneList"
          :key="sc.name"
          class="chip"
          :class="{ active: activeScene === sc.name }"
          @click="activeScene = sc.name"
        >
          📍 {{ sc.name }} <span class="seg-count">{{ sc.count }}</span>
        </button>
      </div>
    </div>

    <div v-if="showManage" class="panel">
      <h2>管理场景</h2>
      <div class="cat-manage-list">
        <div v-for="sc in sceneList" :key="sc.name" class="cat-manage-item">
          <span class="badge">{{ sc.name }}</span>
          <span class="muted">{{ sc.count }} 句</span>
          <span v-if="sc.isPreset" class="muted">预设</span>
          <template v-else>
            <button class="btn small" @click="renameScene(sc.name)">改名</button>
            <button class="btn small danger" @click="deleteScene(sc.name)">删除</button>
          </template>
        </div>
      </div>
      <div class="row mt">
        <input v-model="newScene" class="input" placeholder="新场景名称" />
        <button class="btn" @click="addScene">添加</button>
      </div>
    </div>

    <div v-if="activeScene && activeScene !== UNASSIGNED" class="row" style="margin-bottom: 12px">
      <router-link :to="`/review?mode=scene&scene=${encodeURIComponent(activeScene)}`" class="btn primary">
        🔁 复习此场景
      </router-link>
    </div>

    <div v-if="!activeScene" class="empty">点击上方场景，查看该场景下的句子。</div>
    <div v-else-if="sceneSentences.length === 0 && activeScene === UNASSIGNED" class="empty">所有句子都已设置场景。</div>
    <div v-else-if="sceneSentences.length === 0" class="empty">该场景下暂无句子。</div>

    <div v-for="s in sceneSentences" :key="s.id" class="sentence-card">
      <div class="en">{{ s.en }}</div>
      <div class="zh">{{ s.zh }}</div>
      <div v-if="s.note" class="note">📝 {{ s.note }}</div>
      <div class="meta">
        <span class="badge">{{ s.category }}</span>
        <div class="card-actions">
          <button class="btn small" @click="speak(s.en, 'en-US')">🔊</button>
          <button class="btn small" @click="detailId = s.id ?? null">详情</button>
          <button v-if="activeScene !== UNASSIGNED" class="btn small danger" @click="removeFromScene(s.id!)">移除场景</button>
        </div>
      </div>
    </div>

    <SentenceDetail :sentence-id="detailId" @close="detailId = null" />
  </section>
</template>
