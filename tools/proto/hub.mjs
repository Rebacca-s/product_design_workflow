#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  TEMPLATE_HUB_DIR,
  sha256File,
  sortVersionIds,
  loadPlatformWorkspace,
  resolveVersion,
  diffResolved,
  collectVersionFiles,
} from './lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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
    } else {
      pos.push(a);
    }
  }
  return { pos, opts };
}

function getOutputsRoot(opts) {
  return opts.root ? path.resolve(opts.root) : path.join(REPO_ROOT, 'outputs');
}

function syncHubRuntime(outputsRoot) {
  const hubDir = path.join(outputsRoot, '_原型中心');
  const runtimeDir = path.join(hubDir, 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });

  // Copy entry HTML
  fs.copyFileSync(
    path.join(TEMPLATE_HUB_DIR, '原型中心.html'),
    path.join(outputsRoot, '原型中心.html')
  );

  // Copy runtime files
  const tplRuntime = path.join(TEMPLATE_HUB_DIR, 'runtime');
  for (const f of fs.readdirSync(tplRuntime)) {
    fs.copyFileSync(path.join(tplRuntime, f), path.join(runtimeDir, f));
  }

  // Copy marked.min.js from tools/proto/node_modules
  const markedUmd = path.join(__dirname, 'node_modules/marked/marked.min.js');
  const markedAlt = path.join(__dirname, 'node_modules/marked/lib/marked.umd.js');
  const srcMarked = fs.existsSync(markedUmd) ? markedUmd : markedAlt;
  if (fs.existsSync(srcMarked)) {
    fs.copyFileSync(srcMarked, path.join(runtimeDir, 'marked.min.js'));
  }
}

