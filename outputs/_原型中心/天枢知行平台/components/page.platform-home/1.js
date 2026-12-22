Proto.component('page.platform-home', 1, {
  render(mainEl, ctx) {
    const E = ctx.E;
    const platform = ctx.platform;
    const navMap = ctx.effective.nav || {};
    const enabledItems = Object.entries(navMap)
      .filter(([, v]) => v && v.enabled && v.route)
      .map(([name, v]) => ({ name, route: v.route }));

    if (enabledItems.length) {
      mainEl.innerHTML = `
        <div class="platform-canvas">
          <div style="text-align:center;max-width:460px;padding:32px">
            <div class="logo" style="width:52px;height:52px;font-size:18px;margin:0 auto 14px">天枢</div>
            <h2 style="margin:0 0 8px;font-size:20px">${E(platform.title || '天枢知行平台')}</h2>
            <p class="sub" style="margin:0 0 18px">请从左侧导航选择功能模块开始工作</p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
              ${enabledItems.map((it) => `<button type="button" class="primary" data-go-route="${E(it.route)}">进入${E(it.name)}</button>`).join('')}
            </div>
          </div>
        </div>
      `;
      mainEl.querySelectorAll('[data-go-route]').forEach((btn) => {
        btn.onclick = () => ctx.navigate(btn.getAttribute('data-go-route'));
      });
      return;
    }

    mainEl.innerHTML = `
      <div class="platform-canvas">
        <div style="text-align:center;max-width:420px;padding:32px">
          <div class="logo" style="width:52px;height:52px;font-size:18px;margin:0 auto 14px">天枢</div>
          <h2 style="margin:0 0 6px;font-size:20px">${E(platform.title || '天枢知行平台')}</h2>
        </div>
      </div>
    `;
  },
});
