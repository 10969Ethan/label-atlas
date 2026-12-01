const root = new URL('../../',import.meta.url);
let catalog;
const catalogData = () => catalog ||= fetch(new URL('data/style-looks.json',root)).then(r=>{
  if (!r.ok) throw Error('穿搭圖集讀取失敗');
  return r.json();
}).catch(e=>{catalog=null;throw e});
const esc = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href = (path) => new URL(path,root).href;
const brands = l => l.brands.map(b=>'<a href="'+href('?q='+encodeURIComponent(b))+'">'+esc(b)+'</a>').join(' · ');
const terms={shirt:/襯衫/,tee:/素 T|白 T|背心/,jacket:/外套|夾克/,hoodie:/帽 T|衛衣/,pants:/長褲|直筒褲/,shorts:/短褲/};
function showLook(l,base,trigger) {
  const dialog=document.createElement('dialog'); dialog.className='look-detail';
  const bottom=['pants','shorts','skirt'].includes(base?.category);
  const advice=base ? '保留'+base.label+'，'+(bottom?'上身試試'+l.items['上身']:'下身搭配'+l.items['下身'])+'，再以'+l.items['鞋']+'收尾。' : '從'+l.items['上身']+'與'+l.items['下身']+'開始，再依天氣疊穿。';
  dialog.innerHTML='<button class="look-close" aria-label="關閉">×</button><img src="'+href(l.image)+'" alt="'+esc(l.title)+'"><div><h3>'+esc(l.title)+'</h3><p>'+esc(l.occasion)+'</p><h4>建議搭配單品</h4><dl>'+Object.entries(l.items).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><h4>'+ (base?'和你這件的關係':'搭配方式')+'</h4><p>'+esc(advice)+'</p><div>'+l.palette.map(c=>'<i class="look-color" style="background:'+c+'" title="'+c+'"></i>').join('')+'</div><p>相近風格品牌 · '+brands(l)+'</p><footer>攝影 · <a target="_blank" rel="noopener" href="'+esc(l.source.url)+'">'+esc(l.source.artist)+'</a> · <a target="_blank" rel="noopener" href="'+l.source.licenseUrl+'">'+l.source.license+'</a></footer></div>';
  const save=window.LACollect?.button({type:'look',id:'look:'+l.id,title:l.title,url:href('closet/?look='+l.id),image:href(l.image)});
  if(save) dialog.lastElementChild.append(save);
  document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();trigger?.focus()};dialog.showModal();
}
async function rail(host,select,base) {
  const token=Symbol(); host.lookToken=token; host.hidden=true;
  try {
    const list=select(await catalogData());
    if(!host.isConnected || host.lookToken!==token) return;
    host.replaceChildren();
    if(!list.length) return;
    const h=document.createElement('h4');h.textContent=base?'穿搭照片':'這個品牌的穿搭參考';
    const grid=document.createElement('div');grid.className='look-rail';
    for(const l of list){
      const b=document.createElement('button');b.type='button';
      b.innerHTML='<img loading="lazy" src="'+href(l.image)+'" alt=""><span>'+esc(l.title)+'</span>';
      b.onclick=()=>showLook(l,base,b);grid.append(b);
    }
    host.append(h,grid);host.hidden=false;
  }catch(e){console.warn(e)}
}
export function directionLooks(el,id,base) {
  const pattern=terms[base.category];
  const relevance=l=>Number(Boolean(pattern?.test(Object.values(l.items).join(' '))));
  return rail(el,list=>list.filter(l=>l.direction===id).sort((a,b)=>relevance(b)-relevance(a)).slice(0,2),base);
}
export function brandLooks(el,name) {
  return rail(el,list=>list.filter(l=>l.brands.some(b=>b.toLowerCase()===name.toLowerCase())).slice(0,4));
}
export async function openSavedLook(id) {
  const look=(await catalogData()).find(l=>l.id===id); if(look)showLook(look);
}
