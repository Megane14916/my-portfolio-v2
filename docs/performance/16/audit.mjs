import puppeteer from 'puppeteer-core';
import lighthouse from 'lighthouse';
import fs from 'node:fs';
const out = process.argv[2] || 'baseline';
fs.mkdirSync(out,{recursive:true});
const pages = {home:'/',about:'/about/',works:'/works/',work:'/works/book-bear/',blog:'/blog/',article:'/blog/share-preview/'};
const browser = await puppeteer.launch({channel:'chrome',headless:true});
const page = await browser.newPage();
const cdp = await page.createCDPSession();
const chrome = await browser.version();
const hosts = {preview:'https://my-portfolio-v2.yoanz.workers.dev',prod:'https://yoanz.dev'};
const settings = {onlyCategories:['performance'],disableStorageReset:true,throttlingMethod:'devtools',
  throttling:{requestLatencyMs:80,downloadThroughputKbps:10000,uploadThroughputKbps:3000,cpuSlowdownMultiplier:2},
  screenEmulation:{mobile:true,width:390,height:844,deviceScaleFactor:2,disabled:false},
  pauseAfterLoadMs:1100,pauseAfterFcpMs:1100,cpuQuietThresholdMs:1000,networkQuietThresholdMs:1000};
try {
for (const [site,origin] of Object.entries(hosts)) for (const [name,path] of Object.entries(pages)) {
  for(let i=1;i<=3;i++) {
    const file = out+'/'+site+'-'+name+'-'+i+'.json';
    if(fs.existsSync(file)) continue;
    await page.goto('about:blank');
    await cdp.send('Network.clearBrowserCache');
    await cdp.send('Storage.clearDataForOrigin',{origin,storageTypes:'all'});
    const rows=[];
    for(const mode of ['cold','warm']) {
      const {lhr} = await lighthouse(origin+path,{...settings},undefined,page);
      if(lhr.runtimeError) throw Error(lhr.runtimeError.message);
      const a=lhr.audits, net=a['network-requests'].details.items;
      const doc=net.find(r=>r.resourceType==='Document');
      if(doc?.statusCode!==200) throw Error(JSON.stringify(doc));
      const api=net.filter(r=>r.url.startsWith(origin+'/api/'));
      const vital=await page.evaluate(async()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        const el=await new Promise(resolve=>{
          const obs=new PerformanceObserver(list=>{
            const node=list.getEntries().at(-1)?.element;
            resolve(node ? node.tagName+' '+node.className+' '+(node.innerText||node.alt||'').slice(0,45):null);
            obs.disconnect();
          });
          obs.observe({type:'largest-contentful-paint',buffered:true});
          setTimeout(()=>resolve(null),500);
        });
        return {el,ttfb:nav.responseStart};
      });
      const val=k=>Math.round(a[k].numericValue);
      const bytes=rs=>rs.reduce((n,r)=>n+r.transferSize,0);
      const fonts=net.filter(r=>r.resourceType==='Font');
      const row={site,name,mode,i,chrome,time:lhr.fetchTime,lcp:val('largest-contentful-paint'),element:vital.el,
        cls:a['cumulative-layout-shift'].numericValue,tbt:val('total-blocking-time'),ttfb:Math.round(vital.ttfb),
        bytes:bytes(net),fonts:fonts.length,fontBytes:bytes(fonts),api:api.length?Math.round(Math.max(...api.map(r=>r.networkEndTime))):null,
        beacons:net.filter(r=>r.url.includes('cloudflareinsights.com')||r.url.includes('/cdn-cgi/rum')).length,
        requests:api.map(r=>[r.url.slice(origin.length),r.statusCode,Math.round(r.networkEndTime)]),
        types:Object.fromEntries([...new Set(net.map(r=>r.resourceType))].map(t=>[t,bytes(net.filter(r=>r.resourceType===t))]))};
      if(![row.lcp,row.cls,row.tbt,row.ttfb,row.bytes].every(Number.isFinite)) throw Error(JSON.stringify(row));
      console.log(site,name,i,mode,row.lcp,row.bytes,row.element);
      rows.push(row);
    }
    fs.writeFileSync(file,JSON.stringify(rows,null,2));
  }
}
} finally {await browser.close()}
