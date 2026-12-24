# MyEnglish 手机端语音故障诊断报告（只读）

> 诊断时间：2026-12-22
> 项目目录：`F:\BaiduSyncdisk\deepseekharness\MyEnglish`
> 访问方式：OPPO 手机局域网 `http://192.168.5.7:5173/`
> 本轮性质：只读检查，未修改任何代码、配置、数据库或数据。

## 一、根本原因及证据

### 1.1 代码触发链（已逐行核实）

1. `src/speech.ts:21-23` 判定是否支持语音：
   ```ts
   function isSupported(): boolean {
     return typeof window !== 'undefined' && 'speechSynthesis' in window;
   }
   ```
2. `src/speech.ts:37-49` `initSpeech()`：当 `isSupported()` 为 false 时，`speechState.supported = false` 并直接 return。
3. `src/views/ProfileView.vue:134`：
   ```html
   <p v-if="!speechState.supported" class="muted">当前浏览器不支持语音合成。</p>
   ```
   这条提示**只在 `speechState.supported === false` 时出现**。

**因此：手机显示「当前浏览器不支持语音合成」，等价于该手机浏览器中 `window.speechSynthesis` 不存在（undefined）。**

### 1.2 为什么所有播放入口都没声音

所有播放入口都统一调用 `src/speech.ts`：

| 入口 | 位置 | 调用 |
|---|---|---|
| 句库单句播放 | `LibraryView.vue:182-183` | `speak()` |
| 训练听力/阅读播放 | `TrainingView.vue:44,50` | `speak()` |
| 训练连续播放 | `TrainingView.vue:56` | `playQueue()` |
| 复习英文/中文/连续 | `ReviewView.vue:48,54,60` | `speak()` / `playQueue()` |
| 句子详情播放 | `SentenceDetail.vue:92,96` | `speak()` |

而 `speak()`（`speech.ts:107-108`）与 `playQueue()`（`speech.ts:134-135`）的第一行都是：
```ts
if (!isSupported() || !text) return;
```
**当 `speechSynthesis` 不存在时，这些函数静默直接返回（无异常、无声音、无提示）。** 这就是「点击扬声器没声音、连续播放也没声音」的原因。

### 1.3 跟读录音的独立原因

`TrainingView.vue:68` 使用 `navigator.mediaDevices.getUserMedia({ audio: true })`。

- `getUserMedia` 要求**安全上下文（HTTPS 或 localhost）**。
- 手机通过 `http://192.168.5.7:5173/` 访问，**不是安全上下文**，`navigator.mediaDevices` 为 undefined 或调用被浏览器拒绝。
- 代码已正确捕获该错误（`TrainingView.vue` try/catch），并提示「无法使用麦克风（需 HTTPS 或 localhost…）」。

**结论：跟读录音失效是 HTTP 环境限制，不是程序错误。**

## 二、受影响的功能

| 功能 | 是否受影响 | 原因 |
|---|---|---|
| 句库单句播放 | ❌ 无声 | 浏览器无 `speechSynthesis` |
| 训练听力/阅读播放 | ❌ 无声 | 同上 |
| 训练连续播放 | ❌ 无声 | 同上 |
| 训练上一句/下一句 | 切换正常，但播放无声 | 同上 |
| 复习英文/中文/连续播放 | ❌ 无声 | 同上 |
| 跟读录音 | ❌ 不可用 | HTTP 非安全上下文 |
| 语音设置页 | 显示「不支持语音合成」，语音下拉为空 | 浏览器无 `speechSynthesis` |

## 三、浏览器兼容性问题与代码问题的区分

| 项 | 归类 |
|---|---|
| `window.speechSynthesis` 不存在 | **浏览器兼容性问题**（OPPO 自带浏览器/WebView 未实现 Web Speech API 的语音合成） |
| `getUserMedia` 在 HTTP 下不可用 | **环境限制**（浏览器安全策略，非代码） |
| 代码检测 support 并显示提示 | 代码**正确** |
| 播放入口静默返回、无提示 | 代码**体验缺陷**（次要，非根因）：不支持的浏览器里点播放无任何反馈 |
| en-US 选音、语速、voiceschanged 处理 | 代码**正确**（`speech.ts:75-96`、`44-48`） |

**一句话结论：根因是「手机浏览器不支持 speechSynthesis」，代码实现与报告所述一致，并未虚报；问题出在真机使用了不支持该 API 的浏览器。**

## 四、推荐修复方案（按优先级，需另行授权后才实施）

