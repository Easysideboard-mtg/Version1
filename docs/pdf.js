const widths=[[761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 761, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 761, 611, 761, 761, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 761, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500], [761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 761, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 761, 611, 761, 761, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 761, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556]];
// A4, in points. Base-14 Helvetica metrics allow line breaks without a browser canvas.
function guidePDF(deck,interactive=false,art=new Map()){
 const enc=s=>Array.from(s.normalize('NFC'),ch=>{
  const n=ch.codePointAt(0),ext='€?‚ƒ„…†‡ˆ‰Š‹Œ?Ž??‘’“”•–—˜™š›œ?žŸ'.indexOf(ch);
  return n<=255?ch:ext>=0?String.fromCharCode(128+ext):'?';
 }).join('');
 const width=(s,size,bold=0)=>Array.from(enc(s)).reduce((sum,c)=>sum+widths[bold][c.charCodeAt(0)]*size/1000,0);
 function wrap(text,max,size,bold=0){
  const lines=[];let line='';
  for(const word of text.split(/\s+/)){
   const next=line?line+' '+word:word;
   if(width(next,size,bold)<=max){line=next;continue}
   if(line)lines.push(line);
   line='';
   for(const c of word){
    if(width(line+c,size,bold)>max){lines.push(line);line=''}
    line+=c;
   }
  }
  if(line)lines.push(line);
  return lines;
 }
 const ink='.08 .12 .19',muted='.24 .30 .38',green='0 .34 .20',red='.64 .10 .13';
 const pages=[];
 let content='';
 function draw(s,x,y,size,color=ink,bold=0){
  const escaped=enc(s).replace(/[()\\]/g,'\\$&').replace(/[\x00-\x1f]/g,' ');
  content+='BT /F'+bold+' '+size+' Tf '+color+' rg '+x+' '+(842-y).toFixed(2)+' Td ('+escaped+') Tj ET\n';
 }
 function rect(x,y,w,h,color){
  content+=color+' rg '+x+' '+(842-y-h).toFixed(2)+' '+w+' '+h.toFixed(2)+' re f\n';
 }
 function cards(items,size){
  if(!items.length)return ['—'];
  const lines=[];
  for(const item of items){
   const label=item.quantity+'× '+item.name;
   const combined=lines.at(-1)+'  ·  '+label;
   if(lines.length&&width(combined,size)<=204)lines[lines.length-1]=combined;
   else lines.push(...wrap(label,204,size));
  }
  return lines;
 }
 const ms=deck.data.matchups,hasSplit=ms.some(isSplit);
 function layout(size){
  return ms.map(m=>{
   if(isSplit(m)){
    const lead=size*1.14;
    const columns=positions.map(key=>{
     const side=m[key];
     const lines=[{text:positionNames[key],color:ink,bold:1}];
     if((!side.in.length&&!side.out.length))lines.push({text:'Sin cambios',color:muted});
     else for(const [zone,color] of [['in',green],['out',red]]){
      const text=zone.toUpperCase()+'   '+side[zone].map(c=>c.quantity+'× '+c.name).join('  ·  ');
      for(const line of wrap(text,204,size))lines.push({text:line,color});
     }
     return lines;
    });
    const cols=[wrap(m.name,106,size,1),...columns];
    return {cols,lead,h:Math.max(...cols.map(c=>c.length))*lead+8};
   }
   const cols=[wrap(m.name+(m.pending?" (pendiente)":""),106,size,1),cards(m.in,size),cards(m.out,size)];
   if(hasSplit){
    cols[1].unshift({text:'IN',color:green,bold:1});
    cols[2].unshift({text:'OUT',color:red,bold:1});
   }
   const lead=size*1.14;
   return {cols,lead,h:Math.max(...cols.map(c=>c.length))*lead+8};
  });
 }
 let size=ms.length<=5?12:11,rows=layout(size);
 const height=rs=>rs.reduce((s,r)=>s+r.h,0);
 while(height(rows)>722&&size>(ms.length>20||hasSplit?7:1)){size-=.125;rows=layout(size)}

 const groups=[[]];
 for(const row of rows){
  if(height(groups.at(-1))+row.h>722)groups.push([]);
  groups.at(-1).push(row);
 }
 const annotations=[],images=new Map();
 if(interactive){
  const white='1 1 1',lime='.75 1 .09',base='.035 .055 .035',tile='.09 .125 .08';
  const fit=(s,max,size)=>Math.min(size,max/width(s,1,1));
  const positive='.45 1 .64',negative='1 .52 .52';
  const total=cards=>cards.reduce((sum,c)=>sum+c.quantity,0);
  // Use the same rounded path for fills and for clipping embedded artwork.
  function rounded(x,y,w,h,radius=7){
   const b=842-y-h,t=b+h,right=x+w,r=Math.min(radius,w/2,h/2);
   const k=+(r*.552285).toFixed(2);
   return [
    x+r,b,'m',right-r,b,'l',right-r+k,b,right,b+r-k,right,b+r,'c',
    right,t-r,'l',right,t-r+k,right-r+k,t,right-r,t,'c',
    x+r,t,'l',x+r-k,t,x,t-r+k,x,t-r,'c',
    x,b+r,'l',x,b+r-k,x+r-k,b,x+r,b,'c h'
   ].map(v=>typeof v==='number'?+v.toFixed(2):v).join(' ');
  }
  function box(x,y,w,h,color,radius){
   content+=color+' rg '+rounded(x,y,w,h,radius)+' f\n';
  }
  function picture(key,x,y,w,h,stroke){
   const image=art.get(key);
   if(!image)return false;
   if(!images.has(image))images.set(image,images.size+1);
   const scale=Math.max(w/image.w,h/image.h),sw=image.w*scale,sh=image.h*scale;
   const matrix=[sw,0,0,sh,x+(w-sw)/2,842-y-(h+sh)/2].map(n=>n.toFixed(2)).join(' ');
   const frame=rounded(x,y,w,h,Math.min(5,h/4));
   content+='q '+frame+' W n '+matrix+' cm /Im'+images.get(image)+' Do Q\n';
   if(stroke)content+='q '+stroke+' RG 1 w '+frame+' S Q\n';
   return true;
  }
  function jump(x,y,w,h,target){
   (annotations[pages.length]??=[]).push('<< /Type /Annot /Subtype /Link /Rect ['+[x,842-y-h,x+w,842-y].join(' ')+'] /Border [0 0 0] /Dest ['+(5+2*target)+' 0 R /Fit] >>');
  }
  function page(){
   content='';rect(0,0,596,843,base);
   draw('Easy',26,35,19,lime,1);draw('Sideboard',26+width('Easy',19,1),35,19,white,1);
   draw(formatLabel(deck.format),443,35,17,lime,1);
   const left=picture(deck,26,47,63,38)?101:26;
   draw(deck.name,left,76,fit(deck.name,568-left,32),white,1);
  }
  const perIndex=22,indexCount=Math.ceil(ms.length/perIndex);
  for(let n=0;n<indexCount;n++){
   page();
   draw('ELIGE UN RIVAL',26,111,16,lime,1);
   if(indexCount>1){
    draw((n+1)+' / '+indexCount,230,111,16,white,1);
    if(n){draw('< Anterior',315,111,16,lime,1);jump(305,85,110,36,n-1)}
    if(n+1<indexCount){draw('Siguiente >',450,111,16,lime,1);jump(440,85,130,36,n+1)}
   }
   const start=n*perIndex,rows=ms.slice(start,start+perIndex);
   const pitch=Math.min(71,Math.floor(700/Math.ceil(rows.length/2)));
   rows.forEach((m,j)=>{
    const x=24+(j%2)*278,y=125+Math.floor(j/2)*pitch,h=pitch-6;
    box(x,y,269,h,tile);
    const left=picture(m,x+4,y+4,78,h-8)?90:10;
    let size=17;
    while(size>11&&wrap(m.name,258-left,size,1).length>2)size--;
    const lines=wrap(m.name,258-left,size,1);
    if(lines.length>2)lines.splice(1,lines.length-1,lines.slice(1).join(' '));
    lines.forEach((line,k)=>draw(line,x+left,y+(lines.length===1?26:17+k*17),fit(line,258-left,size),white,1));
    if(isSplit(m)){
     draw('PLAY  '+total(m.play.in),x+left,y+h-8,13,lime,1);
     draw('DRAW  '+total(m.draw.in),x+left+78,y+h-8,13,lime,1);
    }
    else if(m.pending||(!m.in.length&&!m.out.length))draw(m.pending?'Pendiente':'Sin cambios',x+left,y+h-8,13,lime,1);
    else{
     draw('IN  '+total(m.in),x+left,y+h-8,14,positive,1);
     draw('OUT  '+total(m.out),x+left+60,y+h-8,14,negative,1);
    }
    jump(x,y,269,h,indexCount+start+j);
   });
   pages.push(content);
  }
  ms.forEach((m,i)=>{
   page();
   box(24,97,547,64,tile);
   const edge=picture(m,466,101,101,56)?451:555;
   draw('VS',36,137,19,lime,1);
   draw(m.name,80,138,fit(m.name,edge-80,27),white,1);
   const split=isSplit(m);
   const maxRows=Math.max(...planSides(m).map(side=>side.in.length+side.out.length));
   const pitch=Math.min(72,Math.floor((split?450:485)/Math.max(1,maxRows)));
   planSides(m).forEach((side,j)=>{
    const x=24+j*278,col=split?269:547;
    let y=172;
    if(split){
     const label=positionNames[positions[j]];
     box(x,y,col,32,lime);
     draw(label,x+(col-width(label,19,1))/2,y+23,19,base,1);
     y+=35;
    }
    if(m.pending||(!side.in.length&&!side.out.length)){
     draw(m.pending?'Pendiente':'Sin cambios',x+6,y+38,split?18:25,white,1);
     return;
    }
    for(const [k,color] of [['in',positive],['out',negative]]){
     draw(k.toUpperCase()+'   /   '+total(side[k]),x+2,y+24,split?18:22,color,1);
     y+=34;
     for(const card of side[k]){
      const h=pitch-3,w=Math.min(split?68:112,Math.round(h*1.6)),size=Math.min(split?16:24,h*.78);
      const inset=Math.min(4,Math.floor(h/6));
      box(x,y,col,h,k==='in'?'.06 .135 .11':'.16 .085 .095',Math.min(7,h/4));
      const left=x+(split?12:16)+(picture(card.name,x+inset,y+inset,w,h-2*inset,color)?w:0);
      draw(card.quantity+'×',left,y+h/2+size*.33,size,color,1);
      const offset=left+(split?32:47),available=x+col-offset-6;
      const lines=split&&h>=38?wrap(card.name,available,size,1):[card.name];
      if(lines.length>2)lines.splice(1,lines.length-1,lines.slice(1).join(' '));
      lines.forEach((line,i)=>{
       const font=fit(line,available,size);
       draw(line,offset,y+h/2+font*.33+(i-(lines.length-1)/2)*size*1.08,font,white,1);
      });
      y+=pitch;
     }
     y+=8;
    }
   });
   for(const [x,label,target] of [[24,'< Anterior',indexCount+(i+ms.length-1)%ms.length],[210,'Índice',Math.floor(i/perIndex)],[396,'Siguiente >',indexCount+(i+1)%ms.length]]){
    box(x,763,175,54,target>=indexCount?tile:lime);
    draw(label,x+(175-width(label,20,1))/2,797,20,target>=indexCount?white:base,1);
    jump(x,763,175,54,target);
   }
   pages.push(content);
  });
 }else
 groups.forEach((group,page)=>{
  content='';
  rect(25,15,99,21,ink);
  draw('Easy',46,29,10,'.75 1 .09',1);
  draw('Sideboard',46+width('Easy',10,1),29,10,'1 1 1',1);
  content+='0.75 1 .09 RG 1.6 w 30 820 m 40 820 l 37 823 l 40 820 m 37 817 l S 1 1 1 RG 40 813 m 30 813 l 33 816 l 30 813 m 33 810 l S\n';
  draw(formatLabel(deck.format),133,29,10,muted,1);
  draw('SIDEBOARD DE TORNEO',450,30,9,muted,1);
  draw(deck.name,26,54,Math.min(18,540/width(deck.name,1,1)),ink,1);
  rect(25,65,545,18,'.91 .93 .95');
  const xs=[30,145,360];
  const headers=hasSplit?['RIVAL','CAMBIOS DE BANQUILLO','']:['RIVAL','IN  /  ENTRAN','OUT  /  SALEN'];
  headers.forEach((v,i)=>draw(v,xs[i],77,9,hasSplit?ink:[ink,green,red][i],1));
  let y=83;
  const extra=Math.min(25,(722-height(group))/group.length);
  group.forEach((row,i)=>{
   const h=row.h+extra;
   if(i%2)rect(25,y,545,h,'.968 .974 .98');
   const start=y+size+2+extra/2;
   row.cols.forEach((col,k)=>col.forEach((line,j)=>{
    const yLine=start+j*row.lead;
    if(typeof line==='string')draw(line,xs[k],yLine,size,[ink,green,red][k],k===0?1:0);
    else draw(line.text,xs[k],yLine,size,line.color,line.bold||0);
   }));
   y+=h;rect(25,y,545,.35,'.76 .80 .84');
  });
  draw(ms.length+' emparejamientos   ·   '+deck.data.date.split('-').reverse().join('/')+'   ·   '+(deck.personal?'Sideboard personal':deck.id==='rakdos'?'Rakdos Midrange':'Borrador para revisar'),26,820,8,muted);
  draw((page+1)+' / '+groups.length,540,820,8,muted,1);
  pages.push(content);
 });
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(5+2*i)+' 0 R').join(' ')+'] >>',
 ...['Helvetica','Helvetica-Bold'].map(f=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+f+' /Encoding /WinAnsiEncoding >>')];
 const imageRef=5+pages.length*2;
 const resources=images.size?' /XObject '+imageRef+' 0 R':'';
 for(const [i,stream] of pages.entries()){
  objects.push('<< /Type /Page /Annots ['+(annotations[i]||[]).join(' ')+'] /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F0 3 0 R /F1 4 0 R >>'+resources+' >> /Contents '+(objects.length+2)+' 0 R >>');
  objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 if(images.size){
  objects.push('<< '+[...images.values()].map(n=>'/Im'+n+' '+(imageRef+n)+' 0 R').join(' ')+' >>');
  for(const image of images.keys()){
   objects.push('<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width '+image.w+' /Height '+image.h+' /Filter /DCTDecode /Length '+image.bytes.length+' >>\nstream\n'+image.bytes+'\nendstream');
  }
 }
 let out='%PDF-1.4\n',xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
 objects.forEach((obj,i)=>{
  xref+=String(out.length).padStart(10,'0')+' 00000 n \n';
  out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
 });
 out+=xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF\n';
 const bytes=new Uint8Array(out.length);
 for(let i=0;i<out.length;i++)bytes[i]=out.charCodeAt(i);
 return bytes;
}
async function guideArtwork(deck,resolve,signal){
 const urls=new Map(),art=new Map();
 for(const key of new Set([deck,...deck.data.matchups.flatMap(m=>[m,...planSides(m).flatMap(side=>[...side.in,...side.out].map(c=>c.name))])])){
  const url=resolve(key);
  if(!url)continue;
  if(!urls.has(url))urls.set(url,[]);
  urls.get(url).push(key);
 }
 const queue=urls.entries();
 async function load(){
  const canvas=document.createElement('canvas');
  for(const [url,keys] of queue){
   if(signal.aborted)return;
   try{
    const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),referrerPolicy:'no-referrer'});
    if(!response.ok)continue;
    const bitmap=await createImageBitmap(await response.blob());
    const w=canvas.width=Math.min(340,bitmap.width),h=canvas.height=Math.round(bitmap.height*w/bitmap.width);
    canvas.getContext('2d').drawImage(bitmap,0,0,w,h);
    bitmap.close();
    const image={w,h,bytes:atob(canvas.toDataURL('image/jpeg',.85).split(',')[1])};
    for(const key of keys)art.set(key,image);
   }catch{/* Keep the text and navigation available if an illustration is offline. */}
  }
 }
 await Promise.all(Array.from({length:6},load));
 return art;
}
function downloadGuide(deck,interactive=false,art){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([guidePDF(deck,interactive,art)],{type:'application/pdf'}));
 a.download=[formatLabel(deck.format),deck.name,interactive?'Interactivo':'A4'].join('-').replace(/[^\p{L}\p{N}-]+/gu,'_')+'.pdf';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
