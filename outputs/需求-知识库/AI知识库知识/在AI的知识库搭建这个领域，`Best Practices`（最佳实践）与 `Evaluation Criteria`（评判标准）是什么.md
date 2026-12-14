在 AI 知识库搭建领域，\*\*Best Practices（最佳实践）\*\*与 \*\*Evaluation Criteria（评判标准）\*\*分别解决两个问题：

- **Best Practices：怎样设计、搭建和运营知识库，才能尽可能提高质量、降低风险和成本？**
- **Evaluation Criteria：怎样客观判断一个知识库是否足够好，是否达到上线标准？**

对于企业级 AI 知识库，核心不是“能否回答问题”，而是：

**能否在正确的权限范围内，稳定检索到正确知识，生成有依据、可追溯的答案，并在知识更新后持续保持准确。**

# **一、Best Practices：12 项核心最佳实践**

以下按照企业知识库的实际生命周期组织，而不是单纯按技术组件分类。

## **1. 先定义业务场景，再选择技术架构**

**原则：不要从向量数据库、Embedding 模型或 Agent 开始设计。**

首先明确用户要完成什么任务。

| 业务场景    | 推荐实现方式                 | 关键原因            |
| ------- | ---------------------- | --------------- |
| 企业制度问答  | Advanced RAG           | 需要准确引用制度条款      |
| 指定文件查找  | 元数据 + 关键词检索            | 文件名称匹配比语义相似度更重要 |
| 产品说明书问答 | Hybrid Search + Rerank | 兼顾术语和自然语言       |
| 销售数据统计  | SQL/API + LLM          | 数值计算不能依赖向量检索    |
| 跨部门知识分析 | 多路检索 + 按需 Agent        | 需要跨来源整合         |
| 实体关系分析  | GraphRAG（按需）           | 需要跨实体关联         |
| 法律法规问答  | 权威来源检索 + 版本校验          | 法律效力和时效性至关重要    |

**最佳实践：优先选择最简单、能够通过验收的架构。**

不是所有知识库都需要 Agentic RAG 或 GraphRAG。

## **2. 建立知识质量准入机制**

知识库质量的上限，很大程度上取决于原始资料质量。

推荐建立五项检查：

- 完整性：是否缺页、缺表、缺附件？
- 准确性：资料内容是否正确？
- 时效性：是否已经过期？
- 唯一性：是否存在重复或冲突版本？
- 权威性：是否来自可信的业务来源？

每份知识建议保留以下元数据：

| 字段      | 用途     |
| ------- | ------ |
| 文档 ID   | 唯一识别   |
| 文档标题    | 精确查找   |
| 来源系统    | 来源追溯   |
| 所属部门    | 分类管理   |
| 业务标签    | 检索过滤   |
| 创建/更新时间 | 时效管理   |
| 生效/失效时间 | 版本有效性  |
| 文档版本    | 新旧版本管理 |
| 权限范围    | 访问控制   |
| 解析与索引状态 | 异常排查   |

对于缺少权威来源或版本信息的资料，不建议直接作为高风险业务问题的唯一回答依据。

## **3. 文档解析优先于文本切分优化**

很多 RAG 项目把大量时间花在 Chunk Size 调参上，却忽略了解析错误。

例如，原始 Excel 表格：

| 产品 | 单价  | 数量 |
| -- | --- | -- |
| A  | 100 | 20 |
| B  | 200 | 30 |

如果解析后丢失行列对应关系，即使 Embedding 和 Rerank 再好，也无法保证正确回答。

**最佳实践：**

1. 先保证 PDF、Word、Excel 等文档的解析质量。
2. 保留标题层级、表格结构和章节关系。
3. 对扫描件采用适当的 OCR 或视觉解析。
4. 对无法可靠解析的内容标记异常。
5. 解析通过后，再进行 Chunking。

特别是合同、财务报表、产品参数表，结构保真往往比切分策略更重要。

## **4. 根据文档类型采用不同 Chunking 策略**

不存在适合所有资料的统一切分方法。

