import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { categoryDomainErrors, isolationErrors, renameErrors, roleDirectionErrors } from "./topology-rules.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CONTRACTS = path.join(ROOT, "contracts");
const DATA_NODES = path.join(ROOT, "data", "nodes");

const J = (p: string): any => JSON.parse(readFileSync(p, "utf8"));
const typesJ = J(path.join(CONTRACTS, "types.json"));
const relationsJ = J(path.join(CONTRACTS, "relations.json"));
const ontologyJ = J(path.join(CONTRACTS, "ontology.json"));
const ecoJ = J(path.join(CONTRACTS, "vocab", "ecosystems.json"));
const domJ = J(path.join(CONTRACTS, "vocab", "domains.json"));
const tagJ = J(path.join(CONTRACTS, "vocab", "tags.json"));

const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);

const FIELDS = Object.keys(typesJ.fields);
const DATA_TYPES = new Set(Object.keys(typesJ.enums.EntityType).filter((t: string) => t !== "meta_concept"));
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HOMONYM_ALLOWLIST = new Set(["tool:tern"]);

// ---------- 本体 ----------
type ONode = { id: string; name: string; aliases?: string[]; parents?: string[]; relations?: any[]; entity_type?: string | string[]; expected_domains?: string[] };
const onto = new Map<string, ONode>();
for (const n of ontologyJ.nodes as ONode[]) {
  if (onto.has(n.id)) err(`ontology: 重复 id ${n.id}`);
  onto.set(n.id, n);
}
for (const n of onto.values())
  for (const p of n.parents ?? [])
    if (!onto.has(p)) err(`ontology: ${n.id} 的 parent ${p} 不存在`);

const effMemo = new Map<string, Set<string>>();
function effTypes(id: string, stack = new Set<string>()): Set<string> {
  const memo = effMemo.get(id);
  if (memo) return memo;
  if (stack.has(id)) { err(`ontology: ${id} 存在环`); return new Set(); }
  stack.add(id);
  const n = onto.get(id)!;
  let s = new Set<string>();
  if (n.entity_type) s = new Set(Array.isArray(n.entity_type) ? n.entity_type : [n.entity_type]);
  else for (const p of n.parents ?? []) for (const t of effTypes(p, new Set(stack))) s.add(t);
  effMemo.set(id, s);
  return s;
}
const anchors = new Set((ontologyJ.nodes as ONode[]).filter((n) => (n.parents ?? []).length === 0).map((n) => n.id));
for (const n of onto.values()) if (effTypes(n.id).size === 0) err(`ontology: ${n.id} 无法解析生效 entity_type`);

function ontoAncestors(id: string): Set<string> {
  const s = new Set<string>();
  const st = [...(onto.get(id)?.parents ?? [])];
  while (st.length) {
    const p = st.pop()!;
    if (!s.has(p)) { s.add(p); for (const gp of onto.get(p)?.parents ?? []) st.push(gp); }
  }
  return s;
}

// ---------- 树形词表校验器（ecosystems / domains 通用） ----------
type TreeEntry = { value: string; parents?: string[] };
function validateTreeVocab(label: string, entries: TreeEntry[]): Map<string, TreeEntry> {
  const map = new Map<string, TreeEntry>();
  for (const e of entries) {
    if (map.has(e.value)) err(`${label}: 重复 ${e.value}`);
    map.set(e.value, e);
  }
  for (const e of map.values())
    for (const p of e.parents ?? []) if (!map.has(p)) err(`${label}: ${e.value} 的 parent ${p} 未登记`);
  const okMemo = new Map<string, boolean>();
  const ok = (id: string, stack = new Set<string>()): boolean => {
    const m = okMemo.get(id);
    if (m !== undefined) return m;
    if (stack.has(id)) { err(`${label}: ${id} 存在环`); return false; }
    stack.add(id);
    const ps = map.get(id)!.parents ?? [];
    const res = ps.length === 0 ? true : ps.every((p) => ok(p, new Set(stack)));
    okMemo.set(id, res);
    return res;
  };
  for (const e of map.values()) if (!ok(e.value)) err(`${label}: ${e.value} 链路未终于宏观根`);
  return map;
}

const eco = validateTreeVocab("ecosystems", ecoJ.entries as TreeEntry[]);
const dom = validateTreeVocab("domains", domJ.entries as TreeEntry[]);
const tagSet = new Set((tagJ.entries as { value: string }[]).map((e) => e.value));
const usedEco = new Set<string>();
const usedDom = new Set<string>();
const usedTag = new Set<string>();

