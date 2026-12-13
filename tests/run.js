// Runs every test suite. Usage: npm test
//
// Suites that need a real web server (offline mode, update popup) get a fresh
// copy of the app served at http://127.0.0.1:<port>/cardgame/, the same path
// GitHub Pages uses, because they change files to simulate new releases.
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const APP_FILES = ["index.html", "sw.js", "manifest.json", "icons"];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

const COVERAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "scorecard-cov-"));
const MIN = require("./coverage-min.json");

const SUITES = [
  { file: "main-flow.test.js" },
  { file: "features.test.js" },
  { file: "edge-cases.test.js" },
  { file: "offline.test.js", server: true },
  { file: "update-popup.test.js", server: true },
];

// Static server; when the SLOW flag file exists it waits 6s before answering
// (except for sw.js) to simulate a weak signal.
function serve(dir, slowFlag) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(dir, p);
    const send = () => fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    });
    if (fs.existsSync(slowFlag) && !p.endsWith("sw.js")) setTimeout(send, 6000); else send();
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

(async () => {
  const failed = [];
  for (const suite of SUITES) {
    console.log(`\n=== ${suite.file}`);
    const env = { ...process.env, COVERAGE_DIR };
    let server, tmp;
    if (suite.server) {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scorecard-"));
      const site = path.join(tmp, "site", "cardgame");
      fs.mkdirSync(site, { recursive: true });
      for (const f of APP_FILES) fs.cpSync(path.join(ROOT, f), path.join(site, f), { recursive: true });
      const slowFlag = path.join(tmp, "slow.flag");
      server = await serve(path.join(tmp, "site"), slowFlag);
      Object.assign(env, { BASE_URL: `http://127.0.0.1:${server.address().port}/cardgame/`, SITE_DIR: site, SLOW_FLAG: slowFlag });
    }
    // Run the suite in a child process so the server keeps answering meanwhile.
    const r = await new Promise((done) => {
      const child = spawn(process.execPath, [path.join(__dirname, suite.file)], { env, stdio: "inherit" });
      child.on("exit", (code) => done(code));
    });
    if (server) server.close();
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
    if (r !== 0) failed.push(suite.file);
  }
  if (!failed.length && !coverageOk()) failed.push("coverage");
  console.log(failed.length ? `\n✗ Failed: ${failed.join(", ")}` : "\n✓ All suites passed");
  process.exit(failed.length ? 1 : 0);
})();

// Merge what every page ran, then report line coverage of index.html's script.
// A line counts as covered only if every piece of code on it ran at least once.
function coverageOk() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const runs = fs.readdirSync(COVERAGE_DIR).flatMap((f) => JSON.parse(fs.readFileSync(path.join(COVERAGE_DIR, f), "utf8")));
  fs.rmSync(COVERAGE_DIR, { recursive: true, force: true });
  const scripts = new Map(); // source text -> Uint8Array "ran"
  for (const { source, functions } of runs) {
    if (!html.includes(source)) continue; // a test's modified copy
    const ran = scripts.get(source) || new Uint8Array(source.length);
    const count = new Int32Array(source.length);
    const ranges = functions.flatMap((f) => f.ranges)
      .sort((a, b) => a.startOffset - b.startOffset || (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset));
    for (const r of ranges) count.fill(r.count, r.startOffset, r.endOffset); // inner ranges override outer
    for (let i = 0; i < source.length; i++) if (count[i] > 0) ran[i] = 1;
    scripts.set(source, ran);
  }
  if (!scripts.size) { console.log("\n✗ Coverage: no data collected"); return false; }
  let total = 0, hit = 0; const missed = [];
  for (const [source, ran] of scripts) {
    const startLine = html.slice(0, html.indexOf(source)).split("\n").length;
    let pos = 0;
    source.split("\n").forEach((line, i) => {
      const code = [...line].map((ch, j) => (/\S/.test(ch) ? ran[pos + j] : 2)).filter((x) => x !== 2);
      const trimmed = line.trim();
      if (code.length && !/^(\/\/|\/\*|\*)/.test(trimmed) && !/^[}\])]*[;,)]*$/.test(trimmed)) {
        total++;
        if (code.every(Boolean)) hit++; else missed.push(startLine + i);
      }
      pos += line.length + 1;
    });
  }
  const pct = (100 * hit) / total;
  // Group missed lines into ranges like 120-124 for a short report.
  const groups = [];
  for (const l of missed) { const g = groups[groups.length - 1]; if (g && l === g[1] + 1) g[1] = l; else groups.push([l, l]); }
  console.log(`\n=== Coverage of the app's code (index.html)`);
  console.log(`${hit}/${total} lines fully run by the tests = ${pct.toFixed(1)}%  (minimum ${MIN.lines}%)`);
  if (groups.length) console.log(`Lines not fully run: ${groups.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(", ")}`);
  if (pct < MIN.lines) { console.log(`✗ Coverage dropped below ${MIN.lines}%. Add tests for the new code.`); return false; }
  return true;
}
