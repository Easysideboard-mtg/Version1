(() => {
  'use strict';
  let data;
  const app = document.getElementById('app');
  const formatPct = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n) + '%';
  const total = list => list.reduce((sum, c) => sum + c.quantity, 0);
  const el = (tag, cls, content) => {const node = document.createElement(tag); if (cls) node.className = cls; if (content !== undefined) node.textContent = content; return node;};
  const decks = [...deckTemplates];
  const link=(href,cls,label)=>{
    const a=el('a',cls,label);
    a.href='#'+href;
    return a;
  };
  const mine='Mis Sideboards',status=document.getElementById('status');
  let selected='Modern',account='',username='',loading=true;
  const formatPath=(format,mode=sortBy)=>'formato/'+format.toLowerCase()+(mode==='favorites'?'/favoritos':mode==='following'?'/seguidos':mode==='views'?'/visitas':'');
  const formatFromSlug=slug=>formats.find(f=>f.toLowerCase()===slug)||'Modern';
  const canEdit=d=>d.mine||!!d.raw?.shared;
  const deckStats=d=>d.personal?d.raw:(d.stats??={views:0,ratingCount:0});
  let profileInfo={},platform=false,sortBy='rating',loadingCommunity=true;
  const visited=new Set();
  function button(label,fn,cls='list'){
    const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  function openDialog(dialog){
    const close=dialog.querySelector('[data-dialog-close]');
    if(close){
      close.textContent='';
      dialog.prepend(close);
      dialog.addEventListener('scroll',()=>{close.style.translate='0 '+dialog.scrollTop+'px'});
    }
    dialog.showModal();
  }
  function dialogClose(dialog,label,cls){
    const close=button(label,()=>dialog.close(),cls);
    close.setAttribute('aria-label','Cerrar');
    close.setAttribute('data-dialog-close','');
    return close;
  }
  function external(a){
    a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function notificationBell(){
    const badge=el('span','notice-count'),bell=button('',openInbox,'notification-bell');
    badge.hidden=true;bell.append(badge);
    bell.title='Notificaciones';
    bell.setAttribute('aria-label',bell.title);
    let revision=0;
    function count(n){
      badge.textContent=String(n);badge.hidden=!n;
      bell.setAttribute('aria-label',n?'Notificaciones, '+n+' sin leer':bell.title);
    }
    async function refresh(){
      if(document.hidden||!bell.isConnected)return;
      checkViews();
      const request=++revision;
      try{
        const {unread}=await api('GET',null,'/api/notifications?count=1');
        if(request===revision)count(unread);
      }catch{/* Retry when the tab becomes visible or the inbox is opened. */}
    }
    const host=el('span','notice-host'),panel=el('div','notifications');
    panel.id='notifications';panel.hidden=true;
    panel.setAttribute('role','region');panel.setAttribute('aria-label',bell.title);
    bell.setAttribute('aria-controls',panel.id);
    bell.setAttribute('aria-expanded','false');
    const head=el('div','row'),body=el('div','inbox');
    head.append(el('h2','',bell.title));
    panel.append(head,body);host.append(bell,panel);
    let version=0;
    const expiryTimers=new Set();
    const pendingViews=new Map();
    function checkViews(){
      if(document.hidden||panel.hidden)return;
      const top=head.getBoundingClientRect().bottom;
      const bottom=Math.min(innerHeight,panel.getBoundingClientRect().bottom);
      for(const [entry,markSeen] of pendingViews){
        const rect=entry.getBoundingClientRect();
        if(Math.min(bottom,rect.bottom)-Math.max(top,rect.top)>=Math.min(40,rect.height)){
          pendingViews.delete(entry);
          markSeen();
        }
      }
    }
    panel.addEventListener('scroll',checkViews,{passive:true});
    function close(){
      pendingViews.clear();
      expiryTimers.forEach(clearTimeout);expiryTimers.clear();
      panel.hidden=true;bell.setAttribute('aria-expanded','false');version++;
    }
    function outside(e){if(!host.contains(e.target))close()}
    function escape(e){
      if(!panel.hidden&&e.key==='Escape'){close();bell.focus()}
    }
    async function openInbox(){
      if(!panel.hidden){close();return}
      const request=++version;
      bell.setAttribute('aria-expanded','true');panel.hidden=false;
      body.textContent='Cargando…';
      try{
        const items=await api('GET',null,'/api/notifications');
        if(request!==version||!host.isConnected)return;
        body.replaceChildren();
        if(!items.length)body.textContent='Todavía no tienes notificaciones.';
        // Keep actionable invitations visible above routine activity.
        const isInvite=item=>String(item.id).startsWith('invite-');
        items.sort((a,b)=>Number(isInvite(b))-Number(isInvite(a)));
        for(const item of items){
          const welcome=item.id==='welcome';
          const invitation=isInvite(item);
          const row=welcome||invitation||item.reply||item.suggestion||item.sharedSide?el('div','inbox-item welcome-notice'):link(item.portrait?'perfil':item.guide||'perfil/'+item.playerId,'inbox-item');
          if(item.unread)row.classList.add('unread');
          const detail=el('span','notice-detail');
          detail.append(el('span','notice-title',item.sharedSide?'Side compartido':item.reply?(item.fromUser?'Nueva respuesta de usuario':'Respuesta del administrador'):item.suggestion?'Sugerencia de cambios':invitation?'Invitación a un side compartido':welcome?'¡Bienvenido!':item.portrait?'Foto de perfil':item.guide?'Nueva valoración':'Nuevo Seguidor'));
          if(item.sharedSide){
            const who=playerLink({name:item.name,id:item.playerId,avatar:item.avatar});
            const name=item.title||decks.find(d=>d.id===item.sharedSide)?.name;
            const deck=link(item.sharedSide,'source',name?'Ver side · '+name:'Ver side');
            who.onclick=deck.onclick=close;
            detail.append(who,el('span','','Te ha enviado un side para ver.'),deck);
          }else if(item.reply){
            detail.append(el('small','feedback-context',(item.fromUser?'Consulta':'Tu mensaje')+' · '+item.title),el('span','suggestion-text',item.reply));
            if(item.entry){
              const thread=link('conversaciones/'+item.entry,'create','Ver conversación y responder');
              thread.onclick=close;detail.append(thread);
            }
          }else if(item.suggestion){
            const who=playerLink({name:item.name,id:item.playerId,avatar:item.avatar});
            const deck=link(item.guide,'source',item.title);
            who.onclick=deck.onclick=close;
            detail.append(who,deck,el('span','suggestion-text',item.suggestion));
          }else if(invitation){
            const who=identify(el('strong','player-link',item.name),item.name,item.playerId,item.avatar);
            const deck=link(item.guide,'source',item.title);
            deck.onclick=close;
            const actions=el('div','actions invite-actions'),feedback=el('small','hint');
            for(const [action,label] of [['accept','Aceptar'],['reject','Rechazar']]){
              actions.append(button(label,async()=>{
                actions.inert=true;
                try{
                  await api('POST',{invitation:item.id,action},'/api/members');
                  removeNotice();
                  if(action==='accept'){
                    close();
                    await loadGuides();
                    if(location.hash==='#'+item.guide)route();
                    else location.hash=item.guide;
                  }
                }catch(e){actions.inert=false;feedback.textContent=e.message}
              },action==='accept'?'create':'list'));
            }
            detail.append(who,el('span','','Te invita a participar y editar este sideboard'),deck,actions,feedback);
          }else if(welcome){
            const create=link('crear','create','Crear mi primer Sideboard');
            create.onclick=close;
            detail.append(el('span','','Gracias por registrarte en Easysideboards, estamos en fase beta y nos encantaría que probaras todas las funcionalidades para decirnos si echas algo en falta o podemos mejorar cualquier cosa.'),create);
          }else if(item.portrait){
            row.append(avatar(username,profileInfo.id,profileInfo.avatar));
            detail.append(el('span','','Ya puedes seleccionar una foto de perfil en tu perfil de usuario. Sube la foto que quieras o selecciona una entre los planeswalker de la web.'));
          }else if(item.guide){
            const deck=decks.find(d=>d.id===item.guide);
            if(deck){
              const cover=el('img','notice-cover');cover.src=deck.art;cover.alt='';row.append(cover);
            }else row.append(el('span','notice-stars','★'));
            const score=el('span','notice-score');
            const stars=el('span','notice-stars','★'.repeat(item.score));
            stars.append(el('span','','★'.repeat(5-item.score)));
            stars.setAttribute('aria-hidden','true');
            score.append(stars,el('span','',item.score+(item.score===1?' estrella':' estrellas')));
            detail.append(el('strong','',item.title),score);
          }else{
            row.append(avatar(item.name,item.playerId,item.avatar));
            detail.append(el('strong','',item.name),el('span','','Ha empezado a seguirte'));
          }
          row.append(detail,el('time','',new Date(item.created).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'})));
          if(!welcome&&!invitation&&!item.reply&&!item.suggestion&&!item.sharedSide)row.onclick=close;
          const entry=el('div','notice-entry');
          let timer;
          function removeNotice(){
            pendingViews.delete(entry);
            clearTimeout(timer);expiryTimers.delete(timer);
            if(request!==version||!entry.isConnected){refresh();return}
            entry.remove();
            count(body.childElementCount);
            if(!body.childElementCount)body.textContent='Todavía no tienes notificaciones.';
            refresh();
          }
          const dismiss=button('marcar como leído',async()=>{
            dismiss.disabled=true;
            try{
              await api('POST',{id:item.id},'/api/notifications');
              removeNotice();
            }catch{
              dismiss.disabled=false;dismiss.textContent='No se pudo marcar. Reintentar';
            }
          },'notice-dismiss');
          entry.append(row);if(!invitation)entry.append(dismiss);body.append(entry);
          function schedule(ms){
            timer=setTimeout(removeNotice,ms);
            expiryTimers.add(timer);
          }
          if(item.expiresIn!=null)schedule(item.expiresIn);
          else pendingViews.set(entry,async function markSeen(){
            try{
              const {expiresIn}=await api('POST',{id:item.id,seen:true},'/api/notifications');
              if(request===version&&entry.isConnected)schedule(expiresIn);
            }catch{
              if(request===version&&entry.isConnected)pendingViews.set(entry,markSeen);
            }
          });
        }
        checkViews();
        refresh();
      }catch{if(request===version)body.textContent='No se pudieron cargar las notificaciones. Vuelve a intentarlo.'}
    }
    status.append(host);
    const events=new AbortController();
    const options={signal:events.signal};
    document.addEventListener('visibilitychange',checkViews,options);
    window.addEventListener('resize',checkViews,options);
    document.addEventListener('pointerdown',outside,options);
    document.addEventListener('focusin',outside,options);
    document.addEventListener('keydown',escape,options);
    window.addEventListener('hashchange',close,options);
    refresh();
    const timer=setInterval(refresh,60000);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      events.abort();close();clearInterval(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  }
  let stopBell,lastActivity;
  // Passive refresh, page visibility and notification reads never renew sessions.
  for(const type of ['pointerdown','keydown','wheel','touchstart']){
    document.addEventListener?.(type,event=>{
      if(!event.isTrusted||document.hidden||!username)return;
      const bucket=username+':'+Math.floor(Date.now()/60000);
      if(lastActivity===bucket)return;
      lastActivity=bucket;
      api('POST',{},'/api/activity').catch(()=>{});
    },{passive:true,capture:true});
  }
  window.addEventListener?.('easy-expired',()=>{
    if(!username)return;
    username='';platform=false;profileInfo={};showUser();
    decks.splice(baseDeckCount);
    const login=link('login','source','Sesión caducada. Inicia sesión de nuevo.');
    if(location.hash==='#perfil'||location.hash.startsWith('#stats'))route();
    login.setAttribute('role','alert');
    app.prepend(login);
  });
  function showUser(){
    stopBell?.();
    stopBell=null;
    status.replaceChildren();
    const stats=document.getElementById('nav-stats');
    stats.hidden=!profileInfo.admin;
    stats.textContent='Stats';
    if(loading)return;
    if(username&&document.addEventListener)stopBell=notificationBell();
    if(username)status.append(identify(link('perfil','user-name',username),username,profileInfo.id,profileInfo.avatar));
    else status.append(link('login','login','Iniciar sesión'),link('registro','signup','Registrarse'));
  }
  function suggestions(value){
    const q=normalize(value);
    if(!q)return [];
    const result=new Set();
    if(known.has(q))result.add(known.get(q));
    for(const [key,n] of cardSearch)if(key.startsWith(q)){result.add(n);if(result.size>=12)break}
    if(result.size<12)for(const [key,n] of cardSearch)if(key.includes(q)){result.add(n);if(result.size>=12)break}
    return [...result];
  }
  function cardInput(placeholder='Busca una carta en inglés'){
    const search=el('input');
    search.placeholder=placeholder;search.autocomplete='off';
    search.setAttribute('aria-label',search.placeholder);
    return search;
  }
  function cardField(){
    const search=cardInput(),options=el('datalist');
    options.id='english-cards';
    search.setAttribute('list',options.id);
    search.oninput=()=>{
      options.replaceChildren();
      for(const n of suggestions(search.value)){const opt=el('option');opt.value=n;options.append(opt)}
    };
    return [search,options];
  }
  function deckSearch(zones,add){
    const tools=el('div','add-card'),targets=el('div','card-targets'),field=el('div','card-search');
    const search=cardInput('Add a card'),options=el('div','card-suggestions');
    const toggle=el('div','board-toggle');
    toggle.setAttribute('role','group');
    toggle.setAttribute('aria-label','Añadir cartas a');
    targets.append(el('span','','Add to'),toggle);
    let destination='main';
    const buttons=zones.map(([zone,title])=>{
      const choice=button(zone==='main'?'Main':title,()=>{
        destination=zone;
        buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===choice)));
        search.focus();
      },'board-choice');
      choice.setAttribute('aria-pressed',String(zone===destination));
      toggle.append(choice);
      return choice;
    });
    const reset=attachCardSearch(search,options,name=>add(destination,name,1));
    field.append(search,options);tools.append(targets,field);
    return {tools,reset,targets};
  }
  function attachCardSearch(search,options,select,retain=false){
    let active=-1,rows=[];
    options.id='deck-suggestions';
    options.setAttribute('role','listbox');
    options.setAttribute('aria-label','Cartas disponibles');
    search.setAttribute('role','combobox');
    search.setAttribute('aria-autocomplete','list');
    search.setAttribute('aria-controls',options.id);
    function close(){
      hideCard();active=-1;rows=[];options.hidden=true;options.replaceChildren();
      search.setAttribute('aria-expanded','false');
      search.removeAttribute('aria-activedescendant');
    }
    function reset(){search.value='';close()}
    function highlight(index){
      rows[active]?.setAttribute('aria-selected','false');
      active=index;
      const row=rows[index];
      row.setAttribute('aria-selected','true');
      search.setAttribute('aria-activedescendant',row.id);
    }
    function render(){
      close();
      if(!search.value.trim())return;
      rows=suggestions(search.value).map((name,i)=>{
        const row=el('div','card-result'),img=thumbnail(name);
        row.setAttribute('role','option');row.id='deck-option-'+i;
        row.setAttribute('aria-selected','false');
        img.title='';
        const plus=el('span','','+');plus.setAttribute('aria-hidden','true');
        row.append(img,el('span','',name),plus);
        bindCardHover(row,name);
        row.onmouseenter=()=>highlight(i);
        row.onmousedown=e=>e.preventDefault();
        row.onclick=()=>{
          if(select(name)===false||retain){close();return}
          reset();search.focus({preventScroll:true});
        };
        options.append(row);
        return row;
      });
      if(!rows.length)options.append(el('p','hint','Sin resultados. Prueba otro nombre en inglés.'));
      options.hidden=false;options.scrollTop=0;search.setAttribute('aria-expanded','true');
    }
    search.onfocus=search.oninput=render;
    search.onblur=close;
    search.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){if(retain&&!options.hidden)e.preventDefault();close();return}
      if(e.key==='Enter'&&rows.length){e.preventDefault();rows[Math.max(active,0)].click();return}
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();
      if(options.hidden)render();
      if(!rows.length)return;
      hideCard();
      const n=rows.length;
      highlight(e.key==='ArrowDown'?(active+1)%n:active<=0?n-1:active-1);
      rows[active].scrollIntoView({block:'nearest'});
    };
    close();return reset;
  }
  const last=d=>d.raw.savedAt||Date.parse(d.raw.date)||0;
  function avatar(name,id,version){
    const face=el('span','avatar');
    face.setAttribute('aria-hidden','true');
    if(id&&version){
      face.style.backgroundImage='url("'+pagesApi+'/api/avatar?id='+encodeURIComponent(id)+'&v='+Number(version)+'")';
    }else face.textContent=Array.from(name||'?')[0].toUpperCase();
    return face;
  }
  function identify(node,name,id,version){
    node.prepend(avatar(name,id,version));
    return node;
  }
  function playerLink(player){
    const profile=link(player.id===profileInfo.id?'perfil':'perfil/'+player.id,'player-link');
    profile.append(el('span','player-name',player.name));
    return identify(profile,player.name,player.id,player.avatar);
  }
  function avatarPicker(preview,onChange){
    const box=el('div','avatar-picker'),file=el('input'),status=el('p','avatar-status');
    const choices=el('div','avatar-choices'),names=['Jace','Chandra','Liliana','Ajani','Nissa','Teferi'];
    const initial=preview.style.backgroundImage,initialText=preview.textContent;
    let selected=-1,loading=false;
    file.type='file';file.accept='image/jpeg,image/png,image/webp';
    file.setAttribute('aria-label','Subir archivo');
    status.setAttribute('role','status');
    choices.setAttribute('role','group');choices.setAttribute('aria-label','Elige un planeswalker');
    const buttons=names.map((name,i)=>{
      const pick=button(name,()=>choose(null,i===selected?-1:i),'avatar-option');
      pick.style.setProperty('--pos',(i%3)*50+'% '+Math.floor(i/3)*100+'%');
      pick.setAttribute('aria-pressed','false');
      choices.append(pick);return pick;
    });
    file.onchange=()=>{if(file.files[0])choose(file.files[0],-1)};
    async function choose(img,index){
      if(loading)return;
      if(!img)file.value='';
      selected=index;
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
      preview.textContent=initialText;preview.style.backgroundImage=initial;
      status.textContent='';
      if(!img&&index<0){onChange('',false);return}
      loading=true;box.inert=true;onChange('',true);
      status.textContent='Preparando foto…';
      let jpeg='';
      try{
        if(img){
          if(img.size>30*1024*1024)throw Error('Elige una imagen de hasta 30 MB.');
          if(!['image/jpeg','image/webp','image/png'].includes(img.type))throw Error('Usa JPG, PNG o WebP.');
        }
        const canvas=el('canvas'),ctx=canvas.getContext('2d');
        canvas.width=canvas.height=224;
        ctx.imageSmoothingQuality='high';
        ctx.fillStyle='#141b10';ctx.fillRect(0,0,224,224);
        if(img){
          const bitmap=await createImageBitmap(img,{imageOrientation:'from-image'});
          try{
            const s=Math.min(bitmap.width,bitmap.height);
            ctx.drawImage(bitmap,(bitmap.width-s)/2,(bitmap.height-s)/2,s,s,0,0,224,224);
          }finally{bitmap.close()}
        }else{
          const sheet=new Image();sheet.src='planeswalkers.webp';await sheet.decode();
          const size=sheet.naturalWidth/3;
          ctx.drawImage(sheet,(index%3)*size,Math.floor(index/3)*size,size,size,0,0,224,224);
        }
        for(const quality of [.9,.82,.72,.6]){
          const encoded=canvas.toDataURL('image/jpeg',quality).split(',')[1];
          if(encoded&&encoded.length<=86000){jpeg=encoded;break}
        }
        if(!jpeg)throw Error('No se pudo comprimir la foto. Prueba con otra imagen.');
        preview.textContent='';preview.style.backgroundImage='url("data:image/jpeg;base64,'+jpeg+'")';
        status.textContent=img?'Foto lista · '+Math.ceil(jpeg.length*3/4096)+' KB':'Avatar · '+names[index];
      }catch(err){
        selected=-1;file.value='';
        buttons.forEach(b=>b.setAttribute('aria-pressed','false'));
        status.textContent=err.name==='Error'?err.message:'No se pudo leer la imagen.';
      }finally{loading=false;box.inert=false;onChange(jpeg,false)}
    }
    const upload=el('div','avatar-upload');
    upload.append(preview,file);
    box.append(upload,choices,status);
    return box;
  }
  function photoEditor(){
    const dialog=el('dialog','rival-dialog photo-dialog'),msg=el('p','hint');
    const preview=avatar(username,profileInfo.id,profileInfo.avatar);
    let jpeg='',busy=false;
    msg.setAttribute('role','status');
    const save=button('Guardar foto',()=>submit(false),'create'),remove=button('Quitar foto',()=>submit(true));
    save.disabled=true;remove.hidden=!profileInfo.avatar;
    const picker=avatarPicker(preview,(value,processing)=>{
      jpeg=value;save.disabled=!jpeg;remove.disabled=processing;msg.textContent='';
    });
    async function submit(clear){
      if(busy)return;
      busy=true;picker.inert=save.disabled=remove.disabled=true;
      try{
        const result=await api(clear?'DELETE':'PUT',clear?{}:{jpeg},'/api/avatar');
        profileInfo.avatar=result.version;
        for(const d of decks){
          if(d.mine)d.raw.avatar=result.version;
          const me=d.coauthors?.find(p=>p.id===profileInfo.id);
          if(me)me.avatar=result.version;
        }
        dialog.close();showUser();route(true);
      }catch(err){
        busy=false;msg.textContent=err.message;picker.inert=remove.disabled=false;save.disabled=!jpeg;
      }
    }
    const actions=el('div','actions');
    actions.append(dialogClose(dialog,'Cancelar'),remove,save);
    dialog.setAttribute('aria-label','Foto de perfil');
    dialog.append(el('h2','','Foto de perfil'),el('p','hint','Tu foto será pública. JPG, PNG o WebP de hasta 30 MB.'),picker,msg,actions);
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);openDialog(dialog);
  }
  function followPlayer(player,onChange){
    const change=button('',async()=>{
      change.disabled=true;
      try{
        const result=await api('POST',{playerId:player.id,follow:!player.following},'/api/follow');
        player.following=result.following;
        for(const d of decks)if(d.raw?.authorId===player.id)d.raw.following=result.following;
        paint();onChange?.();
      }catch(err){change.textContent='Reintentar';change.title=err.message}
      finally{change.disabled=false}
    },'friend-toggle');
    function paint(){
      change.textContent=player.following?'Dejar de seguir':'Seguir';
      change.setAttribute('aria-label',change.textContent+' a '+player.name);
      change.setAttribute('aria-pressed',String(!!player.following));
    }
    paint();return change;
  }
  function sideIcon(control,action){
    control.title=control.textContent;
    control.setAttribute('aria-label',control.title);
    control.classList.add('side-icon',action+'-action');
    return control;
  }
  function shareButton(d,icon=false){
    let timer;
    function copied(done){
      share.textContent=done?'Enlace copiado':'Compartir';
      if(icon){
        share.title=share.textContent;
        share.setAttribute('aria-label',share.title);
        share.classList.toggle('copied-action',done);
      }
    }
    const share=button('Compartir',()=>{
      const dialog=el('dialog','share-dialog'),title=el('h2','','Compartir side');
      const body=el('div','share-options'),message=el('p','hint');
      message.setAttribute('role','status');
      dialog.setAttribute('aria-label','Compartir side');
      dialog.append(title,el('p','hint',d.name),body,message,dialogClose(dialog,'Cerrar','list'));
      dialog.onclose=()=>dialog.remove();
      const copy=button('Copiar al portapapeles',async()=>{
        const address=location.origin+location.pathname+'#'+d.id;
        try{
          await navigator.clipboard.writeText(address);
          clearTimeout(timer);copied(true);timer=setTimeout(()=>copied(false),2200);
          dialog.close();
        }catch{prompt('Copia el enlace del Sideboard',address)}
      },'create');
      const send=button('Enviar a otro usuario',async()=>{
        if(!username){dialog.close();location.hash='login/'+d.id;return}
        title.textContent='Enviar a otro usuario';
        const search=el('input','share-search'),people=el('div','share-players');
        search.type='search';search.placeholder='Buscar entre los usuarios que sigues';
        search.setAttribute('aria-label',search.placeholder);
        body.replaceChildren(el('small','hint','Solo para ver el side. No da permiso para editarlo.'),search,people);
        message.textContent='Cargando…';
        try{
          const players=await api('GET',null,'/api/players');
          if(!dialog.open)return;
          const rows=players.map(person=>{
            const row=el('div','share-person'),info=el('div');
            const personName=el('span','player-link');
            personName.append(el('span','player-name',person.name));
            info.append(identify(personName,person.name,person.id,person.avatar));
            const action=button('Enviar',async()=>{
              if(action.disabled)return;
              action.disabled=true;action.textContent='Enviando…';
              try{
                await api('POST',{id:d.id,playerId:person.id},'/api/shares');
                action.textContent='Enviado';
                message.textContent='Side enviado a '+person.name+'.';
              }catch(err){
                action.disabled=false;action.textContent='Enviar';message.textContent=err.message;
              }
            },'invite-link');
            action.setAttribute('aria-label','Enviar a '+person.name);
            row.append(info,action);people.append(row);
            return {row,name:normalize(person.name)};
          });
          search.oninput=()=>{
            const query=normalize(search.value);
            for(const {row,name} of rows)row.hidden=!name.includes(query);
            message.textContent=!rows.length?'Todavía no sigues a nadie. Puedes buscar jugadores en Social.':
              rows.some(({row})=>!row.hidden)?'':'No hay coincidencias.';
          };
          search.oninput();
        }catch(err){message.textContent=err.message}
      },'list');
      body.append(copy,send);
      document.body.append(dialog);openDialog(dialog);
    });
    return icon?sideIcon(share,'share'):share;
  }
  function social(){
    const title=el('h1','social-title','Social'),grid=el('div','social-grid'),tabs=el('div','social-tabs');
    const columns=[],buttons=[];
    let activeTab=0;
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','Secciones de Social');
    for(const [i,name] of ['Últimos sideboards','Creadores destacados','Amigos'].entries()){
      const panel=el('div','social-panel'),heading=el('h2','',name);
      const tab=button(['Actividad','Creadores','Amigos'][i],()=>activate(i),'social-tab');
      tab.style.setProperty('--slide-at',i*100+'%');
      columns.push(panel);buttons.push(tab);panel.append(heading);grid.append(panel);tabs.append(tab);
    }
    function activate(n){
      tabs.style.setProperty('--slide-from',activeTab*100+'%');
      activeTab=n;
      buttons.forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i===n));
        columns[i].setAttribute('data-active',String(i===n));
      });
    }
    activate(0);
    app.append(title,tabs,grid);
    const [feed,top,friends]=columns;
    grid.replaceChildren(top,feed,friends);
    feed.classList.add('social-feed');
    top.classList.add('social-creators');
    friends.classList.add('social-friends');
    const timeline=el('div','timeline');
    let followedOnly=false;
    if(username){
      const filters=el('div','feed-filters');
      for(const [i,label] of ['Todos','Siguiendo'].entries()){
        const tab=button(label,()=>{
          if(followedOnly===!!i)return;
          filters.style.setProperty('--slide-from',followedOnly?'100%':'0%');
          followedOnly=!!i;
          for(const control of filters.children)control.setAttribute('aria-pressed',String(control===tab));
          showPosts();
        },'feed-filter');
        tab.setAttribute('aria-pressed',String(!i));
        filters.append(tab);
      }
      feed.append(filters);
    }
    feed.append(timeline);
    const {recent,ranking}=socialSummary(decks);
    const time=new Intl.RelativeTimeFormat('es',{numeric:'auto'});
    function age(created){
      const minutes=Math.floor((Date.now()-created)/60000);
      return minutes<1?'Ahora mismo':minutes<60?time.format(-minutes,'minute'):minutes<1440?
        time.format(-Math.floor(minutes/60),'hour'):new Date(created).toLocaleDateString('es-ES',{dateStyle:'medium'});
    }
    function batch(panel,items,render){
      let offset=0;
      const more=button('Ver más',paint,'social-more');
      function paint(){
        more.remove();
        for(const row of items.slice(offset,offset+10))panel.append(render(row,++offset));
        if(offset<items.length)panel.append(more);
      }
      paint();
    }
    function showPosts(){
      timeline.replaceChildren();
      const items=followedOnly?recent.filter(d=>d.raw.following):recent;
      if(account||!items.length){
        timeline.append(el('p','hint',account||(followedOnly?'Todavía no hay publicaciones de jugadores que sigas.':'Todavía no se han publicado sideboards.')));
        return;
      }
      batch(timeline,items,post);
    }
    function post(d){
      const row=el('article','activity-row'),head=el('div','activity-head'),cover=link(d.id,'activity-cover');
      const created=Number(d.raw.publishedAt)||Date.parse(d.raw.date)||0;
      const when=el('time','',age(created));
      when.dateTime=new Date(created).toISOString();
      when.title=new Date(created).toLocaleString('es-ES');
      head.append(credits(d),when);
      const art=el('img');art.src=d.art;art.alt='';art.loading='lazy';
      const count=d.raw.planCount??d.data.matchups.length;
      cover.append(art,el('span','activity-format',formatLabel(d.format)),el('strong','',d.name),
        el('span','activity-count',count+(count===1?' emparejamiento':' emparejamientos')));
      const foot=el('div','activity-foot'),share=shareButton(d);
      share.className='activity-share';
      const error=el('small','follow-error');
      error.setAttribute('role','status');
      const like=button('',async()=>{
        if(!username){location.hash='login/social';return}
        if(like.disabled)return;
        like.disabled=true;error.textContent='';
        try{
          const result=await api('POST',{id:d.id,liked:!d.raw.liked},'/api/like');
          d.raw.liked=result.liked;
          d.raw.likeCount=result.likeCount;
          paintLike();
        }catch(err){error.textContent=err.message}
        finally{like.disabled=false}
      },'activity-like');
      function paintLike(){
        const active=!!d.raw.liked,total=d.raw.likeCount??0;
        like.title=active?'Quitar me gusta':'Me gusta';
        like.setAttribute('aria-label',like.title+' · '+d.name+' · '+total+' me gusta');
        like.setAttribute('aria-pressed',String(active));
        like.replaceChildren(el('span','',active?'♥︎':'♡'),el('b','',String(total)));
      }
      paintLike();
      foot.append(deckSummary(d.raw),like,share);
      row.append(head,el('p','activity-action',d.coauthors?.length?'Publicaron un nuevo sideboard':'Publicó un nuevo sideboard'),cover,foot,error);
      return row;
    }
    showPosts();
    if(!ranking.length)top.append(el('p','hint','Aún no hay creadores.'));
    batch(top,ranking,({deck,count,votes,average},i)=>{
      const row=el('div','creator-row'),body=el('div','creator-info'),score=el('div','social-score');
      const profile=link(deck.mine?'perfil':'perfil/'+deck.raw.authorId,'author',deck.author);
      profile.title=deck.author;
      body.append(profile,el('small','',count+' sideboard'+(count===1?'':'s')));
      score.append(el('b','',votes?'★ '+average.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}):'—'),
        el('small','',votes?votes+' voto'+(votes===1?'':'s'):'Sin votos'));
      row.append(el('span','creator-rank',String(i).padStart(2,'0')),avatar(deck.author,deck.raw.authorId,deck.raw.avatar),body,score);return row;
    });
    if(!username){
      friends.append(el('p','hint','Inicia sesión para buscar jugadores y ver a quién sigues.'),link('login/social','list friends-login','Iniciar sesión'));return;
    }
    const search=el('input'),results=el('div'),following=el('div');
    search.type='search';search.placeholder='Buscar usuario';search.maxLength=32;
    search.setAttribute('aria-label',search.placeholder);
    friends.append(search,results,el('h3','','Usuarios que sigues'),following);
    function playerRow(player){
      const row=el('div','friend-row'),profile=playerLink(player);
      profile.title=player.name;
      row.append(profile,followPlayer(player,()=>{refresh();if(followedOnly)showPosts()}));return row;
    }
    let timer,sequence=0;
    async function refresh(){
      const query=search.value.trim(),request=++sequence;
      try{
        const [saved,hits]=await Promise.all([api('GET',null,'/api/players'),query?api('GET',null,'/api/players?q='+encodeURIComponent(query)):[]]);
        if(request!==sequence)return;
        following.replaceChildren(...saved.map(playerRow));
        results.replaceChildren(...hits.map(playerRow));
        if(query&&!hits.length)results.append(el('p','hint','No se encontraron jugadores.'));
      }catch(err){if(request===sequence)results.replaceChildren(el('p','hint',err.message))}
    }
    search.oninput=()=>{clearTimeout(timer);sequence++;timer=setTimeout(refresh,240)};
    refresh();
  }
  function authorLink(d){
    return identify(link(d.mine?'perfil':'perfil/'+d.raw.authorId,'author',d.author),d.author,d.raw.authorId,d.raw.avatar);
  }
  function authorNames(d){
    return [d.author||'EasySideboard',...(d.coauthors||[]).map(p=>p.name)].join(', ');
  }
  function credits(d){
    const line=el('span','side-credits');
    line.append(authorLink(d));
    for(const person of d.coauthors||[]){
      const a=playerLink(person);
      a.className='author';
      line.append(a);
    }
    return line;
  }
  async function publicProfile(id){
    const lists=decks.filter(d=>d.personal&&d.raw.authorId===id).sort((a,b)=>last(b)-last(a));
    const author=lists[0];
    const container=el('div','public-player');
    app.append(link('social','back','← Social'),container);
    let player;
    if(author)player={id,name:author.author,cover:author.raw.authorCover,avatar:author.raw.avatar,following:author.raw.following};
    else{
      container.append(el('p','hint','Cargando perfil…'));
      try{player=await api('GET',null,'/api/players?id='+encodeURIComponent(id))}
      catch(err){container.replaceChildren(el('p','hint',err.message));return}
      container.replaceChildren();
    }
    if(!player){container.append(el('p','hint','Este perfil no está disponible.'));return}
    const banner=el('div','profile-banner'),image=el('img'),identity=el('div');
    image.alt='';image.src=player.cover?details(player.cover)[1]:author?.art||'art/45.webp';
    image.onerror=()=>{image.onerror=null;image.src='art/45.webp'};
    const detailsRow=el('div','public-identity'),nameBlock=el('div','public-name');
    nameBlock.append(el('h1','',player.name));
    if(username&&profileInfo.id!==id)nameBlock.append(followPlayer(player));
    detailsRow.append(avatar(player.name,id,player.avatar),nameBlock);
    identity.append(el('span','badge','Perfil público'),detailsRow);
    banner.append(image,identity);
    container.append(banner,lists.length?recentLists(lists,true):el('p','hint','Este jugador aún no ha publicado sideboards.'));
  }
  function recentLists(lists,isPublic=false){
    const box=el('div','recent-lists'),head=el('div','row');
    if(isPublic)head.append(el('h2','','Sideboards ('+lists.length+')'));
    else head.append(el('h2','','Sides recientes'),link('mis-guias','', 'Ver todas'));
    box.append(head);
    if(!lists.length)box.append(link('crear','recent-empty','Crea tu primer Sideboard +'));
    const dates=new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
    for(const d of (isPublic?lists:lists.slice(0,5))){
      const row=link(d.id,'recent-list'),art=el('img'),label=el('div');
      art.src=d.art;art.alt='';art.loading='lazy';
      label.append(el('strong','',d.name),el('small','',formatLabel(d.format)));
      const info=el('div','recent-date');
      const action=d.raw.edited==null?'Guardada':d.raw.edited?'Modificada':'Creada';
      info.append(el('small','',action),el('span','',last(d)?dates.format(last(d)):'—'));
      if(isPublic)info.replaceChildren(previewStars(d.raw),el('small','',ratingText(d.raw).replace('★ ','')));
      row.append(art,label,info);
      box.append(row);
    }
    return box;
  }
  function bannerImage(){
    const version=profileInfo.bannerVersion;
    return version?'url("'+pagesApi+'/api/banner?v='+Number(version)+'")':'url(duelist.webp)';
  }
  function bannerEditor(){
    const panel=el('details','banner-editor'),file=el('input'),status=el('p','profile-message');
    const dimensions=el('p','banner-size'),previews=el('div','banner-previews');
    panel.append(el('summary','','Cambiar portada de la web'),
      el('p','','Recomendado: 1800 × 600 px (3:1). JPG, PNG o WebP de hasta 10 MB. Deja espacio a la izquierda para el título.'));
    file.type='file';file.accept='image/jpeg,image/png,image/webp';
    file.setAttribute('aria-label','Seleccionar portada');
    for(const [mode,label] of [['desktop','Escritorio'],['mobile','Móvil']]){
      const group=el('div'),demo=el('div','banner-demo '+mode);
      const title=el('strong','','Crea tu guía de side');
      title.append(el('span','','personalizada'));
      demo.append(title,el('b','','Crear Sideboard'),posterDescription('small'));
      group.append(el('span','',label),demo);previews.append(group);
    }
    const save=button('Guardar portada',()=>publish(false),'create');
    const restore=button('Restaurar original',()=>publish(true));
    const actions=el('div','actions');
    status.setAttribute('role','status');
    actions.append(save,restore);
    panel.append(file,dimensions,previews,actions,status);
    let jpeg='';
    function reset(){
      jpeg='';file.value='';save.disabled=true;restore.disabled=!profileInfo.bannerVersion;
      dimensions.textContent='Portada actual · 1800 × 600 px';
      previews.style.setProperty('--site-banner',bannerImage());
    }
    reset();
    file.onchange=async()=>{
      const image=file.files[0];
      reset();status.textContent='';
      if(!image)return;
      if(!['image/jpeg','image/png','image/webp'].includes(image.type)||image.size>10*1024*1024){
        status.textContent='Elige un JPG, PNG o WebP de hasta 10 MB.';return;
      }
      file.disabled=restore.disabled=true;
      const url=URL.createObjectURL(image);
      try{
        const img=new Image();img.src=url;await img.decode();
        const w=img.naturalWidth,h=img.naturalHeight,scale=Math.max(1800/w,600/h);
        const canvas=el('canvas');canvas.width=1800;canvas.height=600;
        const ctx=canvas.getContext('2d',{alpha:false});
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(img,(1800-w*scale)/2,(600-h*scale)/2,w*scale,h*scale);
        let data;
        for(const quality of [.91,.82,.7,.55]){
          data=canvas.toDataURL('image/jpeg',quality);
          if(data.length<1240000)break;
        }
        if(data.length>=1240000)throw Error();
        jpeg=data.split(',')[1];
        previews.style.setProperty('--site-banner','url("'+data+'")');
        dimensions.textContent='Archivo · '+w+' × '+h+' px. Portada · 1800 × 600 px.'+
          (w!==3*h?' Se recortará desde el centro.':'')+(scale>1?' Puede perder nitidez al ampliarse.':'');
        save.disabled=false;
      }catch{status.textContent='No se pudo preparar la imagen. Prueba otro archivo.'}
      finally{URL.revokeObjectURL(url);file.disabled=false;restore.disabled=!profileInfo.bannerVersion}
    };
    async function publish(original){
      if(original&&!confirm('¿Restaurar la portada original de EasySideboard para todos los usuarios?'))return;
      save.disabled=restore.disabled=file.disabled=true;
      status.textContent='Guardando…';
      try{
        const result=await api(original?'DELETE':'PUT',original?{}:{jpeg},'/api/admin/banner');
        profileInfo.bannerVersion=result.version;
        reset();status.textContent=original?'Portada original restaurada.':'Portada publicada para todos los usuarios.';
      }catch(err){
        status.textContent=err.message;save.disabled=!jpeg;restore.disabled=!profileInfo.bannerVersion;
      }finally{file.disabled=false}
    }
    return panel;
  }
  // One random identifier per tab session, independent of the authentication token.
  const visitKey='EasySideboard.visit';
  let lastVisit,visitRequest;
  function trackVisit(force=false){
    if(loading||document.visibilityState!=='visible')return;
    if(!lastVisit){
      try{lastVisit=JSON.parse(sessionStorage.getItem(visitKey))}catch{}
    }
    const now=Date.now(),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(now);
    const fresh=!lastVisit?.id||lastVisit.day!==day||now-lastVisit.time>=1800000;
    if(fresh)lastVisit={id:crypto.randomUUID(),day};
    lastVisit.time=now;
    try{sessionStorage.setItem(visitKey,JSON.stringify(lastVisit))}catch{}
    if(fresh||force||!visitRequest){
      visitRequest=api('POST',{visit:lastVisit.id},'/api/visit').catch(()=>{visitRequest=null});
    }
  }
  document.addEventListener?.('visibilitychange',()=>trackVisit());
  window.addEventListener?.('hashchange',()=>trackVisit());
  function visitActivity(){
    if(!lastVisit||Date.now()-lastVisit.time>=60000)trackVisit();
  }
  for(const event of ['pointerdown','keydown','scroll']){
    window.addEventListener?.(event,visitActivity,{passive:true});
  }
  let pendingFeedback='';
  function feedbackDialog(side=null){
    const dialog=el('dialog','rival-dialog feedback-dialog'),form=el('form');
    const title=el('h2','',side?'Sugerir cambios':'Feedback y errores'),label=el('label','','Tu mensaje'),input=el('textarea');
    const status=el('p','hint'),actions=el('div','actions');
    const cancel=dialogClose(dialog,'Cancelar'),send=el('button','create','Enviar');
    dialog.setAttribute('aria-label',title.textContent);
    input.placeholder=side?'¿Qué cambiarías en la lista o en sus emparejamientos?':'¿Qué mejorarías? Si encontraste un error, cuéntanos qué pasó y en qué pantalla.';
    input.required=!!username;input.maxLength=2000;input.rows=5;input.value=side?'':pendingFeedback;if(!side)pendingFeedback='';
    label.append(input);
    status.setAttribute('role','status');
    send.type='submit';send.disabled=!!username&&!input.value.trim();
    input.oninput=()=>{if(username){send.disabled=!input.value.trim();status.textContent=''}};
    actions.append(cancel,send);
    const privacy=el('p','hint',side?'Solo '+side.author+', creador de «'+side.name+'», recibirá tu sugerencia y verá tu alias.':'Solo el administrador verá tu mensaje.');
    form.append(title,privacy,label,status,actions);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!username){
        if(side){
          status.replaceChildren('Inicia sesión para enviar una sugerencia. ',link('login/'+side.id,'source','Iniciar sesión'));
          return;
        }
        const signup=link('registro/feedback','create','Regístrate'),login=link('login/feedback','list','Iniciar sesión');
        signup.onclick=login.onclick=()=>{pendingFeedback=input.value};
        const links=el('span','feedback-auth');
        links.append(signup,login);
        status.replaceChildren('Para enviar un mensaje tienes que registrarte o iniciar sesión.',links);
        return;
      }
      if(send.disabled||!input.value.trim())return;
      send.disabled=cancel.disabled=input.disabled=true;
      status.textContent='Enviando…';
      try{
        const payload={message:input.value.trim()};
        if(side)payload.id=side.id;
        await api('POST',payload,side?'/api/suggestions':'/api/feedback');
        status.textContent=side?'Sugerencia enviada a '+side.author+'.':'¡Gracias! Tu mensaje se ha enviado al administrador.';
        label.remove();privacy.remove();send.remove();
        cancel.textContent='Cerrar';cancel.disabled=false;cancel.focus();
      }catch(err){
        status.textContent=err.message;
        send.disabled=cancel.disabled=input.disabled=false;
      }
    };
    dialog.onclose=()=>dialog.remove();
    dialog.append(form);document.body.append(dialog);openDialog(dialog);input.focus();
  }
  function showBetaNotice(){
    const betaNotice=el('aside','announcements');
    betaNotice.setAttribute('aria-label','Fase beta');
    const feedback=button('Feedback y errores',()=>feedbackDialog(),'feedback-open');
    feedback.setAttribute('aria-haspopup','dialog');
    betaNotice.append(el('strong','','EasySideboard está en fase beta, puedes enviarnos'),feedback);
    document.body.prepend(betaNotice);
    // The notice can wrap when the viewport or text size changes.
    if(typeof ResizeObserver!=='undefined'){
      const updateHeight=()=>document.documentElement.style.setProperty('--beta-height',betaNotice.getBoundingClientRect().height+'px');
      updateHeight();
      new ResizeObserver(updateHeight).observe(betaNotice,{box:'border-box'});
    }
  }
  function feedbackInbox(admin=true,entry=''){
    const endpoint=admin?'/api/admin/feedback':'/api/feedback/thread';
    const dateLabel=stamp=>new Date(stamp).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'});
    const drafts=new Map();
    const panel=el('section','visit-chart feedback-inbox'),header=el('div','visit-heading'),controls=el('div','visit-controls');
    const list=el('div','feedback-list'),status=el('p','hint');
    const update=button('Actualizar',()=>load(null),'visit-refresh'),more=button('Ver más',()=>load(cursor),'social-more');
    let cursor=null;
    status.setAttribute('role','status');more.hidden=true;
    controls.append(update);header.append(el('h2','',entry?'Conversación':admin?'Feedback y errores':'Mis conversaciones'),controls);
    panel.append(header,list,status,more);
    async function load(before){
      update.disabled=more.disabled=true;
      status.textContent='Cargando mensajes…';
      try{
        const {rows,next}=await api('GET',null,endpoint+(entry?'?entry='+entry:before?'?before='+before:''));
        if(!before)list.replaceChildren();
        for(const row of rows){
          const item=el('article'),head=el('div'),date=new Date(row.created);
          const time=el('time','',date.toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}));
          time.dateTime=date.toISOString();
          if(admin){
            const thread=el('details','feedback-thread'),summary=el('summary');
            const user=el('strong','player-link',row.name||'Cuenta no disponible');
            identify(user,row.name,row.id,row.avatar);
            summary.append(user,time);
            thread.open=!!entry;
            thread.append(summary,item);list.append(thread);
          }else{
            head.append(el('strong','','Tú'),time);
            item.append(head);list.append(item);
          }
          item.append(el('p','',row.message));
          if(!row.id)continue;
          if(!admin&&!row.repliedAt){
            item.append(el('small','hint','Pendiente de respuesta del administrador'));
            continue;
          }
          const history=el('section','feedback-history'),pastStatus=el('small','hint');
          function bubble(reply){
            const block=el('div',reply.fromUser?'thread-message':'thread-message from-admin');
            block.append(el('strong','',reply.fromUser?(admin?row.name:'Tú'):'Administrador'),
              el('time','',dateLabel(reply.created)),el('p','',reply.message));
            return block;
          }
          const earlier=button('Ver mensajes anteriores',async()=>{
            earlier.disabled=true;pastStatus.textContent='';
            try{
              const response=await api('GET',null,endpoint+'?entry='+row.entry+'&earlier='+encodeURIComponent(row.earlier));
              const page=response.rows[0];
              for(const reply of page.replies.reverse())history.prepend(bubble(reply));
              row.earlier=page.earlier;earlier.hidden=!row.earlier;
            }catch(err){pastStatus.textContent=err.message}
            finally{earlier.disabled=false}
          },'source');
          earlier.hidden=!row.earlier;
          for(const reply of row.replies||[])history.append(bubble(reply));
          item.append(earlier,pastStatus,history);
          const form=el('form','feedback-reply'),message=el('textarea'),send=el('button','create','Enviar');
          const result=el('small','hint');
          result.setAttribute('role','status');
          message.rows=2;message.maxLength=2000;message.required=true;
          message.placeholder='Escribe una respuesta privada…';
          message.setAttribute('aria-label','Respuesta privada a '+(admin?row.name:'Administrador'));
          message.value=drafts.get(row.entry)||'';
          message.oninput=()=>drafts.set(row.entry,message.value);
          send.type='submit';
          form.onsubmit=async e=>{
            e.preventDefault();
            if(send.disabled)return;
            const text=message.value.trim();
            if(!text){result.textContent='Escribe una respuesta.';message.focus();return}
            send.disabled=message.readOnly=true;
            result.textContent='Enviando…';
            try{
              const response=await api('POST',{entry:row.entry,message:text},endpoint);
              history.append(bubble(response.reply));
              drafts.delete(row.entry);message.value='';result.textContent='Respuesta enviada';
            }catch(err){result.textContent=err.message}
            finally{send.disabled=message.readOnly=false}
          };
          form.append(message,send,result);item.append(form);
        }
        cursor=next;more.hidden=!next;
        status.textContent=list.childElementCount?'':'Todavía no hay mensajes.';
      }catch(err){status.textContent=err.message}
      finally{update.disabled=more.disabled=false}
    }
    load(null);
    return panel;
  }
  function visitChart(){
    const panel=el('section','visit-chart'),header=el('div','visit-heading'),controls=el('div','visit-controls');
    const body=el('div','visit-body'),update=button('Actualizar',load,'visit-refresh');
    header.append(el('h2','','Visitas a la web'),controls);
    const options=[7,30].map(n=>button(n+' días',()=>{period=n;render()},'visit-period'));
    controls.append(...options,update);
    panel.append(header,body);
    let period=7,days=[];
    const number=n=>n.toLocaleString('es-ES');
    const label=n=>number(n)+(n===1?' visita':' visitas');
    async function load(){
      update.disabled=true;
      body.replaceChildren(el('p','hint','Cargando visitas…'));
      try{
        await visitRequest;
        const {today,rows}=await api('GET',null,'/api/admin/visits');
        const byDay=new Map();
        for(const row of rows){
          if(!byDay.has(row.day))byDay.set(row.day,[]);
          byDay.get(row.day).push(row);
        }
        days=Array.from({length:30},(_,i)=>{
          const date=new Date(Date.parse(today)-(29-i)*86400000);
          const visitors=byDay.get(date.toISOString().slice(0,10))||[];
          return {date,visitors,count:visitors.reduce((n,r)=>n+r.visits,0)};
        });
        render();
      }catch{body.replaceChildren(el('p','hint','No se han podido cargar las visitas. Pulsa Actualizar para reintentar.'))}
      finally{update.disabled=false}
    }
    function render(){
      if(!days.length)return;
      options.forEach((b,i)=>b.setAttribute('aria-pressed',String(period===[7,30][i])));
      const visible=days.slice(-period),max=Math.max(1,...visible.map(d=>d.count));
      const totals=el('dl','visit-totals'),graph=el('div','visit-bars'),detail=el('div','visit-detail');
      for(const [title,count] of [['Hoy',days.at(-1).count],['Ayer',days.at(-2).count],['Últimos '+period+' días',visible.reduce((n,d)=>n+d.count,0)]]){
        const stat=el('div');
        stat.append(el('dt','',title),el('dd','',number(count)));totals.append(stat);
      }
      graph.setAttribute('role','group');graph.setAttribute('aria-label','Visitas diarias');
      detail.setAttribute('aria-live','polite');
      const buttons=[];
      function show(i){
        const {visitors,count}=visible[i];
        buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
        const list=el('ul'),title=el('strong','',buttons[i].getAttribute('aria-label'));
        for(const row of visitors){
          const item=el('li');
          item.append(row.name?identify(el('span','',row.name),row.name,row.id,row.avatar):el('span','','usuario no registrado'),el('b','',label(row.visits)));
          list.append(item);
        }
        detail.replaceChildren(title,list);
      }
      visible.forEach(({date,count},i)=>{
        const full=date.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
        const short=date.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',timeZone:'UTC'});
        const b=button('',()=>show(i),'visit-day'),bar=el('span','visit-fill');
        bar.style.setProperty('--level',count/max*100+'%');
        b.setAttribute('aria-label',full+' · '+label(count));
        b.onmouseenter=b.onfocus=()=>show(i);
        b.append(el('b','',number(count)),bar,el('span','visit-date',short));
        buttons.push(b);graph.append(b);
      });
      const scroll=el('div','visit-scroll');scroll.append(graph);
      body.replaceChildren(totals,scroll,detail,el('small','','Hora de Madrid · Una visita por sesión y día. La sesión se reinicia tras 30 minutos de inactividad.'));
      show(visible.length-1);
      scroll.scrollLeft=scroll.scrollWidth;
    }
    load();
    return panel;
  }
  function slidePanels(previous,results,direction,finish){
      const offset=sign=>'translateX(calc('+sign*100+'% + '+sign*16+'px))';
      const options={duration:320,fill:'both',easing:'cubic-bezier(.22,.75,.3,1)'};
      const exit=previous.animate([{transform:'none'},{transform:offset(-direction)}],options);
      const enter=results.animate([{transform:offset(direction)},{transform:'none'}],options);
      const stop=()=>{
        enter.onfinish=null;
        enter.cancel();exit.cancel();finish();
      };
      enter.onfinish=stop;
      return stop;
  }
  function tournamentStats(){
    const endpoint='/api/admin/tournaments?rounds=1';
    function outcome(score){
      const [a,b]=score.split('-').map(Number);
      return a>b?'won':a<b?'lost':'drawn';
    }
    const panel=el('div','tournament-stats'),form=el('form');
    const heading=el('h1','',username+' ');
    heading.prepend(avatar(username,profileInfo.id,profileInfo.avatar));
    heading.append(el('span','','Stats'));
    const drawer=el('div','event-drawer'),wrap=el('div');
    drawer.id='tournament-form';
    drawer.inert=true;
    wrap.append(form);drawer.append(wrap);
    const toggle=button('Nuevo torneo',()=>expand(drawer.inert),'create new-tournament');
    toggle.setAttribute('aria-controls',drawer.id);
    toggle.setAttribute('aria-expanded','false');
    function expand(open){
      toggle.setAttribute('aria-expanded',String(open));
      drawer.inert=!open;
      drawer.classList.toggle('expanded',open);
      if(!open)toggle.focus({preventScroll:true});
    }
    const list=el('div','tournament-history'),hint=el('p','hint','Cargando torneos…');
    const menu=el('div','board-toggle tournament-tabs');
    menu.setAttribute('role','group');
    menu.setAttribute('aria-label','Secciones de Stats');
    const tournaments=el('div'),stats=el('div','tournament-rates','Cargando estadísticas…');
    tournaments.id='my-tournaments';stats.id='tournament-report';
    const tools=el('div','event-deck-tools');
    const add=button('Crear mazo',()=>deckDialog(form.querySelector('.event-deck-select')),'list add-event-deck');
    const manage=button('Editar mazos',()=>deckDialog(form.querySelector('.event-deck-select'),true),'list edit-event-deck');
    add.disabled=manage.disabled=true;
    tools.append(toggle,add,manage);
    tournaments.append(tools,drawer,hint,list);
    const views=[tournaments,stats],stage=el('div','deck-stage tournament-stage');
    stage.append(...views);
    let currentView=0,stopSlide;
    for(const [index,title] of ['Mis torneos','Stats'].entries()){
      const tab=button(title,()=>{
        if(index===currentView)return;
        stopSlide?.();
        const previous=views[currentView],next=views[index],direction=index-currentView;
        menu.style.setProperty('--slide-from',currentView*100+'%');
        currentView=index;
        views.forEach((view,i)=>menu.children[i].setAttribute('aria-pressed',String(i===index)));
        next.hidden=false;
        if(!next.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){
          previous.hidden=true;return;
        }
        previous.inert=true;
        previous.classList.add('outgoing');
        stopSlide=slidePanels(previous,next,direction,()=>{
          previous.hidden=true;previous.inert=false;
          previous.classList.remove('outgoing');stopSlide=null;
        });
      },'board-choice');
      tab.setAttribute('aria-controls',views[index].id);
      tab.setAttribute('aria-pressed',String(index===0));
      views[index].hidden=index!==0;
      menu.append(tab);
    }
    panel.append(heading,menu,stage);
    app.append(panel);
    const events=new Map(),editors=new Map(),expanded=new Set();
    const library=new Map(),deckEndpoint='/api/admin/tournaments?decks=1';
    let ready=false;
    function rememberSavedId(name,id){
      const deck=library.get(tournamentDeckKey(name));
      if(deck&&id)deck.id=id;
    }
    function rememberDeck(deck){
      const key=tournamentDeckKey(deck.name);
      if(key&&!library.has(key))library.set(key,deck);
    }
    function fillDecks(select,key=select.value){
      const format=select.dataset.format;
      const sorted=[...library.values()].filter(d=>!format||d.format===format).sort((a,b)=>a.name.localeCompare(b.name,'es'));
      select.replaceChildren(new Option('Selecciona tu mazo',''));
      for(const row of sorted)select.append(new Option(row.name+' · '+(row.format?formatLabel(row.format):'Sin formato'),tournamentDeckKey(row.name)));
      const past=select.historical;
      if(past&&(!format||format===past.format)&&!sorted.some(d=>tournamentDeckKey(d.name)===tournamentDeckKey(past.deck))){
        select.append(new Option(past.deck+' · '+formatLabel(past.format)+' (histórico)',tournamentDeckKey(past.deck)));
      }
      if(format&&select.options.length===1)select.options[0].text='No tienes mazos de '+formatLabel(format);
      select.value=key;
      if(select.selectedIndex<0)select.selectedIndex=0;
      select.disabled=!ready;
      manage.disabled=!ready||!library.size;
    }
    function deckDialog(select,editing=false){
      const title=editing?'Editar mazos':'Crear mazo';
      const dialog=el('dialog','rival-dialog event-deck-dialog'),entry=el('form');
      dialog.setAttribute('aria-label',title);
      const nameLabel=el('label','','Nombre del mazo'),name=el('input');
      name.required=true;name.maxLength=120;name.placeholder='Ej. Rakdos Midrange';
      nameLabel.append(name);
      const formatLabelBox=el('label','','Formato del mazo'),deckFormat=el('select','event-deck-select');
      deckFormat.required=true;
      deckFormat.append(new Option('Selecciona el formato',''));
      for(const f of formats)deckFormat.append(new Option(formatLabel(f),f));
      deckFormat.value=select.dataset.format||'';
      formatLabelBox.append(deckFormat);
      const card=cardInput(),matches=el('div','card-suggestions'),preview=el('div','event-preview');
      card.setAttribute('aria-label','Miniatura del mazo');card.maxLength=200;
      const coverLabel=el('div','event-cover'),label=el('label','','Miniatura del mazo');
      const field=el('div','card-search');
      card.id='event-cover-search';label.htmlFor=card.id;
      field.append(preview,card,matches);coverLabel.append(label,field);
      let choice='',printing=null;
      function paint(){
        preview.replaceChildren();
        if(choice)preview.append(artButton(choice,printing,()=>{
          choosePrinting(choice,printing,value=>{
            printing=value;paint();
          },'Elige la ilustración del mazo.');
        }));
      }
      attachCardSearch(card,matches,value=>{
        card.value=value;updateArt();
      },true);
      card.addEventListener('input',updateArt);
      function updateArt(){
        const next=known.get(normalize(card.value))||'';
        if(next!==choice)printing=null;
        choice=next;paint();
      };
      const save=el('button','create',editing?'Guardar cambios':'Guardar mazo'),error=el('p','feedback');
      error.setAttribute('role','alert');
      const close=dialogClose(dialog,'Cancelar','list');
      entry.append(el('h2','',title));
      const sources=el('div','event-sources'),sourceSelect=el('select','event-deck-select');
      const status=el('small','hint'),upload=el('input'),paste=el('textarea');
      let attachment={},sourceFormat='',request=0,txtChanged=false;
      const unlink=button('Quitar lista',()=>resetList(null,true),'source');
      function resetList(deck,remove=false){
        request++;
        sourceSelect.hidden=paste.hidden=true;
        upload.value=paste.value='';
        txtChanged=false;
        attachment=remove?{cardList:null}:{};
        sourceFormat=deck?.sourceId?deck.format:'';
        status.textContent=deck?.sourceId?'Lista vinculada al perfil':deck?.hasList?'Lista TXT guardada':'';
        unlink.hidden=!deck?.hasList;
      }
      resetList();
      const profile=button('O selecciona un deck de tu perfil',async()=>{
        if(!sourceSelect.hidden){sourceSelect.hidden=true;return}
        const revision=++request;
        error.textContent='';
        try{
          const drafts=await api('GET',null,'/api/drafts');
          if(revision!==request)return;
          const choices=[...decks.filter(canEdit).map(d=>d.raw),...drafts];
          sourceSelect.replaceChildren(new Option(choices.length?'Selecciona una lista':'No tienes listas en tu perfil',''));
          for(const d of choices){
            const label=d.name+' · '+formatLabel(d.format)+(d.id.startsWith('draft-')?' · Borrador':'');
            sourceSelect.append(new Option(label,d.id));
          }
          sourceSelect.hidden=false;
          sourceSelect.focus();
          sourceSelect.onchange=async()=>{
            const id=sourceSelect.value;
            if(!id)return;
            const rev=++request;
            const draft=id.startsWith('draft-');
            save.disabled=true;
            try{
              const response=await api('GET',null,(draft?'/api/drafts?id=':'/api/community?id=')+encodeURIComponent(id));
              if(rev!==request)return;
              const g=draft?response:response[0];
              if(!g?.deck)throw Error('No se pudo cargar la lista.');
              if(!name.value.trim())name.value=g.name;
              deckFormat.value=sourceFormat=g.format;
              choice=card.value=g.cover||g.deck.main[0]?.name||g.deck.sideboard[0]?.name||'';
              printing=deckPrint(g.deck,choice)||null;
              paint();
              txtChanged=false;attachment={sourceId:id};
              paste.hidden=true;paste.value=upload.value='';
              status.textContent='Vinculado a '+g.name+' · '+formatLabel(g.format);
              unlink.hidden=false;sourceSelect.hidden=true;
              error.textContent='';
            }catch(err){error.textContent=err.message}
            finally{save.disabled=false}
          };
        }catch(err){error.textContent=err.message}
      },'source');
      sourceSelect.setAttribute('aria-label','Listas de tu perfil');
      upload.type='file';upload.accept='.txt,text/plain';upload.hidden=true;
      const fromFile=button('Importar TXT',()=>upload.click(),'source');
      const fromText=button('Pegar lista',()=>{paste.hidden=false;paste.focus()},'source');
      paste.placeholder='Deck\n4 Lightning Bolt\n…\n\nSideboard\n2 Pyroblast';
      paste.setAttribute('aria-label','Lista en texto');paste.rows=5;paste.maxLength=60000;
      upload.onchange=async()=>{
        const file=upload.files[0];if(!file)return;
        if(file.size>60000){error.textContent='El TXT no puede superar los 60 KB.';return}
        const rev=++request;
        try{
          const text=await file.text();
          if(rev!==request)return;
          paste.hidden=false;paste.value=text;paste.oninput();
        }catch{error.textContent='No se pudo leer el TXT.'}
      };
      paste.oninput=()=>{
        request++;sourceSelect.hidden=true;
        txtChanged=true;attachment={};sourceFormat='';unlink.hidden=false;error.textContent='';
        status.textContent='Lista TXT';
      };
      sources.append(profile,sourceSelect,fromFile,fromText,upload,paste,status,unlink);
      const picker=el('select','event-deck-select');
      if(editing){
        const label=el('label','','Mazo que quieres editar');
        fillDecks(picker,select.value||library.keys().next().value);
        picker.options[0].disabled=true;
        label.append(picker);entry.append(label);
        picker.onchange=()=>{
          const deck=library.get(picker.value);
          name.value=deck.name;
          resetList(deck);
          deckFormat.value=deck.format||'';
          choice=card.value=deck.cover||'';
          printing=deck.coverPrint||null;
          error.textContent='';paint();
        };
        picker.onchange();
      }
      const actions=el('div','event-dialog-actions');
      actions.append(save,close);
      entry.append(nameLabel,sources,formatLabelBox,coverLabel,error,actions);
      if(editing){
        const remove=button('Borrar mazo',async()=>{
          const old=library.get(picker.value);
          if(save.disabled||!old||!confirm('¿Borrar «'+old.name+'» de tus mazos? Se conservarán los torneos y sus resultados.'))return;
          save.disabled=close.disabled=picker.disabled=true;
          try{
            await api('DELETE',{id:old.id,original:old.name,name:old.name},deckEndpoint);
            library.delete(picker.value);
            for(const row of events.values())if(!row.removed&&tournamentDeckKey(row.deck)===picker.value){
              row.removed=true;row.revision++;
            }
            for(const input of panel.querySelectorAll('.event-deck-select'))fillDecks(input);
            showWinrates();dialog.close();hint.textContent='Mazo eliminado.';
          }catch(err){error.textContent=err.message;save.disabled=close.disabled=picker.disabled=false}
        },'remove-event-deck');
        entry.append(remove);
      }
      dialog.append(entry);document.body.append(dialog);
      dialog.onclose=()=>dialog.remove();
      dialog.oncancel=e=>{if(save.disabled)e.preventDefault()};
      openDialog(dialog);
      entry.onsubmit=async e=>{
        e.preventDefault();
        if(save.disabled)return;
        const key=tournamentDeckKey(name.value);
        if(!key){error.textContent='Escribe un nombre para tu mazo.';return}
        if(library.has(key)&&key!==picker.value){error.textContent='Ya tienes un mazo con ese nombre.';return}
        if(card.value.trim()&&!choice){error.textContent='Selecciona una carta de la lista.';return}
        if(txtChanged&&!paste.value.trim()){
          error.textContent='Pega una lista o pulsa Quitar lista para continuar.';return;
        }
        const old=library.get(picker.value);
        const data={name:name.value.trim(),format:deckFormat.value,cover:choice,coverPrint:printing};
        if(sourceFormat&&sourceFormat!==deckFormat.value){
          error.textContent='El formato debe coincidir con la lista vinculada. Puedes quitar la lista para cambiarlo.';return;
        }
        if(editing)Object.assign(data,{original:old.name,id:old.id});
        save.disabled=close.disabled=picker.disabled=true;
        try{
          if(!paste.hidden&&paste.value.trim()){
            const raw=paste.value.trim();
            const text=/^(sideboard|banquillo):?\s*$/im.test(raw)?raw:raw.replace(/\r?\n[ \t]*\r?\n(?=\s*\d)/,'\nSideboard\n');
            const list=parseDeckText(text);
            if(!list.main.length||total(list.main)>250||total(list.sideboard)>15)throw Error('Revisa el mazo principal y el banquillo (máximo 15).');
            sources.inert=true;
            await resolveCards(list,t=>error.textContent=t);
            data.cardList=list;
          }else Object.assign(data,attachment);
          const saved=await api(editing?'PUT':'POST',data,deckEndpoint);
          const next=tournamentDeckKey(saved.name);
          if(editing){
            library.delete(picker.value);
            for(const row of events.values()){
              if(row.removed||tournamentDeckKey(row.deck)!==picker.value)continue;
              row.deck=saved.name;row.revision++;
              if(row.cover===old.cover&&JSON.stringify(row.coverPrint)===JSON.stringify(old.coverPrint)){
                row.cover=saved.cover;row.coverPrint=saved.coverPrint;
              }
            }
          }
          rememberDeck(saved);
          for(const input of panel.querySelectorAll('.event-deck-select')){
            fillDecks(input,input===select&&!editing||editing&&input.value===picker.value?next:input.value);
          }
          if(editing)display([]);else showWinrates();
          dialog.close();select.focus();
        }catch(err){sources.inert=false;error.textContent=err.message;save.disabled=close.disabled=picker.disabled=false}
      };
    }
    setupForm(form,null);
    function artButton(name,printing,select){
      const art=button('',e=>{e.preventDefault();e.stopPropagation();select()},'choose-print');
      art.title='Elegir edición de '+name;
      art.setAttribute('aria-label',art.title);
      art.append(thumbnail(name,true,printing));
      return art;
    }
    function setupForm(form,editing){
      function field(title,type){
        const label=el('label','',title),input=el('input');
        input.type=type;input.required=true;
        label.append(input);form.append(label);return input;
      }
      const name=field('Nombre del torneo','text'),place=field('Lugar','text'),date=field('Fecha','date'),rounds=field('Rondas','number');
      place.required=false;place.maxLength=120;place.placeholder='Ciudad o tienda';
      const timing=el('div','event-timing');
      timing.append(date.parentElement,rounds.parentElement);form.append(timing);
      const deckBox=el('div','event-deck'),deckLabel=el('label','','Tu mazo'),deck=el('select','event-deck-select');
      deck.required=true;deckLabel.append(deck);
      deckBox.append(deckLabel);form.insertBefore(deckBox,timing);
      deck.historical=editing;

      name.maxLength=120;name.placeholder='Ej FNM Viernes';
      rounds.min=1;rounds.max=99;rounds.step=1;rounds.inputMode='numeric';
      const submit=el('button','create',editing?'Guardar cambios':'Guardar torneo'),message=el('p','hint');
      message.setAttribute('role','status');
      let format='';
      const choices=el('div','deck-formats');
      choices.setAttribute('role','group');choices.setAttribute('aria-label','Formato');
      const options=formats.map(f=>{
        const option=button(formatLabel(f),()=>selectFormat(format===f?'':f),'deck-format');
        option.value=f;choices.append(option);return option;
      });
      function selectFormat(value){
        format=value;
        deck.dataset.format=value;
        fillDecks(deck,deck.options.length?deck.value:tournamentDeckKey(editing?.deck));
        for(const option of options)option.setAttribute('aria-pressed',String(option.value===format));
      }
      selectFormat(editing?.format||'');
      const cancel=button('Cancelar',()=>{editors.delete(editing.id);form.remove()},'list');
      const actions=el('div','actions');
      actions.append(submit);
      if(editing){
        actions.append(cancel);
        rounds.min=Math.max(1,editing.results?.length||editing.played);
        name.value=editing.name;place.value=editing.place;date.value=editing.date;
        rounds.value=editing.rounds;
      }
      form.append(choices,actions,message);
      form.onsubmit=async e=>{
        e.preventDefault();
        if(submit.disabled)return;
        if(!format){message.textContent='Selecciona el formato del torneo.';options[0].focus();return}
        const selectedDeck=library.get(deck.value)||(editing?.removed&&deck.value===tournamentDeckKey(editing.deck)?{name:editing.deck}:null);
        if(!selectedDeck){message.textContent='Selecciona o crea un mazo.';return}
        const data={format,name:name.value.trim(),date:date.value,rounds:rounds.valueAsNumber,deck:selectedDeck.name,place:place.value.trim()};
        if(editing)Object.assign(data,{id:editing.id,revision:editing.revision});
        submit.disabled=true;cancel.disabled=true;message.textContent='Guardando…';
        try{
          const saved=await api(editing?'PUT':'POST',data,endpoint);
          if(editing){
            rememberSavedId(editing.deck,saved.savedDeckId);
            editors.delete(editing.id);
          }
          else{form.reset();selectFormat('');expand(false)}
          display([saved]);hint.textContent='Torneo guardado.';message.textContent='';
        }catch(err){message.textContent=err.message}
        finally{submit.disabled=false;cancel.disabled=false}
      };
    }
    function edit(row,item){
      if(!editors.has(row.id)){
        const editor=el('form','event-editor');
        editor.setAttribute('aria-label','Modificar '+row.name);
        setupForm(editor,row);editors.set(row.id,editor);item.append(editor);
      }
      editors.get(row.id).querySelector('input').focus();
    }
    let deckFormat='';
    function showWinrates(){
      const rates=tournamentWinrates(events.values());
      stats.replaceChildren(el('h2','','Winrate por formato'));
      if(!rates.length)stats.append(el('p','hint','Registra partidas en un torneo con formato para ver tu winrate.'));
      for(const rate of rates)appendRate(rate);
      stats.append(el('h2','','Winrate por mazo'));
      const toolbar=el('div','deck-toolbar'),filters=el('div','filters rate-formats');
      filters.setAttribute('role','group');
      filters.setAttribute('aria-label','Formato del mazo');
      const report=el('div','deck-rates');
      report.setAttribute('aria-live','polite');
      toolbar.append(filters);stats.append(toolbar,report);
      for(const format of ['',...formats]){
        const tab=button(format?formatLabel(format):'Todos los formatos',()=>{
          if(deckFormat===format)return;
          const previous=filters.querySelector('[aria-pressed=true]');
          animateFormat(previous,tab);
          previous.setAttribute('aria-pressed','false');
          tab.setAttribute('aria-pressed','true');
          deckFormat=format;
          showDeckRates();
        },'rate-tab');
        tab.setAttribute('aria-pressed',String(format===deckFormat));
        filters.append(tab);
      }
      showDeckRates();
      function showDeckRates(){
        const history=new Map(library);
        for(const row of events.values())if(row.removed&&!history.has(tournamentDeckKey(row.deck)))
          history.set(tournamentDeckKey(row.deck),{name:row.deck,cover:row.cover,coverPrint:row.coverPrint});
        const rows=tournamentWinrates(events.values(),history,deckFormat);
        report.replaceChildren();
        if(!rows.length)report.append(el('p','hint',deckFormat?
          'Todavía no has registrado torneos de '+formatLabel(deckFormat)+'.':'Crea tu primer mazo en Mis torneos.'));
        for(const row of rows)appendRate(row,report);
      }
      function appendRate({format,deck,wins,losses,rate},target=stats){
        const line=el('div','format-rate'),total=wins+losses;
        const title=el('strong','',deck?deck.name:formatLabel(format));
        if(deck?.cover)title.prepend(thumbnail(deck.cover,false,deck.coverPrint));
        if(!total){
          line.append(title,el('small','','Sin partidas'));
          target.append(line);return;
        }
        const track=el('div','rate-track'),fill=el('div');
        line.dataset.result=wins===losses?'even':wins>losses?'positive':'negative';
        fill.style.width=rate+'%';
        track.setAttribute('aria-hidden','true');
        track.append(fill);
        line.append(title,el('b','',formatPct(rate)),
          track,el('small','',wins+' de '+total+(total===1?' partida ganada':' partidas ganadas')));
        target.append(line);
      }
    }
    async function viewEventList(row){
      const dialog=el('dialog','rival-dialog played-list'),body=el('div','plans','Cargando lista…');
      dialog.append(dialogClose(dialog,'Cerrar'),el('h2','',row.deck),el('p','hint',row.name),body);
      document.body.append(dialog);dialog.onclose=()=>{hideCard();dialog.remove()};openDialog(dialog);
      try{
        const {cardList}=await api('GET',null,endpoint+'&id='+row.id);
        if(!dialog.open)return;
        if(!cardList)throw Error('La lista ya no está disponible.');
        body.replaceChildren(cardPanel(cardList.main,'Mainboard','main'),cardPanel(cardList.sideboard,'Sideboard','side'));
      }catch(err){body.textContent=err.message}
    }
    function display(rows){
      for(const row of rows)events.set(row.id,row);
      showWinrates();
      list.replaceChildren();
      hint.textContent=events.size?'':'Todavía no has guardado ningún torneo.';
      for(const row of [...events.values()].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)){
        const item=el('div'),day=el('time','',row.date.split('-').reverse().join('/'));
        day.dateTime=row.date;
        const hasRounds=!!row.results?.length;
        const entry=el('div','event-entry'),info=el('div','event-info'),buttons=el('div','event-buttons');
        const text=el('div','event-text');
        item.append(buttons,entry);
        entry.append(info);
        if(row.cover){
          const image=fullCard(row.cover,row.coverPrint);
          image.classList.add('thumb');image.loading='lazy';info.append(image);
        }
        const details=el('div','event-details');
        details.append(el('b','',row.deck||'Mazo sin indicar'));
        if(row.hasList){
          const view=button('Ver lista',e=>{e.stopPropagation();viewEventList(row)},'event-list-link');
          details.append(view);
        }
        details.append(day);
        const title=el('strong','',row.name);
        if(hasRounds)title.append(el('span','round-chevron'));
        info.append(text);text.append(title);
        if(row.played&&row.record){
          const {wins,losses,draws}=row.record;
          const record=el('div','event-record');
          const labels=[];
          for(const [count,style,label] of [[wins,'won','victorias'],[losses,'lost','derrotas'],[draws,'drawn','empates']]){
            if(!count)continue;
            const stat=el('b',style,String(count));
            stat.title=label;
            record.append(stat);
            labels.push(count+' '+label);
          }
          record.setAttribute('role','img');
          record.setAttribute('aria-label',labels.join(', '));
          record.title='Victorias · Derrotas · Empates';
          text.append(record);
        }
        if(row.place)details.append(el('small','',row.place));
        details.append(el('small','event-progress',row.played+'/'+row.rounds+' rondas'));
        if(row.format)details.append(el('small','',formatLabel(row.format)));
        text.append(details);
        if(hasRounds){
          title.setAttribute('role','button');
          title.tabIndex=0;
          title.setAttribute('aria-expanded',String(expanded.has(row.id)));
          title.onkeydown=e=>{
            if(e.key==='Enter'||e.key===' '){e.preventDefault();info.click()}
          };
          const drawer=el('div','rounds-drawer');
          drawer.hidden=!expanded.has(row.id);
          let slide;
          info.onclick=e=>{
            e.preventDefault();
            const open=!expanded.has(row.id);
            if(open)expanded.add(row.id);else expanded.delete(row.id);
            const from=!drawer.hidden?drawer.getBoundingClientRect().height:0;
            slide?.cancel();
            drawer.inert=!open;
            title.setAttribute('aria-expanded',String(open));
            function finish(){
              drawer.hidden=!open;
              slide=null;
            }
            if(!drawer.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}
            drawer.hidden=false;
            const to=open?drawer.scrollHeight:0;
            slide=drawer.animate([{height:from+'px'},{height:to+'px'}],{duration:260,easing:'ease-in-out'});
            slide.onfinish=finish;
          };
          const log=el('ol','event-rounds');
          log.setAttribute('aria-label','Rondas de '+row.name);
          row.results.forEach((result,i)=>{
            if(!result)return;
            const {score,opponent}=result;
            const line=el('li',outcome(score));
            const change=button('Editar',()=>openRounds(row,i),'edit-score');
            change.setAttribute('aria-label','Editar ronda '+(i+1));
            line.append(el('small','','R'+(i+1)),el('b','',score),el('div','',opponent),change);
            log.append(line);
          });
          drawer.append(log);item.append(drawer);
        }

        buttons.append(button('Modificar',()=>edit(row,item),'list'),button('Borrar',()=>remove(row),'admin-delete'));
        if(row.played<row.rounds)item.append(button(row.played?'Continuar':'Empezar',()=>openRounds(row),'create event-start'));
        if(editors.has(row.id))item.append(editors.get(row.id));
        list.append(item);
      }
    }
    function remove(row){
      if(!confirm('¿Borrar «'+row.name+'» y todas sus rondas? Esta acción es irreversible.'))return;
      api('DELETE',{id:row.id,revision:row.revision,confirmName:row.name},endpoint).then(result=>{
        rememberSavedId(row.deck,result.savedDeckId);
        editors.delete(row.id);expanded.delete(row.id);
        events.delete(row.id);display([]);
      }).catch(err=>{hint.textContent=err.message});
    }
    function openRounds(row,start){
      const dialog=el('dialog','rival-dialog round-dialog'),body=el('div','','Cargando…');
      dialog.setAttribute('aria-label',row.name);
      dialog.append(dialogClose(dialog,'Cerrar'),el('h2','',row.name),body);
      document.body.append(dialog);dialog.onclose=()=>dialog.remove();openDialog(dialog);
      api('GET',null,endpoint+'&id='+row.id).then(data=>{
        row=data;
        dialog.querySelector('h2').textContent=row.name;
        const drafts=Array.from({length:row.rounds},(_,i)=>({...row.results[i]}));
        const entry=el('form'),opponent=el('input'),error=el('p','feedback');
        const scoreLabel=el('div','','Resultado'),deckLabel=el('label','','Mazo rival');
        const heading=el('h3'),options=el('div','score-options');
        options.setAttribute('role','group');options.setAttribute('aria-label','Resultado');
        const menu=el('div','round-menu'),save=el('button','create','Guardar cambios');
        let index=0;
        menu.setAttribute('role','group');menu.setAttribute('aria-label','Rondas del torneo');
        error.setAttribute('role','status');
        opponent.maxLength=120;opponent.placeholder='Ej. Dimir Midrange';
        const changed=i=>(drafts[i].score||'')!==(row.results[i]?.score||'')||
          (drafts[i].opponent||'').trim()!==(row.results[i]?.opponent||'');
        const tabs=drafts.map((_,i)=>{
          const tab=button('',()=>selectRound(i),'round-tab');
          menu.append(tab);return tab;
        });
        function paintTab(i){
          const tab=tabs[i],value=drafts[i].score;
          tab.setAttribute('aria-pressed',String(i===index));
          tab.setAttribute('aria-label','Ronda '+(i+1)+', '+(value||'pendiente')+(changed(i)?', sin guardar':''));
          tab.classList.toggle('dirty',changed(i));
          tab.replaceChildren(el('small','','R'+(i+1)),el('b',value?outcome(value):'',value||'—'));
        }
        function paintScore(){
          const value=drafts[index].score;
          for(const item of options.children)item.setAttribute('aria-pressed',String(item.value===value));
          paintTab(index);
        }
        function selectRound(i){
          index=i;
          error.textContent='';
          heading.textContent='Ronda '+(i+1)+' de '+row.rounds;
          opponent.value=drafts[i].opponent||'';
          tabs.forEach((tab,j)=>tab.setAttribute('aria-pressed',String(j===i)));
          paintScore();
          const tab=tabs[i];
          if(tab.offsetTop<menu.scrollTop||tab.offsetTop+tab.offsetHeight>menu.scrollTop+menu.clientHeight)
            menu.scrollTop=tab.offsetTop;
        }
        opponent.oninput=()=>{drafts[index].opponent=opponent.value;paintTab(index);error.textContent=''};
        for(const value of ['2-0','2-1','1-0','1-1','0-0','0-1','0-2','1-2']){
          const option=button(value,()=>{
            drafts[index].score=value;paintScore();error.textContent='';
          },outcome(value));
          option.value=value;options.append(option);
        }
        scoreLabel.append(options);deckLabel.append(opponent);
        entry.append(heading,scoreLabel,deckLabel,menu,error,save);
        body.replaceChildren(el('p','hint',row.deck||'Mazo sin indicar'),entry);
        tabs.forEach((_,i)=>paintTab(i));
        const first=drafts.findIndex(d=>!d.score);
        selectRound(start!=null&&start<row.rounds?start:Math.max(0,first));
        entry.onsubmit=async e=>{
          e.preventDefault();
          if(save.disabled)return;
          const edits=[];
          for(const [i,draft] of drafts.entries()){
            if(!changed(i))continue;
            if(!draft.score||!draft.opponent?.trim()){
              selectRound(i);
              error.textContent='Completa el resultado y el mazo rival de la ronda '+(i+1)+'.';
              if(!draft.score)options.firstElementChild.focus();else opponent.focus();
              return;
            }
            edits.push({round:i+1,score:draft.score,opponent:draft.opponent.trim()});
          }
          if(!edits.length){
            if(row.played===row.rounds)dialog.close();
            else error.textContent='No hay cambios para guardar.';
            return;
          }
          save.disabled=true;entry.inert=true;
          try{
            row=await api('PUT',{id:row.id,revision:row.revision,edits},endpoint);
            display([row]);
            if(!dialog.open)return;
            if(row.played===row.rounds){dialog.close();return}
            const next=drafts.findIndex((_,i)=>i>index&&!row.results[i]);
            tabs.forEach((_,i)=>paintTab(i));
            selectRound(next<0?drafts.findIndex((_,i)=>!row.results[i]):next);
            error.textContent='Cambios guardados.';
            dialog.scrollTop=0;
          }catch(err){error.textContent=err.message}
          finally{save.disabled=false;entry.inert=false}
        };
      }).catch(()=>{body.textContent='No se pudieron cargar las rondas.'});
    }
    Promise.all([api('GET',null,endpoint),api('GET',null,deckEndpoint)]).then(([rows,decks])=>{
      for(const deck of decks)rememberDeck(deck);
      const historyFormats=new Map();
      for(const row of rows)if(!row.removed){
        rememberDeck({name:row.deck,cover:row.cover,coverPrint:row.coverPrint});
        const key=tournamentDeckKey(row.deck);
        if(!historyFormats.has(key))historyFormats.set(key,new Set());
        historyFormats.get(key).add(row.format);
      }
      for(const [key,deck] of library){
        const used=historyFormats.get(key);
        if(!deck.format&&used?.size===1)deck.format=[...used][0];
      }
      ready=true;
      add.disabled=false;
      fillDecks(form.querySelector('.event-deck-select'));
      display(rows);
    })
      .catch(()=>{hint.textContent=stats.textContent='No se pudo cargar el historial.'});
  }
  let stopPresence;
  function adminDirectory(){
    const panel=el('section','admin-directory'),search=el('input'),list=el('div'),status=el('p','hint','Cargando usuarios…');
    search.type='search';search.placeholder='Buscar usuario o Sideboard';
    search.setAttribute('aria-label',search.placeholder);
    status.setAttribute('role','status');
    panel.append(search,status,list);app.append(panel);
    let users=[],online=new Set(),pending=false;
    const dots=new Map(),meters=new Map(),recent=new Map();
    function updateMinutes(){
      let max=1;
      for(const user of users){
        user.minutes=Math.max(user.minutes||0,recent.get(user.id)||0);
        max=Math.max(max,user.minutes);
      }
      for(const user of users){
        const meter=meters.get(user.id);
        if(!meter)continue;
        meter.fill.style.width=(100*user.minutes/max)+'%';
        meter.label.textContent=user.minutes.toLocaleString('es-ES')+' min';
      }
    }
    async function refreshPresence(){
      if(document.hidden||pending||!panel.isConnected)return;
      pending=true;
      try{
        const rows=await api('GET',null,'/api/admin/online');
        online=new Set(rows.map(r=>r.id));
        for(const row of rows)recent.set(row.id,row.minutes);
        updateMinutes();
      }
      catch{online.clear()}
      finally{pending=false}
      for(const [id,dot] of dots)dot.hidden=!online.has(id);
    }
    const timer=setInterval(refreshPresence,60000);
    document.addEventListener?.('visibilitychange',refreshPresence);
    stopPresence=()=>{
      clearInterval(timer);
      document.removeEventListener?.('visibilitychange',refreshPresence);
      stopPresence=null;
    };
    refreshPresence();
    function render(){
      dots.clear();meters.clear();
      const query=search.value.trim().toLowerCase();
      list.replaceChildren();
      for(const user of users){
        const byName=user.name.toLowerCase().includes(query);
        const guides=user.guides.filter(g=>byName||g.name.toLowerCase().includes(query));
        if(!byName&&!guides.length)continue;
        const row=el('details','admin-user'),title=el('summary');
        const name=identify(el('strong','',user.name),user.name,user.id,user.avatar);
        const dot=el('span','online-dot');
        dot.title='En línea · Actividad en los últimos 5 minutos';
        dot.setAttribute('role','img');
        dot.setAttribute('aria-label',dot.title);
        dot.hidden=!online.has(user.id);
        dots.set(user.id,dot);
        name.append(dot);
        const meter=el('span','active-minutes'),track=el('span','minute-track'),fill=el('span'),label=el('span');
        meter.title='Tiempo activo aproximado · Barra relativa al usuario con más minutos';
        track.setAttribute('aria-hidden','true');
        track.append(fill);meter.append(track,label);
        meters.set(user.id,{fill,label});
        title.append(name,meter,el('span','',user.guides.length+' Sideboard'+(user.guides.length===1?'':'s')));
        row.append(title);
        row.open=!!query;
        for(const guide of guides){
          const line=el('div','admin-guide'),open=link(guide.id,'',guide.name);
          open.append(el('small','',formatLabel(guide.format)));
          const remove=button('Borrar',()=>confirmRemoval(user,guide),'admin-delete');
          remove.setAttribute('aria-label','Borrar Sideboard '+guide.name);
          line.append(open,remove);row.append(line);
        }
        if(!guides.length)row.append(el('p','hint','Sin Sideboards.'));
        if(!user.self)row.append(button('Borrar usuario',()=>confirmRemoval(user),'admin-delete'));
        list.append(row);
      }
      updateMinutes();
      status.textContent=list.childElementCount?'':'No hay coincidencias.';
    }
    function confirmRemoval(user,guide){
      const dialog=el('dialog','rival-dialog admin-confirm'),form=el('form');
      const heading=guide?'Borrar Sideboard':'Borrar usuario';
      dialog.setAttribute('aria-label',heading);
      form.append(el('h2','',heading),el('p','hint',guide?
        '¿Borrar «'+guide.name+'» de '+user.name+'? La cuenta y sus demás Sideboards se conservarán.':
        'Se eliminarán la cuenta de '+user.name+', todos sus Sideboards ('+user.guides.length+'), sus valoraciones y sus seguimientos.'),
        el('p','hint','Esta acción es irreversible.'));
      const actions=el('div','actions'),cancel=dialogClose(dialog,'Cancelar'),submit=el('button','admin-delete',heading);
      const error=el('p','feedback');
      error.setAttribute('role','alert');
      const expected=guide?guide.name:user.name;
      const label=el('label','','Escribe «'+expected+'» para confirmar');
      const input=el('input');
      input.autocomplete='off';input.required=true;input.spellcheck=false;
      input.setAttribute('autocapitalize','none');
      submit.disabled=true;
      input.oninput=()=>{submit.disabled=input.value!==expected};
      label.append(input);form.append(label);
      actions.append(cancel,submit);form.append(error,actions);dialog.append(form);
      form.onsubmit=async e=>{
        e.preventDefault();
        if(submit.disabled||input.value!==expected)return;
        submit.disabled=cancel.disabled=true;
        input.disabled=true;
        try{
          if(guide)await api('DELETE',{userId:user.id,guideId:guide.id,confirmName:input.value},'/api/admin/guides');
          else await api('DELETE',{userId:user.id,confirmName:input.value},'/api/admin/users');
        }catch(err){
          error.textContent=err.message;submit.disabled=cancel.disabled=false;
          input.disabled=false;
          return;
        }
        dialog.close();
        location.reload();
      };
      dialog.oncancel=e=>{if(cancel.disabled)e.preventDefault()};
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);openDialog(dialog);input.focus();
    }
    search.oninput=render;
    api('GET',null,'/api/admin/users').then(data=>{users=data.sort((a,b)=>b.guides.length-a.guides.length||a.name.localeCompare(b.name,'es',{sensitivity:'base'}));render()}).catch(err=>{status.textContent=err.message});
  }
  // Most recently edited first, so ties resolve the same way on login and in the profile.
  const ownLists=()=>decks.filter(d=>d.mine).sort((a,b)=>last(b)-last(a));
  function personalStats(lists){
    const favorite=favoriteFormat(lists);
    const stats=el('dl','profile-stats');
    const sinceDate=profileInfo.created??lists.reduce((first,{raw})=>{
      const date=raw.publishedAt;
      return Number.isFinite(date)&&date>0&&(!first||date<first)?date:first;
    },null);
    const since=sinceDate?new Date(sinceDate).toLocaleDateString('es-ES',{
      day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'
    })+(profileInfo.created?'':' (aprox.)'):'No disponible';
    for(const [label,value] of [
      ['Listas creadas',account?'—':String(lists.length)],
      ['Formato favorito',account?'—':formatLabel(favorite)||'Sin definir'],
      ['Email',profileInfo.email||'Sin configurar'],
      ['Usuario desde',since]
    ]){
      const stat=el('div'),term=el('dt');
      let control;
      if(label==='Listas creadas')control=link('mis-guias','stat-action',label);
      if(label==='Formato favorito'&&!account&&favorite){
        control=link('formato/'+favorite.toLowerCase(),'stat-action',label);
      }
      if(control)term.append(control);else term.textContent=label;
      stat.append(term,el('dd','',value));stats.append(stat);
    }
    return stats;
  }
  function betaUnavailable(){
    const dialog=el('dialog','decklist-dialog');
    dialog.setAttribute('aria-label','Opción no disponible');
    dialog.append(el('p','','Esta opción no está disponible en la fase beta. dispondremos de esta opción en el futuro, gracias por tu paciencia'),
      dialogClose(dialog,'Entendido','create'));
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);openDialog(dialog);
  }
  function accountSettings(password=false){
    const section=el('section','account-settings');
    section.append(el('h2','',password?'Cambiar contraseña':'Mis datos'));
    if(password&&platform){
      section.append(el('p','hint','Tu contraseña se gestiona desde la cuenta de ChatGPT con la que iniciaste sesión.'));
      return section;
    }
    const form=el('form',password?'password-settings':'name-settings');
    const inputs=el('div','settings-fields'),fields={};
    const schema=password?[
      ['currentPassword','Contraseña actual','current-password'],
      ['newPassword','Nueva contraseña','new-password'],
      ['confirmation','Repite la nueva contraseña','new-password']
    ]:[['firstname','Nombre','given-name'],['lastname','Apellidos','family-name']];
    for(const [key,text,autocomplete] of schema){
      const label=el('label','',text),input=el('input');
      input.type=password?'password':'text';input.name=key;input.autocomplete=autocomplete;
      input.required=password;input.maxLength=password?256:100;
      if(password&&key!=='currentPassword')input.minLength=12;
      fields[key]=input;
      label.append(input);inputs.append(label);
    }
    const status=el('p','profile-message'),actions=el('div','settings-actions');
    status.setAttribute('role','status');
    const save=el('button','create','Guardar');
    save.type='submit';actions.append(save);
    let syncNames;
    if(!password){
      const savedNames=el('dl','saved-names');
      form.append(savedNames);
      const modify=button('Modificar',()=>{
        status.textContent='';setEditing(true);fields.firstname.focus();
      },'list');
      const cancel=button('Cancelar',()=>{status.textContent='';restoreNames()},'list');
      actions.append(modify,cancel);
      function setEditing(editing){
        inputs.hidden=!editing;savedNames.hidden=editing;
        for(const input of Object.values(fields))input.disabled=!editing;
        save.hidden=!editing;modify.hidden=editing;
        cancel.hidden=!editing||!(profileInfo.firstname||profileInfo.lastname);
      }
      function restoreNames(){
        savedNames.replaceChildren();
        for(const [key,label] of schema){
          fields[key].value=profileInfo[key]||'';
          if(profileInfo[key])savedNames.append(el('dt','',label),el('dd','',profileInfo[key]));
        }
        setEditing(!(profileInfo.firstname||profileInfo.lastname));
      }
      restoreNames();
      syncNames=restoreNames;
    }
    form.oninput=()=>{status.textContent=''};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(save.hidden||form.inert)return;
      const values=Object.fromEntries(schema.map(([key])=>[key,fields[key].value]));
      status.className='profile-message error';
      if(password&&values.newPassword!==values.confirmation){
        status.textContent='Las contraseñas nuevas no coinciden.';fields.confirmation.focus();return;
      }
      form.inert=true;status.textContent='';
      try{
        const data=await api('POST',values,password?'/api/profile/password':'/api/profile/decklist');
        if(password)form.reset();
        else{
          Object.assign(profileInfo,{firstname:data.firstname,lastname:data.lastname});
          syncNames();
        }
        status.className='profile-message';
        status.textContent=password?'Contraseña actualizada.':'Datos para Decklist.org guardados.';
      }catch(err){status.textContent=err.message}
      finally{form.inert=false}
    };
    actions.append(status);
    form.append(inputs,actions);
    section.append(el('p','hint',password?
      'Usa de 12 a 256 caracteres. Al guardar, se cerrarán las sesiones de los demás dispositivos.':
      'Estos datos son opcionales y privados. Solo se usarán para rellenar el formulario al exportar a Decklist.org.'),form);
    return section;
  }
  function posterDescription(tag){
    const copy=el(tag,'','Descárgala directamente en PDF interactivo para tu móvil o para imprimir.');
    copy.append(el('br'),el('span','poster-divider','Crea sides en conjunto'),' con amigos o comparte los tuyos con la comunidad.');
    return copy;
  }
  function renderProfile(message){
    const banner=el('div','profile-banner'),image=el('img'),identity=el('div'),title=el('h1','',username);
    image.alt='';image.decoding='async';
    const photo=button('',photoEditor,'profile-photo');
    photo.setAttribute('aria-label','Cambiar foto de perfil');
    photo.append(avatar(username,profileInfo.id,profileInfo.avatar),el('span','','Editar foto'));
    title.prepend(photo);
    identity.append(el('span','badge',profileInfo.admin?'Administrador':'Mi perfil'),title);
    banner.append(image,identity);
    const lists=ownLists();
    app.append(banner);
    if(profileInfo.admin){
      const summary=el('dl','profile-stats');
      for(const [label,count] of [['Usuarios registrados',profileInfo.admin.users],['Sideboards de usuarios',profileInfo.admin.guides]]){
        const stat=el('div');
        stat.append(el('dt','',label),el('dd','',String(count)));summary.append(stat);
      }
      app.append(el('h2','','Administración'),summary);
      app.append(visitChart());
      adminDirectory();
    }else app.append(personalStats(lists));
    if(account)app.append(el('p','hint',account));
    else app.append(recentLists(lists));
    if(profileInfo.admin)app.append(feedbackInbox(),bannerEditor());
    else app.append(link('conversaciones','list my-threads','Mis conversaciones de feedback'));
    const settings=el('div','profile-settings');
    settings.append(accountSettings(),accountSettings(true));
    app.append(settings);

    function showArt(img,choice){
      img.onerror=()=>{img.onerror=null;img.src='art/45.webp'};
      img.src=choice?details(choice)[1]:'art/45.webp';
    }
    showArt(image,profileInfo.cover);
    const edit=button('',editCover,'edit-profile-cover');
    edit.title='Cambiar carta de cabecera';
    edit.setAttribute('aria-label',edit.title);
    edit.setAttribute('aria-haspopup','dialog');
    banner.append(edit);
    function editCover(){
      message.textContent='';
      const dialog=el('dialog','rival-dialog profile-cover-dialog'),form=el('form');
      dialog.setAttribute('aria-label',edit.title);
      const [card,options]=cardField(),preview=el('img'),error=el('p','profile-message');
      const label=el('label','','Carta de cabecera');
      label.append(card);
      error.setAttribute('role','alert');
      card.value=profileInfo.cover||'';
      preview.alt='Vista previa de la cabecera';
      showArt(preview,profileInfo.cover);
      const suggest=card.oninput;
      card.oninput=()=>{
        suggest();error.textContent='';
        const choice=card.value.trim()?known.get(normalize(card.value)):null;
        preview.hidden=choice===undefined;
        if(!preview.hidden)showArt(preview,choice);
      };
      const actions=el('div','actions'),save=el('button','create','Guardar cambios');
      const cancel=dialogClose(dialog,'Cancelar');
      actions.append(cancel,save);
      form.append(el('h2','',edit.title),label,options,preview,error,actions);
      form.onsubmit=async e=>{
        e.preventDefault();
        if(save.disabled)return;
        const cover=card.value.trim()?known.get(normalize(card.value)):null;
        if(cover===undefined){error.textContent='Elige una carta de las sugerencias o deja el campo vacío.';card.focus();return}
        save.disabled=cancel.disabled=card.disabled=true;
        try{
          await api('POST',{cover},'/api/profile');
          profileInfo.cover=cover;
          showArt(image,cover);
          dialog.close();
        }catch(err){error.textContent=err.message}
        finally{save.disabled=cancel.disabled=card.disabled=false}
      };
      dialog.oncancel=e=>{if(save.disabled)e.preventDefault()};
      dialog.onclose=()=>dialog.remove();
      dialog.append(form);document.body.append(dialog);openDialog(dialog);
      card.focus();card.select();
    }
  }
  function logoutButton(msg,top){
    const box=el('div','actions'),id=profileInfo.id;
    let hasDrafts=false;
    try{hasDrafts=ownDraftKeys(id).length>0}catch{}
    if(hasDrafts){
      box.append(el('p','hint','El autoguardado local se conserva al cerrar sesión. Borrarlo no afecta a los borradores privados de Mis sideboards.'),
        button('Borrar mis borradores',()=>{
          if(!confirm('¿Eliminar todos tus borradores locales de este navegador?'))return;
          try{clearOwnDrafts(id);route()}catch{msg.textContent='No se pudieron eliminar los borradores.'}
        },'remove'));
    }
    (top||box).append(button('Cerrar sesión',async()=>{
        const clear=hasDrafts&&confirm('¿Borrar tus borradores locales al cerrar sesión? Pulsa Cancelar para conservarlos.');
        try{
          const r=await api('POST',{},'/api/logout');
          if(clear)try{clearOwnDrafts(id)}catch{alert('Se cerró la sesión, pero no se pudieron borrar los borradores.')}
          lastVisit=null;
          try{sessionStorage.removeItem(visitKey)}catch{}
          if(r.platform)window.open('/signout-with-chatgpt?returnTo=/','_top');
          else location.replace(location.pathname+'?logout='+Date.now());
        }catch(e){msg.textContent=e.message}
      },'remove'));
    return hasDrafts||!top?box:null;
  }
  function register(next,login=false){
    const editing=!!username||(platform&&location.hash==='#perfil');
    const title=editing?'Mi perfil':login?'Iniciar sesión':'Registrarse';
    if(username){
      const top=el('div','profile-top'),message=el('p','profile-message');
      message.setAttribute('role','status');
      top.append(link('','back','← Mazos'));
      const drafts=logoutButton(message,top);
      app.append(top,message);
      renderProfile(message);
      if(drafts)app.append(drafts);
      return;
    }
    app.append(link('','back','← Mazos'));
    app.append(el('h1','',title));
    if(loading){app.append(el('p','','Consultando tu cuenta…'));return}
    const form=el('form'),msg=el('p','hint');
    function field(label,type,autocomplete){
      const l=el('label','',label),i=el('input');i.type=type;i.required=true;i.autocomplete=autocomplete;
      i.name=autocomplete;l.append(i);form.append(l);return i;
    }
    const name=field('Nombre de usuario','text','username');
    name.value=username;
    if(!login||editing)name.maxLength=32;
    if(!login||editing)name.minLength=2;
    const password=!editing&&field(login?'Contraseña':'Contraseña (mínimo 12 caracteres)','password',login?'current-password':'new-password');
    if(password){password.maxLength=256;if(!login)password.minLength=12}
    const save=el('button','create',editing?'Guardar nombre':login?'Iniciar sesión':'Crear cuenta');
    let jpeg='';
    if(!login){
      const picker=avatarPicker(avatar('?',null,null),(value,processing)=>{jpeg=value;save.disabled=processing});
      form.append(el('p','avatar-label','Foto de perfil pública (opcional)'),picker);
    }
    msg.setAttribute('role','status');form.append(save,msg);
    if(!login)app.append(el('p','hint','Tu nombre de usuario y tus Sideboards serán públicos. El nombre no se podrá cambiar.'+
      (editing?'':' Guarda tu contraseña en un lugar seguro. No hay recuperación por correo.')));
    app.append(form);
    if(editing){
      app.append(logoutButton(msg));
    }else{
      const alt=link((login?'registro':'login')+(next.startsWith('formato/')?'/'+next.split('/')[2]+'/'+next.split('/')[1]:next==='feedback'||next==='social'||next==='crear'||next.endsWith('/duplicar')||decks.some(d=>d.id===next)?'/'+next:''),'source',login?'Crear una cuenta':'Ya tengo cuenta');
      const native=el('a','source','Continuar con ChatGPT');
      native.href='/signin-with-chatgpt?returnTo=/';native.target='_top';
      if(login){
        const links=el('div','login-options');
        const forgot=button('Olvidé mi contraseña',betaUnavailable,'source');
        forgot.setAttribute('aria-haspopup','dialog');
        links.append(alt,forgot);app.append(links);
      }else app.append(alt);
      if(!pagesApi)app.append(platform?link('perfil','source','Crear perfil con ChatGPT'):native);
    }
    let nextPassword,repeatPassword;
    form.onsubmit=async e=>{
      e.preventDefault();save.disabled=true;
      try{
        const body={name:name.value.trim()};
        if(!login&&jpeg)body.jpeg=jpeg;
        if(login&&!editing)body.login=body.name;
        if(!editing)body.password=password.value;
        if(nextPassword){
          if(nextPassword.value!==repeatPassword.value)throw Error('Las contraseñas no coinciden.');
          body.newPassword=nextPassword.value;
        }
        const result=await api('POST',body,editing?'/api/profile':login?'/api/login':'/api/register');
        if(result.changeRequired){
          if(!nextPassword){
            name.readOnly=password.readOnly=true;
            nextPassword=field('Nueva contraseña (mínimo 12 caracteres)','password','new-password');
            repeatPassword=field('Repite la nueva contraseña','password','new-password');
            for(const input of [nextPassword,repeatPassword]){input.minLength=12;input.maxLength=256}
            form.append(save,msg);
          }
          save.textContent='Guardar contraseña e iniciar sesión';
          msg.textContent='Cambia tu clave inicial para activar la cuenta.';
          save.disabled=false;nextPassword.focus();return;
        }
        if(nextPassword)next='perfil';
        const verified=await api('GET',null,'/api/profile');
        if(!verified.name)throw Error('No se pudo mantener la sesión. Abre el sitio en una pestaña independiente y permite las cookies.');
        profileInfo=verified;username=result.name;platform=verified.platform;showUser();trackVisit(true);
        await loadGuides();
        if(next==='mis-guias')next=formatPath(favoriteFormat(ownLists())||formats[0],'rating');
        if(location.hash==='#'+next)route();else location.hash=next;
      }catch(err){msg.textContent=err.message;save.disabled=false}
    };
  }
  const baseDeckCount=decks.length;
  function draftSide(row){
    const raw={...row,mine:true,author:username,authorId:profileInfo.id,avatar:profileInfo.avatar};
    if(raw.deck&&!raw.cover)raw.cover=raw.deck.main[0]?.name||raw.deck.sideboard[0]?.name;
    const d=guide(raw);
    d.privateDraft=true;
    // A work in progress can have just one of the two positions filled.
    for(const m of d.data.matchups)if(isSplit(m)){
      for(const key of positions)m[key]??={pending:true,in:[],out:[]};
    }
    return d;
  }
  function libraryCard(d){
    const a=d.personal?el('article','hero'):link(d.id,'hero');
    if(d.personal){
      const open=link(d.id,'open-guide');
      open.setAttribute('aria-label',d.name);a.append(open);
    }
    const illustration=el('span','preview-art');
    illustration.style.backgroundImage='url("'+d.art+'")';
    const box=el('div');
    if(d.personal)box.append(el('span','badge',formatLabel(d.format)+(d.privateDraft?' · Borrador privado':d.raw?.shared?' · Compartido':'')));
    box.append(el('h2','',templateTitle(d)));
    if(d.personal){
      const byline=el('p','','Creado por ');
      byline.append(credits(d));
      box.append(byline,d.privateDraft?el('p','preview-summary',!d.raw.planCount?'Solo lista':d.raw.planCount===1?'1 emparejamiento':d.raw.planCount+' emparejamientos'):deckSummary(d.raw));
    }
    else{
      const stats=deckStats(d);
      box.append(el('p','',total(d.data.deck.main)+' mainboard · '+total(d.data.deck.sideboard)+' sideboard'));
      box.append(deckSummary(stats));
    }
    a.append(box,illustration);return a;
  }
  async function showPrivateDrafts(grid,query,empty){
    const user=profileInfo.id;
    try{
      const rows=await api('GET',null,'/api/drafts');
      if(!grid.isConnected||user!==profileInfo.id)return;
      const cards=rows.filter(row=>normalize(row.name).includes(query)).map(row=>libraryCard(draftSide(row)));
      grid.prepend(...cards);
      if(empty&&cards.length)empty.hidden=true;
    }catch(e){if(grid.isConnected)grid.prepend(el('p','feedback','No se pudieron cargar los borradores. '+e.message))}
  }
  async function deleteDraft(d){
    if(!confirm('¿Eliminar el borrador privado de «'+d.name+'»?'))return;
    const key=draftPrefix(profileInfo.id)+d.id;
    try{
      await api('DELETE',{id:d.id,updated:d.raw.updated},'/api/drafts');
      try{localStorage.removeItem(key)}catch{}
      location.hash='mis-guias';
    }catch(e){alert(e.message)}
  }
  function animateFormat(origin,target){
      if(origin&&target){
        const from=origin.getBoundingClientRect(),to=target.getBoundingClientRect();
        target.style.setProperty('--format-x',(from.left-to.left)+'px');
        target.style.setProperty('--format-y',(from.top-to.top)+'px');
        target.style.setProperty('--format-scale',String(from.width/to.width));
      }
  }
  function home(){
    const filters=el('div',username?'filters signed':'filters');
    filters.setAttribute('role','group');
    filters.setAttribute('aria-label','Formato');
    const tabs=new Map(),results=el('div','deck-results');
    const stage=el('div','deck-stage'),sections=[...formats,...(username?[mine]:[])];
    stage.append(results);
    let stopSlide;
    function selectFormat(f){
      if(f===selected)return;
      stopSlide?.();
      const origin=tabs.get(selected);
      const direction=Math.sign(sections.indexOf(f)-sections.indexOf(selected));
      selected=f;
      rememberTab();
      if(!results.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){
        showDecks();return;
      }
      animateFormat(origin,tabs.get(f));
      const previous=el('div','deck-results outgoing');
      previous.inert=true;
      previous.setAttribute('aria-hidden','true');
      previous.append(...results.childNodes);
      stage.append(previous);
      showDecks();
      stopSlide=slidePanels(previous,results,direction,()=>{
        previous.remove();stopSlide=null;
      });
    }
    for(const f of sections){
      const b=button(formatLabel(f),()=>selectFormat(f),f===mine?'mine':'');
      tabs.set(f,b);
      filters.append(b);
    }
    const row=el('div','poster');
    row.style.setProperty('--site-banner',loading?'none':bannerImage());
    const heading=el('h1','','Crea tu guía de side ');
    heading.append(el('span','','personalizada'));
    row.append(el('span','beta-pill','Fase beta'),heading);
    const action=link(username?'crear':'registro/crear','create','Crear Sideboard');
    row.append(action);
    row.append(posterDescription('p'));
    const toolbar=el('div','deck-toolbar'),panel=el('div','deck-panel');
    const order=el('div','order'),search=el('input','deck-search');
    search.type='search';search.placeholder='Buscar mazos';search.value='';
    search.setAttribute('aria-label',search.placeholder);
    search.oninput=showDecks;
    const choices=new Map();
    for(const [k,t] of [['rating','Mejor valorados'],['views','Más visitados'],['following','Usuarios seguidos'],['favorites','Favoritos']]){
      const choice=button(t,()=>{sortBy=k;rememberTab();showDecks()},'sort-choice');
      choices.set(k,choice);
    }
    panel.id='deck-options';panel.hidden=true;
    let expanded=false,transition;
    const toggle=button('',()=>{
      expanded=!expanded;
      toggle.setAttribute('aria-expanded',String(expanded));
      panel.inert=!expanded;
      if(!panel.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){
        transition?.cancel();transition=null;
        panel.hidden=!expanded;
        return;
      }
      if(transition){transition.reverse();return}
      panel.hidden=false;
      const height=panel.getBoundingClientRect().height;
      transition=panel.animate([
        {height:'0px',marginBottom:'0px',opacity:0,overflow:'hidden'},
        {height:height+'px',marginBottom:'16px',opacity:1,overflow:'hidden'}
      ],{duration:240,easing:'cubic-bezier(.25,.8,.3,1)',direction:expanded?'normal':'reverse'});
      transition.onfinish=()=>{panel.hidden=!expanded;transition=null};
    },'filter-toggle');
    toggle.title='Filtros y búsqueda';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.setAttribute('aria-controls',panel.id);
    toggle.setAttribute('aria-expanded','false');
    panel.onkeydown=e=>{
      if(e.key==='Escape'&&!search.value){toggle.click();toggle.focus()}
    };
    toolbar.append(toggle,filters);
    panel.append(order,search);
    app.append(row,toolbar,panel);
    if(account)app.append(el('small','hint',account));
    app.append(stage);
    showDecks();
    function rememberTab(){
      history.replaceState(null,'','#'+(selected===mine?'mis-guias':formatPath(selected)));
    }
    function showDecks(){
      for(const [f,b] of tabs)b.setAttribute('aria-pressed',String(selected===f));
      action.hidden=selected===mine;
      results.replaceChildren();
      const grid=el('div','library');
      const favorites=selected!==mine&&sortBy==='favorites';
      const followed=selected!==mine&&sortBy==='following';
      const query=normalize(search.value);
      toggle.setAttribute('data-active',String(!!query||(selected!==mine&&sortBy!=='rating')));
      if(selected===mine)order.replaceChildren();
      else if(!order.firstChild)order.replaceChildren(...choices.values());
      for(const [k,choice] of choices)choice.setAttribute('aria-pressed',String(sortBy===k));
      if(loadingCommunity){
        const pending=el('p','hint','Cargando Sideboards…');
        pending.setAttribute('role','status');
        results.append(pending);
        return;
      }
      const list=decks.filter(d=>(selected===mine?canEdit(d):
        d.format===selected&&(!favorites||d.raw?.favorite)&&(!followed||(d.personal&&d.raw.following)))&&normalize(d.name).includes(query));
      if(selected===mine){
        const empty=list.length?null:el('p','hint',query?'No se encontraron mazos para esta búsqueda.':'Aquí aparecerán tus Sideboards.');
        results.append(link('crear','create new-sideboard','Crear sideboard +'));
        if(empty)results.append(empty);
        showPrivateDrafts(grid,query,empty);
      }
      else{
        if(favorites&&!username){
          results.append(link('login/favoritos/'+selected.toLowerCase(),'source','Inicia sesión para ver tus favoritos.'));
          return;
        }
        if(followed&&!username){
          results.append(link('login/seguidos/'+selected.toLowerCase(),'source','Inicia sesión para ver los Sideboards de los usuarios que sigues.'));
          return;
        }
        list.sort((a,b)=>{
          if(!!a.personal!==!!b.personal)return a.personal?-1:1;
          const x=deckStats(a),y=deckStats(b);
          return (sortBy==='rating'?0:y.views-x.views)||(y.rating??-1)-(x.rating??-1)||
            y.ratingCount-x.ratingCount||y.views-x.views;
        });
      }
      if(!list.length&&selected!==mine)results.append(el('p','hint',query?'No se encontraron mazos para esta búsqueda.':favorites?'Todavía no tienes favoritos en '+formatLabel(selected)+'.':followed?'No hay Sideboards de usuarios seguidos en '+formatLabel(selected)+'.':
        'Todavía no hay mazos de '+formatLabel(selected)+'.'));
      results.append(grid);
      for(const [i,d] of list.entries()){
        if(selected!==mine&&list[i-1]?.personal&&!d.personal)grid.append(el('hr','template-divider'));
        grid.append(libraryCard(d));
      }
    }
  }
  let refreshMetagame,refreshComparison,hideOpponent,metaTimer;
  // On touch, dismiss the top layer without activating the control beneath it.
  // Removing a popup on pointerdown alone still lets the browser dispatch click.
  let dismissTap=false;
  document.addEventListener?.('pointerdown',e=>{
    if(!e.isPrimary)return;
    dismissTap=false;
    if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
    if(document.querySelector('dialog[open]'))return;
    const inbox=document.querySelector('.notifications:not([hidden])');
    const popup=document.querySelector('.pair-popup');
    const suggestions=document.querySelector('.card-suggestions:not([hidden])');
    const layer=inbox?.closest('.notice-host')||popup?.closest('.pair-slot')||suggestions?.closest('.card-search');
    if(!layer||layer.contains(e.target))return;
    dismissTap=true;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(inbox)layer.querySelector('.notification-bell').click();
    else if(popup)hideOpponent?.();
    else layer.querySelector('input').blur();
  },true);
  document.addEventListener?.('pointercancel',()=>{dismissTap=false},true);
  document.addEventListener?.('click',e=>{
    if(dismissTap&&e.detail){
      dismissTap=false;
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    const dialog=e.target;
    if(!dialog.matches?.('dialog[open]'))return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){
      e.preventDefault();e.stopImmediatePropagation();dialog.close();
    }
  },true);
  document.addEventListener?.('pointerdown',e=>{
    if(!e.target.closest('.pair-slot'))hideOpponent?.();
  });
  document.addEventListener?.('keydown',e=>{if(e.key==='Escape')hideOpponent?.()});
  const fetchCatalog=()=>Promise.all([
    api('GET',null,'/api/community?catalog=1&summary=1'),
    api('GET',null,'/api/coauthors').catch(()=>[])
  ]).then(([catalog,people])=>{
    const groups=new Map();
    for(const p of people){
      if(!groups.has(p.guide))groups.set(p.guide,[]);
      groups.get(p.guide).push(p);
    }
    for(const g of catalog.guides||catalog)g.coauthors=groups.get(g.id)||[];
    return catalog;
  }).catch(()=>null);
  async function loadGuides(catalog=fetchCatalog()){
    loadingCommunity=true;
    try{
      const response=await catalog;
      if(!response)throw Error('Catálogo no disponible');
      const saved=response.guides||response;
      const stats=new Map((response.stats||[]).map(row=>[row.id,row]));
      for(const d of decks.slice(0,baseDeckCount)){
        const row=stats.get(d.id);
        if(row)Object.assign(deckStats(d),row);
      }
      decks.splice(baseDeckCount);
      for(const g of saved)decks.push({...guide(g),coauthors:g.coauthors});
      account='';
    }catch{account='No se han podido cargar los Sideboards de usuarios.'}
    loadingCommunity=false;
    refreshMetagame?.();
    refreshComparison?.();
  }
  let profileReady;
  async function restore(){
    const catalog=fetchCatalog();
    try{
      profileReady=api('GET',null,'/api/profile').catch(()=>null);
      const user=await profileReady;
      if(!user)throw Error();
      profileInfo=user;username=user.name||'';platform=user.platform;
    }catch{account='No se pudo consultar la sesión.'}
    loading=false;showUser();trackVisit(true);
    app.querySelector('.poster')?.style.setProperty('--site-banner',bannerImage());
    await loadGuides(catalog);
    if(!location.hash||/^#(stats|u-|draft-|social|mis-guias|comunidad|formato|perfil|registro|login|crear|editar|comparar|conversaciones)/.test(location.hash))route(true);
  }
  function metagame(part,step,encodedName,previousTab){
    const view=['tournaments','winrates'].includes(step)?step:'meta';
    const routeFor=(format,page)=>'metagame/'+format.toLowerCase()+(page==='meta'?'':'/'+page);
    const fmt=formats.find(f=>f.toLowerCase()===part)||(formats.includes(selected)?selected:'Modern');
    selected=fmt;
    // MTGDecks labels for the same archetypes in the imported library.
    const aliases={
      Modern:{'Rakdos Moonshadow':'rakdos','Izzet Affinity':'mod-d02','Dimir Frog':'mod-d03','Esper Reanimator':'mod-d10'},
      Legacy:{'Dimir Hogaak':'leg-d01','Eldrazi Stompy':'leg-d03','Lands.dec':'leg-d04','Welder Cam':'leg-d05',
        'Azorius Blink':'leg-d06','Izzet Cutter':'leg-d07','Death & Taxes':'leg-d09',Reanimator:'leg-d10'},
      Standard:{'4 Color Control':'sta-d01','Jund Biotech':'sta-d04','Dimir Uldaros':'sta-d05','Selesnya Gearhulk':'sta-d09'},
      Pauper:{'UB Faeries':'pau-d01','Mono Blue Terror':'pau-d03','Boros Metalcraft':'pau-d05','Monster Tron':'pau-d07','Red Storm':'pau-d10'}
    };
    function referenceFor(name){
      return decks.find(d=>d.format===fmt&&d.id===aliases[fmt]?.[name]);
    }
    const destinations=new Map();
    function sideboardFor(name){
      if(!destinations.has(name))destinations.set(name,destination(name));
      return destinations.get(name);
    }
    function destination(name){
      if(metagameChoices(name,fmt,decks,true).length||referenceFor(name)){
        return {id:routeFor(fmt,'sideboards')+'/'+encodeURIComponent(name),name};
      }
      return decks.find(d=>d.template&&d.format===fmt&&normalize(d.name)===normalize(name));
    }
    if(step==='sideboards'){
      let name='';
      try{name=decodeURIComponent(encodedName||'').trim().slice(0,120)}catch{}
      app.append(link(routeFor(fmt,'meta'),'back','← Metagame · '+formatLabel(fmt)),
        el('h1','',name||'Sideboards'));
      const results=el('div','compare-choices meta-sideboards');
      app.append(results);
      function showMatches(){
        results.replaceChildren();
        if(loadingCommunity){results.append(el('p','hint','Cargando sideboards…'));return}
        const choices=metagameChoices(name,fmt,decks,true);
        if(account)results.append(el('p','hint',account));
        if(!choices.length&&!account)results.append(el('p','hint','No hay sideboards de este formato con un 70 % de coincidencia en el nombre.'));
        let group;
        for(const {deck,score,created,related} of choices){
          if(group!==related){
            group=related;
            results.append(el('h2','',related?'Más sideboards de '+related[0].toUpperCase()+related.slice(1):'Últimos sideboards'));
          }
          const a=link(deck.id,'compare-choice'),img=el('img'),info=el('div');
          img.src=deck.art;img.alt='';img.loading='lazy';
          const author=el('small','',authorNames(deck));
          if(deck.personal)identify(author,deck.author,deck.raw.authorId,deck.raw.avatar);
          const date=created?new Date(created).toLocaleDateString('es-ES',{dateStyle:'medium'}):'';
          info.append(el('b','',templateTitle(deck)),author,el('small','',[date,related?'Mismos colores':Math.floor(score)+' % de coincidencia'].filter(Boolean).join(' · ')));
          a.append(img,info,el('span','','›'));results.append(a);
        }
        // Keep the curated guide reachable without counting an alias as a name match.
        const ref=referenceFor(name);
        if(ref&&!choices.some(c=>c.deck===ref)){
          results.append(link(ref.id,'source',templateTitle(ref)+' →'));
        }
      }
      refreshMetagame=showMatches;
      showMatches();
      return;
    }
    const snapshot=metaSnapshot[fmt];
    const menu=el('div','filters meta-menu');
    if(previousTab!=null)menu.style.setProperty('--slide-from',previousTab);
    menu.setAttribute('role','group');menu.setAttribute('aria-label','Secciones de metagame');
    for(const [index,title] of ['Meta','Tournaments','Winrates'].entries()){
      const page=title.toLowerCase(),tab=button(title,()=>{location.hash=routeFor(fmt,page)},'meta-tab');
      tab.style.setProperty('--slide-at',index*100+'%');
      tab.setAttribute('aria-pressed',String(page===view));
      menu.append(tab);
    }
    const tabs=el('div','filters');
    for(const f of formats){
      const b=el('button','',formatLabel(f));
      b.setAttribute('aria-pressed',String(f===fmt));
      b.onclick=()=>{location.hash=routeFor(f,view)};
      tabs.append(b);
    }
    const heading=el('div','meta-heading');
    heading.append(el('h1','','Metagame'));
    app.append(heading,menu,tabs);
    const tc=fmt==='Modern15';
    if(tc&&view==='winrates'){
      app.append(el('p','hint','TC Decks no publica resultados por enfrentamiento para Modern 2015.'),
        link(routeFor(fmt,'meta'),'source','Ver el metagame de Modern 2015 →'));
      return;
    }
    if(!snapshot){
      const section={meta:'metajuego',tournaments:'torneos',winrates:'porcentajes de victoria'}[view];
      app.append(el('p','hint','Todavía no hay datos de '+section+' para '+formatLabel(fmt)+'.'),
        link(formatPath(fmt,'rating'),'source','Ver Sideboards de '+formatLabel(fmt)+' →'));
      return;
    }
    function consultation(data){
      const time=data.checkedAt?new Date(data.checkedAt).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC':'';
      return data.date.split('-').reverse().join('/')+(time?' · '+time:'');
    }
    function watchData(container,initial,draw){
      const key='metagame-v2-'+fmt+'-'+view;
      const timestamp=d=>Date.parse(d.checkedAt||d.date);
      const valid=d=>d&&Number.isFinite(timestamp(d))&&(
        tc?(view==='meta'?d.source?.startsWith('https://www.tcdecks.net/tierdecks.php?')&&d.matchups?.length&&d.matchups.every(m=>m.source?.startsWith('https://www.tcdecks.net/')&&/^[a-z0-9_]+$/.test(m.art)):
          d.events?.length&&d.events.every(e=>e.url?.startsWith('https://www.tcdecks.net/deck.php?id='))):
        view==='meta'?d.matchups?.length===20&&d.matchups.every(m=>m.source?.startsWith(snapshot.source+'/')):
        view==='tournaments'?d.events?.length&&d.events.every(e=>e.url?.startsWith(snapshot.source+'/')):
        d.decks?.length&&d.opponents?.length);
      let current=initial;
      try{
        const saved=JSON.parse(localStorage.getItem(key));
        if(valid(saved)&&timestamp(saved)>timestamp(current))current=saved;
      }catch{}
      draw(current);
      if(!container.isConnected)return;
      async function update(){
        if(document.hidden||!container.isConnected)return;
        let fresh;
        try{
          const res=await fetch('https://raw.githubusercontent.com/Easysideboard-mtg/Version1/metagame-data/'+fmt+'.json');
          if(res.ok)fresh=(await res.json())[view];
        }catch{}
        if(!tc&&(!valid(fresh)||Date.now()-timestamp(fresh)>49*3600000)){
          try{
            const res=await fetch(pagesApi+'/api/metagame/'+fmt.toLowerCase()+(view==='meta'?'':'/'+view));
            if(res.ok){
              const data=await res.json();
              if(valid(data)&&(!valid(fresh)||timestamp(data)>timestamp(fresh)))fresh=data;
            }
          }catch{}
        }
        if(!valid(fresh)||timestamp(fresh)<=timestamp(current))return;
        current=fresh;
        try{localStorage.setItem(key,JSON.stringify(current))}catch{}
        if(container.isConnected)draw(current);
      }
      update();
      metaTimer=setInterval(update,30*60*1000);
    }
    function showResults(){
      const section=el('div','results');
      const sourceLink=external(el('a','source',tc?'TC Decks':'MTGDecks'));
      sourceLink.href=tc?resultsSnapshot[fmt].tournaments.source:snapshot.source+'/'+view;
      const stamp=el('small','hint'),info=el('div','results-info');
      info.append(stamp,sourceLink);
      app.append(info,section);
      const saved=resultsSnapshot[fmt][view];
      function display(data){
        section.replaceChildren();
        const date=consultation(data);
        stamp.textContent=(view==='tournaments'?'Torneos recientes':'Últimos 60 días')+' · '+date;
        if(view==='tournaments'){
          for(const event of data.events){
            const row=external(el('a',tc?'event-row tc-event':'event-row'));
            row.href=event.url;
            const label=el('div'),level=el('small','event-stars','★'.repeat(event.stars));
            level.setAttribute('aria-label','Nivel '+event.stars);
            label.append(el('b','',event.name));
            if(event.stars)label.append(level);
            row.append(el('time','',tc?event.day.slice(0,6)+event.day.slice(-2):event.day.replace('-',' ')),label,
              el('small','',event.players?event.players+' jugadores':'—'),el('span','event-arrow'));
            section.append(row);
          }
          return;
        }
        const tools=el('div','matrix-tools'),search=el('input'),select=el('select');
        search.type='search';search.placeholder='Buscar mazo';search.setAttribute('aria-label',search.placeholder);
        select.setAttribute('aria-label','Filtrar por rival');
        for(const [i,name] of ['Todos los rivales',...data.opponents.map(d=>d.name)].entries()){
          const opt=el('option','',i?'VS '+name:name);
          opt.value=String(i);select.append(opt);
        }
        tools.append(search,select);
        const frame=el('div','matrix-frame'),grid=el('table','win-grid'),head=el('thead'),body=el('tbody');
        grid.setAttribute('aria-label','Winrates de '+fmt+' frente a cada rival');
        grid.append(head,body);frame.append(grid);
        const note=el('small','matrix-note','Cada fila muestra el porcentaje de victorias del mazo frente a cada rival. Debajo figura el número de partidas. — indica que no hay datos.');
        section.append(tools,note,frame);
        const local=new Set(snapshot.matchups.flatMap(m=>[m,...m.wins,...m.losses]).map(x=>x.cover));
        function identity(d,scope){
          const th=el('th'),img=local.has(d.cover)?artwork(d):el('img');
          if(!local.has(d.cover)){
            img.alt='';img.loading='lazy';img.src=d.cover;
            img.onerror=()=>{img.onerror=null;img.src='duelist.webp'};
          }
          const label=el('div','deck-axis');
          th.scope=scope;label.append(img,el('span','',d.name));th.append(label);
          return th;
        }
        const empty=el('p','hint','Sin resultados');
        section.append(empty);
        let lines=[];
        function filterRows(){
          const query=normalize(search.value||'');
          for(const [name,line] of lines)line.hidden=!name.includes(query);
          empty.hidden=lines.some(([,line])=>!line.hidden);
          frame.scrollTop=0;
        }
        function draw(){
          const choice=Number(select.value)||0;
          const cols=choice?[0,choice]:[0,...data.opponents.map((_,i)=>i+1)];
          const tr=el('tr');
          tr.append(el('th','','Mazo'),el('th','','Global'));
          for(const i of cols.slice(1))tr.append(identity(data.opponents[i-1],'col'));
          head.replaceChildren(tr);body.replaceChildren();
          lines=[];
          for(const d of data.decks){
            const line=el('tr');
            line.append(identity(d,'row'));
            for(const i of cols){
              const score=d.scores[i];
              if(!score){line.append(el('td','no-score','—'));continue}
              const [rate,n]=score;
              const cell=el('td',rate===50?'draw':rate>50?'positive':'negative');
              cell.title=d.name+(i?' vs '+data.opponents[i-1].name:'')+' · '+rate+'% · '+n+' partidas';
              cell.append(el('b','',rate+'%'),el('small','',n.toLocaleString('es-ES')));
              line.append(cell);
            }
            lines.push([normalize(d.name),line]);
            body.append(line);
          }
          filterRows();
          frame.scrollLeft=0;
        }
        select.onchange=draw;search.oninput=filterRows;draw();
      }
      let interacted=false;
      section.oninput=section.onpointerdown=()=>{interacted=true};
      watchData(section,saved,data=>{
        if(!interacted&&!section.contains?.(document.activeElement))display(data);
      });
    }
    if(view!=='meta'){showResults();return}
    if(tc){
      const note=el('small','meta-note'),table=el('div','tc-table'),head=el('div','meta-head');
      const list=el('ol','ranking'),source=external(el('a','source'));
      let order='meta',current;
      const controls=[];
      for(const [key,title] of [['name','Deck'],['meta','Presencia'],['count','Listas'],['points','Puntos']]){
        const control=button(title,()=>{order=key===order?'meta':key;draw(current)},'meta-sort');
        controls.push([key,control]);head.append(control);
      }
      table.append(head,list);app.append(note,table,source);
      function draw(data){
        destinations.clear();
        current=data;refreshMetagame=()=>draw(current);
        const month=value=>new Date(value+'-01T00:00:00Z').toLocaleDateString('es-ES',{month:'long',year:'numeric',timeZone:'UTC'});
        note.textContent=data.total+' listas · '+month(data.start)+' – '+month(data.end)+'. La presencia se calcula sobre las listas publicadas. TC Decks asigna puntos según las rondas y la posición en el Top 8.';
        source.href=data.source;source.textContent='TC Decks · Consulta del '+consultation(data)+' ↗';
        for(const [key,control] of controls)control.setAttribute('aria-pressed',String(key===order));
        const rows=data.matchups.slice().sort((a,b)=>order==='name'?a.name.localeCompare(b.name,'es'):(b[order]??-1)-(a[order]??-1));
        list.replaceChildren();
        for(const m of rows){
          const deck=sideboardFor(m.name),row=el('li');
          const entry=deck?link(deck.id,'meta-entry'):external(el('a','meta-entry'));
          if(!deck)entry.href=m.source;
          const img=el('img'),label=el('div');
          img.alt='';img.loading='lazy';img.src='meta/tc-'+m.art+'.webp';
          img.onerror=()=>{img.onerror=null;img.src='duelist.webp'};
          label.append(el('b','',m.name),el('small','',deck?'Ver Sideboards':'TC Decks'));
          entry.append(img,label);
          row.append(entry,el('b','',m.meta.toFixed(2).replace('.',',')+'%'),el('span','',m.count),el('span','',m.points??'—'));
          list.append(row);
        }
      }
      watchData(list,snapshot,draw);
      return;
    }
    const ranking=el('ol','ranking'),source=external(el('a','source')),matrix=external(el('a','source','Cruces y winrates ↗'));
    source.href=snapshot.source;
    matrix.href=snapshot.source+'/winrates';
    const refs=el('div','meta-links');
    refs.append(source,matrix);
    const table=el('div','meta-table'),head=el('div','meta-head'),labels=el('div','meta-stats');
    const metrics=['Presencia','Tier','Winrate','Top 25 % Conv.'];
    const controls=new Map(),alphabet=new Intl.Collator('es',{sensitivity:'base',numeric:true});
    let order='meta',entries=[];
    const sort=el('select','mobile-sort');
    sort.setAttribute('aria-label','Ordenar metagame');
    for(const [key,text] of [['meta','Por presencia'],['name','Mazo A–Z'],['winrate','Por winrate'],['conv','Por Top 25 %']]){
      const option=el('option','',text);
      option.value=key;
      sort.append(option);
    }
    sort.onchange=()=>{order=sort.value;arrange()};
    heading.append(sort);
    function sortControl(title,key){
      const control=button(title,()=>{
        order=order===key?'meta':key;
        arrange();
      },'meta-sort');
      control.setAttribute('data-sort',key);
      controls.set(key,control);
      return control;
    }
    function arrange(){
      sort.value=order;
      hideOpponent?.();
      for(const [key,control] of controls){
        const active=order===key;
        control.setAttribute('aria-pressed',String(active));
        control.title=active?'Volver al orden por presencia':key==='name'?'Ordenar de A a Z':'Ordenar de mayor a menor';
        control.setAttribute('aria-label',control.textContent+' · '+control.title);
      }
      const sorted=entries.slice();
      if(order==='name')sorted.sort((a,b)=>alphabet.compare(a.m.name,b.m.name));
      else if(order!=='meta')sorted.sort((a,b)=>(b.m[order]??-1)-(a.m[order]??-1));
      ranking.replaceChildren();
      ranking.append(...sorted.map(item=>item.li));
    }
    labels.append(el('span','',metrics[0]),el('span','',metrics[1]),sortControl(metrics[2],'winrate'),sortControl(metrics[3],'conv'));
    head.append(sortControl('Deck','name'),labels,el('span','favorable','Gana contra'),el('span','unfavorable','Pierde contra'));
    table.append(head,ranking);
    app.append(el('small','meta-note','Top 25 % Conv. compara la presencia en el cuarto superior con la del torneo (1,00× = lo esperado). Se prioriza el Top 12. Si faltan cruces favorables, «Gana contra» se completa por orden de presencia con rivales frente a los que se supera el 50 %. Toca una imagen o pasa el ratón para ver el rival y sus resultados.'),table,refs);
    function artwork(m){
      const img=el('img');
      img.alt='';img.loading='lazy';img.decoding='async';
      const file=m.cover?.split('/').pop()||'';
      const card=known.get(normalize(file.replace(/-[a-z]*\d+\.jpg$/,'')));
      const sources=[];
      if(/^[a-zA-Z0-9_-]+\.jpg$/.test(file))sources.push('meta/'+file.slice(0,-4)+'.webp');
      if(card)sources.push(details(card)[1]);
      if(m.cover)sources.push(m.cover);
      img.onerror=()=>{
        if(sources.length)img.src=sources.shift();
        else {img.onerror=null;img.src='duelist.webp'}
      };
      img.src=sources.shift()||'duelist.webp';
      return img;
    }
    function opponentsColumn(title,cls,items){
      const col=el('div','meta-pairs '+cls);
      col.setAttribute('aria-label',title);
      for(const x of items){
        const deck=sideboardFor(x.name);
        const box=el('div','pair-slot'),trigger=el('button','meta-pair');
        const result=x.rate+' % · '+x.n+(x.n===1?' partida':' partidas');
        trigger.setAttribute('aria-label',title+' · '+x.name+' · '+result);
        trigger.setAttribute('aria-expanded','false');
        trigger.append(artwork(x),el('span','pair-rate',x.rate+'%'));
        box.append(trigger);
        col.append(box);
        let pop,timer;
        function close(){
          clearTimeout(timer);
          pop?.remove();pop=null;
          trigger.setAttribute('aria-expanded','false');
          if(hideOpponent===close)hideOpponent=null;
        }
        function open(){
          clearTimeout(timer);
          if(pop)return;
          hideOpponent?.();
          hideOpponent=close;
          trigger.setAttribute('aria-expanded','true');
          pop=el('div','pair-popup');
          const img=artwork(x);
          img.loading='eager';
          pop.append(img,el('b','',x.name),el('span','',result));
          if(deck)pop.append(link(deck.id,'',deck.template?'Ver plantilla →':'Ver Sideboards →'));
          box.append(pop);
          const r=trigger.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
          const left=Math.max(8,Math.min(innerWidth-w-8,r.left+(r.width-w)/2));
          const top=r.top>=h+14?r.top-h-6:Math.min(innerHeight-h-8,r.bottom+6);
          Object.assign(pop.style,{left:left+'px',top:Math.max(8,top)+'px'});
        }
        box.onpointerenter=e=>{if(e.pointerType==='mouse')open()};
        box.onpointerleave=e=>{if(e.pointerType==='mouse')timer=setTimeout(close,180)};
        trigger.onclick=e=>{
          if(pop&&e.pointerType==='mouse'&&deck){location.hash=deck.id;return}
          if(pop)close();else open();
        };
        box.onfocusout=e=>{if(!box.contains(e.relatedTarget))close()};
        box.onkeydown=e=>{if(e.key==='Escape'){close();trigger.focus()}};
      }
      if(!items.length)col.append(el('small','meta-limit','Sin datos'));
      return col;
    }
    function render(data){
      hideOpponent?.();
      destinations.clear();
      refreshMetagame=()=>render(data);
      source.textContent='MTGDecks · 60 días · Consulta del '+consultation(data)+' ↗';
      entries=[];
      for(const m of data.matchups){
        const deck=sideboardFor(m.name);
        const li=el('li');
        const entry=deck?link(deck.id,'meta-entry'):external(el('a','meta-entry'));
        if(!deck)entry.href=m.source;
        else entry.title=deck.name;
        const label=el('div');
        const metaLink=el('small','',deck?(deck.template?'Ver plantilla':'Ver Sideboards'):'Ver mazo ↗');
        label.append(el('b','',m.name),metaLink);
        entry.append(artwork(m),label);
        const stats=el('div','meta-stats');
        const values=[m.meta.toFixed(2).replace('.',',')+'%',m.tier,m.winrate==null?'—':m.winrate+'%',m.conv==null?'—':m.conv.toFixed(2).replace('.',',')+'×'];
        values.forEach((value,i)=>{
          const stat=el('strong',metrics[i]==='Tier'?'tier tier-'+value:'',value);
          if(metrics[i]==='Winrate'&&Number.isFinite(m.winrate)){
            if(m.winrate===50)stat.className='even-stat';
            if(m.winrate<50)stat.className='low-winrate';
            if(m.winrate>50)stat.className='high-winrate';
          }
          if(metrics[i]==='Top 25 % Conv.'&&Number.isFinite(m.conv))stat.className=m.conv===1?'even-stat':m.conv>1?'high-conversion':'low-conversion';
          stat.setAttribute('aria-label',metrics[i]+' '+value);
          stats.append(stat);
        });
        li.append(entry,stats,opponentsColumn('Gana contra','favorable',m.wins),opponentsColumn('Pierde contra','unfavorable',m.losses));
        entries.push({m,li});
      }
      arrange();
    }
    watchData(ranking,snapshot,render);
  }
  function* groupedRows(container,rows){
    for(const {title,cards} of cardGroups(rows)){
      container.append(el('h3','type-heading',title+' ('+total(cards)+')'));
      yield* cards;
    }
  }
  function deckViewToggle(listView,onView){
    const view=el('div','board-toggle deck-view');
    view.setAttribute('role','group');
    view.setAttribute('aria-label','Vista del mazo');
    const choicesView=[['list','Lista'],['stacks','Stacks']].map(([value,title])=>{
      const choice=button(title,()=>{
        if(listView===value)return;
        hideCard();
        listView=value;
        for(const tab of choicesView)tab.setAttribute('aria-pressed',String(tab===choice));
        onView(value);
      },'board-choice');
      choice.setAttribute('aria-pressed',String(listView===value));
      view.append(choice);
      return choice;
    });
    return view;
  }
  function updateDeckSummary(deckSummary,deck){
    deckSummary.setAttribute('aria-label','Resumen del mazo con total de Mainboard y Sideboard');
    const counts=mainboardSummary(deck.main);
    const types=el('div','deck-types'),colors=el('div','deck-colors');
    for(const {title,cards} of cardGroups(deck.main)){
      const item=el('span');
      item.append(el('strong','',String(total(cards))),title);
      types.append(item);
    }
    for(const [key,label] of Object.entries({W:'Blanco',U:'Azul',B:'Negro',R:'Rojo',G:'Verde'})){
      const item=el('strong','mana-'+key,String(counts.colors[key]));
      item.title=label+' · '+counts.colors[key];
      item.setAttribute('aria-label',item.title);
      colors.append(item);
    }
    deckSummary.replaceChildren(types,colors,el('strong','deck-total','Total · '+(counts.total+total(deck.sideboard))));
  }
  function stackFace(card,c,printing){
    const img=el('img');
    img.loading='lazy';img.alt=c.name;
    const source=details(c.name)[1];
    img.onerror=()=>{img.hidden=true};
    img.src=printing?printImage(printing.id,'normal'):source.replace('/art_crop/','/normal/');
    card.append(el('b','',String(c.quantity)),img,el('span','stack-fallback',c.name));
  }
  function renderStacks(columns,deck,edit){
    function stack(zone,title,cards){
      const group=el('div','card-stack '+zone),heading=el('h3','',title);
      heading.append(el('b','',String(total(cards))));
      group.append(heading);
      if(!cards.length)group.append(el('small','hint','Sin cartas'));
      for(const c of cards){
        const printing=deckPrint(deck,c.name);
        const card=edit?button('',()=>edit.open(zone,c,printing),'stack-card'):cardLink(c.name,'stack-card','',printing);
        card.setAttribute('aria-label',c.quantity+' × '+c.name+(edit?' · Editar':' · Scryfall'));
        stackFace(card,c,printing);
        const entry=el('div','stack-entry');
        entry.append(card);
        if(edit)entry.append(edit.tools(zone,c,printing));
        else bindCardLink(card,{...c,printing},true);
        bindCardHover(entry,c.name,printing,true);
        group.append(entry);
      }
      columns.append(group);
    }
    const groups=cardGroups(deck.main);
    if(!groups.length)stack('main','Mainboard',[]);
    for(const group of groups)stack('main',group.title,group.cards);
    stack('sideboard','Sideboard',cardGroups(deck.sideboard).flatMap(group=>group.cards));
  }
  function positionSelect(value){
    const select=el('select','position-select');
    select.setAttribute('aria-label','Posición de juego');
    for(const key of positions){
      const option=el('option','',positionNames[key]);
      option.value=key;select.append(option);
    }
    select.value=value;
    return select;
  }
  function shareAccess(original,invited=new Set(),onChange,fromSide=false){
    if(original&&!original.mine)return el('small','hint','Compartido contigo · Puedes editar la lista y los emparejamientos.');
    const open=button('',show,fromSide?'list':'list share-side');
    open.setAttribute('aria-haspopup','dialog');
    function label(){
      open.textContent='Añadir amigos al side'+(invited.size?' ('+invited.size+')':'');
      sideIcon(open,'invite');
      if(invited.size)open.setAttribute('data-count',String(invited.size));
      else open.removeAttribute('data-count');
    }
    label();
    async function show(){
      const dialog=el('dialog','share-dialog'),content=el('div','share-players'),message=el('p','hint','Cargando…');
      const title=el('h2','','Añadir amigos al side');
      const search=el('input','share-search');
      search.type='search';search.placeholder='Buscar entre los usuarios que sigues';
      search.setAttribute('aria-label',search.placeholder);
      dialog.setAttribute('aria-label','Añadir amigos al side');
      message.setAttribute('role','status');
      dialog.append(title,el('p','hint',original?'Quienes acepten podrán editar la lista y los emparejamientos.':'Las invitaciones se enviarán al publicar. Quienes acepten podrán editar la lista y los emparejamientos.'),
        search,content,message,dialogClose(dialog,'Listo','create'));
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);openDialog(dialog);
      try{
        const [players,members]=await Promise.all([api('GET',null,'/api/players'),original?api('GET',null,'/api/members?id='+encodeURIComponent(original.id)):[]]);
        const people=new Map([...members,...players].map(p=>[p.id,p]));
        const active=new Map(members.map(p=>[p.id,p]));
        if(original)original.coauthors=members.filter(p=>p.accepted);
        const rows=new Map(),followed=new Set(players.map(p=>p.id));
        const fold=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
        function filter(){
          const query=fold(search.value.trim());
          let matches=0;
          for(const [person,row] of rows){
            row.hidden=!!query&&(!followed.has(person.id)||!fold(person.name).includes(query));
            if(!row.hidden)matches++;
          }
          message.textContent=matches?'':query?'No hay coincidencias.':'Sigue a otros jugadores en Social para invitarlos.';
        }
        search.oninput=filter;
        for(const person of people.values()){
          const row=el('div','share-person'),info=el('div'),state=el('small','hint');
          const profile=playerLink(person);
          profile.title=person.name;
          info.append(profile,state);
          const action=button('',async()=>{
            const member=active.get(person.id);
            if(member&&!confirm(member.accepted?'¿Retirar el permiso de edición?':'¿Cancelar la invitación?'))return;
            action.disabled=true;message.textContent='';
            try{
              if(!original){
                if(invited.has(person.id))invited.delete(person.id);
                else if(invited.size<30)invited.add(person.id);
                else throw Error('Puedes invitar a 30 jugadores al publicar.');
                label();onChange();
              }else if(member){
                await api('DELETE',{id:original.id,invitation:member.invitation},'/api/members');
                active.delete(person.id);
                original.coauthors=original.coauthors?.filter(p=>p.id!==person.id);
                if(!followed.has(person.id)){rows.delete(person);row.remove();filter()}
              }else{
                active.set(person.id,await api('POST',{id:original.id,playerId:person.id},'/api/members'));
              }
              paint();
            }catch(e){message.textContent=e.message}
            finally{action.disabled=false}
          },'invite-link');
          function paint(){
            const member=active.get(person.id);
            action.textContent=member?(member.accepted?'Retirar acceso':'Cancelar'):invited.has(person.id)?'Quitar':original?'Invitar':'Añadir';
            state.textContent=member?(member.accepted?'Puede editar':'Invitación pendiente'):invited.has(person.id)?'Se invitará al publicar':'';
          }
          paint();rows.set(person,row);row.append(info,action);content.append(row);
        }
        filter();
      }catch(e){message.textContent=e.message}
    }
    return open;
  }

  function editor(original,startPlans=false,rivalId,privateDraft){
    const g=privateDraft?structuredClone(privateDraft):original?structuredClone(original.raw):{name:'',format:'',deck:{main:[],sideboard:[]},plans:{}};
    g.plans??={};g.customRivals??=[];
    const selectedPositions=new Map();
    const invited=new Set(privateDraft?.invites);
    const sharing=()=>shareAccess(original,invited,autosave);
    // Keep only editable data here. Never restore an id, owner or rating from storage.
    g.cover??='';
    const fieldsOf=({name,format,cover,deck,plans,customRivals,rivalOrder})=>({name,format,cover,deck,plans,customRivals,rivalOrder});
    let initial=JSON.stringify(fieldsOf(g)),saveControl;
    const editorId=profileInfo.id;
    const key=draftPrefix(editorId)+(privateDraft?.id||original?.id||'new');
    const notice=el('div','draft-notice'),status=el('span'),discard=button(privateDraft?'Descartar cambios':'Descartar borrador',()=>{
      if(!confirm('¿Descartar los cambios locales y volver a empezar desde la última versión guardada?'))return;
      try{
        if(localStorage.getItem(key)!==last)throw Error();
        localStorage.removeItem(key);
        route();
      }catch{status.textContent='No se pudo descartar. Recarga la página.';notice.hidden=false}
    },'draft-discard');
    status.setAttribute('role','status');
    discard.hidden=true;
    notice.hidden=true;
    notice.append(status);
    function savePrivate(){
      const control=button('Guardar borrador',async()=>{
        if(!g.name.trim()||!formats.includes(g.format)||(!g.deck.main.length&&!g.deck.sideboard.length)){
          alert('Indica el nombre, el formato y añade al menos una carta antes de guardar el borrador.');return;
        }
        if(original&&!confirm('Se creará una copia privada independiente. El Sideboard original seguirá publicado. ¿Continuar?'))return;
        const submitted=last,routeAtSave=location.hash;
        app.inert=true;control.disabled=true;
        try{
          await api(privateDraft?'PUT':'POST',{...fieldsOf(g),id:privateDraft?.id,updated:privateDraft?.updated,inPlans,invites:[...invited]},'/api/drafts');
          try{if(submitted&&localStorage.getItem(key)===submitted)localStorage.removeItem(key)}catch{}
          if(location.hash===routeAtSave)location.hash='mis-guias';
        }catch(e){alert(e.message)}
        finally{control.disabled=false;app.inert=false}
      },'save-private');
      return control;
    }
    function saveActions(save){
      const actions=el('div','save-actions');
      if(save)actions.append(save,savePrivate());
      actions.append(discard);
      return actions;
    }
    let last=null,recovered=false,inPlans=startPlans;
    let base=privateDraft?.updated||original?.raw.savedAt||0;
    function reflectChanges(snapshot){
      const pending=!original||snapshot!==initial;
      discard.hidden=!pending||!last;
      if(!saveControl)return;
      saveControl.className=pending?'create pending-save':'create';
      saveControl.title=pending?'Cambios sin guardar':'Cambios guardados';
      saveControl.setAttribute('aria-description',saveControl.title);
    }
    function warnDraft(){
      discard.hidden=true;
      status.textContent='Autoguardado no disponible en este navegador.';
      notice.hidden=false;
    }
    const emptyNewList=deck=>!original&&!deck.main.length&&!deck.sideboard.length;
    function resume(){
      if(!profileInfo.id){warnDraft();return}
      try{
        last=localStorage.getItem(key);
        if(!last)return;
        const draft=JSON.parse(last);
        if(emptyNewList(draft.data.deck)){
          localStorage.removeItem(key);last=null;return;
        }
        const days=Number(window.EASY_DRAFT_REMINDER_DAYS??90);
        if(days>0&&draft.updated<Date.now()-days*86400000&&confirm('Borrador antiguo. ¿Eliminarlo de este dispositivo? Pulsa Cancelar para recuperarlo.')){
          if(localStorage.getItem(key)!==last)throw Error();
          localStorage.removeItem(key);last=null;return;
        }
        if(draft.base!==base){
          if(!confirm('La versión guardada ha cambiado. ¿Recuperar tu borrador local? Si cancelas, se descartará el borrador.')){
            localStorage.removeItem(key);last=null;return;
          }
        }
        Object.assign(g,fieldsOf(draft.data));
        if(!original&&Array.isArray(draft.invites)){invited.clear();for(const id of draft.invites)invited.add(id)}
        if(!rivalId)for(const [id,pos] of draft.positions)selectedPositions.set(id,pos);
        if(!original)startPlans=draft.inPlans;
        if(!rivalId&&startPlans)rivalId=draft.rival;
        recovered=true;
      }catch{warnDraft()}
    }
    resume();
    const cacheKey='metagame-v2-Modern15-meta';
    function useTC(data){
      const stamp=Date.parse(data?.checkedAt||data?.date);
      if(!Number.isFinite(stamp)||stamp<=Date.parse(g.tcDate||metaSnapshot.Modern15.checkedAt)||
        !Array.isArray(data.matchups)||!data.matchups.length||
        !data.matchups.every(m=>typeof m.name==='string'&&/^[a-z0-9_]{1,100}$/.test(m.art)&&Number.isFinite(m.meta)))return false;
      g.tcRows=data.matchups;g.tcDate=new Date(stamp).toISOString();
      return true;
    }
    try{useTC(JSON.parse(localStorage.getItem(cacheKey)))}catch{}
    function autosave(){
      const data=fieldsOf(g),snapshot=JSON.stringify(data);
      reflectChanges(snapshot);
      if(!editorId)return;
      try{
        if(localStorage.getItem(key)!==last){
          discard.hidden=true;
          status.textContent='El borrador cambió en otra pestaña. Recarga antes de continuar.';
          notice.hidden=false;return;
        }
        if(emptyNewList(data.deck)||(snapshot===initial&&(!privateDraft||JSON.stringify([...invited])===JSON.stringify(privateDraft.invites)))){
          if(last)localStorage.removeItem(key);
          last=null;discard.hidden=notice.hidden=true;return;
        }
        const draft={base,data,invites:[...invited],inPlans,rival:rivals(g)[current]?.id,positions:[...selectedPositions]};
        const previous=last&&JSON.parse(last);
        if(previous)delete previous.updated;
        if(JSON.stringify(previous)!==JSON.stringify(draft)){
          const state=JSON.stringify({...draft,updated:Date.now()});
          localStorage.setItem(key,state);
          last=state;
        }
        recovered=false;
        notice.hidden=true;
        discard.hidden=false;
      }catch{warnDraft()}
    }
    const back=()=>link(original?.id||'mis-guias','back',original?'← Volver al Sideboard':'← Mis Sideboards');
    const zones=[['main','Mainboard','out'],['sideboard','Sideboard','in']];
    let current=rivalId?rivals(g).findIndex(m=>m.id===rivalId):0;
    if(current<0&&recovered)current=0;
    if(current<0){
      app.append(back(),el('p','hint','Este rival ya no está en el Sideboard.'));
      return;
    }
    function saveButton(msg,validate=()=>{}){
      const save=button(original?'Guardar cambios':'Publicar Sideboard',async()=>{
        try{validate()}catch(e){msg.textContent=e.message;return}
        const error=planError(g);
        if(error){msg.textContent=error;return}
        save.disabled=true;
        const submitted=last,snapshot=JSON.stringify(fieldsOf(g));
        app.inert=true;
        try{
          const res=await api(original?'PUT':'POST',{id:original?.id,draftId:privateDraft?.id,updated:privateDraft?.updated,invites:original?undefined:[...invited],expectedSavedAt:original?base:undefined,name:g.name,format:g.format,cover:g.cover,customRivals:g.customRivals,rivalOrder:g.rivalOrder,plans:g.plans,deck:g.deck});
          try{if(submitted&&localStorage.getItem(key)===submitted)localStorage.removeItem(key)}catch{}
          if(res.sent!=null&&res.sent<invited.size)alert('Sideboard publicado. Algún jugador ya no está entre tus seguidos. Revisa los accesos en Añadir amigos al side.');
          if(original&&Number.isSafeInteger(res.savedAt)){
            base=res.savedAt;
            initial=snapshot;
            last=null;
            notice.hidden=true;
            msg.textContent='';
            autosave();
            await loadGuides();
            save.disabled=false;
          }else{
            await loadGuides();location.hash=res.id;
          }
        }catch(e){msg.textContent=e.message;save.disabled=false}
        finally{app.inert=false}
      },'create');
      saveControl=save;
      reflectChanges(JSON.stringify(fieldsOf(g)));
      return save;
    }
    let stockName='',listView='list';
    function setupStep(){
      const panel=el('div','side-setup'),title=el('h1','','Elige el nombre de tu mazo');
      const name=el('input'),hint=el('p','','Más adelante podrás modificarlo sin problema.');
      name.value=g.name;name.maxLength=60;name.placeholder='Nombre del mazo';
      name.setAttribute('aria-label',name.placeholder);
      hint.append(el('br'),'Es importante que elijas un nombre genérico para poder compararlo con otros decks similares, por ejemplo, es mejor nombrarlo como «Dimir Midrange» o «Dimir Murktide» que como «Frogtide».');
      hint.id='setup-help';name.setAttribute('aria-describedby',hint.id);
      const cards=el('div','format-cards'),choices=[];
      cards.setAttribute('role','group');cards.setAttribute('aria-label','Elige el formato');
      const icons={Modern:'Thought-Knot Seer',Modern15:'Liliana of the Veil',Legacy:'Lotus Petal',Pauper:'Galvanic Blast',Premodern:'Psychatog',Pioneer:'Gran-Gran',Standard:'Momo, Friendly Flier'};
      const next=button('Siguiente',()=>{
        if(next.disabled)return;
        g.name=name.value.trim();
        listStep();window.scrollTo(0,0);
        const heading=app.querySelector('h1');
        heading.tabIndex=-1;heading.focus({preventScroll:true});
      },'create setup-next');
      function update(){
        next.disabled=!name.value.trim()||!formats.includes(g.format);
        for(const choice of choices)choice.setAttribute('aria-pressed',String(choice.value===g.format));
      }
      name.oninput=()=>{g.name=name.value;update()};
      name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!next.disabled)next.click()};
      for(const f of formats){
        const choice=button('',()=>{g.format=f;update()},'format-card');
        choice.value=f;choice.setAttribute('aria-label',formatLabel(f));
        const img=el('img');img.src='meta/format-'+f+'.webp';img.alt=icons[f];
        choice.append(img,el('span','',formatLabel(f)));
        cards.append(choice);choices.push(choice);
      }
      update();
      panel.append(title,sharing(),name,hint,el('h2','','Elige el formato'),cards,next,notice);
      app.replaceChildren(back(),panel);
    }
    function listStep(){
      inPlans=false;
      app.replaceChildren();
      const heading=el('div','editor-heading'),metadata=el('div','deck-metadata'),imports=el('div','deck-imports');
      metadata.id='deck-metadata';
      imports.id='deck-imports';
      const identity=el('div','deck-identity'),title=el('h1'),name=el('input','deck-name');
      name.value=g.name;name.maxLength=60;name.placeholder='Nombre del mazo';
      name.setAttribute('aria-label','Nombre del mazo');
      name.oninput=()=>{g.name=name.value;autosave()};
      name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)name.blur()};
      name.onblur=()=>{name.value=g.name=name.value.trim();autosave()};
      const rename=button('',()=>name.focus(),'rename-deck');
      rename.title='Editar nombre del mazo';
      rename.setAttribute('aria-label',rename.title);
      title.append(name,rename);
      const cover=button('',chooseCover,'deck-cover choose-print');
      cover.setAttribute('aria-label','Elegir portada del mazo');
      cover.setAttribute('aria-haspopup','dialog');
      identity.append(cover,title);
      function coverNames(){
        return [...new Set([...g.deck.main,...g.deck.sideboard].map(c=>c.name))];
      }
      function showCover(){
        cover.value=g.cover;
        cover.title=g.cover?'Cambiar portada · '+g.cover:'Elige una carta de tu lista para la portada';
        cover.replaceChildren(g.cover?thumbnail(g.cover,false,deckPrint(g.deck,g.cover)):el('span','','+'));
      }
      function chooseCover(){
        hideCard();
        const cards=coverNames(),dialog=el('dialog','print-dialog cover-dialog');
        const bar=el('div','print-heading'),grid=el('div','print-grid');
        dialog.setAttribute('aria-label','Elegir portada del mazo');
        bar.append(el('h2','','Elige la portada'),dialogClose(dialog,'Cerrar ×','list'));
        dialog.append(bar,grid);
        if(!cards.length)dialog.append(el('p','hint','Añade cartas a la lista para elegir una portada.'));
        for(const n of cards){
          const pick=button('',()=>{
            g.cover=n;showCover();autosave();dialog.close();
          },'print-option cover-option');
          pick.setAttribute('aria-pressed',String(n===g.cover));
          pick.append(thumbnail(n,false,deckPrint(g.deck,n)),el('strong','',n));
          grid.append(pick);
        }
        dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
        dialog.onclose=()=>dialog.remove();
        document.body.append(dialog);openDialog(dialog);
      }
      const drawer=el('div','editor-options');
      drawer.append(metadata,imports);
      let expanded=false,slide;
      const toggle=button('Más opciones',()=>setOptions(!expanded,true),'imports-toggle');
      toggle.setAttribute('aria-controls',metadata.id+' '+imports.id);
      function setOptions(open,animate=false){
        expanded=open;
        toggle.setAttribute('aria-expanded',String(open));
        // Empty lists keep their import controls visible outside the animated area.
        const hasCards=!!(g.deck.main.length||g.deck.sideboard.length);
        const panel=hasCards?drawer:metadata;
        const motion=animate&&panel.animate&&window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
        const from=motion?panel.getBoundingClientRect().height:0;
        slide?.cancel();
        slide=null;
        panel.inert=!open;
        if(hasCards)metadata.inert=false;
        else drawer.inert=false;
        function finish(){
          metadata.hidden=!open;
          imports.hidden=!open&&hasCards;
          slide=null;
        }
        if(!motion){finish();return}
        metadata.hidden=imports.hidden=false;
        const to=open?panel.scrollHeight:0;
        slide=panel.animate([{height:from+'px'},{height:to+'px'}],{duration:260,easing:'ease-in-out'});
        slide.onfinish=finish;
      }
      heading.append(identity,toggle);
      const header=el('div','row edit-head'),actions=el('div','actions edit-navigation');
      actions.append(back());
      header.append(actions);
      app.append(header,heading);
      const format=el('div','deck-formats');
      format.setAttribute('role','group');
      format.setAttribute('aria-label','Formato');
      const formatButtons=formats.map(f=>{
        const option=button(formatLabel(f),()=>{
          if(f===g.format)return;
          if((g.customRivals.length||Object.keys(g.plans).length)&&!confirm('Cambiar el formato elimina los rivales personalizados y todos sus planes. ¿Continuar?'))return;
          g.format=f;g.plans={};g.customRivals=[];delete g.rivalOrder;current=0;
          markFormat();
          templates.hidden=!stockDecks[f]?.length;
          if(templates.open)fillTemplates();
          autosave();
        },'deck-format');
        option.value=f;format.append(option);return option;
      });
      function markFormat(){
        for(const option of formatButtons)option.setAttribute('aria-pressed',String(g.format===option.value));
      }
      markFormat();
      metadata.append(format);
      const {tools,reset,targets}=deckSearch(zones,change);
      const tokens=tokenPicker();
      const msg=el('p','feedback'),columns=el('div','plans deck-list');
      msg.setAttribute('role','status');
      targets.append(deckViewToggle(listView,value=>{listView=value;renderCards()}));
      function editPrint(name,printing){
        choosePrinting(name,printing,value=>{
          setDeckPrint(g.deck,name,value);
          paint();
        });
      }
      function editStack(zone,c,printing){
        hideCard();
        const dialog=el('dialog','card-dialog stack-dialog');
        dialog.setAttribute('aria-label',c.name);
        const count=el('strong','',String(c.quantity)),controls=el('div','stack-controls');
        count.setAttribute('aria-live','polite');
        function step(delta){
          const control=button(delta>0?'+':'−',()=>{
            if(change(zone,c.name,delta)===false)return;
            if(!c.quantity){dialog.close();return}
            count.textContent=String(c.quantity);
            plus.disabled=total(g.deck[zone])>=(zone==='main'?250:15);
          },'step');
          control.setAttribute('aria-label',(delta>0?'Añadir ':'Quitar ')+c.name);
          return control;
        }
        const plus=step(1);
        plus.disabled=total(g.deck[zone])>=(zone==='main'?250:15);
        controls.append(step(-1),count,plus,button('Elegir versión',()=>{
          dialog.close();editPrint(c.name,printing);
        }));
        dialog.append(dialogClose(dialog,'Cerrar ×','stack-close'),fullCard(c.name,printing),controls);
        dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
        dialog.onclose=()=>dialog.remove();
        document.body.append(dialog);openDialog(dialog);
      }
      function stackTools(zone,c,printing){
        const tools=el('div','stack-tools');
        function quickStep(delta){
          const control=button(delta>0?'+':'−',()=>{
            hideCard();
            change(zone,c.name,delta);
          },'stack-step');
          control.setAttribute('aria-label',(delta>0?'Añadir ':'Quitar ')+c.name);
          control.disabled=delta>0&&total(g.deck[zone])>=(zone==='main'?250:15);
          return control;
        }
        const art=button('',()=>{hideCard();editPrint(c.name,printing)},'choose-print');
        art.setAttribute('aria-label','Elegir versión de '+c.name);
        tools.append(quickStep(-1),art,quickStep(1));
        return tools;
      }
      const deckSummary=el('div','deck-summary');
      deckSummary.setAttribute('role','status');
      function paint(){
        updateDeckSummary(deckSummary,g.deck);
        tokens.update(g.deck);
        templates.open=false;paste.open=false;
        if(!coverNames().includes(g.cover))g.cover='';
        showCover();setOptions(!formats.includes(g.format));autosave();
        renderCards();
      }
      function renderCards(){
        columns.replaceChildren();
        columns.className=listView==='stacks'?'deck-stacks':'plans deck-list';
        if(listView==='stacks'){
          renderStacks(columns,g.deck,{open:editStack,tools:stackTools});
          return;
        }
        for(const [zone,title] of zones){
          const panel=el('div',zone==='main'?'board main':'board side'),rows=g.deck[zone];
          const cards=el('div','card-rows');
          panel.append(el('h2','',title+' · '+total(rows)));
          if(!rows.length)panel.append(el('p','hint','Añade cartas desde el buscador.'));
          for(const c of groupedRows(cards,rows)){
            const row=el('div','edit-row');
            const printing=deckPrint(g.deck,c.name);
            const card=el('div','edit-card'),img=thumbnail(c.name,false,printing);
            const choose=button('',()=>editPrint(c.name,printing),'choose-print');
            choose.title='Elegir versión de '+c.name;
            choose.setAttribute('aria-label',choose.title);
            img.title='';
            img.onerror=()=>{img.onerror=null;img.src=details(c.name)[1]};
            choose.append(img);
            card.append(choose,el('span','',c.name));
            bindCardHover(card,c.name,printing);
            row.append(card);
            for(const step of [-1,1]){
              const btn=button(step>0?'+':'−',()=>change(zone,c.name,step),'step');
              btn.setAttribute('aria-label',(step>0?'Añadir ':'Quitar ')+c.name);
              if(step>0)row.append(el('b','',c.quantity));
              row.append(btn);
            }
            cards.append(row);
          }
          panel.append(cards);
          columns.append(panel);
        }
      }
      function change(zone,n,step){
        if(step>0&&total(g.deck[zone])>=(zone==='main'?250:15)){msg.textContent='Has alcanzado el límite de esta sección.';return false}
        const printing=deckPrint(g.deck,n);
        adjust(g.deck[zone],n,step);
        if(printing)setDeckPrint(g.deck,n,printing);
        msg.textContent='';paint();
      }
      const templates=el('details','stock-picker'),summary=el('summary','','Nueva plantilla');
      const choices=el('div','stock-choices');
      templates.append(summary,choices);
      templates.hidden=!stockDecks[g.format]?.length;
      function fillTemplates(){
        choices.replaceChildren();
        const lists=stockDecks[g.format]||[];
        for(const [i,t] of lists.entries()){
          const pick=button('',()=>{
            const hasPlans=Object.keys(g.plans).length>0;
            if((g.deck.main.length||g.deck.sideboard.length||hasPlans)&&
              !confirm('¿Sustituir la lista actual por '+t.name+'?'+(hasPlans?' Se borrarán los cambios In y Out de tus emparejamientos.':'')))return;
            if(!name.value.trim()||name.value===stockName)name.value=t.name;
            stockName=t.name;
            g.name=name.value.trim();
            g.deck=structuredClone(t.deck);
            g.cover=t.cover;
            g.plans={};current=0;
            reset();
            paint();msg.textContent='';
            toggle.focus({preventScroll:true});
          },'stock-choice');
          const img=el('img'),label=el('span');
          const tournament=t.event.replace(/^MTGO\s+/i,'').replace(/\s*#\d+\b/g,'')
            .replace(/\s+@.*$|\s+\([^)]*(?:\)|\.\.\.)$/g,'')
            .replace(/\s*(?:-\s*)?\b(?:\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{2}W\d{2}|(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) \d{4})$/i,'').trim();
          img.src=t.art;img.alt='';img.loading='lazy';
          label.append(el('b','',t.name),el('small','',t.place+' · '+tournament));
          pick.append(el('span','stock-rank',String(i+1).padStart(2,'0')),img,label);
          choices.append(pick);
        }
      }
      templates.ontoggle=()=>{if(templates.open)fillTemplates()};
      const paste=el('details','stock-picker paste'),inputs=zones.map(([,title])=>{
        const area=el('textarea');area.placeholder=title+' · 4 Lightning Bolt';area.setAttribute('aria-label',title);return area;
      });
      paste.append(el('summary','','Importar una lista de texto'),...inputs,button('Importar lista',async()=>{
        try{
          const draft=parseDeckText(inputs[0].value,inputs[1].value);
          if(!draft.main.length)throw Error('Pega primero la lista principal.');
          await resolveCards(draft,t=>msg.textContent=t);
          if(g.deck.main.length&&!confirm('¿Sustituir la lista actual por la importada?'))return;
          g.deck=draft;stockName='';paint();msg.textContent='';
        }catch(e){msg.textContent=e.message}
      }));
      function validateList(){
        g.name=name.value.trim();
        if(!g.name){name.focus();throw Error('Escribe el nombre del mazo.')}
        if(!formats.includes(g.format)){setOptions(true);formatButtons[0].focus();throw Error('Elige un formato.')}
        checkDeck(g.deck);
        if(!g.cover){cover.focus();throw Error('Selecciona una carta de portada.')}
      }
      const next=button(original?'Editar emparejamientos':'Siguiente - Editar emparejamientos',()=>{
        try{
          validateList();
          planStep();window.scrollTo(0,0);
        }catch(e){msg.textContent=e.message}
      },'create edit-matchups next-matchups');
      next.prepend(document.querySelector('.brand svg').cloneNode(true));
      actions.append(next);
      if(!original||original.mine)actions.append(sharing());
      else app.append(sharing());
      if(!original)actions.append(savePrivate());
      header.append(saveActions(original?saveButton(msg,validateList):null));
      app.append(drawer,tools);
      imports.append(templates,paste);
      app.append(msg,deckSummary,columns,tokens.box,notice);
      paint();
    }
    function planStep(){
      inPlans=true;
      app.replaceChildren();
      const picker=el('div','rivals'),workspace=el('div','planner'),right=el('div','plan-right');
      const msg=el('p','feedback');
      msg.setAttribute('role','status');
      const save=saveButton(msg);
      const head=el('div','row edit-head');
      const navigation=el('div','actions edit-navigation');
      if(privateDraft)navigation.append(back());
      if(original){
        const backToDeck=link(original.id,'back','← Volver al Sideboard');
        backToDeck.onclick=e=>{
          if(!last&&JSON.stringify(fieldsOf(g))!==initial&&!confirm("No se pudo guardar el borrador. ¿Salir y perder los cambios?"))e.preventDefault();
        };
        navigation.append(backToDeck);
      }
      navigation.append(button('Editar lista',listStep));
      if(!original||original.mine)navigation.append(sharing());
      head.append(navigation,saveActions(save));
      if(g.format==='Modern15'&&app.isConnected){
        fetch('https://raw.githubusercontent.com/Easysideboard-mtg/Version1/metagame-data/Modern15.json')
          .then(res=>res.ok?res.json():null).then(data=>{
            if(!data?.meta||!strip.isConnected||dragged>=0)return;
            const selectedId=rivals(g)[current]?.id,oldOrder=rivals(g).map(r=>r.id).join(',');
            if(!useTC(data.meta))return;
            try{localStorage.setItem(cacheKey,JSON.stringify(data.meta))}catch{}
            const updated=rivals(g);
            if(oldOrder===updated.map(r=>r.id).join(','))return;
            current=Math.max(0,updated.findIndex(m=>m.id===selectedId));redraw();
          }).catch(()=>{});
      }
      const challengeData=g.format==='Modern15'?Promise.resolve([]):
        api('GET',null,'/api/challenges/'+g.format).catch(()=>challengeSnapshot[g.format]||[]);
      const strip=el('div','rival-strip');
      function slide(dir){
        const b=button(dir<0?'‹':'›',()=>picker.scrollBy({
          left:dir*picker.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
        }),'slide-rivals');
        b.setAttribute('aria-label',dir<0?'Rivales anteriores':'Rivales siguientes');
        return b;
      }
      strip.append(slide(-1),picker,slide(1));
      workspace.append(strip,right);
      app.append(head,el('h1','',g.name));
      if(original&&!original.mine)app.append(sharing());
      app.append(msg,workspace,notice);
      // Keep selection and plans attached to rival IDs, including when a tile crosses the selection.
      let dragged=-1,marker,scrollTimer;
      function clearDrag(){
        dragged=-1;
        clearInterval(scrollTimer);
        marker?.removeAttribute('data-insert');
        marker=null;
        picker.classList.remove('ordering');
      }
      function moveRival(from,to,keyboard=false){
        const ids=rivals(g).map(r=>r.id),selected=ids[current];
        if(from===to||from<0||to<0||to>=ids.length)return;
        ids.splice(to,0,ids.splice(from,1)[0]);
        g.rivalOrder=ids;
        current=ids.indexOf(selected);
        redraw();
        const moved=picker.children[to+1];
        if(keyboard)moved.focus({preventScroll:true});
        const bounds=picker.getBoundingClientRect(),box=moved.getBoundingClientRect();
        picker.scrollLeft+=Math.min(0,box.left-bounds.left)+Math.max(0,box.right-bounds.right);
      }
      function dragTarget(clientX){
        const tiles=Array.from(picker.children).slice(1);
        let target=tiles.findIndex(tile=>tile.getBoundingClientRect().right+3>=clientX);
        if(target<0)target=tiles.length-1;
        marker?.removeAttribute('data-insert');
        marker=tiles[target];
        if(target!==dragged)marker.setAttribute('data-insert',target<dragged?'before':'after');
        return target;
      }
      picker.ondragover=e=>{
        if(dragged<0)return;
        e.preventDefault();e.dataTransfer.dropEffect='move';
        const x=e.clientX,bounds=picker.getBoundingClientRect();
        dragTarget(x);
        clearInterval(scrollTimer);
        const delta=x<bounds.left+30?-12:x>bounds.right-30?12:0;
        if(delta)scrollTimer=setInterval(()=>{picker.scrollLeft+=delta;dragTarget(x)},30);
      };
      picker.ondragleave=e=>{
        if(!picker.contains(e.relatedTarget)){
          clearInterval(scrollTimer);marker?.removeAttribute('data-insert');
        }
      };
      picker.ondrop=e=>{
        if(dragged<0)return;
        e.preventDefault();
        const from=dragged,to=dragTarget(e.clientX);
        clearDrag();moveRival(from,to);
      };
      function rivalDialog(existing){
        const dialog=el('dialog','rival-dialog'),form=el('form');
        const title=existing?'Editar rival':'Añadir rival';
        dialog.setAttribute('aria-label',title);
        const name=el('input'),nameLabel=el('label','','Nombre del mazo rival');
        name.required=true;name.maxLength=60;name.placeholder='Ej. Mono Red Burn';name.value=existing?.name||'';
        nameLabel.append(name);
        const [card,options]=cardField();
        const cardLabel=el('label','','Carta de portada'),preview=el('img'),error=el('p','feedback');
        card.required=true;card.value=existing?.cover||'';
        cardLabel.append(card,options);
        error.setAttribute('role','status');
        const suggest=card.oninput;
        card.oninput=()=>{
          suggest();
          const cover=known.get(normalize(card.value));
          preview.hidden=!cover;
          if(cover){preview.alt=cover;preview.src=details(cover)[1]}
          error.textContent='';
        };
        card.oninput();
        const actions=el('div','actions');
        actions.append(dialogClose(dialog,'Cancelar'),el('button','create',existing?'Guardar rival':'Añadir rival'));
        form.append(el('h2','',title),nameLabel,cardLabel,preview,error,actions);
        form.onsubmit=e=>{
          e.preventDefault();
          const value=name.value.trim(),cover=known.get(normalize(card.value));
          if(!value){error.textContent='Escribe el nombre del mazo.';return}
          if(rivals(g).some(m=>m.id!==existing?.id&&m.name.toLowerCase()===value.toLowerCase())){
            error.textContent='Ya hay un rival con ese nombre.';return;
          }
          if(!cover){error.textContent='Elige una carta de las sugerencias en inglés.';return}
          if(existing)Object.assign(existing,{name:value,cover});
          else{
            const rival={id:'custom-'+crypto.randomUUID(),name:value,cover};
            g.customRivals.unshift(rival);
            g.rivalOrder?.unshift(rival.id);
            current=0;picker.scrollLeft=picker.scrollTop=0;
          }
          dialog.close();redraw();
        };
        dialog.onclose=()=>dialog.remove();
        dialog.append(form);document.body.append(dialog);openDialog(dialog);name.focus();
      }

      function redraw(){
        const refresh=[],labels=[];
        const x=picker.scrollLeft,y=picker.scrollTop;
        picker.replaceChildren();right.replaceChildren();
        const add=button('+',()=>rivalDialog(),'rival add-rival');
        add.title='Añadir mazo rival';add.setAttribute('aria-label',add.title);
        picker.append(add);
        const rivalsList=rivals(g);
        if(!rivalsList.length){
          autosave();
          msg.textContent='';save.disabled=false;
          right.append(el('p','hint','Pulsa + para añadir el primer rival de este formato.'));
          return;
        }
        const enemy=rivalsList[current],id=enemy.id;
        const entry=g.plans[id],split=isSplit(entry);
        const key=split?selectedPositions.get(id)||'play':'same';
        const plan=(split?entry[key]:entry)||{in:[],out:[]};
        const selector=el('div','board-toggle position-toggle');
        selector.setAttribute('role','group');
        selector.setAttribute('aria-label','Posición de juego');
        const modes=['same',...positions];
        for(const mode of modes){
          const choice=button(positionNames[mode],()=>changePosition(mode),'board-choice');
          choice.setAttribute('aria-pressed',String(mode===key));
          selector.append(choice);
        }
        const notes=el('textarea','pairing-notes');
        notes.placeholder='Añadir notas para el pairing...';
        notes.setAttribute('aria-label','Notas para el pairing');
        notes.maxLength=2000;notes.rows=2;
        notes.value=entry?.note||'';
        function keepNote(){
          if(notes.value.trim()){
            g.plans[id]??={in:[],out:[]};
            g.plans[id].note=notes.value;
          }else if(g.plans[id])delete g.plans[id].note;
        }
        notes.oninput=()=>{
          if(!split&&!notes.value.trim()&&g.plans[id]!==plan)delete g.plans[id];
          keepNote();autosave();labels[current]();
        };
        function changePosition(next){
          if(next===key)return;
          if(next==='same'){
            if(JSON.stringify(entry.play)!==JSON.stringify(entry.draw)&&
              !confirm('¿Usar '+positionNames[key]+' como plan común? Se sustituirá la otra posición.')){
              return;
            }
            if(entry[key])g.plans[id]=entry[key];
            else delete g.plans[id];
          }else if(!split){
            const common=g.plans[id]?{in:plan.in,out:plan.out}:null;
            g.plans[id]={play:common,draw:common?structuredClone(common):null};
          }
          keepNote();
          selectedPositions.set(id,next);
          // Keep the document tall while rebuilding the editor and measuring the picker.
          const top=window.scrollY;
          right.style.minHeight=right.offsetHeight+'px';
          redraw();
          right.style.minHeight='';
          if(window.scrollY!==top)window.scrollTo({top,behavior:'instant'});
          const active=right.querySelector('.position-toggle [aria-pressed=true]');
          if(active){
            active.parentElement.style.setProperty('--slide-from',modes.indexOf(key)*100+'%');
            active.focus({preventScroll:true});
          }
        }
        function storePlan(value){
          if(split)entry[key]=value;
          else if(value)g.plans[id]=value;
          else delete g.plans[id];
          keepNote();
          sync();
        }
        const reset=button('Restablecer este rival',()=>{
          if(split&&!confirm('¿Borrar ambas posiciones de este rival?'))return;
          delete g.plans[id];redraw();
        });
        const unchanged=button('Marcar sin cambios',()=>storePlan(plan));
        const toolbar=el('div','match-toolbar'),buttons=el('div','actions');
        buttons.append(reset,unchanged);
        const heading=el('h2','',enemy.name);
        const source=el('span','challenge-info');
        heading.append(source);
        function showChallenge(rows){
          const entry=recentChallenge(rows,enemy.name,g.format);
          source.replaceChildren();
          if(!entry){source.textContent='Sin lista de Challenge reciente';return}
          const view=external(el('a','list rival-list','Ver lista ↗'));
          view.href='https://www.mtggoldfish.com/deck/'+entry.id+'#paper';
          view.setAttribute('aria-label','Ver lista de '+enemy.name+' en otra pestaña');
          source.textContent='';
          source.append(view,el('small','',entry.event+' · '+entry.place+'º · '+entry.date.split('-').reverse().join('/')));
        }
        if(g.format==='Modern15'){
          source.remove();
        }else{
          showChallenge(challengeSnapshot[g.format]||[]);
          challengeData.then(showChallenge);
        }
        toolbar.append(heading,buttons,selector,notes);
        right.append(toolbar);
        if(g.customRivals.includes(enemy)){
          const actions=el('div','actions');
          actions.append(button('Editar rival',()=>rivalDialog(enemy)),button('Eliminar rival',()=>{
            if(!confirm('¿Eliminar este rival y su plan de cambios?'))return;
            g.customRivals.splice(g.customRivals.indexOf(enemy),1);
            if(g.rivalOrder)g.rivalOrder=g.rivalOrder.filter(key=>key!==id);
            delete g.plans[id];current=0;redraw();
          }));
          right.append(actions);
        }
        for(const [i,m] of rivalsList.entries()){
          const label=el('span');
          labels.push(()=>{
            const p=g.plans[m.id];
            const state=!p?'':planError({...g,plans:{[m.id]:p}})?'! ':
              planSides(p).some(side=>postSide(g.deck,side).warning)?'⚠ ':'✓ ';
            label.textContent=state+m.name;
          });
          labels[i]();
          const b=button('',()=>{current=i;redraw()},'rival');
          b.setAttribute('aria-pressed',String(i===current));
          b.draggable=true;
          b.title='Arrastra para reordenar · Alt + ← / →';
          b.onkeydown=e=>{
            if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
            e.preventDefault();moveRival(i,i+(e.key==='ArrowRight'?1:-1),true);
          };
          b.ondragstart=e=>{
            dragged=i;e.dataTransfer.effectAllowed='move';
            e.dataTransfer.setData('text/plain',m.id);
            picker.classList.add('ordering');
          };
          b.ondragend=clearDrag;
          const image=thumbnail(m.cover);image.draggable=false;
          b.append(image,label);picker.append(b);
        }
        picker.scrollLeft=x;picker.scrollTop=y;

        msg.className='feedback plan-feedback';
        const tip=el('p','hint');
        tip.setAttribute('role','status');
        function sync(){
          autosave();
          const {error,warning}=postSide(g.deck,plan);
          tip.textContent=error||warning||'↑ Añadir una copia · ↓ Devolverla';
          tip.className=error?'hint side-invalid':warning?'hint side-warning':'hint';
          msg.textContent=planError(g);
          save.disabled=!!msg.textContent;
          labels[current]();
          unchanged.disabled=!!(plan.in.length||plan.out.length);
          for(const paint of refresh)paint();
        }
        const targets=el('div','plan-targets'),cols=el('div','plan-cols');
        right.append(tip,targets,cols);
        const update=(k,n,step)=>{
          const rows=k==='in'?g.deck.sideboard:g.deck.main;
          const c=rows.find(c=>c.name===n);
          if(step>0&&(!c||c.quantity<=(plan[k].find(c=>c.name===n)?.quantity||0)))return;
          adjust(plan[k],n,step);
          storePlan(plan.in.length||plan.out.length?plan:null);
        };
        for(const [z,t,k] of zones){
          const label=k==='out'?'Out':'In';
          const col=el('div','move-col '+k+'-col'),drop=el('div','drop '+k+'-col');

          drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};
          drop.ondragleave=()=>drop.classList.remove('over');
          drop.ondrop=e=>{
            e.preventDefault();drop.classList.remove('over');
            const raw=e.dataTransfer.getData('text/plain');
            if(raw.startsWith(k+':'))update(k,raw.slice(k.length+1),1);
          };
          refresh.push(()=>{
            drop.replaceChildren();
            drop.append(el('b','','↑ '+label+' · '+total(plan[k])));
            for(const c of plan[k])drop.append(button(c.quantity+'× '+c.name+'  −',()=>update(k,c.name,-1),'chosen'));
          });
          targets.append(drop);
          col.append(el('h3','zone-title',t));
          for(const c of groupedRows(col,g.deck[z])){
            const row=el('div','plan-card'),text=el('span');
            const move=step=>()=>update(k,c.name,step);
            const b=button('',move(1),'piece');
            const img=thumbnail(c.name,false,deckPrint(g.deck,c.name));img.draggable=false;
            b.append(img,text);
            b.ondragstart=e=>e.dataTransfer.setData('text/plain',k+':'+c.name);
            const up=button('↑',move(1),'move-arrow move-'+k);
            const down=button('↓',move(-1),'move-arrow move-'+(k==='out'?'in':'out'));
            up.title='Añadir una copia de '+c.name+' a '+label;
            down.title='Retirar una copia de '+c.name+' de '+label;
            up.setAttribute('aria-label',up.title);
            down.setAttribute('aria-label',down.title);
            refresh.push(()=>{
              const chosen=plan[k].find(a=>a.name===c.name)?.quantity||0;
              const left=c.quantity-chosen;
              text.textContent=left+'× '+c.name;
              b.disabled=up.disabled=left<=0;
              b.draggable=left>0;
              down.disabled=chosen===0;
              if(chosen)row.setAttribute('data-moved',k);
              else row.removeAttribute('data-moved');
            });
            row.append(b,up,down);
            col.append(row);
          }
          cols.append(col);
        }
        sync();
      }
      redraw();
      // Reveal the selected tile inside the picker without scrolling the page.
      const tile=picker.querySelector('[aria-pressed="true"]');
      if(tile&&current>0){
        const box=picker.getBoundingClientRect(),rect=tile.getBoundingClientRect();
        picker.scrollLeft+=rect.left-box.left+(rect.width-picker.clientWidth)/2;
        picker.scrollTop+=rect.top-box.top+(rect.height-picker.clientHeight)/2;
      }
    }
    if(startPlans&&(recovered||privateDraft)){
      try{checkDeck(g.deck);if(!g.name.trim()||!g.cover)startPlans=false}catch{startPlans=false}
    }
    if(startPlans)planStep();else if(!original&&!recovered&&!privateDraft)setupStep();else listStep();
  }
  const signature = {
  "boros-energy": "Guide of Souls",
  "affinity": "Emry, Lurker of the Loch",
  "dimir-midrange": "Murktide Regent",
  "ruby-storm": "Ruby Medallion",
  "amulet-titan": "Amulet of Vigor",
  "eldrazi-tron": "Karn, the Great Creator",
  "esper-blink": "Phelia, Exuberant Shepherd",
  "izzet-prowess": "Monastery Swiftspear",
  "rakdos-midrange": "Detective's Phoenix",
  "goryo-s-vengeance": "Goryo's Vengeance",
  "grixis-reanimator": "Persist",
  "living-end": "Living End",
  "neobrand": "Neoform",
  "boros-ponza": "Blood Moon",
  "mono-black-midrange": "Sheoldred, the Apocalypse",
  "jeskai-energy": "Galvanic Discharge",
  "izzet-steel-cutter": "Cori-Steel Cutter",
  "domain-zoo": "Territorial Kavu",
  "yawgmoth": "Yawgmoth, Thran Physician",
  "belcher": "Goblin Charbelcher"
};
  const cardNames = [
  "Guide of Souls",
  "Emry, Lurker of the Loch",
  "Murktide Regent",
  "Ruby Medallion",
  "Amulet of Vigor",
  "Karn, the Great Creator",
  "Phelia, Exuberant Shepherd",
  "Monastery Swiftspear",
  "Detective's Phoenix",
  "Goryo's Vengeance",
  "Persist",
  "Living End",
  "Neoform",
  "Blood Moon",
  "Sheoldred, the Apocalypse",
  "Galvanic Discharge",
  "Cori-Steel Cutter",
  "Territorial Kavu",
  "Yawgmoth, Thran Physician",
  "Goblin Charbelcher",
  "Glistening Deluge",
  "Fatal Push",
  "Thoughtseize",
  "Nihil Spellbomb",
  "Vexing Bauble",
  "Meltdown",
  "Street Wraith",
  "Mishra's Bauble",
  "Ob Nixilis, the Adversary",
  "Inquisition of Kozilek",
  "Lightning Bolt",
  "Unholy Heat",
  "Obsidian Charmaw",
  "Bloodstained Mire",
  "Fear of Missing Out",
  "Swamp",
  "Marsh Flats",
  "Nethergoyf",
  "Dark Matter Manipulator",
  "Raucous Theater",
  "Troll of Khazad-d\u00fbm",
  "Verdant Catacombs",
  "Blood Crypt",
  "Polluted Delta",
  "Mountain",
  "Moonshadow"
];
  const artists = [
  "Ryan Valle",
  "Livia Prima",
  "Lucas Graciano",
  "Daniel Ljunggren",
  "Warren Mahy",
  "Wisnu Tan",
  "Rudy Siswanto",
  "Gabor Szikszai",
  "Deruchenko Alexander",
  "Randy Vargas",
  "Milivoj Ćeran",
  "Greg Staples",
  "Bram Sels",
  "Franz Vohwinkel",
  "Chris Rahn",
  "Zoltan Boros",
  "Xabi Gaztelua",
  "E. M. Gist",
  "Mark Winters",
  "Jesper Ejsing",
  "Anastasia Balakchina",
  "Eric Deschamps",
  "Aleksi Briclot",
  "Franz Vohwinkel",
  "Tony Foti",
  "Donato Giancola",
  "Jim Pavelec",
  "Chippy",
  "Yongjae Choi",
  "Tomasz Jedruszek",
  "Milivoj Ćeran",
  "Kari Christensen",
  "Lucas Graciano",
  "Bruce Brenneise",
  "John Stanko",
  "Maojin Lee",
  "Izzy",
  "Xavier Ribeiro",
  "Steven Belledin",
  "Sergey Glushakov",
  "Simon Dominic",
  "Vance Kovacs",
  "Jonas De Ro",
  "Chris Ostrowski",
  "VEN",
  "Olivier Bernard"
];
  function choosePrinting(name,current,apply,description='Elige la edición para todas las copias de esta carta en tu lista.'){
    hideCard();
    const modal=el('dialog','print-dialog'),top=el('div','print-heading');
    const status=el('p','hint'),grid=el('div','print-grid'),controller=new AbortController();
    const close=dialogClose(modal,'Cerrar ×','list');
    const reset=button('Usar versión predeterminada',()=>{modal.close();apply(null)},'list');
    const more=button('Ver más versiones',load,'list');
    const search=el('input','print-search'),options=[];
    search.type='search';search.placeholder='Buscar edición…';
    search.setAttribute('aria-label','Buscar edición');
    search.autocomplete='off';
    top.append(el('h2','',name),close,search);
    modal.setAttribute('aria-label','Elegir versión de '+name);
    status.setAttribute('role','status');
    modal.append(top,el('p','hint',description),reset,grid,status,more);
    modal.onclose=()=>{controller.abort();modal.remove()};
    modal.onclick=e=>{
      if(e.target!==modal)return;
      const r=modal.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
    };
    document.body.append(modal);openDialog(modal);
    let page=1,loading=false,hasMore=true,failed=false,timer;
    controller.signal.addEventListener('abort',()=>clearTimeout(timer));
    search.oninput=()=>{modal.scrollTop=0;filterEditions()};
    function filterEditions(){
      clearTimeout(timer);
      const query=normalize(search.value);
      const matches=options.filter(item=>item.key.includes(query)||item.code===query);
      grid.replaceChildren(...matches.map(item=>item.option));
      if(loading||failed)return;
      if(query&&hasMore){
        status.textContent='Buscando más ediciones…';
        more.hidden=true;
        timer=setTimeout(load,300);
        return;
      }
      more.hidden=!hasMore;
      status.textContent=matches.length?'':query?'No se encontraron ediciones.':'No hay versiones físicas disponibles.';
    }
    async function load(){
      if(loading||controller.signal.aborted)return;
      loading=true;failed=false;
      more.hidden=true;status.textContent='Buscando versiones en Scryfall…';
      try{
        const exact=(details(name)[0]||name).split(' // ')[0].replaceAll('"','');
        const q='!"'+exact+'" game:paper -is:extra';
        const params=new URLSearchParams({q,unique:'prints',order:'released',page:String(page)});
        const response=await fetch('https://api.scryfall.com/cards/search?'+params,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),referrerPolicy:'no-referrer'});
        if(!response.ok)throw Error();
        const result=await response.json();
        if(controller.signal.aborted)return;
        for(const card of result.data){
          const print=paperPrinting(card,exact);
          if(!print)continue;
          const option=button('',()=>{modal.close();apply(print)},'print-option');
          const image=el('img');
          image.alt=card.name;image.loading='lazy';
          image.src=printImage(print.id,'normal');
          option.setAttribute('aria-pressed',String(print.id===current?.id));
          option.append(image,el('strong','',card.set_name));
          options.push({option,key:normalize(card.set_name),code:print.set});
        }
        page++;
        hasMore=result.has_more;loading=false;
        more.textContent='Ver más versiones';
        filterEditions();
      }catch{
        if(controller.signal.aborted)return;
        loading=false;failed=true;
        status.textContent='No se pudieron cargar las versiones. Puedes conservar la actual.';
        more.textContent='Reintentar';more.hidden=false;
      }
    }
    load();
  }
  function artworkURL(name,printing){
    if(printing)return printImage(printing.id);
    if(!name)return '';
    if(/^meta\/tc-[a-z0-9_]+\.webp$/.test(name))return name;
    const i=cardNames.indexOf(name), j=references.findIndex(d=>d.cover===name);
    return i>=0?'art/'+i+'.webp':j>=0?'art/'+(46+j)+'.webp':details(name)[1];
  }
  function thumbnail(name,label=false,printing){
    const img=el('img','thumb');
    img.src=artworkURL(name,printing);
    img.loading='lazy';
    if(img.src&&/^meta\/tc-[a-z0-9_]+\.webp$/.test(name)){
      img.alt='';
      img.onerror=()=>{img.onerror=null;img.src='duelist.webp'};
      return img;
    }
    img.alt=label?name:'';
    img.title=printing?name+' · '+printing.set.toUpperCase()+' #'+printing.number:name+' · '+(artists[cardNames.indexOf(name)]||catalog[name]?.[2]||'');
    img.decoding='async';
    img.onerror=()=>{
      if(!printing){img.remove();return}
      img.onerror=()=>img.remove();img.src=artworkURL(name);
    };
    return img;
  }
  function catalogCopy(d){
    const copy={format:d.format,deck:d.data.deck,cover:d.cover,plans:{}};
    const byName=new Map(rivals(copy).map(r=>[r.name,r.id]));
    for(const m of d.data.matchups){
      if(m.pending)continue;
      const id=byName.get(m.name);
      if(!id)throw Error('No se pudo identificar al rival '+m.name+'.');
      copy.plans[id]=isSplit(m)?{play:m.play,draw:m.draw}:{in:m.in,out:m.out};
    }
    return copy;
  }
  function duplicateSideboard(d){
    if(!username){location.hash='login/'+d.id+'/duplicar';return}
    const dialog=el('dialog','rival-dialog'),form=el('form');
    const title='Duplicar Sideboard en mi perfil';
    dialog.setAttribute('aria-label',title);
    const label=el('label','','Nombre de la copia'),name=el('input');
    name.required=true;name.maxLength=60;name.value='Copia de '+d.name.slice(0,51);
    label.append(name);
    const actions=el('div','actions'),save=el('button','create','Guardar copia'),msg=el('p','feedback');
    msg.setAttribute('role','status');
    actions.append(dialogClose(dialog,'Cancelar'),save);
    form.append(el('h2','',title),label,el('p','hint','La copia será pública con tu alias. Los cambios que hagas no afectarán al original.'),msg,actions);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(save.disabled)return;
      if(!name.value.trim()){msg.textContent='Escribe un nombre para la copia.';return}
      save.disabled=true;
      try{
        const {format,deck,plans,customRivals,rivalOrder,cover}=d.raw||catalogCopy(d);
        const copy=await api('POST',{name:name.value.trim(),format,deck,plans,customRivals,rivalOrder,cover:cover||deck.main[0].name});
        await loadGuides();
        dialog.close();location.hash=copy.id;
      }catch(err){msg.textContent=err.message;save.disabled=false}
    };
    dialog.onclose=()=>dialog.remove();
    dialog.append(form);document.body.append(dialog);openDialog(dialog);name.focus();name.select();
  }
  function editMatchups(d,m){
    const path='editar/'+d.id+'/emparejamientos';
    const edit=link(m?path+'/'+m.id:path,'create edit-matchups',m?'Editar emparejamiento':'Editar emparejamientos');
    edit.prepend(document.querySelector('.brand svg').cloneNode(true));
    return edit;
  }
  function previewSwaps(a,m){
    if(m.pending)return;
    if(isSplit(m)){
      for(const key of positions){
        a.append(el('span','mini-position',positionNames[key]));
        previewSwaps(a,m[key]);
      }
      return;
    }
    if(!m.in.length&&!m.out.length){
      a.append(el('span','mini-empty','Sin cambios'));
      return;
    }
    const preview=el('span','mini-swaps');
    for(const zone of ['in','out']){
      const group=el('span','mini-group mini-'+zone);
      group.append(el('span','mini-label',zone.toUpperCase()));
      for(const c of m[zone]){
        const tile=el('span','mini-card'),img=thumbnail(c.name,false,deckPrint(data.deck,c.name));
        tile.title=c.quantity+'× '+c.name;
        tile.setAttribute('aria-label',tile.title);
        img.title='';
        img.onerror=()=>{tile.textContent=tile.title;tile.classList.add('missing-art')};
        tile.append(img,el('span','',c.quantity));
        bindCardHover(tile,c.name,deckPrint(data.deck,c.name));
        group.append(tile);
      }
      preview.append(group);
    }
    a.append(preview);
  }
  function comparison(d,otherId){
    const path='comparar/'+d.id;
    const choices=comparisonChoices(d,decks);
    const other=choices.find(row=>row.deck.id===otherId)?.deck;
    function author(x){
      const label=el('small','',(x.mine&&!x.coauthors?.length?'Tu lista':authorNames(x))+' · '+formatLabel(x.format));
      return x.personal?identify(label,x.author,x.raw.authorId,x.raw.avatar):label;
    }
    app.append(link(d.id,'back','← '+templateTitle(d)),el('h1','','Comparar Sideboards'));
    if(!other){
      if(account)app.append(el('p','hint',account));
      if(!choices.length){
        app.append(el('p','hint','No hay otros Sideboards con al menos un 70 % de coincidencia en el nombre.'));
        return;
      }
      app.append(el('h2','','Sideboards similares a '+d.name));
      const list=el('div','compare-choices');
      for(const {deck:x,score} of choices){
        const a=link(path+'/'+x.id,'compare-choice');
        const img=el('img');img.src=x.art;img.alt='';img.loading='lazy';
        const text=el('div');
        text.append(el('b','',x.name),author(x),
          el('small','',Math.floor(score)+' % de coincidencia · '+(x.raw?.planCount??x.data.matchups.filter(m=>!m.pending).length)+' emparejamientos preparados'));
        a.append(img,text,el('span','','›'));list.append(a);
      }
      app.append(list);
      return;
    }
    const pairs=comparePlans(d.data.matchups,other.data.matchups);
    const tools=el('div','compare-tools'),search=el('input'),filter=el('select');
    search.type='search';search.placeholder='Buscar rival…';search.setAttribute('aria-label','Buscar rival');
    filter.setAttribute('aria-label','Filtrar emparejamientos');
    for(const [key,text] of [['all','Todos'],['diff','Solo diferencias'],['same','Iguales'],['missing','Sin comparar']]){
      const option=el('option','',text);option.value=key;filter.append(option);
    }
    tools.append(search,filter,link(path,'list','Cambiar lista'));
    const labels=el('div','compare-head'),results=el('div','compare-results');
    labels.append(el('span','','Carta'));
    for(const x of [d,other]){
      const label=el('div');
      label.append(author(x),el('strong','',x.name));
      labels.append(label);
    }
    app.append(el('p','hint','El número resaltado indica cuántas copias usa esa lista. El + muestra cuántas lleva de más.'),tools,labels,results);
    function render(){
      results.replaceChildren();
      const query=normalize(search.value||'');
      for(const pair of pairs){
        const {name,plans,ready,different,rows}=pair;
        const state=!ready?'missing':different?'diff':'same';
        if(!normalize(name).includes(query)||(filter.value&&filter.value!=='all'&&filter.value!==state))continue;
        const group=el('article','compare-pair'),title=el('div','compare-title');
        const rival=plans[0]||plans[1];
        title.append(thumbnail(rival.cover||signature[rival.id]),el('h2','',name),
          el('small','state-'+state,!ready?'Sin comparar':different?'Diferencias':'Iguales'));
        group.append(title);
        if(plans.some(p=>!p||p.pending||(!p.in.length&&!p.out.length))){
          const status=el('div','compare-line compare-status');
          status.append(el('span','','Estado'));
          for(const p of plans)status.append(el('span','',!p?'Sin rival':p.pending?'Pendiente':(!p.in.length&&!p.out.length)?'Sin cambios':'Preparado'));
          group.append(status);
        }
        for(const zone of ['in','out']){
          const cards=rows.filter(r=>r.zone===zone&&(filter.value!=='diff'||r.delta));
          if(!cards.length)continue;
          const part=el('div','compare-zone mini-'+zone);
          part.append(el('h3','',zone.toUpperCase()));
          for(const {name,counts,delta} of cards){
            const row=el('div','compare-line'),card=el('div','compare-card');
            const printing=deckPrint(d.data.deck,name)||deckPrint(other.data.deck,name);
            const img=thumbnail(name,false,printing);img.title='';
            card.append(img,el('span','',name));bindCardHover(card,name,printing);
            row.append(card);
            counts.forEach((count,i)=>{
              const extra=i?-delta:delta;
              const cell=el('div',extra>0?'compare-extra':'',count?count+'×':'—');
              if(extra>0)cell.append(el('small','','+'+extra));
              row.append(cell);
            });
            part.append(row);
          }
          group.append(part);
        }
        results.append(group);
      }
      if(!results.firstChild)results.append(el('p','hint','No hay emparejamientos con estos filtros.'));
    }
    search.oninput=filter.onchange=render;render();
  }
  function previewStars(stats){
    const group=el('span','preview-stars');
    const average=stats.ratingCount?stats.rating:0;
    group.setAttribute('aria-hidden','true');
    for(let i=0;i<5;i++){
      const star=el('span');
      star.style.setProperty('--fill',Math.round(Math.max(0,Math.min(1,average-i))*100)+'%');
      group.append(star);
    }
    return group;
  }
  function deckSummary(stats){
    const summary=el('p','preview-summary');
    const views=stats.views||0;
    summary.append(previewStars(stats),el('span','',ratingText(stats).replace('★ ','')+' · '+views+(views===1?' visita':' visitas')));
    return summary;
  }
  function ratingText(state){
    return state.ratingCount?'★ '+state.rating.toLocaleString('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1})+' ('+state.ratingCount+')':'Sin valorar';
  }
  function ratingBox(d){
    const box=el('div','rating'),stars=el('div','stars'),summary=el('small'),notice=el('small','rating-note');
    stars.setAttribute('role','group');stars.setAttribute('aria-label','Valorar de 1 a 5 estrellas');
    notice.setAttribute('role','status');
    let state=d.personal?d.raw:{},busy=false,changed=false;
    const buttons=[1,2,3,4,5].map(score=>{
      const b=button('★',async()=>{
        if(!username){location.hash='login/'+d.id;return}
        if(busy)return;
        busy=true;notice.textContent='';
        try{
          const result=await api('POST',{id:d.id,score},'/api/rating');
          changed=true;Object.assign(state,result);
          if(!d.personal)Object.assign(deckStats(d),{rating:result.rating,ratingCount:result.ratingCount});
          paint();
        }catch(e){notice.textContent=e.message}
        finally{busy=false}
      },'star');
      b.title=score+(score===1?' estrella':' estrellas');
      b.setAttribute('aria-label',b.title);
      b.onmouseenter=b.onfocus=()=>fill(score);
      stars.append(b);
      return b;
    });
    function fill(value){
      buttons.forEach((b,i)=>b.className='star'+(i<value?' lit':''));
    }
    function paint(){
      fill(state.myRating??(state.ratingCount?Math.round(state.rating):-1));
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===state.myRating)));
      summary.textContent=ratingText(state);
      if(state.myRating!=null)notice.textContent='Tu valoración · '+state.myRating+'/5';
    }
    stars.onmouseleave=stars.onfocusout=paint;
    box.append(stars,summary,notice);paint();
    if(!d.personal)api('GET',null,'/api/rating?id='+encodeURIComponent(d.id)).then(result=>{
      if(!changed){state=result;paint()}
    }).catch(()=>{if(!changed)summary.textContent='Valoración no disponible'});
    return box;
  }
  function tokenPicker(){
    const box=el('details','stock-picker token-picker'),summary=el('summary'),grid=el('div','token-grid');
    box.append(summary,grid);
    function update(deck){
      const tokens=deckTokens(deck);
      box.hidden=!deck.main.length&&!deck.sideboard.length;
      summary.textContent='Tokens ('+tokens.length+')';
      function render(){
        grid.replaceChildren();
        if(!tokens.length)grid.append(el('p','hint','Scryfall no indica fichas para esta lista.'));
        for(const {title,stats,id,path,sources} of tokens){
          const token=external(el('a','token-item')),img=el('img');
          token.href='https://scryfall.com/card/'+path;
          img.alt='';img.loading='lazy';img.decoding='async';
          img.src='https://cards.scryfall.io/normal/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg';
          img.onerror=()=>img.remove();
          token.append(img,el('b','',[title,stats].filter(Boolean).join(' · ')));
          for(const zone of ['Mainboard','Sideboard']){
            const names=sources.filter(s=>s.zone===zone).map(s=>s.name);
            if(names.length)token.append(el('small','',zone+' · '+names.join(', ')));
          }
          grid.append(token);
        }
      }
      box.ontoggle=()=>{if(box.open)render()};
      if(box.open)render();
    }
    return {box,update};
  }
  function downloadActions(d,list=false){
    const actions=el('div','list-actions');
    const download=button('Descargar',()=>chooseDownload(d,list),'pdf-download');
    if(!list)sideIcon(download,'download');
    const send=button('Exportar a decklist.org',()=>exportDecklist(d),'decklist-export');
    for(const action of [download,send])action.setAttribute('aria-haspopup','dialog');
    actions.append(download,send);
    return actions;
  }
  function exportDecklist(d){
    const dialog=el('dialog','decklist-dialog'),form=el('form');
    const title=el('h2','','Exportar a decklist.org');
    title.id='decklist-title';dialog.setAttribute('aria-labelledby',title.id);
    const fields={};
    for(const [key,labelText,autocomplete] of [
      ['firstname','Nombre','given-name'],['lastname','Apellidos','family-name'],
      ['event','Nombre del evento','off'],['eventdate','Fecha del evento','off']
    ]){
      const label=el('label','',labelText),input=el('input');
      input.type=key==='eventdate'?'date':'text';
      input.autocomplete=autocomplete;
      fields[key]=input;
      label.append(input);form.append(label);
    }
    for(const key of ['firstname','lastname']){
      const input=fields[key];
      if(!loading)input.value=profileInfo[key]||'';
      else{
        let edited=false;
        input.oninput=()=>{edited=true};
        profileReady.then(()=>{if(input.isConnected&&!edited&&!input.value)input.value=profileInfo[key]||''});
      }
    }
    const actions=el('div','actions');
    actions.classList.add('export-options');
    const deckOnly=el('button','list','Solo mazo');
    const withData=el('button','create','Exportar con datos');
    deckOnly.type=withData.type='submit';
    actions.append(dialogClose(dialog,'Cancelar','pdf-cancel'),deckOnly,withData);
    form.append(actions);
    form.onsubmit=e=>{
      e.preventDefault();
      const url=new URL(decklistURL(d));
      if(e.submitter===withData){
        for(const [key,input] of Object.entries(fields)){
          const value=input.value.trim();
          if(value)url.searchParams.set(key,value);
        }
      }
      window.open(url.href,'_blank','noopener,noreferrer');
      dialog.close();
    };
    const note=el('p','hint');
    note.setAttribute('role','status');
    form.append(button('Copiar datos opcionales',async()=>{
      const text=Object.values(fields).map(input=>input.value.trim()).filter(Boolean).join('\n');
      if(!text){note.textContent='No hay datos que copiar.';return}
      try{await navigator.clipboard.writeText(text);note.textContent='Datos copiados. Pégalos en Decklist.org.'}
      catch{note.textContent='Copia los campos manualmente.'}
    }),note);
    dialog.append(title,el('p','','Todos los campos son opcionales. «Exportar con datos» incluye lo que rellenes en el enlace a Decklist.org, que puede quedar en el historial y los registros del sitio. «Solo mazo» envía únicamente la lista y su título.'),form);
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);openDialog(dialog);
  }
  function chooseDownload(d,list=false){
    const dialog=el('dialog','pdf-picker');
    const title=el('h2','','¿Cómo quieres descargarlo?');
    title.id='pdf-picker-title';
    dialog.setAttribute('aria-labelledby',title.id);
    dialog.append(title);
    if(list||d.template||!d.data.matchups.length){
      const txt=el('a','pdf-option txt-download','Descargar TXT');
      txt.href='data:text/plain;charset=utf-8,'+encodeURIComponent(deckText(d.data.deck));
      txt.download=(formatLabel(d.format)+'-'+d.name).replace(/[^\p{L}\p{N}-]+/gu,'_')+'.txt';
      txt.onclick=()=>dialog.close();
      dialog.append(txt);
    }else for(const [label,interactive] of [['A4 para imprimir',false],['PDF interactivo para el móvil',true]]){
      const option=button(label,async()=>{
        let art;
        if(interactive){
          option.disabled=true;
          option.textContent='Preparando ilustraciones…';
          const controller=new AbortController();
          dialog.addEventListener('close',()=>controller.abort(),{once:true});
          art=await guideArtwork(d,key=>key===d?d.art:typeof key==='string'?artworkURL(key,deckPrint(d.data.deck,key)):artworkURL(key.cover||signature[key.id]),controller.signal);
          if(!dialog.open)return;
        }
        downloadGuide(d,interactive,art);
        dialog.close();
      },'pdf-option');
      dialog.append(option);
    }
    dialog.append(dialogClose(dialog,'Cancelar','pdf-cancel'));
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);openDialog(dialog);
  }
  function showCommunityStats(d,opponents,position,container){
    const section=el('section','swap-stats peer-stats');
    section.setAttribute('aria-live','polite');
    container.append(section);
    const number=new Intl.NumberFormat('es-ES',{maximumFractionDigits:2});
    const percent=new Intl.NumberFormat('es-ES',{style:'percent',maximumFractionDigits:1});
    const countLabel=n=>n+(n===1?' lista':' listas');
    function breakdown(row){
      const current=atPosition(d.data.matchups.find(m=>m.id===row.id),position);
      const box=el('div','peer-detail'),select=el('select'),groups=el('div','peer-groups');
      select.setAttribute('aria-label','Comparar contra '+row.name);
      const all=el('option','','Todas las listas similares ('+row.lists+')');
      all.value='';select.append(all);
      row.peers.forEach(({deck},i)=>{
        const option=el('option','',deck.name+' · '+authorNames(deck));
        option.value=String(i);select.append(option);
      });
      function update(){
        const individual=select.value!=='';
        const peers=individual?[row.peers[Number(select.value)]]:row.peers;
        groups.replaceChildren();
        const chosen=individual?peers[0].deck:null;
        selectedAuthor.replaceChildren();
        if(chosen?.personal)selectedAuthor.append(credits(chosen));
        for(const zone of ['in','out']){
          const group=el('div'),heading=el('div','peer-card peer-label');
          heading.append(el('b','stat-'+zone.toUpperCase(),zone.toUpperCase()),el('span','',d.mine?'Tu lista':'Esta lista'),el('span','',individual?'Otra lista':'Media'));
          if(!individual)heading.append(el('span','','Listas'));
          group.append(heading);
          for(const c of peerCards(current,peers,zone)){
            const line=el('div','peer-card'),name=el('div','peer-name');
            const printing=deckPrint(d.data.deck,c.name);
            name.append(thumbnail(c.name,false,printing),el('span','',c.name));bindCardHover(name,c.name,printing);
            line.append(name,el('b',c.count>c.average?'peer-extra':'',String(c.count)),el('b',c.average>c.count?'peer-extra':'',number.format(c.average)));
            if(!individual)line.append(el('small','',c.used+'/'+peers.length));
            group.append(line);
          }
          groups.append(group);
        }
        groups.className='peer-groups'+(individual?' individual':'');
      }
      const selectedAuthor=el('div','selected-author');
      select.onchange=update;select.value='';update();
      box.append(select,selectedAuthor,groups,link(d.id+'/'+row.id,'source','Ver emparejamiento →'));
      return box;
    }

    function draw(){
      const title=el('h2','','Comparativa por rival');
      section.replaceChildren(title);
      if(loadingCommunity||account){
        section.append(el('p','hint',loadingCommunity?'Cargando listas…':account));
        return;
      }
      const result=communityStats(d,opponents,decks,position);
      if(!result.rows.length){
        section.append(el('p','hint','Todavía no hay otras listas de nombre similar en '+formatLabel(d.format)+' con rivales en común.'));
        return;
      }
      title.append(el('small','',countLabel(result.lists)));
      const table=el('table'),head=el('thead'),headers=el('tr'),body=el('tbody');
      for(const text of ['Rival',d.mine?'Tu IN':'IN','Media IN','Similitud'])headers.append(el('th','',text));
      head.append(headers);
      for(const row of [result,...result.rows]){
        const summary=row===result;
        const tr=el('tr'),label=el('th');
        let expanded;
        label.scope='row';
        if(summary)label.textContent='Media por rival';
        else{
          expanded=el('tr','peer-expanded');expanded.hidden=true;
          const cell=el('td');cell.colSpan=4;expanded.append(cell);
          expanded.id='peer-detail-'+result.rows.indexOf(row);
          const entry=button('',()=>{
            if(!cell.firstChild)cell.append(breakdown(row));
            expanded.hidden=!expanded.hidden;
            entry.setAttribute('aria-expanded',String(!expanded.hidden));
          },'peer-rival'),text=el('span','',row.name);
          entry.setAttribute('aria-controls',expanded.id);
          entry.setAttribute('aria-expanded','false');
          tr.className='peer-toggle';
          tr.onclick=e=>{if(!entry.contains(e.target))entry.click()};

          const art=el('span','stat-art');
          art.append(thumbnail(row.cover||signature[row.id]));
          text.append(el('small','',countLabel(row.lists)));
          entry.append(art,text);label.append(entry);
        }
        const score=el('td','peer-score',percent.format(row.similarity));
        score.style.setProperty('--score',row.similarity*100+'%');
        score.style.setProperty('--tone','hsl('+Math.round(112*row.similarity)+' 90% 64%)');
        tr.append(label,el('td','',number.format(row.count)),el('td','',number.format(row.average)),score);
        body.append(tr);
        if(expanded)body.append(expanded);
      }
      table.append(head,body);section.append(table);
      const info=el('details','peer-info');
      info.append(el('summary','','Cómo se calcula'),el('p','','Se comparan las copias que entran contra cada rival en otras listas del mismo formato con al menos un 80 % de coincidencia en el nombre. «Sin cambios» cuenta como cero. Los planes pendientes quedan fuera. La similitud divide la cifra menor entre la mayor. La primera fila promedia los rivales comparados, con el mismo peso para cada uno. Al abrir un rival, la media por carta incluye las listas que no la usan. La columna «Listas» indica cuántas la usan.'));
      section.append(info);
    }
    draw();
  }
  function showStats(d){
    const select=positionSelect('play'),container=el('div','position-stats');
    app.append(select,container);
    function paint(){
      select.hidden=!d.data.matchups.some(isSplit)&&!decks.some(x=>x.format===d.format&&x.data.matchups.some(isSplit)&&
        similarArchetypes(archetypeKey(x.name,x.format),archetypeKey(d.name,d.format)));
      container.replaceChildren();
      renderStats(d,select.value,container);
    }
    select.onchange=refreshComparison=paint;
    paint();
  }
  function renderStats(d,position,container){
    const stats=sideboardStats(d.data,position);
    const n=stats.opponents.length;
    if(!n){
      container.append(el('p','hint','Las estadísticas aparecerán cuando haya emparejamientos preparados.'));
      return;
    }
    function ranking(rows,title,direction,cards=true){
      const items=rows.filter(item=>item.count>0);
      const rowCount=items.length+1;
      const section=el('section','swap-stats');
      if(cards)section.style.setProperty('--rows',rowCount);
      else section.className+=' rival-chart';
      const heading=el('h2');
      heading.setAttribute('aria-label',title+' · Copias');
      heading.append(el('span','stat-'+direction,cards?direction:'IN por rival'),el('small','','Copias'));
      section.append(heading);
      if(!items.length){section.append(el('p','hint','Sin cartas.'));return section}
      const list=el('ol');
      const max=items[0].count,min=items.at(-1).count;
      for(const item of items){
        const row=el('li'),body=cards?el('div','swap-stat'):link(d.id+'/'+item.id,'swap-stat');
        const ratio=max===min?1:(item.count-min)/(max-min);
        const green=direction==='OUT'?1-ratio:ratio;
        body.style.setProperty('--tone','hsl('+Math.round(112*green)+' 90% 64%)');
        if(cards)body.style.setProperty('--amount',(item.count/max*100)+'%');
        else body.style.setProperty('--height',item.count/max);
        const label=el('div','stat-name');
        label.append(el('b','',item.name));
        if(cards)label.append(el('small','',item.plans+'/'+n+' rivales'));
        const value=el('div','stat-value');
        value.append(el('strong','',String(item.count)));
        value.setAttribute('aria-label',item.count+(item.count===1?' copia':' copias'));
        const art=el('div','stat-art');
        art.append(thumbnail(cards?item.name:item.cover||signature[item.id],false,cards?deckPrint(d.data.deck,item.name):null));
        const bar=el('div','stat-bar');
        bar.setAttribute('aria-hidden','true');
        body.append(art,label,value,bar);
        row.append(body);list.append(row);
      }
      section.append(list);return section;
    }
    if(!stats.opponents.some(m=>m.count)){
      container.append(el('p','hint','No hay cambios de cartas en los emparejamientos preparados.'));
      return;
    }
    const columns=el('div','stat-columns');
    columns.append(ranking(stats.incoming,'Cartas que entran','IN'),ranking(stats.outgoing,'Cartas que salen','OUT'));
    container.append(columns,ranking(stats.opponents,'Cartas que entran por rival','IN',false));
    if(!d.privateDraft)showCommunityStats(d,stats.opponents,position,container);
  }
  function opponents(d,statsOpen,previousSection){
    const banner=el('div','hero deck-banner');
    const picture=el('img','cover-art');
    if(d.raw?.cover==='Moonshadow'&&!deckPrint(d.data.deck,d.raw.cover))picture.src='art/45.webp';
    else picture.src=d.art;
    picture.alt='';banner.append(picture);
    const row=el('div','row');
    banner.append(row);
    const title=el('div');
    title.append(el('span','badge',formatLabel(d.format)+(d.privateDraft?' · Borrador privado':d.raw?.shared?' · Compartido':'')),el('h1','',templateTitle(d)));
    const authorActions=el('div','author-actions');
    if(d.personal){
      const author=el('div','author-line');
      author.append(el('span','','Creado por'),credits(d));
      if(!d.mine){
        const error=el('small','follow-error');
        error.setAttribute('role','status');
        const follow=button('',async()=>{
          if(!username){location.hash='login/'+d.id;return}
          follow.disabled=true;error.textContent='';
          try{
            const result=await api('POST',{id:d.id,follow:!d.raw.following},'/api/follow');
            for(const deck of decks)if(deck.personal&&deck.raw.authorId===d.raw.authorId)deck.raw.following=result.following;
            paintFollow();
          }catch(err){error.textContent=err.message}
          finally{follow.disabled=false}
        },'follow-user');
        function paintFollow(){
          follow.textContent=d.raw.following?'Dejar de seguir':'Seguir';
          follow.title=follow.textContent+' a '+d.author;
          follow.setAttribute('aria-pressed',String(!!d.raw.following));
        }
        paintFollow();authorActions.append(follow);
        author.append(authorActions,error);
      }
      title.append(author);
    }
    if(!d.privateDraft)title.append(ratingBox(d));
    row.append(title);
    const input=el('input');
    input.type='search';
    input.placeholder='Buscar rival…';
    input.setAttribute('aria-label','Buscar rival');
    input.value=d.query||'';
    const grid=el('div','grid');
    const pair=el('div','sideboard-actions');
    if(!d.privateDraft)pair.append(shareButton(d,true),sideIcon(link('comparar/'+d.id,'list compare-action','Comparar'),'compare'),
      sideIcon(button('Duplicar en mi perfil',()=>duplicateSideboard(d)),'duplicate'));
    const viewList=link(d.id+'/lista','list','Ver lista');
    const listLinks=canEdit(d)?el('div','list-links'):viewList;
    if(listLinks!==viewList)listLinks.append(viewList,link('editar/'+d.id,'create','Editar lista'));
    if(d.personal&&!d.mine){
      const error=el('small','favorite-error');
      error.setAttribute('role','status');
      const star=button('',async()=>{
        if(!username){location.hash='login/'+d.id;return}
        star.disabled=true;error.textContent='';
        try{
          const result=await api('POST',{id:d.id,favorite:!d.raw.favorite},'/api/favorite');
          d.raw.favorite=result.favorite;
          d.raw.favoriteCount=result.favoriteCount;
          paintFavorite();
        }catch(e){error.textContent=e.message}
        finally{star.disabled=false}
      },'favorite-star');
      function paintFavorite(){
        star.title=d.raw.favorite?'Quitar de favoritos':'Añadir a favoritos';
        const total=d.raw.favoriteCount||0;
        star.replaceChildren();
        if(total)star.append(el('span','favorite-total',String(total)));
        star.setAttribute('aria-label',star.title+(total?' · '+total+(total===1?' favorito':' favoritos'):''));
        star.setAttribute('aria-pressed',String(!!d.raw.favorite));
      }
      paintFavorite();
      const suggest=sideIcon(button('Sugerir cambios',()=>feedbackDialog(d)),'suggest');
      pair.append(suggest,star,listLinks,error);
    }else{
      if(d.mine&&!d.privateDraft){
        pair.append(shareAccess(d,new Set(),null,true));
        if(d.raw.favoriteCount){
          const saved=el('span','favorite-star');
          saved.append(el('span','favorite-total',String(d.raw.favoriteCount)));
          saved.title=d.raw.favoriteCount===1?'1 favorito':d.raw.favoriteCount+' favoritos';
          saved.setAttribute('aria-label',saved.title);
          pair.append(saved);
        }
      }
      pair.append(listLinks);
    }
    if(!d.privateDraft&&!visited.has(d.id)){
      visited.add(d.id);
      api('POST',{id:d.id},'/api/view').then(r=>{deckStats(d).views=r.views}).catch(()=>visited.delete(d.id));
    }
    app.append(banner,pair);
    if(!d.privateDraft&&data.deck.main.length)app.append(downloadActions(d));
    if(d.template)app.append(el('p','hint','Plantilla de Deck. Duplica la lista para elegir tus In y Out.'));
    if(!d.template&&!d.privateDraft){
      const tabs=el('nav','filters side-tabs');
      tabs.setAttribute('aria-label','Secciones del Sideboard');
      if(previousSection)tabs.style.setProperty('--slide-from',previousSection);
      for(const [name,active,path] of [['Emparejamientos',!statsOpen,d.id],['Stats',statsOpen,d.id+'/stats']]){
        const tab=link(path,'',name);
        if(active)tab.setAttribute('aria-current','page');
        tabs.append(tab);
      }
      app.append(tabs);
      if(statsOpen){showStats(d);return}
    }
    if(data.matchups.length)app.append(input,grid);
    else if(!d.template)app.append(el('p','hint','Todavía no hay emparejamientos preparados.'));
    function filter(){
      d.query=input.value;
      const clean=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
      const matches=data.matchups.filter(m=>clean(m.name).includes(clean(input.value)));
      grid.replaceChildren();
      for(const m of matches){
        const a=link(d.id+'/'+m.id,'match');
        a.append(thumbnail(m.cover||signature[m.id],true),el('b','',m.name),el('small','',m.pending?'Pendiente':m.meta==null?'Personalizado':formatPct(m.meta)));
        previewSwaps(a,m);
        grid.append(a);
      }
      if(!matches.length) grid.append(el('p','','No hay coincidencias. Prueba otro nombre.'));
    }
    input.oninput=filter;
    filter();
    if(d.privateDraft)app.append(button('Eliminar borrador',()=>deleteDraft(d),'remove'));
    else if(d.mine){
      const remove=el('button','remove','Eliminar mi Sideboard');
      remove.onclick=async()=>{
        if(!confirm('¿Eliminar este Sideboard de tu cuenta?'))return;
        try{await api('DELETE',{id:d.id});decks.splice(decks.indexOf(d),1);location.hash='mis-guias'}
        catch(err){remove.textContent=err.message}
      };
      app.append(remove);
    }
  }
  let floatingCard, hoverTimer, pointer;
  function hideCard(){
    clearTimeout(hoverTimer);
    floatingCard?.remove();
    floatingCard=null;
    pointer=null;
  }
  function fullCard(name,printing){
    const img=el('img','full-card');
    img.alt=name;
    img.onerror=()=>{
      img.onerror=null;
      img.src=details(name)[1];
      img.alt='Ilustración de '+name;
    };
    img.src=printing?printImage(printing.id,'large'):details(name)[1].replace('/art_crop/','/large/');
    return img;
  }
  function positionCard(x,y){
    pointer={x,y};
    if(!floatingCard)return;
    const gap=16, margin=12;
    const width=Math.min(335,innerWidth/2-gap-margin,(innerHeight-2*margin)*488/680);
    const height=width*680/488;
    const left=x+gap+width<=innerWidth-margin?x+gap:x-gap-width;
    const top=Math.max(margin,Math.min(innerHeight-height-margin,y-height/2));
    Object.assign(floatingCard.style,{width:width+'px',left:left+'px',top:top+'px'});
  }
  function showCard(anchor,name,event,printing,beside=false){
    hideCard();
    if(event)positionCard(event.clientX,event.clientY);
    hoverTimer=setTimeout(()=>{
      if(!anchor.isConnected)return;
      floatingCard=fullCard(name,printing);
      floatingCard.className='floating-card';
      floatingCard.setAttribute('aria-hidden','true');
      if(beside){
        const r=anchor.getBoundingClientRect(),gap=10,margin=12;
        const right=innerWidth-r.right-gap-margin,left=r.left-gap-margin;
        const width=Math.min(335,Math.max(left,right),(innerHeight-2*margin)*488/680);
        if(width<=0){hideCard();return}
        const x=right>=width?r.right+gap:r.left-gap-width;
        const y=Math.max(margin,Math.min(r.top,innerHeight-margin-width*680/488));
        Object.assign(floatingCard.style,{width:width+'px',left:x+'px',top:y+'px'});
      }else if(pointer)positionCard(pointer.x,pointer.y);
      else{
        const r=anchor.getBoundingClientRect();
        positionCard(r.left+r.width/2,r.top+r.height/2);
      }
      (anchor.closest?.('dialog')||document.body).append(floatingCard);
    },100);
  }
  function cardLink(name,cls,label,printing){
    const a=el('a',cls,label);
    a.href='https://scryfall.com/card/'+(printing?printing.set+'/'+encodeURIComponent(printing.number):details(name)[7]);
    a.target='_blank';a.rel='noopener noreferrer';
    return a;
  }
  function bindCardHover(anchor,name,printing,beside=false){
    anchor.onpointerenter=e=>{if(e.pointerType==='mouse')showCard(anchor,name,e,printing,beside)};
    anchor.onpointermove=e=>{if(!beside&&e.pointerType==='mouse')positionCard(e.clientX,e.clientY)};
    anchor.onpointerleave=anchor.onpointercancel=hideCard;
  }
  function listCard(c){
    const a=cardLink(c.name,'list-card','',c.printing);
    const img=thumbnail(c.name,false,c.printing);
    img.title='';
    a.append(img,el('b','',c.quantity+'×'),el('span','',c.name),el('small','','↗'));
    a.setAttribute('aria-label',c.quantity+' × '+c.name+' · Scryfall');
    bindCardLink(a,c);
    return a;
  }
  function bindCardLink(a,c,beside=false){
    let touch=false;
    a.onpointerdown=e=>{touch=e.pointerType==='touch'||e.pointerType==='pen'};
    if(!beside)bindCardHover(a,c.name,c.printing);
    a.onblur=hideCard;
    a.onfocus=()=>{if(!touch&&a.matches(':focus-visible'))showCard(a,c.name,null,c.printing,beside)};
    a.onkeydown=e=>{if(e.key==='Escape')hideCard()};
    a.onclick=e=>{
      hideCard();
      if(!touch&&matchMedia('(any-hover: hover)').matches)return;
      e.preventDefault();
      const dialog=el('dialog','card-dialog');
      const close=dialogClose(dialog,'Cerrar ×','');
      dialog.append(close,fullCard(c.name,c.printing),cardLink(c.name,'source','Ver en Scryfall ↗',c.printing));
      dialog.onclick=ev=>{if(ev.target===dialog)dialog.close()};
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);
      openDialog(dialog);
    };
  }
  window.onscroll=window.onresize=()=>{hideCard();hideOpponent?.()};
  function cardPanel(items,title,key){
    const section=el('section',key);
    const h=el('h2','',title);
    h.append(el('b','',total(items)));
    section.append(h);
    if(key==='main'||key==='side'){
      const rows=el('div','card-rows');
      for(const c of groupedRows(rows,items))rows.append(listCard(c));
      section.append(rows);
      return section;
    }
    for(const c of items){
      const printing=deckPrint(data.deck,c.name);
      const entry=el('details','stack-entry'),summary=el('summary'),card=el('span','stack-card');
      summary.setAttribute('aria-label',c.quantity+' × '+c.name);
      stackFace(card,c,printing);
      summary.append(card);
      entry.append(summary);
      bindCardHover(entry,c.name,printing,true);
      section.append(entry);
    }
    return section;
  }
  function swapStacks(container,plan){
    const logo=document.querySelector('.brand svg').cloneNode(true);
    logo.setAttribute('aria-hidden','true');
    container.append(cardPanel(plan.in,'In','in'),logo,cardPanel(plan.out,'Out','out'));
  }
  let navigation=0;
  async function route(restoring=false){
    const revision=++navigation;
    hideOpponent?.();
    clearInterval(metaTimer);
    stopPresence?.();
    refreshMetagame=undefined;
    refreshComparison=undefined;
    hideCard();
    document.querySelector('dialog')?.close();
    let [id,part,step,rivalId]=location.hash.slice(1).split('/');
    // Metagame rebuilds its navigation on each hash change.
    const previousTab=id==='metagame'?app.querySelector('.meta-tab[aria-pressed=true]')?.style.getPropertyValue('--slide-at'):null;
    const tabs=app.querySelector('.side-tabs');
    const switching=tabs && !loadingCommunity && !step && (!part||part==='stats') &&
      tabs.firstElementChild?.hash==='#'+id && (id.startsWith('draft-')||decks.some(d=>d.id===id));
    // Keep the current view in place while Stats loads comparable lists.
    if(!switching){
      app.style.minHeight='';
      app.replaceChildren();
    }
    for(const tab of ['sideboards','social','metagame','stats']){
      document.getElementById('nav-'+tab).setAttribute('aria-current',tab===(['metagame','social','stats'].includes(id)?id:'sideboards')?'page':'false');
    }
    if(id==='stats'){
      if(loading){app.append(el('p','hint','Cargando…'));return}
      if(!profileInfo.admin){location.replace('#');return}
      tournamentStats();
      document.title=username+' Stats | EasySideboard';
      window.scrollTo(0,0);app.focus({preventScroll:true});return;
    }
    if(id==='metagame'){
      metagame(part,step,rivalId,previousTab);document.title='Metagame | EasySideboard';window.scrollTo(0,0);app.focus({preventScroll:true});return;
    }
    if(loadingCommunity&&/^(u-|draft-|social|crear|editar|mis-guias|login|perfil|registro|comparar|conversaciones)/.test(id)){app.append(el('p','','Cargando…'));return}
    const targetId=['comparar','editar'].includes(id)?part:id;
    let target=decks.find(d=>d.id===targetId);
    // Shared links still work when a summary page was unavailable or just went stale.
    if(!target&&/^u-[0-9a-f-]{36}$/.test(targetId)){
      try{
        const [full]=await api('GET',null,'/api/community?id='+encodeURIComponent(targetId));
        if(revision!==navigation)return;
        if(full?.id===targetId){
          const authors=await api('GET',null,'/api/coauthors');
          if(revision!==navigation)return;
          target={...guide(full),coauthors:authors.filter(p=>p.guide===targetId)};decks.push(target);
        }
      }catch{if(revision!==navigation)return}
    }
    if(target){
      const needed=[target];
      if(id==='comparar')needed.push(decks.find(d=>d.id===step));
      if(part==='stats'){
        const key=archetypeKey(target.name,target.format);
        needed.push(...decks.filter(d=>d.format===target.format&&similarArchetypes(key,archetypeKey(d.name,d.format))));
      }
      const pending=[...new Set(needed)].filter(d=>d?.personal&&!d.raw.deck);
      if(pending.length){
        if(!switching)app.append(el('p','','Cargando…'));
        try{
          while(pending.length){
            await Promise.all(pending.splice(0,4).map(async d=>{
              const [full]=await api('GET',null,'/api/community?id='+encodeURIComponent(d.id));
              if(full?.id!==d.id)throw Error();
              Object.assign(d,guide(full));
            }));
            if(revision!==navigation)return;
          }
          if(!switching)app.replaceChildren();
        }catch{
          if(revision===navigation)app.replaceChildren(link('','back','← Sideboards'),el('p','hint','No se pudo cargar el Sideboard.'));
          return;
        }
      }
    }
    if(id==='social'){
      social();document.title='Social | EasySideboard';window.scrollTo(0,0);app.focus({preventScroll:true});return;
    }
    if(id==='conversaciones'){
      if(!username){register('perfil',true);return}
      const entry=/^[1-9]\d*$/.test(part)?part:'';
      app.append(link('perfil','back','← Mi perfil'),feedbackInbox(!!profileInfo.admin,entry));
      document.title='Conversaciones | EasySideboard';window.scrollTo(0,0);app.focus({preventScroll:true});return;
    }
    if(id==='perfil'&&part){
      publicProfile(part);
      document.title='Perfil público | EasySideboard';
      window.scrollTo(0,0);app.focus({preventScroll:true});return;
    }
    if(id==='comparar'){
      const source=decks.find(x=>x.id===part);
      if(!source)app.append(link('','back','← Mazos'),el('p','',account||'Este Sideboard no está disponible.'));
      else comparison(source,step);
      document.title='Comparar Sideboards | EasySideboard';
      window.scrollTo(0,0);app.focus({preventScroll:true});return;
    }
    if(id==='registro'||id==='perfil'||id==='login'||(['crear','editar','mis-guias'].includes(id)&&!username)){
      register(part==='feedback'?'feedback':part==='social'?'social':step==='duplicar'&&decks.some(d=>d.id===part)?part+'/duplicar':part==='favoritos'?formatPath(formatFromSlug(step),'favorites'):part==='seguidos'?formatPath(formatFromSlug(step),'following'):decks.some(d=>d.id===part)?part:part==='crear'||id==='crear'?'crear':'mis-guias',id==='login');
      document.title='Cuenta | EasySideboard';window.scrollTo(0,0);return;
    }
    if(id==='mis-guias')selected=mine;
    else if(id==='formato'||id==='comunidad'){
      selected=formatFromSlug(part);
      sortBy=step==='favoritos'?'favorites':step==='seguidos'||part==='seguidos'?'following':step==='visitas'?'views':'rating';
    }
    else if(restoring!==true&&!id){selected='Modern';sortBy='rating'}
    let privateSide;
    const draftEditor=(id==='crear'||id==='editar')&&part?.startsWith('draft-');
    if(draftEditor||id.startsWith('draft-')){
      const user=profileInfo.id;
      if(!username||!user){app.replaceChildren(link('login','back','Inicia sesión para ver tus borradores'));return}
      if(!switching)app.append(el('p','hint','Abriendo borrador privado…'));
      try{
        const draft=await api('GET',null,'/api/drafts?id='+encodeURIComponent(draftEditor?part:id));
        if(revision!==navigation||user!==profileInfo.id)return;
        if(!switching)app.replaceChildren();
        if(draftEditor){
          editor(null,id==='crear'?draft.inPlans:step==='emparejamientos',rivalId,draft);
          document.title='Borrador privado | EasySideboard';window.scrollTo(0,0);return;
        }
        privateSide=draftSide(draft);
        if(part==='stats')history.replaceState(null,'','#'+id);
        selected=mine;
      }catch(e){
        if(revision===navigation)app.replaceChildren(link('mis-guias','back','← Mis Sideboards'),el('p','feedback',e.message));
        return;
      }
    }
    if(id==='crear'||id==='editar'){
      const original=decks.find(d=>canEdit(d)&&d.id===part);
      if(id==='editar'&&!original){app.append(link('mis-guias','back','← Mis Sideboards'),el('p','','No puedes editar este Sideboard.'));return}
      editor(original,!!original&&step==='emparejamientos',step==='emparejamientos'?rivalId:undefined);document.title='Editor | EasySideboard';window.scrollTo(0,0);return;
    }
    const scrollY=switching?window.scrollY:0;
    if(switching){
      // A short tab must still reach the current viewport bottom.
      app.style.minHeight=Math.ceil(window.innerHeight-app.getBoundingClientRect().top)+'px';
      app.replaceChildren();
    }
    let d=privateSide||decks.find(x=>x.id===id);
    if(!d&&id.startsWith('u-')){app.append(link('','back','← Sideboards'),el('p','',account||'Este Sideboard no está disponible.'));return}
    if(!d && decks[0].data.matchups.some(m=>m.id===id)){
      part=id; d=decks[0];
    }
    if(!d){home();if(id==='feedback')feedbackDialog()}
    else {
      selected=canEdit(d)&&selected===mine?mine:d.format;data=d.data;
      const m=data.matchups.find(x=>x.id===part);
      const list=part==='lista';
      if(!m&&!list){
        const back=link(selected===mine?'mis-guias':formatPath(d.format),'back',selected===mine?'← Mis Sideboards':'← '+formatLabel(d.format));
        if(canEdit(d)){
          const bar=el('div','side-edit-bar');
          bar.append(editMatchups(d),back);
          app.append(bar);
        }else app.append(back);
        opponents(d,part==='stats',switching&&(tabs.firstElementChild.hasAttribute('aria-current')?'0%':'100%'));
        if(!d.privateDraft&&part==='duplicar'){
          history.replaceState(null,'','#'+d.id);
          duplicateSideboard(d);
        }
      }else{
        app.append(link(d.id,'back','← Emparejamientos'));
        if(list){
          const title=el('h1','list-title');
          title.append(el('span','',templateTitle(d)));
          const actions=d.privateDraft?el('div','list-actions'):downloadActions(d,true);
          if(canEdit(d))actions.append(link('editar/'+d.id,'create','Editar lista'));
          app.append(title,actions);
        }else{
          const banner=el('div','hero deck-banner rival-banner'),title=el('h1');
          const deckArt=el('img','cover-art'),rivalArt=thumbnail(m.cover||signature[m.id]);
          deckArt.src=d.art;deckArt.alt='';
          rivalArt.className='cover-art opponent-art';rivalArt.loading='eager';
          title.append(el('span','',d.name),el('span','versus',' VS '),el('span','',m.name));
          banner.append(deckArt,title,rivalArt);app.append(banner);
        }
        if(canEdit(d)&&m)app.append(editMatchups(d,m));
        const plans=el('div',list?'plans deck-list':'plans swaps');
        if(list){
          const summary=el('div','deck-summary'),deck=data.deck;
          updateDeckSummary(summary,deck);
          const controls=el('div','list-display');
          function display(view){
            plans.replaceChildren();
            plans.className=view==='stacks'?'deck-stacks':'plans deck-list';
            if(view==='stacks')renderStacks(plans,deck);
            else plans.append(cardPanel(deck.main,'Mainboard','main'),cardPanel(deck.sideboard,'Sideboard','side'));
          }
          controls.append(summary,deckViewToggle('list',display));
          app.append(controls);
          display('list');
        }
        else if(isSplit(m)){
          plans.className='plans split-swaps';
          for(const key of positions){
            const side=m[key],column=el('div','position-column');
            column.append(el('h2','',positionNames[key]));
            if(!side.in.length&&!side.out.length)column.append(el('p','hint',side.pending?'Pendiente':'Sin cambios'));
            else{
              const stacks=el('div','plans swaps');
              swapStacks(stacks,side);
              column.append(stacks);
            }
            plans.append(column);
          }
        }
        else swapStacks(plans,m);
        app.append(plans);
        if(list){
          const tokens=tokenPicker();
          tokens.update(data.deck);
          app.append(tokens.box);
        }
        else if(!isSplit(m)&&!m.in.length&&!m.out.length)app.append(el('small','hint',m.pending?'Pendiente':'Sin cambios.'));
        if(list&&data.listSource){
          const provider=data.listSource.includes('mtgtop8.com/')?'MTGTop8':data.listSource.includes('mtgdecks.net/')?'MTGDecks':'MTGGoldfish';
          const ref=el('a','source','Lista original en '+provider+' ↗');
          external(ref).href=data.listSource;app.append(ref);
        }
        if(!list&&d.personal&&m?.note?.trim())app.append(el('p','pairing-notes',m.note));
        if(m&&(m.source||d.format==='Pioneer')){
          const source=el('a','source',['Pioneer','Premodern'].includes(d.format)?'Ver en MTGDecks ↗':'Ver arquetipo en MTGGoldfish ↗');
          external(source).href=m.source||data.source;
          if(m.source||data.source)app.append(source);
        }
      }
    }
    document.title=d?app.querySelector('h1').textContent+' | EasySideboard':'EasySideboard';
    window.scrollTo(0,scrollY);
    const focusTarget=switching?app.querySelector('.side-tabs [aria-current="page"]'):null;
    (focusTarget||app).focus({preventScroll:true});
  }
  showBetaNotice();
  window.onhashchange=route;
  route();
  restore();
  if('serviceWorker' in navigator && location.protocol!='file:') navigator.serviceWorker.register('./sw.js');
})();
