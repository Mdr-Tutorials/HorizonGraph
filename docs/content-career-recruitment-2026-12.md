# 2026-12-13 职业、招聘与工程组织知识体系扩充与契约升级（ADR-0038）

本批基于 [ADR-0038](decisions/0038-career-recruitment-expansion.md) 完成契约升级与 **C1–C6 六个批次**的系统性扩充，将原先较薄的 `career-development` 外围子图（108 节点、26 个缺正文、近半数度数 ≤ 2）全面升级为深度耦合 4,200+ 技术主图的一等知识体系。

## 一、核心规模与拓扑指标变化

| 指标 | 扩充前（2026-12-12） | 扩充后（2026-12-13） | 变化 |
|---|---:|---:|---:|
| 全库数据节点 | 4,304 | **4,470** | **+166**（另升级 103 个职业/招聘节点 + 缝合 38 个核心技术节点） |
| 职业与招聘核心节点 | 108 | **276** | **+168**（`career_cognition_life` 总计 **400** 节点） |
| 职业核心无正文节点 | 26 | **0** | **100% 完整正文覆盖** |
| 全库语义边 | 9,285 | **10,653** | **+1,368** |
| 全库均度 / 均值最短路 | 4.17 / 6.39 | **4.60 / 6.03** | 连通密度显著提升 |
| 全库 `uses` 边占比 | >50% | **49.7%** | 多元高区分度边占比上升（`prerequisite_of` 达 329 条） |
| 本体 / 生态 / 领域 / 关系 | 188 / 73 / 109 / 24 | **194 / 74 / 115 / 24** | +6 本体、+1 真实产业生态、+6 细分领域，关系词表维持 24 种 |
| 门禁指标（LCC / 孤点 / 倒置 / 环） | 100% / 0 / 0 / 0 | **100% / 0 / 0 / 0** | 全部 CI 拓扑门禁零违例通过 |

## 二、契约与门禁升级

1. **学科领域细分（`contracts/vocab/domains.json` v1.1.0）**：在 `career_cognition_life` 宏根下新增 6 个细分领域（保留 `career-development` 稳定 ID）：
   - `recruitment-and-hiring`（招聘与人才选拔，115 节点）
   - `technical-interviewing`（技术面试与能力评估，多亲挂 `software_engineering`，47 节点）
   - `compensation-and-equity`（薪酬与股权激励，33 节点）
   - `employment-and-labor-compliance`（劳动用工与跨境合规，21 节点）
   - `engineering-management`（工程管理与研发组织，多亲挂 `software_engineering`，63 节点）
   - `independent-career`（独立职业与多元路径，17 节点）
2. **本体分类扩充（`contracts/ontology.json` v1.1.0）**：新增 6 个分类节点（`theory` 顶层扇出维持 10 ≤ 15）：
   - 概念侧：`interview-and-assessment`（29）、`employment-compliance-and-mobility`（19）、`engineering-org-and-management`（多亲挂 `software-engineering-concept`，24）
   - 度量侧：`hiring-and-org-metric`（8）
   - 产品侧：`hr-and-assessment-platform`（11）、`professional-certification`（8）
3. **真实产业生态（`contracts/vocab/ecosystems.json` v1.1.0）**：在 `enterprise_industry` 下新增 `hrtech-and-recruitment-ecosystem`，收录 **12 家产业组织**与 **26 款商用招聘/ATS/测评产品**（共 38 节点，满足非纯概念生态与产业主体双门禁）。
4. **关系校验精准放行（`contracts/relations.json` v2.1.0、`tools/src/validate/run.ts`、`tools/src/audit/run.ts`）**：仅对挂载 `career-role` 的职业岗位豁免 `concept_uses_artifact` 拦截（仍强制场景化 `context` 与防 `uses` 互指环），使 55 个技术/招聘岗位可直接双向连接 Kubernetes、React、PyTorch、vLLM、Greenhouse 等具体工件；所有其他抽象概念与指标维持 100% 严格禁令。

## 三、六批次内容扩充概览

### Batch C1｜现代细分技术岗位与招聘角色（32 新建 + 23 存量升级）
- **AI、云基础设施、系统与垂直工程岗位（20）**：`ai-engineer`、`ai-infra-engineer`、`mlops-engineer`、`platform-engineer`、`devops-engineer`、`cloud-architect`、`kernel-engineer`、`compiler-engineer`、`graphics-engineer`、`game-engine-engineer`、`robotics-engineer`、`autonomous-driving-engineer`、`mobile-engineer`、`ios-engineer`、`android-engineer`、`firmware-engineer`、`ic-design-engineer`、`ic-verification-engineer`、`developer-advocate`、`solutions-architect`
- **高阶技术序列与管理角色（6）**：`technical-program-manager`、`tech-lead`、`staff-engineer`、`principal-engineer`、`vp-of-engineering`、`cto`
- **招聘与治理角色（6）**：`technical-recruiter`、`talent-sourcer`、`headhunter`、`hrbp`、`bar-raiser`、`hiring-committee`
- **存量升级（23）**：全部既有 23 个 `career-role` 补齐细粒度技术栈 `uses` 边、`specializes` 谱系、中文结构化正文与权威参考资料。

