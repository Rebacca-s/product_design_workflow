#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const DEFAULT_CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

const R9_FORBIDDEN = [
  '原型', '演示', '示意', '模拟', '占位', '仅展示', '本次不实现',
  '不在本专项', '不在本次范围', '敬请期待', '模拟数据', '说明：', '注：',
];

const R8_FAKE_DATA = [
  '张三', '李四', '王五', '测试1', '测试数据', '示例项目',
  'lorem', 'ipsum', '13800138000', 'test@example.com', 'xxx',
];

const STATES = ['empty', 'normal', 'error'];

function findChrome() {
  if (process.env.CHROME_PATH) {
    if (fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
    return null;
  }
  for (const p of DEFAULT_CHROME_PATHS) if (fs.existsSync(p)) return p;
  return null;
}

function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) opts[key] = true;
      else { opts[key] = next; i++; }
    } else pos.push(a);
  }
  return { pos, opts };
}

function writeReport(outDir, status, findings, screenshots, meta) {
  fs.mkdirSync(outDir, { recursive: true });
  const lines = [
    '# 原型自动点检报告（proto-check）',
    '',
    `- **结论**：\`${status}\``,
    `- **原型文件**：\`${meta.htmlPath}\``,
    `- **Chrome**：\`${meta.chrome || '未找到'}\``,
    `- **页面清单（reqflow-manifest）**：${meta.screens.length ? meta.screens.map((s) => `\`${s.id}\``).join('、') : '缺失'}`,
    '',
    '## 说明：本报告只覆盖确定性检查',
    '- 自动验证：JS 报错、页面清单、`[data-screen]` 存在、点击 600ms 内是否有可观察变化（无变化记为疑似死按钮）、受控禁用词（支持 `data-allow-term` 例外）、三态截图。',
    '- 人工/AI 复核：交互是否符合业务流程、视觉层级与可用性、空/错文案是否合理。',
    '',
    '## 检查项明细',
    '',
  ];
  if (!findings.length) {
    lines.push('- 全部确定性检查通过，无问题。');
  } else {
    lines.push('| 级别 | 规则 | 状态 | 详情 |');
    lines.push('|---|---|---|---|');
    for (const f of findings) {
      lines.push(`| ${f.level} | ${f.rule} | ${f.state || '-'} | ${String(f.msg).replace(/\|/g, '\\|')} |`);
    }
  }
  if (screenshots.length) {
    lines.push('', '## 截图', '');
    for (const s of screenshots) lines.push(`- ${s.state}: \`${path.basename(s.file)}\``);
  }
  const reportPath = path.join(outDir, 'proto-report.md');
  fs.writeFileSync(reportPath, lines.join('\n') + '\n', 'utf8');
  return reportPath;
}

