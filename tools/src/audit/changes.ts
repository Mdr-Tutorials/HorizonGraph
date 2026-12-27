import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { duplicateCandidates, unregisteredRemovals, type RuleNode } from "../validate/topology-rules.js";

// 相对基线提交审查本次变更：id 消失须登记（失败），新节点的疑似重复列成人工复核清单（不失败）。
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const flag = process.argv.indexOf("--base");
const base = flag >= 0 ? process.argv[flag + 1] : "origin/main";
if (!base) throw new Error("--base 需要一个提交或分支名");

const dir = path.join(ROOT, "data", "nodes");
const nodes: RuleNode[] = readdirSync(dir).sort().flatMap((shard) =>
  readdirSync(path.join(dir, shard)).sort().map((file) => JSON.parse(readFileSync(path.join(dir, shard, file), "utf8"))));
const byId = new Map(nodes.map((node) => [node.id, node]));
const baseIds = new Set(execFileSync("git", ["-C", ROOT, "ls-tree", "-r", "--name-only", base, "--", "data/nodes"], { maxBuffer: 1 << 28 })
  .toString().split("\n").filter(Boolean).map((file) => path.posix.basename(file, ".json")));

const added = new Set(nodes.filter((node) => !baseIds.has(node.id)).map((node) => node.id));
const removed = unregisteredRemovals(baseIds, new Set(byId.keys()), JSON.parse(readFileSync(path.join(ROOT, "data", "renames.json"), "utf8")).entries);
console.log(`基线 ${base}：新增 ${added.size} 个节点`);

const candidates = duplicateCandidates(nodes, added);
if (candidates.length) {
  console.log("\n疑似重复，请逐条确认是否同一实体（! 表示名称或别名相同）：");
  for (const { id, other, shared, similarity } of candidates)
    console.log(`${shared.length ? "!" : " "} ${id} ~ ${other}  ${similarity.toFixed(2)}${shared.length ? `  同名: ${shared.join(", ")}` : ""}\n      ${byId.get(id)!.summary}\n      ${byId.get(other)!.summary}`);
}
if (removed.length) {
  console.error(`\n以下已发布 id 消失但未在 data/renames.json 登记去向：\n${removed.map((id) => `  ✗ ${id}`).join("\n")}`);
  process.exit(1);
}
