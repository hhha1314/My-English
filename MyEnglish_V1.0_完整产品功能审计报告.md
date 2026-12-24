# MyEnglish V1.0 完整产品功能审计报告（只读）

> 审计时间：2026-12-22
> 项目目录：`F:\BaiduSyncdisk\deepseekharness\MyEnglish`
> 项目版本：1.0.0（`package.json`）
> 审计性质：**只读**，未修改任何代码、数据库、依赖、备份，未构建、未部署、未进入其它项目。

## 〇、审计状态定义

| 状态 | 含义 |
|---|---|
| A | 已实现，有代码证据，且有测试或运行证据 |
| B | 部分实现（只完成部分流程，或只有界面无完整业务逻辑） |
| C | 未实现（代码中无对应实现） |
| D | 已实现但存在故障（有明确错误/数据不一致证据） |
| 待真机验收 | 只读代码无法确认运行时行为，需 OPPO 真机确认（附加标记，不改变 A/B/C/D 主状态） |

> 判断原则：**不因有测试文件就判通过，不因页面有按钮就判完成**；逐项核对“字段是否进数据模型与数据库 + 是否有真实业务逻辑 + 是否有测试/证据”。

## 一、六大模块完整功能清单与状态

### 模块 1：首页

| # | 功能 | 状态 | 证据 |
|---|---|---|---|
| 1 | 今日待复习数量 | A | `HomeView.vue:7` `nextReviewAt <= Date.now()`，与复习“间隔”队列同源 |
| 2 | 今日新学数量 | A | `HomeView.vue:8-11` `createdAt` 为今天 |
| 3 | 句库总数 | A | `HomeView.vue:14` `totalCount` |
| 4 | 错句数量 | A | `HomeView.vue:13` `wrongCount > 0` |
| 5 | 学习进度 | A | `HomeView.vue:15` 已掌握/总数百分比 |
| 6 | 已掌握数量 | A | `HomeView.vue:12` `reps >= 3`（启发式，见 §八） |
| 7 | 快捷入口 | A | `HomeView.vue:26,34,38,57-59` 三个 router-link |
| 8 | 与句库/复习数据一致 | A | 全部派生自同一 `store.sentences` |

### 模块 2：个人句库

| # | 功能 | 状态 | 证据 |
|---|---|---|---|
| 1 | 新增英文句子 | A | `store.add()` + `LibraryView.vue` 表单 |
| 2 | 中文翻译 | A | `types.ts:13` `zh` 字段 |
| 3 | 8 个分类 | A | `categories.ts` `PRESET_CATEGORIES`（8 项） |
| 4 | 分类管理（新增/删除） | A | `store.addCategory/deleteCategory` + `LibraryView` 管理面板；删除安全归入「其他」 |
| 5 | 搜索 | A | `LibraryView` `filtered`（zh/en/note 模糊匹配） |
| 6 | 编辑 | A | `store.update()` + 编辑表单 |
| 7 | 删除 | A | `store.remove()` + confirm；同时清理关联引用 |
| 8 | 备注 | A | `types.ts:16` `note` 字段 |
| 9 | 使用场景记录 | **C** | `types.ts` / `db.ts` 无该字段，无 UI |
| 10 | 重点收藏 | **C** | 无 `favorite` 字段/UI，无收藏筛选与复习 |
| 11 | 掌握程度管理 | **C** | 无“不熟悉/基本掌握/熟练掌握”字段 |
| 12 | 句子关联 | A | `types.ts:25-26` `links` + `SentenceDetail.vue`（增/删/改/排序） |

**重点核查的三个新增属性（均未进数据模型，仅此确认）**：
- 使用场景 → **C**（无字段，无法独立记录/编辑）
- 掌握程度（三档）→ **C**（无字段；现有 `reps/ease` 是 SM-2 复习状态，非“掌握程度”属性）
- 重点收藏 → **C**（无字段；无保存状态、无筛选、无复习）

### 模块 3：音乐英语

| # | 功能 | 状态 | 证据 |
|---|---|---|---|
| 1 | 独立音乐英语页面 | C | 无页面 |
| 2 | 歌曲记录（歌名/歌手/链接） | C | `types.ts` 无歌曲字段 |
| 3 | 歌曲与句子关联 | C | 无歌曲模型 |
| 4 | 一首歌积累多个句子 | C | 同上 |
| 5 | 从音乐句子进入普通句库 | C | 无来源标记/无入口 |
| 6 | 参与统一复习和训练 | C | 无来源标记（虽理论上“所有句子”都能训练，但无音乐来源维度） |
| 7 | 重复存储/数据不同步 | — | 未实现，不适用 |

