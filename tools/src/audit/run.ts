import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CONTRACTS = path.join(ROOT, "contracts");
const DATA_NODES = path.join(ROOT, "data", "nodes");
const J = (p: string): any => JSON.parse(readFileSync(p, "utf8"));

const typesJ = J(path.join(CONTRACTS, "types.json"));
const relationsJ = J(path.join(CONTRACTS, "relations.json"));
const ontologyJ = J(path.join(CONTRACTS, "ontology.json"));
const ecoJ = J(path.join(CONTRACTS, "vocab", "ecosystems.json"));
const domJ = J(path.join(CONTRACTS, "vocab", "domains.json"));

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const f of readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (f.endsWith(".json")) out.push(p);
  }
  return out;
}

const dataNodes: any[] = walk(DATA_NODES).map((f) => J(f));
const nodeMap = new Map<string, any>(dataNodes.map((n) => [n.id, n]));
const ontoNodes: any[] = ontologyJ.nodes;
const ontoMap = new Map<string, any>(ontoNodes.map((o) => [o.id, o]));
const relSpec: Record<string, any> = relationsJ.relations;
const ecoEntries: any[] = ecoJ.entries;
const ecoMap = new Map<string, any>(ecoEntries.map((e) => [e.value, e]));
const domEntries: any[] = domJ.entries;

const semEdges: { src: string; rel: string; tgt: string; ctx: string }[] = [];
let classificationEdges = 0;
let totalEdges = 0;
const verSet = new Set<string>();
const nodeCats = new Map<string, string[]>(dataNodes.map((n) => [n.id, []]));

for (const n of dataNodes) {
  for (const e of n.relations ?? []) {
    totalEdges++;
    if (e.relation_type === "is_instance_of") {
      classificationEdges++;
      nodeCats.get(n.id)!.push(e.target_id);
      continue;
    }
    if (e.relation_type === "version_of") verSet.add(n.id);
    if (!ontoMap.has(e.target_id) && nodeMap.has(e.target_id)) {
      semEdges.push({ src: n.id, rel: e.relation_type, tgt: e.target_id, ctx: e.context ?? "" });
    }
  }
}
for (const o of ontoNodes) totalEdges += (o.relations ?? []).length;

// 1. Connectivity
const adj = new Map<string, Set<string>>(dataNodes.map((n) => [n.id, new Set()]));
for (const e of semEdges) {
  adj.get(e.src)!.add(e.tgt);
  adj.get(e.tgt)!.add(e.src);
}

const degs = dataNodes.map((n) => adj.get(n.id)!.size).sort((a, b) => a - b);
const avgSemDeg = degs.reduce((a, b) => a + b, 0) / Math.max(1, degs.length);
const medianSemDeg = degs[Math.floor(degs.length / 2)] ?? 0;
const orphans = dataNodes.filter((n) => adj.get(n.id)!.size === 0);
const imp4Orphans = orphans.filter((n) => n.importance >= 4);
const pendants = dataNodes.filter((n) => adj.get(n.id)!.size === 1);

const visited = new Set<string>();
const comps: string[][] = [];
for (const n of dataNodes) {
  if (visited.has(n.id)) continue;
  const comp: string[] = [];
  const q = [n.id];
  visited.add(n.id);
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    comp.push(u);
    for (const v of adj.get(u)!) {
      if (!visited.has(v)) { visited.add(v); q.push(v); }
    }
  }
  comps.push(comp);
}
comps.sort((a, b) => b.length - a.length);
const lcc = comps[0] ?? [];
const multiNodeIslands = comps.slice(1).filter((c) => c.length >= 2);

// Sampled avg shortest path & diameter on LCC
let distSum = 0, distPairs = 0, diameterLB = 0;
const step = Math.max(1, Math.floor(lcc.length / 200));
for (let i = 0; i < lcc.length; i += step) {
  const start = lcc[i];
  const dist = new Map<string, number>([[start, 0]]);
  const q = [start];
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    const du = dist.get(u)!;
    for (const v of adj.get(u)!) {
      if (!dist.has(v)) {
        const dv = du + 1;
        dist.set(v, dv);
        q.push(v);
        distSum += dv;
        distPairs++;
        if (dv > diameterLB) diameterLB = dv;
      }
    }
  }
}
const avgShortestPath = distPairs ? distSum / distPairs : 0;

