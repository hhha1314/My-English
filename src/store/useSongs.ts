import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { db, musicTablesReady } from '@/db';
import { useSentences } from '@/store/useSentences';
import { decideImportAction } from '@/musicImport';
import type { Song, SongSentence } from '@/types';

export interface NewSongInput {
  title: string;
  artist: string;
  album: string;
  sourceUrl: string;
  notes: string;
}

export interface NewSongSentenceInput {
  english: string;
  chinese: string;
  notes: string;
}

function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}

/** 确保音乐表已就绪，否则抛出可读错误。 */
function ensureReady(): void {
  if (!musicTablesReady()) {
    throw new Error('数据库尚未升级，请刷新页面后重试');
  }
}

export const useSongs = defineStore('songs', () => {
  const songs = ref<Song[]>([]);
  const songSentences = ref<SongSentence[]>([]);
  const loaded = ref(false);
  const error = ref('');

  async function load(): Promise<void> {
    try {
      if (!musicTablesReady()) {
        error.value = '数据库尚未升级，请刷新页面后重试';
        loaded.value = true;
        return;
      }
      songs.value = await db.songs.orderBy('createdAt').reverse().toArray();
      songSentences.value = await db.songSentences.orderBy('createdAt').toArray();
      loaded.value = true;
      error.value = '';
    } catch (e) {
      error.value = toError(e).message;
      loaded.value = true;
    }
  }

  async function addSong(input: NewSongInput): Promise<void> {
    try {
      ensureReady();
      const now = Date.now();
      await db.songs.add({
        title: input.title.trim(),
        artist: input.artist.trim(),
        album: input.album.trim(),
        sourceUrl: input.sourceUrl.trim(),
        notes: input.notes.trim(),
        createdAt: now,
        updatedAt: now,
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function updateSong(id: number, input: NewSongInput): Promise<void> {
    try {
      ensureReady();
      await db.songs.update(id, {
        title: input.title.trim(),
        artist: input.artist.trim(),
        album: input.album.trim(),
        sourceUrl: input.sourceUrl.trim(),
        notes: input.notes.trim(),
        updatedAt: Date.now(),
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function removeSong(id: number): Promise<void> {
    try {
      ensureReady();
      await db.songSentences.where('songId').equals(id).delete();
      await db.songs.delete(id);
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function addSongSentence(songId: number, input: NewSongSentenceInput): Promise<void> {
    try {
      ensureReady();
      const now = Date.now();
      await db.songSentences.add({
        songId,
        english: input.english.trim(),
        chinese: input.chinese.trim(),
        notes: input.notes.trim(),
        importStatus: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function updateSongSentence(id: number, input: NewSongSentenceInput): Promise<void> {
    try {
      ensureReady();
      await db.songSentences.update(id, {
        english: input.english.trim(),
        chinese: input.chinese.trim(),
        notes: input.notes.trim(),
        updatedAt: Date.now(),
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  async function removeSongSentence(id: number): Promise<void> {
    try {
      ensureReady();
      await db.songSentences.delete(id);
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  /**
   * 把歌曲句子导入个人句库（幂等）。
   * linkToSentenceId：若句库已存在相同英文句子，可传入该句子 id 直接关联，不新建。
   */
  async function addToLibrary(songSentenceId: number, linkToSentenceId?: number): Promise<boolean> {
    try {
      ensureReady();
      const ss = songSentences.value.find((x) => x.id === songSentenceId);
      if (!ss) return false;
      if (ss.importStatus === 'imported' || ss.importedSentenceId != null) return false;
      let targetId = linkToSentenceId;
      if (targetId == null) {
        const song = songs.value.find((x) => x.id === ss.songId);
        const sentenceStore = useSentences();
        targetId = await sentenceStore.addFromSong({
          english: ss.english,
          chinese: ss.chinese,
          notes: ss.notes,
          sourceSongId: ss.songId,
          sourceSongTitle: song?.title ?? '',
          sourceArtist: song?.artist ?? '',
          sourceSongSentenceId: songSentenceId,
        });
      }
      await db.songSentences.update(songSentenceId, {
        importedSentenceId: targetId,
        importStatus: 'imported',
        updatedAt: Date.now(),
      });
      await load();
      return true;
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  /** 批量导入（部分失败时返回成功/失败/跳过数量）。 */
  async function addManyToLibrary(ids: number[]): Promise<{ success: number; failed: number; skipped: number }> {
    const result = { success: 0, failed: 0, skipped: 0 };
    const sentenceStore = useSentences();
    for (const id of ids) {
      const ss = songSentences.value.find((x) => x.id === id);
      if (!ss) {
        result.failed += 1;
        continue;
      }
      const decision = decideImportAction(ss, sentenceStore.sentences);
      if (decision.action === 'skip-imported') {
        result.skipped += 1;
        continue;
      }
      if (decision.action === 'fail-empty') {
        result.failed += 1;
        continue;
      }
      try {
        await addToLibrary(id, decision.existingId);
        result.success += 1;
      } catch {
        result.failed += 1;
      }
    }
    return result;
  }

  async function replaceAll(songList: Song[], songSentenceList: SongSentence[]): Promise<void> {
    try {
      ensureReady();
      await db.transaction('rw', db.songs, db.songSentences, async () => {
        await db.songs.clear();
        await db.songSentences.clear();
        await db.songs.bulkPut(songList);
        await db.songSentences.bulkPut(songSentenceList);
      });
      await load();
    } catch (e) {
      const err = toError(e);
      error.value = err.message;
      throw err;
    }
  }

  const songCount = computed(() => songs.value.length);

  return {
    songs,
    songSentences,
    loaded,
    error,
    load,
    addSong,
    updateSong,
    removeSong,
    addSongSentence,
    updateSongSentence,
    removeSongSentence,
    addToLibrary,
    addManyToLibrary,
    replaceAll,
    songCount,
  };
});