> 音乐英语模块整体 **C（未实现）**；本轮仅在其“定位”上做了文档（`MyEnglish_V1.0_需求说明.md`），无代码。

### 模块 4：口语训练

| # | 功能 | 状态 | 证据 |
|---|---|---|---|
| 1 | 听力训练 | A | `TrainingView.vue` listen 模式（播放英文，隐藏文本，点按显示） |
| 2 | 阅读训练 | A | read 模式（中英同显） |
| 3 | 跟读训练 | A | shadow 模式（播放原句 + 录音回放），见 §八 录音说明 |
| 4 | 英文朗读 | A | `TrainingView.vue:44` `speak(en,'en-US')` |
| 5 | 中文显示 | A | flashcard 中文 prompt |
| 6 | 连续播放 | A | `TrainingView.vue:56` `playQueue()` |
| 7 | 暂停/继续/停止 | A | `TrainingView.vue:123-125` + `speech.ts pause/resume/stop` |
| 8 | 上一句/下一句 | A | `prev/next`，切句时 `stop()` |
| 9 | 随机一句 | A | `pickRandom()` |
| 10 | 训练完成状态 | **C** | 训练页为无限浏览，无“完成”状态 |
| 11 | 中文提示说英语训练（中→英） | **C** | 无「显示中文→隐藏英文→说→显示答案→比对→判掌握→更新复习」完整流程；现有 listen/read/shadow 均非该流程 |

### 模块 5：复习系统

| # | 功能 | 状态 | 证据 |
|---|---|---|---|
| 1 | 间隔复习 | A | `ReviewView` due 模式 + `scheduler.ts` SM-2 |
| 2 | 随机复习 | A | `ReviewView` random（shuffle 取 10） |
| 3 | 分类复习 | A | category 模式 |
| 4 | 错句重练 | A | wrong 模式（`wrongCount>0`） |
| 5 | 重点收藏复习 | **C** | 无收藏字段 |
| 6 | 按掌握程度复习 | **C** | 无掌握程度字段 |
| 7 | 复习次数记录 | A | `reps + lapses`（聚合计数，非逐次日志，见 §八） |
| 8 | 复习结果更新 | A | `store.review()` → `scheduler.nextReview` → 更新 interval/ease/reps/lapses/wrongCount/nextReviewAt |
| 9 | 今日待复习计算 | A | `nextReviewAt <= now` |
| 10 | 到期时间计算 | A | `scheduler.ts:45` `now + interval*DAY` |
| 11 | 新句与复习句区分 | **B** | 数据可区分（新句 `interval=0, reps=0`），但 UI 无显式区分/标签 |

**重点检查结论**：
- 间隔复习算法真实运行 → **A**（`scheduler.ts:17-53`，`tests/scheduler.test.ts` 3 例）
- 复习后更新下次时间 → **A**
- 答错进错句本 → **A**（`again` → `wrongCount+1`，wrong 模式按 `wrongCount>0` 筛选）
- 答对更新掌握程度 → **B**（更新的是 SM-2 的 `reps/ease`，非独立的“三档掌握程度”）
- 熟练句减少复习频率 → **A**（SM-2：`reps>=3` 后 `interval=interval*ease` 递增，已测试）
- 收藏句独立筛选复习 → **C**
- 今日待复习与实际到期一致 → **A**（与“间隔复习”同源 `nextReviewAt<=now`）
- 重复/漏计数 → **A**（首页 dueToday 与复习 due 队列同源，无重复计数）

### 模块 6：我的与系统设置

| # | 功能 | 状态 | 证据 |
|---|---|---|---|
| 1 | 句子总数统计 | A | `ProfileView` stats |
| 2 | 分类统计 | A | `store.categories.length` |
| 3 | 已掌握统计 | A | `reps>=3` |
| 4 | 错句统计 | A | `wrongCount>0` |
| 5 | 累计复习次数 | A | `reps+lapses` |
| 6 | 数据备份 | A | `exportBackup()` 导出 JSON（含 links） |
| 7 | 数据恢复 | **D** | `backup.ts normalizeSentence` 未保留 `links`（见 §四），恢复后**关联关系丢失** |
| 8 | 语速调节 | A | `ProfileView.vue:139-150`（0.5–1.5，默认 1.0） |
| 9 | 英语语音选择 | A | `ProfileView.vue:152-159` |
| 10 | 语音试听 | A | `previewVoice()` |
| 11 | 系统设置 | **B** | 仅语速+语音+清空，无更多设置项 |

