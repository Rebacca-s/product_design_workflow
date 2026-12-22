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
  lock: {
    "components/block.cap-picker/1.js": "4be33a7bcaac7f8585ff54d319ca3f75acb1f3d9fc4d34f46e45756f9804f305",
    "components/block.publish-scope/1.js": "ef979866a114d099e8e5f7c65371fddfc9c74f0310075a71dd47e21cf6af6013",
    "components/block.test-chat/1.js": "2f0a3863fc3a2dccfaa868180d634a3ccfcfa608b9b3c8413dc4edd4ff87cdab",
    "components/page.platform-home/1.js": "7333e01a5826396a6940c06cad8f202ce374ba163f1e2d887662215fab75f4bf",
    "components/page.worker-editor/1.js": "05dd5236bf9dbc3a11083a2ca3f2abee8d0d7088203a2245427ab85eb9cbaeb6",
    "components/page.worker-list/1.js": "accb4e10132823e1f995f50fe96553881ace266b668ae11656f236794e386944",
    "components/shell.fde/1.js": "516aa86d0848463ad410a2c040d6d8d7ebf5143b399e76067b89a084885479f4",
    "components/ui.common/1.js": "cf620ec3900f784882fd11ae05159c15acf99cf203ff0245b00027d28385625e",
    "data/entity.resource/1.js": "9ce97e5b1a5d43d0d0288da3b3f9856d22f5ce48775ed0e00fa105d150fd689a",
    "data/entity.worker/1.js": "80a09b4500c829eef3a8cc461489fbcd9face9be7a9a2484fc941da0034f6c25"
  },
});
