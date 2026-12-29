'use strict';
importScripts('paper.js');
// ---- The slow work, away from the screen: taking files in from the stick, counting them, and searching the text of the manuals
const FILE=/^(?:new-)?[0-9a-f]{12} [^\/\\]+$/,LIST=/^m-\d{8}-\d{6}-[0-9a-f]{12}\.json$/,MAGIC='SHIPSYNC1\n',END='SHIPEND\n';
let searchNo=0,stop=false;const say=(ev,d)=>postMessage({ev,d}),utf=new TextDecoder();
const root=()=>navigator.storage.getDirectory();
async function dir(...p){let d=await root();for(const n of p)d=await d.getDirectoryHandle(n,{create:true});return d}
const place=n=>n.startsWith('new-')?['new']:['files',n[0]];
async function file(n){return(await(await dir(...place(n))).getFileHandle(n)).getFile()}
async function names(d){const a=[];for await(const [n,h] of d.entries())if(h.kind==='file')a.push([n,h]);return a}
async function drop(d,n){try{await d.removeEntry(n);return true}catch(e){return false}}
const text=async n=>(await(await(await dir('data')).getFileHandle(n)).getFile()).text();
async function lists(){return(await names(await dir('data'))).map(x=>x[0]).filter(n=>LIST.test(n)).sort().reverse()}

