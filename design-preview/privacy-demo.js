function initPrivacyDemos(scope, shouldReduceMotion = () => false, onChange = () => {}) {
  return [...scope.querySelectorAll('.privacy-demo')].map(demo => {
    const button = demo.querySelector('.cover-button');
    const status = demo.querySelector('.privacy-phase');
    let timers = [];
    const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
    const labels = {
      idle: 'Попробуй на примере',
      selecting: 'Выделяем имя и телефон…',
      covering: 'Закрываем только личные данные…',
      done: 'Готово. Контакты скрыты, переписка читается.'
    };
    function setPhase(phase, notify = false) {
      demo.dataset.phase = phase;
      status.textContent = labels[phase];
      const busy = phase === 'selecting' || phase === 'covering';
      button.disabled = busy;
      button.setAttribute('aria-pressed', String(phase === 'done'));
      button.textContent = phase === 'done' ? 'Показать оригинал' : busy ? 'Прикрываем…' : 'Прикрыть личное';
      if (notify) onChange(phase === 'done');
    }
    button.addEventListener('click', () => {
      clearTimers();
      if (demo.dataset.phase === 'done') {setPhase('idle', true); return;}
      if (shouldReduceMotion()) {setPhase('done', true); return;}
      setPhase('selecting');
      timers.push(setTimeout(() => setPhase('covering'), 650));
      timers.push(setTimeout(() => setPhase('done', true), 1550));
    });
    return {
      getState: () => demo.dataset.phase === 'done',
      setState: hidden => {clearTimers();setPhase(hidden ? 'done' : 'idle');},
      finish: () => {if (button.disabled) {clearTimers();setPhase('done', true);}}
    };
  });
}
