#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const NEW_SCRIPT = path.join(__dirname, 'new.mjs');
const PROTO_SCRIPT = path.join(__dirname, 'proto-check.mjs');
const SPEC_SCRIPT = path.join(__dirname, 'spec-check.mjs');
const VIEWER_SRC = path.join(REPO_ROOT, '.claude', 'skills', 'req-flow', 'viewer.html');

function runNode(script, args = [], extraEnv = {}) {
  try {
    const out = execFileSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      env: { ...process.env, ...extraEnv },
      stdio: 'pipe',
    });
    return { status: 0, out };
  } catch (e) {
    return { status: e.status ?? 1, out: `${e.stdout || ''}\n${e.stderr || ''}` };
  }
}

function assert(cond, msg) {
  if (!cond) {
    console.error(`❌ FAIL: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${msg}`);
}

const GOOD_PROTO = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8" /><title>预约列表</title>
<style>
  body { font-family: sans-serif; margin: 20px; }
  section { display: none; }
  section.active { display: block; }
  .toast { display: none; padding: 8px 12px; background: #111; color: #fff; margin-top: 8px; }
  .toast.show { display: block; }
</style>
</head>
<body>
  <script id="reqflow-manifest" type="application/json">
    {"screens":[
      {"id":"S01","title":"预约列表"},
      {"id":"S02","title":"新建预约"},
      {"id":"S03","title":"公共顶栏","status":"shared"}
    ]}
  </script>
  <section data-screen="S01" class="active">
    <header data-screen="S03">预约中心</header>
    <p id="statusText">加载中</p>
    <button id="goCreate">新建预约</button>
    <button id="saveBtn" data-allow-term="占位">保存</button>
    <span data-allow-term="占位">允许的占位词</span>
    <div id="toast" class="toast"></div>
  </section>
  <section data-screen="S02">
    <h2>新建预约表单</h2>
    <button id="backBtn">返回列表</button>
  </section>
  <script>
    const params = new URLSearchParams(location.search);
    let currentState = params.get('state') || 'normal';
    let currentScreen = params.get('screen') || 'S01';

    function render() {
      document.querySelectorAll('section[data-screen]').forEach(s => {
        s.classList.toggle('active', s.dataset.screen === currentScreen);
      });
      const st = document.getElementById('statusText');
      if (currentState === 'empty') st.textContent = '暂无预约记录，点击右上角开始创建';
      else if (currentState === 'error') st.textContent = '读取失败，请稍后重试';
      else st.textContent = '今日共 12 条预约，其中 3 条待确认';
    }

    document.getElementById('goCreate').onclick = () => {
      currentScreen = 'S02';
      render();
      parent.postMessage({ type: 'reqflow:changed', screen: currentScreen, state: currentState }, '*');
    };
    document.getElementById('backBtn').onclick = () => {
      currentScreen = 'S01';
      render();
      parent.postMessage({ type: 'reqflow:changed', screen: currentScreen, state: currentState }, '*');
    };
    document.getElementById('saveBtn').onclick = () => {
      const t = document.getElementById('toast');
      t.textContent = '已保存';
      t.classList.add('show');
    };

    window.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'reqflow:set') {
        if (ev.data.screen) currentScreen = ev.data.screen;
        if (ev.data.state) currentState = ev.data.state;
        render();
      }
    });

    render();
    const manifest = JSON.parse(document.getElementById('reqflow-manifest').textContent);
    parent.postMessage({ type: 'reqflow:ready', screens: manifest.screens }, '*');
  </script>
</body>
</html>`;

const BAD_PROTO = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8" /><title>坏样例</title></head>
<body>
  <section data-screen="S01">
    <p>联系人：张三</p>
    <p>这是演示页面</p>
    <button id="dead">点我没反应</button>
  </section>
  <script>throw new Error('intentional runtime error');</script>
</body>
</html>`;

