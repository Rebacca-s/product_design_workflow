Proto.component('page.worker-list', 1, {
  slots: ['toolbar'],

  uiState: {
    kw: '',
    category: '',
    org: '',
    status: '',
    view: 'cards', // cards | table
    page: 1,
    pageSize: 12,
  },

  columns(ctx) {
    return [
      { key: 'name', title: '数字员工', render: (w, cfg) => `<strong>${ctx.E(cfg.name)}</strong><div class="tiny">${ctx.E(w.id)}</div>` },
      { key: 'category', title: '业务分类', render: (w, cfg) => ctx.E(cfg.category) },
      { key: 'org', title: '归属部门', render: (w, cfg) => ctx.E(cfg.org) },
      { key: 'caps', title: '装配能力', render: (w, cfg) => `${(cfg.caps || []).length} 项` },
      { key: 'updatedAt', title: '更新时间', render: (w) => ctx.E(w.updatedAt || '2026-12-14') },
      { key: 'status', title: '状态', render: (w) => ctx.getComp('ui.common').statusBadge(w.status) },
    ];
  },

  render(mainEl, ctx) {
    const E = ctx.E;
    const workerStore = ctx.getStore('entity.worker');
    const resStore = ctx.getStore('entity.resource').state;
    const ui = ctx.getComp('ui.common');
    const scopeComp = ctx.getComp('block.publish-scope');
    const st = this.uiState;

    const allWorkers = workerStore.state.workers || [];
    const cfgOf = (w) => w.published || w.draft;

    const liveCount = allWorkers.filter((w) => w.status === 'live').length;
    const draftCount = allWorkers.filter((w) => w.status === 'draft').length;
    const offCount = allWorkers.filter((w) => w.status === 'off').length;

    const filtered = allWorkers.filter((w) => {
      const c = cfgOf(w);
      if (!c) return false;
      if (ctx.currentSpace && ctx.currentSpace !== '全部空间' && c.space !== ctx.currentSpace) return false;
      if (st.kw && !c.name.includes(st.kw) && !c.duty.includes(st.kw) && !w.id.includes(st.kw)) return false;
      if (st.category && c.category !== st.category) return false;
      if (st.org && c.org !== st.org) return false;
      if (st.status && w.status !== st.status) return false;
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / st.pageSize));
    if (st.page > totalPages) st.page = totalPages;
    const startIdx = (st.page - 1) * st.pageSize;
    const paged = filtered.slice(startIdx, startIdx + st.pageSize);
    const cols = this.columns(ctx);

    const listBody = !paged.length
      ? `<div class="empty">
          <div style="font-size:15px;font-weight:600;margin-bottom:6px">${allWorkers.length ? '未找到匹配的数字员工' : '暂无数字员工'}</div>
          <div class="sub" style="margin-bottom:14px">${allWorkers.length ? '可尝试清空筛选条件或更换关键词' : '点击下方按钮创建第一位数字员工并装配业务能力'}</div>
          ${allWorkers.length
            ? '<button type="button" data-act="reset-filters">重置筛选</button>'
            : '<button type="button" class="primary" data-act="new-worker">+ 新建数字员工</button>'}
        </div>`
      : st.view === 'cards'
        ? `<div class="cards">
            ${paged.map((w) => {
              const c = cfgOf(w);
              const exposedCount = (c.caps || []).filter((x) => x.show).length;
              return `<div class="ecard" data-worker-id="${E(w.id)}">
                <div class="cardtop">
                  ${ui.workerIcon(c, 40)}
                  <div class="grow" style="min-width:0">
                    <div style="display:flex;align-items:center;gap:6px">
                      <strong class="truncate">${E(c.name)}</strong>
                      ${ui.statusBadge(w.status)}
                    </div>
                    <div class="tiny">${E(c.category)} · ${E(c.org)}</div>
                  </div>
                </div>
                <div class="carddesc">${E(c.duty)}</div>
                <div class="cardfoot">
                  <span class="tiny">能力 ${(c.caps || []).length} 项（对外 ${exposedCount}）· ${E(w.updatedAt || '')}</span>
                  <div class="rowops">
                    <button type="button" class="small ghost" data-edit="${E(w.id)}">编辑</button>
                    <button type="button" class="small ghost" data-scope="${E(w.id)}">范围</button>
                    ${w.status === 'live'
                      ? `<button type="button" class="small ghost danger" data-offline="${E(w.id)}">下岗</button>`
                      : w.status === 'off'
                        ? `<button type="button" class="small ghost" data-reinstate="${E(w.id)}">重新上岗</button>`
                        : `<button type="button" class="small ghost danger" data-remove="${E(w.id)}">删除</button>`}
                  </div>
                </div>
              </div>`;
            }).join('')}
          </div>`
        : `<table class="table">
            <thead>
              <tr>
                ${cols.map((col) => `<th>${E(col.title)}</th>`).join('')}
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${paged.map((w) => {
                const c = cfgOf(w);
                return `<tr data-worker-id="${E(w.id)}">
                  ${cols.map((col) => `<td>${col.render(w, c)}</td>`).join('')}
                  <td>
                    <div class="rowops">
                      <button type="button" class="small ghost" data-edit="${E(w.id)}">编辑</button>
                      <button type="button" class="small ghost" data-scope="${E(w.id)}">范围</button>
                      ${w.status === 'live'
                        ? `<button type="button" class="small ghost danger" data-offline="${E(w.id)}">下岗</button>`
                        : w.status === 'off'
                          ? `<button type="button" class="small ghost" data-reinstate="${E(w.id)}">重新上岗</button>`
                          : `<button type="button" class="small ghost danger" data-remove="${E(w.id)}">删除</button>`}
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>`;

    const pagerHtml = filtered.length > st.pageSize ? `
      <div class="pager">
        <span>共 ${filtered.length} 名数字员工 · 第 ${st.page} / ${totalPages} 页</span>
        <div class="pager-btns">
          <button type="button" class="small" data-page="${st.page - 1}" ${st.page <= 1 ? 'disabled' : ''}>上一页</button>
          <button type="button" class="small" data-page="${st.page + 1}" ${st.page >= totalPages ? 'disabled' : ''}>下一页</button>
        </div>
      </div>` : '';

    const slotHtml = ctx.renderSlot('page.worker-list#toolbar', { workers: filtered });

    mainEl.innerHTML = `
      <div class="pagehead">
        <div>
          <h2 style="margin:0;font-size:18px">数字员工工厂</h2>
          <div class="sub">集中编排、测试与发布面向各业务部门的数字员工</div>
        </div>
        <div class="rowops" data-slot-key="page.worker-list#toolbar">
          ${slotHtml}
          <button type="button" class="primary" data-act="new-worker">+ 新建数字员工</button>
        </div>
      </div>
      <div class="scroll">
        <div class="statgrid">
          <div class="stat"><div class="tiny">员工总数</div><div class="num">${allWorkers.length}</div></div>
          <div class="stat"><div class="tiny">已上线</div><div class="num" style="color:var(--green)">${liveCount}</div></div>
          <div class="stat"><div class="tiny">草稿</div><div class="num" style="color:var(--orange)">${draftCount}</div></div>
          <div class="stat"><div class="tiny">已下岗</div><div class="num" style="color:var(--muted)">${offCount}</div></div>
        </div>

        <div class="toolbar">
          <input id="wl-kw" placeholder="搜索员工名称、编号或职责" value="${E(st.kw)}" style="width:220px">
          <select id="wl-cat">${ui.selectOptions(resStore.categories, st.category, '全部分类')}</select>
          <select id="wl-org">${ui.selectOptions(resStore.orgs, st.org, '全部部门')}</select>
          <select id="wl-status">
            <option value="">全部状态</option>
            <option value="live" ${st.status === 'live' ? 'selected' : ''}>已上线</option>
            <option value="draft" ${st.status === 'draft' ? 'selected' : ''}>草稿</option>
            <option value="off" ${st.status === 'off' ? 'selected' : ''}>已下岗</option>
          </select>
          <button type="button" class="small" data-act="reset-filters">重置</button>
          <div class="toolbarspacer"></div>
          <div class="seg">
            <button type="button" class="small ${st.view === 'cards' ? 'active' : ''}" data-view="cards">卡片</button>
            <button type="button" class="small ${st.view === 'table' ? 'active' : ''}" data-view="table">列表</button>
          </div>
        </div>

        ${listBody}
        ${pagerHtml}
      </div>
    `;

    // Bind filters
    const kwEl = mainEl.querySelector('#wl-kw');
    if (kwEl) kwEl.oninput = (e) => { st.kw = e.target.value.trim(); st.page = 1; ctx.render(); };
    mainEl.querySelector('#wl-cat').onchange = (e) => { st.category = e.target.value; st.page = 1; ctx.render(); };
    mainEl.querySelector('#wl-org').onchange = (e) => { st.org = e.target.value; st.page = 1; ctx.render(); };
    mainEl.querySelector('#wl-status').onchange = (e) => { st.status = e.target.value; st.page = 1; ctx.render(); };

    mainEl.querySelectorAll('[data-act="reset-filters"]').forEach((b) => {
      b.onclick = () => {
        st.kw = ''; st.category = ''; st.org = ''; st.status = ''; st.page = 1;
        ctx.toast('已重置筛选条件');
        ctx.render();
      };
    });

    mainEl.querySelectorAll('[data-view]').forEach((b) => {
      b.onclick = () => {
        const next = b.getAttribute('data-view');
        if (st.view === next) ctx.toast(`当前已是${next === 'cards' ? '卡片' : '列表'}视图`);
        else { st.view = next; ctx.render(); }
      };
    });

    mainEl.querySelectorAll('[data-page]').forEach((b) => {
      b.onclick = () => {
        const p = Number(b.getAttribute('data-page'));
        if (p >= 1 && p <= totalPages) { st.page = p; ctx.render(); }
      };
    });

    mainEl.querySelectorAll('[data-act="new-worker"]').forEach((b) => {
      b.onclick = () => {
        workerStore.state.editingId = '__NEW__';
        workerStore.save();
        ctx.navigate('/fde/worker/edit');
      };
    });

    mainEl.querySelectorAll('[data-edit]').forEach((b) => {
      b.onclick = () => {
        workerStore.state.editingId = b.getAttribute('data-edit');
        workerStore.save();
        ctx.navigate('/fde/worker/edit');
      };
    });

    mainEl.querySelectorAll('[data-scope]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-scope');
        const w = allWorkers.find((x) => x.id === id);
        if (!w) return;
        const c = cfgOf(w);
        scopeComp.openScope(ctx, `配置使用范围 · ${c.name}`, c.open || [c.org], '保存范围', (orgs) => {
          if (w.published) w.published.open = orgs;
          if (w.draft) w.draft.open = orgs;
          w.updatedAt = '2026-12-14';
          workerStore.save();
          ctx.toast('使用范围已保存');
          ctx.render();
        });
      };
    });

    mainEl.querySelectorAll('[data-offline]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-offline');
        const w = allWorkers.find((x) => x.id === id);
        if (!w) return;
        const c = cfgOf(w);
        ctx.showModal(`
          <div class="mhead"><strong>确认下岗</strong><button type="button" class="small ghost" data-act="close-modal">✕</button></div>
          <div class="mbody"><p>确认下岗「${E(c.name)}」？下岗后将不再对外提供服务，历史配置会保留。</p></div>
          <div class="mfoot">
            <button type="button" data-act="close-modal">取消</button>
            <button type="button" class="primary" data-act="confirm-offline">确认下岗</button>
          </div>
        `);
        const modal = document.getElementById('modal');
        modal.querySelectorAll('[data-act="close-modal"]').forEach((x) => { x.onclick = () => ctx.closeModal(); });
        modal.querySelector('[data-act="confirm-offline"]').onclick = () => {
          w.status = 'off';
          w.updatedAt = '2026-12-14';
          workerStore.save();
          ctx.closeModal();
          ctx.toast(`「${c.name}」已下岗`);
          ctx.render();
        };
      };
    });

    mainEl.querySelectorAll('[data-reinstate]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-reinstate');
        const w = allWorkers.find((x) => x.id === id);
        if (!w) return;
        const c = cfgOf(w);
        w.status = 'live';
        w.updatedAt = '2026-12-14';
        workerStore.save();
        ctx.toast(`「${c.name}」已重新上岗`);
        ctx.render();
      };
    });

    mainEl.querySelectorAll('[data-remove]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-remove');
        const w = allWorkers.find((x) => x.id === id);
        if (!w) return;
        const c = cfgOf(w);
        ctx.showModal(`
          <div class="mhead"><strong>删除数字员工</strong><button type="button" class="small ghost" data-act="close-modal">✕</button></div>
          <div class="mbody"><p>确认删除草稿「${E(c.name)}」？删除后不可恢复。</p></div>
          <div class="mfoot">
            <button type="button" data-act="close-modal">取消</button>
            <button type="button" class="primary" data-act="confirm-remove">确认删除</button>
          </div>
        `);
        const modal = document.getElementById('modal');
        modal.querySelectorAll('[data-act="close-modal"]').forEach((x) => { x.onclick = () => ctx.closeModal(); });
        modal.querySelector('[data-act="confirm-remove"]').onclick = () => {
          workerStore.state.workers = allWorkers.filter((x) => x.id !== id);
          workerStore.save();
          ctx.closeModal();
          ctx.toast(`已删除「${c.name}」`);
          ctx.render();
        };
      };
    });
  },
});
