<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSentences } from '@/store/useSentences';
import { computeFormalReviewStats } from '@/reviewStats';

const store = useSentences();
const range = ref<7 | 30>(7);
const stats = computed(() => computeFormalReviewStats(store.sentences, range.value));

const maxCount = computed(() => Math.max(1, ...stats.value.daily.map((d) => d.count)));
const accuracyPct = computed(() =>
  stats.value.accuracy == null ? null : Math.round(stats.value.accuracy * 100),
);
const todayCount = computed(() => stats.value.daily[stats.value.daily.length - 1]?.count ?? 0);

function barHeight(count: number): string {
  if (count <= 0) return '0%';
  return `${Math.max(4, Math.round((count / maxCount.value) * 100))}%`;
}

function dayLabel(date: string): string {
  const parts = date.split('-');
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function fmtDateTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>复习统计</h1>
      <p class="sub">正式 SM-2 复习数据</p>
    </header>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-num">{{ stats.totalReviews }}</div>
        <div class="stat-label">累计复习次数</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">{{ stats.reviewedSentences }}</div>
        <div class="stat-label">复习句数</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">{{ stats.activeDays }}</div>
        <div class="stat-label">复习天数</div>
      </div>
    </div>

    <div class="panel">
      <h2>每日复习趋势</h2>
      <div class="seg" style="margin-bottom: 10px">
        <button :class="{ active: range === 7 }" @click="range = 7">最近 7 天</button>
        <button :class="{ active: range === 30 }" @click="range = 30">最近 30 天</button>
      </div>

      <div class="chart">
        <div v-for="(p, i) in stats.daily" :key="p.date" class="chart-col">
          <span class="chart-num">{{ p.count > 0 ? p.count : '' }}</span>
          <div class="chart-bar-wrap">
            <div class="chart-bar" :style="{ height: barHeight(p.count) }"></div>
          </div>
          <span class="chart-day">{{ range === 7 || i % 5 === 0 || i === stats.daily.length - 1 ? dayLabel(p.date) : '' }}</span>
        </div>
      </div>

      <div class="progress-row" style="margin-top: 8px">
        <span>最近 {{ range }} 天合计</span>
        <span>{{ stats.rangeTotal }} 次 · 今日 {{ todayCount }} 次</span>
      </div>
    </div>

    <div class="panel">
      <h2>正确率与最近复习</h2>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-num">{{ accuracyPct == null ? '—' : accuracyPct + '%' }}</div>
          <div class="stat-label">正式复习正确率</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.gradedTotal }}</div>
          <div class="stat-label">评分明细条数</div>
        </div>
      </div>
      <p class="muted">正确率 = 非「忘记」的正式评分占比（忘记 / 困难 / 良好 / 简单）。</p>
      <p class="muted">
        最近一次复习：{{ stats.lastReviewAt == null ? '暂无记录' : fmtDateTime(stats.lastReviewAt) }}
      </p>
      <p v-if="!stats.hasDailyDetail" class="muted">
        提示：每日趋势、复习天数、正确率与最近复习时间从本版本起才开始记录；此前的复习只有累计次数（{{ stats.totalReviews }} 次），没有每日明细。
      </p>
    </div>

    <div class="panel">
      <h2>统计口径</h2>
      <p class="muted">
        只统计正式 SM-2 复习（到期复习 / 新句学习）的每次评分；不含随机、分类、错句本练习，不含收藏 / 场景 / 歌曲 / 掌握程度专项训练，也不含句子浏览、答案揭示。
      </p>
      <p class="muted">日期按手机本地日期统计；累计次数与累计句数沿用现有 reviewTotal 口径（旧数据缺失时按 reps + lapses 近似）。</p>
    </div>
  </section>
</template>

<style scoped>
.chart {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 150px;
  padding: 4px 2px 0;
  border-bottom: 1px solid var(--border);
}
.chart-col {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
}
.chart-num {
  font-size: 10px;
  color: var(--muted);
  line-height: 1.2;
  height: 13px;
}
.chart-bar-wrap {
  flex: 1 1 auto;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.chart-bar {
  width: 70%;
  max-width: 18px;
  min-height: 2px;
  background: var(--primary);
  border-radius: 3px 3px 0 0;
}
.chart-day {
  font-size: 9px;
  color: var(--muted);
  height: 14px;
  line-height: 14px;
  white-space: nowrap;
}
</style>
