#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const DEFAULT_OUTPUTS = path.join(REPO_ROOT, 'outputs');
const SKILL_DIR = path.join(REPO_ROOT, '.claude', 'skills', 'req-flow');
const TEMPLATES_DIR = path.join(SKILL_DIR, 'templates');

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

export function sanitizeSlug(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) throw new Error(`需求名无效（清理后为空）：${raw}`);
  return cleaned;
}

function nowIso() {
  return new Date().toISOString();
}

function readState(dir) {
  const p = path.join(dir, '.reqflow-state.json');
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function copyIfExists(src, dest) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    return true;
  }
  return false;
}

function main() {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const rawName = pos[0];
  if (!rawName) {
    console.error('用法: node tools/proto/reqflow/new.mjs <需求名> [--root <dir>] [--mode light|hub] [--resume] [--backup-reset]');
    process.exit(1);
  }

  const slug = sanitizeSlug(rawName);
  const root = opts.root ? path.resolve(opts.root) : DEFAULT_OUTPUTS;
  const targetDir = path.join(root, slug);
  const mode = opts.mode === 'hub' ? 'hub' : 'light';

  if (fs.existsSync(targetDir)) {
    if (opts['backup-reset']) {
      const stamp = nowIso().replace(/[:.]/g, '-');
      const backupDir = path.join(root, '_backup', `${slug}-${stamp}`);
      fs.mkdirSync(path.dirname(backupDir), { recursive: true });
      fs.renameSync(targetDir, backupDir);
      console.log(`已备份旧目录到：${backupDir}`);
    } else {
      const state = readState(targetDir);
      console.log(`[RESUME] 目录已存在，未覆盖任何文件：${targetDir}`);
      if (state) {
        console.log(`当前模式：${state.mode} | 当前阶段：${state.stage} | 已确认：flow=${state.confirmed?.flow}, prototype=${state.confirmed?.prototype}`);
        const staleKeys = Object.entries(state.stale || {}).filter(([, v]) => v).map(([k]) => k);
        if (staleKeys.length) console.log(`待重生成的下游产物：${staleKeys.join(', ')}`);
      } else {
        console.log('未检测到 .reqflow-state.json（可能是旧流程或手动目录）。如需重建请显式加 --backup-reset。');
      }
      process.exit(opts.resume ? 0 : 3);
    }
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const state = {
    slug,
    name: rawName,
    mode,
    stage: 'brainstorm',
    decisions: [],
    confirmed: { flow: false, prototype: false },
    stale: { flow: false, prototype: false, spec: false, qa: false },
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  fs.writeFileSync(path.join(targetDir, '.reqflow-state.json'), JSON.stringify(state, null, 2) + '\n', 'utf8');

  const copied = [];
  if (copyIfExists(path.join(TEMPLATES_DIR, 'brief-template.md'), path.join(targetDir, '01_需求简报.md'))) copied.push('01_需求简报.md');
  if (copyIfExists(path.join(TEMPLATES_DIR, 'spec-template.zh.md'), path.join(targetDir, '03_spec.md'))) copied.push('03_spec.md');
  if (copyIfExists(path.join(TEMPLATES_DIR, 'README_给研发.template.md'), path.join(targetDir, 'README_给研发.md'))) copied.push('README_给研发.md');
  if (copyIfExists(path.join(SKILL_DIR, 'viewer.html'), path.join(targetDir, '原型查看.html'))) copied.push('原型查看.html');

  console.log(`[CREATED] ${targetDir}`);
  console.log(`模式：${mode} | 已初始化状态文件 .reqflow-state.json`);
  if (copied.length) console.log(`已放入模板：${copied.join(', ')}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
