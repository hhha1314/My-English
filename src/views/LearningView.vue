<script setup lang="ts">
import { computed } from 'vue';
import { useSentences } from '@/store/useSentences';

const store = useSentences();
const stats = computed(() => store.studyStats);
</script>

<template>
  <section>
    <header class="page-head">
      <h1>学习</h1>
      <p class="sub">自由练习 · 豆包陪练 · 定期复习 · 专项训练</p>
    </header>

    <div class="stat-grid">
      <router-link to="/review" class="stat-card accent">
        <div class="stat-num">{{ stats.reviewDueCount }}</div>
        <div class="stat-label">今日待复习</div>
      </router-link>
      <router-link to="/review?mode=new" class="stat-card">
        <div class="stat-num">{{ stats.newCount }}</div>
        <div class="stat-label">新句待学习</div>
      </router-link>
    </div>

    <div class="panel">
      <h2>1. 自由练习</h2>
      <p class="muted">听力 / 阅读 / 跟读与听说表达训练；不计入正式复习统计。</p>
      <router-link to="/training" class="btn primary block">🎧 进入自由练习</router-link>
      <router-link to="/expression" class="btn block mt">🗣 听说表达训练（盲听 · 主动表达 · 完整回忆）</router-link>
    </div>

    <div class="panel">
      <h2>2. 豆包陪练</h2>
      <p class="muted">选择句子 → 生成提示词 → 复制 → 在豆包网页版粘贴对话。</p>
      <router-link to="/doubao" class="btn primary block">🤖 进入豆包陪练</router-link>
    </div>

    <div class="panel">
      <h2>3. 定期复习</h2>
      <p class="muted">按 SM-2 到期复习 / 新句学习；完成后按原规则更新间隔并计入正式复习统计。</p>
      <router-link to="/review" class="btn primary block">🔁 开始定期复习</router-link>
      <router-link to="/review?mode=new" class="btn block mt">🆕 新句学习</router-link>
    </div>

    <div class="panel">
      <h2>4. 专项训练</h2>
      <p class="muted">按歌曲 / 场景 / 表达专题等专项练习；不写 SM-2 字段，不计入正式复习统计。</p>
      <router-link to="/review?mode=song" class="btn block">🎵 歌曲专项训练</router-link>
      <router-link to="/review?mode=scene" class="btn block mt">📍 场景专项训练</router-link>
      <router-link to="/topics" class="btn block mt">🗂 表达专题训练</router-link>
      <router-link to="/expressions?dim=relation" class="btn block mt">🔁 相似 / 同义表达</router-link>
      <router-link to="/review?mode=favorite" class="btn block mt">⭐ 收藏专项训练</router-link>
      <router-link to="/review?mode=wrong" class="btn block mt">❌ 错句重练</router-link>
      <router-link to="/review?mode=mastery" class="btn block mt">🎯 掌握程度专项</router-link>
    </div>
  </section>
</template>
