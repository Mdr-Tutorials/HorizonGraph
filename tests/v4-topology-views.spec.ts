import { test, expect } from "@playwright/test";

const base = (process.env.HG_TEST_BASE || "/").replace(/\/?$/, "/");

test("home navigation sections, macro domains, category aggregation, and term pathfinder work end-to-end", async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(base);
  await expect(page.locator("main")).toContainText("五维骨架");
  await expect(page.locator("main")).toContainText("十一大学科领域");
  await expect(page.locator("main")).toContainText("十大生态圈");
  await expect(page.locator(`main a[href='${base}cat/meta-concept']`)).toHaveCount(1);

  // Navigate to a macro domain page and verify members render
  await page.locator(`main a[href='${base}domain/ai_ml']`).first().click();
  await expect(page.locator("main")).toContainText("人工智能与机器学习");
  await expect(page.locator("main")).toContainText("Transformer");

  // Search palette finds domains and ecosystems alongside terms
  await page.locator("#hg-search").click();
  await page.locator("#hg-q").fill("人工智能与机器学习");
  await expect(page.locator("button[data-search-result='category'][data-search-id='ai_ml']")).toBeVisible();
  await page.keyboard.press("Escape");

  // Category page aggregates subtree members cleanly
  await page.goto(`${base}cat/theory`);
  await expect(page.locator("main")).toContainText("理论");
  await expect(page.locator("main")).toContainText("子分类");

  // Term page shows v4.0 metadata, domain chain, grouped relations, and interactive shortest path
  await page.goto(`${base}term/rust`);
  await expect(page.locator("main")).toContainText("Rust");
  await expect(page.locator("main")).toContainText("学科领域");
  await page.getByRole("button", { name: "探索关联路径" }).click();
  await page.locator('input[placeholder*="输入目标词条名称"]').fill("llvm");
  await page.locator("section button", { hasText: "LLVM" }).first().click();
  await expect(page.locator("main ol li").first()).toContainText("LLVM");

  expect(errors).toEqual([]);
  await context.close();
});

test("a merged term id opens the surviving term and rewrites the address", async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await page.goto(`${base}term/mitre-attck`);
  await expect(page.locator("main h1")).toContainText("ATT&CK");
  await expect(page).toHaveURL(new RegExp(`${base}term/mitre-attack$`));
  await page.goto(`${base}term/no-such-term`);
  await expect(page.locator("main")).toContainText("未找到词条");
  await context.close();
});

test("ADR-0038 career/recruitment domains, HR Tech ecosystem, and role-to-tech views render cleanly", async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`${base}domain/recruitment-and-hiring`);
  await expect(page.locator("main")).toContainText("招聘与人才选拔");

  await page.goto(`${base}eco/hrtech-and-recruitment-ecosystem`);
  await expect(page.locator("main")).toContainText("招聘与 HR Tech 生态");

  await page.goto(`${base}cat/interview-and-assessment`);
  await expect(page.locator("main")).toContainText("面试与评估方法");

  await page.goto(`${base}term/ai-infra-engineer`);
  await expect(page.locator("main")).toContainText("AI 基础设施工程师");
  await expect(page.locator("main")).toContainText("使用");

  expect(errors).toEqual([]);
  await context.close();
});
