<script setup lang="ts">
import { computed } from 'vue';
import { useSentences } from '@/store/useSentences';

const store = useSentences();
const stats = computed(() => store.studyStats);
const pct = computed(() =>
  stats.value.total === 0 ? 0 : Math.round((stats.value.mastered / stats.value.total) * 100),
);
</script>

<template>
  <section>
    <header class="page-head">
      <h1>MyEnglish</h1>
      <p class="sub">个人英语口语积累与复习</p>
    </header>

    <div class="stat-grid">
      <router-link to="/review" class="stat-card accent">
        <div class="stat-num">{{ stats.reviewDueCount }}</div>
        <div class="stat-label">今日到期复习</div>
      </router-link>
      <router-link to="/review" class="stat-card">
        <div class="stat-num">{{ stats.newCount }}</div>
        <div class="stat-label">新句待学习</div>
      </router-link>
      <div class="stat-card">
        <div class="stat-num">{{ stats.mastered }}</div>
        <div class="stat-label">已掌握</div>
      </div>
      <router-link to="/library" class="stat-card">
        <div class="stat-num">{{ stats.total }}</div>
        <div class="stat-label">句库总数</div>
      </router-link>
    </div>

    <div class="panel">
      <h2>学习进度</h2>
      <div class="progress-row">
        <span>已掌握（连续成功≥3次且不在错句本）</span>
        <span>{{ stats.mastered }} / {{ stats.total }}</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" :style="{ width: pct + '%' }"></div>
      </div>
    </div>

    <div class="panel quick">
      <h2>快捷入口</h2>
      <router-link to="/library" class="btn primary block">📚 记录新句子</router-link>
      <router-link to="/training" class="btn block">🎧 开始训练</router-link>
      <router-link to="/doubao" class="btn block">🤖 豆包陪练</router-link>
      <router-link to="/topics" class="btn block">🗂 我的表达专题</router-link>
    </div>
  </section>
</template>
