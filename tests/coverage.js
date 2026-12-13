// Drop-in replacement for require("playwright") that records which parts of
// the app's JavaScript ran during the tests (Chromium's built-in coverage).
// Every page is tracked automatically; results are written to COVERAGE_DIR
// and merged by tests/run.js.
const pw = require("playwright");
const fs = require("fs");
const path = require("path");

const DIR = process.env.COVERAGE_DIR;
const tracked = new Set();
let n = 0;

// Save what has run so far. Chromium forgets the old page's numbers on reload,
// so this also runs right before every reload/goto, then tracking restarts.
async function save(page) {
  const entries = await page.coverage.stopJSCoverage();
  const mine = entries.filter((e) => e.source && /index\.html|127\.0\.0\.1/.test(e.url));
  if (DIR && mine.length) {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(path.join(DIR, `${process.pid}-${n++}.json`),
      JSON.stringify(mine.map((e) => ({ source: e.source, functions: e.functions }))));
  }
}
async function collect(page) {
  if (!tracked.has(page)) return;
  tracked.delete(page);
  try { await save(page); } catch { /* page already gone */ }
}
async function checkpoint(page) {
  if (!tracked.has(page)) return;
  try { await save(page); } catch {}
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
}

function wrapContext(ctx) {
  const newPage = ctx.newPage.bind(ctx);
  ctx.newPage = async (...a) => {
    const page = await newPage(...a);
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    tracked.add(page);
    const close = page.close.bind(page);
    page.close = async (...b) => { await collect(page); return close(...b); };
    for (const nav of ["reload", "goto"]) {
      const orig = page[nav].bind(page);
      page[nav] = async (...b) => { await checkpoint(page); return orig(...b); };
    }
    return page;
  };
  const close = ctx.close.bind(ctx);
  ctx.close = async (...a) => { await Promise.all(ctx.pages().map(collect)); return close(...a); };
  return ctx;
}

const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const browser = await launch(...a);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...b) => wrapContext(await newContext(...b));
  const close = browser.close.bind(browser);
  browser.close = async (...b) => {
    await Promise.all(browser.contexts().flatMap((c) => c.pages()).map(collect));
    return close(...b);
  };
  return browser;
};

module.exports = pw;
