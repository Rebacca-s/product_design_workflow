Proto.data('entity.worker', 1, {
  entity: '数字员工',

  inspect(state) {
    return {
      items: (state && state.workers) || [],
      stateKey: 'status',
      stateLabels: { live: '已上线', draft: '草稿', off: '已下岗' },
      dateKey: 'updatedAt',
    };
  },

  build(scenario, kit) {
    const spaceFor = (org) => ({
      供应链管理部: '供应链空间',
      财务管理部: '财务空间',
      工程建设部: '基建空间',
      人力资源部: '人资空间',
      综合管理部: '综合办公空间',
    }[org] || '设备空间');

    const colors = ['#348dea', '#9467e8', '#35bca1', '#fa9d50', '#537fdf'];
    const resDef = Proto.getData('entity.resource', 1);
    const resState = resDef ? resDef.build() : { resources: [], stageDefs: [] };
    const resMap = Object.fromEntries(resState.resources.map((r) => [r.id, r]));
    const newCap = (id) => {
      const r = resMap[id] || { n: id, d: '', t: '智能体' };
      return { id, show: !r.parent && r.t !== '技能', name: r.n, desc: r.d };
    };

    const baseSeeds = [
      ['DE-001', '合同审查专员', '合同类', '法律合规部', '负责合同合规审查、条款比对、风险识别和业务咨询，不代替人工完成最终审批。', ['a1', 'a2', 'w1', 'w2', 's1', 's3', 'o1'], 'live', 3],
      ['DE-002', '采购管理专员', '供应链管理', '供应链管理部', '负责采购程序审查、采购计划分析及业务咨询。', ['a5', 'w9', 's6', 'o4', 'o7'], 'live', 7],
      ['DE-003', '财务管理专员', '经营管理', '财务管理部', '负责预算分析、费用报销审核及财务制度咨询。', ['w7', 's5'], 'live', 12],
      ['DE-004', '供应链管理专员', '供应链管理', '供应链管理部', '负责采购履约、供应商供货、库存监测及供应链风险分析。', ['a5', 's6', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8', 'o9'], 'live', 15],
      ['DE-005', '综合材料专员', '综合办公', '综合管理部', '负责综合周月报、工作总结及材料生成。', ['w4', 's4'], 'draft', 20],
      ['DE-006', '项目管理专员', '工程建设', '工程建设部', '负责工程项目进度分析与建设风险评估。', ['w8', 's5'], 'live', 28],
      ['DE-007', '法律咨询专员', '文书咨询类', '法律合规部', '负责法律咨询、法规解读及制度检索。', ['a2', 'a4', 's3'], 'live', 36],
      ['DE-008', '经营分析专员', '经营管理', '经营管理部', '负责经营指标分析与异常研判。', ['a6', 'o1'], 'off', 45],
      ['DE-009', '授权审核专员', '法律审核类', '法律合规部', '负责法人代表授权材料审核。', ['w5', 's1'], 'draft', 52],
      ['DE-010', '案件研究专员', '案件诉讼类', '法律合规部', '负责类案检索及裁判要点研究。', ['a7', 's3'], 'live', 64],
    ];

    if (scenario === 'empty') {
      return { workers: [], editingId: null, editingPreview: false };
    }

    const mkWorker = ([id, name, category, org, duty, caps, status, daysAgo], i) => {
      const cfg = {
        name,
        category,
        org,
        space: spaceFor(org),
        duty,
        caps: caps.map(newCap),
        avatar: '',
        color: colors[i % colors.length],
        tested: status !== 'draft',
        open: [org],
      };
      // Attach stage defs where this worker is owner
      for (const [sid, parent, , , owner] of resState.stageDefs) {
        if (owner === id) {
          cfg.caps = cfg.caps.filter((x) => x.id !== parent);
          if (!cfg.caps.some((x) => x.id === sid)) cfg.caps.push(newCap(sid));
        }
      }
      return {
        id,
        status,
        updatedAt: kit.dateDaysAgo(daysAgo),
        createdAt: kit.dateDaysAgo(daysAgo + 30),
        publishCount: status === 'draft' ? 0 : kit.int(1, 8),
        ownerName: kit.person(),
        published: status === 'draft' ? null : Proto.clone(cfg),
        draft: status === 'draft' ? cfg : null,
      };
    };

    const list = baseSeeds.map(mkWorker);

    if (scenario === 'longterm') {
      const extraTemplates = [
        ['招标文件核验专员', '供应链管理', '供应链管理部', '负责招标文件合规校核、资质条款核对与历史标段异常项比对。', ['a5', 'w9', 's6']],
        ['设备巡检分析专员', '工程建设', '设备管理部', '负责变电与配网主设备巡检记录归集、缺陷分级与周期趋势预警。', ['a6', 's5', 'o7']],
        ['差旅报销初审专员', '经营管理', '财务管理部', '负责差旅票据ocr核验、超标提醒与预算归口核查。', ['w7', 's2', 's5']],
        ['薪酬制度答疑专员', '综合办公', '人力资源部', '面向部门经理与员工解答考勤、年假、绩效考核及晋升制度问题。', ['a2', 's3']],
        ['基建投资估算专员', '工程建设', '工程建设部', '负责工程可研投资估算复核、概预算偏差对比与造价指标分析。', ['w8', 'o4']],
        ['供应商履约评估专员', '供应链管理', '供应链管理部', '按季度综合评估供应商交货准时率、质检合格率与售后响应指标。', ['o2', 'o9', 's6']],
        ['合同归档稽核专员', '合同类', '法律合规部', '核对签署版合同与审批终稿一致性，自动识别缺失附件与盖章遗漏。', ['w2', 's1', 's2']],
        ['呆滞物资盘活专员', '供应链管理', '供应链管理部', '识别超期未领用库存物资，结合在建项目需求输出跨区域调拨建议。', ['o3', 'o5', 'o8']],
        ['规章制度修订专员', '法规检索类', '法律合规部', '跟踪国家及行业新颁布法规，对照现行企业制度输出修订建议清单。', ['a4', 's3', 's4']],
        ['跨省工程总包合同多轮谈判风险比对与履约条款追踪专员', '合同类', '法律合规部', '面向跨省大型基建总包项目，支持多轮修订稿逐条比对、付款节点违约责任核查以及履约期全量变更单追踪。', ['a1', 'a3', 'w1', 'w2']],
      ];
      const statuses = ['live', 'live', 'live', 'off', 'draft'];
      for (let i = 0; i < 50; i++) {
        const tpl = extraTemplates[i % extraTemplates.length];
        const idxNum = 11 + i;
        const id = `DE-${String(idxNum).padStart(3, '0')}`;
        const suffix = i >= extraTemplates.length ? `（${Math.floor(i / extraTemplates.length) + 1}期）` : '';
        const st = statuses[i % statuses.length];
        const daysAgo = Math.round(5 + (i / 49) * 320); // spans 5..325 days (>= 180 days)
        list.push(mkWorker([id, tpl[0] + suffix, tpl[1], tpl[2], tpl[3], tpl[4], st, daysAgo], idxNum));
      }
    }

    return { workers: list, editingId: null, editingPreview: false };
  },
});
