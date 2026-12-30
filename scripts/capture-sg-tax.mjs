// Not used for the current screens, which are cropped from the iPhone screenshots in the app's own repo (30 Dec 2026).
// It writes -light/-dark pairs from the web export; Phone.astro now reads one .webp per screen.
//
// Captures the SG Tax Tracker screenshots used on /apps/sg-tax-tracker/.
// They are the app's own screens (its Expo web export) with made-up figures.
//
//   1. In income-tax-tracker, check out the released code (main), then in mobile/:
//      npm ci && npx expo export --platform web
//   2. Here: node scripts/capture-sg-tax.mjs ../income-tax-tracker/mobile/dist
//
// Needs Playwright with Chromium, which this site does not depend on:
// `npm i --no-save playwright && npx playwright install chromium`.
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import sharp from "sharp";
const { chromium } = createRequire(import.meta.url)("playwright");

const dist = process.argv[2];
const out = process.argv[3] ?? "public/apps/sg-tax-tracker/screens";
if (!dist) throw new Error("Usage: node scripts/capture-sg-tax.mjs <mobile/dist> [out]");
mkdirSync(out, { recursive: true });

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".ttf": "font/ttf", ".png": "image/png" };
const server = createServer((req, res) => {
  let file = join(dist, decodeURIComponent(req.url.split("?")[0]));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
  res.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, ok));
const base = `http://localhost:${server.address().port}`;

// A made-up person, never real figures: $9,000 a month, one parent at home
const DATA = {
  tax_income: { annualSalary: 108000, annualBonus: 14000, netTradeIncome: 0, otherIncome: 0 },
  tax_profile: { citizenship: "citizen", age: 34, gender: "female", maritalStatus: "single", prScheme: "graduated" },
  tax_reliefs: { parentReliefCount: 1, parentStayingWith: true },
  tax_reliefs_completed: true,
};
const SHOTS = [
  { name: "summary", path: "/dashboard" },
  { name: "reliefs", path: "/reliefs" },
  { name: "plan", path: "/projections" },
  {
    name: "advisor",
    path: "/projections/advisor",
    async act(page) {
      await page.locator("input:visible").first().fill("3500");
      await page.getByText("Advise me").click();
    },
  },
  { name: "bill", path: "/dashboard/bill", data: { tax_ya: 2026, tax_bill_2026: { noaTax: "5719", billDate: "2026-05-04" } } },
];

const browser = await chromium.launch();
await Promise.all(
  ["light", "dark"].flatMap((scheme) =>
    SHOTS.map(async ({ name, path, data, act }) => {
      const context = await browser.newContext({
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: scheme,
        timezoneId: "Asia/Singapore",
      });
      await context.clock.setFixedTime(new Date("2026-12-01T09:00:00+08:00"));
      await context.addInitScript((d) => {
        for (const k in d) localStorage.setItem(k, JSON.stringify(d[k]));
      }, { ...DATA, tax_ya: 2027, ...data });
      const page = await context.newPage();
      await page.goto(base + path, { waitUntil: "networkidle" });
      // The strip of tabs is a browser stand-in for the native tab bar
      await page.addStyleTag({ content: "[role=tablist]:has(> button[role=tab]) { display: none !important }" });
      await act?.(page);
      await page.waitForTimeout(1200);
      const png = await page.screenshot();
      await sharp(png).webp({ quality: 88 }).toFile(join(out, `${name}-${scheme}.webp`));
      await context.close();
    }),
  ),
);
await browser.close();
server.close();