// Bridge count in LCC (iterative Tarjan)
let bridgeCount = 0;
let lccEdges = 0;
if (lcc.length > 0) {
  const lccSet = new Set(lcc);
  lccEdges = semEdges.filter((e) => lccSet.has(e.src) && lccSet.has(e.tgt)).length;
  const disc = new Map<string, number>(), low = new Map<string, number>(), par = new Map<string, string | null>();
  let timer = 0;
  const stack: [string, string[], number][] = [[lcc[0], [...adj.get(lcc[0])!], 0]];
  disc.set(lcc[0], ++timer); low.set(lcc[0], timer); par.set(lcc[0], null);
  while (stack.length) {
    const top = stack[stack.length - 1];
    const [u, nbrs, idx] = top;
    if (idx < nbrs.length) {
      top[2]++;
      const v = nbrs[idx];
      if (!disc.has(v)) {
        par.set(v, u); disc.set(v, ++timer); low.set(v, timer);
        stack.push([v, [...adj.get(v)!], 0]);
      } else if (v !== par.get(u)) {
        low.set(u, Math.min(low.get(u)!, disc.get(v)!));
      }
    } else {
      stack.pop();
      const p = par.get(u);
      if (p != null) {
        low.set(p, Math.min(low.get(p)!, low.get(u)!));
        if (low.get(u)! > disc.get(p)!) bridgeCount++;
      }
    }
  }
}
const bridgeRatio = lccEdges ? bridgeCount / lccEdges : 0;

// 2. Ontology balance
const ontoChildren = new Map<string, string[]>(ontoNodes.map((o) => [o.id, []]));
for (const o of ontoNodes) for (const p of o.parents ?? []) ontoChildren.get(p)?.push(o.id);
const ontoDirect = new Map<string, number>(ontoNodes.map((o) => [o.id, 0]));
for (const cats of nodeCats.values()) for (const c of cats) ontoDirect.set(c, (ontoDirect.get(c) ?? 0) + 1);

function ontoSubtreeCount(id: string): number {
  let total = ontoDirect.get(id) ?? 0;
  const stack = [...(ontoChildren.get(id) ?? [])];
  const seen = new Set<string>([id]);
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    total += ontoDirect.get(c) ?? 0;
    for (const gc of ontoChildren.get(c) ?? []) stack.push(gc);
  }
  return total;
}

const emptyOnto = ontoNodes.filter((o) => (o.parents ?? []).length > 0 && ontoSubtreeCount(o.id) === 0).map((o) => o.id);
const theoryChildren = ontoChildren.get("theory")?.length ?? 0;
const theoryDirect = ontoDirect.get("theory") ?? 0;
const maxNonAnchorFanout = Math.max(0, ...ontoNodes.filter((o) => (o.parents ?? []).length > 0).map((o) => ontoChildren.get(o.id)!.length));
const artifactRootsEmpty = ["tool", "library", "framework", "language", "organization", "person"]
  .filter((id) => (ontoChildren.get(id)?.length ?? 0) === 0);

function ontoAncestors(id: string): Set<string> {
  const s = new Set<string>();
  const st = [...(ontoMap.get(id)?.parents ?? [])];
  while (st.length) {
    const p = st.pop()!;
    if (!s.has(p)) { s.add(p); for (const gp of ontoMap.get(p)?.parents ?? []) st.push(gp); }
  }
  return s;
}
let redundantInstCount = 0;
for (const cats of nodeCats.values()) {
  if (cats.length < 2) continue;
  for (const c of cats) {
    const ancs = ontoAncestors(c);
    for (const c2 of cats) if (c !== c2 && ancs.has(c2)) redundantInstCount++;
  }
}