// Writes one file. It is only as long as what was written, so a copy that was cut off is never taken for a whole one
async function write(d,name,blob,go){
  const h=await(await d.getFileHandle(name,{create:true})).createSyncAccessHandle();let at=0;
  try{h.truncate(0);const step=4<<20;while(at<blob.size){if(stop)throw Error('Stopped');const b=new Uint8Array(await blob.slice(at,Math.min(blob.size,at+step)).arrayBuffer());if(!b.length)throw Error('the stick stopped answering');let k=0;while(k<b.length){const n=h.write(k?b.subarray(k):b,{at:at+k});if(!n)throw Error('there is no room left on the phone');k+=n}at+=b.length;if(go)go(b.length)}h.flush()}
  finally{h.close()}
}
async function open(f){
  const a=new Uint8Array(await f.slice(0,18).arrayBuffer());if(a.length<18||utf.decode(a.subarray(0,10))!==MAGIC)return{Bad:'is not a sync file of the calendar'};
  const n=Number(new DataView(a.buffer).getBigInt64(10,true));if(n<2||n>f.size||n>2e8)return{Bad:'is not complete'};let h;try{h=JSON.parse(await f.slice(18,18+n).text())}catch(e){return{Bad:'is not complete'}}
  const l=h.Files||[],sum=l.reduce((s,x)=>s+x.S,0);if(f.size!==18+n+sum+8||await f.slice(f.size-8).text()!==END)return{Bad:'is not complete. Copy it once more on the PC'};return{h,at:18+n}
}
// The list goes in last: until everything of it that is on the stick is here, the phone keeps showing the sync before
async function take(files){
  stop=false;const out={Files:0,Bytes:0,Notes:[],List:''};
  try{
    const packs=[];for(const f of files){const p=await open(f);if(p.Bad){out.Notes.push('"'+f.name+'" '+p.Bad+'.');continue}if(p.h.Kind!=='sync'&&p.h.Kind!=='part'){out.Notes.push('"'+f.name+'" is the answer for the PC, not a sync file.');continue}packs.push(Object.assign(p,{f}))}
    const have=new Map();for(const c of '0123456789abcdef')for(const [n,h] of await names(await dir('files',c)))have.set(n,h);
    const job=[],late=[];for(const p of packs){let at=p.at;for(const x of p.h.Files||[]){const b=p.f.slice(at,at+x.S);at+=x.S;if(LIST.test(x.N)){late.push([x,b]);continue}if(!FILE.test(x.N)||x.N.startsWith('new-'))continue;const h=have.get(x.N);if(h&&(await h.getFile()).size===x.S)continue;job.push([x,b])}}
    const all=Math.max(1,job.reduce((s,j)=>s+j[0].S,0)),est=await navigator.storage.estimate();if(est.quota&&all+(100<<20)>est.quota-est.usage)throw Error('there is not enough room on the phone: '+Math.ceil(all/1073741824*10)/10+' GB is needed');
    let done=0,last=0,k=0;for(const [x,b] of job){k++;const d=await dir('files',x.N[0]);try{await write(d,x.N,b,n=>{done+=n;const t=Date.now();if(t-last>200){last=t;say('taking',{Part:Math.floor(100*done/all),No:k,Of:job.length,Name:x.N.slice(13)})}})}catch(e){await drop(d,x.N);throw e}out.Files++;out.Bytes+=x.S}
    late.sort((a,b)=>a[0].N<b[0].N?-1:1);for(const [x,b] of late){await write(await dir('data'),x.N,b);out.List=x.N}
  }catch(e){out.Error=e.name==='QuotaExceededError'?'there is no room left on the phone':e.message||String(e)}
  say('taken',out)
}
// Counts what is here against the list, and clears what no list needs any more
async function check(name,keep){
  const o={List:name};
  try{
    const L=JSON.parse(await text(name));if(!L.End)throw Error('the last sync did not finish. Sync once more');const need=new Map(L.Files.map(f=>[f.N,f])),have=new Map();let k=0;
    for(const c of '0123456789abcdef'){for(const [n,h] of await names(await dir('files',c)))have.set(n,(await h.getFile()).size);say('checking',{Part:Math.floor(++k*100/16)})}
    o.Missing=[];o.Held=[];let gb=0;for(const [n,f] of need)if(have.get(n)===f.S)o.Held.push(f.I);else{o.Missing.push(n);gb+=f.S}
    o.Have=o.Held.length;o.All=need.size;o.MissSize=gb;o.Gone=0;o.Acks=L.Acks||[];
    const box=await dir('new'),want=new Set(keep.filter(k=>!o.Acks.includes(k[0])).map(k=>k[1]));for(const [n] of await names(box))if(!want.has(n))await drop(box,n);
    if(!o.Missing.length){
      const known=new Set(),old=[];let sure=true;const ship=L.Ship.Id;
      for(const l of await lists()){if(l===name)continue;let x=null;try{x=JSON.parse(await text(l))}catch(e){}if(l.endsWith('-'+ship+'.json')){if(l<name){old.push(l);if(x)x.Files.forEach(f=>known.add(f.N))}else sure=false}else if(x&&x.End)x.Files.forEach(f=>need.set(f.N,f));else sure=false}
      if(sure){for(const n of known)if(!need.has(n)&&have.has(n)&&FILE.test(n)&&await drop(await dir(...place(n)),n))o.Gone++;const d=await dir('data');for(const l of old)await drop(d,l)}
    }
  }catch(e){o.Error=e.message||String(e)}
  say('checked',o)
}
async function search(no,query,list){
  const words=query.toLowerCase().trim().split(/\s+/);let total=0;
  for(let i=0;i<list.length&&no===searchNo;i++){
    const hits=[];let t='';try{t=await(await file(list[i])).text()}catch(e){continue}let page=0,b=[];
    const flush=()=>{if(page>0&&hits.length<60){const s=b.join(' ').replace(/\s+/g,' '),low=s.toLowerCase();let at=-1;const all=low.length===s.length&&words.every(w=>{const k=low.indexOf(w);if(at<0)at=k;return k>=0});if(all){const a=Math.max(0,at-50),z=Math.min(s.length,at+110);hits.push({Page:page,Text:(a>0?'... ':'')+s.slice(a,z)+(z<s.length?' ...':'')})}}b=[]};
    for(const l of t.split(/\r?\n/)){const m=/^--- Page (\d+) ---$/.exec(l);if(m){flush();page=+m[1]}else b.push(l)}flush();
    if(no!==searchNo)return;total+=hits.length;say('found',{No:no,Name:list[i],Hits:hits,Part:Math.floor((i+1)*100/list.length)});if(total>600)break;await new Promise(r=>setTimeout(r))
  }
  if(no===searchNo)say('found',{No:no,Done:true,Many:total>600})
}
// A file that was added on the phone
async function add(token,items){
  stop=false;const out=[];try{const all=Math.max(1,items.reduce((s,x)=>s+x.B.size,0));let done=0;for(const x of items){const d=await dir('new');try{await write(d,x.N,x.B,n=>{done+=n;say('copying',{Token:token,Part:Math.floor(100*done/all)})})}catch(e){await drop(d,x.N);throw e}out.push({N:x.N,S:x.B.size})}say('added',{Token:token,Files:out})}
  catch(e){for(const f of out)await drop(await dir('new'),f.N);say('added',{Token:token,Error:e.message||String(e)})}
}
// ---- Scans: raw.jpg is the picture just taken, p-<time>-<width>x<height>.jpg are the finished pages
const canvas=(w,h)=>{const c=new OffscreenCanvas(w,h);return[c,c.getContext('2d',{willReadFrequently:true})]};
async function points(b,most){const m=await createImageBitmap(b),k=Math.min(1,most/Math.max(m.width,m.height)),w=Math.max(1,Math.round(m.width*k)),h=Math.max(1,Math.round(m.height*k)),[c,g]=canvas(w,h);g.drawImage(m,0,0,w,h);m.close();const px=g.getImageData(0,0,w,h).data;c.width=c.height=1;return{px,w,h}}
async function shot(blob){stop=false;try{const p=await points(blob,420),c=Paper.corners(p.px,p.w,p.h);await write(await dir('scan'),'raw.jpg',blob);say('shot',{At:Date.now(),C:c})}catch(e){say('failed',{Text:'The picture could not be kept: '+(e.message||e)})}}
async function page(c,mode,quarter){
  stop=false;try{const d=await dir('scan'),p=await points(await(await d.getFileHandle('raw.jpg')).getFile(),3300),at=c.map((v,i)=>Math.max(0,Math.min(1,v))*(i%2?p.h:p.w));if(!Paper.round(at))throw Error('the four corners cross each other. Move them again');
    let [w,h]=Paper.size(at,2340,mode!=='Photo'),o=Paper.straight(p.px,p.w,p.h,at,w,h);p.px=null;Paper.clean(o,w,h,mode);o=Paper.turn(o,w,h,quarter);if(quarter%2)[w,h]=[h,w];
    const [k,g]=canvas(w,h);g.putImageData(new ImageData(o,w,h),0,0);const b=await k.convertToBlob({type:'image/jpeg',quality:.78}),n='p-'+Date.now()+'-'+w+'x'+h+'.jpg';try{await write(d,n,b)}catch(e){await drop(d,n);throw e}await drop(d,'raw.jpg');say('kept',{N:n})}
  catch(e){say('kept',{Error:e.message||String(e)})}
}
let line=Promise.resolve();
onmessage=e=>{const m=e.data;if(m.do==='stop'){stop=true;return}if(m.do==='search'){searchNo=m.no;if(m.list)search(m.no,m.q,m.list);return}
  line=line.then(()=>m.do==='take'?take(m.files):m.do==='check'?check(m.name,m.keep):m.do==='add'?add(m.token,m.items):m.do==='drop'?dir('new').then(d=>drop(d,m.n)):m.do==='shot'?shot(m.blob):m.do==='page'?page(m.c,m.mode,m.quarter):m.do==='wipe'?dir('scan').then(async d=>{for(const n of m.list)await drop(d,n)}):0).catch(()=>{})};
