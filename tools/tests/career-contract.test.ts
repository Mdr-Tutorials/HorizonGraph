import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const json = (name: string): any => JSON.parse(readFileSync(path.join(root, name), "utf8"));
const nodeFiles = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const target = path.join(directory, entry.name);
  return entry.isDirectory() ? nodeFiles(target) : entry.name.endsWith(".json") ? [target] : [];
}).sort();

test("ADR-0038 career/recruitment domains, ontology categories, and HR Tech ecosystem satisfy contract invariants", () => {
  const domains: any[] = json("contracts/vocab/domains.json").entries;
  const domSet = new Set(domains.map((d) => d.value));
  for (const requiredDom of [
    "recruitment-and-hiring",
    "technical-interviewing",
    "compensation-and-equity",
    "employment-and-labor-compliance",
    "engineering-management",
    "independent-career",
  ]) {
    assert(domSet.has(requiredDom), `missing ADR-0038 domain: ${requiredDom}`);
  }

  const onto: any[] = json("contracts/ontology.json").nodes;
  const ontoSet = new Set(onto.map((o) => o.id));
  for (const requiredCat of [
    "interview-and-assessment",
    "employment-compliance-and-mobility",
    "engineering-org-and-management",
    "hiring-and-org-metric",
    "hr-and-assessment-platform",
    "professional-certification",
  ]) {
    assert(ontoSet.has(requiredCat), `missing ADR-0038 ontology category: ${requiredCat}`);
  }

  const dataNodes = nodeFiles(path.join(root, "data", "nodes")).map((f) => JSON.parse(readFileSync(f, "utf8")));
  const byId = new Map<string, any>(dataNodes.map((n) => [n.id, n]));

  // HR Tech ecosystem must include both industrial organizations and concrete products
  const hrEco = dataNodes.filter((n) => (n.ecosystems ?? []).includes("hrtech-and-recruitment-ecosystem"));
  const hrOrgs = hrEco.filter((n) => n.type === "organization");
  const hrProducts = hrEco.filter((n) => n.type === "product");
  assert(hrOrgs.length >= 10, `expected >=10 orgs in hrtech-and-recruitment-ecosystem, got ${hrOrgs.length}`);
  assert(hrProducts.length >= 20, `expected >=20 products in hrtech-and-recruitment-ecosystem, got ${hrProducts.length}`);

  // ADR-0038 career-role exemption: career-role may uses concrete artifacts (with context),
  // while all other concept/metric nodes remain strictly forbidden from uses -> artifact.
  const artifactTypes = new Set(["tool", "library", "framework", "product", "model_family"]);
  const careerRoles = new Set(
    dataNodes
      .filter((n) => (n.relations ?? []).some((r: any) => r.relation_type === "is_instance_of" && r.target_id === "career-role"))
      .map((n) => n.id)
  );
  assert(careerRoles.size >= 50, `expected >=50 career-role nodes, got ${careerRoles.size}`);

  let roleArtifactUses = 0;
  for (const n of dataNodes) {
    for (const r of n.relations ?? []) {
      if (r.relation_type !== "uses") continue;
      const tgt = byId.get(r.target_id);
      if (!tgt || !artifactTypes.has(tgt.type)) continue;
      if (n.type === "concept" || n.type === "metric") {
        assert(careerRoles.has(n.id), `non-role ${n.type} "${n.id}" illegally uses artifact "${tgt.id}" (${tgt.type})`);
        assert(typeof r.context === "string" && r.context.trim().length > 0, `career-role "${n.id}" -> "${tgt.id}" missing context`);
        roleArtifactUses++;
      }
    }
  }
  assert(roleArtifactUses >= 80, `expected rich career-role -> artifact uses links (>=80), got ${roleArtifactUses}`);

  // All core career/recruitment domain nodes have full descriptions
  const coreDoms = new Set([
    "career-development",
    "recruitment-and-hiring",
    "technical-interviewing",
    "compensation-and-equity",
    "employment-and-labor-compliance",
    "engineering-management",
    "independent-career",
  ]);
  const missingDesc = dataNodes
    .filter((n) => (n.domains ?? []).some((d: string) => coreDoms.has(d)) && (!n.description || n.description.trim().length < 50))
    .map((n) => n.id);
  assert.deepEqual(missingDesc, [], `career/recruitment nodes missing description: ${missingDesc.join(", ")}`);
});
