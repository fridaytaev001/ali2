// Drives the two-minute demo flow end to end and saves screenshots.
// Usage: node scripts/e2e-demo.mjs [baseUrl] [outDir]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";

const base = process.argv[2] || "http://localhost:3000";
const out = process.argv[3] || "docs/screens";
const scale = Number(process.env.SCALE || 1);
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: scale });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base);
await page.waitForSelector("video");
await page.waitForFunction(() => document.querySelector("video")?.readyState >= 2);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/01-workspace.png` });

// Seek to the decision point (4.0 s) via the store-backed video element.
await page.evaluate(() => {
  const v = document.querySelector("video");
  v.pause();
  v.currentTime = 4.0;
});
await page.waitForTimeout(500);

const box = await page.locator("canvas").first().boundingBox();
const at = (x, y) => [box.x + x * box.width, box.y + y * box.height];
// Demo clip geometry: #23 at court (17,36) ft, #7 at (2,4) ft. See make_demo_assets.py.
const S = 13.6, CX0 = (1280 - 47 * S) / 2, CY0 = (720 - 50 * S) / 2;
const n = (fx, fy) => [(CX0 + fx * S) / 1280, (CY0 + fy * S) / 720];
const p23 = n(17, 36), p7 = n(2.2, 4.4), lane = n(12, 30);

// Select player (V) by click.
await page.keyboard.press("v");
await page.mouse.click(...at(...p23));
// Pass arrow (P) from #23 to #7.
await page.keyboard.press("p");
await page.mouse.move(...at(...p23));
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(...at(p23[0] + ((p7[0] - p23[0]) * i) / 12, p23[1] + ((p7[1] - p23[1]) * i) / 12));
await page.mouse.up();
// Opponent circle (C) on the help defender drawn by drag.
await page.keyboard.press("c");
const d = n(11, 22);
await page.mouse.move(...at(...d));
await page.mouse.down();
await page.mouse.move(...at(d[0] + 0.03, d[1]));
await page.mouse.up();

await page.getByRole("button", { name: "Pass to open man" }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/02-annotated.png` });

await page.getByRole("button", { name: "Generate alternative" }).click();
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/03-generating.png` });
await page.waitForSelector("text=REALITY DIVERGES", { timeout: 120000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/04-compare-start.png` });
await page.keyboard.press("Space");
await page.waitForTimeout(4200);
await page.keyboard.press("Space");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/05-compare-diverged.png` });

// Second branch: drive.
await page.getByRole("button", { name: /New branch from/ }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Drive baseline" }).click();
await page.getByRole("button", { name: "Generate alternative" }).click();
await page.waitForSelector("text=REALITY DIVERGES", { timeout: 120000 });
await page.getByRole("button", { name: "PAN 2 prompt" }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/06-compare-prompt.png` });

await page.getByRole("button", { name: "Workspace" }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/07-branches.png` });

console.log(JSON.stringify({ errors }, null, 1));
await browser.close();
