import { expect, test } from "@playwright/test";

test("stitch, throw the switch, wake it, talk, and unplug", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/?tier=tiny");
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);

  await page.getByRole("button", { name: /enter in silence/i }).click();

  // the body assembles itself before the jars open
  const memory = page.locator(".jar", { hasText: "Memory" });
  await expect(memory).toBeEnabled({ timeout: 20_000 });
  await memory.click();
  await expect(memory).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".lab__switch-text")).toContainText("1 of 5 parts stitched");

  await page.getByRole("button", { name: "Throw the switch" }).press("Enter"); // keyboard: works while the 3D scene is busy
  await expect(page.locator(".lab")).toHaveClass(/lab--alive/, { timeout: 45_000 });
  await expect(page.locator(".subtitle")).not.toBeEmpty();

  // no brain stitched: it answers with its scripted words
  await page.getByLabel("Say something to the creature").fill("Hello, can you hear me?");
  await page.getByRole("button", { name: "Say", exact: true }).click();
  const log = page.getByRole("list", { name: "Conversation" });
  await expect(log).toContainText("Hello, can you hear me?");
  await expect(log).toContainText(/brain/i);

  await page.getByRole("button", { name: /unplug it/i }).click();
  await expect(page.locator(".lab")).toHaveClass(/lab--idle/);

  expect(errors).toEqual([]);
});

test("a part the device cannot run says why, and the creature still wakes", async ({ page }) => {
  await page.goto("/?tier=tiny");
  await page.getByRole("button", { name: /enter in silence/i }).click();
  const brain = page.locator(".jar", { hasText: "Brain" });
  await expect(brain).toBeEnabled({ timeout: 20_000 });
  await brain.click();
  await expect(brain).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Throw the switch" }).press("Enter"); // keyboard: works while the 3D scene is busy
  await expect(page.locator(".lab")).toHaveClass(/lab--alive/, { timeout: 45_000 });
  await expect(page.locator(".missing")).toContainText(/Brain .*repeat what it was taught/);
});
