// Setup, scoring variants, dealer/LEAD rules, editing, saving, end of game,
// screen sizes, themes, reduced motion and safety.
const {chromium,devices}=require('./coverage');
const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+'  '+m); if(!c) process.exitCode=1; };
const path=require('path');
const FILE='file://'+path.resolve(__dirname,'..','index.html');
(async()=>{
 const b=await chromium.launch(); const errs=[];
 const newPage=async(opts={})=>{ const ctx=await b.newContext({...devices['iPhone 13'],...opts}); const pg=await ctx.newPage();
   pg.on('pageerror',e=>errs.push(e.message)); pg.on('console',m=>{ if(m.type()==='error' && !/fonts\.g/.test(m.text())) errs.push(m.text()); });
   await pg.goto(FILE); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); return pg; };
 const helpers=pg=>({
   st:()=>pg.evaluate(()=>JSON.parse(localStorage.getItem('scorecard-game-v1')||'null')),
   btn:t=>pg.locator('.overlay button',{hasText:t}),
   score:async(w,hands,opts={})=>{ await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap(`[data-st="won"][data-p="${w}"]`);
     if(opts.joker) await pg.locator(`#ctrl-${w} .chip`,{hasText:opts.joker}).tap();
     if(opts.hf) await pg.locator(`#ctrl-${w} [data-hf="${opts.hf}"]`).tap();
     for(const [id,v] of Object.entries(hands)) await pg.fill(`#block-${id} input`,String(v));
     await pg.tap('#saveBtn'); await pg.waitForTimeout(900); },
   start:async(names,rounds=10,dealer=0)=>{ await pg.tap(`[data-count="${names.length}"]`);
     for(const [i,n] of names.entries()) await pg.fill(`[data-name="${i}"]`,n);
     await pg.tap(`[data-dealer="${dealer}"]`); await pg.tap(`[data-rounds="${rounds}"]`); await pg.tap('#startBtn'); await pg.waitForTimeout(400); },
   header:()=>pg.textContent('header p.mono'),
 });

 // ---------- Setup ----------
 let pg=await newPage(); let h=helpers(pg);
 for(const n of [2,3,4,5]){ await pg.tap(`[data-count="${n}"]`); ok(await pg.locator('[data-name]:visible').count()===n,`setup: ${n} players shows ${n} name rows`); }
 ok(!(await pg.$('[data-count="1"]')) && !(await pg.$('[data-count="6"]')),'setup: only 2–5 players offered');
 ok((await pg.textContent('#nameRows')).includes('★'),'setup: 5th player gets ★');
 await pg.tap('[data-count="3"]'); await pg.tap('#startBtn'); await pg.waitForTimeout(300);
 ok(JSON.stringify((await h.st()).players.map(p=>p.name))==='["Player 1","Player 2","Player 3"]','setup: blank names become Player 1/2/3');
 ok((await h.header()).includes('/ 10'),'setup: default 10 rounds');

 // ---------- Board before round 1 ----------
 await pg.locator('[data-firstdealer="p2"]').tap(); await pg.waitForTimeout(200);
 ok((await h.st()).firstDealer==='p2' && (await h.header()).includes('Player 3 deals'),'board: D can be moved before round 1');
 ok(!(await pg.$('.badge')),'board: no LEAD badge at 0–0–0');

 // ---------- Scoring variants ----------
 await h.score('p0',{p1:4,p2:9},{joker:'Dbl ×4'});
 let s=await h.st(); ok(JSON.stringify(s.rounds[0].deltas)==='{"p0":-24,"p1":16,"p2":36}','scoring: double joker ×4 → -24 / 16 / 36');
 ok(!(await pg.$('[data-firstdealer]')),'board: D is fixed after round 1');
 ok((await h.header()).includes('Player 3 deals'),'dealer: highest total (36) deals');
 ok((await pg.locator('.badge').count())===1 && (await pg.locator('.pcard',{has:pg.locator('.badge')}).getAttribute('data-pid'))==='p0','LEAD badge on clear leader (lowest)');
 ok((await pg.locator('.pcard[data-pid="p1"]').textContent()).includes('+16'),'last-round points under total');
 const order=await pg.$$eval('.pcard',els=>els.map(e=>e.dataset.pid)); ok(order.join()==='p0,p1,p2','board sorted lowest total first');
 const th=await pg.textContent('table thead'); ok(['Player 1','Player 2','Player 3'].every(n=>th.includes(n)),'history header shows names');
 // handed-from without joker
 await h.score('p1',{p0:3,p2:2},{hf:'p2'});
 s=await h.st(); ok(JSON.stringify(s.rounds[1].deltas)==='{"p0":3,"p1":-6,"p2":12}','scoring: handed-from +10 adds to hand → 3 / -6 / 12');
 // tie for LEAD → no badge; tie for dealer → who scored more last round
 await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1'));
   s.rounds=[{deltas:{p0:10,p1:10,p2:0}},{deltas:{p0:5,p1:15,p2:20}},{deltas:{p0:15,p1:5,p2:0}}]; localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
 await pg.reload(); await pg.waitForTimeout(500);
 ok((await h.header()).includes('Player 2 deals again'),'dealer tie (30–30) with last dealer in it → last dealer (P2) deals again');
 // tie that doesn't include last round's dealer → whoever scored more last round
 await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1')); s.firstDealer='p0';
   s.rounds=[{deltas:{p0:-6,p1:10,p2:4}},{deltas:{p0:16,p1:-6,p2:6}}]; localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
 await pg.reload(); await pg.waitForTimeout(500);
 ok((await h.header()).includes('Player 1 deals') && !(await h.header()).includes('again'),'dealer tie without last dealer (P2 dealt) → scored more last round (P1 +16)');
 // same, but equal last round too → first in player order
 await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1')); s.firstDealer='p0';
   s.rounds=[{deltas:{p0:-6,p1:8,p2:8}}]; localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
 await pg.reload(); await pg.waitForTimeout(500);
 ok((await h.header()).includes('Player 2 deals'),'dealer tie, equal last round, dealer not in it → first in player order (P2)');
 // three-way tie including last dealer → they deal again
 await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1')); s.firstDealer='p2';
   s.rounds=[{deltas:{p0:5,p1:5,p2:5}}]; localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
 await pg.reload(); await pg.waitForTimeout(500);
 ok((await h.header()).includes('Player 3 deals again'),'three-way tie including last dealer → last dealer (P3) deals again');
 ok(await pg.locator('.pcard[data-pid="p2"] .dealer.on').count()===1,'D icon sits on the player who deals again');
 await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1'));
   s.rounds=[{deltas:{p0:5,p1:5,p2:20}}]; localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
 await pg.reload(); await pg.waitForTimeout(500);
 ok(!(await pg.$('.badge')),'LEAD tie (5–5) → no badge');

 // ---------- Edit a round ----------
 await pg.locator('.histRow').first().tap().catch(()=>{}); await pg.waitForTimeout(250);
 const editable=!!(await pg.$('#roundOverlay'));
 if(editable) await pg.tap('#cancelBtn');
 await pg.evaluate(()=>localStorage.clear()); await pg.reload();
 await h.start(['Ali','Sara','Omar'],5);
 await h.score('p0',{p1:5,p2:7});
 await pg.locator('.histRow').first().tap(); await pg.waitForTimeout(250);
 await pg.fill('#block-p1 input','20'); await pg.tap('#saveBtn'); await pg.waitForTimeout(900);
 s=await h.st(); ok(s.rounds.length===1 && s.rounds[0].deltas.p1===20,'edit round: change value updates that round (no new round)');
 ok((await pg.locator('.total[data-pid="p1"]').textContent()).trim()==='20','edit round: total updated on board');

 // ---------- Persistence ----------
 await pg.reload(); await pg.waitForTimeout(500);
 ok((await pg.locator('.nameBtn',{hasText:'Sara'}).isVisible()) && (await h.st()).rounds.length===1,'reload keeps game');
 await pg.tap('[data-theme-toggle]'); const th1=await pg.evaluate(()=>document.documentElement.dataset.theme);
 await pg.reload(); await pg.waitForTimeout(300); ok(await pg.evaluate(()=>document.documentElement.dataset.theme)===th1,'theme choice remembered after reload');

 // ---------- Rules ----------
 await pg.tap('#rulesBtn'); await pg.waitForTimeout(200); ok((await pg.textContent('body')).includes('highest total'),'Rules panel opens');
 await pg.tap('#rulesBtn'); await pg.waitForTimeout(200);

 // ---------- Finish, celebrate, rematch ----------
 for(let i=0;i<4;i++) await h.score('p'+(i%3),{['p'+((i+1)%3)]:i+1,['p'+((i+2)%3)]:2});
 ok(!!(await pg.$('.winnerBox')),'game ends after 5 rounds');
 ok(!(await pg.$('#addBtn')),'no + Score round after game over');
 const win=(await pg.textContent('.winnerName')).trim(); const tot=await pg.$$eval('.total',e=>e.map(x=>[x.dataset.pid,+x.textContent]));
 const low=tot.sort((a,b)=>a[1]-b[1])[0][0]; ok(win===(await h.st()).players.find(p=>p.id===low).name,`winner is the lowest total (${win})`);
 ok((await pg.textContent('.winnerBox')).includes('Most round wins'),'game-over stats shown');
 ok(await pg.evaluate(()=>!!document.querySelector('canvas')),'confetti canvas drawn');
 await pg.tap('#rematchBtn'); await h.btn('Play again').tap(); await pg.waitForTimeout(400);
 s=await h.st(); ok(s.rounds.length===0 && s.maxRounds===5 && s.players.map(p=>p.name).join()==='Ali,Sara,Omar','Play again: same players, same round count, scores 0');
 await pg.context().close();

 // ---------- Layout on different screens ----------
 for(const [name,opts] of [['iPhone SE (320px)',devices['iPhone SE']],['iPhone mini/SE2 (375px)',{viewport:{width:375,height:667},isMobile:true,hasTouch:true}],['small 320px',{viewport:{width:320,height:640},isMobile:true,hasTouch:true}],['iPad',devices['iPad Mini']]]){
   const ctx=await b.newContext(opts); const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
   await p.goto(FILE); await p.evaluate(()=>localStorage.clear()); await p.reload();
   const hh=helpers(p); await hh.start(['Abdullah','Sara','Mohammed','Fatima','Omar'],10);
   await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1')); s.rounds=Array.from({length:6},(_,i)=>({deltas:{p0:-12,p1:150,p2:7*i,p3:-24,p4:50}})); localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
   await p.reload(); await p.waitForTimeout(600);
   const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   ok(over<=0,`${name}: no sideways scroll with 5 long names + big scores`);
   await p.tap('#newBtn'); await p.waitForTimeout(450);
   const box=await p.locator('.sheet').boundingBox(); const vw=p.viewportSize().width;
   ok(box.x>=0 && box.x+box.width<=vw+1,`${name}: popup fits screen`);
   await p.keyboard.press('Escape'); await p.waitForTimeout(300);
   const totalsFit=await p.$$eval('.pcard .total',els=>els.every(e=>e.getBoundingClientRect().right<=innerWidth));
   ok(totalsFit,`${name}: every score fully visible`);
   await p.tap('#addBtn'); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>{const o=document.getElementById('roundOverlay'); return o.scrollWidth<=o.clientWidth+1;}),`${name}: round-entry screen fits`);
   await p.tap('#cancelBtn'); await p.waitForTimeout(200);
   await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.tap('[data-count="5"]');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: setup screen fits`);
   await ctx.close();
 }

 // ---------- Reduced motion + light theme ----------
 pg=await newPage({reducedMotion:'reduce',colorScheme:'light'}); h=helpers(pg);
 await h.start(['A','B'],5); await h.score('p0',{p1:3});
 await pg.tap('#undoBtn'); await h.btn('Undo').tap(); await pg.waitForTimeout(100);
 ok((await h.st()).rounds.length===0 && !(await pg.$('.overlay')),'reduced motion: popups work instantly');
 ok(await pg.evaluate(()=>document.documentElement.dataset.theme!=='dark' && getComputedStyle(document.body).backgroundColor!=='rgb(0, 0, 0)'),'light phone setting → light theme');
 await pg.context().close();

 // ---------- Safety ----------
 pg=await newPage(); h=helpers(pg);
 await h.start(['<img src=x onerror=alert(1)>','B'],5);
 ok(!(await pg.$('img[src="x"]')),'names are shown as text, not run as code');
 await pg.evaluate(()=>localStorage.setItem('scorecard-game-v1','{broken json'));
 await pg.reload(); await pg.waitForTimeout(300); ok(!!(await pg.$('#startBtn')),'corrupt saved data → falls back to setup, no crash');
 await pg.context().close();

 ok(errs.length===0,'no page errors anywhere '+JSON.stringify(errs));
 await b.close();
})();
