Proto.component('block.test-chat', 1, {
  render(container, ctx, edit, stateObj, onTested) {
    const E = ctx.E;
    const resStore = ctx.getStore('entity.resource').state;
    const resById = (id) => resStore.resources.find((r) => r.id === id);
    const ui = ctx.getComp('ui.common');
    const chat = stateObj.chat;
    const attachments = stateObj.attachments;

    const quickPrompts = [
      '介绍一下你能做什么',
      '帮我审查这份采购合同的付款与违约条款',
      '查看本月采购到货进度与逾期统计',
    ];

    const msgsHtml = chat.length
      ? chat.map((m) => `
          <div class="message ${m.role === 'user' ? 'user' : ''}">
            <div class="bubble">
              <div>${E(m.text)}</div>
              ${m.files && m.files.length ? `<div class="tiny" style="margin-top:6px">附件：${E(m.files.join('、'))}</div>` : ''}
              ${m.cap && resById(m.cap) ? `<button type="button" class="small" style="margin-top:9px" data-preview-cap="${E(m.cap)}">${resById(m.cap).out === '智能驾驶舱' ? '打开驾驶舱' : '查看成果报告'}</button>` : ''}
            </div>
          </div>`).join('')
      : `<div class="chatwelcome">
          <div style="display:flex;justify-content:center">${ui.workerIcon(edit, 44)}</div>
          <h4 style="margin:10px 0 4px">${E(edit.name || '新数字员工')}</h4>
          <p class="sub" style="margin:0 0 12px">${E(edit.duty || '填写岗位职责并装配能力后，可在此直接发起对话验证')}</p>
          <div class="prompts">
            ${quickPrompts.map((p) => `<button type="button" class="small" data-quick-prompt="${E(p)}">${E(p)}</button>`).join('')}
          </div>
        </div>`;

    container.innerHTML = `
      <div class="testhead">
        <strong>对话测试</strong>
        <div class="rowops">
          <span class="badge ${edit.tested ? 'live' : 'draft'}">${edit.tested ? '已通过测试' : '待测试'}</span>
          <button type="button" class="small ghost" data-act="clear-chat">清空记录</button>
        </div>
      </div>
      <div class="chatbox">${msgsHtml}</div>
      <div class="chatinput">
        ${attachments.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
          ${attachments.map((f, i) => `<span class="badge draft">${E(f)} <button type="button" class="small ghost" style="padding:0 3px" data-rm-file="${i}">✕</button></span>`).join('')}
        </div>` : ''}
        <div class="row">
          <button type="button" class="small" data-act="add-file" title="添加业务附件">📎 附件</button>
          <input id="test-prompt-input" class="grow" placeholder="输入测试指令，验证能力匹配与输出结果" value="${E(stateObj.draftPrompt || '')}">
          <button type="button" class="primary small" data-act="send-test">发送</button>
        </div>
      </div>
    `;

    const inputEl = container.querySelector('#test-prompt-input');
    if (inputEl) {
      inputEl.oninput = (e) => { stateObj.draftPrompt = e.target.value; };
      inputEl.onkeydown = (e) => { if (e.key === 'Enter') sendMsg(); };
    }

    function sendMsg(overrideText) {
      const p = (overrideText !== undefined ? overrideText : (stateObj.draftPrompt || '')).trim();
      if (!p) { ctx.toast('请输入测试内容'); return; }
      const cs = (edit.caps || []).map((c) => resById(c.id)).filter(Boolean);
      const hit = cs.find((r) => !r.parent && (p.includes(r.n.slice(0, 2)) || (r.out === '智能驾驶舱' && /看板|进度/.test(p)) || (r.t === '工作流' && /审查|合同/.test(p)))) || cs.find((r) => !r.parent);
      const stageHit = cs.find((r) => r.parent && p.includes(r.n.slice(0, 2)));

      let reply = '';
      if (stageHit && !hit) {
        reply = `已识别到责任工序「${stageHit.n}」，该工序随「${resById(stageHit.parent).n}」完整流程触发执行。`;
      } else if (/介绍|哪些|能做什么/.test(p)) {
        const exposed = (edit.caps || []).filter((c) => c.show).map((c) => c.name);
        reply = cs.length
          ? `我当前已装配 ${cs.length} 项能力，对外提供：${exposed.length ? exposed.join('、') : '内部协同能力'}。`
          : '当前尚未装配任何能力，请在左侧装配能力后再进行业务指令验证。';
      } else if (hit) {
        if (hit.out === '智能驾驶舱') {
          reply = `已匹配「${hit.n}」，本月累计合同履约率 94.2%，逾期预警 3 笔，可点击下方按钮打开完整看板。`;
        } else if (hit.out === '智能报表') {
          reply = `已调用「${hit.n}」完成统计汇总：本期在执行合同 48 份，入库完成率 91.6%，可点击下方按钮查看明细报告。`;
        } else {
          reply = `已调度「${hit.n}」完成分析：发现付款节点与验收条件存在 2 处需人工复核的风险条款，已生成审查清单。`;
        }
      } else {
        reply = '已接收指令，请先在左侧为该数字员工装配至少一项业务能力。';
      }

      chat.push({ role: 'user', text: p, files: attachments.slice() });
      chat.push({ role: 'bot', text: reply, cap: hit ? hit.id : null });
      stateObj.draftPrompt = '';
      stateObj.attachments = [];
      onTested();
    }

    container.querySelectorAll('[data-quick-prompt]').forEach((b) => {
      b.onclick = () => sendMsg(b.getAttribute('data-quick-prompt'));
    });
    container.querySelector('[data-act="send-test"]').onclick = () => sendMsg();
    container.querySelector('[data-act="clear-chat"]').onclick = () => {
      stateObj.chat = [];
      ctx.render();
    };
    container.querySelector('[data-act="add-file"]').onclick = () => {
      const sampleFiles = ['2026年度主变压器设备采购合同.pdf', '供应商履约月度对账单.xlsx', '工程项目阶段验收纪要.docx'];
      const next = sampleFiles[stateObj.attachments.length % sampleFiles.length];
      if (!stateObj.attachments.includes(next)) stateObj.attachments.push(next);
      ctx.toast(`已添加附件「${next}」`);
      ctx.render();
    };
    container.querySelectorAll('[data-rm-file]').forEach((b) => {
      b.onclick = () => {
        stateObj.attachments.splice(Number(b.getAttribute('data-rm-file')), 1);
        ctx.render();
      };
    });
    container.querySelectorAll('[data-preview-cap]').forEach((b) => {
      b.onclick = () => {
        const r = resById(b.getAttribute('data-preview-cap'));
        if (!r) return;
        const body = r.out === '智能驾驶舱'
          ? `<div style="background:#0f2540;color:#fff;border-radius:10px;padding:16px;margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;margin-bottom:12px"><strong>${E(r.n)}</strong><span class="tiny" style="color:#9ec5f0">截至 2026-12-14</span></div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px">
                <div style="background:#183558;padding:10px;border-radius:8px"><div class="tiny" style="color:#9ec5f0">履约完成率</div><div style="font-size:20px;font-weight:700">94.2%</div></div>
                <div style="background:#183558;padding:10px;border-radius:8px"><div class="tiny" style="color:#9ec5f0">在途批次</div><div style="font-size:20px;font-weight:700">27 批</div></div>
                <div style="background:#183558;padding:10px;border-radius:8px"><div class="tiny" style="color:#9ec5f0">逾期预警</div><div style="font-size:20px;font-weight:700;color:#fbbf24">3 笔</div></div>
              </div>
              <svg viewBox="0 0 460 88" style="width:100%;height:88px"><path d="M12 72L96 54L180 60L264 34L350 42L444 16" fill="none" stroke="#5ea8ff" stroke-width="3"/></svg>
            </div>`
          : `<div class="previewcard">
              <h3 style="margin:0 0 6px">${E(r.n)}</h3>
              <p class="sub" style="margin:0 0 12px">${E(r.d)}</p>
              <table class="table">
                <thead><tr><th>核查项</th><th>状态</th><th>结论摘要</th></tr></thead>
                <tbody>
                  <tr><td>付款节点与验收条款</td><td><span class="badge draft">需复核</span></td><td>第 6.2 条预付款比例高于年度模板上限 5%</td></tr>
                  <tr><td>违约金与解除条件</td><td><span class="badge live">合规</span></td><td>违约责任上限与采购管理制度第 14 条一致</td></tr>
                  <tr><td>质保期与售后服务</td><td><span class="badge live">合规</span></td><td>24 个月质保期及 48 小时现场响应均已写明</td></tr>
                </tbody>
              </table>
            </div>`;
        ctx.showModal(`
          <div class="mhead"><strong>${E(r.n)}</strong><button type="button" class="small ghost" data-act="close-modal">✕</button></div>
          <div class="mbody">${body}</div>
          <div class="mfoot"><button type="button" class="primary" data-act="close-modal">关闭</button></div>
        `, true);
        document.getElementById('modal').querySelectorAll('[data-act="close-modal"]').forEach((x) => { x.onclick = () => ctx.closeModal(); });
      };
    });
  },
});