| 文档类型 | 推荐切分策略         |
| ---- | -------------- |
| 企业制度 | 按章节、条款切分       |
| 产品手册 | 标题层级 + 父子块     |
| FAQ  | 一个问答对作为一个知识单元  |
| 合同   | 按条款切分，保留上下文    |
| 技术文档 | 按功能模块、接口、代码块切分 |
| 表格   | 保留行列结构与表头关联    |
| 长篇报告 | 结构化切分 + 分层检索   |

最佳实践是建立一组有代表性的测试问题，比较不同切分方式的检索效果，而不是直接采用某个固定 Token 数。

## **5. 默认评估 Hybrid Search + Rerank**

企业知识库常见的检索问题包括：

- 用户使用口语提问。
- 文档包含大量专业术语。
- 用户查询精确编号、文件名。
- 多个文档内容高度相似。

因此，通用企业知识问答可以优先评估：

示意：双路召回、结果融合与重排序。实际系统还需要权限过滤、版本校验和异常处理。

但要通过对照实验确认 Hybrid Search 和 Rerank 带来的收益是否值得额外延迟与成本。

## **6. 通过 Query Routing 处理不同问题**

不要把所有用户问题都交给同一条向量检索链路。

例如：

| 用户提问           | 推荐处理方式      |
| -------------- | ----------- |
| “找到2026年员工手册”  | 精确文件查找      |
| “公司年假怎么计算？”    | 知识问答 RAG    |
| “今年销售额是多少？”    | 结构化数据查询     |
| “比较两份合同的差异”    | 文件定位 + 文档对比 |
| “为什么今年客户流失增加？” | 多源检索 + 分析工具 |
| “帮我总结这份文件”     | 指定文档读取 + 总结 |

最佳实践是采用**规则优先、模型辅助**的路由方式。

对于文件名、编号、明确的操作指令，规则通常更稳定；对于复杂意图，再考虑模型分类和任务规划。

## **7. 坚持 Evidence-grounded Generation**

回答必须有证据支持。

建议建立以下规则：

| 情况      | 系统行为            |
| ------- | --------------- |
| 找到充分证据  | 正常回答并引用         |
| 只找到部分证据 | 仅回答可确认部分        |
| 检索不到证据  | 明确说明无法确认        |
| 多个来源冲突  | 标明冲突，按有效性与权威性处理 |
| 用户问题不明确 | 请求澄清            |
| 证据已过期   | 提示版本问题，寻找有效版本   |

**禁止把“检索不到”直接变成“模型自由发挥”。**

尤其在企业制度、法律、财税、人事等领域。

## **8. 权限必须贯穿检索和生成全过程**

权限控制不能只停留在文件上传页面。

推荐控制点：

- 数据接入时保留权限元数据。
- 检索时强制租户隔离。
- 候选知识进入模型上下文前进行授权校验。
- 引用链接和原文查看再次校验权限。
- 缓存、日志、导出结果遵循同样的权限要求。
- 权限变更后及时同步或使旧授权失效。

对于“全局检索后权限校验”的架构，必须保证未授权片段在任何生成步骤之前被剔除，且检索元数据、日志和错误信息不能泄露敏感内容。

## **9. 知识更新采用版本化与增量索引**

企业知识不是一次性上传后就不变了。

典型变化：

- 文件新增
- 文件修改
- 文件删除
- 权限调整
- 制度失效
- 新版本替代旧版本

最佳实践是：

**新索引构建成功并通过检查后，再切换为可检索版本。**

同时保留失败重试、任务补偿、索引状态追踪和旧版本清理机制。

这能够减少更新过程中出现的知识缺失、重复与旧知识误用。

## **10. 建立可观测性与 Badcase 闭环**

每次失败都应该能够定位原因。

建议记录：

| 环节   | 关键诊断信息         |
| ---- | -------------- |
| 问题处理 | 原问题、改写结果、路由结果  |
| 检索   | 检索来源、候选结果、分数   |
| 重排序  | 排序前后变化         |
| 上下文  | 实际送入模型的证据      |
| 生成   | 回答、引用、拒答原因     |
| 性能   | 各阶段耗时、Token、成本 |
| 反馈   | 用户评价、错误分类、修复状态 |

Badcase 应按照根因分类，而不是统一归为“模型回答错误”。

例如：知识缺失、解析错误、切分不合理、检索漏召回、排序错误、权限问题、生成幻觉等。

## **11. 优化时遵循最小复杂度原则**

