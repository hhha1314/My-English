import type { LinkType, Sentence, SentenceLink, Song, SongSentence, TrainingRecord } from './types';
import { normalizeScenes } from './scenes';
import { normalizeReviewDaily } from './reviewLog';

const LINK_TYPES: LinkType[] = ['scene', 'dialog', 'expression', 'similar', 'synonym'];

function num(v: unknown, d: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}

function isLinkType(v: unknown): v is LinkType {
  return typeof v === 'string' && (LINK_TYPES as string[]).includes(v);
}

/** 规范化 links：校验字段、按 targetId+type 去重，避免恢复时产生重复关联。 */
function normalizeLinks(raw: unknown): SentenceLink[] {
  if (!Array.isArray(raw)) return [];
  const out: SentenceLink[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const { targetId, type } = r;
    if (typeof targetId !== 'number' || !Number.isInteger(targetId) || targetId <= 0) continue;
    if (!isLinkType(type)) continue;
    const key = `${targetId}:${type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ targetId, type, order: num(r.order, 0) });
  }
  return out;
}

export function normalizeSentence(raw: unknown): Sentence | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const zh = typeof r.zh === 'string' ? r.zh : '';
  const en = typeof r.en === 'string' ? r.en : '';
  if (!zh && !en) return null;
  const now = Date.now();

  const id = typeof r.id === 'number' && Number.isInteger(r.id) && r.id > 0 ? r.id : undefined;
  const links = normalizeLinks(r.links);
  const scenes = normalizeScenes(r.scenes);
  const reviewTotal =
    typeof r.reviewTotal === 'number' && Number.isFinite(r.reviewTotal) && r.reviewTotal >= 0
      ? Math.floor(r.reviewTotal)
      : undefined;
  const favorite = typeof r.favorite === 'boolean' ? r.favorite : undefined;
  const sourceType = r.sourceType === 'music' || r.sourceType === 'daily' ? r.sourceType : undefined;
  const sourceSongId =
    typeof r.sourceSongId === 'number' && Number.isInteger(r.sourceSongId) && r.sourceSongId > 0
      ? r.sourceSongId
      : undefined;
  const sourceSongTitle = typeof r.sourceSongTitle === 'string' ? r.sourceSongTitle : '';
  const sourceArtist = typeof r.sourceArtist === 'string' ? r.sourceArtist : '';
  const sourceSongSentenceId =
    typeof r.sourceSongSentenceId === 'number' && Number.isInteger(r.sourceSongSentenceId) && r.sourceSongSentenceId > 0
      ? r.sourceSongSentenceId
      : undefined;
  const mastery = r.mastery === 'unfamiliar' || r.mastery === 'basic' || r.mastery === 'mastered' ? r.mastery : undefined;
  const lastReviewedAt =
    typeof r.lastReviewedAt === 'number' && Number.isFinite(r.lastReviewedAt) && r.lastReviewedAt > 0
      ? r.lastReviewedAt
      : undefined;
  const reviewDaily = normalizeReviewDaily(r.reviewDaily);

  const sentence: Sentence = {
    zh,
    en,
    category: typeof r.category === 'string' && r.category ? r.category : '未分类',
    note: typeof r.note === 'string' ? r.note : '',
    createdAt: num(r.createdAt, now),
    updatedAt: num(r.updatedAt, now),
    interval: num(r.interval, 0),
    ease: num(r.ease, 2.5),
    reps: num(r.reps, 0),
    lapses: num(r.lapses, 0),
    wrongCount: num(r.wrongCount, 0),
    nextReviewAt: num(r.nextReviewAt, now),
  };

  // 保留主键 id：恢复后 links.targetId 仍能指向有效句子；无有效 id 时由数据库自动生成。
  if (id !== undefined) sentence.id = id;
  // 保留累计正式复习次数；旧备份没有该字段时省略（由 reps+lapses 兼容计算）。
  if (reviewTotal !== undefined) sentence.reviewTotal = reviewTotal;
  // 保留收藏状态；旧备份没有该字段时省略（视为未收藏）。
  if (favorite !== undefined) sentence.favorite = favorite;
  // 保留来源类型；旧备份没有该字段时省略（视为日常积累）。
  if (sourceType !== undefined) sentence.sourceType = sourceType;
  // 保留歌曲来源标记；旧备份没有该字段时省略（视为日常积累）。
  if (sourceSongId !== undefined) {
    sentence.sourceSongId = sourceSongId;
    sentence.sourceSongTitle = sourceSongTitle;
  }
  if (sourceArtist) sentence.sourceArtist = sourceArtist;
  if (sourceSongSentenceId !== undefined) sentence.sourceSongSentenceId = sourceSongSentenceId;
  if (mastery !== undefined) sentence.mastery = mastery;
  // 保留正式复习明细；旧备份没有该字段时省略（历史数据没有每日明细，统计中如实显示）。
  if (lastReviewedAt !== undefined) sentence.lastReviewedAt = lastReviewedAt;
  if (Object.keys(reviewDaily).length > 0) sentence.reviewDaily = reviewDaily;
  // 保留使用场景；旧备份没有该字段时省略（视为未设置）。
  if (Array.isArray(r.scenes)) sentence.scenes = scenes;
  // 只要原始备份里存在 links（含空数组）就保留，保证往返一致；旧备份无该字段则省略。
  if (Array.isArray(r.links)) sentence.links = links;

  return sentence;
}

export function normalizeSong(raw: unknown): Song | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title : '';
  const artist = typeof r.artist === 'string' ? r.artist : '';
  if (!title && !artist) return null;
  const now = Date.now();
  const song: Song = {
    title,
    artist,
    album: typeof r.album === 'string' ? r.album : '',
    sourceUrl: typeof r.sourceUrl === 'string' ? r.sourceUrl : '',
    notes: typeof r.notes === 'string' ? r.notes : '',
    createdAt: num(r.createdAt, now),
    updatedAt: num(r.updatedAt, now),
  };
  const id = typeof r.id === 'number' && Number.isInteger(r.id) && r.id > 0 ? r.id : undefined;
  if (id !== undefined) song.id = id;
  return song;
}

export function normalizeSongSentence(raw: unknown): SongSentence | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const english = typeof r.english === 'string' ? r.english : '';
  const chinese = typeof r.chinese === 'string' ? r.chinese : '';
  if (!english && !chinese) return null;
  const now = Date.now();
  const ss: SongSentence = {
    songId: num(r.songId, 0),
    english,
    chinese,
    notes: typeof r.notes === 'string' ? r.notes : '',
    importStatus: r.importStatus === 'imported' ? 'imported' : 'pending',
    createdAt: num(r.createdAt, now),
    updatedAt: num(r.updatedAt, now),
  };
  const id = typeof r.id === 'number' && Number.isInteger(r.id) && r.id > 0 ? r.id : undefined;
  if (id !== undefined) ss.id = id;
  const importedSentenceId =
    typeof r.importedSentenceId === 'number' && Number.isInteger(r.importedSentenceId) && r.importedSentenceId > 0
      ? r.importedSentenceId
      : undefined;
  if (importedSentenceId !== undefined) ss.importedSentenceId = importedSentenceId;
  return ss;
}

export function normalizeTrainingRecord(raw: unknown): TrainingRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const type = r.type === 'favorite' || r.type === 'scene' || r.type === 'song' || r.type === 'mastery' ? r.type : null;
  if (!type) return null;
  const sentenceIds = Array.isArray(r.sentenceIds)
    ? r.sentenceIds.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0)
    : [];
  const rec: TrainingRecord = {
    type,
    scopeName: typeof r.scopeName === 'string' ? r.scopeName : '',
    sentenceIds,
    startedAt: num(r.startedAt, 0),
    completedAt: typeof r.completedAt === 'number' && Number.isFinite(r.completedAt) ? r.completedAt : 0,
    status: r.status === 'completed' ? 'completed' : 'in-progress',
    completedCount: num(r.completedCount, 0),
  };
  const id = typeof r.id === 'number' && Number.isInteger(r.id) && r.id > 0 ? r.id : undefined;
  if (id !== undefined) rec.id = id;
  return rec;
}
