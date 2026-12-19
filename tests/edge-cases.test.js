// Edge cases and less common paths: theme following the phone, changing your
// mind while entering a round, blank names, end-of-game wording, keyboard use
// in popups, mouse vs finger on the sheet, and storage being unavailable.
const { chromium, devices } = require('./coverage');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '..', 'index.html');
const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + m); if (!c) process.exitCode = 1; };

(async () => {
  const b = await chromium.launch(); const errs = [];
  const newPage = async (opts = {}, init) => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], ...opts }); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errs.push(m.text()); });
    if (init) await pg.addInitScript(init);
    await pg.goto(FILE); await pg.evaluate(() => { try { localStorage.clear(); } catch {} }); await pg.reload(); return pg;
  };
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('scorecard-game-v1') || 'null'));
  const theme = pg => pg.evaluate(() => document.documentElement.dataset.theme);
  const start = async (pg, names, rounds = 5) => {
    await pg.tap(`[data-count="${names.length}"]`);
    for (const [i, n] of names.entries()) await pg.fill(`[data-name="${i}"]`, n);
    await pg.tap(`[data-rounds="${rounds}"]`); await pg.tap('#startBtn'); await pg.waitForTimeout(300);
  };
  const setRounds = (pg, rounds) => pg.evaluate(r => { const s = JSON.parse(localStorage.getItem('scorecard-game-v1')); s.rounds = r; localStorage.setItem('scorecard-game-v1', JSON.stringify(s)); }, rounds);

  // ---------- Theme follows the phone ----------
  let pg = await newPage({ colorScheme: 'dark' });
  ok(await theme(pg) === 'dark', 'theme: dark phone → dark app');
  await pg.emulateMedia({ colorScheme: 'light' }); await pg.waitForTimeout(200);
  ok(await theme(pg) === 'light', 'theme: phone switches to light while app open → app follows');
  await pg.emulateMedia({ colorScheme: 'dark' }); await pg.waitForTimeout(200);
  ok(await theme(pg) === 'dark', 'theme: phone switches back to dark → app follows');
  await pg.emulateMedia({ colorScheme: 'light' }); await pg.waitForTimeout(200);
  await pg.tap('[data-theme-toggle]'); ok(await theme(pg) === 'dark', 'theme: toggle light → dark');
  await pg.tap('[data-theme-toggle]'); ok(await theme(pg) === 'light', 'theme: toggle dark → light');
  await pg.tap('[data-theme-toggle]');
  await pg.emulateMedia({ colorScheme: 'dark' }); await pg.emulateMedia({ colorScheme: 'light' }); await pg.waitForTimeout(200);
  ok(await theme(pg) === 'dark', 'theme: own choice wins over the phone setting');
  await pg.context().close();

  // ---------- Setup edge cases ----------
  pg = await newPage();
  await pg.tap('[data-count="5"]'); await pg.tap('[data-dealer="4"]'); await pg.tap('[data-count="3"]');
  ok(await pg.locator('[data-dealer].on').getAttribute('data-dealer') === '0', 'setup: dealer resets to first when their row is removed');
  await pg.fill('[data-name="0"]', '   '); await pg.fill('[data-name="1"]', '  Sara  ');
  await pg.tap('#startBtn'); await pg.waitForTimeout(300);
  let s = await st(pg);
  ok(s.players[0].name === 'Player 1' && s.players[1].name === 'Sara', 'setup: spaces-only name → Player 1, extra spaces trimmed');
  // rename to blank keeps the old name
  await pg.locator('.nameBtn[data-edit="p1"]').tap(); await pg.keyboard.press('Control+A'); await pg.keyboard.press('Backspace'); await pg.keyboard.press('Enter');
  await pg.waitForTimeout(200); ok((await st(pg)).players[1].name === 'Sara', 'rename: blank name keeps the old one');
  await pg.locator('.nameBtn[data-edit="p1"]').tap(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Sara'); await pg.locator('header').click();
  await pg.waitForTimeout(200); ok((await st(pg)).players[1].name === 'Sara', 'rename: tapping elsewhere saves');

  // ---------- Round entry: changing your mind ----------
  await pg.tap('#addBtn'); await pg.waitForTimeout(250);
  ok(await pg.locator('#saveBtn').isDisabled(), 'round: Save disabled until a winner (or cheater) is picked');
  await pg.tap('[data-st="won"][data-p="p0"]'); await pg.tap('[data-st="won"][data-p="p1"]');
  ok(await pg.locator('#seg-p0 .seg.on').getAttribute('data-st') === 'hand' && await pg.locator('#seg-p1 .seg.on').getAttribute('data-st') === 'won',
    'round: picking a second winner moves the first back to "hand"');
  await pg.locator('#ctrl-p1 [data-hf="p2"]').tap(); await pg.locator('#ctrl-p1 .chip', { hasText: 'None' }).last().tap();
  await pg.locator('#ctrl-p1 .chip', { hasText: 'Joker ×2' }).tap(); await pg.locator('#ctrl-p1 .chip', { hasText: 'None' }).first().tap();
  await pg.fill('#block-p0 input', '4a5');
  ok(await pg.inputValue('#block-p0 input') === '45', 'round: hand value only accepts digits');
  await pg.fill('#block-p2 input', '7');
  await pg.tap('[data-st="cheat"][data-p="p2"]'); await pg.waitForTimeout(100);
  ok((await pg.textContent('#hint')).includes('Cheat round'), 'round: cheat switches the hint to cheat mode');
  await pg.tap('[data-st="hand"][data-p="p2"]'); await pg.waitForTimeout(100);
  ok(!(await pg.textContent('#hint')).includes('Cheat'), 'round: un-marking the cheater goes back to normal');
  await pg.tap('#saveBtn'); await pg.waitForTimeout(900);
  s = await st(pg);
  ok(JSON.stringify(s.rounds[0].deltas) === '{"p0":45,"p1":-6,"p2":7}', 'round: handed-from and joker set back to None → plain scoring 45 / -6 / 7');
  // two empty hands → plural wording
  await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('[data-st="won"][data-p="p2"]'); await pg.tap('#saveBtn'); await pg.waitForTimeout(450);
  ok((await pg.textContent('.overlay .dMsg')).includes(' have no hand value'), 'round: two empty hands → "have" (plural)');
  // keyboard: Tab stays inside the popup
  await pg.keyboard.press('Tab'); await pg.keyboard.press('Tab'); await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Shift+Tab');
  ok(await pg.evaluate(() => !!document.activeElement.closest('.sheet')), 'popup: Tab / Shift+Tab keep focus inside the popup');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.tap('#cancelBtn'); await pg.waitForTimeout(200);

  // ---------- Popup: mouse drag isn't a swipe; a drag doesn't press a button ----------
  await pg.tap('#undoBtn'); await pg.waitForTimeout(400);
  const box = await pg.locator('.sheet').boundingBox();
  await pg.mouse.move(box.x + box.width / 2, box.y + 30); await pg.mouse.down(); await pg.mouse.move(box.x + box.width / 2, box.y + 250); await pg.mouse.up();
  await pg.waitForTimeout(300); ok(!!(await pg.$('.overlay')), 'popup: dragging with a mouse does not close it');
  await pg.evaluate(() => {
    const btn = [...document.querySelectorAll('.sheet button')].find(x => x.textContent === 'Undo'); const r = btn.getBoundingClientRect();
    const ev = (t, y) => btn.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', clientX: r.x + 10, clientY: y, bubbles: true }));
    ev('pointerdown', r.y + 5); ev('pointermove', r.y + 45); ev('pointerup', r.y + 45); btn.click();
  });
  await pg.waitForTimeout(400); ok((await st(pg)).rounds.length === 1, 'popup: a small swipe that ends on "Undo" does not undo');
  if (await pg.$('.overlay')) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); }
  await pg.context().close();

  // ---------- End of game wording + cheat stat + no confetti with reduced motion ----------
  pg = await newPage({ reducedMotion: 'reduce' });
  await start(pg, ['Ali', 'Sara'], 5);
  await setRounds(pg, [{ deltas: { p0: -6, p1: 10 } }, { deltas: { p0: 3, p1: -6 } }, { deltas: { p0: 2, p1: -6 } }]);
  await pg.reload(); await pg.waitForTimeout(300);
  await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('[data-st="cheat"][data-p="p1"]'); await pg.tap('#saveBtn'); await pg.waitForTimeout(600);
  await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('[data-st="won"][data-p="p1"]'); await pg.fill('#block-p0 input', '2'); await pg.tap('#saveBtn'); await pg.waitForTimeout(600);
  const box2 = await pg.textContent('.winnerBox');
  ok(box2.includes('1 point') && !box2.includes('1 points'), 'game over: "1 point" (singular)');
  ok(box2.includes('Caught cheating: Sara'), 'game over: cheater is named');
  ok(!(await pg.$('canvas')), 'game over: no confetti when the phone asks for less motion');
  await pg.context().close();

  // ---------- Tie rule played through the screens ----------
  pg = await newPage();
  await pg.tap('[data-count="2"]'); await pg.fill('[data-name="0"]', 'Ali'); await pg.fill('[data-name="1"]', 'Sara');
  await pg.tap('[data-dealer="0"]'); await pg.tap('[data-rounds="10"]'); await pg.tap('#startBtn'); await pg.waitForTimeout(300);
  const play = async (winner, loser, hand) => { await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap(`[data-st="won"][data-p="${winner}"]`); await pg.fill(`#block-${loser} input`, String(hand)); await pg.tap('#saveBtn'); await pg.waitForTimeout(800); };
  const hdr = () => pg.textContent('header p.mono');
  await play('p1', 'p0', 6);   // Ali 6, Sara -6 → Ali highest
  ok((await hdr()).includes('Ali deals') && !(await hdr()).includes('again'), 'tie rule: Ali highest → Ali deals');
  await play('p0', 'p1', 6);   // Ali 0, Sara 0 → tie, Ali dealt last
  ok((await hdr()).includes('Ali deals again'), 'tie rule: 0–0 tie, Ali dealt last → "Ali deals again"');
  await play('p0', 'p1', 2);   // Ali -6, Sara 2 → Sara highest
  ok((await hdr()).includes('Sara deals') && !(await hdr()).includes('again'), 'tie rule: Ali scores less → deal moves to Sara');
  await pg.tap('#undoBtn'); await pg.locator('.overlay button', { hasText: 'Undo' }).tap(); await pg.waitForTimeout(400);
  ok((await hdr()).includes('Ali deals again'), 'tie rule: undo puts the deal back to "Ali deals again"');
  await pg.locator('.histRow').first().tap(); await pg.waitForTimeout(250);
  await pg.fill('#block-p0 input', '20'); await pg.tap('#saveBtn'); await pg.waitForTimeout(800);   // round 1 now Ali 20 → Ali 14, Sara 0
  ok((await hdr()).includes('Ali deals') && !(await hdr()).includes('again'), 'tie rule: editing an old round recalculates the dealer');
  await pg.tap('#rulesBtn'); await pg.waitForTimeout(200);
  ok((await pg.textContent('body')).includes('deals again'), 'Rules panel explains the tie rule');
  await pg.context().close();

  // ---------- Older saved game without a first dealer ----------
  pg = await newPage();
  await pg.evaluate(() => localStorage.setItem('scorecard-game-v1', JSON.stringify({ screen: 'play', players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }], maxRounds: 5, rounds: [] })));
  await pg.reload(); await pg.waitForTimeout(300);
  ok((await pg.textContent('header p.mono')).includes('A deals'), 'old save without first dealer → first player deals');
  await pg.context().close();

  // ---------- Storage blocked (private mode / full) ----------
  pg = await newPage({}, () => {
    Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); };
    Storage.prototype.getItem = () => { throw new Error('blocked'); };
    Storage.prototype.removeItem = () => { throw new Error('blocked'); };
  });
  await start(pg, ['A', 'B']);
  await pg.tap('[data-theme-toggle]');
  await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('[data-st="won"][data-p="p0"]'); await pg.fill('#block-p1 input', '5'); await pg.tap('#saveBtn'); await pg.waitForTimeout(700);
  ok((await pg.locator('.total[data-pid="p1"]').textContent()).trim() === '5', 'storage blocked: app still plays (just not saved)');
  await pg.tap('#newBtn'); await pg.locator('.overlay button', { hasText: 'New players' }).tap(); await pg.locator('.overlay button', { hasText: 'Delete game' }).tap();
  await pg.waitForTimeout(300); ok(!!(await pg.$('#startBtn')), 'storage blocked: New players still returns to setup');
  await pg.context().close();

  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await b.close();
})();
