// Main game flow, driven through the real UI on an emulated iPhone.
const {chromium,devices}=require('./coverage');
const path=require('path');
const FILE='file://'+path.resolve(__dirname,'..','index.html');

const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+'  '+m); if(!c) process.exitCode=1; };
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({...devices['iPhone 13']}); const pg=await ctx.newPage();
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('console',m=>{ if(m.type()==='error' && !/fonts\.g/.test(m.text())) errs.push(m.text()); });
 await pg.goto(FILE); await pg.evaluate(()=>localStorage.clear()); await pg.reload();
 const st=()=>pg.evaluate(()=>JSON.parse(localStorage.getItem('scorecard-game-v1')||'null'));
 const btn=t=>pg.locator('.overlay button',{hasText:t});
 // setup
 await pg.tap('[data-count="3"]'); for (const [i,n] of ['Ali','Sara','Omar'].entries()) await pg.fill(`[data-name="${i}"]`,n);
 await pg.tap('[data-dealer="2"]'); await pg.tap('[data-rounds="5"]'); await pg.tap('#startBtn'); await pg.waitForTimeout(300);
 ok((await pg.textContent('header p.mono')).includes('Omar deals'),'first dealer chosen on setup');
 // score a round via UI (Ali wins with joker x2, handed from Sara; Omar 7)
 const score=async(w,hands,opts={})=>{ await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap(`[data-st="won"][data-p="${w}"]`);
   if(opts.joker) await pg.locator(`#ctrl-${w} .chip`,{hasText:'Joker ×2'}).tap();
   if(opts.hf) await pg.locator(`#ctrl-${w} [data-hf="${opts.hf}"]`).tap();
   for(const [id,v] of Object.entries(hands)) await pg.fill(`#block-${id} input`,String(v));
   await pg.tap('#saveBtn'); await pg.waitForTimeout(900); };
 await score('p0',{p1:5,p2:7},{joker:true,hf:'p1'});
 let s=await st(); ok(JSON.stringify(s.rounds[0].deltas)==='{"p0":-12,"p1":30,"p2":14}','scoring: joker x2 + handed-from +10 → -12 / 30 / 14');
 ok((await pg.textContent('header p.mono')).includes('Sara deals'),'dealer moves to highest total');
 // cheat round
 await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('[data-st="cheat"][data-p="p2"]'); await pg.tap('#saveBtn'); await pg.waitForTimeout(900);
 s=await st(); ok(JSON.stringify(s.rounds[1].deltas)==='{"p0":0,"p1":0,"p2":50}','cheat round: +50 / 0 / 0');
 // empty hand warning
 await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('[data-st="won"][data-p="p1"]'); await pg.fill('#block-p0 input','3'); await pg.tap('#saveBtn'); await pg.waitForTimeout(200);
 ok(await btn('Save as 0').isVisible(),'empty hand asks before saving');
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); ok(!(await pg.$('.overlay')) && !!(await pg.$('#roundOverlay')),'Esc closes popup, round screen stays');
 await pg.tap('#saveBtn'); await btn('Save as 0').tap(); await pg.waitForTimeout(900);
 s=await st(); ok(s.rounds.length===3 && s.rounds[2].deltas.p2===0,'save as 0 works');
 // edit round from history
 await pg.locator('.histRow').first().tap(); await pg.waitForTimeout(250); ok((await pg.textContent('#roundOverlay h2'))==='Edit round 1','tap history opens edit');
 await pg.tap('#cancelBtn'); await pg.waitForTimeout(200);
 // scroll position kept after opening/closing round screen
 await pg.evaluate(()=>scrollTo(0,250)); await pg.waitForTimeout(100); const y0=await pg.evaluate(()=>scrollY);
 await pg.tap('#addBtn'); await pg.waitForTimeout(250); await pg.tap('#cancelBtn'); await pg.waitForTimeout(200);
 ok(Math.abs((await pg.evaluate(()=>scrollY))-y0)<2,`scroll position kept after Cancel (was ${y0})`);
 // rename: Enter saves once, Esc cancels
 await pg.evaluate(()=>scrollTo(0,0)); let saves=0; await pg.exposeFunction('countSave',()=>saves++);
 await pg.evaluate(()=>{ const o=localStorage.setItem.bind(localStorage); localStorage.setItem=(k,v)=>{ if(k==='scorecard-game-v1') window.countSave(); o(k,v); }; });
 await pg.locator('.nameBtn[data-edit="p0"]').tap(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Alia'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
 ok((await st()).players[0].name==='Alia' && saves===1,`rename with Enter saves once (saves=${saves})`);
 await pg.locator('.nameBtn[data-edit="p0"]').tap(); await pg.keyboard.type('XXX'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
 ok((await st()).players[0].name==='Alia','Esc cancels rename');
 // undo confirm
 await pg.tap('#undoBtn'); await btn('Cancel').tap(); ok((await st()).rounds.length===3,'undo cancel keeps rounds');
 await pg.tap('#undoBtn'); await btn('Undo').tap(); await pg.waitForTimeout(300); ok((await st()).rounds.length===2,'undo removes last round');
 // tap outside closes New game popup
 await pg.tap('#newBtn'); await pg.mouse.click(10,10); await pg.waitForTimeout(300); ok(!(await pg.$('.overlay')),'tap outside closes New game popup');
 // New game menu: Back returns to the menu, Keep playing closes
 await pg.tap('#newBtn'); await btn('Same players').tap(); await pg.waitForTimeout(50);
 ok(await btn('Restart').isVisible(),'menu → confirm step in same sheet');
 await btn('Back').tap(); ok(await btn('New players').isVisible(),'Back returns to menu');
 await btn('Keep playing').tap(); await pg.waitForTimeout(300); ok(!(await pg.$('.overlay')) && (await st()).rounds.length===2,'Keep playing closes, nothing lost');
 // swipe down closes
 await pg.tap('#undoBtn'); await pg.waitForTimeout(400);
 await pg.evaluate(()=>{ const sh=document.querySelector('.sheet'); const r=sh.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+40;
   const ev=(t,yy)=>sh.dispatchEvent(new PointerEvent(t,{pointerType:'touch',clientX:x,clientY:yy,bubbles:true}));
   ev('pointerdown',y); for(let d=10;d<=150;d+=20) ev('pointermove',y+d); ev('pointerup',y+150); });
 await pg.waitForTimeout(300); ok(!(await pg.$('.overlay')) && (await st()).rounds.length===2,'swipe down closes without undoing');
 // small swipe snaps back
 await pg.tap('#undoBtn'); await pg.waitForTimeout(400);
 await pg.evaluate(()=>{ const sh=document.querySelector('.sheet'); const r=sh.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+40;
   const ev=(t,yy)=>sh.dispatchEvent(new PointerEvent(t,{pointerType:'touch',clientX:x,clientY:yy,bubbles:true}));
   ev('pointerdown',y); ev('pointermove',y+40); ev('pointerup',y+40); });
 await pg.waitForTimeout(300); ok(!!(await pg.$('.overlay')),'small swipe keeps sheet open');
 ok(await pg.evaluate(()=>document.activeElement.textContent.trim())==='Cancel','safe button focused');
 await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
 // finish game -> celebration
 await score('p2',{p0:2,p1:4}); await score('p1',{p0:1,p2:9}); await score('p0',{p1:3,p2:3});
 await pg.waitForTimeout(100);
 ok(!!(await pg.$('.winnerBox')) && !!(await pg.$('#rematchBtn')),'game over screen');
 // New game → Same players (two steps)
 await pg.tap('#newBtn'); await btn('Same players').tap(); await btn('Restart').tap(); await pg.waitForTimeout(300);
 s=await st(); ok(s.rounds.length===0 && s.players.length===3,'same players restart');
 // New game → New players
 await pg.tap('#newBtn'); await btn('New players').tap(); await btn('Delete game').tap(); await pg.waitForTimeout(300);
 ok(!!(await pg.$('#startBtn')) && (await st())===null,'new players → setup, game wiped');
 // theme toggle
 await pg.tap('[data-theme-toggle]'); const th=await pg.evaluate(()=>document.documentElement.dataset.theme); ok(th==='light'||th==='dark','theme toggles');
 // pinch zoom allowed
 ok(!(await pg.$eval('meta[name=viewport]',m=>m.content)).includes('user-scalable=no'),'pinch-zoom allowed');
 ok(errs.length===0,'no page errors '+JSON.stringify(errs));
 await b.close();
})();