const GOOD_SPEC = `# 功能规格说明：门店预约

<!-- allow-term: React -->

## 1. 用户场景与测试

### 用户故事 1 - 查看并新建预约 (Priority: P1)
关联页面：S01, S02

店员打开预约列表查看今日预约，并可进入新建页面创建记录。

**独立验证**：打开列表页可看到数据条数，点击新建按钮可进入表单页。

**验收场景**：
1. **Given** 列表已有日常数据，**When** 店员打开页面，**Then** 展示今日预约总数与待确认数量。
2. **Given** 店员在列表页，**When** 点击新建预约，**Then** 跳转至新建预约页面。

## 2. 需求

### 功能需求
- **FR-001**：系统必须展示预约列表与状态统计。
- **FR-002**：系统必须支持从列表跳转至新建预约页面。

## 3. 成功标准
- **SC-001**：店员可在 30 秒内完成一次新预约录入。

## 4. 假设
- 店员已完成门店账号登录。
- 允许保留业务词 React（仅作为 allow-term 例外自测）。
`;

const BAD_SPEC = `# 功能规格说明：坏样例

## 1. 用户场景与测试

### 用户故事 1 - 缺验收 (Priority: P1)
关联页面：S01, S99

没有验收场景的故事。

## 2. 需求
- **FR-001**：需求一 [需澄清: 原因1]
- **FR-001**：重复编号 [需澄清: 原因2]
- **FR-004**：跳号 [需澄清: 原因3] [需澄清: 原因4]
- **FR-005**：后端写入 MySQL 数据库

## 3. 成功标准
- **SC-002**：起始编号不是 001
`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reqflow-verify-'));
console.log(`临时测试目录：${tmp}`);

