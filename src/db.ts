import Dexie, { type Table } from 'dexie';
import type { Sentence, Song, SongSentence, TrainingRecord } from './types';

class MyEnglishDB extends Dexie {
  sentences!: Table<Sentence, number>;
  songs!: Table<Song, number>;
  songSentences!: Table<SongSentence, number>;
  trainings!: Table<TrainingRecord, number>;

  constructor() {
    super('myenglish-db');
    this.version(1).stores({
      sentences: '++id, category, nextReviewAt, createdAt, updatedAt',
    });
    this.version(2).stores({
      sentences: '++id, category, nextReviewAt, createdAt, updatedAt',
      songs: '++id, createdAt, updatedAt',
      songSentences: '++id, songId, createdAt, updatedAt',
    });
    this.version(3).stores({
      sentences: '++id, category, nextReviewAt, createdAt, updatedAt',
      songs: '++id, createdAt, updatedAt',
      songSentences: '++id, songId, createdAt, updatedAt',
      trainings: '++id, type, status, startedAt, completedAt',
    });
    this.on('blocked', () => {
      // IndexedDB 升级被其它页面/标签页持有的旧连接阻塞
      console.warn('[myenglish] 数据库升级被阻塞：请关闭其它标签页后刷新');
    });
  }
}

export const db = new MyEnglishDB();

/** 音乐表是否已就绪（即数据库已成功升级到 v2）。 */
export function musicTablesReady(): boolean {
  return !!(db.songs && db.songSentences);
}

/** 训练表是否已就绪（即数据库已成功升级到 v3）。 */
export function trainingsTablesReady(): boolean {
  return !!db.trainings;
}
