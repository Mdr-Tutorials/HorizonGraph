# ADR-0037：全局拓扑重构——四维正交契约、关系收敛、多跳引擎与认知导航升级

- 状态：已接受
- 日期：2026-12-12

## 背景

全量拓扑审计（4,088 节点 / 138 本体 / 118 生态 / 98 领域 / 28 关系 / 11,188 边）暴露出后期按主题批次横向扩充带来的五类系统性退化：

1. **本体树畸形**：`theory` 下平铺 65 个子分类且裸挂 329 个词条，而 `tool`/`library`/`framework`/`language`/`organization`/`person` 六个大桶均为 0 子分类；`ontology.parents` 未写入 CSR 边表，分类页未聚合后代实例；`EntityType` 在 OS 与语言运行时存在历史不一致。
2. **三套分类镜像重复**：`ontology`、`ecosystems`、`domains` 出现 23 组同名三胞胎，51 个非根生态不含产业主体（其中 4 个 100% 为纯概念），同时必填的 `domains` 与 `abstraction_level` 在前端完全未消费。
3. **语义图稀疏与孤岛化**：8.4% 节点为语义孤岛、63 个多节点孤岛涵盖 OSI/TCP-IP、架构模式、开源许可证、经典教材等主干知识，平均最短路径达 7.11，存在 12 对同义重复实体撕裂拓扑。
4. **关系失衡与北极星缺位**：`uses` 占语义边 52.2% 且前端丢弃了 `context`，存在 39 对互指、88 条“概念 uses 工件”倒置、107 对语义重叠双存边与 11 条 `integrates_with` 逆序边；关系词表缺少表达技术血缘的 `evolved_from` 与教学阶梯的 `prerequisite_of`。
5. **实现与门禁漏洞**：`chainsOf()` 在菱形生态 DAG 中因共享 `seen` 集合静默丢链，`engine-core.ts` 排序表 `ORDER` 漏配 12 个关系标签，`validate` 缺少对称关系通用校验、DAG 无环检测与全局拓扑健康审计。

## 决策

1. **四维严格正交契约（Schema v4.0.0）**：
   - **本体树（`ontology.json` v1.0.0）**：`theory` 下 65 子类收拢为 10 个均衡 L2 学科概念簇（保留全部既有子分类 ID 与 URL）；为 `tool`、`library`、`framework`、`language`、`product`、`metric`、`platform`、`organization`、`person` 补齐 L2 子分类；启用架构类分类的多亲 DAG 挂载；非技术外围主题（学习认知、健康人体工学、个人财务、职业发展）保留并归入独立簇 `career-and-personal-concept`。
   - **二级学科领域树（`domains.json` v1.0.0）**：引入 11 个宏观学科根构成二级 DAG，并在前端上线 `/domain/[value]` 页面与搜索索引；`abstraction_level` 覆盖扩展至具象系统/协议/硬件机制概念，打通全栈纵向穿透。
   - **产业生态瘦身（`ecosystems.json` v1.0.0）**：退役 45 个纯学科伪生态与极微空壳生态，迁回 `domains`；保留 10 个宏观根与 63 个围绕真实平台/标准/厂商形成的生态圈，CI 禁止纯概念生态。
   - **关系词表收敛与补缺（`relations.json` v2.0.0）**：落地 ADR-0003 `merge_review`，退役 `bases_for`、`powers`、`assesses`、`prepares_for`、`discusses`、`refers_to`（合并迁移至 `depends_on`/`runs_on`/`uses`/`describes` 并保留 `context`）；新增 `evolved_from`（技术血缘，必填 `context`，无环）与 `prerequisite_of`（学习前置，无环），形成 24 种高区分度关系，分组元数据与 `display_order` 由契约唯一驱动代码生成。
2. **存量数据一次性统一与清洗**：
   - 通过 `data/renames.json` 合并 12 对重复实体并保留重定向；
   - 统一灰色 `EntityType`（`nodejs`/`deno`/`bun` 归正为 `architecture`，OS 平台/内核归 `architecture`，发行版与产品归 `product`，ID 不变）；
   - 自动清洗逆序对称边、冗余 `is_instance_of`、双存重叠边、概念 `uses` 工件倒置与 `uses` 互指环；
   - 缝合核心多节点孤岛与 `importance >= 4` 孤岛，补齐经典血缘、全栈底层跨层边、学习前置边并校准 `importance`/`popular`/`first_released`。
3. **构建、引擎与前端多尺度升级**：
   - 修复 `chainsOf()` 菱形丢链；将 `ontology.parents` 编入 CSR（`_subclass_of`）；`taxonomy.json` 同时输出直属与子树聚合实例；计算节点中心度作为无 `popular` 时的排序兜底；
   - `crates/graph-core` 与 JS 引擎双端新增 `shortest_path`（双向 BFS）、`lineage` 与 `stack` 能力，`getRelations` 完整透传 `context` 与分组；
   - 前端升级首页世界观与全栈/领域入口、`/cat` 后代聚合、`/domain` 页面、搜索纳入生态与领域、词条页分组展示 `context` 与「探索路径」抽屉。
4. **长效拓扑门禁**：新增 `tools/src/audit/run.ts`（`pnpm audit:topology`）并接入 CI，与强化后的 `pnpm validate` 共同防止拓扑熵增回退。

## 关联

0001、0002、0003、0010、0015、0016、0022、0023、0025