// ---------- 加载数据节点 ----------
function* walk(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (f.endsWith(".json")) yield p;
  }
}

type Node = any & { id: string; type: string };
const nodes = new Map<string, { n: Node; file: string }>();
const rel = relationsJ.relations as Record<string, any>;

for (const file of walk(DATA_NODES)) {
  const rel0 = path.relative(ROOT, file).replaceAll("\\", "/");
  let n: Node;
  try { n = JSON.parse(readFileSync(file, "utf8")); }
  catch { err(`${rel0}: JSON 解析失败`); continue; }
  const m = rel0.match(/^data\/nodes\/([a-z0-9-]{1,2})\/(.+)\.json$/);
  if (!m) err(`${rel0}: 路径不符合 data/nodes/<id前两字符>/<id>.json`);
  else {
    if (m[1] !== n.id?.slice(0, 2)) err(`${rel0}: 分片目录与 id 前缀不一致`);
    if (m[2] !== n.id) err(`${rel0}: 文件名与 id 不一致`);
  }
  if (nodes.has(n.id)) err(`${rel0}: id ${n.id} 重复`);
  if (onto.has(n.id)) err(`${rel0}: id ${n.id} 与本体节点冲突`);
  if (!SLUG.test(n.id ?? "")) err(`${rel0}: id 不符合 slug 规范`);
  nodes.set(n.id, { n, file: rel0 });
}

// ---------- 结构校验与同类重名检测 ----------
const byTypeName = new Map<string, string[]>();
for (const { n, file } of nodes.values()) {
  const t = n.type;
  if (!DATA_TYPES.has(t)) { err(`${file}: 非法 type ${t}（meta_concept 不入数据平面）`); continue; }
  const app = typesJ.types[t]?.applicability ?? {};
  const level = (f: string) => app[f] ?? typesJ.applicability_default;
  for (const key of Object.keys(n)) if (!FIELDS.includes(key)) err(`${file}: 未知字段 ${key}`);
  for (const f of FIELDS) {
    const lv = level(f);
    const present = n[f] !== undefined && n[f] !== null;
    if (lv === "required" && !present) err(`${file}: 缺少必填字段 ${f}`);
    if (lv === "forbidden" && present) err(`${file}: ${t} 类型禁止字段 ${f}`);
  }
  if (n.summary && Array.from(String(n.summary)).length > 50) err(`${file}: summary 超过 50 字`);
  if (n.importance !== undefined && !(Number.isInteger(n.importance) && n.importance >= 1 && n.importance <= 5))
    err(`${file}: importance 须为 1-5 整数`);
  if (n.popular !== undefined && !(Number.isInteger(n.popular) && n.popular >= 1 && n.popular <= 100))
    err(`${file}: popular 须为 1-100 整数`);
  for (const d of [n.first_released, n.deprecated_at, n.last_reviewed])
    if (d !== undefined && !DATE.test(d)) err(`${file}: 日期 ${d} 须为 YYYY-MM-DD`);
  if (n.status === "deprecated" && !n.deprecated_at) err(`${file}: status=deprecated 须填 deprecated_at`);
  if (n.aliases !== undefined && !Array.isArray(n.aliases)) err(`${file}: aliases 须为数组`);
  for (const e of n.ecosystems ?? []) { usedEco.add(e); if (!eco.has(e)) err(`${file}: ecosystems 未登记值 ${e}`); }
  for (const d of n.domains ?? []) { usedDom.add(d); if (!dom.has(d)) err(`${file}: domains 未登记值 ${d}`); }
  for (const g of n.tags ?? []) { usedTag.add(g); if (!tagSet.has(g)) err(`${file}: tags 未登记值 ${g}`); }
  const nameKey = `${t}:${String(n.name ?? "").trim().toLowerCase()}`;
  if (!byTypeName.has(nameKey)) byTypeName.set(nameKey, []);
  byTypeName.get(nameKey)!.push(n.id);
}
for (const [key, ids] of byTypeName.entries()) {
  if (ids.length > 1 && !HOMONYM_ALLOWLIST.has(key))
    err(`重复实体: 同类型同名 ${key} 出现在 [${ids.join(", ")}]`);
}

