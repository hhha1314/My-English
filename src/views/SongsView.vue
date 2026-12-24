<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useSongs, type NewSongInput, type NewSongSentenceInput } from '@/store/useSongs';
import { useSentences } from '@/store/useSentences';
import { speak } from '@/speech';
import type { Song, SongSentence } from '@/types';

const route = useRoute();
const songStore = useSongs();
const sentenceStore = useSentences();

const initialSongId = typeof route.query.song === 'string' ? Number(route.query.song) : NaN;
const selectedSongId = ref<number | null>(Number.isFinite(initialSongId) && initialSongId > 0 ? initialSongId : null);

const editingSong = ref(false);
const editingSongId = ref<number | null>(null);
const songForm = reactive<NewSongInput>({ title: '', artist: '', album: '', sourceUrl: '', notes: '' });

const editingSentence = ref(false);
const editingSentenceId = ref<number | null>(null);
const sentenceForm = reactive<NewSongSentenceInput>({ english: '', chinese: '', notes: '' });

const selectedSong = computed<Song | null>(
  () => songStore.songs.find((s) => s.id === selectedSongId.value) ?? null,
);

const songSentenceList = computed<SongSentence[]>(() =>
  selectedSongId.value == null
    ? []
    : songStore.songSentences.filter((ss) => ss.songId === selectedSongId.value),
);

function sentenceTotal(songId: number): number {
  return songStore.songSentences.filter((ss) => ss.songId === songId).length;
}
function sentenceImported(songId: number): number {
  return songStore.songSentences.filter((ss) => ss.songId === songId && ss.importStatus === 'imported').length;
}

// ---- 歌曲 ----
function openAddSong() {
  editingSongId.value = null;
  songForm.title = '';
  songForm.artist = '';
  songForm.album = '';
  songForm.sourceUrl = '';
  songForm.notes = '';
  editingSong.value = true;
}
function openEditSong(s: Song) {
  editingSongId.value = s.id ?? null;
  songForm.title = s.title;
  songForm.artist = s.artist;
  songForm.album = s.album;
  songForm.sourceUrl = s.sourceUrl;
  songForm.notes = s.notes;
  editingSong.value = true;
}
function closeSongEditor() {
  editingSong.value = false;
}
async function saveSong() {
  if (!songForm.title.trim() && !songForm.artist.trim()) {
    window.alert('歌曲名称或歌手至少填一项');
    return;
  }
  try {
    if (editingSongId.value != null) await songStore.updateSong(editingSongId.value, { ...songForm });
    else await songStore.addSong({ ...songForm });
    editingSong.value = false;
  } catch (e) {
    window.alert('保存失败：' + (e instanceof Error ? e.message : String(e)));
  }
}
async function delSong(s: Song) {
  if (s.id == null) return;
  const n = sentenceTotal(s.id);
  const m = n > 0 ? `删除歌曲「${s.title}」及其 ${n} 条句子？已导入句库的句子不受影响。` : `删除歌曲「${s.title}」？`;
  if (!window.confirm(m)) return;
  try {
    await songStore.removeSong(s.id);
    if (selectedSongId.value === s.id) selectedSongId.value = null;
  } catch (e) {
    window.alert('删除失败：' + (e instanceof Error ? e.message : String(e)));
  }
}
function openSong(id: number) {
  selectedSongId.value = id;
}
function backToList() {
  selectedSongId.value = null;
  editingSentence.value = false;
}

// ---- 歌曲句子 ----
function openAddSentence() {
  editingSentenceId.value = null;
  sentenceForm.english = '';
  sentenceForm.chinese = '';
  sentenceForm.notes = '';
  editingSentence.value = true;
}
function openEditSentence(ss: SongSentence) {
  editingSentenceId.value = ss.id ?? null;
  sentenceForm.english = ss.english;
  sentenceForm.chinese = ss.chinese;
  sentenceForm.notes = ss.notes;
  editingSentence.value = true;
}
function closeSentenceEditor() {
  editingSentence.value = false;
}
async function saveSentence() {
  if (selectedSongId.value == null) return;
  if (!sentenceForm.english.trim() || !sentenceForm.chinese.trim()) {
    window.alert('英文和中文都必填');
    return;
  }
  const kw = sentenceForm.english.trim().toLowerCase();
  const dup = songStore.songSentences.find(
    (x) => x.songId === selectedSongId.value && x.id !== editingSentenceId.value && x.english.trim().toLowerCase() === kw,
  );
  if (dup) {
    window.alert('这首歌中已存在相同英文句子');
    return;
  }
  try {
    if (editingSentenceId.value != null) await songStore.updateSongSentence(editingSentenceId.value, { ...sentenceForm });
    else await songStore.addSongSentence(selectedSongId.value, { ...sentenceForm });
    editingSentence.value = false;
  } catch (e) {
    window.alert('保存失败：' + (e instanceof Error ? e.message : String(e)));
  }
}
async function delSentence(ss: SongSentence) {
  if (ss.id == null) return;
  if (!window.confirm('删除这条歌曲句子？')) return;
  try {
    await songStore.removeSongSentence(ss.id);
  } catch (e) {
    window.alert('删除失败：' + (e instanceof Error ? e.message : String(e)));
  }
}

