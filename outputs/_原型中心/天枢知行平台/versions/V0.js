Proto.version({
  id: 'V0',
  base: null,
  title: '平台基线',
  kind: '平台基线',
  status: '已发布',
  date: '2026-12-14',
  sourceDoc: 'inputs/天枢二期_数字员工工厂_V1.12.html',
  use: {
    'shell.fde': 1,
    'ui.common': 1,
    'page.platform-home': 1,
  },
  routes: {
    add: [
      { path: '/fde/home', comp: 'page.platform-home', name: '平台工作区', shell: 'shell.fde' },
    ],
  },
  nav: { enable: [] },
  slots: {},
  data: { use: {} },
  states: [],
  paths: [],
  notes: [
    { comp: 'shell.fde', desc: '从 V1.12 提取天枢视觉规范、顶栏空间切换与四组 15 项导航外壳，未建模模块置灰不可点' },
    { comp: 'ui.common', desc: '沉淀平台通用控件（徽标、图标、下拉选项）' },
  ],
  changelog: [
    { date: '2026-12-14', desc: '建立天枢知行平台 V0 基线' },
  ],
  lock: {
    "components/page.platform-home/1.js": "7333e01a5826396a6940c06cad8f202ce374ba163f1e2d887662215fab75f4bf",
    "components/shell.fde/1.js": "516aa86d0848463ad410a2c040d6d8d7ebf5143b399e76067b89a084885479f4",
    "components/ui.common/1.js": "cf620ec3900f784882fd11ae05159c15acf99cf203ff0245b00027d28385625e"
  },
});
