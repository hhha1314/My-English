import { beforeEach, describe, expect, it, vi } from 'vitest';

// 模拟 @/db：音乐表未就绪（songs/songSentences 为 undefined），验证不再静默失败。
vi.mock('@/db', () => {
  const db = { songs: undefined, songSentences: undefined };
  return {
    db,
    musicTablesReady: () => !!(db.songs && db.songSentences),
  };
});

import { createPinia, setActivePinia } from 'pinia';
import { useSongs } from '../src/store/useSongs';

describe('useSongs 错误处理（P0 修复）', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('音乐表未就绪时 addSong 抛出明确错误，并把错误写入 store.error', async () => {
    const store = useSongs();
    await expect(
      store.addSong({ title: 'Hello', artist: 'Adele', album: '', sourceUrl: '', notes: '' }),
    ).rejects.toThrow('数据库尚未升级');
    expect(store.error).toBe('数据库尚未升级，请刷新页面后重试');
  });

  it('音乐表未就绪时 addSongSentence 同样抛出明确错误', async () => {
    const store = useSongs();
    await expect(
      store.addSongSentence(1, { english: 'Hello', chinese: '你好', notes: '' }),
    ).rejects.toThrow('数据库尚未升级');
  });

  it('音乐表未就绪时 removeSong 抛出明确错误（不静默）', async () => {
    const store = useSongs();
    await expect(store.removeSong(1)).rejects.toThrow('数据库尚未升级');
  });
});
