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

const SUITES = [
  { file: "main-flow.test.js" },
  { file: "features.test.js" },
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
    const env = { ...process.env };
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
  console.log(failed.length ? `\n✗ Failed: ${failed.join(", ")}` : "\n✓ All suites passed");
  process.exit(failed.length ? 1 : 0);
})();