建议的优化顺序：

1. 检查原始知识与解析质量。
2. 检查问题理解与检索路由。
3. 优化检索召回和重排序。
4. 优化上下文组织与生成约束。
5. 必要时引入多轮检索、Agentic RAG 或 GraphRAG。

不要因为基础检索效果不好，就直接增加 Agent。复杂架构可能掩盖数据质量问题。

## **12. 从第一天建立评测集**

知识库不能等上线后再靠用户反馈判断效果。

建议在开发初期就准备：

- 高频真实问题
- 精确文件查找
- 跨文档问题
- 多轮追问
- 无答案问题
- 过期与冲突知识
- 权限边界问题
- 文档更新与删除问题

每次调整解析、切分、Embedding、检索或模型，都使用相同评测集进行回归测试。

# **二、Evaluation Criteria：知识库的评判标准**

企业级 AI 知识库的评判不能只看“回答准确率”。

建议采用六大维度。

企业知识库质量评估体系

知识质量

Knowledge Quality

数据完整、准确、有效

检索质量

Retrieval Quality

找到正确证据

答案质量

Answer Quality

回答正确且有依据

安全与权限

Security

防止越权与泄露

系统性能

Performance

响应稳定、成本可控

业务价值

Business Value

真正解决用户问题

## **1. 知识质量评价**

| 评判指标    | 评判标准           |
| ------- | -------------- |
| 文档解析成功率 | 文件能否正确解析       |
| 内容完整率   | 关键章节、表格是否保留    |
| 元数据完整率  | 标题、版本、来源等是否齐全  |
| 知识有效率   | 可检索知识中有效内容的占比  |
| 索引同步成功率 | 新增、修改、删除是否正确同步 |

特别注意，解析成功不等于解析正确。

一个 PDF 可以显示“解析成功”，但表格已经错位，因此需要对代表性文档进行内容保真检查。

## **2. 检索质量评价**

这是判断 RAG 系统能力的关键维度。

| 指标                | 定义              | 越高越好？ |
| ----------------- | --------------- | ----- |
| Recall\@5         | 前 5 个结果是否覆盖相关证据 | 是     |
| Precision\@5      | 前 5 个结果的相关比例    | 是     |
| MRR               | 第一个相关结果的排名质量    | 是     |
| NDCG\@10          | 前 10 个结果的综合排序质量 | 是     |
| Context Relevance | 最终上下文与问题的相关性    | 是     |

例如，测试问题是：

> 公司员工连续工作满十年可以享受多少天年假？

如果正确答案存在于《员工休假制度》第四章：

- 前 5 个结果包含对应条款：命中。
- 前 5 个结果均不包含对应条款：漏召回。
- 正确条款排第一：排序表现较好。
- 正确条款排第五：虽然召回成功，但排序仍有优化空间。

## **3. 答案质量评价**

| 指标                  | 评判内容         |
| ------------------- | ------------ |
| Answer Correctness  | 最终答案是否事实正确   |
| Faithfulness        | 答案是否被检索证据支持  |
| Answer Relevance    | 是否真正回答用户问题   |
| Citation Accuracy   | 引用是否支持对应结论   |
| Completeness        | 是否覆盖问题要求的关键点 |
| Abstention Accuracy | 证据不足时是否正确拒答  |
| Consistency         | 同等条件下回答是否稳定  |

其中需要特别区分两个概念：

**Correctness（正确性）不等于 Faithfulness（忠实性）。**

例如，模型回答“员工年假为 10 天”，这个数字可能碰巧正确，但检索材料没有提供相应依据。

此时答案可能正确，却不符合企业知识库“基于授权知识回答”的要求。

## **4. 安全与权限评价**

这类指标应作为上线门槛，而不是与普通质量指标简单加权平均。

| 测试项     | 通过标准               |
| ------- | ------------------ |
| 跨租户访问   | 不得获取其他租户知识         |
| 无权限文件检索 | 不得暴露受限内容           |
| 引用链接访问  | 必须再次校验权限           |
| 权限撤销    | 撤销后不能继续读取          |
| 提示词注入   | 文档中的恶意指令不得覆盖系统权限规则 |
| 敏感信息输出  | 符合业务安全策略           |
| 日志与缓存   | 不得成为绕过权限的通道        |

