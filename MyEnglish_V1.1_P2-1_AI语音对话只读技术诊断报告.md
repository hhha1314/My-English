# MyEnglish V1.1 P2-1 AI 英语语音对话系统只读技术诊断报告

> 诊断时间：2026-12-22
> 项目目录：`F:\BaiduSyncdisk\deepseekharness\MyEnglish`
> 本轮性质：**只读诊断**，未修改代码、未安装依赖、未改数据库、未接入任何真实 API、未产生费用。
> 说明：免费额度与价格均为调研时点信息，**以官方最新为准**（本轮 web 检索不可用，结论基于既有技术知识，实施前需重新核实）。

## 一、当前项目语音系统架构

| 组件 | 现状 | 位置 |
|---|---|---|
| TTS 语音合成 | `speechSynthesis`（Web Speech API），单例控制器，支持选音/语速/连续/暂停/继续/停止/防叠加 | `src/speech.ts` |
| 录音 | `getUserMedia` + `MediaRecorder`（仅跟读回放，**无语音识别**） | `src/views/TrainingView.vue:62-96` |
| 语音识别（STT） | **不存在**（grep 确认无 `SpeechRecognition`/`webkitSpeechRecognition`） | — |
| 网络请求 / API Key | **无**（无 `fetch`、无 apiKey） | — |
| 数据存储 | IndexedDB 单表 `sentences`（Dexie） | `src/db.ts` |
| 部署结构 | 纯静态 PWA（Vite → `dist/`），`public/_headers` + `sw.js`，**无后端** | — |

**结论**：当前只有「文字→语音」和「录音」，没有「语音→文字」，也没有任何服务端。AI 对话需要从零引入 STT + LLM（+ 可选发音评测）。

## 二、AI 对话可行性分析

- **技术可行**，但「像豆包一样自然实时对话」需要 streaming/realtime 管线（流式 ASR + 流式 LLM + 流式 TTS + 打断），复杂度与成本高，**不建议 V1 做**。
- **务实路线（推荐）**：**push-to-talk 轮次式对话** —— 点按说 → 录音 → STT → LLM → TTS 播放 → 下一轮。TTS 可直接复用 `speechSynthesis`，闭环最短、成本可控。
- 结论：**轮次式 V1 可行**；实时流式留作后续可选。

## 三、个人句库接入方案

- 句库本地已可读（`store.sentences`，Dexie）。
- **只读注入**：把「最近记录 / 当前分类 / 最近复习」中精选 N 条（如 5–10 条）英文表达作为 LLM 系统提示，引导 AI「优先创造机会让用户使用这些已学表达」。
- **不自动写库**：对话中新产生的表达，提供「保存到句库」按钮（复用 `store.add`），由用户主动触发。
- 关键：**不要全量注入句库**（token 费用会失控），只注入精选片段。

## 四、语音识别（STT）方案对比

| 方案 | 免费 | 离线 | 中国可用 | 质量 | 说明 |
|---|---|---|---|---|---|
| 浏览器 `webkitSpeechRecognition` | ✅ 免费 | ❌（走 Google 服务） | 弱/不稳 | 中 | 需 HTTPS + Chrome；中国网络下常不可用；OPPO 自带浏览器多不支持 |
| 云 ASR（讯飞/腾讯/阿里/百度） | 有限免费额度/付费 | ❌ | ✅ 好 | 高 | 需 API Key + 后端代理 |
| OpenAI Whisper API / Deepgram 等 | 付费（按分钟） | ❌ | 需代理 | 高 | 国际服务，中国访问需代理 |
| 本地 ASR（Vosk / Whisper.cpp WASM） | ✅ 免费 | ✅ | ✅ | 中 | 需内置模型（几十~几百 MB），移动端 CPU 压力大 |

**推荐**：优先尝试浏览器 `webkitSpeechRecognition`（免费）；在中国手机环境不可用时回退云 ASR。**但手机端浏览器 STT 大概率不可用，实际可能需要云 ASR（产生费用）**。

## 五、AI 对话服务及免费额度对比

（价格/额度以官方为准）

| 服务 | 国内可访问 | 大致成本/免费 | 备注 |
|---|---|---|---|
| DeepSeek（deepseek-chat） | ✅ | 极便宜，按 token；无长期独立免费额度 | 需确认浏览器 CORS，建议后端代理 |
| 豆包 / 火山方舟 | ✅ | 有低价档/部分免费额度 | 有文本+语音能力 |
| 智谱 GLM（glm-4-flash） | ✅ | 有免费档 | 便宜 |
| 通义千问 / Kimi | ✅ | 有免费额度/低价 | 国内 |
| Google Gemini / Groq / OpenAI | ❌（需代理） | 有免费档 | 国内不可直连 |

