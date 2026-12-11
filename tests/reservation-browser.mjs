import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const root=resolve('.');
const mime={'.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.js':'application/javascript'};
const server=createServer(async(req,res)=>{
  try {
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(path!==root&&!path.startsWith(root+sep))throw Error('outside root');
    const data=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(data);
  } catch {res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/reservation-magazine.html';
const browser=await chromium.launch({headless:true});
const shotDir='test-artifacts/reservation';
await mkdir(shotDir,{recursive:true});
try{
  for(const width of [1440,768,390,320]){
    const context=await browser.newContext({viewport:{width,height:width>=768?1000:844},deviceScaleFactor:1});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    // UI behavior must not depend on third-party images, fonts, or booking sites.
    await page.route('**/*',route=>route.request().url().startsWith(url.split('/reservation')[0])?route.continue():route.abort());
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#count').waitFor();
    assert.equal(await page.locator('.ticket').count(),25);
    assert.equal(await page.locator('.hotel').count(),15);
    assert.equal(await page.locator('.scan-table').count(),4);
    assert.equal(await page.locator('.plan').count(),21);
    assert.equal(await page.locator('.review').count(),26);
    assert.equal(await page.locator('[data-filter="now"]').getAttribute('aria-pressed'),'true');
    const overflow=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,win:window.innerWidth}));
    assert.ok(overflow.doc<=overflow.win+1,JSON.stringify({width,overflow}));
    await page.screenshot({path:shotDir+'/'+width+'-overview.png'});
    await page.locator('[data-filter="all"]').click();
    assert.equal(await page.locator('.ticket:visible').count(),25);
    await page.locator('#ticket-search').fill('エッフェル塔');
    assert.equal(await page.locator('.ticket:visible').count(),1);
    await page.locator('#ticket-search').fill('');
    await page.locator('#ticket-city').selectOption('rome');
    assert.ok(await page.locator('.ticket:visible').count()>0);
    await page.locator('#ticket-city').selectOption('all');
    const checkbox=page.locator('.ticket:visible input[type=checkbox]').first(),key=await checkbox.getAttribute('data-check');
    await checkbox.check();
    assert.equal(await page.locator('#done-num').innerText(),'1');
    await page.reload({waitUntil:'domcontentloaded'});
    assert.ok(await page.locator('[data-check="'+key+'"]').isChecked());
    await page.locator('[data-filter="todo"]').click();
    assert.equal(await page.locator('.ticket:visible').count(),24);
    await page.locator('#use-recommended').click();
    assert.equal(await page.locator('#budget-total').innerText(),'286,900円');
    assert.equal(await page.locator('#budget-nights').innerText(),'8 / 8泊');
    await page.locator('[data-hotel-city="barcelona"]').click();
    assert.equal(await page.locator('.hotel:visible').count(),7);
    await page.locator('#hotel-sort').selectOption('price');
    assert.equal(await page.locator('#barcelona .hotel').first().getAttribute('id'),'BCN00522');
    await page.locator('#barcelona .hotel').first().locator('.hotel-more > summary').click();
    assert.ok(await page.locator('#BCN00522 .hotel-more').evaluate(el=>el.open));
    await page.locator('#barcelona [data-compare="BCN00522"]').check();
    await page.locator('#barcelona [data-compare="BCN00281"]').check();
    await page.locator('#compare-open').click();
    assert.equal(await page.locator('#compare-body .compare-item').count(),2);
    assert.match(await page.locator('#compare-body').innerText(),/1室1泊 約/);
    await page.locator('#compare-panel').screenshot({path:shotDir+'/'+width+'-comparison.png'});
    await page.locator('#compare-close').click();
    await page.locator('#hotels').scrollIntoViewIfNeeded();
    await page.screenshot({path:shotDir+'/'+width+'-hotels.png'});
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#budget-total').innerText(),'286,900円');
    assert.equal(await page.locator('#compare-count').innerText(),'2');
    await page.locator('#clear-budget').click();
    assert.equal(await page.locator('#budget-total').innerText(),'0円');
    await page.goto(url+'#BCN00281');
    assert.equal(await page.locator('#barcelona').isVisible(),true);
    assert.ok(await page.locator('#BCN00281 .hotel-more').evaluate(el=>el.open));
    assert.equal(errors.length,0,errors.join('\n'));
    const after=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    assert.ok(after,'page-level overflow after interaction at '+width);
    console.log('PASS '+width+'px: counts, filters, persistence, budget, sorting, compare, deep link, overflow');
    await context.close();
  }
}finally{await browser.close();await new Promise(r=>server.close(r));}
