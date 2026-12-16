document.documentElement.classList.add('js');

const descriptions = {
  signal: 'Ваш персонаж. Больше характера. Личное — под прикрытием.',
  quiet: 'Графит, спокойный ритм и само приложение в центре внимания.',
  type: 'Крупная типографика, фирменный оранжевый и движение в буквах.'
};
const validDirections = ['signal'];
const directionButtons = [...document.querySelectorAll('.directions button')];
const views = [...document.querySelectorAll('.direction-view')];
function showDirection(direction, updateUrl = true) {
  if (!validDirections.includes(direction)) return;
  document.body.dataset.direction = direction;
  directionButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.direction === direction)));
  views.forEach(view => { view.hidden = view.dataset.view !== direction; });
  document.querySelector('#direction-description').textContent = descriptions[direction];
  document.querySelector('meta[name="theme-color"]').content = direction === 'quiet' ? '#16191c' : '#f6f7f8';
  if (updateUrl) {
    try { history.replaceState(null, '', '?direction=' + direction); } catch { /* Local file previews can have an opaque origin. */ }
  }
}
directionButtons.forEach(button => button.addEventListener('click', () => {
  showDirection(button.dataset.direction);
  window.scrollTo({top:0, behavior:'instant'});
}));
showDirection(new URLSearchParams(location.search).get('direction') || 'signal', false);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionControl = document.querySelector('.motion-control');
let motionPaused = reducedMotion.matches;
function updateMotion() {
  document.body.classList.toggle('paused', motionPaused);
  motionControl.setAttribute('aria-pressed', String(motionPaused));
  motionControl.setAttribute('aria-label', motionPaused ? 'Включить анимацию' : 'Остановить анимацию');
  motionControl.querySelector('span').textContent = motionPaused ? 'На паузе' : 'Анимация';
  motionControl.querySelector('path').setAttribute('d', motionPaused ? 'M5 3l8 5-8 5z' : 'M5 3v10M11 3v10');
}
motionControl.addEventListener('click', () => {motionPaused = !motionPaused; updateMotion();});
updateMotion();
reducedMotion.addEventListener('change', event => {motionPaused = event.matches; updateMotion();});

const connectionSwitch = document.querySelector('.connection-switch');
connectionSwitch.addEventListener('click', () => {
  const connected = connectionSwitch.getAttribute('aria-pressed') !== 'true';
  connectionSwitch.setAttribute('aria-pressed', String(connected));
  connectionSwitch.setAttribute('aria-label', connected ? 'Выключить демонстрацию подключения' : 'Включить демонстрацию подключения');
  document.querySelector('.signal-art').dataset.connected = String(connected);
  document.querySelector('[data-connection-text]').textContent = connected ? 'На связи' : 'Включи Unseen';
});

const scenes = {
  message: '<div class="chat-preview"><span class="chat-time">СВОИ ЛЮДИ</span><div class="bubble incoming">Ну что, созвонимся?</div><div class="bubble outgoing">Да, я на связи<span class="delivered">Доставлено <span aria-hidden="true">✓✓</span></span></div></div>',
  video: '<div class="video-preview"><div class="video-top"><span class="video-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 4 14 8-14 8z"/></svg></span><div><b>Продолжай смотреть</b><small>Любимое видео. В привычном ритме.</small></div></div><div class="video-track"><span></span></div><div class="video-controls"><span>Воспроизведение</span><span>Без лишней паузы</span></div></div>',
  work: '<div class="work-preview"><div class="open-tab"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-6 6-6 12 0 18M12 3c6 6 6 12 0 18"/></svg>Твой обычный интернет</div><p>Открой то, ради чего пришёл.<br>Unseen останется в фоне.</p></div>'
};
document.querySelectorAll('[data-scenario]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-scenario]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  const scene = document.querySelector('.scene');
  scene.dataset.scene = button.dataset.scenario;
  scene.innerHTML = scenes[button.dataset.scenario];
}));

initPrivacyDemos(document, () => motionPaused || reducedMotion.matches);

document.querySelector('.type-play')?.addEventListener('click', () => {
  const hero = document.querySelector('.hero-type');
  hero.classList.add('replay');
  requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.remove('replay')));
});

const dialog = document.querySelector('.download-dialog');
let dialogTrigger;
document.querySelectorAll('[data-download]').forEach(button => button.addEventListener('click', () => {
  dialogTrigger = button;
  dialog.showModal();
  document.body.style.overflow = 'hidden';
}));
document.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {if (event.target === dialog) {const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();}});
dialog.addEventListener('close', () => {document.body.style.overflow = ''; dialogTrigger?.focus();});

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {if (entry.isIntersecting) {entry.target.classList.add('visible'); observer.unobserve(entry.target);}});
}, {threshold:0.08});
document.querySelectorAll('.reveal').forEach(section => observer.observe(section));
