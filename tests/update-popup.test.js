// "Update available" popup when a new version is released.
const {chromium,devices}=require('playwright'); const fs=require('fs');
const path=require('path');
const U=process.env.BASE_URL, SITE=process.env.SITE_DIR+'/', SLOW=process.env.SLOW_FLAG;
const CUR=+require('fs').readFileSync(SITE+'sw.js','utf8').match(/VERSION = "v(\d+)"/)[1];

const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+'  '+m); if(!c) process.exitCode=1; };
let n=CUR;
const release=(tag)=>{ n++;
  fs.writeFileSync(SITE+'sw.js',fs.readFileSync(SITE+'sw.js','utf8').replace(/VERSION = "v\d+"/,`VERSION = "v${n}"`));
  fs.writeFileSync(SITE+'index.html',fs.readFileSync(SITE+'index.html','utf8').replace(/<title>(REL\d+ )?/,`<title>${tag} `)); };
const popup=pg=>pg.locator('.overlay .dTitle',{hasText:'Update available'});
const back=pg=>pg.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))); // app comes back to the front
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({...devices['iPhone 13']}); const pg=await ctx.newPage();
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(U); await pg.evaluate(()=>navigator.serviceWorker.ready); await pg.waitForTimeout(800);
 ok(!(await popup(pg).count()),'first visit: no update popup');
 await pg.reload(); await pg.waitForTimeout(500);
 await pg.tap('[data-count="3"]'); for (const [i,x] of ['Ali','Sara','Omar'].entries()) await pg.fill(`[data-name="${i}"]`,x);
 await pg.tap('#startBtn'); await pg.waitForTimeout(300);
 // release while app open, user comes back to app
 release('REL1'); await back(pg); await pg.waitForTimeout(1500);
 ok(await popup(pg).isVisible(),'new release → "Update available" popup');
 ok((await pg.title()).indexOf('REL1')<0,'still old version until tapped');
 await pg.locator('.overlay button',{hasText:'Update now'}).tap(); await pg.waitForLoadState(); await pg.waitForTimeout(800);
 ok((await pg.title()).startsWith('REL1'),'Update now → new version loaded');
 ok(await pg.locator('.nameBtn',{hasText:'Sara'}).isVisible(),'game kept after update');
 ok(!(await popup(pg).count()),'no popup again after updating');
 // Later
 release('REL2'); await back(pg); await pg.waitForTimeout(1500);
 await pg.locator('.overlay button',{hasText:'Later'}).tap(); await pg.waitForTimeout(400);
 ok(!(await pg.$('.overlay')) && (await pg.title()).startsWith('REL1'),'Later closes, keeps playing');
 await back(pg); await pg.waitForTimeout(1200); ok(!(await popup(pg).count()),'Later: not asked again this session');
 await pg.reload(); await pg.waitForTimeout(600); ok((await pg.title()).startsWith('REL2'),'next open has the new version anyway');
 // don't interrupt round entry
 await pg.tap('#addBtn'); await pg.waitForTimeout(300);
 release('REL3'); await back(pg); await pg.waitForTimeout(2000);
 ok(!(await popup(pg).count()) && !!(await pg.$('#roundOverlay')),'round screen open: popup waits');
 await pg.tap('#cancelRound').catch(async()=>{ await pg.evaluate(()=>closeRound()); });
 await pg.waitForTimeout(1500); ok(await popup(pg).isVisible(),'popup shows after round screen closes');
 ok(errs.length===0,'no page errors '+JSON.stringify(errs));
 await b.close();
})();