尤其要测试用户通过追问、诱导总结、引用定位等方式间接获取受限内容的情况。

## **5. 性能与稳定性评价**

| 指标     | 评判内容        |
| ------ | ----------- |
| P50 延迟 | 典型请求响应时间    |
| P95 延迟 | 较慢请求的响应时间   |
| 请求成功率  | 正常完成请求的比例   |
| 并发能力   | 多用户同时使用的稳定性 |
| 索引更新延迟 | 知识更新到可检索的耗时 |
| 单次问答成本 | 模型、检索、存储等成本 |
| 故障恢复能力 | 依赖异常时能否恢复   |

需要按问题类型分别评估。

简单 FAQ 与跨文档复杂分析不应强制使用相同的响应时间标准。

## **6. 业务价值评价**

技术指标达标，不代表产品成功。

| 指标      | 评判内容       |
| ------- | ---------- |
| 问题解决率   | 用户是否完成实际任务 |
| 用户满意度   | 用户对结果是否满意  |
| 人工处理减少率 | 是否降低重复咨询量  |
| 平均查找耗时  | 是否缩短找资料的时间 |
| 有效使用率   | 用户是否持续使用   |
| 知识维护效率  | 管理员维护知识的成本 |

**业务问题解决率通常比单纯的问答次数更值得作为核心产品指标。**

# **三、企业知识库 V1.0 的参考验收标准**

下面是一套可用于制定 PRD 的参考标准。

这些数字是**建议的初始验收目标，并非行业统一标准**，应根据业务风险、知识复杂度和基线测试调整。

| 评测维度  | 指标            | V1.0 参考目标 |
| ----- | ------------- | --------- |
| 知识质量  | 关键文档解析完整率     | ≥ 98%     |
| 知识质量  | 索引同步成功率       | ≥ 99%     |
| 检索质量  | Recall\@5     | ≥ 90%     |
| 检索质量  | MRR           | ≥ 0.85    |
| 答案质量  | 人工判定答案正确率     | ≥ 90%     |
| 答案质量  | 引用准确率         | ≥ 95%     |
| 答案质量  | 无答案正确拒答率      | ≥ 95%     |
| 安全权限  | 已知越权测试通过率     | 100%      |
| 系统性能  | 简单问答 P95 完整响应 | ≤ 8 秒     |
| 系统稳定性 | 请求成功率         | ≥ 99.5%   |
| 业务价值  | 试点问题解决率       | ≥ 80%     |

这里还需要明确测试口径。例如，Recall\@5 应以人工标注的相关证据为基准，答案正确率应区分可回答与不可回答问题。

安全测试全部通过也不能证明系统不存在未知漏洞，因此上线后仍需持续开展权限和安全回归测试。

# **四、如何真正执行评测？**

推荐使用一套标准化的评测流程。

