(() => {
  const root=document.getElementById('unseen-revision');
  if(!root) return;
  const switchButton=root.querySelector('.connection-switch');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let privacy;
  const state={connected:false,covered:false};
  const config={mascotScale:100,backdrop:100};
  function remember(){
    state.covered=privacy.getState();
    if(window.openai?.setWidgetState) window.openai.setWidgetState({modelContent:{design:'unseen-line-v2',connected:state.connected,covered:state.covered},privateContent:{}}).catch(()=>{});
  }
  function connect(active){
    state.connected=active;
    switchButton.setAttribute('aria-pressed',String(active));
    switchButton.setAttribute('aria-label',active?'Выключить демонстрацию подключения':'Включить демонстрацию подключения');
    root.querySelector('.signal-art').dataset.connected=String(active);
    root.querySelector('[data-connection-text]').textContent=active?'На связи':'Включи Unseen';
  }
  privacy=initPrivacyDemos(root,()=>reduced.matches,remember)[0];
  function restore(saved){
    const data=saved?.modelContent;
    if(data?.design!=='unseen-line-v2') return;
    connect(Boolean(data.connected));
    privacy.setState(Boolean(data.covered));
  }
  restore(window.openai?.widgetState);
  window.addEventListener('openai:set_globals',event=>restore(event.detail?.globals?.widgetState));
  switchButton.addEventListener('click',()=>{connect(!state.connected);remember();});
  root.querySelectorAll('button,a').forEach(element=>element.classList.add('cursor-interaction'));
  root.querySelectorAll('[data-download]').forEach(button=>button.addEventListener('click',()=>{
    const current=root.querySelector('.download-sheet');
    if(current){current.remove();return;}
    const panel=document.createElement('div');panel.className='download-sheet';panel.setAttribute('role','region');panel.setAttribute('aria-label','Выбор устройства');
    panel.innerHTML='<strong>На твоём устройстве.</strong><button type="button">Windows · x64 · ZIP</button><button type="button">Android · 8.0+ · APK</button><button type="button">Android TV · 8.0+ · APK</button><p aria-live="polite">Макет выбора устройства</p>';
    panel.querySelectorAll('button').forEach(choice=>{choice.classList.add('cursor-interaction');choice.addEventListener('click',()=>{panel.querySelector('p').textContent='Выбрано: '+choice.textContent.split(' · ')[0]+'. В готовом сайте здесь начнётся скачивание.';});});
    root.querySelector('.site').appendChild(panel);
  }));
  root.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{
    event.preventDefault();
    root.querySelector(link.getAttribute('href'))?.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
  }));
  root.querySelector('a[href="workshop.html"]').addEventListener('click',event=>{
    event.preventDefault();
    const demo=root.querySelector('.privacy-demo');
    demo.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'center'});
    demo.querySelector('.cover-button').focus({preventScroll:true});
  });
  if(globalThis.Tweak){
    const hero=root.querySelector('.hero-signal');
    const render=()=>{hero.style.setProperty('--mascot-scale',config.mascotScale/100);hero.style.setProperty('--backdrop-opacity',config.backdrop/100);};
    const tweak=new Tweak({container:hero,onChange:render});
    tweak.addSlider(config,'mascotScale',{min:85,max:110,unit:'%',label:'Размер персонажа'});
    tweak.addSlider(config,'backdrop',{min:20,max:100,unit:'%',label:'Выразительность фона'});
  }
})();