function writeReqShortcut(reqDir, platformName, versionId) {
  fs.mkdirSync(reqDir, { recursive: true });
  const target = `../原型中心.html#p=${encodeURIComponent(platformName)}&v=${encodeURIComponent(versionId)}`;
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>打开原型 · ${platformName} ${versionId}</title>
  <meta http-equiv="refresh" content="0;url=${target}">
  <script>location.replace(${JSON.stringify(target)});</script>
</head>
<body>
  <p>正在打开原型中心：<a href="${target}">${platformName} ${versionId}</a></p>
</body>
</html>
`;
  fs.writeFileSync(path.join(reqDir, '原型.html'), html, 'utf8');
}

function cmdInitPlatform(pos, opts) {
  const platformName = pos[0];
  if (!platformName) throw new Error('Usage: hub.mjs init-platform <平台名>');
  const outputsRoot = getOutputsRoot(opts);
  const pDir = path.join(outputsRoot, '_原型中心', platformName);
  fs.mkdirSync(path.join(pDir, 'components'), { recursive: true });
  fs.mkdirSync(path.join(pDir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(pDir, 'versions'), { recursive: true });

  const pFile = path.join(pDir, 'platform.js');
  if (!fs.existsSync(pFile)) {
    fs.writeFileSync(pFile, `Proto.platform({
  name: ${JSON.stringify(platformName)},
  title: ${JSON.stringify(platformName)},
  defaultShell: 'shell.main',
  defaultRoute: '/home',
  roles: [{ id: 'admin', name: '管理员' }],
  coverage: [],
  css: '',
});
`, 'utf8');
  }

  const v0File = path.join(pDir, 'versions/V0.js');
  if (!fs.existsSync(v0File)) {
    const today = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(v0File, `Proto.version({
  id: 'V0',
  base: null,
  title: '平台基线',
  kind: '平台基线',
  status: '已发布',
  date: '${today}',
  use: {},
  routes: { add: [] },
  nav: { enable: [] },
  slots: {},
  data: { use: {} },
  states: [],
  paths: [],
  notes: [{ comp: '平台基线', desc: '建立平台视觉规范、外壳与通用控件' }],
  changelog: [{ date: '${today}', desc: '初始化平台基线' }],
  lock: null,
});
`, 'utf8');
  }

  syncHubRuntime(outputsRoot);
  cmdBuild(opts);
  console.log(`Initialized platform: ${platformName}`);
}

function cmdNewVersion(pos, opts) {
  const [platformName, title] = pos;
  if (!platformName || !title) {
    throw new Error('Usage: hub.mjs new-version <平台名> "<需求名称>" [--kind 需求|场景需求|现状补录] [--req outputs/需求名称]');
  }
  const outputsRoot = getOutputsRoot(opts);
  const ws = loadPlatformWorkspace(outputsRoot, platformName);
  const ids = sortVersionIds(Array.from(ws.versions.keys()));
  const latest = opts.base || ids[ids.length - 1] || 'V0';
  const maxNum = ids.reduce((m, id) => {
    const n = parseInt(String(id).replace(/^V/i, ''), 10);
    return Number.isNaN(n) ? m : Math.max(m, n);
  }, -1);
  const nextId = `V${maxNum + 1}`;
  const kind = opts.kind || '需求';
  const today = new Date().toISOString().slice(0, 10);
  const reqRel = opts.req ? path.relative(outputsRoot, path.resolve(opts.req)) : null;

  const content = `Proto.version({
  id: ${JSON.stringify(nextId)},
  base: ${JSON.stringify(latest)},
  title: ${JSON.stringify(title)},
  kind: ${JSON.stringify(kind)},
  status: '评审中',
  date: '${today}',
  requirement: ${reqRel ? JSON.stringify(reqRel) : 'null'},
  use: {},
  remove: [],
  routes: { add: [], remove: [] },
  nav: { enable: [], add: [], disable: [] },
  slots: {},
  data: { use: {} },
  states: [],
  paths: [],
  finalResult: ${kind === '场景需求' ? '{ route: "" }' : 'null'},
  lintAllow: [],
  notes: [{ comp: '', desc: ${JSON.stringify(title)} }],
  changelog: [{ date: '${today}', desc: '初版' }],
  lock: null,
});
`;
  const vFile = path.join(ws.pDir, 'versions', `${nextId}.js`);
  fs.writeFileSync(vFile, content, 'utf8');

  if (reqRel) {
    writeReqShortcut(path.join(outputsRoot, reqRel), platformName, nextId);
  }

  cmdBuild(opts);
  console.log(`Created ${platformName} ${nextId} (base: ${latest}) -> ${vFile}`);
}

function cmdFork(pos, opts) {
  const [platformName, compId] = pos;
  if (!platformName || !compId) {
    throw new Error('Usage: hub.mjs fork <平台名> <组件名>');
  }
  const outputsRoot = getOutputsRoot(opts);
  const compDir = path.join(outputsRoot, '_原型中心', platformName, 'components', compId);
  if (!fs.existsSync(compDir)) {
    throw new Error(`Component not found: ${compDir}`);
  }
  const vers = fs.readdirSync(compDir)
    .filter((f) => /^\d+\.js$/.test(f))
    .map((f) => Number(f.replace(/\.js$/, '')))
    .sort((a, b) => a - b);
  if (!vers.length) throw new Error(`No versions found in ${compDir}`);
  const latest = vers[vers.length - 1];
  const next = latest + 1;
  const target = path.join(compDir, `${next}.js`);
  fs.writeFileSync(target, `Proto.component(${JSON.stringify(compId)}, ${next}, {
  extends: [${JSON.stringify(compId)}, ${latest}],
  // 仅覆写相对 v${latest} 有变化的方法或配置
});
`, 'utf8');
  console.log(`Forked ${compId}: v${latest} -> v${next} (${target})`);
}

function cmdResolve(pos, opts) {
  const [platformName, versionId] = pos;
  if (!platformName || !versionId) throw new Error('Usage: hub.mjs resolve <平台名> <版本号>');
  const outputsRoot = getOutputsRoot(opts);
  const ws = loadPlatformWorkspace(outputsRoot, platformName);
  const eff = resolveVersion(ws.versions, versionId);
  console.log(JSON.stringify(eff, null, 2));
}

function cmdDiff(pos, opts) {
  const [platformName, fromId, toId] = pos;
  if (!platformName || !fromId || !toId) throw new Error('Usage: hub.mjs diff <平台名> <基准版本> <目标版本>');
  const outputsRoot = getOutputsRoot(opts);
  const ws = loadPlatformWorkspace(outputsRoot, platformName);
  const a = resolveVersion(ws.versions, fromId);
  const b = resolveVersion(ws.versions, toId);
  const d = diffResolved(a, b);
  console.log(JSON.stringify({ from: fromId, to: toId, diff: d }, null, 2));
}

function cmdFreeze(pos, opts) {
  const [platformName, versionId] = pos;
  if (!platformName || !versionId) throw new Error('Usage: hub.mjs freeze <平台名> <版本号>');
  const outputsRoot = getOutputsRoot(opts);
  const ws = loadPlatformWorkspace(outputsRoot, platformName);
  const eff = resolveVersion(ws.versions, versionId);
  const files = collectVersionFiles(ws, eff);
  const lock = {};
  for (const [rel, abs] of Array.from(files.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    lock[rel] = sha256File(abs);
  }
  const vFile = path.join(ws.pDir, 'versions', `${versionId}.js`);
  let src = fs.readFileSync(vFile, 'utf8');
  const lockStr = `lock: ${JSON.stringify(lock, null, 2).replace(/\n/g, '\n  ')}`;
  if (/lock:\s*(null|\{[\s\S]*?\})/.test(src)) {
    src = src.replace(/lock:\s*(null|\{[\s\S]*?\})/, lockStr);
  } else {
    src = src.replace(/\n\}\);\s*$/, `,\n  ${lockStr}\n});\n`);
  }
  fs.writeFileSync(vFile, src, 'utf8');
  cmdBuild(opts);
  console.log(`Froze ${platformName} ${versionId} (${Object.keys(lock).length} files locked)`);
}

function collectReqDocs(outputsRoot, reqRel) {
  if (!reqRel) return [];
  const dir = path.join(outputsRoot, reqRel);
  if (!fs.existsSync(dir)) return [];
  const docs = [];
  for (const f of fs.readdirSync(dir).sort()) {
    if (f === '原型.html') continue;
    const fp = path.join(dir, f);
    if (!fs.statSync(fp).isFile()) continue;
    if (f.endsWith('.md')) {
      docs.push({ name: f, type: 'md', content: fs.readFileSync(fp, 'utf8') });
    } else if (f.endsWith('.html')) {
      docs.push({ name: f, type: 'html', href: `${reqRel}/${f}` });
    }
  }
  return docs;
}

function cmdBuild(opts) {
  const outputsRoot = getOutputsRoot(opts);
  syncHubRuntime(outputsRoot);
  const hubDir = path.join(outputsRoot, '_原型中心');
  const platforms = {};

  for (const entry of fs.readdirSync(hubDir)) {
    if (entry === 'runtime' || entry.startsWith('_') || entry.startsWith('.')) continue;
    const full = path.join(hubDir, entry);
    if (!fs.statSync(full).isDirectory()) continue;
    if (!fs.existsSync(path.join(full, 'platform.js'))) continue;

    const ws = loadPlatformWorkspace(outputsRoot, entry);
    const ids = sortVersionIds(Array.from(ws.versions.keys()));
    const versions = ids.map((id) => {
      const v = ws.versions.get(id);
      const eff = resolveVersion(ws.versions, id);
      return {
        id: v.id,
        base: v.base || null,
        title: v.title || v.id,
        kind: v.kind || '需求',
        status: v.status || '',
        date: v.date || '',
        sourceDoc: v.sourceDoc || null,
        requirement: v.requirement || null,
        notes: v.notes || [],
        changelog: v.changelog || [],
        frozen: Boolean(v.lock && Object.keys(v.lock).length),
        docs: collectReqDocs(outputsRoot, v.requirement),
        resolved: {
          use: eff.use,
          routes: eff.routes,
          nav: eff.nav,
          slots: eff.slots,
          data: eff.data,
        },
      };
    });

    platforms[entry] = {
      name: entry,
      title: ws.platformDef?.title || entry,
      roles: ws.platformDef?.roles || [],
      coverage: ws.platformDef?.coverage || [],
      versions,
    };
  }

  const out = `/* Auto-generated by tools/proto/hub.mjs build */\nwindow.__PROTO_INDEX__ = ${JSON.stringify({
    generatedAt: new Date().toISOString(),
    platforms,
  }, null, 2)};\n`;

  fs.writeFileSync(path.join(hubDir, '_index.js'), out, 'utf8');
  console.log(`Built prototype hub index (${Object.keys(platforms).length} platform(s)) -> ${path.join(hubDir, '_index.js')}`);
}

const [, , cmd, ...rest] = process.argv;
const { pos, opts } = parseArgs(rest);

try {
  if (cmd === 'init-platform') cmdInitPlatform(pos, opts);
  else if (cmd === 'new-version') cmdNewVersion(pos, opts);
  else if (cmd === 'fork') cmdFork(pos, opts);
  else if (cmd === 'resolve') cmdResolve(pos, opts);
  else if (cmd === 'diff') cmdDiff(pos, opts);
  else if (cmd === 'freeze') cmdFreeze(pos, opts);
  else if (cmd === 'build') cmdBuild(opts);
  else {
    console.error('Commands: init-platform | new-version | fork | resolve | diff | freeze | build');
    process.exit(1);
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
