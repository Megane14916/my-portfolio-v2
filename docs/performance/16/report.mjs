import fs from 'node:fs';
const dir=process.argv[2] || 'baseline';
const rows=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().flatMap(f=>JSON.parse(fs.readFileSync(dir+'/'+f)));
const med=(group,fn)=>{
  const values=group.map(fn).filter(Number.isFinite).sort((a,b)=>a-b);
  return values.length===3?values[1]:null;
};
const pages={home:'トップ',about:'About',works:'作品一覧',work:'Book Bear',blog:'ブログ一覧',article:'長文記事'};
let text='# モバイル計測結果\n\n各欄は3回の中央値。時間は ms、容量は KiB。フォントはキャッシュを含むリクエスト数。API はページ内の最後の /api/ 応答終了時刻で、3回とも観測できなければ — とする。LCP 要素は候補のタグ名・クラス名とテキスト冒頭を示す。\n';
for(const site of ['prod','preview']){
  text+='\n## '+(site==='prod'?'yoanz.dev':'my-portfolio-v2.yoanz.workers.dev')+'\n\n|ページ|訪問|LCP|CLS|TBT|TTFB|転送|画像|フォント数|フォント転送|API|LCP 要素|\n|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|\n';
  for(const [name,title] of Object.entries(pages)) for(const mode of ['cold','warm']){
    const group=rows.filter(r=>r.site===site&&r.name===name&&r.mode===mode);
    if(group.length!==3) throw Error([site,name,mode,group.length].join(' '));
    const metric=k=>med(group,r=>r[k]);
    const kib=fn=>Math.round(med(group,fn)/1024);
    const elements=[...new Set(group.map(r=>r.element?.replace(/ +/g,' ').slice(0,22)||'未取得'))].join(' / ');
    text+='|'+[title,mode==='cold'?'初回':'再訪',metric('lcp'),metric('cls').toFixed(4),metric('tbt'),metric('ttfb'),kib(r=>r.bytes),kib(r=>r.types.Image||0),metric('fonts'),kib(r=>r.fontBytes),metric('api')??'—',elements].join('|')+'|\n';
  }
}
console.log(text.trimEnd());
