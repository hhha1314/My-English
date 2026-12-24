import type { Sentence, SongSentence } from './types';

export type ImportAction = 'skip-imported' | 'fail-empty' | 'link-existing' | 'create';

/** 判断一条歌曲句子的导入动作（纯函数，便于测试）。 */
export function decideImportAction(
  ss: SongSentence,
  library: Sentence[],
): { action: ImportAction; existingId?: number } {
  if (ss.importStatus === 'imported' || ss.importedSentenceId != null) {
    return { action: 'skip-imported' };
  }
  if (!ss.english.trim()) {
    return { action: 'fail-empty' };
  }
  const existing = library.find((s) => s.en.trim().toLowerCase() === ss.english.trim().toLowerCase());
  if (existing) {
    return { action: 'link-existing', existingId: existing.id };
  }
  return { action: 'create' };
}

export interface SourceSong {
  id: number;
  title: string;
  count: number;
}

/** 从句子中提取不同的音乐来源歌曲（按歌曲 id 去重，并统计句子数）。 */
export function distinctSourceSongs(sentences: Sentence[]): SourceSong[] {
  const map = new Map<number, { title: string; count: number }>();
  for (const s of sentences) {
    if (s.sourceType === 'music' && s.sourceSongId != null) {
      const entry = map.get(s.sourceSongId) ?? { title: s.sourceSongTitle ?? '', count: 0 };
      entry.count += 1;
      map.set(s.sourceSongId, entry);
    }
  }
  return [...map.entries()].map(([id, v]) => ({ id, title: v.title, count: v.count }));
}

/** 只获取某歌曲关联的句库句子。 */
export function filterBySong(sentences: Sentence[], songId: number): Sentence[] {
  return sentences.filter((s) => s.sourceSongId === songId);
}