try {
  // 1. new.mjs tests
  const rNew = runNode(NEW_SCRIPT, ['渠道/测试:需求', '--root', tmp]);
  assert(rNew.status === 0, 'new.mjs 正常创建目录并清理非法字符');
  const createdDir = path.join(tmp, '渠道-测试-需求');
  assert(fs.existsSync(path.join(createdDir, '.reqflow-state.json')), 'new.mjs 已写入 .reqflow-state.json');

  const rDup = runNode(NEW_SCRIPT, ['渠道/测试:需求', '--root', tmp]);
  assert(rDup.status === 3 && rDup.out.includes('RESUME'), 'new.mjs 重名目录默认拒覆写');

  const rResume = runNode(NEW_SCRIPT, ['渠道/测试:需求', '--root', tmp, '--resume']);
  assert(rResume.status === 0 && rResume.out.includes('RESUME'), 'new.mjs --resume 返回 0 且不覆写');

  const rReset = runNode(NEW_SCRIPT, ['渠道/测试:需求', '--root', tmp, '--backup-reset']);
  assert(rReset.status === 0 && fs.existsSync(path.join(tmp, '_backup')), 'new.mjs --backup-reset 先备份再重建');

  // 2. proto-check.mjs tests
  const goodDir = path.join(tmp, 'good');
  const badDir = path.join(tmp, 'bad');
  fs.mkdirSync(goodDir, { recursive: true });
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(path.join(goodDir, '02_原型.html'), GOOD_PROTO, 'utf8');
  fs.writeFileSync(path.join(goodDir, '03_spec.md'), GOOD_SPEC, 'utf8');
  fs.copyFileSync(VIEWER_SRC, path.join(goodDir, '原型查看.html'));
  fs.writeFileSync(path.join(badDir, '02_原型.html'), BAD_PROTO, 'utf8');
  fs.writeFileSync(path.join(badDir, '03_spec.md'), BAD_SPEC, 'utf8');

  const rNoChrome = runNode(PROTO_SCRIPT, [path.join(goodDir, '02_原型.html')], { CHROME_PATH: '/nonexistent/chrome' });
  assert(rNoChrome.status === 2 && rNoChrome.out.includes('SKIPPED'), 'proto-check.mjs 缺 Chrome 时返回退出码 2 并标 SKIPPED');

  const rProtoGood = runNode(PROTO_SCRIPT, [path.join(goodDir, '02_原型.html')]);
  assert(rProtoGood.status === 0 && rProtoGood.out.includes('[PASS]'), 'proto-check.mjs 合法原型（含 data-allow-term 例外）通过');

  const rProtoBad = runNode(PROTO_SCRIPT, [path.join(badDir, '02_原型.html')]);
  const badProtoReport = fs.readFileSync(path.join(badDir, '_check', 'proto-report.md'), 'utf8');
  assert(rProtoBad.status === 1, 'proto-check.mjs 坏原型返回退出码 1');
  assert(badProtoReport.includes('JS_ERROR'), 'proto-check.mjs 拦截 JS 报错');
  assert(badProtoReport.includes('MANIFEST'), 'proto-check.mjs 拦截缺失 manifest');
  assert(badProtoReport.includes('DEAD_CONTROL'), 'proto-check.mjs 拦截死按钮');
  assert(badProtoReport.includes('R8_FAKE_DATA'), 'proto-check.mjs 拦截 R8 假数据「张三」');
  assert(badProtoReport.includes('R9_FORBIDDEN'), 'proto-check.mjs 拦截 R9 禁用词「演示」');

  // 3. spec-check.mjs tests
  const rSpecGood = runNode(SPEC_SCRIPT, [goodDir]);
  assert(rSpecGood.status === 0 && rSpecGood.out.includes('[PASS]'), 'spec-check.mjs 合法规格（含 shared 豁免与 allow-term 例外）通过');

  const rSpecBad = runNode(SPEC_SCRIPT, [badDir]);
  const badSpecReport = fs.readFileSync(path.join(badDir, '_check', 'spec-report.md'), 'utf8');
  assert(rSpecBad.status === 1, 'spec-check.mjs 坏规格返回退出码 1');
  assert(badSpecReport.includes('REQUIRED_SECTION'), 'spec-check.mjs 拦截缺少「假设」章节');
  assert(badSpecReport.includes('ACCEPTANCE'), 'spec-check.mjs 拦截缺少 Given/When/Then');
  assert(badSpecReport.includes('DUP_ID'), 'spec-check.mjs 拦截重复编号');
  assert(badSpecReport.includes('SEQ_GAP'), 'spec-check.mjs 拦截编号跳号');
  assert(badSpecReport.includes('CLARIFY_CAP'), 'spec-check.mjs 拦截超过 3 处 [需澄清]');
  assert(badSpecReport.includes('IMPL_TERM'), 'spec-check.mjs 拦截受控实现词 MySQL');

  // Also test dangling ref against goodDir proto
  const danglingDir = path.join(tmp, 'dangling');
  fs.mkdirSync(danglingDir, { recursive: true });
  fs.writeFileSync(path.join(danglingDir, '02_原型.html'), GOOD_PROTO, 'utf8');
  fs.writeFileSync(path.join(danglingDir, '03_spec.md'), GOOD_SPEC.replace('S01, S02', 'S01, S99'), 'utf8');
  const rDangling = runNode(SPEC_SCRIPT, [danglingDir]);
  const dangReport = fs.readFileSync(path.join(danglingDir, '_check', 'spec-report.md'), 'utf8');
  assert(rDangling.status === 1 && dangReport.includes('TRACE_DANGLING') && dangReport.includes('TRACE_UNCOVERED'), 'spec-check.mjs 双向追溯同时拦截悬空 S99 与未覆盖 S02');

  // 4. file:// viewer.html <-> iframe postMessage + hash spike
  const chrome = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].find((p) => fs.existsSync(p));
  if (chrome) {
    const browser = await chromium.launch({ executablePath: chrome, headless: true });
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(goodDir, '原型查看.html')).href, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    const navCount = await page.locator('nav.screens button').count();
    assert(navCount === 3, 'file:// spike: viewer 通过 postMessage 收到 3 个页面');
    await page.locator('button.tab[data-state="empty"]').click();
    await page.waitForTimeout(300);
    assert(page.url().includes('&empty'), 'file:// spike: 切换空数据更新 hash');
    const frameText = await page.frameLocator('#frame').locator('#statusText').textContent();
    assert(frameText && frameText.includes('暂无预约记录'), 'file:// spike: iframe 正确切换为 empty 文案');
    await page.locator('nav.screens button', { hasText: 'S02' }).click();
    await page.waitForTimeout(250);
    assert(page.url().includes('#S02&empty'), 'file:// spike: 点击 S02 更新 hash');
    await browser.close();
  } else {
    console.log('⚠️ SKIP: 本机无 Chrome，跳过 file:// viewer spike');
  }

  console.log('\n🎉 全部自测通过');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