// 3. Three-axis orthogonality
const ecoChildren = new Map<string, string[]>(ecoEntries.map((e) => [e.value, []]));
for (const e of ecoEntries) for (const p of e.parents ?? []) ecoChildren.get(p)?.push(e.value);
const ecoMembers = new Map<string, any[]>(ecoEntries.map((e) => [e.value, []]));
for (const n of dataNodes) if (!verSet.has(n.id)) for (const ec of n.ecosystems ?? []) ecoMembers.get(ec)?.push(n);
function ecoSubtree(v: string): any[] {
  const s = new Set<any>(ecoMembers.get(v) ?? []);
  const st = [...(ecoChildren.get(v) ?? [])];
  const seen = new Set<string>([v]);
  while (st.length) {
    const c = st.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    for (const m of ecoMembers.get(c) ?? []) s.add(m);
    for (const gc of ecoChildren.get(c) ?? []) st.push(gc);
  }
  return [...s];
}
const pureConceptEcos: string[] = [];
const noIndustrialEcos: string[] = [];
for (const e of ecoEntries) {
  if (!(e.parents ?? []).length) continue;
  const ms = ecoSubtree(e.value);
  const tech = ms.filter((m) => !["concept", "metric", "organization", "person"].includes(m.type)).length;
  const ind = ms.filter((m) => m.type === "organization" || m.type === "person").length;
  if (tech === 0 && ind === 0) pureConceptEcos.push(e.value);
  if (ind === 0) noIndustrialEcos.push(e.value);
}
const ontoSlugs = new Set(ontoNodes.map((o) => o.id.replace(/-concept$|-method$|-specification$|-metric$|-format$/, "")));
const ecoSlugs = new Set(ecoEntries.map((e) => e.value.replace(/-ecosystem$/, "")));
const domSlugs = new Set(domEntries.map((d) => d.value));
const tripleOverlap = [...domSlugs].filter((d) => ecoSlugs.has(d) && ontoSlugs.has(d));

// 4. Vertical stack, evolution & metadata
const withLevel = dataNodes.filter((n) => !!n.abstraction_level).length;
const withPop = dataNodes.filter((n) => typeof n.popular === "number" && n.popular > 0).length;
const withDate = dataNodes.filter((n) => !!n.first_released).length;
const imp45 = dataNodes.filter((n) => n.importance >= 4).length;

let kernelHardwareEdges = 0;
let evolvedFromCount = 0;
let prereqCount = 0;
let usesCount = 0;
let conceptUsesArtifact = 0;
let symmetricLexViolations = 0;
const artifactTypes = new Set(["tool", "library", "framework", "product", "model_family"]);
const usesSet = new Set<string>();
const pairMap = new Map<string, { src: string; rel: string; tgt: string }[]>();

for (const e of semEdges) {
  const s = nodeMap.get(e.src)!, t = nodeMap.get(e.tgt)!;
  if ((s.abstraction_level === "kernel_os" && t.abstraction_level === "hardware") ||
      (s.abstraction_level === "hardware" && t.abstraction_level === "kernel_os")) kernelHardwareEdges++;
  if (e.rel === "evolved_from") evolvedFromCount++;
  if (e.rel === "prerequisite_of") prereqCount++;
  if (e.rel === "uses") {
    usesCount++;
    usesSet.add(`${e.src}|${e.tgt}`);
    const isCareerRole = (nodeCats.get(e.src) ?? []).includes("career-role");
    if ((s.type === "concept" || s.type === "metric") && !isCareerRole && artifactTypes.has(t.type)) conceptUsesArtifact++;
  }
  if (relSpec[e.rel]?.symmetric && e.src > e.tgt) symmetricLexViolations++;
  const [a, b] = e.src < e.tgt ? [e.src, e.tgt] : [e.tgt, e.src];
  const key = `${a}|${b}`;
  if (!pairMap.has(key)) pairMap.set(key, []);
  pairMap.get(key)!.push(e);
}

let usesMutualCycles = 0;
for (const e of semEdges) {
  if (e.rel === "uses" && e.src < e.tgt && usesSet.has(`${e.tgt}|${e.src}`)) usesMutualCycles++;
}

let redundantPairCollisions = 0;
for (const list of pairMap.values()) {
  if (list.length < 2) continue;
  const rels = new Set(list.map((x) => x.rel));
  if ((rels.has("developed_by") && rels.has("provides")) ||
      (rels.has("part_of") && rels.has("uses")) ||
      (rels.has("implements") && rels.has("uses")) ||
      (rels.has("governs") && rels.has("uses"))) redundantPairCollisions++;
}

// Duplicate (type, normalizedName)
const nameBuckets = new Map<string, string[]>();
for (const n of dataNodes) {
  const k = `${n.type}:${String(n.name).trim().toLowerCase()}`;
  if (!nameBuckets.has(k)) nameBuckets.set(k, []);
  nameBuckets.get(k)!.push(n.id);
}
const duplicateNames = [...nameBuckets.entries()].filter(([, ids]) => ids.length > 1);

