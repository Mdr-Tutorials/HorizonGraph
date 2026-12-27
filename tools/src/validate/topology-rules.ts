// 拓扑规则的纯函数实现：validate / audit 共用，单元测试直接覆盖。
export type RuleEdge = { relation_type: string; target_id: string; context?: string };
export type RuleNode = {
  id: string; type: string; name: string; abbreviation?: string; aliases?: string[];
  summary?: string; domains?: string[]; relations?: RuleEdge[];
};
export type RuleCategory = { id: string; expected_domains?: string[] };
export type Rename = { from: string; to: string };
export type IsolatedEntry = { id: string; reason: string };

/** renames.json：旧 id 永不复用，目标必须是现存数据节点。 */
export function renameErrors(entries: readonly Rename[], dataIds: ReadonlySet<string>, ontologyIds: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const { from, to } of entries) {
    if (seen.has(from)) errors.push(`renames: ${from} 重复登记`);
    seen.add(from);
    if (dataIds.has(from) || ontologyIds.has(from)) errors.push(`renames: 已退役的 id ${from} 不得重新使用`);
    if (!dataIds.has(to)) errors.push(`renames: ${from} 的目标 ${to} 不存在`);
  }
  return errors;
}

/** 已发布的 id 消失时，必须在 renames.json 登记去向。 */
export function unregisteredRemovals(baseIds: Iterable<string>, dataIds: ReadonlySet<string>, entries: readonly Rename[]): string[] {
  const renamed = new Set(entries.map((entry) => entry.from));
  return [...baseIds].filter((id) => !dataIds.has(id) && !renamed.has(id)).sort();
}

/** 没有数据节点间语义边的节点（分类挂载不算）。 */
export function isolatedNodes(nodes: readonly RuleNode[]): string[] {
  const ids = new Set(nodes.map((node) => node.id));
  const linked = new Set<string>();
  for (const node of nodes)
    for (const edge of node.relations ?? [])
      if (edge.relation_type !== "is_instance_of" && ids.has(edge.target_id)) { linked.add(node.id); linked.add(edge.target_id); }
  return [...ids].filter((id) => !linked.has(id)).sort();
}

/** 允许诚实的孤立节点，但要写明理由；登记过期同样报错，避免名单只增不减。 */
export function isolationErrors(nodes: readonly RuleNode[], entries: readonly IsolatedEntry[]): string[] {
  const isolated = new Set(isolatedNodes(nodes));
  const declared = new Set<string>();
  const errors: string[] = [];
  for (const { id, reason } of entries) {
    if (declared.has(id)) errors.push(`isolated-nodes: ${id} 重复登记`);
    declared.add(id);
    if (typeof reason !== "string" || !reason.trim()) errors.push(`isolated-nodes: ${id} 必须写明理由`);
    if (!isolated.has(id)) errors.push(`isolated-nodes: ${id} 已有语义边或不存在，请移除登记`);
  }
  for (const id of isolated)
    if (!declared.has(id)) errors.push(`孤立节点 ${id}：补一条真实关系，或在 data/isolated-nodes.json 写明理由；不要为连通性硬补边`);
  return errors;
}

/** 分类声明 expected_domains 时，成员的领域（含祖先）须至少命中一个。 */
export function categoryDomainErrors(nodes: readonly RuleNode[], categories: readonly RuleCategory[], domainParents: ReadonlyMap<string, readonly string[]>): string[] {
  const expected = new Map(categories.filter((c) => c.expected_domains?.length).map((c) => [c.id, c.expected_domains!]));
  const errors: string[] = [];
  for (const [category, domains] of expected)
    for (const domain of domains) if (!domainParents.has(domain)) errors.push(`ontology ${category}: expected_domains 未登记值 ${domain}`);
  for (const node of nodes) {
    const closure = new Set<string>();
    const stack = [...(node.domains ?? [])];
    while (stack.length) {
      const domain = stack.pop()!;
      if (closure.has(domain)) continue;
      closure.add(domain);
      stack.push(...(domainParents.get(domain) ?? []));
    }
    for (const edge of node.relations ?? []) {
      const domains = edge.relation_type === "is_instance_of" ? expected.get(edge.target_id) : undefined;
      if (domains && !domains.some((domain) => closure.has(domain)))
        errors.push(`${node.id}: 领域 [${(node.domains ?? []).join(", ")}] 与分类 ${edge.target_id} 不符（期望 ${domains.join(" / ")}）`);
    }
  }
  return errors;
}

