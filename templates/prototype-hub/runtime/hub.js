/* Prototype Hub Controller — offline file:// friendly */
(function () {
  const index = window.__PROTO_INDEX__;
  const app = document.getElementById('hub-app');

  if (!index || !index.platforms || !Object.keys(index.platforms).length) {
    app.innerHTML = '<div style="padding:36px">尚未生成任何平台原型，请先运行 <code>node tools/proto/hub.mjs build</code>。</div>';
    return;
  }

  const platformNames = Object.keys(index.platforms);

  function parseHash() {
    const h = (location.hash || '').replace(/^#/, '');
    const out = {};
    for (const part of h.split('&')) {
      if (!part) continue;
      const [k, v] = part.split('=');
      out[decodeURIComponent(k)] = decodeURIComponent(v || '');
    }
    return out;
  }

  function writeHash(state) {
    const parts = [
      `p=${encodeURIComponent(state.platform)}`,
      `v=${encodeURIComponent(state.version)}`,
      `tab=${encodeURIComponent(state.tab)}`,
      `data=${encodeURIComponent(state.scenario)}`,
    ];
    if (state.route) parts.push(`page=${encodeURIComponent(state.route)}`);
    if (state.role) parts.push(`role=${encodeURIComponent(state.role)}`);
    if (state.compare) parts.push(`cmp=${encodeURIComponent(state.compareVersion)}`);
    history.replaceState(null, '', '#' + parts.join('&'));
  }

  const init = parseHash();
  const initialPlatform = index.platforms[init.p] ? init.p : platformNames[0];
  const initialVersions = index.platforms[initialPlatform].versions || [];
  const latestVer = initialVersions.length ? initialVersions[initialVersions.length - 1].id : 'V0';
  const initialVersion = initialVersions.some((v) => v.id === init.v) ? init.v : latestVer;

  const state = {
    platform: initialPlatform,
    version: initialVersion,
    tab: init.tab || 'proto', // proto | diff | docs
    scenario: init.data || 'normal',
    role: init.role || '',
    device: 'desktop', // desktop | mobile
    highlight: false,
    compare: Boolean(init.cmp),
    compareVersion: init.cmp || '',
    route: init.page || '',
    activeDocIdx: 0,
  };

  function getPlatformData() {
    return index.platforms[state.platform];
  }

  function getVersionData(vid = state.version) {
    return (getPlatformData().versions || []).find((v) => v.id === vid);
  }

  function kindClass(kind) {
    if (kind === '平台基线') return 'kind-base';
    if (kind === '现状补录') return 'kind-baseline';
    if (kind === '场景需求') return 'kind-scene';
    return 'kind-req';
  }

  function ensureCompareVersion() {
    const cur = getVersionData();
    const list = getPlatformData().versions || [];
    if (state.compareVersion && list.some((v) => v.id === state.compareVersion)) return;
    state.compareVersion = (cur && cur.base) || (list[0] ? list[0].id : state.version);
  }

  function computeDiff(fromId, toId) {
    const a = getVersionData(fromId)?.resolved || { use: {}, routes: [], nav: {}, slots: {}, data: {} };
    const b = getVersionData(toId)?.resolved || { use: {}, routes: [], nav: {}, slots: {}, data: {} };
    const compAdded = [];
    const compUpgraded = [];
    const compRemoved = [];
    for (const [k, v] of Object.entries(b.use || {})) {
      if (!(k in (a.use || {}))) compAdded.push({ id: k, ver: v });
      else if (a.use[k] !== v) compUpgraded.push({ id: k, from: a.use[k], to: v });
    }
    for (const [k, v] of Object.entries(a.use || {})) {
      if (!(k in (b.use || {}))) compRemoved.push({ id: k, ver: v });
    }

    const aRoutes = new Map((a.routes || []).map((r) => [r.path, r]));
    const bRoutes = new Map((b.routes || []).map((r) => [r.path, r]));
    const routeAdded = [];
    const routeRemoved = [];
    for (const [p, r] of bRoutes) if (!aRoutes.has(p)) routeAdded.push(r);
    for (const [p, r] of aRoutes) if (!bRoutes.has(p)) routeRemoved.push(r);

    const slotAdded = [];
    for (const [slotKey, items] of Object.entries(b.slots || {})) {
      const prev = new Set(((a.slots || {})[slotKey] || []).map((x) => `${x.comp}@${x.ver}`));
      for (const it of items) {
        if (!prev.has(`${it.comp}@${it.ver}`)) slotAdded.push({ slotKey, comp: it.comp, ver: it.ver });
      }
    }

    const dataChanged = [];
    for (const [k, v] of Object.entries(b.data || {})) {
      if (!(k in (a.data || {}))) dataChanged.push({ id: k, type: 'add', to: v });
      else if (a.data[k] !== v) dataChanged.push({ id: k, type: 'up', from: a.data[k], to: v });
    }

    return { compAdded, compUpgraded, compRemoved, routeAdded, routeRemoved, slotAdded, dataChanged };
  }

  function frameUrl(vid) {
    const q = new URLSearchParams({
      p: state.platform,
      v: vid,
      data: state.scenario,
      role: state.role,
      hl: state.highlight ? '1' : '0',
    });
    const hash = state.route ? '#' + state.route : '';
    return `_原型中心/runtime/view.html?${q.toString()}${hash}`;
  }

  function postToFrames(msg) {
    document.querySelectorAll('iframe.proto-frame').forEach((f) => {
      if (f.contentWindow) f.contentWindow.postMessage(msg, '*');
    });
  }

  function render() {
    writeHash(state);
    ensureCompareVersion();
    const pData = getPlatformData();
    const versions = pData.versions || [];
    const curVer = getVersionData();
    const resolved = (curVer && curVer.resolved) || { routes: [], nav: {} };
    const roles = pData.roles || [];
    if (!state.role && roles.length) state.role = roles[0].id;
    const routes = resolved.routes || [];
    if (!state.route && routes.length) state.route = routes[0].path;

    const latestId = versions.length ? versions[versions.length - 1].id : '';
    const coverage = pData.coverage || [];
    const navState = resolved.nav || {};

    app.innerHTML = `
      <div class="hub-shell">
        <header class="hub-top">
          <div class="hub-brand">
            <span class="hub-brand-dot">原</span>
            <span>原型中心</span>
          </div>
          <select class="hub-select" id="hub-platform">
            ${platformNames.map((n) => `<option value="${n}" ${n === state.platform ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
          <div class="hub-versions" id="hub-versions">
            ${versions.map((v) => `
              <button class="ver-pill ${v.id === state.version ? 'active' : ''}" data-ver="${v.id}">
                <span>${v.id} ${v.title}${v.id === latestId ? ' · 最新' : ''}</span>
                <span class="ver-tag ${kindClass(v.kind)}">${v.kind}</span>
              </button>
            `).join('')}
          </div>
          <div class="hub-tabs">
            <button class="hub-tab ${state.tab === 'proto' ? 'active' : ''}" data-tab="proto">原型</button>
            <button class="hub-tab ${state.tab === 'diff' ? 'active' : ''}" data-tab="diff">差异</button>
            <button class="hub-tab ${state.tab === 'docs' ? 'active' : ''}" data-tab="docs">需求文档</button>
          </div>
        </header>
        <div class="hub-body">
          <aside class="hub-side">
            <div>
              <div class="side-sec-title"><span>页面</span><span>${routes.length} 个</span></div>
              <div class="route-list">
                ${routes.length ? routes.map((r) => `
                  <button class="route-btn ${r.path === state.route ? 'active' : ''}" data-route="${r.path}">
                    <span>${r.name}</span>
                    <span style="font-size:11px;color:#94a3b8">${r.addedIn || ''}</span>
                  </button>
                `).join('') : '<div style="font-size:12px;color:#94a3b8;padding:4px 2px">当前为平台基线，暂无业务页面</div>'}
              </div>
            </div>

            <div>
              <div class="side-sec-title"><span>数据场景</span></div>
              <div class="seg-group">
                ${[['empty', '首次使用'], ['normal', '日常'], ['longterm', '一年后']].map(([k, lbl]) => `
                  <button class="seg-btn ${state.scenario === k ? 'active' : ''}" data-scenario="${k}">${lbl}</button>
                `).join('')}
              </div>
            </div>

            ${roles.length ? `
              <div>
                <div class="side-sec-title"><span>角色</span></div>
                <select class="hub-select" id="hub-role" style="width:100%">
                  ${roles.map((r) => `<option value="${r.id}" ${r.id === state.role ? 'selected' : ''}>${r.name}</option>`).join('')}
                </select>
              </div>
            ` : ''}

            <div>
              <div class="side-sec-title"><span>设备</span></div>
              <div class="seg-group two">
                <button class="seg-btn ${state.device === 'desktop' ? 'active' : ''}" data-device="desktop">桌面</button>
                <button class="seg-btn ${state.device === 'mobile' ? 'active' : ''}" data-device="mobile">手机</button>
              </div>
            </div>

            <div>
              <div class="side-sec-title"><span>版本工具</span></div>
              <label class="check-label">
                <input type="checkbox" id="hub-hl" ${state.highlight ? 'checked' : ''}>
                <span>高亮本版变更</span>
              </label>
              <div class="ctrl-row" style="margin-top:6px">
                <button class="hub-btn ${state.compare ? 'active' : ''}" id="hub-compare">${state.compare ? '退出对比' : '对比上一版'}</button>
                <button class="hub-btn" id="hub-reset">重置数据</button>
              </div>
            </div>

            <div>
              <div class="side-sec-title">
                <span>平台覆盖</span>
                <span>${coverage.filter((c) => navState[c.name]?.enabled).length}/${coverage.length}</span>
              </div>
              <div class="cov-list">
                ${coverage.map((c) => {
                  const st = navState[c.name];
                  const done = st && st.enabled;
                  return `<div class="cov-item">
                    <span>${c.name}</span>
                    <span class="cov-badge ${done ? 'done' : 'todo'}">${done ? `已建模 · ${st.addedIn || ''}` : '未建模'}</span>
                  </div>`;
                }).join('')}
              </div>
            </div>
          </aside>
          <section class="hub-stage" id="hub-stage"></section>
        </div>
      </div>
    `;

    bindSideEvents();
    renderStage();
  }

  function renderStage() {
    const stage = document.getElementById('hub-stage');
    const pData = getPlatformData();
    const versions = pData.versions || [];
    const curVer = getVersionData();

    if (state.tab === 'proto') {
      const frames = state.compare
        ? [
            { vid: state.compareVersion, label: `对比基准：${state.compareVersion} ${getVersionData(state.compareVersion)?.title || ''}` },
            { vid: state.version, label: `当前版本：${state.version} ${curVer?.title || ''}` },
          ]
        : [{ vid: state.version, label: `${state.platform} · ${state.version} ${curVer?.title || ''}（${curVer?.kind || ''}）` }];

      stage.innerHTML = `
        <div class="stage-proto ${state.device === 'mobile' ? 'mobile' : ''}">
          ${frames.map((f, idx) => `
            <div class="frame-wrap">
              <div class="frame-head">
                <span>${f.label}</span>
                <span>${state.route || '/'}</span>
              </div>
              <iframe class="proto-frame" data-idx="${idx}" src="${frameUrl(f.vid)}"></iframe>
            </div>
          `).join('')}
        </div>
      `;
      return;
    }

    if (state.tab === 'diff') {
      const diff = computeDiff(state.compareVersion, state.version);
      const targetKind = curVer?.kind || '需求';
      const noteBadge = targetKind === '现状补录' ? '现状' : targetKind;
      stage.innerHTML = `
        <div class="stage-panel">
          <div class="diff-bar">
            <strong>版本差异</strong>
            <select class="hub-select" id="diff-from">
              ${versions.map((v) => `<option value="${v.id}" ${v.id === state.compareVersion ? 'selected' : ''}>基准：${v.id} ${v.title}</option>`).join('')}
            </select>
            <span>→</span>
            <select class="hub-select" id="diff-to">
              ${versions.map((v) => `<option value="${v.id}" ${v.id === state.version ? 'selected' : ''}>目标：${v.id} ${v.title}</option>`).join('')}
            </select>
            <span class="badge-kind">${noteBadge}</span>
          </div>

          <div class="diff-grid">
            <div class="diff-card">
              <h4>组件变化（+${diff.compAdded.length} / ↑${diff.compUpgraded.length} / -${diff.compRemoved.length}）</h4>
              ${diff.compAdded.map((c) => `<div class="diff-row"><span>${c.id}@${c.ver}</span><span class="badge-add">新增</span></div>`).join('')}
              ${diff.compUpgraded.map((c) => `<div class="diff-row"><span>${c.id}（v${c.from} → v${c.to}）</span><span class="badge-up">升级</span></div>`).join('')}
              ${diff.compRemoved.map((c) => `<div class="diff-row"><span>${c.id}@${c.ver}</span><span class="badge-del">移除</span></div>`).join('')}
              ${!diff.compAdded.length && !diff.compUpgraded.length && !diff.compRemoved.length ? '<div class="empty-hint">无组件变化</div>' : ''}
            </div>

            <div class="diff-card">
              <h4>路由与插槽变化</h4>
              ${diff.routeAdded.map((r) => `<div class="diff-row clickable" data-jump="${r.path}"><span>${r.name}（${r.path}）</span><span class="badge-add">新增路由</span></div>`).join('')}
              ${diff.routeRemoved.map((r) => `<div class="diff-row"><span>${r.name}（${r.path}）</span><span class="badge-del">移除路由</span></div>`).join('')}
              ${diff.slotAdded.map((s) => `<div class="diff-row"><span>${s.slotKey} ← ${s.comp}@${s.ver}</span><span class="badge-add">插槽注入</span></div>`).join('')}
              ${!diff.routeAdded.length && !diff.routeRemoved.length && !diff.slotAdded.length ? '<div class="empty-hint">无路由或插槽变化</div>' : ''}
            </div>

            <div class="diff-card">
              <h4>数据模块变化</h4>
              ${diff.dataChanged.map((d) => `<div class="diff-row"><span>${d.id}（${d.type === 'add' ? 'v' + d.to : `v${d.from} → v${d.to}`}）</span><span class="${d.type === 'add' ? 'badge-add' : 'badge-up'}">${d.type === 'add' ? '新增' : '升级'}</span></div>`).join('')}
              ${!diff.dataChanged.length ? '<div class="empty-hint">无数据模块变化</div>' : ''}
            </div>
          </div>

          <div class="diff-card">
            <h4>变更说明（${state.version} ${curVer?.title || ''}）</h4>
            ${(curVer?.notes || []).length ? curVer.notes.map((n) => `
              <div class="diff-row ${n.route ? 'clickable' : ''}" ${n.route ? `data-jump="${n.route}"` : ''}>
                <span><strong>${n.comp || '整体'}</strong>：${n.desc}</span>
                <span class="badge-kind">${noteBadge}</span>
              </div>
            `).join('') : '<div class="empty-hint">暂无补充说明</div>'}
          </div>
        </div>
      `;

      document.getElementById('diff-from').onchange = (e) => {
        state.compareVersion = e.target.value;
        renderStage();
      };
      document.getElementById('diff-to').onchange = (e) => {
        state.version = e.target.value;
        render();
      };
      stage.querySelectorAll('[data-jump]').forEach((el) => {
        el.onclick = () => {
          state.route = el.getAttribute('data-jump');
          state.highlight = true;
          state.tab = 'proto';
          render();
        };
      });
      return;
    }

    // Docs tab
    const docs = curVer?.docs || [];
    const activeDoc = docs[state.activeDocIdx] || docs[0] || null;
    stage.innerHTML = `
      <div class="stage-panel">
        ${curVer?.sourceDoc ? `<div style="margin-bottom:12px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px">来源设计稿：<code>${curVer.sourceDoc}</code></div>` : ''}
        ${docs.length ? `
          <div class="doc-layout">
            <div class="doc-list">
              ${docs.map((d, i) => `<button class="doc-item ${i === state.activeDocIdx ? 'active' : ''}" data-doc="${i}">${d.name}</button>`).join('')}
            </div>
            <div class="doc-view" id="doc-view"></div>
          </div>
        ` : `<div class="empty-hint">当前版本（${curVer?.kind || ''}）暂无关联需求文档。</div>`}
      </div>
    `;

    if (activeDoc) {
      const box = document.getElementById('doc-view');
      if (activeDoc.type === 'html') {
        box.innerHTML = `<iframe src="${activeDoc.href}"></iframe>`;
      } else {
        const html = window.marked ? window.marked.parse(activeDoc.content || '') : `<pre>${activeDoc.content || ''}</pre>`;
        box.innerHTML = `<div class="md-body">${html}</div>`;
      }
      stage.querySelectorAll('[data-doc]').forEach((btn) => {
        btn.onclick = () => {
          state.activeDocIdx = Number(btn.getAttribute('data-doc'));
          renderStage();
        };
      });
    }
  }

  function bindSideEvents() {
    document.getElementById('hub-platform').onchange = (e) => {
      state.platform = e.target.value;
      const vs = getPlatformData().versions || [];
      state.version = vs.length ? vs[vs.length - 1].id : 'V0';
      state.route = '';
      state.role = '';
      state.compareVersion = '';
      state.activeDocIdx = 0;
      render();
    };

    document.querySelectorAll('[data-ver]').forEach((btn) => {
      btn.onclick = () => {
        state.version = btn.getAttribute('data-ver');
        const cur = getVersionData();
        state.compareVersion = (cur && cur.base) || state.compareVersion;
        const routes = cur?.resolved?.routes || [];
        if (routes.length && !routes.some((r) => r.path === state.route)) {
          state.route = routes[0].path;
        }
        state.activeDocIdx = 0;
        render();
      };
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.onclick = () => {
        state.tab = btn.getAttribute('data-tab');
        render();
      };
    });

    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.onclick = () => {
        state.route = btn.getAttribute('data-route');
        if (state.tab !== 'proto') {
          state.tab = 'proto';
          render();
        } else {
          document.querySelectorAll('[data-route]').forEach((b) => b.classList.toggle('active', b === btn));
          writeHash(state);
          postToFrames({ type: 'proto:navigate', route: state.route });
        }
      };
    });

    document.querySelectorAll('[data-scenario]').forEach((btn) => {
      btn.onclick = () => {
        state.scenario = btn.getAttribute('data-scenario');
        document.querySelectorAll('[data-scenario]').forEach((b) => b.classList.toggle('active', b === btn));
        writeHash(state);
        postToFrames({ type: 'proto:scenario', scenario: state.scenario });
      };
    });

    const roleSel = document.getElementById('hub-role');
    if (roleSel) {
      roleSel.onchange = (e) => {
        state.role = e.target.value;
        writeHash(state);
        postToFrames({ type: 'proto:role', role: state.role });
      };
    }

    document.querySelectorAll('[data-device]').forEach((btn) => {
      btn.onclick = () => {
        state.device = btn.getAttribute('data-device');
        render();
      };
    });

    document.getElementById('hub-hl').onchange = (e) => {
      state.highlight = e.target.checked;
      postToFrames({ type: 'proto:highlight', enabled: state.highlight });
    };

    document.getElementById('hub-compare').onclick = () => {
      state.compare = !state.compare;
      if (state.compare) state.tab = 'proto';
      render();
    };

    document.getElementById('hub-reset').onclick = () => {
      postToFrames({ type: 'proto:reset' });
    };
  }

  window.addEventListener('message', (e) => {
    const msg = e.data || {};
    if (msg.type === 'proto:route' && msg.route && msg.route !== state.route) {
      state.route = msg.route;
      writeHash(state);
      document.querySelectorAll('[data-route]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-route') === state.route);
      });
      // Sync compare peer frame
      if (state.compare) {
        document.querySelectorAll('iframe.proto-frame').forEach((f) => {
          if (f.contentWindow && f.contentWindow !== e.source) {
            f.contentWindow.postMessage({ type: 'proto:navigate', route: state.route }, '*');
          }
        });
      }
    }
  });

  render();
})();
