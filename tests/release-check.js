// Release checks. Fails if the app changed but:
//  1. VERSION in sw.js wasn't raised. Without a new VERSION, phones with the
//     app open never get the "Update available" popup.
//  2. no test was added or updated. Every feature or fix needs a test. For a
//     change that truly needs none (e.g. a typo in text), put [no-new-tests]
//     in the commit message.
//
// Usage: node tests/release-check.js <base-commit>
const { execFileSync } = require("child_process");
const base = process.argv[2];
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();

if (!base || /^0+$/.test(base)) { console.log("No base commit to compare with; skipping."); process.exit(0); }
try { git("cat-file", "-e", base + "^{commit}"); } catch { console.log(`Base ${base} not found; skipping.`); process.exit(0); }

const changed = git("diff", "--name-only", base, "HEAD").split("\n").filter(Boolean);
const appChanged = changed.filter((f) => f === "index.html" || f === "manifest.json" || f.startsWith("icons/"));
const version = (rev) => { try { return (git("show", `${rev}:sw.js`).match(/VERSION = "v(\d+)"/) || [])[1]; } catch { return undefined; } };
const before = version(base), now = version("HEAD");

console.log(`App files changed: ${appChanged.join(", ") || "none"}`);
console.log(`sw.js VERSION: v${before} → v${now}`);
if (appChanged.length && before !== undefined && !(+now > +before)) {
  console.error(`✗ The app changed but VERSION in sw.js is still v${now}. Raise it to v${+before + 1}.`);
  process.exit(1);
}
console.log("✓ Version raised (or not needed)");

const testsChanged = changed.filter((f) => /^tests\/.+\.test\.js$/.test(f));
const optOut = git("log", "--format=%B", `${base}..HEAD`).includes("[no-new-tests]");
console.log(`Test files changed: ${testsChanged.join(", ") || "none"}`);
if (appChanged.length && !testsChanged.length && !optOut) {
  console.error("✗ The app changed but no test was added or updated in tests/*.test.js.");
  console.error("  Add a test for the new feature or fix (or put [no-new-tests] in the commit message for a change that needs none).");
  process.exit(1);
}
console.log("✓ Tests updated (or not needed)");
