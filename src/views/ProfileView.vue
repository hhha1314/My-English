<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSentences } from '@/store/useSentences';
import { useSongs } from '@/store/useSongs';
import { useTrainings } from '@/store/useTrainings';
import { normalizeSentence, normalizeSong, normalizeSongSentence, normalizeTrainingRecord } from '@/backup';
import { resolveTrainingSentences, typeLabel } from '@/training';
import {
  getRate,
  getSelectedVoice,
  getVoices,
  setRate,
  setSelectedVoice,
  speak,
  speechState,
} from '@/speech';
import type { Sentence, Song, SongSentence, TrainingRecord, TrainingType } from '@/types';

const store = useSentences();
const songStore = useSongs();
const trainingStore = useTrainings();
const fileInput = ref<HTMLInputElement | null>(null);
const ttsRate = ref(getRate());
const selectedVoiceUri = ref(getSelectedVoice()?.voiceURI ?? '');
const msg = ref('');

const voices = computed(() => (speechState.ready ? getVoices() : []));
const enVoices = computed(() => voices.value.filter((v) => v.lang.toLowerCase().startsWith('en')));

const stats = computed(() => store.studyStats);
const categoryCount = computed(() => store.categories.length);
const trainingStats = computed(() => trainingStore.stats);
const activeTrainType = ref<'' | TrainingType>('');
const selectedRecordId = ref<number | null>(null);

const filteredRecent = computed(() => {
  let list = trainingStore.records;
  if (activeTrainType.value) list = list.filter((r) => r.type === activeTrainType.value);
  return list.slice(0, 10);
});

const selectedRecord = computed(() => trainingStore.records.find((r) => r.id === selectedRecordId.value) ?? null);
const selectedRecordSentences = computed(() => {
  if (!selectedRecord.value) return { sentences: [] as Sentence[], missing: 0 };
  return resolveTrainingSentences(selectedRecord.value, store.sentences);
});

function fmtTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function onRate(v: number) {
  ttsRate.value = v;
  setRate(v);
}

function onVoiceChange(e: Event) {
  const uri = (e.target as HTMLSelectElement).value;
  selectedVoiceUri.value = uri;
  setSelectedVoice(uri);
  previewVoice();
}

function previewVoice() {
  speak('Hello. This is a voice preview. Nice to meet you.', 'en-US');
}

