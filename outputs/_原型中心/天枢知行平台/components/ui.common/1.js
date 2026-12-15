Proto.component('ui.common', 1, {
  selectOptions(list, cur, placeholder) {
    const E = Proto.escapeHtml;
    const head = placeholder ? `<option value="">${E(placeholder)}</option>` : '';
    return head + list.map((x) => `<option value="${E(x)}" ${x === cur ? 'selected' : ''}>${E(x)}</option>`).join('');
  },

  workerIcon(cfg, size = 38) {
    const E = Proto.escapeHtml;
    if (cfg && cfg.avatar) {
      return `<span class="workerico" style="width:${size}px;height:${size}px;background:#eef5fc"><img src="${E(cfg.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:10px"></span>`;
    }
    const ch = (cfg && cfg.name ? cfg.name[0] : '员');
    const bg = (cfg && cfg.color) || '#348dea';
    return `<span class="workerico" style="width:${size}px;height:${size}px;background:${E(bg)}">${E(ch)}</span>`;
  },

  statusLabel(status) {
    return { live: '已上线', draft: '草稿', off: '已下岗' }[status] || status;
  },

  statusBadge(status) {
    const label = this.statusLabel(status);
    return `<span class="badge ${status}">${Proto.escapeHtml(label)}</span>`;
  },

  typeBadge(t) {
    const cls = { 智能体: 'agent', 工作流: 'workflow', 技能: 'skill', 本体服务: 'ontology' }[t] || 'agent';
    return `<span class="typebadge ${cls}">${Proto.escapeHtml(t)}</span>`;
  },
});
