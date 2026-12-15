Proto.component('page.worker-editor', 1, {
  draftState: {
    loadedFor: null,
    edit: null,
    capTab: '全部',
    chat: [],
    attachments: [],
    draftPrompt: '',
  },

  initDraft(ctx) {
    const workerStore = ctx.getStore('entity.worker').state;
    const resStore = ctx.getStore('entity.resource').state;
    const editingId = workerStore.editingId || (workerStore.workers[0] ? workerStore.workers[0].id : '__NEW__');
    const key = `${ctx.scenario}::${editingId}`;
    if (this.draftState.loadedFor === key && this.draftState.edit) return editingId;

    this.draftState.loadedFor = key;
    this.draftState.chat = [];
    this.draftState.attachments = [];
    this.draftState.draftPrompt = '';
    this.draftState.capTab = '全部';

    if (editingId === '__NEW__') {
      this.draftState.edit = {
        name: '',
        category: resStore.categories[0],
        org: resStore.orgs[0],
        space: '设备空间',
        duty: '',
        caps: [],
        avatar: '',
        color: resStore.colors[0],
        tested: false,
        open: [resStore.orgs[0]],
      };
    } else {
      const w = workerStore.workers.find((x) => x.id === editingId);
      const src = w ? (w.draft || w.published) : null;
      this.draftState.edit = src ? ctx.clone(src) : {
        name: '',
        category: resStore.categories[0],
        org: resStore.orgs[0],
        space: '设备空间',
        duty: '',
        caps: [],
        avatar: '',
        color: resStore.colors[0],
        tested: false,
        open: [resStore.orgs[0]],
      };
    }
    return editingId;
  },

  render(mainEl, ctx) {
    const E = ctx.E;
    const workerStore = ctx.getStore('entity.worker');
    const resStore = ctx.getStore('entity.resource').state;
    const ui = ctx.getComp('ui.common');
    const picker = ctx.getComp('block.cap-picker');
    const testChat = ctx.getComp('block.test-chat');
    const scopeComp = ctx.getComp('block.publish-scope');

    const editingId = this.initDraft(ctx);
    const isNew = editingId === '__NEW__';
    const existing = isNew ? null : workerStore.state.workers.find((x) => x.id === editingId);
    const edit = this.draftState.edit;
    const resById = (id) => resStore.resources.find((r) => r.id === id);

    const tabs = ['全部'].concat(resStore.types);
    const visibleCaps = (edit.caps || []).filter((c) => {
      const r = resById(c.id);
      if (!r) return false;
      return this.draftState.capTab === '全部' || r.t === this.draftState.capTab;
    });

    mainEl.innerHTML = `
      <div class="edhead">
        <div class="row">
          <button type="button" class="small" data-act="back-list">← 返回列表</button>
          <span class="edtitle">${isNew ? '新建数字员工' : E(edit.name || '编辑数字员工')}</span>
          ${existing ? ui.statusBadge(existing.status) : '<span class="badge draft">未保存</span>'}
        </div>
        <div class="edactions">
          <button type="button" data-act="save-draft">保存草稿</button>
          <button type="button" class="primary" data-act="open-publish">发布上线</button>
        </div>
      </div>
      <div class="edbody">
        <div class="editcol">
          <div class="section">
            <div class="secthead"><strong>基本信息</strong></div>
            <div class="fields">
              <div class="field">
                <label class="lbl"><span class="req">*</span>员工名称</label>
                <input id="ed-name" placeholder="例如：合规合同审核专员" value="${E(edit.name)}">
              </div>
              <div class="field">
                <label class="lbl"><span class="req">*</span>业务分类</label>
                <select id="ed-cat">${ui.selectOptions(resStore.categories, edit.category)}</select>
              </div>
              <div class="field">
                <label class="lbl"><span class="req">*</span>归属部门</label>
                <select id="ed-org">${ui.selectOptions(resStore.orgs, edit.org)}</select>
              </div>
              <div class="field">
                <label class="lbl">形象标识色</label>
                <div class="rowops">
                  ${resStore.colors.map((col) => `
                    <button type="button" class="small" data-pick-color="${E(col)}" style="width:28px;height:28px;padding:0;border-radius:8px;background:${E(col)};border:${edit.color === col ? '2px solid #0f172a' : '1px solid transparent'}">&nbsp;</button>
                  `).join('')}
                </div>
              </div>
            </div>
            <div class="field" style="margin-top:10px">
              <div class="secthead" style="margin-bottom:4px">
                <label class="lbl"><span class="req">*</span>岗位职责</label>
                <button type="button" class="small ghost" data-act="gen-duty">✦ AI 生成职责</button>
              </div>
              <textarea id="ed-duty" rows="3" placeholder="描述该数字员工的职责范围、可处理任务与边界">${E(edit.duty)}</textarea>
            </div>
          </div>

          <div class="section">
            <div class="secthead">
              <strong>能力装配（${(edit.caps || []).length}）</strong>
              <button type="button" class="small primary" data-act="open-picker">+ 添加能力</button>
            </div>
            <div class="tabs" style="margin-bottom:10px">
              ${tabs.map((t) => `<button type="button" class="${t === this.draftState.capTab ? 'active' : ''}" data-cap-tab="${E(t)}">${E(t)}</button>`).join('')}
            </div>
            ${visibleCaps.length ? visibleCaps.map((c) => {
              const r = resById(c.id);
              return `<div class="caprow">
                <div class="grow">
                  <div class="capname">${E(c.name)} ${ui.typeBadge(r.t)}</div>
                  <div class="capdesc">${E(c.desc)}</div>
                </div>
                <label class="row" style="font-size:12px;gap:5px">
                  <input type="checkbox" data-toggle-show="${E(c.id)}" ${c.show ? 'checked' : ''} ${r.parent || r.t === '技能' ? 'disabled' : ''}>
                  <span>对外服务</span>
                </label>
                <button type="button" class="small ghost danger" data-del-cap="${E(c.id)}">移除</button>
              </div>`;
            }).join('') : '<div class="empty">尚未装配能力，点击右上角「+ 添加能力」选择智能体、工作流、技能或本体服务</div>'}
          </div>
        </div>
        <div class="testpanel" id="test-chat-mount"></div>
      </div>
    `;

    // Mount test chat panel
    testChat.render(
      mainEl.querySelector('#test-chat-mount'),
      ctx,
      edit,
      this.draftState,
      () => {
        edit.tested = true;
        ctx.render();
      }
    );

    // Bind form inputs
    mainEl.querySelector('#ed-name').oninput = (e) => { edit.name = e.target.value; };
    mainEl.querySelector('#ed-cat').onchange = (e) => { edit.category = e.target.value; };
    mainEl.querySelector('#ed-org').onchange = (e) => { edit.org = e.target.value; edit.open = [e.target.value]; };
    mainEl.querySelector('#ed-duty').oninput = (e) => { edit.duty = e.target.value; };

    mainEl.querySelectorAll('[data-pick-color]').forEach((b) => {
      b.onclick = () => { edit.color = b.getAttribute('data-pick-color'); ctx.render(); };
    });

    mainEl.querySelector('[data-act="gen-duty"]').onclick = () => {
      const capNames = (edit.caps || []).map((c) => c.name).slice(0, 3).join('、');
      edit.duty = `面向${edit.org}提供${edit.category}领域的专业支持${capNames ? `，涵盖${capNames}等任务` : ''}，辅助业务人员提升处理效率并遵循企业内控要求。`;
      ctx.toast('已生成岗位职责');
      ctx.render();
    };

    mainEl.querySelector('[data-act="open-picker"]').onclick = () => {
      picker.open(ctx, edit, (nextCaps) => {
        edit.caps = nextCaps;
        edit.tested = false;
        ctx.toast(`已装配 ${nextCaps.length} 项能力`);
        ctx.render();
      });
    };

    mainEl.querySelectorAll('[data-cap-tab]').forEach((b) => {
      b.onclick = () => {
        const next = b.getAttribute('data-cap-tab');
        if (this.draftState.capTab === next) ctx.toast(`当前已筛选「${next}」`);
        else { this.draftState.capTab = next; ctx.render(); }
      };
    });

    mainEl.querySelectorAll('[data-toggle-show]').forEach((cb) => {
      cb.onchange = () => {
        const cap = edit.caps.find((x) => x.id === cb.getAttribute('data-toggle-show'));
        if (cap) cap.show = cb.checked;
      };
    });

    mainEl.querySelectorAll('[data-del-cap]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-del-cap');
        edit.caps = edit.caps.filter((x) => x.id !== id);
        ctx.toast('已移除能力');
        ctx.render();
      };
    });

    mainEl.querySelector('[data-act="back-list"]').onclick = () => {
      this.draftState.loadedFor = null;
      ctx.navigate('/fde/worker');
    };

    const ensureRecord = (status) => {
      const list = workerStore.state.workers;
      if (isNew) {
        const nextNum = list.reduce((m, w) => Math.max(m, parseInt(w.id.replace(/\D/g, ''), 10) || 0), 0) + 1;
        const newId = `DE-${String(nextNum).padStart(3, '0')}`;
        const rec = {
          id: newId,
          status,
          updatedAt: '2026-12-14',
          createdAt: '2026-12-14',
          publishCount: status === 'live' ? 1 : 0,
          ownerName: '王工',
          published: status === 'live' ? ctx.clone(edit) : null,
          draft: status === 'live' ? null : ctx.clone(edit),
        };
        list.unshift(rec);
        workerStore.state.editingId = newId;
        this.draftState.loadedFor = null;
      } else if (existing) {
        existing.status = status;
        existing.updatedAt = '2026-12-14';
        if (status === 'live') {
          existing.published = ctx.clone(edit);
          existing.draft = null;
          existing.publishCount = (existing.publishCount || 0) + 1;
        } else {
          existing.draft = ctx.clone(edit);
        }
        this.draftState.loadedFor = null;
      }
      workerStore.save();
    };

    mainEl.querySelector('[data-act="save-draft"]').onclick = () => {
      if (!edit.name.trim()) { ctx.toast('请先填写员工名称'); return; }
      ensureRecord(existing && existing.status === 'live' ? 'live' : 'draft');
      ctx.toast('草稿已保存');
      ctx.navigate('/fde/worker');
    };

    mainEl.querySelector('[data-act="open-publish"]').onclick = () => {
      if (!edit.name.trim() || !edit.duty.trim()) {
        ctx.toast('请完整填写员工名称和岗位职责');
        return;
      }
      if (!edit.tested) {
        ctx.toast('请先在右侧完成一次对话测试');
        return;
      }
      scopeComp.openScope(ctx, `发布上线 · ${edit.name}`, edit.open || [edit.org], '确认发布', (orgs) => {
        edit.open = orgs;
        ensureRecord('live');
        ctx.toast('发布完成');
        ctx.navigate('/fde/worker');
      });
    };
  },
});
