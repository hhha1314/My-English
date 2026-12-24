import { reactive } from 'vue';

export type SpeechLang = 'en-US' | 'zh-CN';

export const speechState = reactive({
  supported: false,
  ready: false,
  hasVoices: false,
  speaking: false,
  paused: false,
  queueTotal: 0,
  currentIndex: -1,
  error: '',
});

const RATE_KEY = 'myenglish.ttsRate';
const VOICE_KEY = 'myenglish.ttsVoice';

let voices: SpeechSynthesisVoice[] = [];

function isSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function normalizeLang(lang: string): string {
  return (lang || '').replace('_', '-');
}

function loadVoices(): void {
  if (!isSupported()) return;
  voices = window.speechSynthesis.getVoices();
  speechState.ready = true;
  speechState.hasVoices = voices.length > 0;
}

/** 应用启动时调用一次：加载语音列表并监听异步 voiceschanged。 */
export function initSpeech(): void {
  if (!isSupported()) {
    speechState.supported = false;
    return;
  }
  speechState.supported = true;
  loadVoices();
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
  } else {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
}

export function getVoices(): SpeechSynthesisVoice[] {
  return voices;
}

export function getSelectedVoice(): SpeechSynthesisVoice | undefined {
  const uri = localStorage.getItem(VOICE_KEY);
  if (!uri) return undefined;
  return voices.find((v) => v.voiceURI === uri);
}

export function setSelectedVoice(uri: string): void {
  localStorage.setItem(VOICE_KEY, uri);
}

export function getRate(): number {
  const v = Number(localStorage.getItem(RATE_KEY));
  return Number.isFinite(v) && v > 0 ? v : 1.0;
}

export function setRate(v: number): void {
  localStorage.setItem(RATE_KEY, String(v));
}

/** 优先选择自然、清晰的本地英语语音。 */
function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const want = normalizeLang(lang);
  const base = want.split('-')[0].toLowerCase();
  return (
    voices.find((v) => normalizeLang(v.lang) === want && v.localService) ||
    voices.find((v) => normalizeLang(v.lang) === want) ||
    voices.find((v) => normalizeLang(v.lang).split('-')[0].toLowerCase() === base && v.localService) ||
    voices.find((v) => normalizeLang(v.lang).split('-')[0].toLowerCase() === base) ||
    undefined
  );
}

function makeUtterance(text: string, lang: SpeechLang, rate?: number): SpeechSynthesisUtterance {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = typeof rate === 'number' ? rate : getRate();
  const selected = getSelectedVoice();
  const selectedBase = selected ? normalizeLang(selected.lang).split('-')[0].toLowerCase() : '';
  const wantBase = lang.split('-')[0].toLowerCase();
  const voice = selected && selectedBase === wantBase ? selected : pickVoice(lang);
  if (voice) u.voice = voice;
  return u;
}

function resetState(): void {
  speechState.speaking = false;
  speechState.paused = false;
  speechState.queueTotal = 0;
  speechState.currentIndex = -1;
}

/** 播放单句（先停止当前播放，避免叠加）。 */
export function speak(text: string, lang: SpeechLang = 'en-US', rate?: number): void {
  if (!isSupported() || !text) return;
  stop();
  const u = makeUtterance(text, lang, rate);
  u.onstart = () => {
    speechState.speaking = true;
    speechState.paused = false;
    speechState.queueTotal = 1;
    speechState.currentIndex = 0;
  };
  u.onend = () => resetState();
  u.onerror = (e) => {
    const err = typeof e?.error === 'string' ? e.error : '';
    if (err !== 'canceled' && err !== 'interrupted') {
      speechState.error = err || '语音播放失败';
    }
    resetState();
  };
  window.speechSynthesis.speak(u);
}

export interface QueueItem {
  text: string;
  lang: SpeechLang;
}

/** 连续播放一组句子。 */
export function playQueue(items: QueueItem[], rate?: number): void {
  if (!isSupported() || items.length === 0) return;
  stop();
  speechState.queueTotal = items.length;
  items.forEach((item, i) => {
    const u = makeUtterance(item.text, item.lang, rate);
    u.onstart = () => {
      speechState.speaking = true;
      speechState.paused = false;
      speechState.currentIndex = i;
    };
    u.onend = () => {
      if (i === items.length - 1) resetState();
    };
    u.onerror = (e) => {
      const err = typeof e?.error === 'string' ? e.error : '';
      if (err !== 'canceled' && err !== 'interrupted' && i === items.length - 1) {
        speechState.error = err || '语音播放失败';
      }
      if (i === items.length - 1) resetState();
    };
    window.speechSynthesis.speak(u);
  });
}

export function pause(): void {
  if (!isSupported()) return;
  window.speechSynthesis.pause();
  speechState.paused = true;
}

export function resume(): void {
  if (!isSupported()) return;
  window.speechSynthesis.resume();
  speechState.paused = false;
}

export function stop(): void {
  if (!isSupported()) return;
  window.speechSynthesis.cancel();
  speechState.error = '';
  resetState();
}

export function isSpeechSupported(): boolean {
  return isSupported();
}
