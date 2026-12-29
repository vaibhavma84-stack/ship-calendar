'use strict';
// ---- Excel and Word files as they look, read on the phone itself. Nothing is changed in the file
const Office=(()=>{
  const xml=t=>new DOMParser().parseFromString(t,'text/xml'),all=(n,t)=>Array.from(n.getElementsByTagNameNS('*',t)),one=(n,t)=>n&&all(n,t)[0],kids=(n,t)=>n?Array.from(n.children).filter(c=>!t||c.localName===t):[],kid=(n,t)=>kids(n,t)[0],at=(n,a)=>n&&(n.getAttribute(a)||n.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main',a))||'';
  const url=(n,e)=>'zip/'+encodeURIComponent(n)+'/'+encodeURIComponent(e),part=async(n,e)=>{const r=await fetch(url(n,e));return r.ok?xml(await r.text()):null};
  const col=r=>{let c=0;for(const h of r){if(h<'A'||h>'Z')break;c=c*26+h.charCodeAt(0)-64}return c},rowOf=r=>+r.replace(/\D/g,'');
  const text=n=>all(n,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');
  const IDX='000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ');
  function colour(c,theme){
    if(!c)return '';let h=at(c,'rgb')?at(c,'rgb').slice(-6):at(c,'indexed')!==''?IDX[+at(c,'indexed')]||'':at(c,'theme')!==''?theme[+at(c,'theme')]||'':'';if(!/^[0-9a-f]{6}$/i.test(h))return '';
    const t=+at(c,'tint')||0;if(t)h=[0,2,4].map(i=>{const v=parseInt(h.substr(i,2),16);return('0'+Math.round(t<0?v*(1+t):v+(255-v)*t).toString(16)).slice(-2)}).join('');return '#'+h
  }
  const MN='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '),clean=f=>f.replace(/\[[^\]]*\]|"[^"]*"|\\./g,'');
  function number(v,id,f){
    const n=+v;if(isNaN(n))return v;const c=clean(f||'').split(';')[0].toLowerCase(),date=id>=14&&id<=22||id>=45&&id<=47||/[dy]|m{3}/.test(c)&&!/general/.test(c)||/h.*m/.test(c);
    if(date){const d=new Date(Math.round((n-25569)*864e5)),z=x=>('0'+x).slice(-2),day=z(d.getUTCDate())+'-'+MN[d.getUTCMonth()]+'-'+d.getUTCFullYear(),h=z(d.getUTCHours())+':'+z(d.getUTCMinutes()),onlyTime=n<1||id>=18&&id<=21||id>=45&&id<=47||!!f&&!/[dy]|m{3}/.test(c);return onlyTime?h:n%1&&(/h/.test(c)||id===22)?day+' '+h:day}
    if(/%/.test(c)||id===9||id===10)return(n*100).toFixed(id===10||/\.0/.test(c)?(c.split('.')[1]||'00').replace(/[^0]/g,'').length:0)+'%';
    if(/^0+$/.test(c))return String(Math.round(n)).padStart(c.length,'0');const m=/\.(0+)/.exec(c);if(m||id===2||id===4){const s=n.toFixed(m?m[1].length:2);return /#,/.test(c)||id===4?s.replace(/\B(?=(\d{3})+(?!\d))/g,','):s}if(id===1||id===3)return String(Math.round(n));return String(Math.round(n*1e9)/1e9)
  }
  async function styles(n){
    const s=await part(n,'xl/styles.xml'),t=await part(n,'xl/theme/theme1.xml'),theme=[];if(t){const c=kids(one(t,'clrScheme')).map(x=>{const y=x.firstElementChild;return y?at(y,'lastClr')||at(y,'val'):''});[1,0,3,2,4,5,6,7,8,9,10,11].forEach((k,i)=>theme[i]=c[k]||'')}
    if(!s)return[];const fm={};kids(one(s,'numFmts')).forEach(f=>fm[at(f,'numFmtId')]=at(f,'formatCode'));
    const on=(f,t)=>{const x=kid(f,t);return !!x&&!/^(0|false|none)$/.test(at(x,'val'))};
    const fonts=kids(one(s,'fonts')).map(f=>{const c=colour(kid(f,'color'),theme);return(on(f,'b')?'font-weight:700;':'')+(on(f,'i')?'font-style:italic;':'')+(on(f,'u')?'text-decoration:underline;':'')+(c&&c!=='#000000'?'color:'+c+';':'')+(kid(f,'sz')?'font-size:'+Math.round(+at(kid(f,'sz'),'val')*1.333*10)/10+'px;':'')});
    const fills=kids(one(s,'fills')).map(f=>{const p=kid(f,'patternFill');if(!p||/^(none|)$/.test(at(p,'patternType')))return '';const c=colour(kid(p,'fgColor'),theme);return at(p,'patternType')==='solid'?c&&'background:'+c+';':'background:#e6e6e6;'});
    const borders=kids(one(s,'borders')).map(b=>['left','right','top','bottom'].map(e=>{const x=kid(b,e)||(e==='left'?kid(b,'start'):e==='right'?kid(b,'end'):null),y=at(x,'style');return x&&y&&y!=='none'?`border-${e}:${/medium|thick|double/.test(y)?2:1}px ${/dash|dot/i.test(y)?'dashed':'solid'} #444;`:''}).join(''));
    return kids(one(s,'cellXfs')).map(x=>{const a=kid(x,'alignment'),h=at(a,'horizontal'),v=at(a,'vertical'),id=+at(x,'numFmtId');return{css:(fonts[+at(x,'fontId')]||'')+(fills[+at(x,'fillId')]||'')+(borders[+at(x,'borderId')]||'')+(/center|right|justify/.test(h)?'text-align:'+h.replace('centerContinuous','center')+';':'')+'vertical-align:'+(v==='center'?'middle':v==='top'?'top':'bottom')+';'+(/^(1|true)$/.test(at(a,'wrapText'))||h==='justify'?'white-space:pre-wrap;':''),h,id,f:fm[id]||'',mark:!!(fills[+at(x,'fillId')]||borders[+at(x,'borderId')])}})
  }
  async function book(n){
    const w=await part(n,'xl/workbook.xml'),r=await part(n,'xl/_rels/workbook.xml.rels');if(!w||!r)throw Error('This is not a normal Excel file');const to={};all(r,'Relationship').forEach(x=>to[at(x,'Id')]=at(x,'Target'));
    const id=s=>s.getAttribute('r:id')||s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'),sheets=all(w,'sheet').filter(s=>!/hidden/i.test(at(s,'state'))).map(s=>{const t=to[id(s)]||'';return{name:at(s,'name'),path:t[0]==='/'?t.slice(1):'xl/'+t}});
    const ss=await part(n,'xl/sharedStrings.xml'),shared=ss?kids(ss.documentElement,'si').map(text):[],st=await styles(n);
    return{names:sheets.map(s=>s.name),async show(i){const d=await part(n,sheets[i].path);if(!d)throw Error('This sheet could not be read');return table(d,shared,st)}}
  }
  function table(d,shared,st){
    const width={},hidden={},sf=one(d,'sheetFormatPr'),dw=+at(sf,'defaultColWidth')||8.9;kids(one(d,'cols')).forEach(c=>{for(let i=+at(c,'min');i<=Math.min(+at(c,'max'),200);i++){width[i]=+at(c,'width')||dw;if(/^(1|true)$/.test(at(c,'hidden')))hidden[i]=1}});
    const span={},under={};let R=0,C=0;const rows={},high={};
    all(d,'mergeCell').forEach(m=>{const[a,b]=at(m,'ref').split(':');if(!b)return;const r1=rowOf(a),c1=col(a),r2=Math.min(rowOf(b),r1+3000),c2=Math.min(col(b),c1+200);span[r1+','+c1]=[r2,c2];for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++)if(r!==r1||c!==c1)under[r+','+c]=1});
    kids(one(d,'sheetData')).forEach(x=>{const r=+at(x,'r')||R+1;if(r>4000)return;if(/^(1|true)$/.test(at(x,'hidden'))){rows[r]=null;return}const l=rows[r]={};high[r]=+at(x,'ht')||0;let k=0;kids(x,'c').forEach(c=>{k=at(c,'r')?col(at(c,'r')):k+1;const s=st[+at(c,'s')||0]||{css:''},t=at(c,'t'),v=kid(c,'v');let y=t==='inlineStr'?text(c):v?v.textContent:'';if(t==='s')y=shared[+y]||'';else if(t==='b')y=y==='1'?'TRUE':'FALSE';else if(v&&(!t||t==='n')&&y!=='')y=number(y,s.id,s.f);
      if(k>200)return;l[k]={y,s,num:v&&(!t||t==='n')};if(y!==''||s.mark&&k<60){const e=span[r+','+k];if(y!==''||s.mark){C=Math.max(C,e?e[1]:k);R=Math.max(R,e?e[0]:r)}}})});
    R=Math.min(R,2500);C=Math.min(C,120);let w=0,h='<colgroup>';for(let c=1;c<=C;c++)if(!hidden[c]){const p=Math.round((width[c]||dw)*7.3+5);w+=p;h+=`<col style="width:${p}px">`}h+='</colgroup>';
    const seen=(a,b,f)=>{let n=0;for(let i=a;i<=b;i++)if(!f(i))n++;return n},hr=r=>rows[r]===null,hc=c=>hidden[c];
    for(let r=1;r<=R;r++){if(rows[r]===null)continue;const l=rows[r]||{};h+=`<tr style="height:${Math.round((high[r]||15)*1.333)}px">`;for(let c=1;c<=C;c++){if(hidden[c]||under[r+','+c])continue;const x=l[c],e=span[r+','+c];let q='',css=x?x.s.css:'';if(e){const rs=seen(r,Math.min(e[0],R),hr),cs=seen(c,Math.min(e[1],C),hc);if(rs>1)q+=` rowspan="${rs}"`;if(cs>1)q+=` colspan="${cs}"`;const z=(rows[e[0]]||{})[e[1]];if(z){const m=/border-right:[^;]*;/.exec(z.s.css),b=/border-bottom:[^;]*;/.exec(z.s.css);css+=(m?m[0]:'')+(b?b[0]:'')}}if(x&&x.num&&!(x.s.h&&x.s.h!=='general'))css+='text-align:right;';if(x&&x.y===''&&!css.includes('border')&&!css.includes('background'))css='';h+=`<td${q}${css?` style="${esc(css)}"`:''}>${x?esc(x.y):''}</td>`}h+='</tr>'}
    return C?{html:`<table class="xl" style="width:${w}px">${h}</table>`,w}:{html:'<div class="sub">This sheet is empty.</div>',w:0}
  }
  // Word: paragraphs, tables and pictures in their order
  async function doc(n){
    const d=await part(n,'word/document.xml');if(!d)throw Error('This is not a normal Word file');const rl=await part(n,'word/_rels/document.xml.rels'),to={};if(rl)all(rl,'Relationship').forEach(x=>to[at(x,'Id')]=at(x,'Target'));
    const RN='http://schemas.openxmlformats.org/officeDocument/2006/relationships',num={},run=r=>{const p=kid(r,'rPr'),on=t=>{const x=kid(p,t);return !!x&&!/^(0|false|none)$/.test(at(x,'val'))};let h='';kids(r).forEach(c=>{const t=c.localName;if(t==='t')h+=esc(c.textContent);else if(t==='tab')h+=' &emsp;';else if(t==='br'||t==='cr')h+='<br>';else if(t==='sym')h+='&#9633;';else if(t==='drawing'||t==='pict'||t==='AlternateContent'){const b=all(c,'blip')[0],e=b&&b.getAttributeNS(RN,'embed'),f=e&&to[e];if(f&&/\.(png|jpe?g|gif|bmp)$/i.test(f)){const x=all(c,'extent')[0],w=x?Math.round(+at(x,'cx')/9525):0;h+=`<img src="${esc(url(n,f[0]==='/'?f.slice(1):'word/'+f))}" style="max-width:100%${w?';width:'+w+'px':''}" alt="">`}else{const q=one(c,'txbxContent');if(q)h+='<span class="tb">'+all(q,'p').map(inl).join('<br>')+'</span>'}}});
      if(!h)return '';const c=at(kid(p,'color'),'val'),s=at(kid(p,'sz'),'val');return `<span style="${on('b')?'font-weight:700;':''}${on('i')?'font-style:italic;':''}${on('u')?'text-decoration:underline;':''}${/^[0-9a-f]{6}$/i.test(c)&&c!=='000000'?'color:#'+c+';':''}${s?'font-size:'+Math.round(s*.667)+'px;':''}">${h}</span>`},
    inl=p=>{let h='';kids(p).forEach(c=>{const t=c.localName;if(t==='r')h+=run(c);else if(/^(hyperlink|ins|smartTag|sdt|sdtContent|fldSimple)$/.test(t))h+=inl(c)});return h},
    para=p=>{const q=kid(p,'pPr'),j=at(kid(q,'jc'),'val'),s=at(kid(q,'pStyle'),'val'),l=kid(q,'numPr'),i=+at(kid(q,'ind'),'left')||0,h=inl(p);return `<p class="${/^(heading|title)/i.test(s)?'h':''}" style="${/center|right/.test(j)?'text-align:'+j+';':''}${l?'padding-left:'+(18+18*(+at(kid(l,'ilvl'),'val')||0))+'px;text-indent:-12px;':i?'padding-left:'+Math.min(60,Math.round(i/15))+'px;':''}">${l&&h?'&bull;&nbsp; ':''}${h||'&nbsp;'}</p>`},
    block=b=>kids(b).map(c=>c.localName==='p'?para(c):c.localName==='tbl'?tab(c):/^(sdt|sdtContent)$/.test(c.localName)?block(c):'').join(''),
    tab=t=>{const open={};let h='<table>';const out=[];kids(t,'tr').forEach(r=>{const row=[];let c=0;kids(r).flatMap(x=>x.localName==='tc'?[x]:x.localName==='sdt'?all(x,'tc'):[]).forEach(x=>{const q=kid(x,'tcPr'),s=+at(kid(q,'gridSpan'),'val')||1,m=kid(q,'vMerge'),f=at(kid(q,'shd'),'fill');if(m&&at(m,'val')!=='restart'&&open[c]){open[c].n++}else{const o={n:1,s,f:/^[0-9a-f]{6}$/i.test(f)?f:'',h:block(x)};row.push(o);if(m)open[c]=o;else delete open[c]}c+=s});out.push(row)});out.forEach(r=>{h+='<tr>'+r.map(o=>`<td${o.n>1?` rowspan="${o.n}"`:''}${o.s>1?` colspan="${o.s}"`:''}${o.f?` style="background:#${o.f}"`:''}>${o.h}</td>`).join('')+'</tr>'});return h+'</table>'};
    const b=one(d,'body');return{names:[],show:async()=>({html:'<div class="wd">'+block(b)+'</div>',w:760})}
  }
  return{can:n=>/\.(xlsx|xlsm|docx|docm)$/i.test(n),open:n=>/\.doc/i.test(n)?doc(n):book(n)}
})();
