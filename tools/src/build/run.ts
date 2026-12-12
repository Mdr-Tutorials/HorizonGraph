import { readdirSync, readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { encodeAdjacency, type GraphEdge } from "./adjacency.js";
import { createSearchIndex, SEARCH_ROUTING, searchLabel, type SearchRecord } from "./search-index.js";
import { completeDataRelease, generatedDataset, publishDataRelease } from "./release.js";

// 派生平面构建：前置 pnpm validate 通过。全部产物确定性排序，可重复构建。
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CONTRACTS = path.join(ROOT, "contracts");
const DATA = path.join(ROOT, "data");
const DIST = path.join(ROOT, "dist");
const renamesPath = path.join(DATA, "renames.json");
const datasetPath = path.join(ROOT, "web", "src", "generated", "dataset.ts");

const J = (p: string): any => JSON.parse(readFileSync(p, "utf8"));
const cachedJSON = (p: string): any => {
  try { return existsSync(p) ? J(p) : null; }
  catch { return null; } // 缓存损坏只能使重建发生，不能成为事实源错误。
};
const sha1 = (s: string | Buffer) => createHash("sha1").update(s).digest("hex");

const typesJ = J(path.join(CONTRACTS, "types.json"));
const relationsJ = J(path.join(CONTRACTS, "relations.json"));
const ontologyJ = J(path.join(CONTRACTS, "ontology.json"));
const ecoJ = J(path.join(CONTRACTS, "vocab", "ecosystems.json"));
const domJ = J(path.join(CONTRACTS, "vocab", "domains.json"));

function* walk(dir: string, ext = ".json"): Generator<string> {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) yield* walk(p, ext);
    else if (f.endsWith(ext)) yield p;
  }
}

// ---------- 增量：输入指纹（契约 + 数据 + 构建源码） ----------
const inputs: Record<string, string> = {};
for (const f of [...walk(CONTRACTS), ...walk(path.join(DATA, "nodes")), ...walk(path.join(ROOT, "tools", "src"), ".ts")])
  inputs[path.relative(ROOT, f).replaceAll("\\", "/")] = sha1(readFileSync(f, "utf8"));
if (existsSync(renamesPath)) inputs["data/renames.json"] = sha1(readFileSync(renamesPath, "utf8"));

const statePath = path.join(DIST, ".cache", "state.json");
const previousState = cachedJSON(statePath);
if (
  previousState &&
  completeDataRelease(DIST, previousState.dataVersion, datasetPath) &&
  existsSync(path.join(DIST, "fonts", "harmony-sc-400.woff2")) &&
  existsSync(path.join(DIST, "fonts", "harmony-sc-700.woff2")) &&
  JSON.stringify(previousState.inputs) === JSON.stringify(inputs)
) {
  console.log("输入无变化，跳过构建");
  process.exit(0);
}