async function exportBackup() {
  const data = JSON.stringify(
    {
      app: 'MyEnglish',
      version: 3,
      exportedAt: new Date().toISOString(),
      sentences: store.sentences,
      songs: songStore.songs,
      songSentences: songStore.songSentences,
      trainings: trainingStore.records,
    },
    null,
    2,
  );
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  a.href = url;
  a.download = `myenglish-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function pickImport() {
  fileInput.value?.click();
}

async function onImport(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as unknown;
    const obj = Array.isArray(parsed) ? { sentences: parsed } : (parsed as Record<string, unknown>);
    const rawList = obj.sentences;
    if (!Array.isArray(rawList)) throw new Error('格式不正确：找不到句子列表');
    const list = (rawList as unknown[]).map(normalizeSentence).filter((s): s is Sentence => s != null);
    if (list.length === 0) throw new Error('没有可导入的句子');
    const rawSongs = obj.songs;
    const rawSongSentences = obj.songSentences;
    const songs = Array.isArray(rawSongs)
      ? (rawSongs as unknown[]).map(normalizeSong).filter((s): s is Song => s != null)
      : [];
    const songSentences = Array.isArray(rawSongSentences)
      ? (rawSongSentences as unknown[]).map(normalizeSongSentence).filter((s): s is SongSentence => s != null)
      : [];
    const rawTrainings = obj.trainings;
    const trainings = Array.isArray(rawTrainings)
      ? (rawTrainings as unknown[]).map(normalizeTrainingRecord).filter((t): t is TrainingRecord => t != null)
      : [];
    const hasSongs = Array.isArray(rawSongs);
    const hasTrainings = Array.isArray(rawTrainings);
    const songNote = hasSongs ? `、${songs.length} 首歌曲` : '';
    if (!window.confirm(`将用 ${list.length} 条句子${songNote}替换当前数据，继续？`)) return;
    await store.replaceAll(list);
    if (hasSongs) await songStore.replaceAll(songs, songSentences);
    if (hasTrainings) await trainingStore.replaceAll(trainings);
    msg.value = `已导入 ${list.length} 条句子${songNote}`;
  } catch (err) {
    msg.value = '导入失败：' + (err instanceof Error ? err.message : String(err));
  } finally {
    input.value = '';
  }
}

async function clearAll() {
  if (!window.confirm('确定清空全部句子和歌曲？此操作不可恢复，建议先备份。')) return;
  await store.replaceAll([]);
  await songStore.replaceAll([], []);
  await trainingStore.replaceAll([]);
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>我的</h1>
      <p class="sub">统计 · 备份 · 语音 · 设置</p>
    </header>

    <div class="panel">
      <h2>数据统计</h2>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-num">{{ stats.total }}</div>
          <div class="stat-label">句子总数</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ categoryCount }}</div>
          <div class="stat-label">分类数</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.mastered }}</div>
          <div class="stat-label">已掌握</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.wrong }}</div>
          <div class="stat-label">错句</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.reviewDueCount }}</div>
          <div class="stat-label">今日到期复习</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.newCount }}</div>
          <div class="stat-label">新句待学习</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.todayNew }}</div>
          <div class="stat-label">今日新增</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ stats.formalReviewTotal }}</div>
          <div class="stat-label">累计正式复习次数</div>
        </div>
      </div>
      <p class="muted">
        统计口径：已掌握 = 连续成功复习 ≥3 次且不在错句本；累计正式复习次数只计正式复习（到期复习 / 新句学习），不含随机、分类、错句练习。
      </p>
      <router-link to="/review-stats" class="btn primary block mt">📊 复习统计</router-link>
    </div>

    <div class="panel">
      <h2>训练记录</h2>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-num">{{ trainingStats.todaySessions }}</div>
          <div class="stat-label">今日训练次数</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ trainingStats.todaySentences }}</div>
          <div class="stat-label">今日训练句子</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ trainingStats.totalSessions }}</div>
          <div class="stat-label">累计训练次数</div>
        </div>
      </div>
      <p v-if="trainingStore.error" class="muted" style="color: var(--danger)">⚠️ {{ trainingStore.error }}</p>
      <div class="chips" style="margin-top: 8px">
        <button class="chip" :class="{ active: activeTrainType === '' }" @click="activeTrainType = ''">全部</button>
        <button class="chip" :class="{ active: activeTrainType === 'favorite' }" @click="activeTrainType = 'favorite'">收藏</button>
        <button class="chip" :class="{ active: activeTrainType === 'scene' }" @click="activeTrainType = 'scene'">场景</button>
        <button class="chip" :class="{ active: activeTrainType === 'song' }" @click="activeTrainType = 'song'">歌曲</button>
        <button class="chip" :class="{ active: activeTrainType === 'mastery' }" @click="activeTrainType = 'mastery'">掌握程度</button>
      </div>
      <div v-if="filteredRecent.length === 0" class="muted" style="margin-top: 8px">没有符合条件的训练记录。</div>
      <div v-for="r in filteredRecent" :key="r.id" class="sentence-card" style="margin-top: 8px; cursor: pointer" @click="selectedRecordId = r.id!">
        <div class="row" style="justify-content: space-between">
          <strong>{{ typeLabel(r.type) }} · {{ r.scopeName }}</strong>
          <span class="badge" :style="r.status === 'completed' ? 'background:#ecfdf5;color:#047857' : 'background:#fef3c7;color:#92400e'">
            {{ r.status === 'completed' ? '已完成' : '未完成' }}
          </span>
        </div>
        <div class="muted">{{ fmtTime(r.startedAt) }} · 完成 {{ r.completedCount }} 句</div>
      </div>
      <div v-if="selectedRecord" class="panel" style="margin-top: 10px">
        <div class="row" style="justify-content: space-between">
          <h2>训练详情</h2>
          <button class="btn small" @click="selectedRecordId = null">返回</button>
        </div>
        <p>类型：{{ typeLabel(selectedRecord.type) }} · {{ selectedRecord.scopeName }}</p>
        <p>开始：{{ fmtTime(selectedRecord.startedAt) }}　完成：{{ selectedRecord.status === 'completed' ? fmtTime(selectedRecord.completedAt) : '未完成' }}</p>
        <p>状态：{{ selectedRecord.status === 'completed' ? '已完成' : '未完成' }}　完成句子：{{ selectedRecord.completedCount }} 句</p>
        <router-link :to="`/review?mode=history&training=${selectedRecord.id}`" class="btn primary block">🔁 重新练习本次句子</router-link>
        <div class="muted" style="margin: 8px 0">
          本次句子（{{ selectedRecordSentences.sentences.length }} 句有效<template v-if="selectedRecordSentences.missing > 0">，缺失 {{ selectedRecordSentences.missing }} 句</template>）
        </div>
        <div v-for="s in selectedRecordSentences.sentences" :key="s.id" class="sentence-card">
          <div class="en">{{ s.en }}</div>
          <div class="zh">{{ s.zh }}</div>
        </div>
      </div>
    </div>

    <div class="panel">
      <h2>语音设置</h2>
      <p v-if="!speechState.supported" class="muted">当前浏览器不支持语音合成。</p>
      <p v-else-if="speechState.ready && !speechState.hasVoices" class="muted">
        未检测到系统语音，将使用浏览器默认发音（质量取决于系统）。
      </p>

      <div class="field">
        <label>朗读语速：{{ ttsRate.toFixed(1) }} 倍</label>
        <input
          type="range"
          min="0.5"
          max="1.5"
          step="0.1"
          :value="ttsRate"
          @input="onRate(Number(($event.target as HTMLInputElement).value))"
          style="width: 100%"
        />
      </div>

      <div class="field">
        <label>英语语音</label>
        <select class="input" :value="selectedVoiceUri" @change="onVoiceChange">
          <option value="">自动选择（优先本地 en-US）</option>
          <option v-for="v in enVoices" :key="v.voiceURI" :value="v.voiceURI">
            {{ v.name }}（{{ v.lang }}{{ v.localService ? ' · 离线' : '' }}）
          </option>
        </select>
      </div>
      <div class="row">
        <button class="btn small primary" @click="previewVoice">🔊 试听</button>
        <span v-if="speechState.error" class="muted">{{ speechState.error }}</span>
      </div>
      <p class="muted">
        说明：发音由浏览器调用系统 TTS 引擎，属于机器合成音（非真人录音）；音质取决于设备安装的语音包。
      </p>
    </div>

    <div class="panel">
      <h2>备份与恢复</h2>
      <p class="muted">数据保存在本机浏览器（IndexedDB），建议定期备份。</p>
      <div class="row">
        <button class="btn primary" @click="exportBackup">⬇ 导出备份</button>
        <button class="btn" @click="pickImport">⬆ 导入备份</button>
      </div>
      <input ref="fileInput" type="file" accept="application/json,.json" style="display: none" @change="onImport" />
      <p v-if="msg" class="muted">{{ msg }}</p>
    </div>

    <div class="panel">
      <h2>关于</h2>
      <p class="muted">MyEnglish V1.0 · 个人英语口语积累与复习 · 本地优先 PWA</p>
      <button class="btn danger block mt" @click="clearAll">清空全部数据</button>
    </div>
  </section>
</template>
