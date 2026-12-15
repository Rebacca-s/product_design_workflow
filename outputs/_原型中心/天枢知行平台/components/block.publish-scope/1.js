Proto.component('block.publish-scope', 1, {
  openScope(ctx, title, initialOrgs, confirmLabel, onConfirm) {
    const E = ctx.E;
    const resStore = ctx.getStore('entity.resource').state;
    const chosen = new Set(initialOrgs || []);

    function renderModal() {
      ctx.showModal(`
        <div class="mhead">
          <strong>${E(title)}</strong>
          <button type="button" class="small ghost" data-act="close-modal">✕</button>
        </div>
        <div class="mbody">
          <div class="sub" style="margin-bottom:10px">选择可使用该数字员工的业务部门（至少选择 1 个部门）</div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${resStore.orgs.map((org) => `
              <label class="orgitem">
                <input type="checkbox" data-org="${E(org)}" ${chosen.has(org) ? 'checked' : ''}>
                <span class="grow">${E(org)}</span>
                <span class="tiny">${chosen.has(org) ? '已授权' : ''}</span>
              </label>
            `).join('')}
          </div>
        </div>
        <div class="mfoot">
          <span class="tiny grow">已选择 ${chosen.size} 个部门</span>
          <button type="button" data-act="close-modal">取消</button>
          <button type="button" class="primary" data-act="confirm-scope" ${chosen.size ? '' : 'disabled'}>${E(confirmLabel)}</button>
        </div>
      `);

      const modal = document.getElementById('modal');
      modal.querySelectorAll('[data-act="close-modal"]').forEach((b) => { b.onclick = () => ctx.closeModal(); });
      modal.querySelectorAll('[data-org]').forEach((cb) => {
        cb.onchange = () => {
          const org = cb.getAttribute('data-org');
          if (cb.checked) chosen.add(org); else chosen.delete(org);
          renderModal();
        };
      });
      modal.querySelector('[data-act="confirm-scope"]').onclick = () => {
        if (!chosen.size) return;
        ctx.closeModal();
        onConfirm(Array.from(chosen));
      };
    }

    renderModal();
  },
});
