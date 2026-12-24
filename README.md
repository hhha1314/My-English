# MyEnglish 个人英语口语 APP（V1.0）

个人英语口语积累与复习的**手机优先 PWA**。内容由用户自己记录，不依赖预置课程，数据全部保存在本机浏览器。

## 五个栏目

1. **首页**：今日待复习、今日新学、句库总数、错句数、学习进度。
2. **我的句库**：记录中文 / 英文表达 / 分类 / 备注，支持搜索、分类筛选、TTS 朗读、增删改。
3. **口语训练**：听力、阅读、跟读（跟读用 `MediaRecorder` 录音回放，无需付费 API）。
4. **复习**：间隔复习（SM-2 简化）、随机复习、分类复习、错句重练。
5. **我的**：数据统计、备份恢复（JSON 导出/导入）、朗读语速设置、清空数据。

## 技术栈

- Vite 5 + Vue 3 + TypeScript + Vue Router（hash）+ Pinia
- Dexie（IndexedDB）本地存储
- Web Speech API `speechSynthesis` 免费离线 TTS
- 自研 Service Worker + 构建期预缓存注入（离线优先 PWA，无额外 PWA 依赖）

## 开发 / 构建

本机已配置**便携工具链**（免管理员，位于 `C:\Users\Administrator\tools`）：
Node v26.15.1 LTS + npm + pnpm 11.28.5 + Git 2.56.1，并已加入用户 PATH 与 PowerShell 执行策略。

**新开一个 PowerShell 终端**后即可直接使用：

```powershell
pnpm install          # 安装依赖（走 npmmirror 国内镜像）
pnpm run dev          # 本地开发
pnpm run typecheck    # 类型检查
pnpm run test         # 单元测试
pnpm run build        # 生产构建（产物在 dist/）
```

- 构建产物在 `dist/`，`base: './'`（相对路径）+ hash 路由，可直接静态托管。
- `pnpm-workspace.yaml` 里配置了 `nodeLinker: hoisted` 与 `allowBuilds`（pnpm 11 的配置位置）。
- 依赖走 `.npmrc` 里的 `https://registry.npmmirror.com/`（国内镜像）。

## 数据与备份

- 句子数据在浏览器 **IndexedDB**（数据库名 `myenglish-db`），离线可查。
- 「我的 → 导出备份」下载 JSON；「导入备份」会**替换**当前句库（导入前有确认）。
- 换手机 / 清浏览器前请先导出备份；建议同时上传百度网盘。

## PWA / 部署（未执行）

- `public/sw.js` + `manifest.webmanifest` + 图标已就绪，构建时自动注入版本与预缓存清单。
- PWA 需 **HTTPS**；可用 EdgeOne Pages / Cloudflare Pages 等免费静态托管（`public/_headers` 已带缓存头）。
- 部署为独立授权项，V1.0 阶段未部署。

## 备注

- EnglishFlow、GardenFieldCAD、PKM 为同目录下的既有项目，本项目的构建与修改**不会触碰它们**。
- 项目位于百度网盘同步盘内，建议将 `node_modules`、`dist`、`.git`、`.pnpm-store` 设为网盘不同步/排除项。
