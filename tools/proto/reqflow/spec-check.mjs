#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REQUIRED_HEADINGS = [
  '用户场景与测试',
  '需求',
  '成功标准',
  '假设',
];

const IMPL_BLACKLIST = [
  'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch',
  'React', 'Vue', 'Angular', 'Next.js', 'Express', 'Spring Boot',
  'POST /api/', 'GET /api/', 'PUT /api/', 'DELETE /api/', 'CREATE TABLE',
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

function checkSequence(matches, prefix, findings) {
  const nums = [];
  const seen = new Set();
  for (const raw of matches) {
    const n = parseInt(raw, 10);
    if (seen.has(raw)) {
      findings.push({ level: 'ERROR', rule: 'DUP_ID', msg: `编号重复：${prefix}-${raw}` });
    }
    seen.add(raw);
    nums.push(n);
  }
  const sorted = Array.from(new Set(nums)).sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] !== i + 1) {
      findings.push({ level: 'ERROR', rule: 'SEQ_GAP', msg: `${prefix} 编号不连续（从 001 开始），期望 ${prefix}-${String(i + 1).padStart(3, '0')}，实际 ${prefix}-${String(sorted[i]).padStart(3, '0')}` });
      break;
    }
  }
}

function extractManifestScreens(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const m = html.match(/<script[^>]*id=["']reqflow-manifest["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return { screens: null, error: '原型中缺少 reqflow-manifest JSON' };
  try {
    const parsed = JSON.parse(m[1]);
    return { screens: Array.isArray(parsed.screens) ? parsed.screens : [], error: null };
  } catch (e) {
    return { screens: null, error: `reqflow-manifest 解析失败：${e.message}` };
  }
}

function main() {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const targetDir = pos[0];
  if (!targetDir) {
    console.error('用法: node tools/proto/reqflow/spec-check.mjs <outputs/需求目录> [--no-proto] [--out <report.md>]');
    process.exit(1);
  }
  const dir = path.resolve(targetDir);
  const specPath = path.join(dir, '03_spec.md');
  const protoPath = path.join(dir, '02_原型.html');
  if (!fs.existsSync(specPath)) {
    console.error(`找不到规格文件：${specPath}`);
    process.exit(1);
  }

  const text = fs.readFileSync(specPath, 'utf8');
  const findings = [];

  // 1. Required headings
  for (const h of REQUIRED_HEADINGS) {
    const re = new RegExp(`^#{1,3}\\s+.*${h}`, 'm');
    if (!re.test(text)) {
      findings.push({ level: 'ERROR', rule: 'REQUIRED_SECTION', msg: `缺少必备章节：「${h}」` });
    }
  }

  // 2. User story blocks & Given/When/Then
  const storyMatches = Array.from(text.matchAll(/^###\s+用户故事\s*(\d+)[^\n]*/gm));
  if (storyMatches.length === 0) {
    findings.push({ level: 'ERROR', rule: 'USER_STORY', msg: '未找到任何「### 用户故事 N」条目' });
  } else {
    for (let i = 0; i < storyMatches.length; i++) {
      const start = storyMatches[i].index;
      const bodyStart = start + storyMatches[i][0].length;
      const nextHeading = text.slice(bodyStart).search(/^#{2,3}\s+/m);
      const block = nextHeading > -1 ? text.slice(start, bodyStart + nextHeading) : text.slice(start);
      const title = storyMatches[i][0].trim();
      const hasGiven = /(Given|前提|给定)/i.test(block);
      const hasWhen = /(When|当)/i.test(block);
      const hasThen = /(Then|则|那么)/i.test(block);
      if (!(hasGiven && hasWhen && hasThen)) {
        findings.push({ level: 'ERROR', rule: 'ACCEPTANCE', msg: `${title} 缺少完整的 Given / When / Then 验收场景` });
      }
      if (!/(独立验证|Independent Test)/i.test(block)) {
        findings.push({ level: 'WARN', rule: 'INDEP_TEST', msg: `${title} 未写明「独立验证」说明` });
      }
    }
  }

  // 3. FR / SC ID checks
  const frIds = Array.from(text.matchAll(/\*\*FR-(\d{3})\*\*/g)).map((m) => m[1]);
  const scIds = Array.from(text.matchAll(/\*\*SC-(\d{3})\*\*/g)).map((m) => m[1]);
  if (frIds.length === 0) findings.push({ level: 'ERROR', rule: 'FR_MISSING', msg: '未找到任何 **FR-001** 格式的功能需求编号' });
  else checkSequence(frIds, 'FR', findings);
  if (scIds.length === 0) findings.push({ level: 'ERROR', rule: 'SC_MISSING', msg: '未找到任何 **SC-001** 格式的成功标准编号' });
  else checkSequence(scIds, 'SC', findings);

  // 4. Needs clarification cap (<= 3)
  const clarifyMatches = Array.from(text.matchAll(/\[需澄清(?:[:：][^\]]*)?\]/g));
  if (clarifyMatches.length > 3) {
    findings.push({ level: 'ERROR', rule: 'CLARIFY_CAP', msg: `[需澄清] 标记共 ${clarifyMatches.length} 处，超过上限 3 处` });
  }

  // 5. Controlled implementation blacklist (with <!-- allow-term: ... --> exception)
  const allowMatch = text.match(/<!--\s*allow-term:\s*([^>]+?)-->/i);
  const allowedTerms = new Set(allowMatch ? allowMatch[1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : []);
  for (const term of IMPL_BLACKLIST) {
    if (allowedTerms.has(term.toLowerCase())) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = /[A-Za-z]/.test(term[0]) ? new RegExp(`\\b${escaped}\\b`, 'i') : new RegExp(escaped, 'i');
    if (re.test(text)) {
      findings.push({ level: 'ERROR', rule: 'IMPL_TERM', msg: `命中受控实现词黑名单：「${term}」（若确属业务术语，请在文件头用 <!-- allow-term: ${term} --> 声明例外）` });
    }
  }

  // 6. Explicit bidirectional screen traceability
  const traceRows = [];
  if (!opts['no-proto'] && fs.existsSync(protoPath)) {
    const { screens, error } = extractManifestScreens(protoPath);
    if (error) {
      findings.push({ level: 'ERROR', rule: 'TRACE_MANIFEST', msg: error });
    } else {
      const manifestIds = new Map(screens.map((s) => [s.id, s]));
      const referencedIds = new Set();

      // Match <!-- screens: S01, S02 --> or 关联页面：S01, S02
      for (const m of text.matchAll(/(?:<!--\s*screens:\s*([^>]+?)-->|关联页面[:：]\s*([^\n]+))/gi)) {
        const raw = (m[1] || m[2] || '').trim();
        for (const token of raw.split(/[,，、\s]+/).filter(Boolean)) {
          const id = token.replace(/[`()]/g, '').trim();
          if (/^S\d+/i.test(id)) referencedIds.add(id.toUpperCase());
        }
      }

      for (const ref of referencedIds) {
        if (!manifestIds.has(ref)) {
          findings.push({ level: 'ERROR', rule: 'TRACE_DANGLING', msg: `spec 引用了不存在的原型页面：${ref}` });
          traceRows.push(`| ${ref} | ❌ 原型中不存在 | ✅ spec 已引用 |`);
        } else {
          traceRows.push(`| ${ref} | ✅ | ✅ |`);
        }
      }

      for (const [id, meta] of manifestIds.entries()) {
        if (referencedIds.has(id)) continue;
        const exempt = meta && (meta.status === 'shared' || meta.status === 'removed');
        if (exempt) {
          traceRows.push(`| ${id} | ✅（${meta.status}） | 豁免 |`);
        } else {
          findings.push({ level: 'ERROR', rule: 'TRACE_UNCOVERED', msg: `原型页面 ${id} 未被 spec 任何用户故事引用` });
          traceRows.push(`| ${id} | ✅ | ❌ spec 未引用 |`);
        }
      }
    }
  } else if (!opts['no-proto']) {
    findings.push({ level: 'WARN', rule: 'TRACE_SKIPPED', msg: '未找到 02_原型.html，已跳过屏↔规格追溯（纯后端需求可传 --no-proto）' });
  }

  const hasError = findings.some((f) => f.level === 'ERROR');
  const status = hasError ? 'FAIL' : 'PASS';
  const lines = [
    '# 规格自动检查报告（spec-check）',
    '',
    `- **结论**：\`${status}\``,
    `- **规格文件**：\`${specPath}\``,
    `- **功能需求数**：${frIds.length} | **成功标准数**：${scIds.length} | **[需澄清]**：${clarifyMatches.length}/3`,
    '',
    '## 说明：本报告只覆盖确定性检查',
    '- 自动验证：必备章节、Given/When/Then 关键词结构、FR/SC 编号连续唯一、`[需澄清]` ≤ 3、受控实现词黑名单、显式屏↔规格双向集合比对。',
    '- 语义评审：故事独立可验性、隐含技术实现、边界完备性交由 `spec-checklist.zh.md` 与 1 轮红队完成。',
    '',
    '## 检查项明细',
    '',
  ];
  if (!findings.length) {
    lines.push('- 全部确定性检查通过，无问题。');
  } else {
    lines.push('| 级别 | 规则 | 详情 |');
    lines.push('|---|---|---|');
    for (const f of findings) lines.push(`| ${f.level} | ${f.rule} | ${String(f.msg).replace(/\|/g, '\\|')} |`);
  }
  if (traceRows.length) {
    lines.push('', '## 原型页面 ↔ 规格追溯矩阵', '', '| 页面 ID | 原型清单 | spec 引用 |', '|---|---|---|', ...traceRows);
  }

  const reportPath = opts.out ? path.resolve(opts.out) : path.join(dir, '_check', 'spec-report.md');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, lines.join('\n') + '\n', 'utf8');
  console.log(`[${status}] 规格检查完成（问题数：${findings.length}）\n报告：${reportPath}`);
  if (hasError) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