## 二、已实现功能（A，共 43 项）

首页 8 项全部；句库 9 项（新增/中文/8分类/分类管理/搜索/编辑/删除/备注/关联）；训练 9 项（听力/阅读/跟读/英文朗读/中文显示/连续播放/暂停继续停止/上下句/随机）；复习 8 项（间隔/随机/分类/错句/复习次数/复习结果/今日待复习/到期时间）；我的 9 项（总数/分类/已掌握/错句/累计复习/备份/语速/语音选择/试听）。

## 三、部分实现功能（B，共 2 项）

1. 新句与复习句区分（数据可区分，UI 无标签）。
2. 系统设置（仅基础项，无更多系统配置）。

## 四、未实现功能（C，共 14 项）

1. 使用场景记录（句库）
2. 重点收藏（句库）
3. 掌握程度管理（句库）
4–10. 音乐英语模块 7 项（页面/歌曲记录/歌曲关联/一首歌多句/进入句库/统一复习训练等）
11. 训练完成状态
12. 中文提示说英语训练（中→英输出完整流程）
13. 重点收藏复习
14. 按掌握程度复习

## 五、已实现但有故障（D，共 1 项）

1. **数据恢复丢失关联**：`backup.ts:14-27` `normalizeSentence()` 只复制 zh/en/category/note/createdAt/updatedAt/interval/ease/reps/lapses/wrongCount/nextReviewAt，**未保留 `links` 字段**；且导入时会重新生成 id，即使保留 links，其 `targetId` 也会指向失效旧 id。因此「导出→恢复」后句子关联关系丢失。**这是明确的数据完整性问题。**

## 六、数据结构和数据库核查结果

| 核查项 | 结果 |
|---|---|
| 句子数据模型 | A（`types.ts:11-27`） |
| 分类数据模型 | A（句子 `category` 字符串 + `categories.ts` 预设/localStorage 自定义；无独立分类表） |
| 使用场景字段 | C（缺失） |
| 掌握程度字段 | C（缺失） |
| 收藏字段 | C（缺失） |
| 歌曲数据模型 | C（缺失） |
| 歌曲与句子关联 | C（缺失） |
| 复习记录 | A（内嵌于句子的聚合状态；**无逐次历史复习日志**） |
| 错句记录 | A（`wrongCount`） |
| 语音控制器 | A（`speech.ts` 单例） |
| 数据备份与恢复 | D（恢复丢 links；自定义分类在 localStorage、不随备份导出） |

**重点核查**：
1. 字段重复 → 无。
2. 功能重复 → 基本无；仅「删除后清理关联」逻辑在 `store.remove` 内联实现，与 `sentenceLinks.stripLinksToDeleted`（仅被测试引用）重复，属轻微冗余。
3. 页面与数据库不一致 → 基本一致（所有页面同源 `store.sentences`）；唯一注意：**自定义分类存 localStorage，不在数据库，也不入备份**。
4. 删除句子后关联处理 → A（`store.remove` 从其它句子的 `links` 清除指向，测试覆盖 `stripLinksToDeleted`）。
5. 备份恢复是否含全部新增数据 → **D**（links 丢失；自定义分类名不导出）。
6. 旧数据兼容 → A（`links` 为可选非索引字段，旧句子按空数组处理，无需迁移）。

## 七、语音系统专项核查结果

| 项 | 状态 | 证据 |
|---|---|---|
| 统一语音控制器 | A | 句库/训练/复习/详情/我的均 `from '@/speech'`（grep 确认） |
| TTS 引擎 | A（代码）| `speechSynthesis`，见 §九 兼容性 |
| 语音列表加载 | A | `speech.ts:29-34,44-48`（getVoices + voiceschanged 双通道） |
| en-US 选择 | A | `speech.ts:75-85` `pickVoice` 优先本地 en-US |
| 语速设置 | A | `speech.ts:65-72`，默认 1.0，范围 0.5–1.5 |
| 连续播放控制 | A | `playQueue` + `pause/resume/stop` |
| 播放失败处理 | A | `speech.ts:118-124,148-154` onerror，区分 canceled/interrupted |
| 手机浏览器兼容性 | **已知问题** | OPPO 自带浏览器无 `speechSynthesis` → 无声；需 Chrome+Google TTS（见 `MyEnglish_手机端语音故障诊断报告.md`） |

