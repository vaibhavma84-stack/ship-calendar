'use strict';
// ---- The arithmetic of a scan: finding the sheet, making it straight and clean. Pictures are RGBA, one byte each. The same sums as in the Android app
const Paper=(()=>{
  const area=c=>{let a=0;for(let i=0;i<4;i++){const j=(i+1)%4;a+=c[2*i]*c[2*j+1]-c[2*j]*c[2*i+1]}return Math.abs(a)/2};
  // Four corners in turn, without a dent and without crossing lines
  const round=c=>{let s=0;for(let i=0;i<4;i++){const j=(i+1)%4,k=(i+2)%4,t=(c[2*j]-c[2*i])*(c[2*k+1]-c[2*j+1])-(c[2*j+1]-c[2*i+1])*(c[2*k]-c[2*j]);if(Math.abs(t)<1e-9)return false;const u=t>0?1:-1;if(s&&s!==u)return false;s=u}return true};
  // Corners of the sheet as parts of width and height: left top, right top, right bottom, left bottom. Nearly the whole picture if no sheet stands out
  function corners(px,w,h){
    const all=[.03,.03,.97,.03,.97,.97,.03,.97],n=w*h,g=new Uint8Array(n),W=w+1,sum=new Float64Array(W*(h+1)),r=Math.max(1,w/90|0),hist=new Float64Array(256);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=4*(y*w+x);sum[(y+1)*W+x+1]=((px[p]*77+px[p+1]*151+px[p+2]*28)>>8)+sum[y*W+x+1]+sum[(y+1)*W+x]-sum[y*W+x]}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=Math.max(0,x-r),b=Math.min(w,x+r+1),c=Math.max(0,y-r),d=Math.min(h,y+r+1),v=Math.floor((sum[d*W+b]-sum[c*W+b]-sum[d*W+a]+sum[c*W+a])/((b-a)*(d-c)));g[y*w+x]=v;hist[v]++}
    let mean=0,back=0,best=-1,low=0,cut=128;for(let i=0;i<256;i++)mean+=i*hist[i];
    for(let i=0;i<255;i++){low+=hist[i];back+=i*hist[i];if(!low||low===n)continue;const m0=back/low,m1=(mean-back)/(n-low),v=low*(n-low)*(m0-m1)*(m0-m1);if(v>best){best=v;cut=i}}
    // The biggest bright patch
    const mark=new Int32Array(n),q=new Int32Array(n);let no=0,big=0,bigNo=0;
    for(let s=0;s<n;s++){if(g[s]<=cut||mark[s])continue;no++;let a=0,z=0;q[z++]=s;mark[s]=no;while(a<z){const p=q[a++],x=p%w;if(x>0&&g[p-1]>cut&&!mark[p-1]){mark[p-1]=no;q[z++]=p-1}if(x<w-1&&g[p+1]>cut&&!mark[p+1]){mark[p+1]=no;q[z++]=p+1}if(p>=w&&g[p-w]>cut&&!mark[p-w]){mark[p-w]=no;q[z++]=p-w}if(p<n-w&&g[p+w]>cut&&!mark[p+w]){mark[p+w]=no;q[z++]=p+w}}if(z>big){big=z;bigNo=no}}
    if(big<n*.12)return all;let lt=1e9,rb=-1,rt=-1e9,lb=1e9;const c=new Array(8).fill(0);
    for(let p=0;p<n;p++){if(mark[p]!==bigNo)continue;const x=p%w,y=(p-x)/w;if(x+y<lt){lt=x+y;c[0]=x;c[1]=y}if(x+y>rb){rb=x+y;c[4]=x;c[5]=y}if(x-y>rt){rt=x-y;c[2]=x;c[3]=y}if(x-y<lb){lb=x-y;c[6]=x;c[7]=y}}
    const ar=area(c);if(ar<n*.15||!round(c)||Math.abs(big/ar-1)>.3)return all;return c.map((v,i)=>Math.max(0,Math.min(1,(v+.5)/(i%2?h:w))))
  }
  // Size of the straight page for corners in points of the picture. Nearly A4: exactly A4
  function size(c,most,sheet){
    let w=Math.max(Math.hypot(c[2]-c[0],c[3]-c[1]),Math.hypot(c[4]-c[6],c[5]-c[7])),h=Math.max(Math.hypot(c[6]-c[0],c[7]-c[1]),Math.hypot(c[4]-c[2],c[5]-c[3]));const k=Math.min(1,most/Math.max(w,h)),r=Math.max(w,h)/Math.min(w,h);
    if(sheet&&r>1.3&&r<1.55){if(h>w)h=w*1.4142;else w=h*1.4142}return[Math.max(16,Math.round(w*k)),Math.max(16,Math.round(h*k))]
  }
  function straight(px,w,h,c,ow,oh){
    const [x0,y0,x1,y1,x2,y2,x3,y3]=c,dx1=x1-x2,dx2=x3-x2,sx=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,sy=y0-y1+y2-y3,den=dx1*dy2-dx2*dy1,g=(sx*dy2-dx2*sy)/den,k=(dx1*sy-sx*dy1)/den,a=x1-x0+g*x1,b=x3-x0+k*x3,d=y1-y0+g*y1,e=y3-y0+k*y3,o=new Uint8ClampedArray(ow*oh*4);let to=0;
    for(let y=0;y<oh;y++){const v=(y+.5)/oh;for(let x=0;x<ow;x++){const u=(x+.5)/ow,z=g*u+k*v+1;let fx=(a*u+b*v+x0)/z-.5,fy=(d*u+e*v+y0)/z-.5;if(fx<0)fx=0;if(fy<0)fy=0;if(fx>w-1.001)fx=w-1.001;if(fy>h-1.001)fy=h-1.001;
      const ix=fx|0,iy=fy|0,m=(fx-ix)*256|0,n=(fy-iy)*256|0,i=4*(iy*w+ix),j=i+4*w;for(let s=0;s<3;s++){const t=px[i+s]*(256-m)+px[i+4+s]*m,l=px[j+s]*(256-m)+px[j+4+s]*m;o[to++]=(t*(256-n)+l*n)>>16}o[to++]=255}}
    return o
  }
  // "Paper": white paper without shadows, colours stay. "Black": black on white. Anything else: as it is
  function clean(px,w,h,mode){
    const black=mode==='Black';if(!black&&mode!=='Paper')return;const b=Math.max(24,Math.max(w,h)/40|0),gw=Math.ceil(w/b),gh=Math.ceil(h/b),bg=[0,1,2].map(()=>new Float64Array(gw*gh));
    for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){const hi=[0,1,2].map(()=>new Int32Array(256));let n=0;for(let y=gy*b;y<Math.min(h,gy*b+b);y+=2)for(let x=gx*b;x<Math.min(w,gx*b+b);x+=2){const p=4*(y*w+x);hi[0][px[p]]++;hi[1][px[p+1]]++;hi[2][px[p+2]]++;n++}for(let k=0;k<3;k++){let left=n/8|0,v=255;while(v>0&&(left-=hi[k][v])>0)v--;bg[k][gy*gw+gx]=v}}
    for(let k=0;k<3;k++){
      // A dark picture on the page is not paper: there the paper around it counts
      const a=bg[k],s=Array.from(a).sort((x,y)=>x-y),least=Math.floor(s[s.length*3>>2]*6/10),m=new Float64Array(a.length),near=(x,y,f)=>{for(let j=Math.max(0,y-1);j<=Math.min(gh-1,y+1);j++)for(let i=Math.max(0,x-1);i<=Math.min(gw-1,x+1);i++)f(j*gw+i)};
      for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let t=0;near(x,y,i=>t=Math.max(t,a[i]));m[y*gw+x]=Math.max(t,least)}
      for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let t=0,n=0;near(x,y,i=>{t+=m[i];n++});a[y*gw+x]=Math.max(1,Math.floor(t/n))}
    }
    const v=[0,0,0];let p=0;
    for(let y=0;y<h;y++){let fy=Math.max(0,Math.min(gh-1,(y+.5)/b-.5));const j=Math.min(fy|0,Math.max(0,gh-2)),j1=Math.min(gh-1,j+1);fy-=j;
      for(let x=0;x<w;x++,p+=4){let fx=Math.max(0,Math.min(gw-1,(x+.5)/b-.5));const i=Math.min(fx|0,Math.max(0,gw-2)),i1=Math.min(gw-1,i+1);fx-=i;
        for(let k=0;k<3;k++){const a=bg[k],t=(a[j*gw+i]*(1-fx)+a[j*gw+i1]*fx)*(1-fy)+(a[j1*gw+i]*(1-fx)+a[j1*gw+i1]*fx)*fy;v[k]=Math.max(0,Math.min(255,Math.trunc((px[p+k]*255/t-28)*255/204)))}
        if(black){const l=Math.max(0,Math.min(255,Math.trunc((((v[0]*77+v[1]*151+v[2]*28)>>8)-90)*255/90)));v[0]=v[1]=v[2]=l}
        px[p]=v[0];px[p+1]=v[1];px[p+2]=v[2]}}
  }
  function turn(px,w,h,quarter){
    quarter=(quarter%4+4)%4;if(!quarter)return px;const a=new Uint32Array(px.buffer),o=new Uint32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=a[y*w+x];if(quarter===1)o[x*h+(h-1-y)]=p;else if(quarter===2)o[(h-1-y)*w+(w-1-x)]=p;else o[(w-1-x)*h+y]=p}
    return new Uint8ClampedArray(o.buffer)
  }
  // A PDF with one JPEG a page: [{B:blob,W,H}]. The longer side becomes A4
  function pdf(pages){
    const enc=new TextEncoder(),parts=[],where=[];let at=0;const say=t=>{const b=typeof t==='string'?enc.encode(t):t;parts.push(b);at+=b.size===undefined?b.length:b.size},obj=(n,t)=>{where.push(at);say(n+' 0 obj\n'+t)};
    say('%PDF-1.4\n');say(new Uint8Array([37,226,227,207,211,10]));obj(1,'<</Type/Catalog/Pages 2 0 R>>\nendobj\n');obj(2,'<</Type/Pages/Count '+pages.length+'/Kids['+pages.map((x,i)=>3+3*i+' 0 R').join(' ')+']>>\nendobj\n');
    pages.forEach((x,i)=>{const k=841.89/Math.max(x.W,x.H),w=(x.W*k).toFixed(2),h=(x.H*k).toFixed(2),draw='q '+w+' 0 0 '+h+' 0 0 cm /I Do Q',p=3+3*i;
      obj(p,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+w+' '+h+']/Resources<</XObject<</I '+(p+2)+' 0 R>>>>/Contents '+(p+1)+' 0 R>>\nendobj\n');obj(p+1,'<</Length '+draw.length+'>>\nstream\n'+draw+'\nendstream\nendobj\n');
      obj(p+2,'<</Type/XObject/Subtype/Image/Width '+x.W+'/Height '+x.H+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+x.B.size+'>>\nstream\n');say(x.B);say('\nendstream\nendobj\n')});
    const s=at;say('xref\n0 '+(where.length+1)+'\n0000000000 65535 f \n'+where.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size '+(where.length+1)+'/Root 1 0 R>>\nstartxref\n'+s+'\n%%EOF\n');return new Blob(parts,{type:'application/pdf'})
  }
  return{corners,round,size,straight,clean,turn,pdf}
})();
