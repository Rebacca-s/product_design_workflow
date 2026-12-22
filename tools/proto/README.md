# `tools/proto` — 组件化原型版本与质量自检工具链

## 安装

```bash
cd tools/proto && npm install
```

依赖：`playwright-core`（调用本机已安装的 Google Chrome，不额外下载浏览器）和 `marked`（在原型中心渲染 Markdown 需求文档）。

## 命令

```bash
# 1. 初始化平台基线
node tools/proto/hub.mjs init-platform 天枢知行平台

# 2. 基于最新版本创建新版本（自动设置 base，可选生成需求文件夹的 原型.html 快捷入口）
node tools/proto/hub.mjs new-version 天枢知行平台 "海报助手" --kind 场景需求 --req outputs/海报助手

# 3. 继承拆出一个组件的新版本（自动生成 extends 骨架）
node tools/proto/hub.mjs fork 天枢知行平台 page.worker-list

# 4. 查看某版本沿 base 链解析后的实际组成
node tools/proto/hub.mjs resolve 天枢知行平台 V1

# 5. 查看任意两个版本的组件/路由/插槽/数据差异
node tools/proto/hub.mjs diff 天枢知行平台 V0 V1

# 6. 冻结版本（写入实际引用组件与数据文件的 sha256，防止后续修改破坏旧版）
node tools/proto/hub.mjs freeze 天枢知行平台 V0

# 7. 刷新原型中心运行时与索引 outputs/_原型中心/_index.js
node tools/proto/hub.mjs build

# 8. 运行 C1–C12 自动自检（输出报告与截图到 outputs/_原型中心/<平台>/_check/）
node tools/proto/check.mjs 天枢知行平台 [--version V1]
```

所有命令均支持 `--root <outputsDir>` 以便在临时目录中隔离测试。
