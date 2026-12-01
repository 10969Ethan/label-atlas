#!/usr/bin/env node
// Node 20+. GET (not HEAD): some official stores reject HEAD requests.
import {readFile} from 'node:fs/promises';
const looks=JSON.parse(await readFile(new URL('../data/style-looks.json',import.meta.url),'utf8'));
const urls=[...new Set(looks.filter(l=>['official','embed'].includes(l.source?.kind)).map(l=>l.source.url))];
async function check(url){
  const redirects=[];let current=url;
  try{
    for(let hop=0;hop<7;hop++){
      const parsed=new URL(current);if(!['https:','http:'].includes(parsed.protocol))throw Error('Unsupported protocol');
      const r=await fetch(current,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'LABEL-ATLAS-Link-Checker/1.0','Accept':'text/html'}});
      const status=r.status,location=r.headers.get('location');await r.body?.cancel();
      if([301,302,303,307,308].includes(status)&&location){const next=new URL(location,current).href;redirects.push({from:current,status,to:next});current=next;continue;}
      return {url,finalUrl:current,status,redirects,result:status===200?(redirects.length?'redirect':'ok'):status===404||status===410?'broken':'non-200',note:[401,403,429].includes(status)?'可能是驗證或防爬限制，需人工開啟確認；不等於連結已失效。':undefined};
    }
    throw Error('Too many redirects');
  }catch(e){return {url,finalUrl:current,status:null,redirects,result:'error',note:e.message+(e.cause?.code?' ('+e.cause.code+')':'')};}
}
const results=[];
for(let i=0;i<urls.length;i+=4)results.push(...await Promise.all(urls.slice(i,i+4).map(check)));
const counts=results.reduce((o,r)=>(o[r.result]=(o[r.result]||0)+1,o),{});
if(process.argv.includes('--json'))console.log(JSON.stringify({checkedAt:new Date().toISOString(),counts,results},null,2));
else{for(const r of results){console.log(`[${r.result.toUpperCase()} ${r.status??'—'}] ${r.url}`);for(const hop of r.redirects)console.log(`  ${hop.status} → ${hop.to}`);if(r.note)console.log('  '+r.note);}console.log(`共 ${results.length} 個網址：${JSON.stringify(counts)}。HTTP 200 只表示可存取，內容是否仍是穿搭頁需人工確認。`);}
if(results.some(r=>!['ok','redirect'].includes(r.result)))process.exitCode=1;
