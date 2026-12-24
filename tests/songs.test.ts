import { describe, expect, it } from 'vitest';
import { normalizeSentence, normalizeSong, normalizeSongSentence } from '../src/backup';

describe('V1.3 音乐素材备份兼容', () => {
  it('normalizeSong 保留字段；缺歌手可仅按歌名恢复；空对象返回 null', () => {
    const s = normalizeSong({
      id: 3,
      title: 'Hello',
      artist: 'Adele',
      album: '25',
      sourceUrl: 'https://x',
      notes: '备注',
      createdAt: 1,
      updatedAt: 2,
    });
    expect(s).toMatchObject({ id: 3, title: 'Hello', artist: 'Adele', album: '25', sourceUrl: 'https://x', notes: '备注' });
    expect(normalizeSong({ title: 'X' })).toMatchObject({ title: 'X', artist: '', album: '', sourceUrl: '', notes: '' });
    expect(normalizeSong({})).toBeNull();
  });

  it('normalizeSongSentence 保留 songId / importedSentenceId / importStatus', () => {
    const ss = normalizeSongSentence({
      id: 5,
      songId: 3,
      english: 'Hello',
      chinese: '你好',
      notes: '',
      importedSentenceId: 9,
      importStatus: 'imported',
      createdAt: 1,
      updatedAt: 2,
    });
    expect(ss).toMatchObject({ id: 5, songId: 3, english: 'Hello', importStatus: 'imported', importedSentenceId: 9 });
    const pending = normalizeSongSentence({ songId: 3, english: 'Hello', chinese: '你好' });
    expect(pending!.importStatus).toBe('pending');
    expect(pending!.importedSentenceId).toBeUndefined();
    expect(normalizeSongSentence({})).toBeNull();
  });

  it('normalizeSentence 保留来源类型与歌曲标记；旧数据无该标记', () => {
    const s = normalizeSentence({ zh: '你好', en: 'Hello', sourceType: 'music', sourceSongId: 3, sourceSongTitle: 'Hello' });
    expect(s!.sourceType).toBe('music');
    expect(s!.sourceSongId).toBe(3);
    expect(s!.sourceSongTitle).toBe('Hello');
    const old = normalizeSentence({ zh: '你好', en: 'Hello' });
    expect(old!.sourceType).toBeUndefined();
    expect(old!.sourceSongId).toBeUndefined();
    const round = normalizeSentence(JSON.parse(JSON.stringify(s)));
    expect(round!.sourceType).toBe('music');
    expect(round!.sourceSongTitle).toBe('Hello');
  });

  it('normalizeSentence 保留完整来源信息（歌手 / 歌曲句子 id）', () => {
    const s = normalizeSentence({
      zh: '你好',
      en: 'Hello',
      sourceType: 'music',
      sourceSongId: 3,
      sourceSongTitle: 'Hello',
      sourceArtist: 'Adele',
      sourceSongSentenceId: 7,
    });
    expect(s!.sourceArtist).toBe('Adele');
    expect(s!.sourceSongSentenceId).toBe(7);
    const round = normalizeSentence(JSON.parse(JSON.stringify(s)));
    expect(round!.sourceArtist).toBe('Adele');
    expect(round!.sourceSongSentenceId).toBe(7);
  });
});
