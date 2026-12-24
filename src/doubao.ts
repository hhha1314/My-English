import type { Sentence } from './types';

/** 去重键：英文原句（去空格、忽略大小写）。 */
function dedupeKey(s: Sentence): string {
  return s.en.trim().toLowerCase();
}

/**
 * 去重：同一英文句子只保留第一次出现；跳过空英文。
 * 不修改原数组与句子对象（只读）。
 */
export function dedupeSentences(list: Sentence[]): Sentence[] {
  const seen = new Set<string>();
  const out: Sentence[] = [];
  for (const s of list) {
    const key = dedupeKey(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/** 单句文本：英文原句 + 可选中文释义（纯文本，供复制/提示词共用）。 */
export function sentenceLine(s: Sentence): string {
  const en = s.en.trim();
  const zh = (s.zh ?? '').trim();
  return zh ? `${en}\n   ${zh}` : en;
}

function numberedLines(list: Sentence[]): string[] {
  return list.map((s, i) => `${i + 1}. ${sentenceLine(s)}`);
}

/**
 * 「复制到豆包」文本：编号 + 英文原句 + 中文释义，句子之间空行分隔。
 * 自动去重，避免重复导入相同句子。
 */
export function buildDoubaoCopyText(list: Sentence[]): string {
  const uniq = dedupeSentences(list);
  if (uniq.length === 0) return '';
  return numberedLines(uniq).join('\n\n');
}

/** 默认陪练提示词模板（用户选中句子自动插入）。 */
export const DOUBAO_PROMPT_HEAD = [
  '你是一位英语口语陪练老师。',
  '请围绕我提供的英语句子，与我进行自然的英语对话练习。',
  '',
  '要求：',
  '1. 尽量使用英语交流。',
  '2. 根据我的英语水平调整表达难度。',
  '3. 引导我主动使用提供的句子。',
  '4. 不要一次性讲解所有句子。',
  '5. 通过真实生活场景引导我表达。',
  '6. 只纠正影响理解的明显错误。',
  '7. 不要频繁打断对话。',
  '8. 必要时提供简短中文解释。',
  '9. 鼓励我自己组织语言，而不是简单重复。',
  '10. 根据我的回答自然延伸对话。',
  '',
  '我的练习句子：',
].join('\n');

/** 生成豆包陪练提示词：默认要求 + 用户选中的句子（自动去重）。 */
export function buildDoubaoPrompt(list: Sentence[]): string {
  const uniq = dedupeSentences(list);
  const body = uniq.length === 0 ? '（尚未选择句子）' : numberedLines(uniq).join('\n');
  return `${DOUBAO_PROMPT_HEAD}\n${body}`;
}

/** 豆包官方网页入口（仅外部链接，不调用任何 API）。 */
export const DOUBAO_WEB_URL = 'https://www.doubao.com/chat/';
