import { test, expect, type Page } from "@playwright/test";

// Navigation suite: clicks through the site the way a visitor does (home entry,
// logo, menu, post, pagination), per viewport project, since mobile navigates via
// the topbar and the burger menu while larger viewports use the sidebar. Every
// request along the way must succeed and stay on the preview server, which
// catches broken links and asset URLs as well as site-domain URLs the preview
// server failed to rewrite (scripts/preview.ts).

// The h1 of the page or post that is currently shown.
function title(page: Page) {
  return page.getByRole("heading", { level: 1 }).first();
}

// Mobile layout (topbar + burger menu) up to the breakpoint in theme/assets/css/main.css.
// Decided by viewport, not by what is visible: right after a navigation the
// topbar logo may not have loaded yet, while the closed sidebar is merely
// translated off-screen and still counts as visible.
function isMobile(page: Page): boolean {
  return page.viewportSize()!.width <= 700;
}

// The logo link: in the topbar on mobile, in the sidebar otherwise.
async function clickLogo(page: Page): Promise<void> {
  const wrapper = isMobile(page)
    ? ".topbar__logo_wrapper"
    : ".sidebar__logo_wrapper";
  await page.locator(wrapper).click();
  await expect(page.getByText("Neueste Beiträge")).toBeVisible();
}

// Main menu entries sit in the sidebar, which on mobile opens via the burger.
async function clickMenu(page: Page, label: string): Promise<void> {
  if (isMobile(page)) {
    await page.getByRole("button", { name: "Menü öffnen" }).click();
  }
  await page.getByRole("link", { name: label, exact: true }).click();
}

test("navigation", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const problems: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== origin) {
      problems.push(`external request: ${request.url()}`);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      problems.push(`HTTP ${response.status()}: ${response.url()}`);
    }
  });
  page.on("requestfailed", (request) => {
    // Navigating away aborts pending requests (lazy images, the live-reload stream).
    if (request.failure()?.errorText === "net::ERR_ABORTED") return;
    problems.push(`failed: ${request.url()} (${request.failure()?.errorText})`);
  });

  await page.goto("/");

  await test.step("home entry", async () => {
    await page.getByRole("link", { name: "Seite A", exact: true }).click();
    await expect(title(page)).toHaveText("Seite A");
  });

  await test.step("logo", async () => {
    await clickLogo(page);
    await expect(page).toHaveURL(`${origin}/`);
  });

  await test.step("menu", async () => {
    for (const [label, pageTitle] of [
      ["Eintrag A", "Seite A"],
      ["Eintrag B", "Seite B"],
      ["Eintrag C", "Seite C"],
    ]) {
      await clickMenu(page, label);
      await expect(title(page)).toHaveText(pageTitle);
    }
  });

  await test.step("post", async () => {
    await clickLogo(page);
    await page
      .getByRole("heading", { name: "Beitrag G", exact: true })
      .getByRole("link")
      .click();
    await expect(title(page)).toHaveText("Beitrag G");
  });

  await test.step("posts page 2", async () => {
    await clickLogo(page);
    await page
      .getByRole("link", { name: "Nächste Seite", exact: true })
      .click();
    await expect(page.locator(".pagination__info").first()).toHaveText("2 / 2");
  });

  expect(problems, "failed or external requests").toEqual([]);
});