async function main() {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const target = pos[0];
  if (!target) {
    console.error('用法: node tools/proto/reqflow/proto-check.mjs <02_原型.html> [--out <dir>] [--skip-click]');
    process.exit(1);
  }
  const htmlPath = path.resolve(target);
  if (!fs.existsSync(htmlPath)) {
    console.error(`找不到原型文件：${htmlPath}`);
    process.exit(1);
  }
  const outDir = opts.out ? path.resolve(opts.out) : path.join(path.dirname(htmlPath), '_check');
  const chrome = findChrome();
  if (!chrome) {
    const msg = process.env.CHROME_PATH
      ? `CHROME_PATH 指定的浏览器不存在：${process.env.CHROME_PATH}`
      : '未找到本机 Chrome/Chromium（可通过 CHROME_PATH 环境变量指定路径）';
    const reportPath = writeReport(outDir, 'SKIPPED', [{ level: 'SKIPPED', rule: 'PREFLIGHT', msg }], [], { htmlPath, chrome: null, screens: [] });
    console.error(`[SKIPPED] ${msg}\n报告已写入：${reportPath}`);
    process.exit(2);
  }

  const findings = [];
  const screenshots = [];
  let manifestScreens = [];
  const browser = await chromium.launch({ executablePath: chrome, headless: true });

  try {
    for (const state of STATES) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') pageErrors.push(msg.text());
      });

      const url = `${pathToFileURL(htmlPath).href}?state=${state}`;
      await page.goto(url, { waitUntil: 'load', timeout: 15000 });
      await page.waitForTimeout(250);

      for (const e of pageErrors) {
        findings.push({ level: 'ERROR', rule: 'JS_ERROR', state, msg: e });
      }

      if (state === 'normal') {
        const info = await page.evaluate(() => {
          const el = document.querySelector('#reqflow-manifest');
          let manifest = null;
          let manifestErr = null;
          if (el) {
            try { manifest = JSON.parse(el.textContent || '{}'); }
            catch (err) { manifestErr = err.message; }
          }
          const domScreens = Array.from(document.querySelectorAll('[data-screen]')).map((n) => n.getAttribute('data-screen'));
          return { hasManifest: !!el, manifest, manifestErr, domScreens };
        });

        if (!info.hasManifest) {
          findings.push({ level: 'ERROR', rule: 'MANIFEST', state, msg: '缺少 <script id="reqflow-manifest" type="application/json">' });
        } else if (info.manifestErr) {
          findings.push({ level: 'ERROR', rule: 'MANIFEST', state, msg: `reqflow-manifest JSON 解析失败：${info.manifestErr}` });
        } else if (!Array.isArray(info.manifest?.screens) || info.manifest.screens.length === 0) {
          findings.push({ level: 'ERROR', rule: 'MANIFEST', state, msg: 'reqflow-manifest.screens 为空' });
        } else {
          manifestScreens = info.manifest.screens;
        }

        if (!info.domScreens.length) {
          findings.push({ level: 'ERROR', rule: 'SCREEN', state, msg: '未找到任何 [data-screen] 节点' });
        } else {
          const domSet = new Set(info.domScreens);
          for (const s of manifestScreens) {
            if (!domSet.has(s.id)) {
              findings.push({ level: 'ERROR', rule: 'SCREEN', state, msg: `manifest 声明的页面 ${s.id} 在 DOM 中未找到` });
            }
          }
        }
      }

      // Forbidden words check with data-allow-term exception
      const termHits = await page.evaluate((terms) => {
        const hits = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const text = (node.nodeValue || '').trim();
          if (!text) continue;
          const parent = node.parentElement;
          if (!parent) continue;
          if (parent.closest('script, style, template')) continue;
          const style = window.getComputedStyle(parent);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const allowedRaw = parent.closest('[data-allow-term]')?.getAttribute('data-allow-term') || '';
          const allowed = new Set(allowedRaw.split(',').map((t) => t.trim()).filter(Boolean));
          for (const term of terms) {
            if (allowed.has(term)) continue;
            if (text.toLowerCase().includes(term.toLowerCase())) {
              hits.push({ term, snippet: text.slice(0, 40) });
            }
          }
        }
        return hits;
      }, [...R9_FORBIDDEN, ...R8_FAKE_DATA]);

      const seenTerm = new Set();
      for (const h of termHits) {
        const key = `${h.term}|${h.snippet}`;
        if (seenTerm.has(key)) continue;
        seenTerm.add(key);
        const isFake = R8_FAKE_DATA.includes(h.term);
        findings.push({
          level: 'ERROR',
          rule: isFake ? 'R8_FAKE_DATA' : 'R9_FORBIDDEN',
          state,
          msg: `命中禁用词「${h.term}」：${h.snippet}`,
        });
      }

      // Clickability check (normal state, unless --skip-click)
      if (state === 'normal' && !opts['skip-click']) {
        const targets = await page.evaluate(() => {
          const els = Array.from(document.querySelectorAll('button, a[href], [role="button"], [data-act], [onclick]'));
          return els.map((el, idx) => {
            const rect = el.getBoundingClientRect();
            const style = window.getComputedStyle(el);
            const disabled = el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
            const visible = rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
            el.setAttribute('data-rf-idx', String(idx));
            return { idx, label: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30), visible, disabled };
          }).filter((x) => x.visible && !x.disabled);
        });

        for (const t of targets.slice(0, 40)) {
          const before = await page.evaluate(() => ({
            hash: location.hash,
            url: location.href,
            len: document.body.innerHTML.length,
            text: document.body.innerText.slice(0, 2000),
            modals: document.querySelectorAll('[open], .modal.show, .toast.show, [role="dialog"]').length,
          }));
          try {
            await page.locator(`[data-rf-idx="${t.idx}"]`).first().click({ timeout: 2000 });
          } catch {
            continue;
          }
          await page.waitForTimeout(350);
          const after = await page.evaluate(() => ({
            hash: location.hash,
            url: location.href,
            len: document.body.innerHTML.length,
            text: document.body.innerText.slice(0, 2000),
            modals: document.querySelectorAll('[open], .modal.show, .toast.show, [role="dialog"]').length,
          }));
          const changed = before.hash !== after.hash || before.url !== after.url ||
            before.len !== after.len || before.text !== after.text || before.modals !== after.modals;
          if (!changed) {
            findings.push({
              level: 'ERROR',
              rule: 'DEAD_CONTROL',
              state,
              msg: `疑似死按钮/无反馈控件：「${t.label}」（点击后未观察到 DOM/URL/弹窗变化）`,
            });
          }
          // Reset page state if hash navigated away so subsequent controls remain testable
          await page.goto(url, { waitUntil: 'load', timeout: 10000 });
          await page.waitForTimeout(100);
          await page.evaluate(() => {
            const els = Array.from(document.querySelectorAll('button, a[href], [role="button"], [data-act], [onclick]'));
            els.forEach((el, idx) => el.setAttribute('data-rf-idx', String(idx)));
          });
        }
      }

      fs.mkdirSync(outDir, { recursive: true });
      const shotPath = path.join(outDir, `screen-${state}.png`);
      await page.screenshot({ path: shotPath, fullPage: true });
      screenshots.push({ state, file: shotPath });
      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  const hasError = findings.some((f) => f.level === 'ERROR');
  const status = hasError ? 'FAIL' : 'PASS';
  const reportPath = writeReport(outDir, status, findings, screenshots, { htmlPath, chrome, screens: manifestScreens });
  console.log(`[${status}] 原型检查完成（问题数：${findings.length}）\n报告：${reportPath}`);
  if (hasError) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
