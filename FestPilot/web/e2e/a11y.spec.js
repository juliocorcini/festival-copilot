import { test, expect } from "@playwright/test";

// R10.4 — app-feel: the UI shouldn't feel like a web page. Body text isn't selectable and long-press
// doesn't pop the iOS callout, but real form fields stay selectable so people can edit/copy.
test.describe("R10.4 — app-feel (no text selection, inputs exempt)", () => {
  test("body disables selection while the onboarding name input keeps it", async ({ page }) => {
    await page.goto("/");

    // Body text must not be selectable (native-app feel).
    const bodySelect = await page.evaluate(() => {
      const s = getComputedStyle(document.body);
      return s.userSelect || s.webkitUserSelect;
    });
    expect(bodySelect).toBe("none");

    // We're on the onboarding festival selection. Click "Suggest a festival" to reveal a text
    // input — this input must remain selectable so people can type and edit.
    await expect(page.locator("h1")).toContainText("Which festival", { timeout: 20_000 });
    await page.locator(".ob-options .opt", { hasText: "Suggest" }).click();
    const suggestInput = page.locator(".ob-suggest-input");
    await expect(suggestInput).toBeVisible();
    const inputSelect = await suggestInput.evaluate((el) => {
      const s = getComputedStyle(el);
      return s.userSelect || s.webkitUserSelect;
    });
    expect(inputSelect).toBe("text");
  });
});
