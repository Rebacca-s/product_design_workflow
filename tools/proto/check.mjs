#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import {
  REPO_ROOT,
  sha256File,
  sortVersionIds,
  loadPlatformWorkspace,
  resolveVersion,
} from './lib.mjs';

const CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

function findChrome() {
  for (const p of CHROME_PATHS) if (fs.existsSync(p)) return p;
  throw new Error('Local Chrome/Chromium executable not found.');
}

const R9_FORBIDDEN = [
  '原型', '演示', '示意', '模拟', '占位', '仅展示', '本次不实现',
  '不在本专项', '不在本次范围', '敬请期待', '原型演示控制', '模拟数据',
  '正式系统将', '正式产品复用', '说明：', '注：', '此处',
];

const R8_FAKE_DATA = [
  '张三', '李四', '王五', '测试1', '测试数据', '示例项目',
  'lorem', 'ipsum', '13800138000', 'test@example.com', 'xxx',
];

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

function checkStatic(ws, targetIds) {
  const findings = [];
  const allIds = sortVersionIds(Array.from(ws.versions.keys()));
  const usedComponents = new Set();

  for (const vid of allIds) {
    const v = ws.versions.get(vid);
    let eff;
    try {
      eff = resolveVersion(ws.versions, vid);
    } catch (e) {
      findings.push({ id: 'C9', level: 'ERROR', version: vid, msg: e.message });
      continue;
    }

    // C9: base route retention check
    if (v.base && ws.versions.has(v.base)) {
      const baseEff = resolveVersion(ws.versions, v.base);
      const curPaths = new Set(eff.routes.map((r) => r.path));
      const declaredRemoved = new Set((v.routes && v.routes.remove) || []);
      for (const r of baseEff.routes) {
        if (!curPaths.has(r.path) && !declaredRemoved.has(r.path)) {
          findings.push({
            id: 'C9', level: 'WARN', version: vid,
            msg: `上一版路由 ${r.path} 在 ${vid} 消失且未在 routes.remove 中声明`,
          });
        }
      }
    }

    // C10: component & data existence + extends chain + slot targets
    const checkComp = (id, ver, seen = new Set()) => {
      const key = `${id}@${ver}`;
      usedComponents.add(key);
      if (seen.has(key)) {
        findings.push({ id: 'C10', level: 'ERROR', version: vid, msg: `组件继承循环：${key}` });
        return;
      }
      seen.add(key);
      if (!ws.compFiles.has(key)) {
        findings.push({ id: 'C10', level: 'ERROR', version: vid, msg: `引用的组件不存在：${key}` });
        return;
      }
      const def = ws.components.get(key);
      if (def && def.extends) checkComp(def.extends[0], def.extends[1], seen);
    };

    for (const [id, ver] of Object.entries(eff.use)) checkComp(id, ver);
    for (const [slotKey, items] of Object.entries(eff.slots)) {
      const [targetComp] = slotKey.split('#');
      if (!(targetComp in eff.use)) {
        findings.push({ id: 'C10', level: 'ERROR', version: vid, msg: `插槽目标组件未启用：${slotKey}` });
      }
      for (const it of items) checkComp(it.comp, it.ver);
    }
    for (const [dataId, ver] of Object.entries(eff.data)) {
      if (!ws.dataFiles.has(`${dataId}@${ver}`)) {
        findings.push({ id: 'C10', level: 'ERROR', version: vid, msg: `引用的数据模块不存在：${dataId}@${ver}` });
      }
    }

    // C8: scenario finalResult static check
    if (v.kind === '场景需求') {
      const fr = eff.finalResult && eff.finalResult.route;
      if (!fr || !eff.routes.some((r) => r.path === fr)) {
        findings.push({ id: 'C8', level: 'ERROR', version: vid, msg: '场景需求缺少有效 finalResult 路由' });
      } else {
        const reaches = (eff.paths || []).some((p) =>
          (p.steps || []).some((s) => s.goto === fr || s.expectRoute === fr)
        );
        if (!reaches) {
          findings.push({ id: 'C8', level: 'ERROR', version: vid, msg: `paths 中没有路径抵达 finalResult 路由 ${fr}` });
        }
      }
    }

    // C12: frozen lock hash check
    if (v.lock && typeof v.lock === 'object') {
      for (const [rel, expectedHash] of Object.entries(v.lock)) {
        const abs = path.join(ws.pDir, rel);
        if (!fs.existsSync(abs)) {
          findings.push({ id: 'C12', level: 'ERROR', version: vid, msg: `已冻结文件丢失：${rel}` });
        } else {
          const actual = sha256File(abs);
          if (actual !== expectedHash) {
            findings.push({ id: 'C12', level: 'ERROR', version: vid, msg: `已冻结版本 ${vid} 引用的文件被修改：${rel}（请新建组件版本）` });
          }
        }
      }
    }
  }

  // C10 warn: orphan components
  for (const key of ws.compFiles.keys()) {
    if (!usedComponents.has(key)) {
      findings.push({ id: 'C10', level: 'WARN', version: 'ALL', msg: `存在未被任何版本使用的孤立组件：${key}` });
    }
  }

  return findings.filter((f) => f.version === 'ALL' || targetIds.includes(f.version) || f.id === 'C12');
}