async function addToLibrary(ss: SongSentence) {
  if (ss.id == null) return;
  if (ss.importStatus === 'imported') return;
  const kw = ss.english.trim().toLowerCase();
  const existing = sentenceStore.sentences.find((s) => s.en.trim().toLowerCase() === kw);
  try {
    if (existing) {
      const link = window.confirm(`个人句库已存在相同英文句子，是否直接关联该已有句子（不新建）？\n「${existing.en}」`);
      if (!link) return;
      const ok = await songStore.addToLibrary(ss.id, existing.id!);
      window.alert(ok ? '已关联已有句子' : '导入失败');
      return;
    }
    const ok = await songStore.addToLibrary(ss.id);
    window.alert(ok ? '已加入个人句库' : '导入失败');
  } catch (e) {
    window.alert('导入失败：' + (e instanceof Error ? e.message : String(e)));
  }
}

// ---- 批量导入 ----
const selectedSentenceIds = ref<number[]>([]);
function isSentenceSelected(id: number) {
  return selectedSentenceIds.value.includes(id);
}
function toggleSentenceSelect(id: number) {
  const i = selectedSentenceIds.value.indexOf(id);
  if (i >= 0) selectedSentenceIds.value.splice(i, 1);
  else selectedSentenceIds.value.push(id);
}
function selectAllPending() {
  selectedSentenceIds.value = songSentenceList.value
    .filter((ss) => ss.importStatus !== 'imported' && ss.id != null)
    .map((ss) => ss.id!);
}
function clearSelection() {
  selectedSentenceIds.value = [];
}
async function batchImport() {
  if (selectedSentenceIds.value.length === 0) return;
  try {
    const r = await songStore.addManyToLibrary(selectedSentenceIds.value);
    clearSelection();
    let m = `成功导入 ${r.success} 句`;
    if (r.skipped > 0) m += `，跳过已导入 ${r.skipped} 句`;
    if (r.failed > 0) m += `，失败 ${r.failed} 句`;
    window.alert(m);
  } catch (e) {
    window.alert('批量导入失败：' + (e instanceof Error ? e.message : String(e)));
  }
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>音乐素材</h1>
      <p class="sub">共 {{ songStore.songCount }} 首歌曲</p>
    </header>

    <div v-if="songStore.error" class="muted" style="color: var(--danger); margin-bottom: 10px">
      ⚠️ {{ songStore.error }}
    </div>

    <template v-if="!selectedSong">
      <div class="toolbar">
        <div class="row">
          <button class="btn primary" @click="openAddSong">＋ 添加歌曲</button>
        </div>
      </div>

      <div v-if="editingSong" class="panel">
        <h2>{{ editingSongId == null ? '添加歌曲' : '编辑歌曲' }}</h2>
        <div class="field">
          <label>歌曲名称</label>
          <input v-model="songForm.title" class="input" placeholder="例如：Hello" />
        </div>
        <div class="field">
          <label>歌手</label>
          <input v-model="songForm.artist" class="input" placeholder="例如：Adele" />
        </div>
        <div class="field">
          <label>专辑（可选）</label>
          <input v-model="songForm.album" class="input" />
        </div>
        <div class="field">
          <label>播放链接 / 来源（可选）</label>
          <input v-model="songForm.sourceUrl" class="input" placeholder="QQ 音乐链接等" />
        </div>
        <div class="field">
          <label>备注（可选）</label>
          <input v-model="songForm.notes" class="input" />
        </div>
        <div class="row">
          <button class="btn primary" @click="saveSong">保存</button>
          <button class="btn" @click="closeSongEditor">取消</button>
        </div>
      </div>

      <div v-if="songStore.songs.length === 0" class="empty">还没有歌曲，点「添加歌曲」开始记录吧。</div>

      <div v-for="s in songStore.songs" :key="s.id" class="sentence-card">
        <div class="en">{{ s.title }}</div>
        <div class="zh">{{ s.artist }}</div>
        <div v-if="s.album" class="note">💿 {{ s.album }}</div>
        <div class="meta">
          <span class="badge">句子 {{ sentenceTotal(s.id!) }}</span>
          <span class="badge" style="background:#ecfdf5;color:#047857">已加入 {{ sentenceImported(s.id!) }}</span>
          <div class="card-actions">
            <button class="btn small primary" @click="openSong(s.id!)">句子</button>
            <button class="btn small" @click="openEditSong(s)">编辑</button>
            <button class="btn small danger" @click="delSong(s)">删除</button>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="row" style="margin-bottom: 12px">
        <button class="btn small" @click="backToList">← 返回歌曲</button>
      </div>
      <div class="sentence-card">
        <div class="en">{{ selectedSong?.title }}</div>
        <div class="zh">{{ selectedSong?.artist }}</div>
        <div v-if="selectedSong?.album" class="note">💿 {{ selectedSong.album }}</div>
        <div v-if="selectedSong?.sourceUrl" class="note">
          🔗 <a :href="selectedSong.sourceUrl" target="_blank" rel="noopener">打开播放链接</a>
        </div>
        <div v-if="selectedSong?.notes" class="note">📝 {{ selectedSong.notes }}</div>
      </div>

      <div class="toolbar">
        <div class="row">
          <button class="btn primary" @click="openAddSentence">＋ 添加句子</button>
        </div>
      </div>

      <div v-if="songSentenceList.some((ss) => ss.importStatus !== 'imported')" class="row" style="flex-wrap: wrap; margin-bottom: 8px">
        <button class="btn small" @click="selectAllPending">全选</button>
        <button class="btn small" @click="clearSelection">清空</button>
        <button class="btn small primary" :disabled="selectedSentenceIds.length === 0" @click="batchImport">
          批量加入句库（{{ selectedSentenceIds.length }}）
        </button>
      </div>

      <div v-if="editingSentence" class="panel">
        <h2>{{ editingSentenceId == null ? '添加歌曲句子' : '编辑歌曲句子' }}</h2>
        <div class="field">
          <label>英文原句</label>
          <textarea v-model="sentenceForm.english" class="input" placeholder="例如：Hello from the other side"></textarea>
        </div>
        <div class="field">
          <label>中文释义</label>
          <input v-model="sentenceForm.chinese" class="input" />
        </div>
        <div class="field">
          <label>个人备注（可选）</label>
          <input v-model="sentenceForm.notes" class="input" />
        </div>
        <div class="row">
          <button class="btn primary" @click="saveSentence">保存</button>
          <button class="btn" @click="closeSentenceEditor">取消</button>
        </div>
      </div>

      <div v-if="songSentenceList.length === 0 && !editingSentence" class="empty">这首歌还没有句子，点「添加句子」开始整理吧。</div>

      <div v-for="ss in songSentenceList" :key="ss.id" class="sentence-card">
        <div class="en">{{ ss.english }}</div>
        <div class="zh">{{ ss.chinese }}</div>
        <div v-if="ss.notes" class="note">📝 {{ ss.notes }}</div>
        <div class="meta">
          <span v-if="ss.importStatus === 'imported'" class="badge" style="background:#ecfdf5;color:#047857">已导入句库</span>
          <span v-else class="badge">未导入</span>
          <div class="card-actions">
            <button
              v-if="ss.importStatus !== 'imported'"
              class="btn small"
              :class="{ primary: isSentenceSelected(ss.id!) }"
              @click="toggleSentenceSelect(ss.id!)"
            >
              {{ isSentenceSelected(ss.id!) ? '☑' : '☐' }}
            </button>
            <button class="btn small" @click="speak(ss.english, 'en-US')">🔊</button>
            <button class="btn small" @click="openEditSentence(ss)">编辑</button>
            <button class="btn small primary" :disabled="ss.importStatus === 'imported'" @click="addToLibrary(ss)">
              {{ ss.importStatus === 'imported' ? '✓ 已加入' : '加入句库' }}
            </button>
            <button class="btn small danger" @click="delSentence(ss)">删除</button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
