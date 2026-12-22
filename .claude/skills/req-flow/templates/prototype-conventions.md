# 单文件 HTML 原型约定（`req-flow` 轻模式）

## 1. 文件要求
- 单文件 `02_原型.html`：零构建步骤，双击 `原型查看.html` 即可在 `file://` 下直接浏览。
- 必须内嵌页面清单供查看器与 `spec-check.mjs` 读取：
  ```html
  <script id="reqflow-manifest" type="application/json">
  {
    "screens": [
      { "id": "S01", "title": "列表页" },
      { "id": "S02", "title": "新建页" },
      { "id": "S03", "title": "公共顶栏", "status": "shared" }
    ]
  }
  </script>
  ```
  - 可选 `status`：`"shared"`（公共外壳）或 `"removed"`（已下线页面），在双向追溯检查中自动豁免。
- 每个页面使用 `[data-screen="S01"]` 标记。

## 2. 状态与查看器通信协议（支持 `file://`）
- 启动时读取 URL 参数：`?state=empty|normal|error&screen=S01`。
- 就绪后通知外层 `原型查看.html`：
  ```js
  parent.postMessage({ type: 'reqflow:ready', screens: manifest.screens }, '*');
  ```
- 监听外层切换指令：
  ```js
  window.addEventListener('message', (ev) => {
    if (ev.data?.type === 'reqflow:set') {
      if (ev.data.screen) currentScreen = ev.data.screen;
      if (ev.data.state) currentState = ev.data.state;
      render();
    }
  });
  ```
- 内部点击切换页面时，回传 `{ type: 'reqflow:changed', screen, state }` 以同步查看器导航与 URL hash。

## 3. 质量红线
- **R5 交互闭环**：所有可见、未禁用的可点击元素，点击后 600ms 内须产生可观察变化（DOM / URL / 弹窗 / Toast）。
- **R8 真实感数据**：禁止出现「张三 / 李四 / 王五 / 测试1 / 示例项目 / xxx / lorem / 13800138000 / test@example.com」。
- **R9 正文零解释文字**：禁止出现「原型 / 演示 / 示意 / 模拟 / 占位 / 仅展示 / 本次不实现 / 敬请期待 / 说明：/ 注：」。确属真实业务词时，在父元素标注 `data-allow-term="词1,词2"`。
