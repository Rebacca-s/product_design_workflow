# 原型绘制子流程与输入输出规格

## 工具与总体流程

**工具选择**：原型绘制不调用外部绘图技能。统一用多模态读图（视觉能力）+ 手写单文件 HTML/CSS 完成。`interactive-architecture-diagram` 等技能适用于架构图/流程图，不适用于页面 mockup，禁止调用。

**强制中间产物**：结构描述 JSON。任何路径都必须先产出结构描述 JSON，让用户确认后，才生成 HTML。禁止跳过确认直接出 HTML——读图偏差会固化到代码里，返工成本高。

```
输入素材 → [路径判断] → 结构描述 JSON → 用户确认 → HTML/CSS 生成 → 嵌入 SPEC 页面效果章节
                                          ↓
                                    路径A 沉淀 assets/ 常用页面模板
```

## 结构描述 JSON（三路径共用中间产物）

所有路径产出的结构描述 JSON 遵循同一 schema：

```json
{
  "page_type": "common | form | interactive",
  "source": "reference_image | created | sketch",
  "shell": {
    "type": "workbench",
    "source_template": "assets/主页面通用模板.html",
    "data_shell": "workbench",
    "topbar": {"title": "{{会话标题}}", "actions": ["关闭", "更多"]},
    "sidebar": {"brand": "{{平台名称}}", "nav_groups": ["工作台", "专项任务"], "recent": ["最近会话"]},
    "artifacts": {"title": "产物", "cards": ["{{产物名}}"]}
  },
  "layout": {
    "columns": 2,
    "regions": [
      {"id": "sidebar", "position": "left", "width": "20%", "elements": ["导航", "最近对话"]},
      {"id": "main", "position": "center", "width": "55%", "elements": ["标题", "对话框"]}
    ]
  },
  "fields": [
    {"name": "姓名", "type": "string", "required": true, "widget": "input"},
    {"name": "考察日期", "type": "date", "required": true, "widget": "date-picker"}
  ],
  "interactions": [
    {"trigger": "点击上传", "action": "打开文件选择", "state": "idle→loading→done"}
  ],
  "style_tokens": {"primary": "#2f6bff", "radius": "14px", "font": "PingFang SC"}
}
```

字段说明：
- `page_type`：common（常用页）/ form（填报页）/ interactive（交互页）
- `source`：素材来源，决定走哪条路径
- `shell`：**系统底图配置（强制字段）**。所有页面必须声明底图，`type` 固定为 `workbench`；`source_template` 指向通用模板；`data_shell` 用于交付校验；`topbar` / `sidebar` / `artifacts` 为三栏各自的领域内容占位。域内容可替换，三栏骨架不可删
- `layout.regions`：中间主工作区的区块划分、位置、宽度、每块包含的元素（页面具体内容放这里）
- `fields`：字段列表（仅填报页/表单类页面必填）
- `interactions`：交互动作与状态流转
- `style_tokens`：样式令牌，与 `html_spec_template.md` 保持一致

## 系统底图配置（强制 · 禁止裸页面）

**问题**：路径 B 新建填报页时，容易把表单单独画成一张白底卡片贴在 SPEC 上（无导航、无顶栏、无产物区），与平台其他页面观感割裂。用户明确要求：**不要出现没有底图的页面**。

**硬性规则**：任何原型页面都必须嵌入系统底图（工作台骨架），三栏缺一不可：

| 区域 | 内容 | 固定 / 可变 |
|---|---|---|
| 左侧导航 | 平台 Logo + 导航分组（常规任务 / 指定人员任务 / 最近会话） | 骨架固定，分组名与条目可替换 |
| 顶部标题栏 | 会话标题 + 关闭 / 更多操作 | 骨架固定，标题可替换 |
| 中间主工作区 | **页面实际内容**：对话流 / 表单 / 台账 / 报告 | 完全由场景决定 |
| 右侧产物区 | 本次会话的产物卡片列表 | 骨架固定，卡片内容可替换 |

**套用方法**：
1. 结构描述 JSON 先填 `shell` 字段（三栏领域内容 + `data_shell: "workbench"`），再填 `layout` 的中间区内容；
2. HTML 从 `assets/主页面通用模板.html` 起手，复制 `.app > .sidebar + .main + .artifacts` 三栏骨架；
3. 把页面内容放进中间 `.main` 的工作区（填报页就放表单，问询页就放对话流），**不要另起一张独立卡片**；
4. 原型容器标记 `data-shell="workbench"`，脚本据此校验；
5. 样式沿用模板的 `style_tokens`，只在必要时换肤，不改三栏比例与结构。

**三条路径都适用**：路径 A 参考图若只有表单局部，补齐全底图后再改内容；路径 B 从字段定义创作表单时必须同时给出 `shell`；路径 C 草图若为局部线框，也要放回底图骨架中还原。

**反例**：`页面 A · 员工月度反馈表填报/上传页` 直接画成一张独立表单卡片，四周无导航、无产物区 → 不合格，必须套底图。

## 路径 A · 常用页面

| 项 | 定义 |
|---|---|
| **输入** | `reference_image`：主页面参考图（截图/设计图/已有页面）；`modification_scope`：后续要改的内容范围（可选） |
| **来源** | 用户提供 |
| **读取方式** | 多模态读图，提取布局骨架（导航/布局/组件位置）+ 内容区 |
| **中间产物** | 结构描述 JSON（page_type=common, source=reference_image） |
| **用户确认** | 必须：确认布局骨架与元素划分无误 |
| **输出** | 常用页面基线 HTML（骨架固定、内容区可改）；沉淀为 `assets/` 下常用页面模板 |
| **迭代规则** | 后续修改**只改主页内容**，布局骨架不动 |

