# ADR-0038：职业、招聘与工程组织知识体系扩充及契约升级

- 状态：已接受
- 日期：2026-12-13

## 背景

v4.0 全局拓扑重构（ADR-0037）后，HorizonGraph 已具备 4,304 个技术节点、100% LCC 与完整的四维正交导航能力，但 `career-development` 子图仍仅有 108 个节点（占比 2.5%），存在四类结构瓶颈：

1. **领域粒度过粗**：招聘流程、技术面试、薪酬股权、劳动合规、工程管理与多元职业路径全部混装在单一 `career-development` 领域下，无法支撑精准的学科维度浏览与检索。
2. **本体与生态缺位**：面试评估方法与招聘渠道流程混在 `recruitment-process`；缺少招聘/组织效能指标分类（`metric`）、用工合规分类、工程管理分类、ATS/测评平台分类与专业技术认证分类；招聘软件与运营企业缺少独立产业生态锚点。
3. **岗位与技术主图桥接受阻**：`validate` 与 `audit` 对 `concept uses artifact` 的一刀切拦截，原本用于防止“分布式追踪 `uses` Jaeger”这类理论/实现方向倒置，但也连带阻止了 `career-role`（如 `sre`、`frontend-engineer`、`recruiter`）声明其日常工作使用的主流工具、框架与平台。
4. **内容深度与覆盖不足**：存量 26 个职业相关词条缺少正文，且在现代细分技术岗位（AI Infra、Platform、内核/编译器/芯片/具身智能等）、现代面试形态（AI 辅助编程面、ML 系统设计、Rubric/校准、面试认知偏差）、股权/用工/跨境签证细则、工程组织实践以及 HR Tech 产业图谱上存在显著空白。

## 决策

1. **学科领域细分（`domains.json` v1.1.0）**：在 `career_cognition_life` 宏根下新增 6 个子领域——`recruitment-and-hiring`、`technical-interviewing`（多亲挂 `software_engineering`）、`compensation-and-equity`、`employment-and-labor-compliance`、`engineering-management`（多亲挂 `software_engineering`）、`independent-career`；完整保留既有 `career-development` ID 与 11 个宏观学科根。
2. **本体分类扩充（`ontology.json` v1.1.0）**：新增 6 个分类节点，不改变既有分类 ID 与 `theory` 顶层扇出：
   - 概念侧：`interview-and-assessment`、`employment-compliance-and-mobility`、`engineering-org-and-management`（多亲挂 `career-concept` 与 `software-engineering-concept`）；
   - 度量侧：`hiring-and-org-metric`（挂 `metric`）；
   - 产品侧：`hr-and-assessment-platform` 与 `professional-certification`（挂 `product`）。
3. **真实产业生态新增（`ecosystems.json` v1.1.0）**：在 `enterprise_industry` 下新增 `hrtech-and-recruitment-ecosystem`，汇聚国内外招聘平台、ATS、在线技术测评软件及对应运营公司，严守“含真实产业主体与具体工件、严禁纯概念生态”的 CI 门禁。
4. **关系词表保持 24 种，精准放开 `career-role` 连边（`relations.json` v2.1.0）**：
   - 不重新引入已退役的窄关系，继续使用 24 种高区分度关系（重点激活 `prerequisite_of`、`specializes`、`can_bias`、`implements`、`describes`、`part_of`）；
   - 在 `tools/src/validate/run.ts` 与 `tools/src/audit/run.ts` 中，仅对挂载 `career-role` 的职业岗位豁免 `concept_uses_artifact` 拦截（仍强制填写工作场景 `context`、仍禁止 `uses` 互指环），其余所有抽象概念与指标维持 100% 严禁倒置。
5. **双语境对照与法域边界**：同时覆盖中国科技行业（校招/三方/大厂职级/国内招聘与 ATS 平台/中国大陆劳动法语境）与全球/硅谷科技行业（FAANG 职级/ISO/NSO/409A/H-1B/OPT/Greenhouse/Levels.fyi），凡涉及法律、税务、签证与薪酬政策者均在正文中明示适用法域，不作跨法域统一推论。

## 关联

0003、0010、0016、0022、0023、0024、0037
