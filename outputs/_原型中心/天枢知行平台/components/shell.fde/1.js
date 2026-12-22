Proto.component('shell.fde', 1, {
  state: {
    space: '全部空间',
    spaceOpen: false,
    msgOpen: false,
  },

  render(rootEl, ctx, pageComp, routeDef) {
    const E = ctx.E;
    const platform = ctx.platform;
    const roleObj = (platform.roles || []).find((r) => r.id === ctx.role) || (platform.roles || [])[0] || { name: '企业管理员', userName: '王工', avatar: '王' };
    const navMap = ctx.effective.nav || {};
    const activeRoute = routeDef ? routeDef.path : ctx.route;
    const st = this.state;

    const navHtml = (platform.navGroups || []).map(([group, items]) => {
      const btns = items.map((name) => {
        const entry = navMap[name];
        const enabled = Boolean(entry && entry.enabled && entry.route);
        const isActive = enabled && (activeRoute === entry.route || activeRoute.startsWith(entry.route + '/'));
        if (!enabled) {
          return `<button class="nav" type="button" disabled aria-disabled="true">
            <span class="navico">${E(name[0])}</span>
            <span>${E(name)}</span>
            <span class="arr">›</span>
          </button>`;
        }
        return `<button class="nav ${isActive ? 'active' : ''}" type="button" data-nav-route="${E(entry.route)}">
          <span class="navico">${E(name[0])}</span>
          <span>${E(name)}</span>
          <span class="arr">›</span>
        </button>`;
      }).join('');
      return `<div class="navlabel">${E(group)}</div>${btns}`;
    }).join('');

    const spacePop = st.spaceOpen ? `
      <div class="popover" id="space-popover">
        ${(platform.spaces || ['全部空间']).map((sp) => `
          <button type="button" class="pop-item ${sp === st.space ? 'active' : ''}" data-pick-space="${E(sp)}">
            <span>${E(sp)}</span>
            <span>${sp === st.space ? '✓' : ''}</span>
          </button>
        `).join('')}
      </div>` : '';

    const msgPop = st.msgOpen ? `
      <div class="popover" id="msg-popover">
        <div style="font-weight:600;padding:4px 8px 8px;border-bottom:1px solid var(--line);margin-bottom:6px">消息通知</div>
        <div class="pop-item"><span>合同审查专员已完成最新能力发布</span><span class="tiny">10分钟前</span></div>
        <div class="pop-item"><span>采购管理专员使用范围已更新</span><span class="tiny">昨天</span></div>
        <div style="padding-top:6px;text-align:right">
          <button type="button" class="small ghost" data-act="close-msg">全部已读</button>
        </div>
      </div>` : '';

    const changedShell = ctx.isChanged('shell.fde') ? ' data-proto-changed="true"' : '';
    const changedPage = routeDef && ctx.isChanged(routeDef.comp) ? ' data-proto-changed="true"' : '';

    rootEl.innerHTML = `
      <div class="layout"${changedShell}>
        <header class="top">
          <div class="brand">
            <span class="logo">天枢</span>
            <span>${E(platform.title || '天枢知行平台')}</span>
          </div>
          <div class="topright">
            <button type="button" class="small" data-act="toggle-space">▣ ${E(st.space)}　⌄</button>
            <button type="button" class="small" data-act="toggle-msg" title="消息中心">🔔</button>
            <span class="avatar">${E(roleObj.avatar || '王')}</span>
            <div>
              ${E(roleObj.userName || '王工')}
              <div class="tiny">${E(roleObj.name || '企业管理员')}</div>
            </div>
          </div>
          ${spacePop}
          ${msgPop}
        </header>
        <aside class="sidebar" id="nav">${navHtml}</aside>
        <main class="main" id="main"${changedPage}></main>
      </div>
    `;

    // Bind top bar controls
    const spaceBtn = rootEl.querySelector('[data-act="toggle-space"]');
    if (spaceBtn) {
      spaceBtn.onclick = () => {
        st.spaceOpen = !st.spaceOpen;
        st.msgOpen = false;
        ctx.render();
      };
    }
    const msgBtn = rootEl.querySelector('[data-act="toggle-msg"]');
    if (msgBtn) {
      msgBtn.onclick = () => {
        st.msgOpen = !st.msgOpen;
        st.spaceOpen = false;
        ctx.render();
      };
    }
    const closeMsg = rootEl.querySelector('[data-act="close-msg"]');
    if (closeMsg) {
      closeMsg.onclick = () => {
        st.msgOpen = false;
        ctx.toast('已全部标记为已读');
        ctx.render();
      };
    }
    rootEl.querySelectorAll('[data-pick-space]').forEach((btn) => {
      btn.onclick = () => {
        st.space = btn.getAttribute('data-pick-space');
        st.spaceOpen = false;
        ctx.toast(`已切换至「${st.space}」`);
        ctx.render();
      };
    });

    // Bind nav items
    rootEl.querySelectorAll('[data-nav-route]').forEach((btn) => {
      btn.onclick = () => {
        st.spaceOpen = false;
        st.msgOpen = false;
        ctx.navigate(btn.getAttribute('data-nav-route'));
      };
    });

    // Render active page inside main
    const mainEl = rootEl.querySelector('#main');
    if (pageComp && typeof pageComp.render === 'function') {
      pageComp.render(mainEl, Object.assign({}, ctx, { currentSpace: st.space }));
    }
  },
});