1. **优先（无需改代码）**：在 OPPO 手机上安装并使用 **Google Chrome** 打开 `http://192.168.5.7:5173/`（而非 OPPO 自带浏览器/其它 WebView）。Chrome for Android 支持 `speechSynthesis`。
   - 若 Chrome 里英文仍无声，多半是缺英文 TTS 语音包：安装 **Google TTS（com.google.android.tts）**，再到「我的 → 语音设置」选择英文语音试听。
2. **代码体验加固（小改）**：当 `!speechState.supported` 时，在句库/训练/复习的播放按钮点击后给出明确提示（如「当前浏览器不支持语音，请用 Chrome 打开」），避免“点了没反应”。
3. **语音引擎兜底（中改，需评估）**：见第五节。

## 五、是否需要独立音频播放引擎

- 现状：播放**完全依赖** `speechSynthesis`，没有第二引擎。在不支持该 API 的浏览器里必然无声。
- “独立音频播放引擎”可行的关键是：`<audio>`/`AudioContext` 播放 MP3 是**几乎所有浏览器都支持**的；难点在“把文字变语音”的 TTS 来源：
  - 方案 A：**免费在线 TTS 预生成/按需生成 MP3**（如 Edge TTS 等免费接口），再用 HTMLAudioElement 播放。可覆盖无 speechSynthesis 的浏览器，但需联网，且免费在线 TTS 多为非官方接口、存在稳定性风险（不涉及收费 API）。
  - 方案 B：内置离线 TTS 引擎（如 espeak-ng WASM）。完全离线，但英语音质机械、体积增大。
  - 方案 C：维持 speechSynthesis 为主（用 Chrome + Google TTS），不引入第二引擎。音质最好、零依赖，但对浏览器有要求。

**建议**：本轮先采用方案 C（改用 Chrome + Google TTS 验收）；后续如确认目标机型自带浏览器必须支持，再授权评估方案 A 的免费在线 TTS 兜底（明确不是收费服务）。

## 六、如何检查 OPPO 手机实际运行环境（诊断方法）

不要用电脑浏览器结论替代手机结论。请在**手机浏览器**上获取以下信息（二选一）：

### 方法 1（推荐）：Chrome 远程调试

1. 手机用 USB 连电脑，开启「开发者选项 → USB 调试」。
2. 电脑 Chrome 打开 `chrome://inspect`，在手机 Chrome 打开 `http://192.168.5.7:5173/`。
3. 在 inspect 的 Console 里粘贴并运行：

```js
JSON.stringify({
  ua: navigator.userAgent,
  speechSynthesis: 'speechSynthesis' in window,
  SpeechSynthesisUtterance: 'SpeechSynthesisUtterance' in window,
  getVoices: (window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function')
    ? window.speechSynthesis.getVoices().length : 'N/A',
  voicesList: (window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function')
    ? window.speechSynthesis.getVoices().map(v => `${v.lang}:${v.name}`) : [],
  audioElement: typeof Audio !== 'undefined',
  AudioContext: ('AudioContext' in window) || ('webkitAudioContext' in window),
  mediaDevices: !!navigator.mediaDevices,
  getUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  MediaRecorder: 'MediaRecorder' in window,
  isSecureContext: window.isSecureContext,
  protocol: location.protocol,
}, null, 2)
```

### 方法 2（快速判断，无需控制台）

直接看 UserAgent 判断浏览器类型：在浏览器地址栏访问任意「UA 查看」网站，或看浏览器「关于」页面。**关键判断点**：是否 Google Chrome、是否 OPPO 自带浏览器/微信/QQ 内嵌 WebView。

### 需要重点采集的字段

- `UserAgent`：判断浏览器内核与是否 Chrome。
- `speechSynthesis`：true/false（本次故障预期为 false）。
- `getVoices()` 数量与 `voicesList`：是否含 `en-US` 语音。
- `isSecureContext` + `protocol`：判断录音为何被禁。
- `AudioContext` / `audioElement`：判断后续独立音频引擎可行性。

## 七、修复后如何在 OPPO 手机验收

1. 安装 **Google Chrome** 与 **Google TTS**。
2. 手机 Chrome 打开 `http://192.168.5.7:5173/`。
3. 「我的 → 语音设置」：不应再显示「不支持语音合成」；语音下拉应出现英文语音，点「试听」有声音。
4. 句库点 🔊 英文、中文，均有声；训练「播放英文」「连续」「上一句/下一句」均有声；复习英文/中文/连续均有声；快速连点不叠加。
5. 语速滑块调 1.0 / 1.3，语速应有明显变化。
6. **跟读录音**：局域网 HTTP 下仍不可用（安全限制）。完整验收需部署到 HTTPS 后在 Chrome 中测试录音/回放。

---

**本轮只读诊断到此结束，未修改任何代码、配置、数据库与数据，等待下一步授权。**