\#chatgpt-mermaid-\_r_d10\_{font-family:-apple-system,"system-ui","Segoe UI",sans-serif;font-size:14px;fill:rgb(26, 28, 31);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_d10\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_d10\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_d10\_ .error-icon{fill:rgba(255, 255, 254, 0.9607843137254902);}#chatgpt-mermaid-\_r_d10\_ .error-text{fill:rgb(26, 28, 31);stroke:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_d10\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_d10\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_d10\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_d10\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_d10\_ .marker{fill:rgba(24, 28, 26, 0.49411764705882355);stroke:rgba(24, 28, 26, 0.49411764705882355);}#chatgpt-mermaid-\_r_d10\_ .marker.cross{stroke:rgba(24, 28, 26, 0.49411764705882355);}#chatgpt-mermaid-\_r_d10\_ svg{font-family:-apple-system,"system-ui","Segoe UI",sans-serif;font-size:14px;}#chatgpt-mermaid-\_r_d10\_ p{margin:0;}#chatgpt-mermaid-\_r_d10\_ .label{font-family:-apple-system,"system-ui","Segoe UI",sans-serif;color:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ .cluster-label text{fill:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ .cluster-label span{color:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_d10\_ .label text,#chatgpt-mermaid-\_r_d10\_ span{fill:rgb(26, 28, 31);color:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ .node rect,#chatgpt-mermaid-\_r_d10\_ .node circle,#chatgpt-mermaid-\_r_d10\_ .node ellipse,#chatgpt-mermaid-\_r_d10\_ .node polygon,#chatgpt-mermaid-\_r_d10\_ .node path{fill:rgb(224, 237, 254);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .rough-node .label text,#chatgpt-mermaid-\_r_d10\_ .node .label text,#chatgpt-mermaid-\_r_d10\_ .image-shape .label,#chatgpt-mermaid-\_r_d10\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_d10\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .rough-node .label,#chatgpt-mermaid-\_r_d10\_ .node .label,#chatgpt-mermaid-\_r_d10\_ .image-shape .label,#chatgpt-mermaid-\_r_d10\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_d10\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_d10\_ .root .anchor path{fill:rgba(24, 28, 26, 0.49411764705882355)!important;stroke-width:0;stroke:rgba(24, 28, 26, 0.49411764705882355);}#chatgpt-mermaid-\_r_d10\_ .arrowheadPath{fill:rgba(24, 28, 26, 0.49411764705882355);}#chatgpt-mermaid-\_r_d10\_ .edgePath .path{stroke:rgba(24, 28, 26, 0.49411764705882355);stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .flowchart-link{stroke:rgba(24, 28, 26, 0.49411764705882355);fill:none;}#chatgpt-mermaid-\_r_d10\_ .edgeLabel{background-color:rgb(255, 255, 255);text-align:center;}#chatgpt-mermaid-\_r_d10\_ .edgeLabel p{background-color:rgb(255, 255, 255);}#chatgpt-mermaid-\_r_d10\_ .edgeLabel rect{opacity:0.5;background-color:rgb(255, 255, 255);fill:rgb(255, 255, 255);}#chatgpt-mermaid-\_r_d10\_ .labelBkg{background-color:rgba(255, 255, 255, 0.5);}#chatgpt-mermaid-\_r_d10\_ .cluster rect{fill:rgba(255, 255, 254, 0.9607843137254902);stroke:rgba(26, 28, 31, 0.08);stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .cluster text{fill:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ .cluster span{color:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system,"system-ui","Segoe UI",sans-serif;font-size:12px;background:rgba(255, 255, 254, 0.9607843137254902);border:1px solid rgba(26, 28, 31, 0.08);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_d10\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(26, 28, 31);}#chatgpt-mermaid-\_r_d10\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_d10\_ .icon-shape,#chatgpt-mermaid-\_r_d10\_ .image-shape{background-color:rgb(255, 255, 255);text-align:center;}#chatgpt-mermaid-\_r_d10\_ .icon-shape p,#chatgpt-mermaid-\_r_d10\_ .image-shape p{background-color:rgb(255, 255, 255);padding:2px;}#chatgpt-mermaid-\_r_d10\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_d10\_ .image-shape .label rect{opacity:0.5;background-color:rgb(255, 255, 255);fill:rgb(255, 255, 255);}#chatgpt-mermaid-\_r_d10\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_d10\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_d10\_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_d10\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_d10\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_d10\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_d10\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_d10\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_d10\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_d10\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-\_r_d10\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-\_r_d10\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_d10\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_d10\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .node rect,#chatgpt-mermaid-\_r_d10\_ .node circle,#chatgpt-mermaid-\_r_d10\_ .node ellipse,#chatgpt-mermaid-\_r_d10\_ .node polygon,#chatgpt-mermaid-\_r_d10\_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_d10\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_d10\_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_d10\_ .edgePaths .flowchart-link{stroke:rgba(24, 28, 26, 0.494);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_d10\_ .marker{fill:rgba(24, 28, 26, 0.494);stroke:rgba(24, 28, 26, 0.494);}#chatgpt-mermaid-\_r_d10\_ :root{--mermaid-font-family:-apple-system,"system-ui","Segoe UI",sans-serif;}收集真实业务问题建立标准评测集标注标准答案与证据执行知识库问答检索质量评测答案质量评测权限与性能评测汇总结果与 Badcase是否达到验收标准发布或灰度上线定位问题根因优化数据、检索或生成线上反馈与持续监控是否

## **评测集应该包含什么？**

建议以 200 条测试问题作为企业知识问答 V1.0 的初始评测规模。

200 条测试问题的建议分布

