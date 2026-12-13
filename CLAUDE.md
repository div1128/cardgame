# Working on Scorecard

Single-file app (`index.html`) served by GitHub Pages at
https://div1128.github.io/cardgame/. Offline support lives in `sw.js`.

## Every change: tests are required

1. **New feature or bug fix → add or update a test** in `tests/*.test.js` that
   drives the real UI (tap, type, check the result). A bug fix's test must fail
   on the old code and pass on the new.
   - Board, setup, scoring, popups → `main-flow`, `features` or `edge-cases`.
   - Offline / service worker → `offline`. Update popup → `update-popup`.
   - New suite? Add it to `SUITES` in `tests/run.js`.
2. **Run `npm test` before every push.** All suites must pass.
3. **Coverage must not drop.** `npm test` prints the percentage of the app's
   code run by the tests and the lines never run. It fails below
   `tests/coverage-min.json`. When coverage goes up, raise that minimum.
   Look at the "Lines not fully run" list: new lines there need a test.
4. **Raise `VERSION` in `sw.js`** whenever `index.html`, `manifest.json` or
   `icons/` change, so open apps get the "Update available" popup.
5. Check small phones (320px) and both light and dark themes for UI changes.

CI (`.github/workflows/ci.yml`) enforces 2–4 on every push and only deploys
`main` when everything passes. `tests/release-check.js` fails CI when the app
changed without a test change or version bump; `[no-new-tests]` in a commit
message skips the test rule for changes that truly need none (e.g. a typo).

## Workflow with the owner

- Work on the feature branch; merge to `main` (fast-forward) only when the
  owner says "merge", and only when CI is green on the branch.
- After merging, confirm the deploy succeeded before saying it's live.
