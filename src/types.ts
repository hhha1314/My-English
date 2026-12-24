export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export type LinkType = 'scene' | 'dialog' | 'expression' | 'similar' | 'synonym';

export type MasteryLevel = 'unfamiliar' | 'basic' | 'mastered';

export interface SentenceLink {
  targetId: number;
  type: LinkType;
  order: number;
}

/** 某一天正式复习的评分计数（仅正式 review() 写入；本地日期为键）。 */
export interface ReviewDayCount {
  total: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
}

/** 按本地日期（YYYY-MM-DD）归档的正式复习明细；缺失=该版本之前无明细。 */
export type ReviewDailyLog = Record<string, ReviewDayCount>;

export interface Sentence {
  id?: number;
  zh: string;
  en: string;
  category: string;
  note: string;
  /** 使用场景（非索引字段，可多选；旧数据缺失时视为未设置） */
  scenes?: string[];
  createdAt: number;
  updatedAt: number;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  wrongCount: number;
  nextReviewAt: number;
  /** 累计正式复习次数（仅正式 review() 每次 +1；旧数据缺失时按 reps+lapses 近似；非索引字段） */
  reviewTotal?: number;
  /** 最近一次正式复习时间（仅正式 review() 写入；非索引字段） */
  lastReviewedAt?: number;
  /** 按本地日期归档的正式复习评分明细（仅正式 review() 写入；非索引字段） */
  reviewDaily?: ReviewDailyLog;
  /** 重点收藏（非索引字段；旧数据缺失时视为未收藏） */
  favorite?: boolean;
  /** 关联句子（非索引字段，旧数据默认为空） */
  links?: SentenceLink[];
  /** 来源类型（非索引字段；缺失或 daily=日常积累，music=音乐导入） */
  sourceType?: 'daily' | 'music';
  /** 歌曲来源标记（非索引字段；缺失=日常积累句子） */
  sourceSongId?: number;
  sourceSongTitle?: string;
  sourceArtist?: string;
  sourceSongSentenceId?: number;
  /** 掌握程度（非索引字段；缺失=未设置） */
  mastery?: MasteryLevel;
}

export interface NewSentenceInput {
  zh: string;
  en: string;
  category: string;
  note: string;
  scenes: string[];
}

export interface Song {
  id?: number;
  title: string;
  artist: string;
  album: string;
  sourceUrl: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export type ImportStatus = 'pending' | 'imported';

export interface SongSentence {
  id?: number;
  songId: number;
  english: string;
  chinese: string;
  notes: string;
  /** 导入个人句库后的句子 id（用于幂等，避免重复导入） */
  importedSentenceId?: number;
  importStatus: ImportStatus;
  createdAt: number;
  updatedAt: number;
}

export type TrainingType = 'favorite' | 'scene' | 'song' | 'mastery';
export type TrainingStatus = 'in-progress' | 'completed';

export interface TrainingRecord {
  id?: number;
  type: TrainingType;
  scopeName: string;
  sentenceIds: number[];
  startedAt: number;
  completedAt: number;
  status: TrainingStatus;
  completedCount: number;
}