async function runBrowserChecks(outputsRoot, platformName, ws, targetIds, shotDir) {
  const findings = [];
  const screenshots = [];
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    // C1: Prototype Hub smoke check
    const hubPage = await context.newPage();
    const hubErrors = [];
    hubPage.on('pageerror', (e) => hubErrors.push(e.message));
    const hubUrl = pathToFileURL(path.join(outputsRoot, '原型中心.html')).href +
      `#p=${encodeURIComponent(platformName)}&v=${encodeURIComponent(targetIds[targetIds.length - 1])}`;
    await hubPage.goto(hubUrl, { waitUntil: 'load' });
    await hubPage.waitForTimeout(350);

    const pillCount = await hubPage.locator('.ver-pill').count();
    if (pillCount !== ws.versions.size) {
      findings.push({ id: 'C1', level: 'ERROR', version: 'HUB', msg: `原型中心版本数(${pillCount}) != 实际版本数(${ws.versions.size})` });
    }
    // Switch to diff tab & back
    await hubPage.locator('[data-tab="diff"]').click();
    await hubPage.waitForTimeout(150);
    await hubPage.locator('[data-tab="proto"]').click();
    await hubPage.waitForTimeout(200);
    if (hubErrors.length) {
      findings.push({ id: 'C1', level: 'ERROR', version: 'HUB', msg: `原型中心控制台报错：${hubErrors.join('; ')}` });
    }
    await hubPage.close();

    // C11: All versions regression check (at least render default route)
    const allIds = sortVersionIds(Array.from(ws.versions.keys()));
    for (const vid of allIds) {
      const isTarget = targetIds.includes(vid);
      const eff = resolveVersion(ws.versions, vid);
      const routes = eff.routes.length ? eff.routes : [{ path: '/home', name: '基线首页' }];
      const scenarios = isTarget ? ['empty', 'normal', 'longterm'] : ['normal'];

      for (const sc of scenarios) {
        for (const r of routes) {
          const page = await context.newPage();
          const errs = [];
          page.on('pageerror', (e) => errs.push(e.message));
          page.on('dialog', (d) => d.accept());

          const viewUrl = pathToFileURL(path.join(outputsRoot, '_原型中心/runtime/view.html')).href +
            `?p=${encodeURIComponent(platformName)}&v=${encodeURIComponent(vid)}&data=${sc}#${r.path}`;
          await page.goto(viewUrl, { waitUntil: 'load' });
          const booted = await page.waitForFunction(() => window.__PROTO__ && window.__PROTO__.ready, { timeout: 5000 })
            .then(() => true).catch(() => false);
          await page.waitForTimeout(150);

          if (!booted) {
            findings.push({
              id: isTarget ? 'C2' : 'C11', level: 'ERROR', version: vid,
              msg: `路由 ${r.path} (${sc}) 启动超时，未初始化 __PROTO__`,
            });
            await page.close();
            continue;
          }

          if (errs.length) {
            findings.push({
              id: isTarget ? 'C2' : 'C11', level: 'ERROR', version: vid,
              msg: `路由 ${r.path} (${sc}) JS 报错：${errs.join('; ')}`,
            });
          }

          if (!isTarget) {
            await page.close();
            continue;
          }

          // Screenshot normal & longterm first route
          if (sc === 'normal' || sc === 'longterm') {
            const safeRoute = r.path.replace(/[^a-zA-Z0-9_-]/g, '_') || 'home';
            const shotName = `${vid}-${safeRoute}-${sc}.png`;
            await page.screenshot({ path: path.join(shotDir, shotName) });
            screenshots.push(shotName);
          }

          // C7: R9 forbidden annotation text scan
          const visibleText = await page.evaluate(() => document.body.innerText || '');
          const allow = eff.lintAllow || [];
          let cleanedText = visibleText;
          for (const a of allow) cleanedText = cleanedText.split(a).join('');
          for (const word of R9_FORBIDDEN) {
            if (cleanedText.includes(word)) {
              findings.push({
                id: 'C7', level: 'ERROR', version: vid,
                msg: `路由 ${r.path} (${sc}) 含禁用解释文字「${word}」`,
              });
            }
          }

          // C6: fake data scan (WARN)
          const lowerText = cleanedText.toLowerCase();
          for (const fake of R8_FAKE_DATA) {
            if (lowerText.includes(fake.toLowerCase())) {
              findings.push({
                id: 'C6', level: 'WARN', version: vid,
                msg: `路由 ${r.path} (${sc}) 疑似含占位假数据「${fake}」`,
              });
            }
          }

          // C5 + C6 stats check on first route of normal & longterm
          if (r === routes[0] && (sc === 'normal' || sc === 'longterm') && eff.states.length) {
            const stats = await page.evaluate(() => window.__PROTO__.stats());
            for (const st of eff.states) {
              const ent = stats.entities[st.entity];
              if (!ent) {
                findings.push({ id: 'C5', level: 'ERROR', version: vid, msg: `(${sc}) 未注册实体统计：${st.entity}` });
                continue;
              }
              for (const val of st.values) {
                if (!ent.states[val]) {
                  findings.push({ id: 'C5', level: 'ERROR', version: vid, msg: `(${sc}) 实体「${st.entity}」未覆盖状态「${val}」` });
                }
              }
              if (sc === 'longterm') {
                if (ent.spanDays < 180) {
                  findings.push({ id: 'C6', level: 'WARN', version: vid, msg: `longterm 实体「${st.entity}」时间跨度 ${ent.spanDays} 天（需 ≥ 180 天）` });
                }
                if (ent.count < 20) {
                  findings.push({ id: 'C6', level: 'WARN', version: vid, msg: `longterm 实体「${st.entity}」数据量 ${ent.count} 条（建议 ≥ 20 条达到分页量级）` });
                }
              }
            }
          }

          // C3: dead button check (normal scenario only, on interactive elements)
          if (sc === 'normal') {
            const candidates = await page.evaluate(() => {
              const list = [];
              const nodes = document.querySelectorAll('button:not(:disabled):not([aria-disabled="true"]), [data-act]:not(:disabled)');
              nodes.forEach((el, idx) => {
                const rect = el.getBoundingClientRect();
                if (rect.width < 2 || rect.height < 2) return;
                if (el.closest('.hide')) return;
                if (el.hasAttribute('data-proto-skip-click')) return;
                el.setAttribute('data-c3-idx', String(idx));
                list.push({ idx, text: (el.innerText || el.getAttribute('title') || '').trim().slice(0, 24) });
              });
              return list;
            });

            for (const c of candidates.slice(0, 18)) {
              // Reload fresh page for deterministic isolated click check
              const p2 = await context.newPage();
              p2.on('dialog', (d) => d.accept());
              await p2.goto(viewUrl, { waitUntil: 'load' });
              await p2.waitForFunction(() => window.__PROTO__ && window.__PROTO__.ready, { timeout: 5000 }).catch(() => {});
              await p2.evaluate(() => {
                const nodes = document.querySelectorAll('button:not(:disabled):not([aria-disabled="true"]), [data-act]:not(:disabled)');
                nodes.forEach((el, idx) => el.setAttribute('data-c3-idx', String(idx)));
              });
              const target = p2.locator(`[data-c3-idx="${c.idx}"]`).first();
              if (await target.isVisible().catch(() => false)) {
                const before = await p2.evaluate(() => ({
                  html: document.body.innerHTML,
                  hash: location.hash,
                  toast: document.getElementById('toast')?.className || '',
                }));
                await target.click({ timeout: 1500 }).catch(() => {});
                await p2.waitForTimeout(300);
                const after = await p2.evaluate(() => ({
                  html: document.body.innerHTML,
                  hash: location.hash,
                  toast: document.getElementById('toast')?.className || '',
                }));
                if (before.html === after.html && before.hash === after.hash && before.toast === after.toast) {
                  findings.push({
                    id: 'C3', level: 'ERROR', version: vid,
                    msg: `路由 ${r.path} 存在点击无反应元素：「${c.text || '#' + c.idx}」`,
                  });
                }
              }
              await p2.close();
            }
          }

          await page.close();
        }
      }

      // C4 + C5: execute declared operation paths
      if (isTarget && eff.paths && eff.paths.length) {
        for (const pDef of eff.paths) {
          const page = await context.newPage();
          page.on('dialog', (d) => d.accept());
          const startRoute = pDef.steps?.[0]?.goto || routes[0].path;
          const viewUrl = pathToFileURL(path.join(outputsRoot, '_原型中心/runtime/view.html')).href +
            `?p=${encodeURIComponent(platformName)}&v=${encodeURIComponent(vid)}&data=${pDef.scenario || 'normal'}#${startRoute}`;
          await page.goto(viewUrl, { waitUntil: 'load' });
          const pathBooted = await page.waitForFunction(() => window.__PROTO__ && window.__PROTO__.ready, { timeout: 5000 })
            .then(() => true).catch(() => false);
          if (!pathBooted) {
            findings.push({ id: 'C4', level: 'ERROR', version: vid, msg: `路径 ${pDef.id} 页面未能启动` });
            await page.close();
            continue;
          }
          await page.evaluate(() => window.__PROTO__.reset());

          let failed = false;
          for (let si = 0; si < (pDef.steps || []).length; si++) {
            const step = pDef.steps[si];
            try {
              if (step.goto) {
                await page.evaluate((rt) => window.__PROTO__.navigate(rt), step.goto);
                await page.waitForTimeout(150);
              } else if (step.click) {
                await page.locator(step.click).first().click({ timeout: 2500 });
                await page.waitForTimeout(180);
              } else if (step.fill) {
                const [sel, val] = Array.isArray(step.fill) ? step.fill : [step.selector, step.value];
                await page.locator(sel).first().fill(String(val), { timeout: 2500 });
                await page.waitForTimeout(100);
              } else if (step.select) {
                const [sel, val] = step.select;
                await page.locator(sel).first().selectOption(String(val), { timeout: 2500 });
                await page.waitForTimeout(100);
              } else if (step.expectText) {
                const txt = await page.evaluate(() => document.body.innerText || '');
                if (!txt.includes(step.expectText)) {
                  throw new Error(`页面未出现预期文本「${step.expectText}」`);
                }
              } else if (step.expectRoute) {
                const rt = await page.evaluate(() => window.__PROTO__.route);
                if (rt !== step.expectRoute) {
                  throw new Error(`预期路由 ${step.expectRoute}，实际 ${rt}`);
                }
              } else if (step.expectState) {
                const { entity, id, state } = step.expectState;
                const item = await page.evaluate(([e, i]) => window.__PROTO__.get(e, i), [entity, id]);
                if (!item || item._state !== state) {
                  findings.push({
                    id: 'C5', level: 'ERROR', version: vid,
                    msg: `路径 ${pDef.id} 步骤 ${si + 1} 状态校验失败：预期 ${entity}[${id}]=${state}，实际 ${item?._state}`,
                  });
                  failed = true;
                  break;
                }
              }
            } catch (err) {
              findings.push({
                id: 'C4', level: 'ERROR', version: vid,
                msg: `路径 ${pDef.id}（${pDef.name}）步骤 ${si + 1} 失败：${err.message}`,
              });
              failed = true;
              break;
            }
          }
          if (!failed) {
            console.log(`  [PASS] Path ${vid} ${pDef.id}: ${pDef.name}`);
          }
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }

  return { findings, screenshots };
}

async function main() {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const platformName = pos[0];
  if (!platformName) {
    console.error('Usage: node tools/proto/check.mjs <平台名> [--version V1] [--root <outputsDir>]');
    process.exit(1);
  }
  const outputsRoot = opts.root ? path.resolve(opts.root) : path.join(REPO_ROOT, 'outputs');
  const ws = loadPlatformWorkspace(outputsRoot, platformName);
  const allIds = sortVersionIds(Array.from(ws.versions.keys()));
  const targetIds = opts.version ? [opts.version] : allIds;

  const checkDir = path.join(ws.pDir, '_check');
  fs.mkdirSync(checkDir, { recursive: true });

  console.log(`Checking platform "${platformName}" versions: ${targetIds.join(', ')}`);
  const staticFindings = checkStatic(ws, targetIds);
  const { findings: browserFindings, screenshots } = await runBrowserChecks(outputsRoot, platformName, ws, targetIds, checkDir);
  const allFindings = staticFindings.concat(browserFindings);
  const errors = allFindings.filter((f) => f.level === 'ERROR');
  const warns = allFindings.filter((f) => f.level === 'WARN');

  const reportName = `${opts.version || 'ALL'}-报告.md`;
  const reportPath = path.join(checkDir, reportName);
  const md = [
    `# 原型自检报告 — ${platformName}（${targetIds.join(', ')}）`,
    '',
    `- 检查时间：${new Date().toISOString()}`,
    `- 结果：**${errors.length === 0 ? '通过' : '不通过'}**（ERROR: ${errors.length}，WARN: ${warns.length}）`,
    `- 截图数：${screenshots.length}`,
    '',
    '## 检查明细',
    '',
    allFindings.length
      ? '| 检查项 | 级别 | 版本 | 说明 |\n|---|---|---|---|' + '\n' +
        allFindings.map((f) => `| ${f.id} | ${f.level} | ${f.version} | ${f.msg} |`).join('\n')
      : '全部检查项（C1–C12）无异常。',
    '',
    '## 截图清单',
    '',
    screenshots.length ? screenshots.map((s) => `- \`${s}\``).join('\n') : '无',
    '',
  ].join('\n');

  fs.writeFileSync(reportPath, md, 'utf8');
  console.log(`Report written: ${reportPath}`);
  console.log(`Summary: ERROR=${errors.length}, WARN=${warns.length}`);
  if (allFindings.length) {
    for (const f of allFindings) console.log(`  [${f.level}] ${f.id} (${f.version}): ${f.msg}`);
  }
  process.exit(errors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