// ---------- 边校验 ----------
const ARTIFACT_TYPES = new Set(["tool", "library", "framework", "product", "model_family"]);
const careerRoleIds = new Set<string>();
for (const { n } of nodes.values()) {
  if ((n.relations ?? []).some((e: any) => e?.relation_type === "is_instance_of" && e?.target_id === "career-role"))
    careerRoleIds.add(n.id);
}
const directedByRel = new Map<string, Map<string, string[]>>();
const usesEdges = new Set<string>();
const pairRels = new Map<string, Set<string>>();
const ontoDirectCount = new Map<string, number>();

for (const { n, file } of nodes.values()) {
  const t = n.type;
  const seenPair = new Set<string>();
  const instCats: string[] = [];
  for (const e of n.relations ?? []) {
    const rt = e?.relation_type;
    if (!rel[rt]) { err(`${file}: 未知关系 ${String(rt)}`); continue; }
    const tid = e.target_id;
    const pair = `${rt}:${tid}`;
    if (seenPair.has(pair)) { err(`${file}: 重复边 ${pair}`); continue; }
    seenPair.add(pair);
    if (tid === n.id) { err(`${file}: 自环边 ${pair}`); continue; }
    const spec = rel[rt];
    if (spec.requires_context && (typeof e.context !== "string" || !e.context.trim()))
      err(`${file}: ${rt} 必须提供非空 context，说明关系的具体场景`);
    if (!spec.domain.includes(t)) { err(`${file}: ${rt} 的 domain 不含类型 ${t}`); continue; }

    if (rt === "is_instance_of") {
      if (!onto.has(tid)) { err(`${file}: is_instance_of 目标 ${tid} 必须是本体节点`); continue; }
      if (anchors.has(tid)) { err(`${file}: 禁止直挂锚点 ${tid}，请挂类型根或中间分类`); continue; }
      if (!effTypes(tid).has(t))
        err(`${file}: ${t} 不能挂载 ${tid}（生效类型 ${[...effTypes(tid)].join("/") || "无"}）`);
      instCats.push(tid);
      ontoDirectCount.set(tid, (ontoDirectCount.get(tid) ?? 0) + 1);
      continue;
    }

    if (onto.has(tid)) {
      if (!spec.range.includes("meta_concept")) err(`${file}: ${rt} 的目标应为数据节点，${tid} 是本体节点`);
      else {
        const eff = [...effTypes(tid)];
        if (!eff.some((x) => spec.range.includes(x)))
          err(`${file}: ${rt} 的 range 与 ${tid} 生效类型 ${eff.join("/")} 不符`);
      }
      continue;
    }

    const target = nodes.get(tid);
    if (!target) { err(`${file}: 死边 ${pair}（目标不存在）`); continue; }
    if (!spec.range.includes(target.n.type)) err(`${file}: ${rt} 的 range 不含目标类型 ${target.n.type}`);
    if (rt === "version_of" && target.n.type !== t) err(`${file}: version_of 要求源与目标同 type`);
    if (spec.symmetric) {
      if (n.id > tid) err(`${file}: 对称关系 ${rt} 应存于字典序较小一侧（${n.id} -> ${tid}）`);
      const back = (target.n.relations ?? []).some((b: any) => b.relation_type === rt && b.target_id === n.id);
      if (back) err(`${file}: 对称关系 ${rt} 与 ${tid} 镜像双存`);
    }
    if (rt === "competes_with" || rt === "alternative_to") {
      const twin = rt === "competes_with" ? "alternative_to" : "competes_with";
      const twinHere = (n.relations ?? []).some((b: any) => b.relation_type === twin && b.target_id === tid);
      const twinThere = (target.n.relations ?? []).some((b: any) => b.relation_type === twin && b.target_id === n.id);
      if (twinHere || twinThere) err(`${file}: ${n.id} 与 ${tid} 同时存在 competes_with 与 alternative_to`);
    }
    if (rt === "deprecated_by" && n.status !== "deprecated")
      err(`${file}: deprecated_by 要求源 status=deprecated 且填 deprecated_at`);
    if (rt === "uses") {
      if ((t === "concept" || t === "metric") && !careerRoleIds.has(n.id) && ARTIFACT_TYPES.has(target.n.type))
        err(`${file}: 方向倒置 — 抽象概念/指标不应 uses 具体工件 ${tid}（${target.n.type}）；不要机械反转，工件确实采用该概念时才由工件持有边，否则删除或改用其他关系`);
      usesEdges.add(`${n.id}|${tid}`);
    }
    if (spec.acyclic) {
      if (!directedByRel.has(rt)) directedByRel.set(rt, new Map());
      const adj = directedByRel.get(rt)!;
      if (!adj.has(n.id)) adj.set(n.id, []);
      adj.get(n.id)!.push(tid);
    }
    const [a, b] = n.id < tid ? [n.id, tid] : [tid, n.id];
    const pk = `${a}|${b}`;
    if (!pairRels.has(pk)) pairRels.set(pk, new Set());
    pairRels.get(pk)!.add(rt);
  }
  // 祖先+后代冗余 is_instance_of 校验
  if (instCats.length > 1) {
    for (const c of instCats) {
      const ancs = ontoAncestors(c);
      for (const c2 of instCats) {
        if (c !== c2 && ancs.has(c2)) err(`${file}: 冗余 is_instance_of（${c} 已继承祖先分类 ${c2}）`);
      }
    }
  }
}

