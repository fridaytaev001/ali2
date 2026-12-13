// Drives the app with a real clip and the live stack (GPT + FastPAN2), saving screenshots.
// Usage: node scripts/e2e-real.mjs <clip.mp4> [outDir]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";

const clip = process.argv[2];
const out = process.argv[3] || "docs/screens/real";
const base = process.env.BASE || "http://localhost:3000";
// Scenario: defaults are the Brazil v Germany 23:50 clip; override with SCENARIO=path/to.json.
const sc = {
  seek: 9.0,
  player: [0.79, 0.45],
  pass: [[0.77, 0.485], [0.07, 0.6]],
  run: [[0.055, 0.6], [0.02, 0.7]],
  text: "He takes too many touches and runs into Luiz Gustavo. Klose is already free on the left of the box and Marcelo has not seen him. Play the ball through to Klose first time, and Klose finishes before the centre back can recover.",
  duration: "10s",
  ...(process.env.SCENARIO ? JSON.parse(fs.readFileSync(process.env.SCENARIO, "utf8")) : {}),
};
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1600, height: 960 },
  deviceScaleFactor: 1,
  ...(process.env.APP_PASSWORD ? { httpCredentials: { username: "coach", password: process.env.APP_PASSWORD } } : {}),
});
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
const renders = [];
page.on("response", async (r) => {
  const m = r.url().match(/\/api\/render\/([^/?]+)$/);
  if (m && !renders.includes(m[1])) { renders.push(m[1]); console.log("render id", m[1]); }
});
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

await page.goto(base);
await page.waitForSelector("video");
await page.locator('input[type="file"]').first().setInputFiles(clip);
await page.waitForFunction(() => { const v = document.querySelector("video"); return v && v.readyState >= 2 && v.duration > 10; }, null, { timeout: 60000 });
await page.evaluate((s) => { const v = document.querySelector("video"); v.pause(); v.currentTime = s; }, sc.seek);
await page.waitForTimeout(1200);
await shot("01-real-clip");

const box = await page.locator("canvas").first().boundingBox();
const at = (x, y) => [box.x + x * box.width, box.y + y * box.height];
const drag = async (a, b) => {
  await page.mouse.move(...at(...a)); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(...at(a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12));
  await page.mouse.up();
};
await page.keyboard.press("v"); await page.mouse.click(...at(...sc.player));
await page.keyboard.press("p"); await drag(...sc.pass);
await page.keyboard.press("m"); await drag(...sc.run);
await page.locator("textarea").first().fill(sc.text);
await page.getByRole("button", { name: sc.duration }).click();
await page.waitForTimeout(300);
await shot("02-coach-drawing");

await page.getByRole("button", { name: "Generate alternative" }).click();
await page.waitForTimeout(4000);
await shot("03-analyzing");
log("waiting for first clip");
await page.waitForSelector("text=REALITY DIVERGES", { timeout: 400000 });
await page.waitForTimeout(1500);
await shot("04-compare-analysis");
await page.keyboard.press("Space"); await page.waitForTimeout(6000); await page.keyboard.press("Space");
await page.waitForTimeout(400);
await shot("05-compare-playing");
log("first clip done");

// Simulate the most likely failure outcome.
const sim = page.getByRole("button", { name: "Simulate this outcome" });
if (await sim.count()) {
  await sim.first().click();
  log("simulating outcome");
  // The outcome branch appears as a second scenario tab in the compare header once ready.
  await page.waitForFunction(() => [...document.querySelectorAll("button")].filter((b) => b.querySelector("span.size-2.rounded-full")).length >= 2, null, { timeout: 400000, polling: 2000 });
  await page.waitForTimeout(1500);
  await shot("06-two-outcomes");
}
console.log(JSON.stringify({ errors, renders }, null, 1));
await browser.close();
