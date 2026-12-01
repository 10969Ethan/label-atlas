const root = new URL('../../',import.meta.url);
let catalog;
const catalogData = () => catalog ||= fetch(new URL('data/style-looks.json',root)).then(r=>{
  if (!r.ok) throw Error('穿搭圖集讀取失敗');
  return r.json();
}).catch(e=>{catalog=null;throw e});
const esc = x => String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href = path => new URL(path,root).href;
const official = l => l.source?.kind === 'official' && /^https:\/\//.test(l.source.url);
const sourceLabel = l => official(l) ? '來源：'+l.source.brand+'｜'+l.source.site : 'LABEL ATLAS 示意';
const external = l => 'href="'+esc(l.source.url)+'" target="_blank" rel="noopener noreferrer"';
const brands = l => l.brands.map(b=>'<a href="'+href('?q='+encodeURIComponent(b))+'">'+esc(b)+'</a>').join(' · ');
const terms={vest:/背心/,tank:/背心|內搭/,baselayer:/內搭|長袖/,knit:/針織|毛衣/,cardigan:/開襟|針織/,dresspants:/西裝褲|打褶褲/,jeans:/牛仔|丹寧/,linenpants:/寬褲|亞麻|直筒褲/,chinos:/卡其|斜紋/,cargopants:/工作|登山|工裝/,sweatpants:/運動|寬褲/,shirt:/襯衫/,tee:/素 T|白 T|背心/,jacket:/外套|夾克/,hoodie:/帽 T|衛衣/,pants:/長褲|直筒褲/,shorts:/短褲/};
function reportLink(l,button) {
  try {
    let reports;
    try { reports=JSON.parse(localStorage.getItem('la.lookLinkReports')||'[]'); } catch { reports=[]; }
    if(!Array.isArray(reports)) reports=[];
    const report={url:l.source.url,lookId:l.id,reportedAt:new Date().toISOString()};
    localStorage.setItem('la.lookLinkReports',JSON.stringify([...reports.filter(r=>r.url!==report.url),report]));
    button.textContent='已記錄於此瀏覽器';button.disabled=true;
  } catch { button.textContent='無法儲存，請確認瀏覽器允許本機儲存'; }
}
function showLook(l,base,trigger) {
  const dialog=document.createElement('dialog'); dialog.className='look-detail';
  dialog.setAttribute('aria-label',l.title);
  const bottom=['pants','dresspants','jeans','linenpants','chinos','cargopants','sweatpants','shorts','skirt'].includes(base?.category);
  const advice=base ? '保留'+base.label+'，'+(bottom?'上身試試'+l.items['上身']:'下身搭配'+l.items['下身'])+'，再以'+l.items['鞋']+'收尾。' : '從'+l.items['上身']+'與'+l.items['下身']+'開始，再依天氣疊穿。';
  dialog.innerHTML='<button class="look-close" aria-label="關閉">×</button><figure><img src="'+href(l.image)+'" alt="'+esc(l.title)+'的自製人台示意圖"><figcaption>'+ (official(l)?'示意圖，實際穿搭請看官方頁面。':'LABEL ATLAS 原創穿搭示意。') +'<br>剪裁、紋理與配件為簡化示意，並非官方商品。</figcaption></figure><div><p class="look-eyebrow">'+(official(l)?'OFFICIAL REFERENCE':'LABEL ATLAS STUDY')+'</p><h3>'+esc(l.title)+'</h3><p>'+esc(l.note)+'</p><p>'+esc(l.occasion)+'</p><h4>建議搭配單品</h4><dl>'+Object.entries(l.items).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><h4>'+ (base?'和你這件的關係':'搭配方式')+'</h4><p>'+esc(advice)+'</p><div aria-label="建議配色">'+l.palette.filter(c=>/^#[\da-f]{6}$/i.test(c)).map(c=>'<i class="look-color" style="background:'+c+'" title="'+c+'"></i>').join('')+'</div><p>相近風格品牌 · '+brands(l)+'</p>'+(official(l)?'<a class="look-primary" '+external(l)+'>看官方穿搭 ↗</a>':'')+'<footer><strong>'+esc(sourceLabel(l))+'</strong><br>'+esc(l.source.title)+'<br>查核日期：'+esc(l.source.checked)+'<br>'+(official(l)?'連結可能包含整季系列；這套配色與組合是 LABEL ATLAS 的穿搭提案，非逐件復刻。':'自製人台示意，沒有引用品牌照片。')+'</footer><div class="look-actions"></div><p class="look-report-note">連結回報只儲存在此瀏覽器，不會自動傳送。</p></div>';
  const actions=dialog.querySelector('.look-actions');
  const save=window.LACollect?.button({type:'look',id:'look:'+l.id,title:l.title,url:href('closet/?look='+l.id),image:href(l.image)});
  if(save) actions.append(save);
  if(official(l)) { const b=document.createElement('button');b.type='button';b.className='look-report';b.textContent='回報連結失效';b.onclick=()=>reportLink(l,b);actions.append(b); }
  document.body.append(dialog);dialog.querySelector('.look-close').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();trigger?.focus()};dialog.showModal();
}
async function rail(host,select,base) {
  const token=Symbol(); host.lookToken=token; host.hidden=true;
  try {
    const list=select(await catalogData());
    if(!host.isConnected || host.lookToken!==token) return;
    host.replaceChildren();if(!list.length) return;
    const h=document.createElement('h4');h.textContent=base?'官方穿搭靈感':'這個品牌的穿搭參考';
    const intro=document.createElement('p');intro.className='look-caption';intro.textContent='示意圖，實際穿搭請看官方頁面。點圖開啟官方，或查看搭配詳情。';
    const grid=document.createElement('div');grid.className='look-rail';
    for(const l of list){
      const card=document.createElement('article');card.className='look-card';
      const tag=official(l)?'a':'button';
      card.innerHTML='<'+tag+' class="look-visual" '+(official(l)?external(l):'type="button"')+' aria-label="'+esc(l.title)+(official(l)?'：開啟官方穿搭（新分頁）':'：查看示意')+'"><img loading="lazy" src="'+href(l.image)+'" alt="'+esc(l.title)+'的自製人台示意"><span class="look-badge">'+(official(l)?'官方參考 ↗':'示意')+'</span></'+tag+'><div class="look-card-body"><h5>'+esc(l.title)+'</h5><p>'+esc(l.note)+'</p><small>'+esc(sourceLabel(l))+'</small><button type="button" class="look-open">搭配詳情 ＋</button></div>';
      const b=card.querySelector('.look-open');b.onclick=()=>showLook(l,base,b);
      if(!official(l))card.querySelector('.look-visual').onclick=e=>showLook(l,base,e.currentTarget);
      grid.append(card);
    }
    host.append(h,intro,grid);host.hidden=false;
  }catch(e){console.warn(e)}
}
export function directionLooks(el,id,base={}) {
  const pattern=terms[base.category];
  const relevance=l=>Number(Boolean(pattern?.test(Object.values(l.items).join(' '))));
  return rail(el,list=>list.filter(l=>l.direction===id).sort((a,b)=>relevance(b)-relevance(a)).slice(0,2),base);
}
export function brandLooks(el,name) {
  const same=b=>b?.toLowerCase()===name.toLowerCase();
  const exact=l=>Number(official(l)&&same(l.source.brand));
  return rail(el,list=>list.filter(l=>same(l.source?.brand)||l.brands.some(same)).sort((a,b)=>exact(b)-exact(a)).slice(0,4));
}
export async function openSavedLook(id) {
  const look=(await catalogData()).find(l=>l.id===id); if(look)showLook(look);
}