/** 岗位使用工具，反过来不成立。 */
export function roleDirectionErrors(nodes: readonly RuleNode[]): string[] {
  const roles = new Set(nodes.filter((node) => (node.relations ?? []).some((e) => e.relation_type === "is_instance_of" && e.target_id === "career-role")).map((node) => node.id));
  return nodes.flatMap((node) => roles.has(node.id) ? [] : (node.relations ?? [])
    .filter((edge) => edge.relation_type === "uses" && roles.has(edge.target_id))
    .map((edge) => `${node.id}: 方向倒置 — ${node.id} 不会 uses 职业岗位 ${edge.target_id}；由岗位持有边，或删除`));
}

// ---------- 疑似重复：只产出人工复核清单，不构成失败（ADR-0018） ----------
export const nameKey = (value: string): string => value.normalize("NFKC").toLowerCase().replace(/[\s\-_./()（）&'’·:：]+/g, "");
const namesOf = (node: RuleNode) => [node.name, node.abbreviation ?? "", ...(node.aliases ?? []), node.id].map(nameKey).filter(Boolean);

export type DuplicateCandidate = { id: string; other: string; shared: string[]; similarity: number };

/** focus 中每个节点：与全图同名/同别名的节点，加上文本最相近且相似度不低于 floor 的至多 neighbours 个节点。 */
export function duplicateCandidates(nodes: readonly RuleNode[], focus: ReadonlySet<string>, neighbours = 3, floor = 0.15): DuplicateCandidate[] {
  const grams = nodes.map((node) => {
    const counts = new Map<string, number>();
    const text = Array.from([node.name, node.abbreviation ?? "", ...(node.aliases ?? []), node.summary ?? ""].join(" ").normalize("NFKC").toLowerCase());
    for (let size = 1; size <= 3; size++)
      for (let i = 0; i + size <= text.length; i++) {
        const gram = text.slice(i, i + size).join("");
        if (gram.trim()) counts.set(gram, (counts.get(gram) ?? 0) + 1);
      }
    return counts;
  });
  const frequency = new Map<string, number>();
  for (const counts of grams) for (const gram of counts.keys()) frequency.set(gram, (frequency.get(gram) ?? 0) + 1);
  const weigh = (gram: string, count: number) => (1 + Math.log(count)) * Math.log(1 + nodes.length / frequency.get(gram)!);
  const norms = grams.map((counts) => Math.sqrt([...counts].reduce((sum, [gram, count]) => sum + weigh(gram, count) ** 2, 0)) || 1);
  const names = nodes.map((node) => new Set(namesOf(node)));
  const out: DuplicateCandidate[] = [];
  nodes.forEach((node, i) => {
    if (!focus.has(node.id)) return;
    const scored = nodes.map((other, j) => {
      if (i === j) return null;
      let dot = 0;
      for (const [gram, count] of grams[i]) {
        const match = grams[j].get(gram);
        if (match) dot += weigh(gram, count) * weigh(gram, match);
      }
      return { id: node.id, other: other.id, shared: [...names[i]].filter((name) => names[j].has(name)), similarity: dot / (norms[i] * norms[j]) };
    }).filter((x): x is DuplicateCandidate => x !== null).sort((a, b) => b.similarity - a.similarity || (a.other < b.other ? -1 : 1));
    out.push(...scored.filter((candidate, rank) => candidate.shared.length > 0 || (rank < neighbours && candidate.similarity >= floor)));
  });
  return out;
}