**跟读录音（`TrainingView.vue:62-96`）**：
- getUserMedia / MediaRecorder 代码完整（A）。
- **当前 HTTP（`http://192.168.5.7:5173`）下不可用**：`getUserMedia` 要求安全上下文（HTTPS/localhost），属浏览器安全限制，非程序错误。
- 区分结论：录音功能「代码完整，受 HTTPS 环境限制」，**待 HTTPS 部署后真机验收**。

## 八、自动化测试覆盖情况

现有测试（10 例）：

| 文件 | 用例 | 覆盖 |
|---|---|---|
| `tests/scheduler.test.ts` | 3 | SM-2 间隔算法 |
| `tests/categories.test.ts` | 2 | 分类合并 |
| `tests/sentenceLinks.test.ts` | 5 | 关联增删/排序/删除清理 |

**覆盖结论**：仅覆盖 3 个**纯函数模块**。以下**无测试**：
- `store` 的异步 DB 操作（add/remove/review/addLink/deleteCategory 等）
- `backup.normalizeSentence` 的**备份往返**（这正是 D 故障所在，无测试兜底）
- 复习队列构建、首页统计
- 语音控制器（需浏览器环境，未测）
- 各 Vue 组件交互

**因此不能仅凭现有测试断言“功能完整”。**

## 九、现有功能之间的数据流关系

```
db.sentences（单表，++id, category, nextReviewAt, createdAt, updatedAt）
   ├─ 首页统计（dueToday/newToday/mastered/wrong/total）
   ├─ 句库列表/搜索/分类筛选
   ├─ 复习队列（间隔=nextReviewAt<=now；随机；分类；错句=wrongCount>0）
   ├─ 训练列表（全量句子）
   ├─ 关联（links 双向）→ SentenceDetail
   └─ 我的统计 / 备份导出
复习评分 → scheduler.nextReview → 更新 interval/ease/reps/lapses/wrongCount/nextReviewAt → 回写 db
分类：sentence.category + localStorage(自定义) → 筛选/复习分类
语音：speech.ts 单例 ← 句库/训练/复习/详情/我的 统一调用
备份：db → JSON 导出；JSON → normalizeSentence → bulkAdd（注意丢 links）
```

## 十、功能缺失与重复情况

**缺失（与已确认需求相比）**：
- 三项新增功能：使用场景、掌握程度+收藏、中文转英语训练。
- 音乐英语模块（整体）。
- 复习侧：收藏复习、按掌握度复习、新句/复习句 UI 区分、逐次复习历史日志。
- 训练完成状态。

**重复**：无明显功能重复；仅关联清理逻辑存在「store 内联实现」与「纯函数」的轻微重复。

## 十一、后续修复和开发优先级

| 优先级 | 事项 | 类型 |
|---|---|---|
| P0 | 修复备份恢复丢 `links`（并补充往返测试） | 故障修复 |
| P0 | 备份纳入自定义分类（或改为独立分类存储） | 数据完整性 |
| P1 | 三项新增功能：使用场景、掌握程度(三档)+收藏、中文转英语训练 | 新功能 |
| P1 | 音乐英语模块（歌曲模型 + 来源标记 + 独立页） | 新功能 |
| P2 | 收藏复习、按掌握度复习、新句/复习句 UI 区分 | 复习增强 |
| P2 | 语音浏览器兼容提示（无 speechSynthesis 时点播放给出明确提示） | 体验 |
| P3 | 独立复习历史日志（可选） | 增强 |

## 十二、OPPO 手机真机验收建议（待真机验收项）

以下 8 项运行时行为需真机确认（当前均为 A 代码，但依赖设备能力）：

1. 句库/训练/复习点 🔊 实际出声（需 Chrome + Google TTS）。
2. 听力/阅读/跟读模式实际发音。
3. 连续播放顺序朗读。
4. 暂停/继续/停止实际生效。
5. 快速连点不叠加。
6. 语音试听 + 英语语音下拉实际列出并切换。
7. 语音列表异步加载后能出现 en-US 语音。
8. 跟读录音（需 HTTPS 部署后）录音/回放。

## 十三、汇总表

| 指标 | 数量 |
|---|---|
| 功能总数 | **60** |
| 已实现（A） | 43 |
| 部分实现（B） | 2 |
| 未实现（C） | 14 |
| 已实现但有故障（D） | 1 |
| 待真机验收（语音运行时，附加标记） | 8 |

> 同一功能按一个主要状态统计，无重复计数。A/B/C/D 合计 = 43+2+14+1 = 60。

---

**本轮只读审计到此结束，未进行任何代码修复或新功能开发，等待用户审核报告并授权下一阶段。**