const report = {
  scale: {
    data_nodes: dataNodes.length,
    ontology_nodes: ontoNodes.length,
    ecosystems: ecoEntries.length,
    domains: domEntries.length,
    relation_types: Object.keys(relSpec).length,
    total_edges: totalEdges,
    classification_edges: classificationEdges,
    semantic_edges: semEdges.length,
  },
  connectivity: {
    avg_semantic_degree: Number(avgSemDeg.toFixed(2)),
    median_semantic_degree: medianSemDeg,
    wcc_count: comps.length,
    lcc_size: lcc.length,
    lcc_pct: Number(((lcc.length / Math.max(1, dataNodes.length)) * 100).toFixed(1)),
    multi_node_islands: multiNodeIslands.length,
    island_nodes_pct: Number(((multiNodeIslands.reduce((sum, c) => sum + c.length, 0) / Math.max(1, dataNodes.length)) * 100).toFixed(2)),
    orphans_total: orphans.length,
    orphan_pct: Number(((orphans.length / Math.max(1, dataNodes.length)) * 100).toFixed(1)),
    orphans_imp4_plus: imp4Orphans.length,
    pendants_deg1: pendants.length,
    avg_shortest_path_lcc: Number(avgShortestPath.toFixed(2)),
    diameter_lb_lcc: diameterLB,
    bridge_pct_lcc: Number((bridgeRatio * 100).toFixed(1)),
  },
  ontology: {
    theory_children: theoryChildren,
    theory_direct_instances: theoryDirect,
    max_non_anchor_fanout: maxNonAnchorFanout,
    artifact_roots_with_zero_children: artifactRootsEmpty,
    empty_categories: emptyOnto,
    redundant_ancestor_is_instance_of: redundantInstCount,
  },
  axes: {
    triple_slug_overlap_count: tripleOverlap.length,
    pure_concept_ecosystems: pureConceptEcos,
    zero_industrial_ecosystems_count: noIndustrialEcos.length,
  },
  stack_and_evolution: {
    abstraction_level_pct: Number(((withLevel / Math.max(1, dataNodes.length)) * 100).toFixed(1)),
    kernel_hardware_edges: kernelHardwareEdges,
    evolved_from_edges: evolvedFromCount,
    prerequisite_of_edges: prereqCount,
    popular_pct: Number(((withPop / Math.max(1, dataNodes.length)) * 100).toFixed(1)),
    first_released_pct: Number(((withDate / Math.max(1, dataNodes.length)) * 100).toFixed(1)),
    importance_4_5_pct: Number(((imp45 / Math.max(1, dataNodes.length)) * 100).toFixed(1)),
  },
  relation_quality: {
    uses_pct: Number(((usesCount / Math.max(1, semEdges.length)) * 100).toFixed(1)),
    uses_mutual_2cycles: usesMutualCycles,
    concept_uses_artifact: conceptUsesArtifact,
    symmetric_lex_violations: symmetricLexViolations,
    redundant_pair_collisions: redundantPairCollisions,
    same_type_duplicate_names: duplicateNames,
  },
};