## 路径 B · 新建填报页

| 项 | 定义 |
|---|---|
| **输入** | `form_purpose`：页面用途；`field_definitions`：字段定义（来自 SPEC 输入输出章节，含字段名/类型/必填/校验）；`business_rules`：业务逻辑（提交流程、状态反馈） |
| **来源** | 用户描述 + SPEC 的 B8 输入输出章节 |
| **推导方式** | 无图像，直接从字段定义推导：字段数量与分组决定布局分区，字段类型决定控件，业务规则决定提交与反馈 |
| **中间产物** | 结构描述 JSON（page_type=form, source=created），重点是 `fields` 与 `interactions` |
| **用户确认** | 必须：确认字段、控件、校验与提交流程 |
| **输出** | 新建填报页 HTML（**必须嵌在系统底图中**，表单放中间主工作区）；请用户确认后嵌入 SPEC |
| **底图要求** | 中间产物 JSON 必须含 `shell` 三栏配置；禁止输出无导航 / 无产物区的裸表单卡片 |

## 路径 C · 草图线框还原

| 项 | 定义 |
|---|---|
| **输入** | `sketch_image`：草图/线框图；`clarifications`：用户对草图的补充说明（可选） |
| **来源** | 用户提供 |
| **读取方式** | 多模态读图，提取草图中的布局、元素位置、层级关系 |
| **中间产物** | 结构描述 JSON（page_type=interactive, source=sketch） |
| **用户确认** | 必须：确认还原的布局与元素关系符合草图意图 |
| **输出** | 交互页面 HTML；补全样式与交互，但**不臆造草图中不存在的功能或字段**；产出后让用户比对草图确认 |

## 三条路径输入输出对照

| 路径 | 输入 | 中间产物 | 输出 | 确认节点 |
|---|---|---|---|---|
| A 常用页 | reference_image + modification_scope | 结构 JSON（common） | 常用页基线 HTML + assets 模板 | 确认布局骨架 |
| B 填报页 | form_purpose + field_definitions + business_rules | 结构 JSON（form） | 填报页 HTML | 确认字段与流程 |
| C 草图还原 | sketch_image + clarifications | 结构 JSON（interactive） | 交互页 HTML | 比对草图确认 |

## 常用页面模板库（路径 A 复用）

`assets/` 下已沉淀一份通用主页面模板，来自对话式智能工作台主页面的结构化拆解：

| 资产 | 说明 |
|---|---|
| `assets/主页面-结构描述.json` | 该页面的结构描述 JSON 实例：三栏布局（左导航 / 中对话 / 右产物）、8 条交互、样式令牌、占位符清单 |
| `assets/主页面通用模板.html` | 数据驱动的 HTML 模板：骨架固定，领域内容抽成 `CONFIG` 对象 |

**复用方法（路径 A）**：
1. 读取 `assets/主页面-结构描述.json`，按新场景替换 `placeholders` 与 `regions_detail`
2. 复制 `assets/主页面通用模板.html`，只改 `CONFIG` 对象：
   - `platform` / `user` / `sessionTitle` — 平台与会话信息
   - `navGroups` / `recent` — 导航与最近会话
   - `messages` — 消息流卡片（type: trigger/expand/task/file/meta）
   - `input` / `artifacts` — 输入区工具与产物列表
3. **骨架固定不动**：三栏布局比例、侧栏分组结构、消息流卡片类型、输入区工具位、产物区位置
4. `style_tokens` 在 JSON 中定义，替换到 HTML 的 `:root` CSS 变量即可换肤

**模板内建组件**（消息流 type）：
- `trigger` 蓝色胶囊 — 用户触发操作
- `expand` 链接 — 展开推理链
- `task` 紫渐变卡片 — 任务状态（标题/副标题/状态）
- `file` 白卡片 — 文件下载
- `meta` 时间行 — 时间 + 复制/重新生成

新页面若需要上述以外的组件，先按质量约束确认，再扩展模板。

## 质量约束

1. **禁止跳过结构 JSON 确认**：读图可能有偏差，必须让用户确认结构后再生成 HTML
2. **路径 C 禁止臆造**：草图里没有的字段/功能不得添加
3. **风格统一**：三路径产出的 HTML 都使用 `html_spec_template.md` 的 CSS 令牌
4. **嵌入 SPEC**：产出必须能放进 SPEC 的「页面效果」章节，作为单文件自包含 HTML 的一部分
5. **沉淀复用**：路径 A 的常用页模板、路径 C 的典型草图还原结果，都应存入 `assets/` 供同类场景复用
6. **禁止裸页面**：三路径产出的每个原型都必须带 `shell` 三栏底图并标记 `data-shell="workbench"`；无底图的孤立表单 / 卡片一律返工，不进入 SPEC
7. **禁止内容截断**：表单类原型容器用 `height:auto` 自适应高度，保证所有字段、附件区与提交按钮完整可见；对话类原型若保留固定高度，须确认末条消息与输入区可见。被裁掉字段的原型一律返工
8. **禁止静态死卡片交付物清单**：处理成果结果页右侧 `shell.artifacts.cards` 与第3章「标准交付产物清单」中的每一份核心产物（主交付物 + `pending_list` 闭环清单）必须支持点击弹出 1:1 终态预览浮层（`.deliv-modal`）并下载独立样例文件；多主体深度档案/报告默认聚合为单批次唯一 1 份自包含 `.html`（左侧边栏按姓名/主体实时切换右侧详情），并在结构描述 JSON 的 `interactions` 中显式声明预览与侧栏切换交互
