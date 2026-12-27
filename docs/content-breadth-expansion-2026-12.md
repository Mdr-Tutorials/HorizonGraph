# 2026-12-27 全领域广度扩充：核心与次级词条

拓扑修复（[ADR-0039](decisions/0039-topology-honesty.md)）之后，本批按领域盘点缺口，分两轮补入常见但缺失的词条。第一轮是各领域的核心概念、工具、人物与教材，第二轮是次级主题。

## 规模

| 指标 | 扩充前 | 扩充后 |
|---|---:|---:|
| 数据节点 | 4,463 | **7,858**（+3,395：第一轮 1,310，第二轮 2,085） |
| 本体分类 | 207 | **235** |
| 领域 | 115 | **122** |
| 登记的孤立节点 | 12 | **28** |
| 离线快照（未压缩） | 46.4 MB | **78.5 MB** |

- 关系词表仍为 24 种，生态仍为 74 个。
- 约 1,400 个既有节点有改动：补充指向新词条的关系、补领域标签、移到更贴切的分类，以及更正个别别名与状态。

## 契约变化

- **领域**（`domains.json` v1.2.0）新增 7 个：`deep-learning`、`information-retrieval`、`software-design`、`software-process`、`multimedia-codecs`、`telecommunications`、`blockchain-and-web3`。
- **本体**（`ontology.json` v1.4.0）新增 28 个分类。AI 侧有计算机视觉、自然语言处理、信息检索；理论侧有离散数学、形式化方法、量子计算、计算史；系统与硬件侧有云计算、半导体、嵌入式、通信、多媒体编解码；工程侧有设计模式、设计原则、软件建模、过程、版本控制、DevOps、企业信息系统、Web 前端；其余为金融概念、考试竞赛、学会与会议、数学与统计学者、形式化验证工具，以及两类规范。既有节点中更适合新分类的已一并移入。

## 写作与核查方法

1. 先按领域列出候选，剔除已有词条与同义项，再确定名单、类型与分类。
2. 每个词条由 AI 起草，正文不少于 220 字，附可访问的来源，标注 `origin: "ai_draft"`、`last_reviewed: "2026-12-27"`。关系只写能作为一句话成立的，不为连通性补边。
3. 每批由另一个独立的 AI 审校者逐条核对事实、来源与关系，合并前直接修正。
4. 合并后随机抽样盲查，衡量残留错误。

## 核查结果

| | 第一轮 | 第二轮 |
|---|---:|---:|
| 审校节点 | 1,318 | 2,088 |
| 含严重错误的节点（已修正） | 124（9.4%） | 181（8.7%） |
| 轻微问题 | 519 | 664 |
| 失效或不支持正文的链接 | 27 | 21 |
| 合并后盲查样本 | 60 | 100 |
| 盲查发现严重错误的节点（已修正） | 1 | 6 |
| 盲查发现轻微问题 | 6 | 8 |

第二轮盲查的 6 处严重错误中，有 3 处同出一源：合并脚本把对称关系改存到 id 较小的一端时，没有改写说明里的“它”“前者”“后者”，使说明张冠李戴。发现后逐条复查了 685 条对称关系的说明（两轮被改存的 580 条，加上其他用了代词的 105 条），改写 390 条，把代词和省略的主语换成明确的名称，并写入 `contracts/conventions.md` §23。其余 3 处是单个词条的写作错误。

审校节点数略多于新增节点数，因为审校计数包含少量连带检查的条目。严重错误主要是关系不成立或方向错误，以及事实陈述有误。盲查样本不大，只能说明残留错误率的大致量级；**未抽中的词条里仍会有错误**，这些内容都应视为 AI 草稿。

## 已知缺口

- **24 个操作系统与国产 AI 芯片词条未写**。该批在写作时被安全机制拦下，没有绕过：`cann`、`enflame`、`kunlunxin`、`metax`、`atomic-operation`、`bankers-algorithm`、`critical-section`、`dining-philosophers-problem`、`monitor-synchronization`、`producer-consumer-problem`、`race-condition`、`readers-writer-lock`、`udev`、`asynchronous-io`、`bootloader`、`demand-paging`、`device-driver`、`fork-system-call`、`inode`、`journaling-file-system`、`memory-allocator`、`memory-fragmentation`、`memory-segmentation`、`multilevel-feedback-queue`。指向它们的 39 条关系也一并略去，补写时需要重新接上。
- 部分来源无法由脚本完整打开（证书链、超时、付费标准、扫描版 PDF），这些词条依据二手资料或标准目录页。
- 28 个孤立节点没有可证实的直接关系，理由见 `data/isolated-nodes.json`；多数是人物与机构，缺少“任职”“运营”一类关系类型。
- 法规、价格、版本与产品归属会变化，正文以 2026 年 12 月能查到的资料为准。

## 关联

[ADR-0039](decisions/0039-topology-honesty.md) · [ADR-0018](decisions/0018-homonym-disambiguation.md) · `contracts/conventions.md`
