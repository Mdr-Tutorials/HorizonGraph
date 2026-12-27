import test from "node:test";
import assert from "node:assert/strict";
import {
  categoryDomainErrors, duplicateCandidates, isolatedNodes, isolationErrors, renameErrors, roleDirectionErrors, unregisteredRemovals,
  type RuleNode,
} from "../src/validate/topology-rules.js";

const node = (id: string, extra: Partial<RuleNode> = {}): RuleNode => ({ id, type: "concept", name: id, relations: [], ...extra });
const edge = (relation_type: string, target_id: string) => ({ relation_type, target_id });

test("retired ids cannot be reused, dangle or be registered twice", () => {
  const ids = new Set(["new", "reused"]);
  assert.deepEqual(renameErrors([{ from: "old", to: "new" }], ids, new Set()), []);
  assert.equal(renameErrors([{ from: "reused", to: "new" }], ids, new Set()).length, 1);
  assert.equal(renameErrors([{ from: "root", to: "new" }], ids, new Set(["root"])).length, 1);
  assert.equal(renameErrors([{ from: "old", to: "gone" }], ids, new Set()).length, 1);
  assert.equal(renameErrors([{ from: "old", to: "new" }, { from: "old", to: "new" }], ids, new Set()).length, 1);
});

test("a published id may only disappear when its destination is registered", () => {
  assert.deepEqual(unregisteredRemovals(["a", "b", "c"], new Set(["a"]), [{ from: "b", to: "a" }]), ["c"]);
});

test("isolated nodes need a written reason and stale entries are rejected", () => {
  const nodes = [node("a", { relations: [edge("uses", "b")] }), node("b"), node("alone", { relations: [edge("is_instance_of", "theory"), edge("governs", "theory")] })];
  assert.deepEqual(isolatedNodes(nodes), ["alone"]);
  assert.equal(isolationErrors(nodes, []).length, 1);
  assert.deepEqual(isolationErrors(nodes, [{ id: "alone", reason: "没有可证实的关系" }]), []);
  assert.equal(isolationErrors(nodes, [{ id: "alone", reason: " " }]).length, 1);
  assert.equal(isolationErrors(nodes, [{ id: "alone", reason: "x" }, { id: "a", reason: "x" }]).length, 1);
});

test("category members must share an expected domain, counting ancestor domains", () => {
  const parents = new Map<string, string[]>([["software", []], ["web", ["software"]], ["react-dev", ["web"]], ["security", []]]);
  const categories = [{ id: "frontend", expected_domains: ["web"] }, { id: "other" }];
  const inCategory = (id: string, domains: string[], category = "frontend") => node(id, { domains, relations: [edge("is_instance_of", category)] });
  assert.deepEqual(categoryDomainErrors([inCategory("react", ["react-dev"]), inCategory("stride", ["security"], "other")], categories, parents), []);
  assert.equal(categoryDomainErrors([inCategory("stride", ["security"])], categories, parents).length, 1);
  assert.equal(categoryDomainErrors([], [{ id: "frontend", expected_domains: ["typo"] }], parents).length, 1);
});

test("artifacts cannot use a career role while roles may use artifacts and other roles", () => {
  const role = (id: string, uses: string[]) => node(id, { relations: [edge("is_instance_of", "career-role"), ...uses.map((t) => edge("uses", t))] });
  assert.deepEqual(roleDirectionErrors([role("engineer", ["git", "lead"]), role("lead", []), node("git", { type: "tool" })]), []);
  assert.equal(roleDirectionErrors([role("engineer", []), node("git", { type: "tool", relations: [edge("uses", "engineer")] })]).length, 1);
});

test("duplicate review finds shared names across types and close text without shared names", () => {
  const nodes = [
    node("mitre-attack", { name: "MITRE ATT&CK", aliases: ["ATT&CK 框架"], summary: "组织攻击者战术和技术的知识库" }),
    node("mitre-attck", { name: "MITRE ATT&CK Framework", aliases: ["MITRE ATTCK"], type: "framework", summary: "攻击战术、技术和常见知识的攻防知识库" }),
    node("vectorization", { name: "Vectorization", aliases: ["向量化"], summary: "用 SIMD 指令并行执行多项运算" }),
    node("simd-vectorization", { name: "SIMD Vectorization", aliases: ["向量化计算"], summary: "单条 SIMD 指令对多个数据执行相同运算" }),
    node("postgresql", { name: "PostgreSQL", type: "product", summary: "关系型数据库" }),
  ];
  const mitre = duplicateCandidates(nodes, new Set(["mitre-attck"]), 1);
  assert.equal(mitre[0].other, "mitre-attack");
  assert.ok(mitre[0].shared.includes("mitreattck"));
  const simd = duplicateCandidates(nodes, new Set(["simd-vectorization"]), 1);
  assert.deepEqual(simd.map(({ other, shared }) => [other, shared]), [["vectorization", []]]);
  assert.deepEqual(duplicateCandidates(nodes, new Set()), []);
});
