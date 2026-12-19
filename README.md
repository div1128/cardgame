# Scorecard

A phone-friendly scorekeeper for our card game. It's a single web page
(`index.html`) with no install and no build step. Open it in any browser and
start playing.

## How to use

1. Open `index.html`, or the hosted link if GitHub Pages is turned on
   (`https://div1128.github.io/cardgame/`).
2. Pick **2–5 players**, type their names, tap the **D** next to the player
   who deals first, and choose **5 or 10 rounds**. (Before round 1 is scored
   you can still move the **D** on the scoreboard.)
3. Tap **Deal in**. After each round, tap **+ Score round**, mark the winner,
   and enter everyone else's hand value.
4. When the last round is scored, the winner and a few stats are shown.
   Tap **Play again · same players** for a rematch with the same people.

The game is saved in the browser, so closing or refreshing the page won't lose
the scores.

The app follows your phone's light/dark setting. Tap ☀ / ☾ at the top to pick
one yourself; your choice is remembered.

### Offline

After you open the app once with internet, it also works with no connection.
With internet it always loads the newest version; without it, it opens the
copy saved on the phone. For the best experience, add it to your home screen
(Safari: Share → **Add to Home Screen**).

## Scoring rules

**Lowest total wins.**

- The round winner scores **−6**.
- Everyone else scores their **hand value**.
- If the winner finished with a joker, the whole round is doubled (**×2**).
  A double joker makes it **×4**.
- If the winner won off a card handed by another player, that player gets
  **+10**.
- If someone is caught **cheating**, they score **+50** and everyone else
  scores **0** for that round.
- You choose who **deals first**. After that, the dealer icon (**D**) moves to
  the player with the **highest total**, who deals the next round.
- **Tie for highest total:** if last round's dealer is one of the tied players,
  they **deal again**. To move the deal on, they have to score less. If the
  dealer isn't in the tie, whoever scored more in the last round deals, then
  whoever was entered first.

## Editing during a game

- Tap a player's name to rename them.
- Tap a round in the history table to fix it, or use **Undo last**.
- **New game** lets you restart with the same players or go back to setup.

## Tests and deploys

Every push and pull request runs the full test suite on GitHub Actions
(`.github/workflows/ci.yml`). An emulated iPhone plays through setup, scoring,
editing, popups, end of game, offline mode, the update popup, themes, and
small/large screens. A push to `main` is deployed to GitHub Pages **only if
everything passes**.

CI also fails if:
- the share of the app's code run by the tests drops below
  `tests/coverage-min.json` (currently 96%),
- the app changed but no test was added or updated,
- the app changed but `VERSION` in `sw.js` wasn't raised.

The rules for making changes are in `CLAUDE.md`.

Run the tests locally:

```sh
npm ci
npx playwright install chromium
npm test
```

## Files

- `index.html`: the whole app (HTML, CSS and JavaScript in one file).
- `sw.js`: offline support. Bump `VERSION` in it when releasing a change.
- `manifest.json`, `icons/`: home-screen app name and icon.
- `tests/`: automated tests (`npm test`) and release checks.
- `CLAUDE.md`: rules for making changes (tests, coverage, version).
- `.github/workflows/ci.yml`: runs the tests and deploys.
- `Cardgame.pdf`: an early design mockup of the setup screen.
