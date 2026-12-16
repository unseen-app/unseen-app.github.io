(() => {
  const root=document.getElementById('unseen-v3');
  if(!root) return;
  const home=root.querySelector('#home-page');
  const workshop=root.querySelector('#workshop-page');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const toggle=root.querySelector('.connection-switch');
  const motion=root.querySelector('.motion-control');
  const state={connected:true,paused:reduced.matches,covered:false,page:root.dataset.initialPage||'home'};
  const privacy=initPrivacyDemos(home,()=>state.paused||reduced.matches,hidden=>{state.covered=hidden;remember();})[0];
  const setConnected=active=>{
    state.connected=active;toggle.setAttribute('aria-pressed',String(active));
    toggle.setAttribute('aria-label',active?'Выключить демонстрацию подключения':'Включить демонстрацию подключения');
    home.querySelector('.signal-art').dataset.connected=String(active);
    home.querySelector('[data-connection-text]').textContent=active?'На связи':'Включи Unseen';
  };
  function applyMotion(){
    root.classList.toggle('paused',state.paused);
    motion.setAttribute('aria-pressed',String(state.paused));
    motion.setAttribute('aria-label',state.paused?'Включить анимацию':'Остановить анимацию');
    motion.querySelector('span').textContent=state.paused?'На паузе':'Анимация';
    if(state.paused) privacy.finish();
  }
  function setPage(page,scroll=true){
    state.page=page==='workshop'?'workshop':'home';
    home.hidden=state.page!=='home';workshop.hidden=state.page!=='workshop';
    if(scroll) root.scrollIntoView({behavior:'instant',block:'start'});
    if(state.page==='workshop') window.dispatchEvent(new Event('resize'));
  }
  function remember(){
    if(window.openai?.setWidgetState) window.openai.setWidgetState({modelContent:{design:'unseen-v3',page:state.page,connected:state.connected,covered:state.covered},privateContent:{}}).catch(()=>{});
  }
  function restore(saved){
    const data=saved?.modelContent;if(data?.design!=='unseen-v3')return;
    setConnected(Boolean(data.connected));privacy.setState(Boolean(data.covered));state.covered=Boolean(data.covered);setPage(data.page,false);
  }
  setPage(state.page,false);applyMotion();restore(window.openai?.widgetState);
  window.addEventListener('openai:set_globals',event=>restore(event.detail?.globals?.widgetState));
  toggle.addEventListener('click',()=>{setConnected(!state.connected);remember();});
  motion.addEventListener('click',()=>{state.paused=!state.paused;applyMotion();});
  reduced.addEventListener('change',event=>{state.paused=event.matches;applyMotion();});
  root.querySelectorAll('[data-page]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();setPage(link.dataset.page);remember();}));
  home.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{
    if(link.dataset.page)return;const id=link.getAttribute('href');const target=home.querySelector(id);if(!target)return;
    event.preventDefault();target.scrollIntoView({behavior:state.paused?'instant':'smooth',block:'start'});
  }));
  const dialog=root.querySelector('.download-dialog');let lastTrigger;
  home.querySelectorAll('[data-download]').forEach(button=>button.addEventListener('click',()=>{lastTrigger=button;dialog.showModal();}));
  dialog.querySelector('.close-dialog').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>lastTrigger?.focus({preventScroll:true}));
  dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
  const scenes={
    message:'<div class="chat-preview"><span class="chat-time">СВОИ ЛЮДИ</span><div class="bubble incoming">Ну что, созвонимся?</div><div class="bubble outgoing">Да, я на связи<span class="delivered">Доставлено ✓✓</span></div></div>',
    video:'<div class="video-preview"><div class="video-top"><div><b>Продолжай смотреть</b><small>Любимое видео. В привычном ритме.</small></div></div><div class="video-track"><span></span></div><div class="video-controls"><span>Воспроизведение</span><span>Без лишней паузы</span></div></div>',
    work:'<div class="work-preview"><div class="open-tab">Твой обычный интернет</div><p>Открой то, ради чего пришёл.<br>Unseen останется в фоне.</p></div>'
  };
  home.querySelectorAll('[data-scenario]').forEach(button=>button.addEventListener('click',()=>{home.querySelectorAll('[data-scenario]').forEach(other=>other.setAttribute('aria-pressed',String(other===button)));home.querySelector('.scene').innerHTML=scenes[button.dataset.scenario];}));
  home.querySelectorAll('.reveal').forEach(section=>section.classList.add('visible'));
  root.querySelectorAll('button,a,input,select,summary').forEach(element=>element.classList.add('cursor-interaction'));
})();
