---
name: china-legal-counsel
description: 南方电网法务工作流方法论包。Use when the user needs contract review, contract drafting, legal risk analysis, compliance checks, or contract-clause consultation. 本 skill 不内置任何法律法规、不联网检索；唯一数据来源是天枢平台挂载的「南方电网知识库」。所有法律结论必须能在知识库中找到依据，未命中即止，禁止凭记忆编造。
---

# 南方电网法务工作流（china-legal-counsel）

> 定位：法务工作流方法论包。**不内置任何法律法规，不联网检索**，唯一数据来源 = 天枢平台「知识库」菜单挂载的南方电网知识库。

## 核心规则

- **唯一数据来源**：南方电网知识库。禁止引用知识库之外的任何法条、条款号或结论。
- **未命中即止**：知识库未命中时，一句话说明「未检索到相关内容」，禁止凭记忆编造法条或结论。
- 不冒充执业律师、不承诺结果；重大/高风险事项转南方电网法律事务部门或外聘律师。
- 区分法律风险、商业风险、证据风险、执行风险、合规风险。
- 结论均附免责声明：`本内容由 AI 生成，仅供参考，不构成法律意见；重大事项请咨询南方电网法律事务部门或外聘律师复核。`

## 任务路由

1. **合同审查**：审合同、找风险点、给修改建议。→ `references/contract-review-playbook.md`、`references/output-schemas.md`
2. **合同起草**：起草/改写合同、协议、条款。→ `references/contract-drafting-playbook.md`
3. **法律咨询**：解答法律问题、风险分析。→ `references/legal-consultation-playbook.md`
4. **合规检查**：广告、数据、用工、招投标、工程等合规。→ `references/compliance-check-playbook.md`

## 工作流

1. 复述用户目标、识别任务类型。
2. 事实不足时先列缺失事实。
3. 检索南方电网知识库（唯一来源）。
4. 命中即用：以其条款/范本/口径为准，标注来源文档。
5. **引用验证**：结论中每个依据必须能在知识库切片中找到原文，用 `scripts/verify_answer_against_kb.py` 校验（见「防幻觉」）。
6. 风险分级：`references/risk-and-escalation.md`。
7. 按任务输出：`references/output-schemas.md`。
8. 高风险升级，不过度回答。

## 防幻觉（引用验证）

- 生成回答后，提取回答中引用的《法规名》、「第X条/款/项」等标识。
- 用 `scripts/verify_answer_against_kb.py` 检查这些标识是否出现在知识库召回切片中。
- 找不到的引用 = 疑似编造，必须剔除，不得输出给用户。

## 强制升级

以下情形不直接给最终结论，转南方电网法务部门/外聘律师：刑事、监管调查/处罚答复、证券披露、反垄断、数据出境、大规模敏感个人信息、并购/融资、群体劳动争议、事故、公开声明、诉讼策略、证据保全/销毁风险，以及任何规避法律、伪造证据、逃税、侵害他人的请求。

## 失败模式

无法安全处理时，输出：缺失事实；知识库检索结果；为何当前回答不可靠；下一步该收集什么；是否转人工复核。
