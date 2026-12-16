(() => {
 const root=document.getElementById('unseen4');
 const one=s=>root.querySelector(s), all=s=>[...root.querySelectorAll(s)];
 const home=one('#home-page'),editor=one('#workshop-page'),light=one('.light'),motion=one('.motion');
 const example=one('.example-chat'),hide=one('.hide-data'),message=one('.try small');
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const inline=root.hasAttribute('data-fragment');
 let paused=reduced.matches, covered=false, page='home', os='windows',timer=0,observer,previous,ready=false;
 function remember(){
  if(inline)window.openai?.setWidgetState?.({modelContent:{design:'rooftop',page,os,dark:root.dataset.dark==='true',covered},privateContent:{paused}})?.catch(()=>{});
 }
 function theme(on){
  root.dataset.dark=String(on);
  light.setAttribute('aria-pressed',String(on));
  light.title=on?'Вернуть закат':'Ночной режим';
 }
 function cover(value,save=false){
  clearTimeout(timer);
  covered=value;hide.disabled=false;
  example.dataset.phase=value?'done':'idle';
  hide.textContent=value?'Показать оригинал':'Скрыть контакты';
  message.textContent=value?'Контакты скрыты':'Пример переписки';
  if(save)remember();
 }
 function draw(){
  observer?.disconnect();
  if(covered||paused)return cover(!covered,true);
  example.dataset.phase='select';
  message.textContent='Выделяем контакты…';hide.disabled=true;
  timer=setTimeout(()=>cover(true,true),1650);
 }
 function pause(value){
  paused=value;root.classList.toggle('paused',paused);
  motion.setAttribute('aria-pressed',String(paused));
  motion.title=paused?'Включить анимацию':'Приостановить анимацию';
  motion.setAttribute('aria-label',motion.title);
  if(paused&&hide.disabled)cover(true);
 }
 function platform(value){
  os=['windows','android','tv'].includes(value)?value:'windows';
  all('[data-os]').forEach(b=>b.setAttribute('aria-pressed',String(os===b.dataset.os)));
  all('.steps').forEach(el=>el.hidden=!el.classList.contains(os));
 }
 function show(target,scroll=true){
  page=target==='workshop'?'workshop':'home';
  home.hidden=page!=='home';editor.hidden=page!=='workshop';
  if(!editor.hidden&&!ready){
   initPortableWorkshop(root);ready=true;
  }
  if(!scroll)return;
  if(page==='home'&&previous){
   previous.focus({preventScroll:true});previous.scrollIntoView({block:'center',behavior:'instant'});previous=null;
  }else{
   root.scrollIntoView({block:'start',behavior:'instant'});
   (page==='home'?one('.word'):one('.back-site')).focus({preventScroll:true});
  }
 }
 function restore(w){
  const s=w?.modelContent;
  if(s?.design!=='rooftop')return;
  theme(s.dark);platform(s.os);cover(!!s.covered);pause(w.privateContent?.paused??reduced.matches);show(s.page,false);
 }
 light.addEventListener('click',()=>{theme(root.dataset.dark!=='true');remember()});
 motion.addEventListener('click',()=>{pause(!paused);remember()});
 reduced.addEventListener('change',e=>pause(e.matches));
 all('[data-os]').forEach(b=>b.addEventListener('click',()=>{platform(b.dataset.os);remember()}));
 hide.addEventListener('click',draw);
 all('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey)return;
  e.preventDefault();
  const id=a.getAttribute('href').slice(1);
  if(a.hasAttribute('data-workshop')||a.hasAttribute('data-page')){
   if(id==='workshop')previous=a;
   if(!inline){try{history.pushState(null,'',id==='workshop'?'#workshop':'#start')}catch{}}
   show(id);remember();return;
  }
  document.getElementById(id)?.scrollIntoView({behavior:paused?'instant':'smooth'});
 }));
 if(!inline)window.addEventListener('popstate',()=>show(location.hash.slice(1)));
 pause(paused);platform(/Android/i.test(navigator.userAgent)?'android':'windows');
 show(!inline&&location.hash==='#workshop'?'workshop':root.dataset.initialPage,false);
 if(inline){
  all('button,summary,a,select,input').forEach(el=>el.classList.add('cursor-interaction'));
  restore(window.openai?.widgetState);
  window.addEventListener('openai:set_globals',e=>restore(e.detail?.globals?.widgetState));
 }
 if('IntersectionObserver' in window&&!covered){
  observer=new IntersectionObserver(items=>{
   if(items[0].isIntersecting&&!paused&&!covered&&!hide.disabled)draw();
  },{threshold:.72});observer.observe(example);
 }
})();
