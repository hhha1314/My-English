<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSentences } from '@/store/useSentences';
import { pause, playQueue, resume, speak, speechState, stop } from '@/speech';
import type { Sentence } from '@/types';

const store = useSentences();

type Mode = 'listen' | 'read' | 'shadow';
const mode = ref<Mode>('listen');
const idx = ref(0);
const showText = ref(false);
const msg = ref('');

const list = computed(() => store.sentences);
const current = computed<Sentence | null>(() => list.value[idx.value] ?? null);

function next() {
  if (list.value.length === 0) return;
  stop();
  idx.value = (idx.value + 1) % list.value.length;
  showText.value = false;
  msg.value = '';
}

function prev() {
  if (list.value.length === 0) return;
  stop();
  idx.value = (idx.value - 1 + list.value.length) % list.value.length;
  showText.value = false;
  msg.value = '';
}

function pickRandom() {
  if (list.value.length === 0) return;
  stop();
  idx.value = Math.floor(Math.random() * list.value.length);
  showText.value = false;
}

function playEn() {
  if (!current.value) return;
  stop();
  speak(current.value.en, 'en-US');
}

function playZh() {
  if (!current.value) return;
  stop();
  speak(current.value.zh, 'zh-CN');
}

function playContinuous() {
  if (list.value.length === 0) return;
  const items = list.value.slice(idx.value).map((s) => ({ text: s.en, lang: 'en-US' as const }));
  playQueue(items);
}

// 跟读录音
const recording = ref(false);
const playbackUrl = ref('');
let mediaRecorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;

async function startRecord() {
  msg.value = '';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    const chunks: BlobPart[] = [];
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
      if (playbackUrl.value) URL.revokeObjectURL(playbackUrl.value);
      playbackUrl.value = URL.createObjectURL(blob);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
    };
    mediaRecorder.start();
    recording.value = true;
  } catch {
    msg.value = '无法使用麦克风（需 HTTPS 或 localhost，且需授权录音权限）。';
  }
}

function stopRecord() {
  mediaRecorder?.stop();
  recording.value = false;
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>自由练习</h1>
      <p class="sub">盲听 · 主动表达 · 完整回忆；听力 · 阅读 · 跟读</p>
    </header>

    <router-link to="/expression" class="btn primary block" style="margin-bottom: 12px">
      🗣 听说表达训练（盲听 · 主动表达 · 完整回忆）
    </router-link>

    <div class="panel">
      <h2>口语训练</h2>
      <p class="muted">听力 · 阅读 · 跟读</p>

      <div class="seg">
        <button :class="{ active: mode === 'listen' }" @click="mode = 'listen'; showText = false; stop()">听力</button>
        <button :class="{ active: mode === 'read' }" @click="mode = 'read'; showText = true; stop()">阅读</button>
        <button :class="{ active: mode === 'shadow' }" @click="mode = 'shadow'; showText = true; stop()">跟读</button>
      </div>

      <div v-if="list.length === 0" class="empty">句库为空，请先到「我的句库」添加句子。</div>

      <template v-else>
        <div class="flashcard" @click="showText = true">
          <div class="prompt">{{ current?.zh }}</div>
          <template v-if="showText">
            <div class="answer">{{ current?.en }}</div>
            <div v-if="current?.note" class="note">📝 {{ current.note }}</div>
          </template>
          <div v-else class="hint">点按卡片显示答案</div>
        </div>

        <div class="play-bar">
          <button class="btn small primary" @click="playEn">🔊 播放英文</button>
          <button class="btn small" @click="playZh">中文</button>
          <button class="btn small" @click="playContinuous">▶ 连续</button>
          <button v-if="speechState.speaking && !speechState.paused" class="btn small" @click="pause">⏸ 暂停</button>
          <button v-else-if="speechState.paused" class="btn small" @click="resume">▶ 继续</button>
          <button v-if="speechState.speaking" class="btn small danger" @click="stop">⏹ 停止</button>
        </div>

        <div class="row" style="flex-wrap: wrap">
          <button class="btn" @click="prev">上一句</button>
          <button class="btn" @click="next">下一句</button>
          <button class="btn" @click="pickRandom">随机一句</button>
        </div>

        <div v-if="mode === 'shadow'" class="panel mt">
          <h2>跟读练习</h2>
          <p class="muted">先播放原句，再录音跟读，最后回放对比。</p>
          <div class="row">
            <button v-if="!recording" class="btn primary" @click="startRecord">🎙 开始录音</button>
            <button v-else class="btn danger" @click="stopRecord">⏹ 停止</button>
          </div>
          <audio v-if="playbackUrl" :src="playbackUrl" controls class="mt" style="width: 100%"></audio>
          <p v-if="msg" class="muted">{{ msg }}</p>
        </div>
      </template>
    </div>
  </section>
</template>
