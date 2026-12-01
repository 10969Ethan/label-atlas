// Private images never enter LACollect, account sync, or wardrobe exports.
const host=document.querySelector('#private-inspiration');
if(host){
  const input=host.querySelector('input'),status=host.querySelector('[role=status]'),grid=host.querySelector('.private-inspiration-grid');
  let urls=[];
  const db=new Promise((resolve,reject)=>{const request=indexedDB.open('label-atlas-private-inspiration',1);request.onupgradeneeded=()=>request.result.createObjectStore('images',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  db.catch(()=>{});
  async function transact(mode,run){const database=await db;return new Promise((resolve,reject)=>{const tx=database.transaction('images',mode);const request=run(tx.objectStore('images'));tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('儲存被取消'));});}
  async function render(){const list=await transact('readonly',s=>s.getAll());urls.forEach(URL.revokeObjectURL);urls=[];grid.replaceChildren();for(const item of list.reverse()){const f=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption'),del=document.createElement('button');img.src=URL.createObjectURL(item.blob);urls.push(img.src);img.alt='私人穿搭靈感：'+item.name;img.loading='lazy';caption.textContent=item.name;del.type='button';del.textContent='刪除';del.onclick=async()=>{try{await transact('readwrite',s=>s.delete(item.id));await render();status.textContent='已從此瀏覽器刪除';}catch{status.textContent='刪除失敗，請重試';}};f.append(img,caption,del);grid.append(f);}}
  input.addEventListener('change',async()=>{
    input.disabled=true;
    try{for(const file of input.files){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024)throw Error('請選擇 15 MB 以下的 JPG、PNG 或 WebP');status.textContent='正在儲存到此瀏覽器…';const bitmap=await createImageBitmap(file);const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));const c=document.createElement('canvas');c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();const blob=await new Promise(r=>c.toBlob(r,'image/webp',.85));if(!blob)throw Error('無法讀取圖片');await transact('readwrite',s=>s.put({id:crypto.randomUUID(),name:file.name,blob,createdAt:new Date().toISOString()}));}await render();status.textContent='已儲存。只有此瀏覽器可以看到，清除網站資料後會移除。';}
    catch(e){status.textContent=e.name==='QuotaExceededError'?'瀏覽器儲存空間不足，請先刪除部分靈感。':e.message||'無法儲存，請確認瀏覽器允許本機儲存';}
    finally{input.disabled=false;input.value='';}
  });
  render().catch(()=>{status.textContent='此瀏覽器無法使用私人儲存，請確認隱私設定。';input.disabled=true;});
}