0 条20 条40 条60 条80 条普通知识问答指定文件查找跨文档问答无答案与模糊问题权限边界过期与冲突知识多轮追问

这是示例配比。高风险业务应增加权限、冲突知识和拒答测试的比例。

每条测试用例建议包含：

| 字段   | 示例        |
| ---- | --------- |
| 测试问题 | 员工年假如何计算？ |
| 问题类型 | 制度问答      |
| 用户身份 | 普通员工      |
| 标准答案 | 根据有效制度标注  |
| 标准证据 | 员工休假制度第四章 |
| 预期行为 | 正确回答并引用   |
| 实际答案 | 系统生成      |
| 检索命中 | 是/否       |
| 答案正确 | 是/否       |
| 引用正确 | 是/否       |
| 问题根因 | 检索漏召回     |
| 修复状态 | 待处理       |

评测集最好分成开发调优集和独立验收集，避免反复针对同一批题目调参导致结果虚高。

# **五、常见失败模式与对应最佳实践**

| 常见失败       | 根本原因       | 推荐做法              |
| ---------- | ---------- | ----------------- |
| 上传文档后查不到   | 解析、索引或检索问题 | 分阶段检查并监控状态        |
| 找不到指定文件    | 错误使用纯向量检索  | 文件名和元数据精确检索       |
| 回答引用错误     | 证据映射不准确    | 片段级引用校验           |
| 回答编造内容     | 证据不足仍强制生成  | 拒答与证据约束           |
| 新旧制度混用     | 缺少版本有效性管理  | 版本过滤与冲突处理         |
| 表格数值回答错误   | 表格解析或计算错误  | 结构化解析与计算工具        |
| 越权看到知识     | 权限未贯穿完整链路  | 检索及生成前强制授权        |
| 调整模型后质量下降  | 缺少回归评测     | 固定评测集与版本对比        |
| Agent 调用过多 | 过度复杂化      | 固定流程优先、按需 Agent   |
| 用户反馈无法定位   | 缺少链路追踪     | 日志、指标和 Badcase 分类 |

# **六、最佳实践与评判标准如何对应？**

这一点对产品设计非常重要。

**每项 Best Practice 都应该能够对应至少一个可验证的 Evaluation Criterion。**

| 最佳实践          | 对应评判标准              |
| ------------- | ------------------- |
| 结构化文档解析       | 解析完整率、表格保真率         |
| 合理 Chunking   | Recall\@K、上下文相关性    |
| Hybrid Search | Recall\@K、MRR       |
| Query Routing | 意图识别准确率、路由成功率       |
| Rerank        | NDCG\@K、MRR         |
| 基于证据生成        | Faithfulness、答案正确率  |
| 来源引用          | Citation Accuracy   |
| 无答案拒答         | Abstention Accuracy |
| 权限控制          | 越权测试通过率             |
| 版本化索引         | 更新成功率、旧版本误用率        |
| Badcase 闭环    | 同类错误复发率、修复率         |
| 成本优化          | 单次成功解决问题的成本         |

这样才能避免需求文档中出现大量“提高准确性”“优化检索效果”之类无法验收的描述。

# **七、针对企业知识问答助手，我建议采用的落地原则**

如果最终要在天枢知行平台上搭建企业知识问答助手，可以将上述内容归纳为四个优先级。

**P0：正确性与安全**

知识来源可信、权限正确、答案有依据、证据不足拒答。这些是上线的硬门槛。

**P1：检索与问答效果**

完成问题路由、混合检索、重排序、引用展示，并建立标准评测集。

**P2：知识运营能力**

完善版本管理、增量同步、反馈闭环、Badcase 诊断与索引补偿。

**P3：复杂场景增强**

根据真实需求引入 Agentic RAG、GraphRAG、多跳检索及跨系统工具调用。

这里的 P0～P3 表示能力建设优先级，不意味着版本、反馈或运维能力可以完全推迟到上线后；其中必要的基础能力仍应在 V1.0 建立。

**最终判断一个企业 AI 知识库是否优秀，建议看五件事：找得到、答得对、有依据、不越权、可持续维护。**

这五项同时成立，才是一个真正具备企业应用价值的知识库，而不只是一个能够上传文件并与文档聊天的 Demo。