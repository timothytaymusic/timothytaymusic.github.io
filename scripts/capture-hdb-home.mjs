// Not used for the current screens, which are cropped from the iPhone screenshots in the app's own repo (30 Dec 2026).
// It writes -light/-dark pairs from the web export; Phone.astro now reads one .webp per screen.
//
// Captures the HDB Home Tracker screenshots used on /apps/hdb-home-tracker/.
// They are the app's own screens (its Expo web export) with a made-up household.
//
//   1. In sg-hdb-tracker, on main: npm ci && npx expo export --platform web
//   2. Here: npm ci && node scripts/capture-hdb-home.mjs ../sg-hdb-tracker
//
// Needs Playwright with Chromium, which this site does not depend on:
// `npm i --no-save playwright && npx playwright install chromium`.
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";
import sharp from "sharp";
import { createServer as createVite } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const app = process.argv[2] && resolve(process.argv[2]);
const out = process.argv[3] ?? "public/apps/hdb-home-tracker/screens";
const only = process.argv[4]?.split(",");
if (!app) throw new Error("Usage: node scripts/capture-hdb-home.mjs <sg-hdb-tracker> [out] [name,name]");
const dist = join(app, "dist");
mkdirSync(out, { recursive: true });

// The plans come from the app's own test data (src/lib/mock.ts), so every figure is one its engine worked out.
// That file counts dates from today, so today is pinned to the same day the screens are shown on.
const NOW = new Date("2026-12-01T09:00:00+08:00");
const RealDate = Date;
const vite = await createVite({ root: app, configFile: false, logLevel: "error", appType: "custom", server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, resolve: { alias: { "@": join(app, "src") } } });
const { mockState, MOCK_DEFAULT } = await vite.ssrLoadModule("/src/lib/mock.ts");
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [NOW])); }
  static now() { return NOW.getTime(); }
};
const plan = (options) => {
  const s = mockState({ ...MOCK_DEFAULT, ...options });
  return { ...s, mock: undefined, profile: { ...s.profile, name: "Mei" } };
};
const building = plan({ stage: "wait" });
building.fields.home = {
  saving: 1500,
  items: [
    ["design", "Design fee", 3000], ["renovation", "Carpentry", 14000], ["renovation", "Electrical", 4200, 2000],
    ["renovation", "Plumbing", 1800], ["renovation", "Painting", 1500], ["renovation", "Air-con", 3800], ["renovation", "Hacking", 900],
    ["renovation", "Masonry and tiling", 5200], ["renovation", "Windows and grilles", 2600], ["renovation", "Cleaning and disposal", 600],
    ["furniture", "Sofa", 1600], ["furniture", "Dining table", 900], ["appliances", "Fridge", 1450], ["lighting", "Ceiling lights", 480],
  ].map(([group, name, price, paid], i) => ({ id: `i${i}`, group, name, price, paid })),
};
const choosing = plan({ stage: "find" });
const booking = plan({ stage: "book", loan: "bank" });
const grants = plan({ stage: "find", income: "low" });
globalThis.Date = RealDate;
await vite.close();

const PROJECT = choosing.fields.picks[0].projectId;
const tap = (label) => async (page) => { await page.getByText(label, { exact: true }).first().click(); };
const SHOTS = [
  { name: "home", path: "/", state: building },
  { name: "money", path: "/money", state: booking },
  { name: "schemes", path: "/schemes", state: grants },
  { name: "compare", path: `/homes/${PROJECT}`, state: choosing, act: (page) => page.getByText("Least afternoon sun", { exact: true }).evaluate((e) => {
    e.scrollIntoView({ block: "start" });
    for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollTop) return void (p.scrollTop -= 24);
  }) },
  { name: "inside", path: `/homes/${PROJECT}/209?floor=12`, state: choosing, wait: 9000 },
  { name: "block", path: `/homes/${PROJECT}/209?floor=12`, state: choosing, act: tap("Block"), wait: 9000 },
  { name: "plan", path: `/homes/${PROJECT}/209?floor=12&plan=1`, state: building, wait: 5000 },
  { name: "move-in", path: "/move-in", state: building },
];

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".ttf": "font/ttf", ".png": "image/png" };
const server = createServer((req, res) => {
  let file = join(dist, decodeURIComponent(req.url.split("?")[0]));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
  res.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, ok));
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const { name, path, state, act, wait = 1200 } of SHOTS.filter((s) => !only || only.includes(s.name))) {
  await Promise.all(
    ["light", "dark"].map(async (scheme) => {
      const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, timezoneId: "Asia/Singapore" });
      await context.clock.setFixedTime(NOW);
      await context.addInitScript((s) => localStorage.setItem("hdb-tracker:v3", JSON.stringify(s)), state);
      const page = await context.newPage();
      page.on("pageerror", (e) => console.error(name, scheme, e.message));
      await page.goto(base + path, { waitUntil: "networkidle" });
      await act?.(page);
      await page.waitForTimeout(wait);
      await sharp(await page.screenshot({ timeout: 90000 })).webp({ quality: 86 }).toFile(join(out, `${name}-${scheme}.webp`));
      await context.close();
    }),
  );
  console.log(name);
}
await browser.close();
server.close();