const logicalResources = new Set<string>();
const rememberResource = (rel: string) => {
  if (
    /^(graph|search|l2|site|contracts-vocab)\//.test(rel) ||
    rel === "eco-vocab.json" ||
    rel === "dom-vocab.json" ||
    rel === "redirects.json"
  ) {
    logicalResources.add(rel);
  }
};
const write = (rel: string, data: unknown) => {
  const p = path.join(DIST, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  const s = typeof data === "string" ? data : JSON.stringify(data);
  writeFileSync(p, s.endsWith("\n") ? s : s + "\n");
  rememberResource(rel);
};
const writeBinary = (rel: string, data: Uint8Array) => {
  const p = path.join(DIST, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, data);
  rememberResource(rel);
};

// ---------- 加载与索引 ----------
const onto: any[] = ontologyJ.nodes;
const dataNodes: any[] = [];
for (const f of walk(path.join(DATA, "nodes"))) dataNodes.push(J(f));
dataNodes.sort((a, b) => (a.id < b.id ? -1 : 1));
const ontoMap = new Map(onto.map((o) => [o.id, o]));
const nodeMap = new Map(dataNodes.map((n) => [n.id, n]));

const allIds = [...ontoMap.keys(), ...nodeMap.keys()].sort();
const idx = new Map(allIds.map((id, i) => [id, i]));
// _subclass_of 为构建期从 ontology.parents[] 派生的本体父子关系，使本体树完整融入 CSR
const relKeys = [...Object.keys(relationsJ.relations), "_subclass_of"].sort();
const relIdx = new Map(relKeys.map((k, i) => [k, i]));

// ---------- 边表：[src_idx, rel_idx, tgt_idx, ctx_idx|-1]，上下文入池 ----------
const ctxPool = new Map<string, number>();
const ctxIdx = (c?: string) => {
  if (!c) return -1;
  if (!ctxPool.has(c)) ctxPool.set(c, ctxPool.size);
  return ctxPool.get(c)!;
};
const edges: GraphEdge[] = [];
for (const n of dataNodes)
  for (const e of n.relations ?? [])
    edges.push([idx.get(n.id)!, relIdx.get(e.relation_type)!, idx.get(e.target_id)!, ctxIdx(e.context)]);
for (const o of onto) {
  for (const e of o.relations ?? [])
    edges.push([idx.get(o.id)!, relIdx.get(e.relation_type)!, idx.get(e.target_id)!, ctxIdx(e.context)]);
  for (const p of (o.parents ?? []).slice().sort())
    edges.push([idx.get(o.id)!, relIdx.get("_subclass_of")!, idx.get(p)!, -1]);
}
edges.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
const contexts = [...ctxPool.entries()].sort((a, b) => a[1] - b[1]).map(([c]) => c);

// ---------- 预计算节点无向语义度（用于 popular 缺失时的中心度兜底排序） ----------
const instRelIdx = relIdx.get("is_instance_of")!;
const subRelIdx = relIdx.get("_subclass_of")!;
const semNeighbors: Set<number>[] = Array.from({ length: allIds.length }, () => new Set());
for (const [s, r, t] of edges) {
  if (r === instRelIdx || r === subRelIdx) continue;
  semNeighbors[s].add(t);
  semNeighbors[t].add(s);
}
const semDegrees = semNeighbors.map((s) => s.size);

// ---------- L0 记录（与 ids 对齐）：
// [0:name, 1:abbr, 2:type, 3:summary, 4:importance, 5:status, 6:first, 7:ecosystems, 8:kind, 9:level, 10:aliases, 11:official, 12:display_primary, 13:display_secondary, 14:popular, 15:degree, 16:domains]
const records = allIds.map((id, i) => {
  const o = ontoMap.get(id);
  if (o) return [o.name, "", "meta_concept", o.summary, o.importance ?? 0, "", "", [], 0, "", o.aliases ?? [], "", "", "", 0, semDegrees[i], []];
  const n = nodeMap.get(id)!;
  return [n.name, n.abbreviation ?? "", n.type, n.summary, n.importance, n.status, n.first_released ?? "", n.ecosystems ?? [], 1, n.abstraction_level ?? "", n.aliases ?? [], n.official_site ?? "", n.display_primary ?? "", n.display_secondary ?? "", n.popular ?? 0, semDegrees[i], n.domains ?? []];
});

// ---------- 反向索引：{ tgt_idx: [[rel_idx, src_idx, ctx_idx], ...] } ----------
const reverseRaw: Record<string, number[][]> = {};
for (const [s, r, t, c] of edges) (reverseRaw[String(t)] ??= []).push([r, s, c]);
const reverse: Record<string, number[][]> = {};
for (const k of Object.keys(reverseRaw).sort()) {
  reverse[k] = reverseRaw[k].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

// ---------- version_of 折叠（搜索用）；版本节点不进分类实例与生态/领域成员列表 ----------
const vOf = new Map<number, number>();
for (const n of dataNodes)
  for (const e of n.relations ?? [])
    if (e.relation_type === "version_of") vOf.set(idx.get(n.id)!, idx.get(e.target_id)!);
const isVersion = (i: number) => vOf.has(i);

// ---------- 搜索分片：[idx, id, name, abbr, aliases, type, importance, version_parent_idx, popular] ----------
const SHARDS = 16;
const shards: any[][] = Array.from({ length: SHARDS }, () => []);
for (const n of dataNodes) {
  const i = idx.get(n.id)!;
  shards[parseInt(sha1(n.id)[0], 16)].push([
    i, n.id, n.name, n.abbreviation ?? "", n.aliases ?? [], n.type, n.importance, vOf.get(i) ?? -1, n.popular ?? 0,
  ]);
}
for (const s of shards) s.sort((a, b) => (a[1] < b[1] ? -1 : 1));

// ---------- 可路由搜索：词条(1) + 本体分类(0) + 生态圈(2) + 学科领域(3) ----------
const ecoEntries: any[] = ecoJ.entries;
const domEntries: any[] = domJ.entries;

const searchRecords: SearchRecord[] = allIds.map((id, i) => {
  const o = ontoMap.get(id);
  const n = o ?? nodeMap.get(id)!;
  const type = o ? "meta_concept" : n.type;
  const aliases: string[] = n.aliases ?? [];
  const label = searchLabel(n.name, n.abbreviation ?? "", aliases, n.display_primary ?? "", n.display_secondary ?? "", type);
  return {
    idx: i, id, name: n.name, abbr: n.abbreviation ?? "", aliases, type,
    importance: n.importance ?? 0, parent: vOf.get(i) ?? -1,
    primary: label.primary, secondary: label.secondary,
    realm: o ? "conceptual" : typesJ.types[type].realm, kind: o ? 0 : 1,
  };
});
let navCursor = allIds.length;
for (const e of [...ecoEntries].sort((a, b) => (a.value < b.value ? -1 : 1))) {
  searchRecords.push({
    idx: navCursor++, id: e.value, name: e.en ?? e.value, abbr: "", aliases: [e.zh].filter(Boolean),
    type: "ecosystem", importance: (e.parents ?? []).length === 0 ? 5 : 4, parent: -1,
    primary: e.zh || e.value, secondary: e.en ?? "", realm: "technical", kind: 2,
  });
}
for (const d of [...domEntries].sort((a, b) => (a.value < b.value ? -1 : 1))) {
  searchRecords.push({
    idx: navCursor++, id: d.value, name: d.en ?? d.value, abbr: "", aliases: [d.zh].filter(Boolean),
    type: "domain", importance: (d.parents ?? []).length === 0 ? 5 : 4, parent: -1,
    primary: d.zh || d.value, secondary: d.en ?? "", realm: "conceptual", kind: 3,
  });
}
const routedSearch = createSearchIndex(searchRecords);
write("search/routing.json", SEARCH_ROUTING);
for (let s = 0; s < SHARDS; s++) {
  write(`search/records-${s.toString(16)}.json`, routedSearch.records[s]);
  write(`search/postings-${s.toString(16)}.json`, routedSearch.postings[s]);
}

// ---------- 分类树与直属/子树聚合实例 ----------
const effMemo = new Map<string, string[]>();
const eff = (id: string): string[] => {
  if (effMemo.has(id)) return effMemo.get(id)!;
  const o = ontoMap.get(id)!;
  let out: string[];
  if (o.entity_type) out = Array.isArray(o.entity_type) ? o.entity_type : [o.entity_type];
  else {
    const s = new Set<string>();
    for (const p of o.parents ?? []) for (const t of eff(p)) s.add(t);
    out = [...s].sort();
  }
  effMemo.set(id, out);
  return out;
};
const ontoChildrenMap = new Map<string, string[]>(onto.map((o) => [o.id, []]));
for (const o of onto) for (const p of o.parents ?? []) ontoChildrenMap.get(p)?.push(o.id);
const directInstByOnto = new Map<string, number[]>(onto.map((o) => [o.id, []]));
for (const n of dataNodes) {
  const ni = idx.get(n.id)!;
  if (isVersion(ni)) continue;
  for (const e of n.relations ?? [])
    if (e.relation_type === "is_instance_of" && directInstByOnto.has(e.target_id))
      directInstByOnto.get(e.target_id)!.push(ni);
}
const rankMember = (a: number, b: number) =>
  (records[b][14] as number) - (records[a][14] as number) ||
  (records[b][15] as number) - (records[a][15] as number) ||
  (records[b][4] as number) - (records[a][4] as number) ||
  (allIds[a] < allIds[b] ? -1 : 1);

const subtreeInstOf = (id: string): number[] => {
  const s = new Set<number>(directInstByOnto.get(id) ?? []);
  const stack = [...(ontoChildrenMap.get(id) ?? [])];
  const seen = new Set<string>([id]);
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    for (const x of directInstByOnto.get(c) ?? []) s.add(x);
    for (const gc of ontoChildrenMap.get(c) ?? []) stack.push(gc);
  }
  return [...s].sort(rankMember);
};

const taxonomy = onto.map((o) => {
  const direct = [...new Set(directInstByOnto.get(o.id) ?? [])].sort(rankMember);
  const all = subtreeInstOf(o.id);
  return {
    id: o.id,
    name: o.name,
    zh: o.aliases?.[0] ?? "",
    summary: o.summary,
    parents: (o.parents ?? []).slice().sort(),
    entity_types: eff(o.id),
    instances: direct,
    all_instances: all,
    direct_count: direct.length,
    total_count: all.length,
  };
});

// ---------- 通用 DAG 树形词表聚合与无丢链路径构建（修复原 chainsOf 共享 seen 集合 Bug） ----------
function buildTreeVocabArtifacts(
  entries: any[],
  field: "ecosystems" | "domains",
  siteDir: string,
  nodeChainsPath: string,
  vocabOut: string,
  vocabCopy: string,
) {
  const membersOf: Record<string, number[]> = {};
  for (const n of dataNodes)
    if (!isVersion(idx.get(n.id)!))
      for (const v of n[field] ?? []) (membersOf[v] ??= []).push(idx.get(n.id)!);

  const descendants = (v: string): string[] => {
    const out: string[] = [];
    const seen = new Set<string>([v]);
    const grow = (x: string) => {
      for (const e of entries)
        if ((e.parents ?? []).includes(x) && !seen.has(e.value)) {
          seen.add(e.value);
          out.push(e.value);
          grow(e.value);
        }
    };
    grow(v);
    return out;
  };

  for (const e of entries) {
    const children = entries
      .filter((x) => (x.parents ?? []).includes(e.value))
      .map((x) => x.value)
      .sort();
    let members = [...(membersOf[e.value] ?? [])];
    for (const d of descendants(e.value)) members.push(...(membersOf[d] ?? []));
    members = [...new Set(members)].sort(rankMember);
    write(`${siteDir}/${e.value}.json`, {
      value: e.value,
      en: e.en ?? "",
      zh: e.zh,
      blurb: e.blurb ?? "",
      maintainers: e.maintainers ?? [],
      parents: (e.parents ?? []).slice().sort(),
      children,
      members,
      member_count: members.length,
    });
  }

  // 每条递归分支使用独立的 pathSeen 拷贝，避免菱形 DAG 静默丢失合法祖先链
  const parentsMap: Record<string, string[]> = {};
  for (const e of entries) parentsMap[e.value] = (e.parents ?? []).slice().sort();
  const chainsOf = (v: string, pathSeen = new Set<string>([v])): string[][] => {
    const ps = parentsMap[v] ?? [];
    if (ps.length === 0) return [[v]];
    const out: string[][] = [];
    for (const p of ps) {
      if (pathSeen.has(p)) continue;
      const nextSeen = new Set(pathSeen);
      nextSeen.add(p);
      for (const chain of chainsOf(p, nextSeen)) out.push([...chain, v]);
    }
    return out;
  };

  const nodeChains: string[][][] = Array.from({ length: allIds.length }, () => []);
  for (const n of dataNodes) {
    const chains: string[][] = [];
    const seenChain = new Set<string>();
    for (const v of n[field] ?? [])
      for (const chain of chainsOf(v)) {
        const key = chain.join(">");
        if (!seenChain.has(key)) {
          seenChain.add(key);
          chains.push(chain);
        }
      }
    nodeChains[idx.get(n.id)!] = chains;
  }
  write(nodeChainsPath, nodeChains);
  write(vocabOut, field === "ecosystems" ? ecoJ : domJ);
  write(vocabCopy, field === "ecosystems" ? ecoJ : domJ);
}

buildTreeVocabArtifacts(ecoEntries, "ecosystems", "site/ecosystems", "graph/node-ecosystems.json", "eco-vocab.json", "contracts-vocab/ecosystems.json");
buildTreeVocabArtifacts(domEntries, "domains", "site/domains", "graph/node-domains.json", "dom-vocab.json", "contracts-vocab/domains.json");

// ---------- 世界观图（五维骨架 + 十大生态 + 十一大学科 + 六层全栈统计） ----------
const anchors = onto.filter((o) => (o.parents ?? []).length === 0);
const anchorIdxs = new Set(anchors.map((a) => idx.get(a.id)!));
const metaEdges = edges
  .filter(([s, , t]) => anchorIdxs.has(s) && anchorIdxs.has(t))
  .map(([s, r, t]) => ({ from: allIds[s], relation: relKeys[r], to: allIds[t] }));

const levelCounts: Record<string, number> = {};
for (const n of dataNodes) {
  if (!isVersion(idx.get(n.id)!) && n.abstraction_level) {
    levelCounts[n.abstraction_level] = (levelCounts[n.abstraction_level] ?? 0) + 1;
  }
}
const levelLabels = typesJ.enums.AbstractionLevel as Record<string, string>;

write("site/worldview.json", {
  anchors: anchors.map((a) => ({
    id: a.id, name: a.name, zh: a.aliases?.[0] ?? "", entity_types: eff(a.id),
    total_count: subtreeInstOf(a.id).length,
  })),
  meta_edges: metaEdges,
  plate_edges: [
    { from: "meta-artifact", to: "ecosystem", label: "汇聚" },
    { from: "meta-organization", to: "ecosystem", label: "主导" },
  ],
  ecosystem_roots: ecoEntries
    .filter((e) => (e.parents ?? []).length === 0)
    .map((e) => ({ value: e.value, en: e.en, zh: e.zh })),
  domain_roots: domEntries
    .filter((d) => (d.parents ?? []).length === 0)
    .map((d) => ({ value: d.value, en: d.en, zh: d.zh })),
  abstraction_levels: Object.entries(levelLabels).map(([value, label]) => ({
    value, label, count: levelCounts[value] ?? 0,
  })),
});

// ---------- redirects 与汇总写出 ----------
write("redirects.json", existsSync(renamesPath) ? J(renamesPath) : { entries: [] });

write("graph/ids.json", allIds);
write("graph/nodes.json", records);
write("graph/edges.json", edges);
write("graph/reverse.json", reverse);
writeBinary("graph/adjacency.bin", encodeAdjacency(allIds.length, relKeys.length, edges));
const relDisplay: Record<string, { zh: string; en: string }> = {};
const relInverse: Record<string, string> = {};
for (const k of relKeys) {
  if (k === "_subclass_of") {
    relDisplay[k] = { zh: "父分类", en: "subclass of" };
    relInverse[k] = "子分类";
  } else {
    relDisplay[k] = relationsJ.display?.[k] ?? { zh: k, en: k };
    relInverse[k] = relationsJ.relations[k].inverse_display?.zh ?? k;
  }
}
const l2Shards: any[][] = Array.from({ length: SHARDS }, () => []);
for (const n of dataNodes) l2Shards[parseInt(sha1(n.id)[0], 16)].push([idx.get(n.id)!, n.description ?? null]);
for (const s of l2Shards) s.sort((a, b) => a[0] - b[0]);
write("graph/manifest.json", {
  format: 1,
  schema: typesJ.schema_version,
  relations: relKeys,
  relation_display: relDisplay,
  relation_inverse: relInverse,
  contexts,
  counts: (() => {
    const byType: Record<string, number> = {};
    for (const n of dataNodes) byType[n.type] = (byType[n.type] ?? 0) + 1;
    const byRelation: Record<string, number> = {};
    for (const [, r] of edges) {
      if (relKeys[r] === "_subclass_of") continue;
      byRelation[relKeys[r]] = (byRelation[relKeys[r]] ?? 0) + 1;
    }
    const desc = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));
    return {
      ids: allIds.length,
      data_nodes: dataNodes.length,
      ontology: onto.length,
      edges: edges.length,
      ecosystems: ecoEntries.length,
      domains: domEntries.length,
      by_type: desc(byType),
      by_relation: desc(byRelation),
    };
  })(),
});
for (let s = 0; s < SHARDS; s++) write(`l2/shard-${s.toString(16)}.json`, l2Shards[s]);
write("search/manifest.json", {
  shards: SHARDS,
  strategy: "sha1(id) 首个十六进制位",
  record: "[idx, id, name, abbr, aliases, type, importance, version_parent_idx, popular]",
  files: Array.from({ length: SHARDS }, (_, i) => `shard-${i.toString(16)}.json`),
});
shards.forEach((s, i) => write(`search/shard-${i.toString(16)}.json`, s));
write("site/taxonomy.json", taxonomy);

