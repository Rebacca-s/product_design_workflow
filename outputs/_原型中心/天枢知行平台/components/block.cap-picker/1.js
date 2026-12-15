Proto.component('block.cap-picker', 1, {
  open(ctx, edit, onConfirm) {
    const E = ctx.E;
    const resStore = ctx.getStore('entity.resource').state;
    const workerStore = ctx.getStore('entity.worker').state;
    const ui = ctx.getComp('ui.common');
    const resources = resStore.resources;
    const resById = (id) => resources.find((r) => r.id === id);
    const stagesOf = (id) => resources.filter((r) => r.parent === id);
    const stageOwner = (sid) => workerStore.workers.find((w) => w.published && w.published.caps.some((c) => c.id === sid));

    let activeType = '智能体';
    let activeCat = '';
    let kw = '';
    const selected = new Set((edit.caps || []).map((c) => c.id));
    const expanded = new Set();

    function conflicts(a, b) {
      if (a === b) return false;
      const ra = resById(a);
      const rb = resById(b);
      return (ra && ra.parent === b) || (rb && rb.parent === a);
    }

    function renderModal() {
      const topList = resources.filter((r) => !r.parent && r.t === activeType);
      const cats = Array.from(new Set(topList.map((r) => r.category).filter(Boolean)));
      const filtered = topList.filter((r) => {
        if (activeCat && r.category !== activeCat) return false;
        if (kw && !r.n.includes(kw) && !r.d.includes(kw)) return false;
        return true;
      });

      const listHtml = filtered.length ? filtered.map((r) => {
        const isChecked = selected.has(r.id);
        const stg = stagesOf(r.id);
        const isExp = expanded.has(r.id);
        const stageHtml = stg.length && isExp ? `
          <div class="pickstages">
            ${stg.map((s) => {
              const sc = selected.has(s.id);
              const owner = stageOwner(s.id);
              return `<label class="pickstage ${sc ? 'chosenstage' : ''}">
                <input type="checkbox" data-pick-id="${E(s.id)}" ${sc ? 'checked' : ''}>
                <div class="grow">
                  <div style="font-weight:500">${E(s.n)} <span class="tiny">责任工序</span></div>
                  <div class="tiny">节点：${E((s.nodes || []).join(' → '))}</div>
                </div>
                ${owner ? `<span class="stageowner">已分配：${E(owner.published.name)}</span>` : '<span class="tiny">未分配</span>'}
              </label>`;
            }).join('')}
          </div>` : '';

        return `<div class="pickflow">
          <div class="pickitem ${isChecked ? 'chosen' : ''}">
            <input type="checkbox" data-pick-id="${E(r.id)}" ${isChecked ? 'checked' : ''}>
            <div class="grow">
              <div style="font-weight:550">${E(r.n)} ${ui.typeBadge(r.t)}</div>
              <div class="tiny">${E(r.d)}</div>
            </div>
            ${stg.length ? `<button type="button" class="small ghost" data-exp="${E(r.id)}">${isExp ? '收起工序' : `展开工序(${stg.length})`}</button>` : ''}
          </div>
          ${stageHtml}
        </div>`;
      }).join('') : '<div class="empty">当前筛选条件下暂无可选能力</div>';

      ctx.showModal(`
        <div class="mhead">
          <strong>装配能力资源</strong>
          <button type="button" class="small ghost" data-act="close-modal">✕</button>
        </div>
        <div class="mbody">
          <div class="tabs" style="margin-bottom:10px">
            ${resStore.types.map((t) => `<button type="button" class="${t === activeType ? 'active' : ''}" data-pick-type="${E(t)}">${E(t)}</button>`).join('')}
          </div>
          <div class="toolbar" style="margin-bottom:10px">
            <input id="pick-kw" placeholder="搜索能力名称或简介" value="${E(kw)}" style="width:240px">
            <div class="pickcats">
              <button type="button" class="pickchip ${!activeCat ? 'active' : ''}" data-pick-cat="">全部分类</button>
              ${cats.map((c) => `<button type="button" class="pickchip ${c === activeCat ? 'active' : ''}" data-pick-cat="${E(c)}">${E(c)}</button>`).join('')}
            </div>
          </div>
          <div class="picklist" style="max-height:360px;overflow:auto">${listHtml}</div>
        </div>
        <div class="mfoot">
          <span class="tiny grow">已选 ${selected.size} 项能力</span>
          <button type="button" data-act="close-modal">取消</button>
          <button type="button" class="primary" data-act="confirm-pick">确认装配</button>
        </div>
      `, true);

      const modal = document.getElementById('modal');
      modal.querySelectorAll('[data-act="close-modal"]').forEach((b) => { b.onclick = () => ctx.closeModal(); });
      modal.querySelectorAll('[data-pick-type]').forEach((b) => {
        b.onclick = () => { activeType = b.getAttribute('data-pick-type'); activeCat = ''; renderModal(); };
      });
      modal.querySelectorAll('[data-pick-cat]').forEach((b) => {
        b.onclick = () => { activeCat = b.getAttribute('data-pick-cat'); renderModal(); };
      });
      const kwInput = modal.querySelector('#pick-kw');
      if (kwInput) {
        kwInput.oninput = (e) => { kw = e.target.value.trim(); renderModal(); };
      }
      modal.querySelectorAll('[data-exp]').forEach((b) => {
        b.onclick = () => {
          const id = b.getAttribute('data-exp');
          if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
          renderModal();
        };
      });
      modal.querySelectorAll('[data-pick-id]').forEach((cb) => {
        cb.onchange = () => {
          const id = cb.getAttribute('data-pick-id');
          if (cb.checked) {
            for (const ex of Array.from(selected)) {
              if (conflicts(id, ex)) selected.delete(ex);
            }
            selected.add(id);
          } else {
            selected.delete(id);
          }
          renderModal();
        };
      });
      modal.querySelector('[data-act="confirm-pick"]').onclick = () => {
        const existingMap = Object.fromEntries((edit.caps || []).map((c) => [c.id, c]));
        const nextCaps = Array.from(selected).map((id) => {
          if (existingMap[id]) return existingMap[id];
          const r = resById(id);
          return { id, show: !r.parent && r.t !== '技能', name: r.n, desc: r.d };
        });
        ctx.closeModal();
        onConfirm(nextCaps);
      };
    }

    renderModal();
  },
});
