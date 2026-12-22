---
name: req-flow
description: 默认需求设计工作流（对外 3 入口之一）。从模糊需求出发，自动串联：头脑风暴与防伪需求 → 多轮动态决策树澄清（每题带设计思路、代价、不做后果）→ 业务流程总览（mermaid + RACI + 异常）→ 单文件可点击原型与自动点检 → GitHub Spec Kit 中文规格与双向追溯 + 1 轮红队。触发词：需求、设计、功能、页面、改功能、头脑风暴、需求澄清、做原型、写 spec。
---

# req-flow — 默认需求设计工作流

> **核心原则**：用户只记 **3 个入口**（`req-flow` 做需求 / `prd-review` 查问题 / `frontend-implement` 写代码），平时说人话即可。以下所有内部工具、模板、检查脚本均由 AI 在对应阶段**自动调用**，不得要求用户记忆或手敲子工具名。

## 适用范围与模式

- **默认轻模式（`mode: "light"`）**：见 [ADR-001](file:///Users/mima0000/Desktop/product_/design/product_design_workflow/docs/decisions/0001-reqflow-single-file-prototype.md)。产出单文件 `02_原型.html` + `原型查看.html`，豁免原型中心 R2–R4，保留 R5（交互闭环）、R8（真实感数据，精简为 `empty / normal / error` 三态）、R9（正文零解释文字）。
- **分支挂载**（仍在 `req-flow` 入口下自动触发）：
  - 涉及天枢智能体/流程应用/技能/知识库 → 内部挂载 `tianshu-doc` 三层推导。
  - 用户明确说「挂到原型中心 / 做平台多版本 / freeze / diff」 → 内部挂载 `prototype-studio` + `tools/proto/hub.mjs`（`mode: "hub"`）。
  - 纯后端 / 无 UI 变动 → 跳过阶段 ③，在 `01_需求简报.md` 注明原因，直接跑 `spec-check.mjs --no-proto`。

## 初始化与续跑（持久化状态）

开始前执行：
```bash
node tools/proto/reqflow/new.mjs "<需求名>"
```
- 目录已存在时默认**拒绝覆盖**并进入续跑（读取 `outputs/<需求名>/.reqflow-state.json`）。只有用户明确要求重建时才允许 `--backup-reset`（先备份到 `_backup/`）。
- 每个需求根目录维护 `.reqflow-state.json`：`slug` / `mode` / `stage` / `decisions` / `confirmed` / `stale` / `updatedAt`。
- **上游变更失效规则**：
  - 改阶段 ①/② 决策 → 将 `flow`、`prototype`、`spec`、`qa` 标为 `stale: true`。
  - 改业务流程总览 → 将 `prototype`、`spec`、`qa` 标为 `stale: true`。
  - 改原型 → 将 `spec`、`qa` 标为 `stale: true`。
  - 续跑时优先提示用户重生成已 `stale` 的下游文件。

---

## 4 阶段执行流程（2 个人工确认点）

每进入一个阶段，只输出一行状态卡：`[req-flow] 阶段 X/4：<名称>｜状态：<进行中/待你确认/已完成>`。

### 阶段 ①：头脑风暴 + 防伪需求（产出：`01_需求简报.md` 初稿）
- **自动调用**：`brainstorming` 思路 + `spec-forge/idea` 防伪需求检查。
- **先查现状**：先自动读 `inputs/` 与 `context/products/`，项目里已有的事实绝不问用户。
- **向用户输出一页短文字**：
  1. 我们理解的真实问题（区分事实、需求、示例、假设）。
  2. **如果不做这件事会怎样**（防伪需求检查）。
  3. 2–3 条可选路线（至少包含一条更轻的做法），写清各自取舍与推荐。
- 等用户选定大方向后进入阶段 ②。

### 阶段 ②：多轮动态决策树澄清 + 业务流程总览（更新 `01_需求简报.md`）
- **自动调用**：`grilling`（决策树前沿机制）→ 收尾调用 `process-doc` 结构。
- **解除旧「2 轮上限」**，改用动态决策树：每轮只抛前置条件已确定的那批问题；用户答完后按答案解锁下一轮。
- **每题固定文字格式**（让用户只管选，不用打字）：
  ```markdown
  ### Q1：<决策点标题>
  - **为什么重要**：影响哪些页面/流程/工作量
  - **推荐思路**：……（理由）
  - **如果不做/延后**：会有什么后果
  - **选项**：
    - A（推荐）：……｜优点：……｜代价：……
    - B：……｜优点：……｜代价：……
    - C（暂不做）：……｜影响：……
  ```
- **停止判据**（满足其一）：① 关键分支全部选定；② 用户明确说「剩下按推荐假设继续」。
- **收尾产出「业务流程总览」**（写入 `01_需求简报.md`）：
  1. `mermaid flowchart` 主流程图（从触发到结束）。
  2. 简化 RACI 角色分工表（依据上下文事实；单人/小项目允许合并，未知标「待确认」，禁止虚构角色）。
  3. 异常与边界表（`正常这样走 → 遇到 X 怎么办`）。
- **确认点 1**：请用户确认业务流程总览。通过后写入 `confirmed.flow = true`，进入阶段 ③。

### 阶段 ③：可点击原型（产出：`02_原型.html` + `原型查看.html` + `_check/`）
- 按 `templates/prototype-conventions.md` 生成**单文件 HTML**：内嵌 `<script id="reqflow-manifest" type="application/json">`，页面用 `[data-screen="S01"]` 标记，支持 `?state=empty|normal|error` 与 `postMessage` 通信。
- 禁止在原型正文中出现 R9 解释文字或 R8 占位假数据；确属业务术语时用 `data-allow-term` 显式标注。
- 自动执行点检：
  ```bash
  node tools/proto/reqflow/proto-check.mjs "outputs/<需求名>/02_原型.html"
  ```
  - 退出码 `1`（FAIL）→ 修复后复跑直至 `PASS`。
  - 退出码 `2`（SKIPPED，如缺 Chrome）→ 明确告知用户点检已跳过，不得当作通过。
- **确认点 2**：请用户打开 `原型查看.html` 切换三态查看并确认。通过后写入 `confirmed.prototype = true`，进入阶段 ④。

### 阶段 ④：Spec Kit 规格 + 质检交付（产出：`03_spec.md` + `04_质检报告.md` + `README_给研发.md`）
- **生成 `03_spec.md`**：以确认后的原型为准，按 `templates/spec-template.zh.md` 填写。迭代需求须填「0. 现状 → 本次变更」表（新增/修改/删除）。每条用户故事用 `关联页面：S01, S02` 显式标注对应页面。
- **未决项硬约束**：`[需澄清: 原因 | 归属 | 影响]` ≤ 3 处且仅限低风险/待外部数据确认项；高风险未决项不得留到交付。
- **自动执行确定性检查**：
  ```bash
  node tools/proto/reqflow/spec-check.mjs "outputs/<需求名>"
  ```
- **语义评审与 1 轮红队**：对照 `templates/spec-checklist.zh.md` 逐项复核，并用 `strategy-red-team` 精简跑 1 轮。按以下阈值处置：
  - **P0（阻断）**：流程断链、越权/数据错误、关键异常缺失 → 未修复禁止交付。
  - **P1（高）**：边界遗漏、歧义、原型与规格不一致 → 必须修复并复跑脚本，或由用户明确豁免记录到报告。
  - **P2（中/低）**：文案或次要建议 → 记录到 `04_质检报告.md`。
- 写入 `04_质检报告.md`（汇总 `proto-check`、`spec-check` 结果、追溯矩阵、红队发现与修复证据）与 `README_给研发.md`。

## 交付清单（`outputs/<需求名>/`）

| 文件 | 用途 |
|---|---|
| `.reqflow-state.json` | 阶段状态、决策记录、确认标记、失效标记 |
| `01_需求简报.md` | 头脑风暴、防伪需求、决策记录、业务流程总览 |
| `02_原型.html` | 纯净单文件可点击原型 |
| `原型查看.html` | 外层状态（空/正常/异常）与页面导航查看器 |
| `03_spec.md` | 给研发 AI 的中文规格说明书（锁定 GitHub Spec Kit 结构） |
| `04_质检报告.md` | 自动点检、双向追溯与红队处置报告 |
| `README_给研发.md` | 阅读顺序与直接可粘贴给研发 AI 的提示词 |
| `_check/` | 自动检查报告与三态截图 |
