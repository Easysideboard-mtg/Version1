const widths=[[761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 761, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 761, 611, 761, 761, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 761, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500], [761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 761, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 761, 611, 761, 761, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 761, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556]];
// A4, in points. Base-14 Helvetica metrics allow line breaks without a browser canvas.
function guidePDF(deck,interactive=false){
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
 const ms=deck.data.matchups;
 function layout(size){
  return ms.map(m=>{
   const cols=[wrap(m.name+(m.pending?" (pendiente)":""),106,size,1),cards(m.in,size),cards(m.out,size)];
   const lead=size*1.14;
   return {cols,lead,h:Math.max(...cols.map(c=>c.length))*lead+8};
  });
 }
 let size=ms.length<=5?12:11,rows=layout(size);
 const height=rs=>rs.reduce((s,r)=>s+r.h,0);
 while(height(rows)>722&&size>(ms.length>20?7:1)){size-=.125;rows=layout(size)}

 const groups=[[]];
 for(const row of rows){
  if(height(groups.at(-1))+row.h>722)groups.push([]);
  groups.at(-1).push(row);
 }
 const annotations=[];
 if(interactive){
  const white='1 1 1',lime='.75 1 .09',base='.035 .055 .035',tile='.09 .125 .08';
  const fit=(s,max,size)=>Math.min(size,max/width(s,1,1));
  function jump(x,y,w,h,target){
   (annotations[pages.length]??=[]).push('<< /Type /Annot /Subtype /Link /Rect ['+[x,842-y-h,x+w,842-y].join(' ')+'] /Border [0 0 0] /Dest ['+(5+2*target)+' 0 R /Fit] >>');
  }
  function page(){
   content='';rect(0,0,596,843,base);
   draw('Easy',26,35,19,lime,1);draw('Sideboard',26+width('Easy',19,1),35,19,white,1);
   draw(formatLabel(deck.format),443,35,17,lime,1);
   draw(deck.name,26,76,fit(deck.name,535,32),white,1);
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
   const pitch=Math.min(35,Math.floor(700/rows.length));
   rows.forEach((m,j)=>{
    const y=125+j*pitch,i=start+j;
    rect(24,y,547,pitch-3,tile);
    draw(String(i+1).padStart(2,'0'),35,y+21,17,lime,1);
    draw(m.name,76,y+21,fit(m.name,380,20),white,1);
    draw(m.pending?'Pendiente':'>',465,y+21,17,lime,1);
    jump(24,y,547,pitch-3,indexCount+i);
   });
   pages.push(content);
  }
  ms.forEach((m,i)=>{
   page();
   rect(24,97,547,54,lime);draw(m.name,38,133,fit(m.name,510,28),base,1);
   if(m.pending||!m.in.length)draw(m.pending?'Pendiente':'Sin cambios',30,210,25,white,1);
   else{
    const lines=(k,s)=>m[k].flatMap(c=>wrap(c.quantity+'× '+c.name,515,s,1));
    let s=25;
    while((lines('in',s).length+lines('out',s).length)*1.25*s>475)s-=.5;
    let y=190;
    for(const [k,color] of [['in','.45 1 .64'],['out','1 .52 .52']]){
     draw(k.toUpperCase()+'   /   '+m[k].reduce((n,c)=>n+c.quantity,0),30,y,22,color,1);
     y+=9;
     for(const line of lines(k,s)){
      y+=1.25*s;draw(line,40,y,s,white,1);
     }
     y+=48;
    }
   }
   for(const [x,label,target] of [[24,'< Anterior',indexCount+(i+ms.length-1)%ms.length],[210,'Índice',Math.floor(i/perIndex)],[396,'Siguiente >',indexCount+(i+1)%ms.length]]){
    rect(x,763,175,54,target>=indexCount?tile:lime);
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
  ['RIVAL','IN  /  ENTRAN','OUT  /  SALEN'].forEach((v,i)=>draw(v,xs[i],77,9,[ink,green,red][i],1));
  let y=83;
  const extra=Math.min(25,(722-height(group))/group.length);
  group.forEach((row,i)=>{
   const h=row.h+extra;
   if(i%2)rect(25,y,545,h,'.968 .974 .98');
   const start=y+size+2+extra/2;
   row.cols.forEach((col,k)=>col.forEach((line,j)=>draw(line,xs[k],start+j*row.lead,size,[ink,green,red][k],k===0?1:0)));
   y+=h;rect(25,y,545,.35,'.76 .80 .84');
  });
  draw(ms.length+' emparejamientos   ·   '+deck.data.date.split('-').reverse().join('/')+'   ·   '+(deck.personal?'Sideboard personal':deck.id==='rakdos'?'Rakdos Midrange':'Borrador para revisar'),26,820,8,muted);
  draw((page+1)+' / '+groups.length,540,820,8,muted,1);
  pages.push(content);
 });
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(5+2*i)+' 0 R').join(' ')+'] >>',
 ...['Helvetica','Helvetica-Bold'].map(f=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+f+' /Encoding /WinAnsiEncoding >>')];
 for(const [i,stream] of pages.entries()){
  objects.push('<< /Type /Page /Annots ['+(annotations[i]||[]).join(' ')+'] /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F0 3 0 R /F1 4 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>');
  objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 let out='%PDF-1.4\n',xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
 objects.forEach((obj,i)=>{
  xref+=String(out.length).padStart(10,'0')+' 00000 n \n';
  out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
 });
 out+=xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF\n';
 return Uint8Array.from(out,c=>c.charCodeAt(0));
}
function downloadGuide(deck,interactive=false){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([guidePDF(deck,interactive)],{type:'application/pdf'}));
 a.download=[formatLabel(deck.format),deck.name,interactive?'Interactivo':'A4'].join('-').replace(/[^\p{L}\p{N}-]+/gu,'_')+'.pdf';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
