import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

// Read-only, so it runs in every environment. A smoke test that creates or changes data also carries
// @writes in its title (or { tag: "@writes" }) and then runs only in dev (#474).

test("the root page loads at the base URL @smoke", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the All tasks section shows a list or the empty state @smoke", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "All tasks" });
  await expect(section).toBeVisible();
  await expect(section.getByText("Tasks could not be loaded")).toHaveCount(0);
  await expect(section.getByRole("list").or(section.getByText("No tasks yet"))).toBeVisible();
});

test("a created task is appended to the list @smoke @writes", async ({ page }) => {
  const title = `smoke-${randomUUID()}`;
  await page.goto("/");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Add task" }).click();
  const items = page.getByRole("region", { name: "All tasks" }).getByRole("listitem");
  await expect(items.last()).toContainText(title);
});