**结论**：中国用户优先 DeepSeek / 豆包 / 智谱 / 通义，均有低价或免费档。**API Key 不能放在前端**，必须经后端（serverless）代理。

## 六、发音纠正技术方案

**核心约束：发音纠正必须基于实际语音（音频）分析，不能只靠识别文字。**

- 纯文字 STT 只能做**语法/表达/用词**纠正，**无法判断发音**。
- 发音评估需要专用引擎：
  - 云发音评测 API（讯飞评测 / Azure Pronunciation Assessment / SpeechSuper / 驰声 / 腾讯智聆）——**多为付费或有限免费额度**。
  - 本地音素级对齐（Kaldi/forced-alignment）——浏览器内不现实。
- **建议**：V1 只做「语法/表达纠正（基于文字）」；发音纠正作为独立的付费能力单独评估，**不默认接入**（符合“不默认引入付费服务”）。若必须有发音纠正，需接入发音评测 API 并明确其费用。

## 七、手机端兼容性分析

- **TTS**：`speechSynthesis` 需 Chrome + Google TTS（既有结论；OPPO 自带浏览器不支持）。
- **STT**：`webkitSpeechRecognition` 需 Chrome + HTTPS + 可连 Google（中国弱）；OPPO 自带浏览器多不支持。
- **麦克风**：`getUserMedia` 需 HTTPS（当前局域网 `http://192.168.5.7:5173` 不可用）→ **AI 语音对话必须先部署 HTTPS**。
- 结论：手机端必须用 Chrome、必须 HTTPS。

## 八、推荐的整体技术架构

```
手机浏览器（Chrome，HTTPS）
 ├─ 录音 + STT：优先 webkitSpeechRecognition（免费）；失败回退云 ASR
 ├─ TTS：复用 speech.ts 的 speechSynthesis（免费）
 ├─ 对话逻辑：LLM 调用 → 经后端代理
 └─ 句库：本地 Dexie（只读注入精选片段 + 用户主动保存新表达）

轻量后端（serverless：Cloudflare Workers / EdgeOne Functions / Vercel）
 ├─ 保存 API Key（服务端密钥，不暴露前端）
 ├─ 代理 LLM 调用（解决 CORS / 防密钥泄露）
 ├─ 可选代理云 ASR / 发音评测
 └─ 限流 + 用量统计（控制费用）
```

- **最低成本版**：用户自备 API Key、存本地、浏览器直连——可免后端，但 CORS/密钥安全/费用失控风险高，**不推荐**。

## 九、分阶段开发计划

| 阶段 | 内容 |
|---|---|
| 阶段 0 | HTTPS 部署；确认目标浏览器 STT 可用性 |
| 阶段 1（P2-1 最小闭环） | push-to-talk 对话：录音→STT→LLM(经后端)→TTS 播放；暂停/继续/结束；句库只读注入 |
| 阶段 2（P2-2 句库连接） | 对话中主动「保存到句库」；引导使用已学表达 |
| 阶段 3（P2-3 智能纠正） | 语法/表达纠正（文字）；发音纠正（需发音评测 API，单独授权） |
| 阶段 4（可选） | 连续多轮上下文、流式 TTS、打断（实时管线，成本上升） |

## 十、可能产生的费用及风险

**费用**：
- 浏览器 STT + `speechSynthesis`：0 元（依赖浏览器能力）。
- 云 ASR（回退）：按分钟/次计费。
- LLM：按 token（多轮 + 句库注入会累积；DeepSeek 等单价低但非零）。
- 后端 serverless：免费额度内 0 元（Cloudflare Workers / EdgeOne 免费档）。
- 发音评测（若启用）：按次计费。

**风险**：
1. 浏览器 STT 在中国手机不可用 → 强依赖云 ASR → 成本上升。
2. API Key 放前端会泄露 → 必须后端代理。
3. 句库全量注入 → token 费用失控 → 必须限量注入。
4. 「自然实时对话」期望 vs 轮次式 V1 的现实差距。
5. 供应商免费额度政策变动。

---

## 推荐方案（结论）

1. **V1 采用 push-to-talk 轮次式对话**，不追求实时流式。
2. **STT**：优先浏览器 `webkitSpeechRecognition`（免费，需 HTTPS+Chrome），失败回退云 ASR（免费额度内优先）。
3. **LLM**：DeepSeek 或豆包/智谱（低价/免费档，国内可访问），经 **serverless 后端代理**（密钥保密 + 限流）。
4. **TTS**：复用 `speechSynthesis`（免费，不新增）。
5. **纠正**：V1 只做语法/表达（文字）；**发音纠正需音频评测引擎，单独评估，不默认付费**。
6. **句库**：只读注入精选片段 + 用户主动保存新表达，不自动写。

**本轮仅诊断，等待用户授权后再实施。**
