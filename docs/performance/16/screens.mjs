import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out=process.argv[2] || 'screens';
const pages = {home:'/',about:'/about/',works:'/works/',work:'/works/book-bear/',blog:'/blog/',article:'/blog/share-preview/'};
fs.mkdirSync(out,{recursive:true});
const browser=await puppeteer.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage();
  for(const [width,height] of [[390,844],[1440,900]]) {
    await page.setViewport({width,height,deviceScaleFactor:1,isMobile:width===390});
    for(const [name,path] of Object.entries(pages)) {
      const response=await page.goto('https://yoanz.dev'+path,{waitUntil:'load',timeout:60000});
      if(!response.ok()) throw Error(path);
      await page.evaluate(async()=>{
        await document.fonts.ready;
        for (const img of document.images) img.loading='eager';
        await Promise.allSettled(Array.from(document.images,img=>img.decode()));
      });
      await page.waitForNetworkIdle({idleTime:900,timeout:15000}).catch(()=>{});
      const details=await page.evaluate(()=>{
        const a=document.querySelector('a[href="mailto:contact@yoanz.dev"]');
        return {width:document.documentElement.scrollWidth,mail:a && [a.textContent.trim(),a.getAttribute('aria-label'),!!a.querySelector('svg')],
          images:performance.getEntriesByType('resource').filter(r=>r.initiatorType==='img').sort((a,b)=>b.encodedBodySize-a.encodedBodySize).slice(0,4).map(r=>[new URL(r.name).pathname,r.encodedBodySize]),
          beaconPaths:performance.getEntriesByType("resource").map(r=>new URL(r.name)).filter(u=>u.hostname==="static.cloudflareinsights.com"||u.pathname.startsWith("/cdn-cgi/rum")).map(u=>u.hostname+u.pathname.split("/").slice(0,3).join("/")),
          analytics:document.querySelectorAll('script[src*="cloudflareinsights"],script[data-cf-beacon]').length};
      });
      console.log(name,width,JSON.stringify(details));
      if(name==='home' && (details.mail?.[0]!==''||details.mail[1]!=='メール'||!details.mail[2])) throw Error('home mail');
      if(name==='about' && details.mail?.[0]!=='contact@yoanz.dev') throw Error('about mail');
      await page.screenshot({path:out+'/'+name+'-'+width+'.webp',type:'webp',quality:84,fullPage:true});
    }
  }
} finally {await browser.close()}
