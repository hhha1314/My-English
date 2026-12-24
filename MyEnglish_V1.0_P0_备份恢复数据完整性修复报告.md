# MyEnglish V1.0 P0 备份恢复数据完整性修复报告

> 完成时间：2026-12-22
> 项目目录：`F:\BaiduSyncdisk\deepseekharness\MyEnglish`
> 修复目标：解决「备份导出后再恢复，句子关联关系 `links` 丢失」问题。

## 一、修改文件清单

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/backup.ts` | 修改 | `normalizeSentence` 保留 `id` 与 `links`，新增 links 校验与去重 |
| `src/store/useSentences.ts` | 修改 | `replaceAll` 由 `bulkAdd` 改为 `bulkPut`（保留主键） |
| `tests/backup.test.ts` | 新增 | 7 个 links 往返测试用例 |

未修改数据模型（`types.ts`/`db.ts`）、未做数据库迁移、未动其它模块。

## 二、修复前后逻辑差异

| 项 | 修复前 | 修复后 |
|---|---|---|
| 主键 `id` | `normalizeSentence` 丢弃 | 保留有效正整数 `id` |
| `links` | `normalizeSentence` 丢弃 | 保留并规范化（校验 `targetId/type/order`，按 `targetId:type` 去重） |
| 恢复写入 | `bulkAdd`（自动递增，强制换新 id） | `bulkPut`（有 id 用 id，无 id 自动生成） |
| 结果 | 恢复后 `links` 丢失；即便保留，旧 `targetId` 也因换 id 而悬空 | `links` 完整保留，且 `targetId` 仍指向恢复后的有效句子 |

**根因**：恢复时既丢弃了 `links` 字段，又用 `bulkAdd` 重新生成 id，导致关联关系必然失效。修复后两者同时解决，保证「导出 → 恢复」的 links 往返一致。

## 三、新增测试用例（`tests/backup.test.ts`，7 例）

1. 有关联关系的句子：保留 `id` 与 `links`。
2. 多条关联关系恢复 + 重复条目去重。
3. 空关联关系恢复为空数组。
4. 旧版备份无 `links` 字段时不产生 `links`。
5. 非法/悬空 link 条目被过滤（不产生脏数据）。
6. 完整往返：导出 → 规范化 → 再规范化，links 内容一致。
7. 恢复后每个 `link.targetId` 都能在恢复集合中解析到（可正常读取）。

> 测试验证的是 **links 内容一致性与可解析性**（`toEqual` 逐字段比对 + targetId 解析），非仅验证字段存在。

## 四、测试结果

| 项 | 结果 |
|---|---|
| 原测试 | 全部通过（scheduler 3 + categories 2 + sentenceLinks 5） |
| 新增测试 | 全部通过（backup 7） |
| 合计 | **17/17 通过**（4 个测试文件） |

## 五、构建结果

- `pnpm run typecheck` → ✅ 0 错误
- `pnpm run build` → ✅ 成功（55 模块，`dist/` 产出正常）

## 六、备份位置

修复前快照备份已创建（未覆盖历史）：

`F:\BaiduSyncdisk\deepseekharness\MyEnglish\_backup_P0_backup-fix_pre_20261222_222940\`

包含：`backup.ts`、`useSentences.ts`（修复前原样副本）。

## 七、是否影响现有数据

- **不影响现有库内数据**：本次仅修改代码文件，未运行任何写数据库的操作（build 只写 `dist/`，不触碰 IndexedDB）。
- **旧数据兼容**：旧句子无 `links` 字段，恢复时按「无 links」处理（省略），不受影响。
- **旧备份兼容**：旧版备份无 `links`/`id` 字段时，`normalizeSentence` 正常处理（id 由数据库生成，links 省略）。

## 八、剩余风险

1. **db 层 `bulkPut` 往返未在 node 测试中直接执行**（未引入 fake-indexeddb 依赖，保持最小改动）。纯函数层已覆盖 id/links 保留与可解析性；建议真机/浏览器在「我的 → 导出备份 → 导入备份」后确认关联关系仍可见。
2. **悬空 links**：若手工构造的备份里 link 指向备份内不存在的句子，恢复后该条关联在 UI 会被过滤（不显示、不崩溃），但会残留在数据中；正常由本 App 导出的备份不会产生悬空引用。
3. **旧行为遗留**：`normalizeSentence` 对空 `category` 默认 `'未分类'`，与新句默认 `'其他'` 不一致（既有行为，与本次修复无关，未改动）。
4. 若未来增加「合并导入（不清空）」，保留 `id` 可能产生主键冲突——当前导入为「替换式」，不受影响。

---

**本轮 P0 修复完成，等待下一步授权。**