// ---------- 全局边拓扑不变量校验 ----------
// 1. acyclic=true 关系强 DAG 无环校验
for (const [rt, adj] of directedByRel.entries()) {
  const color = new Map<string, number>();
  const dfs = (u: string): boolean => {
    color.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? 0;
      if (c === 1) { err(`关系环路: ${rt} 存在有向环（涉及 ${u} -> ${v}）`); return true; }
      if (c === 0 && dfs(v)) return true;
    }
    color.set(u, 2);
    return false;
  };
  for (const u of adj.keys()) if (!color.get(u)) dfs(u);
}

// 2. uses 双向互指 2-cycle 拦截
for (const k of usesEdges) {
  const [a, b] = k.split("|");
  if (a < b && usesEdges.has(`${b}|${a}`)) err(`关系互指: ${a} 与 ${b} 互相 uses（请明确方向或改用 alternative_to/part_of）`);
}

// 3. 语义重叠边对拦截
for (const [pk, rset] of pairRels.entries()) {
  if (rset.size < 2) continue;
  const [a, b] = pk.split("|");
  if (rset.has("developed_by") && rset.has("provides")) err(`重叠边对: ${a} 与 ${b} 同时存在 developed_by 与 provides`);
  if (rset.has("part_of") && rset.has("uses")) err(`重叠边对: ${a} 与 ${b} 同时存在 part_of 与 uses`);
  if (rset.has("implements") && rset.has("uses")) err(`重叠边对: ${a} 与 ${b} 同时存在 implements 与 uses`);
  if (rset.has("governs") && rset.has("uses")) err(`重叠边对: ${a} 与 ${b} 同时存在 governs 与 uses`);
}

// ---------- 本体边校验 ----------
for (const o of onto.values()) {
  const eff = [...effTypes(o.id)];
  const seenPair = new Set<string>();
  for (const e of (o.relations ?? []) as any[]) {
    const rt = e?.relation_type;
    if (!rel[rt]) { err(`ontology ${o.id}: 未知关系 ${String(rt)}`); continue; }
    const tid = e.target_id;
    const pair = `${rt}:${tid}`;
    if (seenPair.has(pair)) { err(`ontology ${o.id}: 重复边 ${pair}`); continue; }
    seenPair.add(pair);
    if (tid === o.id) { err(`ontology ${o.id}: 自环边 ${pair}`); continue; }
    if (rt === "is_instance_of") { err(`ontology ${o.id}: is_instance_of 只能由数据节点持有`); continue; }
    const spec = rel[rt];
    if (spec.requires_context && (typeof e.context !== "string" || !e.context.trim()))
      err(`ontology ${o.id}: ${rt} 必须提供非空 context，说明关系的具体场景`);
    if (!eff.some((t) => spec.domain.includes(t))) {
      err(`ontology ${o.id}: ${rt} 的 domain 与生效类型 ${eff.join("/") || "无"} 不符`);
      continue;
    }
    if (onto.has(tid)) {
      const teff = [...effTypes(tid)];
      if (!teff.some((t) => spec.range.includes(t)))
        err(`ontology ${o.id}: ${rt} 的 range 与 ${tid} 生效类型 ${teff.join("/") || "无"} 不符`);
    } else {
      const target = nodes.get(tid);
      if (!target) { err(`ontology ${o.id}: 死边 ${pair}`); continue; }
      if (!spec.range.includes(target.n.type)) err(`ontology ${o.id}: ${rt} 的 range 不含目标类型 ${target.n.type}`);
    }
  }
}

