import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../..');
export const TEMPLATE_HUB_DIR = path.join(REPO_ROOT, 'templates/prototype-hub');

export function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sortVersionIds(ids) {
  return ids.slice().sort((a, b) => {
    const pa = String(a).replace(/^V/i, '').split('.').map(Number);
    const pb = String(b).replace(/^V/i, '').split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const da = pa[i] ?? 0;
      const db = pb[i] ?? 0;
      if (da !== db) return da - db;
    }
    return 0;
  });
}

export function loadPlatformWorkspace(outputsRoot, platformName) {
  const hubDir = path.join(outputsRoot, '_原型中心');
  const pDir = path.join(hubDir, platformName);
  if (!fs.existsSync(pDir)) {
    throw new Error(`Platform directory not found: ${pDir}`);
  }

  let platformDef = null;
  const versions = new Map();
  const components = new Map();
  const dataMods = new Map();

  const sandbox = {
    Proto: {
      platform(def) { platformDef = def; },
      version(def) { versions.set(def.id, def); },
      component(id, ver, def) { components.set(`${id}@${ver}`, Object.assign({ id, ver }, def)); },
      data(id, ver, def) { dataMods.set(`${id}@${ver}`, Object.assign({ id, ver }, def)); },
      dataKit: { createKit: () => ({}) },
    },
    console,
  };
  vm.createContext(sandbox);

  const runFile = (fp) => {
    const code = fs.readFileSync(fp, 'utf8');
    vm.runInContext(code, sandbox, { filename: fp });
  };

  const platformFile = path.join(pDir, 'platform.js');
  if (fs.existsSync(platformFile)) runFile(platformFile);

  const versionsDir = path.join(pDir, 'versions');
  if (fs.existsSync(versionsDir)) {
    for (const f of fs.readdirSync(versionsDir).filter((x) => x.endsWith('.js'))) {
      runFile(path.join(versionsDir, f));
    }
  }

  const compDir = path.join(pDir, 'components');
  const compFiles = new Map();
  if (fs.existsSync(compDir)) {
    for (const compId of fs.readdirSync(compDir)) {
      const cPath = path.join(compDir, compId);
      if (!fs.statSync(cPath).isDirectory()) continue;
      for (const f of fs.readdirSync(cPath).filter((x) => x.endsWith('.js'))) {
        const ver = Number(f.replace(/\.js$/, ''));
        const full = path.join(cPath, f);
        compFiles.set(`${compId}@${ver}`, full);
        runFile(full);
      }
    }
  }

  const dataDir = path.join(pDir, 'data');
  const dataFiles = new Map();
  if (fs.existsSync(dataDir)) {
    for (const dataId of fs.readdirSync(dataDir)) {
      const dPath = path.join(dataDir, dataId);
      if (!fs.statSync(dPath).isDirectory()) continue;
      for (const f of fs.readdirSync(dPath).filter((x) => x.endsWith('.js'))) {
        const ver = Number(f.replace(/\.js$/, ''));
        const full = path.join(dPath, f);
        dataFiles.set(`${dataId}@${ver}`, full);
        runFile(full);
      }
    }
  }

  return {
    hubDir,
    pDir,
    platformDef,
    versions,
    components,
    compFiles,
    dataMods,
    dataFiles,
  };
}

