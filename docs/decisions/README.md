# 架构决策记录（ADR）

本目录记录 HorizonGraph 的架构决策。每份 ADR 对应一个决策，一经接受不再删除。

## 约定

- 命名：`NNNN-kebab-title.md`，编号递增不复用
- 状态：已接受 / 试行中 / 已被取代（<新 ADR 编号>）

## 索引

| 编号 | 标题 | 状态 | 日期 |
|---|---|---|---|
| [0001](0001-three-plane-architecture.md) | 三平面架构：数据、契约、派生分离 | 已接受 | 2026-08-29 |
| [0002](0002-type-registry-and-realms.md) | 类型注册表与 realm 正交拆轴 | 已接受 | 2026-08-29 |
| [0003](0003-relation-spec-and-unidirectional-edges.md) | 关系规格表与单向边存储 | 已接受 | 2026-08-29 |
| [0004](0004-controlled-vocabularies.md) | 受控词表与登记模式 | 已接受 | 2026-08-29 |
| [0005](0005-unified-metadata-block.md) | 统一节点元数据块 | 已接受 | 2026-08-29 |
| [0006](0006-id-immutability-and-slug-rules.md) | ID 不可变与 slug 规范 | 已接受 | 2026-08-29 |
| [0007](0007-locale-policy-chinese-canonical.md) | 内容语言政策：中文唯一正本 | 已接受 | 2026-08-29 |
| [0008](0008-version-entity-criterion.md) | 版本实体判定：独立生态位标准 | 已接受 | 2026-08-29 |
| [0009](0009-contract-first-rollout.md) | 先契约后数据：试点—冻结—铺量 | 已接受 | 2026-08-29 |
| [0010](0010-classification-skeleton-plane.md) | 分类骨架的平面归属与搜索降权 | 已接受 | 2026-08-29 |
| [0011](0011-million-scale-infrastructure.md) | 百万级基础设施：单一终态架构 | 已接受 | 2026-08-29 |
| [0012](0012-license.md) | 许可证：数据 CC BY-NC-SA，代码 MIT | 已接受 | 2026-08-29 |
| [0013](0013-ci-validation-suite.md) | CI 校验套件：强制平面落地 | 已接受 | 2026-08-29 |
| [0014](0014-repository-architecture.md) | 仓库架构：单仓三区与派生物不入库 | 已接受 | 2026-08-29 |
| [0015](0015-frontend-stack-million-scale.md) | 前端技术栈：百万级终态，无分层 | 已接受 | 2026-08-29 |
| [0016](0016-ecosystem-dimension-and-worldview.md) | 生态维度与顶层骨架 | 已接受 | 2026-08-29 |
| [0017](0017-version-slice-relation.md) | version_of 切片关系 | 已接受 | 2026-08-29 |
| [0018](0018-homonym-disambiguation.md) | 同名消歧：id 承担身份 | 已接受 | 2026-08-29 |
| [0019](0019-alternative-to-relation.md) | alternative_to 替代方案关系 | 已接受 | 2026-09-05 |
| [0020](0020-founded-by-relation.md) | founded_by 创始关系 | 已接受 | 2026-09-05 |
| [0021](0021-method-use-and-stewardship.md) | 方法使用与项目治理关系 | 已接受 | 2026-09-12 |
| [0022](0022-recruitment-context-relations.md) | 招聘语境中的评估、准备、描述与沟通关系 | 已接受 | 2026-09-20 |
| [0023](0023-organization-appellation-relation.md) | 企业合称的指代关系 | 已接受 | 2026-09-20 |
| [0024](0024-career-quant-and-company-boundaries.md) | 职业扩展中的评估偏差与母子公司关系 | 已接受 | 2026-09-20 |
| [0025](0025-versioned-engine-and-offline-release.md) | 版本化数据快照、端侧查询引擎与完整离线发布 | 已接受 | 2026-10-01 |
| [0026](0026-foundational-content-classification.md) | 基础领域内容的分类与消歧 | 已接受 | 2026-10-01 |
| [0027](0027-whole-domain-content-expansion.md) | 整领域内容扩展与工程路径 | 已接受 | 2026-10-01 |
| [0028](0028-interactive-graphics-content.md) | 实时图形、交互内容与资产工程 | 已接受 | 2026-10-07 |
| [0029](0029-web-services-and-api-contracts.md) | Web 服务、边缘运行时与 API 契约 | 已接受 | 2026-10-07 |
| [0030](0030-wsl-and-container-engineering.md) | WSL、跨宿主开发与容器工程 | 已接受 | 2026-10-08 |
| [0031](0031-hft-and-electronic-trading.md) | HFT、电子交易与低延迟系统 | 已接受 | 2026-10-08 |
| [0032](0032-antigravity-and-agent-development.md) | Google Antigravity 与智能体开发 | 已接受 | 2026-10-08 |
| [0033](0033-terminal-language-tooling-and-software-composition.md) | 终端、语言工具链与软件组成 | 已接受 | 2026-10-08 |
| [0034](0034-software-measurement-and-repository-analysis.md) | 软件度量、仓库分析与质量验证 | 已接受 | 2026-10-08 |
| [0035](0035-foundational-ai-compliance-industry-expansion.md) | 计算机基础、AI垂直扩展、安全合规与关键工业领域补全 | 已接受 | 2026-11-08 |
| [0036](0036-cs-algorithms-and-theory-expansion.md) | 计算机科学算法与理论知识版图扩展 | 已接受 | 2026-11-08 |
| [0037](0037-global-topology-refactoring.md) | 全局拓扑重构：四维正交契约、关系收敛、多跳引擎与认知导航升级 | 已接受 | 2026-12-12 |
| [0038](0038-career-recruitment-expansion.md) | 职业、招聘与工程组织知识体系扩充及契约升级 | 已接受 | 2026-12-13 |
