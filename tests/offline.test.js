// Offline mode: saved copy, airplane mode, upgrades, weak signal.
const {chromium,devices}=require('playwright'); const fs=require('fs');
const path=require('path');
const U=process.env.BASE_URL, SITE=process.env.SITE_DIR+'/', SLOW=process.env.SLOW_FLAG;
const CUR=+require('fs').readFileSync(SITE+'sw.js','utf8').match(/VERSION = "v(\d+)"/)[1];

const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+'  '+m); if(!c) process.exitCode=1; };
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({...devices['iPhone 13']}); let pg=await ctx.newPage();
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(U); await pg.evaluate(()=>navigator.serviceWorker.ready); await pg.waitForTimeout(500);
 ok(await pg.evaluate(()=>caches.keys()).then(k=>k.includes('scorecard-v'+CUR)),'first online visit saves a copy');
 // start a game
 await pg.tap('[data-count="3"]'); for (const [i,n] of ['Ali','Sara','Omar'].entries()) await pg.fill(`[data-name="${i}"]`,n);
 await pg.tap('#startBtn'); await pg.waitForTimeout(300);
 await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('scorecard-game-v1'));s.rounds=[{deltas:{p0:10,p1:-6,p2:20}}];localStorage.setItem('scorecard-game-v1',JSON.stringify(s));});
 // offline
 await ctx.setOffline(true);
 await pg.reload(); await pg.waitForTimeout(800);
 ok(await pg.locator('.nameBtn',{hasText:'Sara'}).isVisible(),'offline reload: board + names show');
 ok((await pg.textContent('body')).includes('-6'),'offline reload: scores kept');
 await pg.tap('#addBtn'); await pg.waitForTimeout(300); ok(!!(await pg.$('#roundOverlay')),'offline: can score a round');
 await pg.close(); pg=await ctx.newPage(); pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(U); await pg.waitForTimeout(600);
 ok(await pg.locator('.nameBtn',{hasText:'Ali'}).isVisible(),'offline: opening the app fresh works');
 const r=await pg.evaluate(async()=>(await fetch('icons/icon-192.png')).ok); ok(r,'offline: icon served from saved copy');
 // upgrade: back online, change the app on the "server"
 await ctx.setOffline(false);
 fs.writeFileSync(SITE+'index.html',fs.readFileSync(SITE+'index.html','utf8').replace('<title>','<title>NEWVER '));
 await pg.reload(); await pg.waitForTimeout(600);
 ok((await pg.title()).startsWith('NEWVER'),'online: new version shows on the very next open');
 await ctx.setOffline(true); await pg.reload(); await pg.waitForTimeout(600);
 ok((await pg.title()).startsWith('NEWVER'),'offline after upgrade: saved copy is the new version, not stale');
 await ctx.setOffline(false);
 // version bump deletes the old copy
 fs.writeFileSync(SITE+'sw.js',fs.readFileSync(SITE+'sw.js','utf8').replace(`"v${CUR}"`,`"v${CUR+1}"`));
 await pg.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
 await pg.waitForTimeout(1500);
 const keys=await pg.evaluate(()=>caches.keys()); ok(keys.includes('scorecard-v'+(CUR+1)) && !keys.includes('scorecard-v'+CUR),'version bump replaces old copy '+JSON.stringify(keys));
 // slow network falls back to saved copy after ~3s
 fs.writeFileSync(SLOW,'1');
 const t0=Date.now(); await pg.reload({waitUntil:'domcontentloaded'}); const dt=Date.now()-t0;
 ok(dt<5000 && await pg.locator('.nameBtn',{hasText:'Ali'}).isVisible(),`weak signal: opened saved copy in ${dt}ms`);
 fs.unlinkSync(SLOW);
 ok(errs.length===0,'no page errors '+JSON.stringify(errs));
 await b.close();
})();
