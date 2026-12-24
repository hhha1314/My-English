<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSentences } from '@/store/useSentences';
import { speak } from '@/speech';
import { filterFavorite } from '@/sentenceState';

const store = useSentences();
const q = ref('');
const activeCategory = ref('');

const favorites = computed(() => filterFavorite(store.sentences));

const filtered = computed(() => {
  let list = favorites.value;
  if (activeCategory.value) list = list.filter((s) => s.category === activeCategory.value);
  const kw = q.value.trim().toLowerCase();
  if (kw) {
    list = list.filter(
      (s) =>
        s.zh.toLowerCase().includes(kw) ||
        s.en.toLowerCase().includes(kw) ||
        s.note.toLowerCase().includes(kw),
    );
  }
  return list;
});

async function unstar(id: number) {
  await store.toggleFavorite(id);
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>收藏句子</h1>
      <p class="sub">共 {{ store.favoriteCount }} 句</p>
    </header>

    <div class="toolbar">
      <input v-model="q" class="input" type="search" placeholder="搜索中文 / 英文 / 备注" />
      <div class="chips">
        <button class="chip" :class="{ active: activeCategory === '' }" @click="activeCategory = ''">
          全部
        </button>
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
      <router-link to="/review?mode=favorite" class="btn primary block">🔁 开始专项复习</router-link>
    </div>

    <div v-if="favorites.length === 0" class="empty">还没有收藏句子，去句库点击 ⭐ 收藏吧。</div>
    <div v-else-if="filtered.length === 0" class="empty">没有匹配的收藏句子。</div>

    <div v-for="s in filtered" :key="s.id" class="sentence-card">
      <div class="en">{{ s.en }}</div>
      <div class="zh">{{ s.zh }}</div>
      <div v-if="s.note" class="note">📝 {{ s.note }}</div>
      <div class="meta">
        <span class="badge">{{ s.category }}</span>
        <div class="card-actions">
          <button class="btn small" @click="speak(s.en, 'en-US')">🔊</button>
          <button class="btn small fav-toggle active" @click="unstar(s.id!)" title="取消收藏">⭐</button>
        </div>
      </div>
    </div>
  </section>
</template>