// ---------- 本体空类与纯概念伪生态拦截 ----------
const ontoChildren = new Map<string, string[]>([...onto.keys()].map((id) => [id, []]));
for (const o of onto.values()) for (const p of o.parents ?? []) ontoChildren.get(p)?.push(o.id);
const subtreeInst = (id: string, seen = new Set<string>()): number => {
  if (seen.has(id)) return 0;
  seen.add(id);
  let total = ontoDirectCount.get(id) ?? 0;
  for (const c of ontoChildren.get(id) ?? []) total += subtreeInst(c, seen);
  return total;
};
for (const o of onto.values()) {
  if (!anchors.has(o.id) && subtreeInst(o.id) === 0) err(`ontology: 分类 ${o.id} 子树下无任何数据实例`);
}

const ecoChildren = new Map<string, string[]>([...eco.keys()].map((v) => [v, []]));
for (const e of eco.values()) for (const p of e.parents ?? []) ecoChildren.get(p)?.push(e.value);
const ecoDirect = new Map<string, Node[]>([...eco.keys()].map((v) => [v, []]));
for (const { n } of nodes.values()) for (const ec of n.ecosystems ?? []) ecoDirect.get(ec)?.push(n);
const ecoSubtreeNodes = (v: string, seen = new Set<string>()): Node[] => {
  if (seen.has(v)) return [];
  seen.add(v);
  const out = [...(ecoDirect.get(v) ?? [])];
  for (const c of ecoChildren.get(v) ?? []) out.push(...ecoSubtreeNodes(c, seen));
  return out;
};
for (const e of eco.values()) {
  if ((e.parents ?? []).length === 0) continue;
  const ms = ecoSubtreeNodes(e.value);
  const hasConcrete = ms.some((m) => m.type !== "concept" && m.type !== "metric");
  if (ms.length > 0 && !hasConcrete) err(`ecosystems: ${e.value} 仅含概念/指标（纯学科伪生态请迁至 domains.json）`);
}

// ---------- 拓扑规则：id 去向、孤立节点、分类与领域、岗位方向 ----------
const allNodes = [...nodes.values()].map(({ n }) => n);
const dataIds = new Set(nodes.keys());
for (const message of [
  ...renameErrors(J(path.join(ROOT, "data", "renames.json")).entries, dataIds, new Set(onto.keys())),
  ...isolationErrors(allNodes, J(path.join(ROOT, "data", "isolated-nodes.json")).entries),
  ...categoryDomainErrors(allNodes, [...onto.values()], new Map([...dom.values()].map((e) => [e.value, e.parents ?? []]))),
  ...roleDirectionErrors(allNodes),
]) err(message);

// ---------- 许可文件 ----------
for (const f of ["LICENSE", "LICENSE-DATA.md"])
  if (!existsSync(path.join(ROOT, f))) err(`根目录缺少 ${f}`);

// ---------- 词表未引用告警 ----------
const closeAnc = (used: Set<string>, map: Map<string, TreeEntry>) => {
  const closure = new Set(used);
  const mark = (id: string) => {
    for (const p of map.get(id)?.parents ?? []) if (!closure.has(p)) { closure.add(p); mark(p); }
  };
  for (const u of used) mark(u);
  return closure;
};
const ecoClosure = closeAnc(usedEco, eco);
const domClosure = closeAnc(usedDom, dom);
for (const e of eco.values())
  if ((e.parents ?? []).length > 0 && !ecoClosure.has(e.value)) warn(`ecosystems: ${e.value} 未被引用`);
for (const d of dom.values())
  if ((d.parents ?? []).length > 0 && !domClosure.has(d.value)) warn(`domains: ${d.value} 未被引用`);
for (const g of tagSet) if (!usedTag.has(g)) warn(`tags: ${g} 未被引用`);

// ---------- 汇总 ----------
console.log(`节点 ${nodes.size} · 本体 ${onto.size} · 生态 ${eco.size} · 领域 ${dom.size} · 关系 ${Object.keys(rel).length}`);
if (warnings.length) {
  console.log(`警告 ${warnings.length} 条：`);
  for (const w of warnings.slice(0, 8)) console.log(`  ⚠ ${w}`);
  if (warnings.length > 8) console.log(`  …共 ${warnings.length} 条`);
}
if (errors.length) {
  console.error(`校验失败，错误 ${errors.length} 条：`);
  for (const e of errors.slice(0, 30)) console.error(`  ✗ ${e}`);
  if (errors.length > 30) console.error(`  …共 ${errors.length} 条`);
  process.exit(1);
}
console.log("校验通过");