const args = new Set(process.argv.slice(2));
if (args.has("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("=== HorizonGraph Topology Audit ===");
  console.log(`规模: 节点 ${report.scale.data_nodes} · 本体 ${report.scale.ontology_nodes} · 生态 ${report.scale.ecosystems} · 领域 ${report.scale.domains} · 关系 ${report.scale.relation_types} · 语义边 ${report.scale.semantic_edges}`);
  console.log(`连通: LCC ${report.connectivity.lcc_pct}% (${report.connectivity.lcc_size}) · WCC ${report.connectivity.wcc_count} · 多节点孤岛 ${report.connectivity.multi_node_islands} · 孤点 ${report.connectivity.orphans_total} (${report.connectivity.orphan_pct}%, imp>=4: ${report.connectivity.orphans_imp4_plus})`);
  console.log(`形态: 均度 ${report.connectivity.avg_semantic_degree} (中位 ${report.connectivity.median_semantic_degree}) · 均值最短路 ${report.connectivity.avg_shortest_path_lcc} · 直径下界 ${report.connectivity.diameter_lb_lcc} · 桥边 ${report.connectivity.bridge_pct_lcc}%`);
  console.log(`本体: theory 子类 ${report.ontology.theory_children} / 直挂 ${report.ontology.theory_direct_instances} · 最大扇出 ${report.ontology.max_non_anchor_fanout} · 空类 ${report.ontology.empty_categories.length} · 冗余挂载 ${report.ontology.redundant_ancestor_is_instance_of} · 空心根 [${report.ontology.artifact_roots_with_zero_children.join(",")}]`);
  console.log(`三轴: 三胞胎重叠 ${report.axes.triple_slug_overlap_count} · 纯概念伪生态 ${report.axes.pure_concept_ecosystems.length} · 无产业主体生态 ${report.axes.zero_industrial_ecosystems_count}`);
  console.log(`纵深: 栈层覆盖 ${report.stack_and_evolution.abstraction_level_pct}% · kernel↔hw 边 ${report.stack_and_evolution.kernel_hardware_edges} · evolved_from ${report.stack_and_evolution.evolved_from_edges} · prerequisite_of ${report.stack_and_evolution.prerequisite_of_edges}`);
  console.log(`信号: popular ${report.stack_and_evolution.popular_pct}% · first_released ${report.stack_and_evolution.first_released_pct}% · imp 4-5 占比 ${report.stack_and_evolution.importance_4_5_pct}%`);
  console.log(`边质: uses 占比 ${report.relation_quality.uses_pct}% · uses 互指 ${report.relation_quality.uses_mutual_2cycles} · 概念uses工件 ${report.relation_quality.concept_uses_artifact} · 对称逆序 ${report.relation_quality.symmetric_lex_violations} · 重叠边对 ${report.relation_quality.redundant_pair_collisions} · 同类重名 ${report.relation_quality.same_type_duplicate_names.length}`);
}

if (args.has("--ci")) {
  const failures: string[] = [];
  if (report.ontology.empty_categories.length > 0) failures.push(`存在空本体分类: ${report.ontology.empty_categories.join(", ")}`);
  if (report.ontology.redundant_ancestor_is_instance_of > 0) failures.push(`存在祖先冗余 is_instance_of: ${report.ontology.redundant_ancestor_is_instance_of}`);
  if (report.ontology.artifact_roots_with_zero_children.length > 0) failures.push(`存在无子分类的实体根: ${report.ontology.artifact_roots_with_zero_children.join(", ")}`);
  if (report.ontology.theory_children > 15) failures.push(`theory 扇出过大: ${report.ontology.theory_children} > 15`);
  if (report.axes.pure_concept_ecosystems.length > 0) failures.push(`存在纯概念伪生态: ${report.axes.pure_concept_ecosystems.join(", ")}`);
  if (report.relation_quality.symmetric_lex_violations > 0) failures.push(`对称关系存在字典序逆序: ${report.relation_quality.symmetric_lex_violations}`);
  if (report.relation_quality.uses_mutual_2cycles > 0) failures.push(`uses 存在双向互指: ${report.relation_quality.uses_mutual_2cycles}`);
  if (report.relation_quality.concept_uses_artifact > 0) failures.push(`存在概念 uses 具体工件方向倒置: ${report.relation_quality.concept_uses_artifact}`);
  if (report.relation_quality.redundant_pair_collisions > 0) failures.push(`存在语义重叠双存边对: ${report.relation_quality.redundant_pair_collisions}`);
  // 孤立节点由 validate 按 data/isolated-nodes.json 登记把关，不在此按数量失败，避免诱导硬补边。
  // 小孤岛可以是如实的（如彼此可比选的几家机构），按占比把关，避免为固定个数硬补边。
  if (report.connectivity.island_nodes_pct > 1) failures.push(`多节点孤岛内的节点占比过高: ${report.connectivity.island_nodes_pct}% > 1%`);
  if (report.connectivity.lcc_pct < 95) failures.push(`LCC 覆盖率偏低: ${report.connectivity.lcc_pct}% < 95%`);
  if (failures.length) {
    console.error("\n拓扑门禁未通过:");
    for (const f of failures) console.error(`  ✗ ${f}`);
    process.exit(1);
  }
  console.log("\n拓扑门禁通过");
}
