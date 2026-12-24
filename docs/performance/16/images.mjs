import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage();
  await page.setViewport({width:390,height:844,isMobile:true,deviceScaleFactor:2});
  const cdp=await page.createCDPSession();
  await cdp.send('Network.enable');
  const images=new Map();
  cdp.on('Network.responseReceived',({type,response,requestId})=>{
    if(type!=='Image'||!response.url.startsWith('https://'))return;
    const url=new URL(response.url);
    images.set(requestId,{host:url.hostname,path:url.pathname,bytes:0});
  });
  cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
    if(images.has(requestId))images.get(requestId).bytes=encodedDataLength;
  });
  await page.goto('https://yoanz.dev/',{waitUntil:'load',timeout:60000});
  await new Promise(resolve=>setTimeout(resolve,9000));
  console.log(JSON.stringify([...images.values()].sort((a,b)=>b.bytes-a.bytes),null,2));
} finally {await browser.close()}
