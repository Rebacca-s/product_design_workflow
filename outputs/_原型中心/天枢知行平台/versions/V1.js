Proto.version({
  id: 'V1',
  base: 'V0',
  title: '数字员工工厂',
  kind: '现状补录',
  status: '已发布',
  date: '2026-12-14',
  sourceDoc: 'inputs/天枢二期_数字员工工厂_V1.12.html',
  use: {
    'page.worker-list': 1,
    'page.worker-editor': 1,
    'block.cap-picker': 1,
    'block.test-chat': 1,
    'block.publish-scope': 1,
  },
  remove: [],
  routes: {
    add: [
      { path: '/fde/worker', comp: 'page.worker-list', name: '数字员工工厂', shell: 'shell.fde' },
      { path: '/fde/worker/edit', comp: 'page.worker-editor', name: '数字员工配置', shell: 'shell.fde' },
    ],
    remove: ['/fde/home'],
  },
  nav: {
    enable: [
      { name: '数字员工工厂', route: '/fde/worker' },
    ],
  },
  slots: {},
  data: {
    use: {
      'entity.resource': 1,
      'entity.worker': 1,
    },
  },
  states: [
    { entity: '数字员工', values: ['已上线', '草稿', '已下岗'] },
  ],
  paths: [
    {
      id: 'P1',
      name: '新建数字员工 → 装配能力 → 对话测试 → 发布上线',
      steps: [
        { goto: '/fde/worker' },
        { click: '[data-act="new-worker"]' },
        { expectRoute: '/fde/worker/edit' },
        { fill: ['#ed-name', '合规审计专员'] },
        { click: '[data-act="gen-duty"]' },
        { click: '[data-act="open-picker"]' },
        { click: '[data-pick-id="a1"]' },
        { click: '[data-act="confirm-pick"]' },
        { click: '[data-quick-prompt]' },
        { click: '[data-act="open-publish"]' },
        { click: '[data-act="confirm-scope"]' },
        { expectRoute: '/fde/worker' },
        { expectState: { entity: '数字员工', id: 'latest', state: '已上线' } },
        { expectText: '合规审计专员' },
      ],
    },
    {
      id: 'P2',
      name: '已上线员工下岗后重新上岗',
      steps: [
        { goto: '/fde/worker' },
        { click: '[data-worker-id="DE-001"] [data-offline="DE-001"]' },
        { click: '[data-act="confirm-offline"]' },
        { expectState: { entity: '数字员工', id: 'DE-001', state: '已下岗' } },
        { click: '[data-worker-id="DE-001"] [data-reinstate="DE-001"]' },
        { expectState: { entity: '数字员工', id: 'DE-001', state: '已上线' } },
      ],
    },
    {
      id: 'P3',
      name: '删除草稿状态数字员工',
      steps: [
        { goto: '/fde/worker' },
        { click: '[data-worker-id="DE-005"] [data-remove="DE-005"]' },
        { click: '[data-act="confirm-remove"]' },
        { expectText: '已删除' },
      ],
    },
  ],
  finalResult: null,
  lintAllow: [],
  notes: [
    { comp: 'page.worker-list', route: '/fde/worker', desc: '补录数字员工工厂列表页（卡片/列表切换、筛选统计、分页、上下岗/范围/删除）' },
    { comp: 'page.worker-editor', route: '/fde/worker/edit', desc: '补录数字员工配置页（基本信息、能力装配弹窗、对话测试与发布上线）' },
  ],
  changelog: [
    { date: '2026-12-14', desc: '由 V1.12 现状设计稿拆解为组件化版本，清理全部原型解释文字并补齐三套数据场景' },
  ],
  lock: null,
});
