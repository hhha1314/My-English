import { describe, expect, it } from 'vitest';
import {
  canContinuousPlayAudio,
  canPlayReviewAudio,
  getReviewCardFace,
  type ReviewDirection,
} from '../src/sentenceState';

const sentence = { en: 'Nice to meet you.', zh: '很高兴认识你。' };
const directions: ReviewDirection[] = ['en-zh', 'zh-en'];

describe('P2-04 复习记忆方向', () => {
  it('英→中：正面英文，未揭示时显示提示，揭示后显示中文', () => {
    expect(getReviewCardFace(sentence, 'en-zh', false)).toEqual({
      prompt: sentence.en,
      answer: sentence.zh,
      showAnswer: false,
      hint: '点按卡片显示中文',
    });
    expect(getReviewCardFace(sentence, 'en-zh', true)).toEqual({
      prompt: sentence.en,
      answer: sentence.zh,
      showAnswer: true,
      hint: '点按卡片显示中文',
    });
  });

  it('中→英：正面中文，未揭示时隐藏英文，揭示后显示英文', () => {
    expect(getReviewCardFace(sentence, 'zh-en', false)).toEqual({
      prompt: sentence.zh,
      answer: sentence.en,
      showAnswer: false,
      hint: '点按卡片显示英文',
    });
    expect(getReviewCardFace(sentence, 'zh-en', true)).toEqual({
      prompt: sentence.zh,
      answer: sentence.en,
      showAnswer: true,
      hint: '点按卡片显示英文',
    });
  });

  it('错句本（bilingual）：无论方向与揭示状态，始终双语显示', () => {
    for (const direction of directions) {
      for (const revealed of [false, true]) {
        expect(getReviewCardFace(sentence, direction, revealed, true)).toEqual({
          prompt: sentence.en,
          answer: sentence.zh,
          showAnswer: true,
          hint: '',
        });
      }
    }
  });

  it('音频：英→中可播放；中→英揭示前禁止，揭示后允许单句播放', () => {
    expect(canPlayReviewAudio('en-zh', false)).toBe(true);
    expect(canPlayReviewAudio('en-zh', true)).toBe(true);
    expect(canPlayReviewAudio('zh-en', false)).toBe(false);
    expect(canPlayReviewAudio('zh-en', true)).toBe(true);
  });

  it('错句本音频不受方向影响：任何方向都可播放', () => {
    for (const direction of directions) {
      expect(canPlayReviewAudio(direction, false, true)).toBe(true);
      expect(canContinuousPlayAudio(direction, true)).toBe(true);
    }
  });

  it('连续播放：英→中允许；中→英禁用，避免提前听到后续英文答案', () => {
    expect(canContinuousPlayAudio('en-zh')).toBe(true);
    expect(canContinuousPlayAudio('zh-en')).toBe(false);
  });
});
