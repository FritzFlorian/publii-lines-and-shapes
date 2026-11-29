import { test, expect, type Page } from "@playwright/test";

// Visual-regression suite: device-sized snapshots of each page template at a few
// scroll positions, per viewport project. Baselines live under
// tests/baselines/<viewport>/<page>-<position>.jpg (committed, compressed JPEGs);
// a run compares against them and writes -expected/-actual/-diff images to
// test-results/ on a mismatch. Regenerate baselines with `pnpm test:update`.
//
// One entry per template. Individual posts share post.hbs, so a single
// representative post ('/beitrag/post-title-c/') covers that template. The themed 404 page is
// requested directly at /404.html: the preview server (scripts/preview.ts) returns a bodyless
// 404 for unknown paths, so navigating to a missing URL would not render it.
//
// Positions: "0_top" is what a visitor sees on arrival, "2_bottom" shows the end of
// the page (posts list, pagination, footer), "1_middle" is one screen scrolled
// down from the top.
//
// "5_menu-open" shows the opened burger menu; it only runs where the burger is
// visible (mobile), since larger viewports show the menu in every shot anyway.
type Position = "0_top" | "1_middle" | "2_bottom";

const PAGES: { name: string; path: string; positions: Position[] }[] = [
  { name: "0_home", path: "/", positions: ["0_top", "1_middle", "2_bottom"] },
  { name: "1_posts", path: "/beitrag/", positions: ["0_top", "2_bottom"] },
  {
    name: "2_posts-page-2",
    path: "/beitrag/seite/2",
    positions: ["0_top", "2_bottom"],
  },
  {
    name: "3_post",
    path: "/beitrag/post-title-c/",
    positions: ["0_top", "2_bottom"],
  },
  { name: "4_not-found", path: "/404.html", positions: ["0_top", "2_bottom"] },
];

// Make the page deterministic before snapshotting: scroll through to pull
// below-the-fold (lazy) images into view, wait for web fonts (text reflows and
// anti-aliases differently until they load), then let every image finish
// decoding.
async function stabilize(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let y = 0;
        const step = () => {
          window.scrollTo(0, y);
          y += window.innerHeight;
          if (y < document.body.scrollHeight) requestAnimationFrame(step);
          else {
            window.scrollTo(0, 0);
            resolve();
          }
        };
        step();
      }),
  );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(() =>
    Promise.all(
      Array.from(document.images).map((img) =>
        img.decode().catch(() => undefined),
      ),
    ).then(() => undefined),
  );
}

// Scroll to the given position and wait two frames, so scroll snapping and the
// scroll-driven dimming animation have settled. Returns false if the page is too
// short to scroll, i.e. a "1_middle"/"2_bottom" shot would just repeat "0_top".
async function scrollTo(page: Page, position: Position): Promise<boolean> {
  return page.evaluate(
    (position) =>
      new Promise<boolean>((resolve) => {
        const maxY = document.documentElement.scrollHeight - window.innerHeight;
        if (position !== "0_top" && maxY <= 0) return resolve(false);
        const oneScreenDown = Math.min(window.innerHeight, maxY);
        const y = { "0_top": 0, "1_middle": oneScreenDown, "2_bottom": maxY }[
          position
        ];
        window.scrollTo(0, y);
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)));
      }),
    position,
  );
}

// JPEG instead of toHaveScreenshot's PNG keeps the committed baselines small.
// Animations stay enabled: the landing page's dimming is scroll-driven, so it
// is deterministic for a given scroll position.
function screenshot(page: Page): Promise<Buffer> {
  return page.screenshot({
    type: "jpeg",
    quality: 70,
    animations: "allow",
    caret: "hide",
  });
}

for (const { name, path, positions } of PAGES) {
  test(name, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status(), `${path} → expected HTTP 200`).toBe(200);
    await stabilize(page);
    for (const position of positions) {
      if (!(await scrollTo(page, position))) continue;
      // Soft assertion, so one mismatch still checks the remaining positions.
      const shot = await screenshot(page);
      expect.soft(shot).toMatchSnapshot(`${name}-${position}.jpg`);
    }
  });
}

test("5_menu-open", async ({ page }) => {
  await page.goto("/");
  await stabilize(page);
  const burger = page.getByRole("button", { name: "Menü öffnen" });
  test.skip(!(await burger.isVisible()), "menu always shown on this viewport");
  await burger.click();
  // Wait for the slide-in and backdrop fade; only CSS transitions, since the
  // scroll-driven dimming animation never finishes.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished),
    ).then(() => undefined),
  );
  expect(await screenshot(page)).toMatchSnapshot("5_menu-open-0_top.jpg");
});
