'use strict';
// ---- What the Android app asks of the phone, answered by the browser: files, lists, pages of a PDF, and the sync file on the stick
const Ship=(()=>{
  const APP='1.1',work=new Worker('work.js');let free=-1,listed=[],picks=[],no=0,doc=null,docName='',pdfjs=null,fresh=new Set(),adds={},sheets=[],raw=null;
  const say=(ev,d)=>window.onShip&&onShip(ev,d||{}),J=JSON.stringify,err=t=>J({Error:t}),root=()=>navigator.storage.getDirectory(),LIST=/^m-\d{8}-\d{6}-[0-9a-f]{12}\.json$/;
  const dir=async(...p)=>{let d=await root();for(const n of p)d=await d.getDirectoryHandle(n,{create:true});return d},file=async n=>(await(await dir(...(n.startsWith('new-')?['new']:['files',n[0]]))).getFileHandle(n)).getFile();
  const changes=()=>{const a=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('box:'))try{a.push(JSON.parse(localStorage.getItem(k)))}catch(e){}}return a};
  async function look(){listed=[];for await(const n of (await dir('data')).keys())if(LIST.test(n))listed.push(n);listed.sort().reverse();const e=await navigator.storage.estimate();free=e.quota?e.quota-e.usage:-1}
  work.onmessage=async e=>{const {ev,d}=e.data;
    if(ev==='taken'){await look();say('taken',d);return}
    if(ev==='shot'){raw=d;localStorage.setItem('scanraw',J(d));say('shot');return}
    if(ev==='kept'&&d.N){sheets.push(d.N);raw=null;localStorage.removeItem('scanraw')}
    if(ev==='added'){const f=adds[d.Token];delete adds[d.Token];if(f)f(d);return}
    if(ev==='checked'&&!d.Error){d.Acks.forEach(i=>localStorage.removeItem('box:'+i));delete d.Acks;await look();localStorage.setItem('held:'+d.List.slice(18,30),J({List:d.List,Held:d.Held,Missing:d.Missing.length}));delete d.Held}
    say(ev,d)};
  work.onerror=e=>say('failed',{Text:'The app has a fault: '+(e.message||'unknown')});
  async function lib(){if(!pdfjs){pdfjs=await import('./pdf/pdf.js');pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdf/pdf.worker.js',location.href).href}return pdfjs}
  // Only the pages that are looked at are read from the file, so a manual of some hundred MB opens at once
  async function openPdf(n,f){
    if(n&&n===docName&&doc)return doc;const L=await lib();f=f||await file(n);if(n&&doc){doc.loadingTask.destroy();doc=null;docName=''}
    const r=new L.PDFDataRangeTransport(f.size,null);r.requestDataRange=(a,z)=>f.slice(a,z).arrayBuffer().then(b=>r.onDataRange(a,new Uint8Array(b)));const at=new URL('pdf/',location.href).href;
    const d=await L.getDocument({range:r,disableAutoFetch:true,disableStream:true,rangeChunkSize:262144,cMapUrl:at+'cmaps/',cMapPacked:true,standardFontDataUrl:at+'standard_fonts/',wasmUrl:at+'wasm/',verbosity:0}).promise;if(n){doc=d;docName=n}return d
  }
  let turn=Promise.resolve();
  // One page as a picture. Big drawings: never more than about 16 million points, the most that an iPhone can draw
  const page=(n,p,w,r)=>turn=turn.catch(()=>{}).then(async()=>{const d=await openPdf(n),g=await d.getPage(p),one=g.getViewport({scale:1}),k=Math.min(w/one.width,Math.sqrt(16e6/(one.width*one.height))),v=g.getViewport({scale:k,rotation:(g.rotate+r)%360}),c=document.createElement('canvas');c.width=Math.max(1,Math.floor(v.width));c.height=Math.max(1,Math.floor(v.height));
    await g.render({canvas:c,canvasContext:c.getContext('2d',{alpha:false}),viewport:v,background:'#fff'}).promise;const b=await new Promise(o=>c.toBlob(o,'image/jpeg',.88));c.width=c.height=0;g.cleanup();if(!b)throw Error('no picture');return URL.createObjectURL(b)});
  const hex=a=>Array.from(a,x=>('0'+x.toString(16)).slice(-2)).join('');
  // The same mark of a file as on the desktop: start, end and size
  async function print(f){const p=262144,a=[f.slice(0,p)];if(f.size>p)a.push(f.slice(Math.max(p,f.size-p)));const s=new DataView(new ArrayBuffer(8));s.setBigInt64(0,BigInt(f.size),true);a.push(s.buffer);return hex(new Uint8Array(await crypto.subtle.digest('SHA-1',await new Blob(a).arrayBuffer()))).toUpperCase()}
  const newName=n=>{n=n.replace(/[^\p{L}\p{N}_.\-() ]/gu,'_').trim();const i=n.lastIndexOf('.'),e=i<0?'':n.slice(i),b=(i<0?n:n.slice(0,i)).slice(0,60).trim();return 'new-'+hex(crypto.getRandomValues(new Uint8Array(6)))+' '+(b||'File')+e};
  const input=(many,accept,f,cam)=>{const i=document.createElement('input');i.type='file';i.multiple=many;if(cam)i.setAttribute('capture','environment');if(accept)i.accept=accept;i.style.cssText='position:fixed;left:-99px;opacity:0';document.body.appendChild(i);i.onchange=()=>{const l=Array.from(i.files);i.remove();if(l.length)f(l)};i.oncancel=()=>i.remove();i.click()};
  async function chosen(l){const a=[];picks=l;for(let i=0;i<l.length;i++){const f=l[i],pdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name);let p='';try{p=await print(f)}catch(e){continue}a.push({At:i,Name:f.name.includes('.')?f.name:f.name+(pdf?'.pdf':'.jpg'),Pdf:pdf,Print:p,Size:f.size})}picks.list=a;say('picked')}
  async function take(token,at){
    let pages=0;try{const items=[];for(const k of at){const f=picks[k],p=picks.list.find(x=>x.At===k);let b=f,n=p.Name;if(!p.Pdf&&!/\.(jpe?g|png|bmp)$/i.test(n)){const m=await createImageBitmap(f),c=document.createElement('canvas');c.width=m.width;c.height=m.height;c.getContext('2d').drawImage(m,0,0);b=await new Promise(o=>c.toBlob(o,'image/jpeg',.9));if(!b)throw Error('this kind of picture cannot be read: '+n);n=n.replace(/\.[^.]*$/,'')+'.jpg'}n=newName(n);fresh.add(n);items.push({N:n,B:b});if(p.Pdf)try{const d=await openPdf('',f);pages+=d.numPages;d.loadingTask.destroy()}catch(e){}else pages++}
      const d=await new Promise(ok=>{adds[token]=ok;work.postMessage({do:'add',token,items})});say('copied',Object.assign({Pages:pages},d))}
    catch(e){say('copied',{Token:token,Error:e.message||String(e)})}
  }
  // ---- Scanner. The camera of the phone takes the picture; here it is put upright and made small enough to work with
  async function shot([f]){
    say('working');const u=URL.createObjectURL(f);try{const i=new Image();await new Promise((a,b)=>{i.onload=a;i.onerror=()=>b(Error('it is not a picture'));i.src=u});const k=Math.min(1,3300/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);c.getContext('2d',{alpha:false}).drawImage(i,0,0,c.width,c.height);const blob=await new Promise(o=>c.toBlob(o,'image/jpeg',.92));c.width=c.height=0;if(!blob)throw Error('the phone has no memory for it');work.postMessage({do:'shot',blob})}
    catch(e){say('failed',{Text:'The picture could not be read: '+e.message})}finally{URL.revokeObjectURL(u)}
  }
  async function loadScan(){const l=[];let r=false;for await(const n of (await dir('scan')).keys())if(/^p-\d+-\d+x\d+\.jpg$/.test(n))l.push(n);else if(n==='raw.jpg')r=true;sheets=l.sort((a,b)=>a.split('-')[1]-b.split('-')[1]);raw=r?JSON.parse(localStorage.getItem('scanraw')||'null'):null}
  async function saveScan(token,title,order,photos){
    try{const l=order.filter(n=>sheets.includes(n)).concat(sheets.filter(n=>!order.includes(n)));if(!l.length)throw Error('there are no pages');const d=await dir('scan'),ps=[];for(const n of l){const s=n.replace('.jpg','').split('-')[2].split('x');ps.push({B:await(await d.getFileHandle(n)).getFile(),W:+s[0],H:+s[1]})}
      const items=photos?ps.map((p,i)=>({N:newName(title+' '+(i+1)+'.jpg'),B:p.B})):[{N:newName(title+'.pdf'),B:Paper.pdf(ps)}],mark=photos?'':await print(items[0].B);items.forEach(x=>fresh.add(x.N));
      const a=await new Promise(ok=>{adds[token]=ok;work.postMessage({do:'add',token,items})});say('copied',Object.assign({Pages:l.length},photos?{}:{Print:mark},a))}
    catch(e){say('copied',{Token:token,Error:e.message||String(e)})}
  }
  // ---- The answer for the PC: what is here, and what was ticked, typed and added
  async function answer(ship){
    const held=JSON.parse(localStorage.getItem('held:'+ship)||'null'),l=changes().filter(c=>c.Ship===ship).sort((a,b)=>a.At<b.At?-1:1),fs=[],blobs=[];
    for(const c of l)for(const f of c.Files||[]){const b=await file(f.N);if(b.size!==f.S)throw Error('"'+c.Title+'" cannot be read any more');fs.push({N:f.N,S:f.S});blobs.push(b)}
    const h=new TextEncoder().encode(J({Kind:'back',Ship:ship,At:Date.now(),App:APP,List:held?held.List:'',Held:held?held.Held:[],Changes:l,Files:fs})),n=new DataView(new ArrayBuffer(8));n.setBigInt64(0,BigInt(h.length),true);
    return new File(['SHIPSYNC1\n',n.buffer,h,...blobs,'SHIPEND\n'],'From iPhone.ship',{type:'application/octet-stream'})
  }
  async function hand(f){
    if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false;if(e.name!=='NotAllowedError')throw e}}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);return true
  }
  return{look,page,
    async begin(){
      if(!('serviceWorker'in navigator)||!navigator.storage||!navigator.storage.getDirectory)throw Error('Open this page in Safari (not in a private tab, and with iOS 17 or newer).');
      await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await Promise.race([new Promise(o=>navigator.serviceWorker.addEventListener('controllerchange',o,{once:true})),new Promise(o=>setTimeout(o,4000))]);
      if(navigator.storage.persist)navigator.storage.persist().catch(()=>{});await look();await loadScan()},
    home:()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches,
    fetchStick(){input(true,'',l=>{say('taking',{Part:0});work.postMessage({do:'take',files:l})})},
    async sendBack(ship){return hand(await answer(ship))},
    async openPdf(n){try{const d=await openPdf(n);return{Pages:d.numPages}}catch(e){return e.name==='PasswordException'?{Error:'This PDF has a password'}:{Error:'This PDF could not be opened: '+e.message}}},
    state:()=>J({App:APP,Chosen:true,Ready:true,OnCard:false,HasCard:true,Free:free}),lists:()=>J(listed),changes:()=>J(changes()),
    put(id,t){try{localStorage.setItem('box:'+id,t);if(localStorage.getItem('box:'+id)!==t)throw Error('not kept');JSON.parse(t).Files&&JSON.parse(t).Files.forEach(f=>fresh.delete(f.N));return '{}'}catch(e){return err(e.message)}},
    drop(id){localStorage.removeItem('box:'+id);return '{}'},dropNew(n){fresh.delete(n);work.postMessage({do:'drop',n});return '{}'},
    check(name){const k=[...fresh].map(n=>['',n]);changes().forEach(c=>(c.Files||[]).forEach(f=>k.push([c.Id,f.N])));work.postMessage({do:'check',name,keep:k})},
    search(q,l){work.postMessage({do:'search',no:++no,q,list:JSON.parse(l)});return no},stopSearch(){work.postMessage({do:'search',no:++no})},
    choose(){input(true,'application/pdf,image/*',chosen)},picked:()=>J(picks.list||[]),take(t,at){take(t,JSON.parse(at))},stopCopy(){work.postMessage({do:'stop'})},
    open(n){file(n).then(f=>hand(new File([f],n.slice(n.startsWith('new-')?17:13),{type:f.type||'application/octet-stream'}))).catch(e=>say('failed',{Text:'It could not be opened: '+e.message}));return '{}'},
    pick(){},shoot(){input(false,'image/*',shot,1)},scan:()=>J({Pages:sheets,Raw:raw?raw.At:0}),corners:()=>raw?J({C:raw.C}):err('the picture is gone. Take it again'),keepPage(c,mode,quarter){work.postMessage({do:'page',c:JSON.parse(c),mode,quarter})},saveScan(t,title,order,photos){saveScan(t,title,JSON.parse(order),photos)},
    dropPage(n){const f=n==='raw'?'raw.jpg':n;if(n==='raw'){raw=null;localStorage.removeItem('scanraw')}else sheets=sheets.filter(x=>x!==n);work.postMessage({do:'wipe',list:[f]});return '{}'},clearScan(){work.postMessage({do:'wipe',list:sheets.concat('raw.jpg')});sheets=[];raw=null;localStorage.removeItem('scanraw')}}
})();