### Batch C2｜面试形式、评估机制、认知偏差与招聘效能指标（39 新建 + 28 存量升级）
- **面试与评估方法（18）**：`phone-screen`、`take-home-assignment`、`pair-programming-interview`、`debugging-interview`、`ai-assisted-coding-interview`、`code-review-interview`、`ml-system-design-interview`、`frontend-interview`、`mobile-interview`、`research-interview`、`culture-fit-interview`、`group-interview`、`reverse-interview`、`interview-rubric`、`hiring-bar`、`interview-calibration`、`structured-interview`、`work-sample-test`
- **招聘漏斗与专项通道（8）**：`resume-screening`、`candidate-sourcing`、`talent-mapping`、`employer-branding`、`autumn-recruitment`、`spring-recruitment`、`return-offer`、`co-op-program`
- **面试与评估认知偏差（5，`can_bias`）**：`halo-effect`、`confirmation-bias`、`recency-bias`、`contrast-effect`、`affinity-bias`（并扩展存量 `goodharts-law` 对招聘效能指标的 `can_bias` 边）
- **招聘与组织效能指标（8，`type: "metric"`）**：`time-to-hire`、`time-to-fill`、`offer-acceptance-rate`、`pass-through-rate`、`quality-of-hire`、`cost-per-hire`、`employee-attrition-rate`、`compa-ratio`
- **存量迁移与升级（28）**：将 `coding-interview`、`system-design-interview`、`behavioral-interview`、`hr-interview`、`online-assessment`、`star-method` 迁移至 `interview-and-assessment`，并完善全部 28 个存量招聘流程与材料词条。

### Batch C3｜薪酬结构、股权激励与劳动/跨境合规（31 新建 + 11 存量升级）
- **薪酬与股权激励（14）**：`pay-band`、`merit-increase`、`competing-offer`、`relocation-bonus`、`year-end-bonus`、`equity-cliff`、`equity-refresher`、`strike-price`、`409a-valuation`、`iso-stock-option`、`nso-stock-option`、`post-termination-exercise-window`、`equity-acceleration`、`secondary-liquidity`
- **用工形态、合同与离职合规（11）**：`clawback-clause`、`labor-contract`、`tripartite-agreement`、`full-time-employee`、`outsourcing-staffing`、`contractor`、`non-disclosure-agreement`、`ip-assignment`、`performance-improvement-plan`、`layoff-severance`、`garden-leave`
- **跨境就业与工作签证（6）**：`h1b-visa`、`l1-visa`、`o1-visa`、`opt-cpt`、`eu-blue-card`、`employer-of-record`
- **存量升级（11）**：`non-compete`（补全完整正文）与 `employment-probation` 迁移至 `employment-compliance-and-mobility`，全面区分中国大陆《劳动合同法》、美国 IRC/USCIS/州法与欧盟指令适用边界。

### Batch C4｜工程组织、多元职业路径与 21 个存量无正文节点补全（26 新建 + 29 存量升级）
- **工程组织、协作与晋升实践（16）**：`job-leveling`、`down-leveling`、`promotion-packet`、`brag-document`、`tech-spec`、`rfc-process`、`skip-level-meeting`、`mentorship`、`career-sponsorship`、`on-call-rotation`、`conways-law`、`team-topologies`、`engineering-culture`、`management-pendulum`、`remote-work`、`hybrid-work`、`async-work`
- **多元与独立职业路径（9）**：`freelancing`、`technical-consulting`、`open-source-monetization`、`developer-entrepreneurship`、`career-pivot`、`career-gap`、`big-tech-vs-startup`、`technical-writing`、`side-project`
- **存量补全（29）**：为全部 21 个此前缺失正文的存量 `career-development` 概念词条补齐 700+ 字结构化正文与权威来源，并升级 8 个既有职业发展节点。

### Batch C5｜HR Tech 产业生态、平台、公司、经典书籍与认证（38 新建 + 12 存量升级）
- **ATS 与企业测评平台（11）**：`greenhouse`、`lever-ats`、`ashby-ats`、`workday-recruiting`、`moka-hr`、`beisen`、`hackerrank`、`codesignal`、`coderpad`、`karat`、`neetcode`
- **求职、职场社区与薪酬平台（8）**：`levels-fyi`、`glassdoor`、`teamblind`、`wellfound`、`indeed`、`maimai`、`lagou`、`shixiseng`
- **HR Tech 运营企业（10）**：`kanzhun`、`tongdao-liepin`、`nowcoder-inc`、`greenhouse-software`、`ashby-inc`、`hackerrank-inc`、`indeed-inc`、`recruit-holdings`、`moka-tech`、`beisen-holding`
- **经典求职与工程管理书籍/指南（5）**：`cracking-the-coding-interview`、`system-design-primer`、`staff-engineer-book`、`an-elegant-puzzle`、`the-managers-path`
- **专业技术认证（4）**：`aws-certified-solutions-architect`、`cka-certification`、`cissp`、`google-cloud-architect`（同步将存量 `ccna`、`ccnp`、`comptia-network-plus`、`comptia-security-plus` 迁移至 `professional-certification` 并补齐正文；`linkedin-company` 归正为 `tech-company` 并补充 `subsidiary_of microsoft`）。

### Batch C6｜跨图技术前置路网缝合与自动化验证
- 为 38 个核心技术基础与经典教材节点（如 `big-o`、`dynamic-programming`、`cap-theorem`、`raft`、`transformer`、`cuda`、`kv-cache`、`linux-kernel`、`ebpf`、`llvm`、`vulkan`、`kubernetes`、`typescript`、`swift`、`kotlin`、`verilog`、`cryptography`、`ddia`、`clrs`、`dragon-book`、`gof-design-patterns` 等）新增 **47 条**指向技术面试与细分岗位的 `prerequisite_of` / `describes` 边，形成可双向遍历的“基础技术 → 岗位能力 → 面试评估”学习图谱。
- 新增 `tools/tests/career-contract.test.ts` 与 Playwright 端到端断言，验证 ADR-0038 契约、生态主体密度、岗位连接工件豁免边界及前端新领域/生态/分类页渲染。