export function resolveVersion(versionsMap, targetId) {
  const chain = [];
  let cur = targetId;
  const seen = new Set();
  while (cur) {
    if (seen.has(cur)) throw new Error(`Version base cycle at ${cur}`);
    seen.add(cur);
    const v = versionsMap.get(cur);
    if (!v) throw new Error(`Missing version in base chain: ${cur}`);
    chain.unshift(v);
    cur = v.base || null;
  }

  const eff = {
    id: targetId,
    chain: chain.map((v) => v.id),
    meta: chain[chain.length - 1],
    use: {},
    routes: [],
    nav: {},
    slots: {},
    data: {},
    states: [],
    paths: [],
    finalResult: null,
    lintAllow: [],
  };

  for (const v of chain) {
    if (v.use) {
      for (const [k, ver] of Object.entries(v.use)) eff.use[k] = ver;
    }
    if (Array.isArray(v.remove)) {
      for (const k of v.remove) delete eff.use[k];
    }
    if (v.routes) {
      if (Array.isArray(v.routes.remove)) {
        eff.routes = eff.routes.filter((r) => !v.routes.remove.includes(r.path));
      }
      if (Array.isArray(v.routes.add)) {
        for (const r of v.routes.add) {
          const idx = eff.routes.findIndex((x) => x.path === r.path);
          const entry = Object.assign({ addedIn: v.id }, r);
          if (idx >= 0) eff.routes[idx] = entry;
          else eff.routes.push(entry);
        }
      }
    }
    if (v.nav) {
      if (Array.isArray(v.nav.enable)) {
        for (const item of v.nav.enable) {
          eff.nav[item.name] = Object.assign({ enabled: true, addedIn: v.id }, item);
        }
      }
      if (Array.isArray(v.nav.add)) {
        for (const item of v.nav.add) {
          eff.nav[item.name] = Object.assign({ enabled: true, isNew: true, addedIn: v.id }, item);
        }
      }
      if (Array.isArray(v.nav.disable)) {
        for (const name of v.nav.disable) {
          if (eff.nav[name]) eff.nav[name].enabled = false;
        }
      }
    }
    if (v.slots) {
      for (const [slotKey, items] of Object.entries(v.slots)) {
        eff.slots[slotKey] = (eff.slots[slotKey] || []).concat(items);
      }
    }
    if (v.data && v.data.use) {
      for (const [k, ver] of Object.entries(v.data.use)) eff.data[k] = ver;
    }
    if (Array.isArray(v.states)) {
      for (const st of v.states) {
        const idx = eff.states.findIndex((x) => x.entity === st.entity);
        if (idx >= 0) eff.states[idx] = st;
        else eff.states.push(st);
      }
    }
    if (Array.isArray(v.paths)) eff.paths = v.paths;
    if (v.finalResult) eff.finalResult = v.finalResult;
    if (Array.isArray(v.lintAllow)) {
      eff.lintAllow = Array.from(new Set(eff.lintAllow.concat(v.lintAllow)));
    }
  }

  return eff;
}

export function diffResolved(a, b) {
  const compAdded = [];
  const compUpgraded = [];
  const compRemoved = [];
  for (const [k, v] of Object.entries(b.use)) {
    if (!(k in a.use)) compAdded.push({ id: k, ver: v });
    else if (a.use[k] !== v) compUpgraded.push({ id: k, from: a.use[k], to: v });
  }
  for (const [k, v] of Object.entries(a.use)) {
    if (!(k in b.use)) compRemoved.push({ id: k, ver: v });
  }

  const aRoutes = new Map(a.routes.map((r) => [r.path, r]));
  const bRoutes = new Map(b.routes.map((r) => [r.path, r]));
  const routeAdded = [];
  const routeRemoved = [];
  for (const [p, r] of bRoutes) if (!aRoutes.has(p)) routeAdded.push(r);
  for (const [p, r] of aRoutes) if (!bRoutes.has(p)) routeRemoved.push(r);

  const slotAdded = [];
  for (const [slotKey, items] of Object.entries(b.slots)) {
    const prev = new Set((a.slots[slotKey] || []).map((x) => `${x.comp}@${x.ver}`));
    for (const it of items) {
      if (!prev.has(`${it.comp}@${it.ver}`)) slotAdded.push({ slotKey, comp: it.comp, ver: it.ver });
    }
  }

  const dataChanged = [];
  for (const [k, v] of Object.entries(b.data)) {
    if (!(k in a.data)) dataChanged.push({ id: k, type: 'add', to: v });
    else if (a.data[k] !== v) dataChanged.push({ id: k, type: 'up', from: a.data[k], to: v });
  }

  return { compAdded, compUpgraded, compRemoved, routeAdded, routeRemoved, slotAdded, dataChanged };
}

/** Collect all component & data files (including extends bases) used by a resolved version */
export function collectVersionFiles(ws, eff) {
  const files = new Map(); // relPath -> absPath

  const addComp = (id, ver, seen = new Set()) => {
    const key = `${id}@${ver}`;
    if (seen.has(key)) return;
    seen.add(key);
    const fp = ws.compFiles.get(key);
    if (fp) {
      files.set(path.relative(ws.pDir, fp), fp);
      const def = ws.components.get(key);
      if (def && def.extends) addComp(def.extends[0], def.extends[1], seen);
    }
  };

  for (const [id, ver] of Object.entries(eff.use)) addComp(id, ver);
  for (const items of Object.values(eff.slots)) {
    for (const it of items) addComp(it.comp, it.ver);
  }
  for (const [id, ver] of Object.entries(eff.data)) {
    const fp = ws.dataFiles.get(`${id}@${ver}`);
    if (fp) files.set(path.relative(ws.pDir, fp), fp);
  }

  return files;
}