// ---------- 术语中文字体：HarmonyOS Sans SC 构建期子集化（charset 随数据派生） ----------
const UI_CHARS = "词条导航搜索官方父分类子分类父生态子生态父领域子领域学科成员实例主导未找到返回首页收起展开全部主题加载关系路径探索全栈分层理论硬件内核运行时框架应用血缘演进前置仅直属聚合核心度·—→←↔、。，；：？！（）【】《》";
let charsetBuf = "";
for (let c = 0x20; c <= 0x7e; c++) charsetBuf += String.fromCharCode(c);
const collect = (v: any): void => {
  if (typeof v === "string") charsetBuf += v;
  else if (Array.isArray(v)) v.forEach(collect);
  else if (v && typeof v === "object") Object.values(v).forEach(collect);
};
collect(dataNodes);
collect(onto);
collect(ecoEntries);
collect(domEntries);
collect(relDisplay);
collect(relInverse);
collect(levelLabels);
const charset = [...new Set(charsetBuf + UI_CHARS)].join("");
const fontCachePath = path.join(DIST, ".cache", "font.json");
if (cachedJSON(fontCachePath)?.sha !== sha1(charset) ||
  !existsSync(path.join(DIST, "fonts", "harmony-sc-400.woff2")) || !existsSync(path.join(DIST, "fonts", "harmony-sc-700.woff2"))) {
  const req = createRequire(import.meta.url);
  const pkgDir = path.dirname(req.resolve("@lobehub/webfont-harmony-sans-sc/package.json"));
  const { default: subsetFont } = await import("subset-font");
  for (const [file, weight] of [["Regular", "400"], ["Bold", "700"]] as const) {
    const src = readFileSync(path.join(pkgDir, "fonts", `HarmonyOS_Sans_SC_${file}.woff2`));
    const out = await subsetFont(src, charset, { targetFormat: "woff2" });
    const p = path.join(DIST, "fonts", `harmony-sc-${weight}.woff2`);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, out);
  }
  write(".cache/font.json", { sha: sha1(charset), chars: charset.length });
}

// ---------- 不可变数据发布：稳定入口钉住清单，资源按完整内容哈希寻址 ----------
const release = publishDataRelease(DIST, typesJ.schema_version, logicalResources);
mkdirSync(path.dirname(datasetPath), { recursive: true });
writeFileSync(datasetPath, generatedDataset(release));
write(".cache/state.json", { inputs, dataVersion: release.dataVersion });

let files = 0;
let bytes = 0;
for (const f of walk(DIST)) {
  files += 1;
  bytes += statSync(f).size;
}
console.log(
  `构建完成：节点 ${dataNodes.length} · 本体 ${onto.length} · 边 ${edges.length} · 生态页 ${ecoEntries.length} · 领域页 ${domEntries.length} · 文件 ${files} · ${(bytes / 1024).toFixed(1)} KB`
);
