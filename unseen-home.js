const site = document.querySelector('#unseen');
const themeButton = site.querySelector('.light');
const motionButton = site.querySelector('.motion');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const example = site.querySelector('.example-chat');
const redactButton = example.querySelector('.hide-data');
const status = example.querySelector('[role="status"]');
const contact = example.querySelector('.contact-data');
const platforms = [...site.querySelectorAll('[data-os]')];
const instructions = [...site.querySelectorAll('.steps')];

let motionPaused = reducedMotion.matches;
let redactionTimer;
let observer;

themeButton.addEventListener('click', () => {
  const night = site.dataset.dark !== 'true';
  site.dataset.dark = String(night);
  themeButton.setAttribute('aria-pressed', String(night));
  themeButton.title = night ? 'Вернуть закат' : 'Ночной режим';
});

function showRedaction(hidden) {
  window.clearTimeout(redactionTimer);
  example.dataset.phase = hidden ? 'done' : 'idle';
  contact.setAttribute('aria-hidden', String(hidden));
  redactButton.disabled = false;
  redactButton.textContent = hidden ? 'Показать оригинал' : 'Скрыть контакты';
  status.textContent = hidden ? 'Контакты скрыты' : 'Пример переписки';
}

function setMotionPaused(paused) {
  motionPaused = paused;
  site.classList.toggle('paused', paused);
  motionButton.setAttribute('aria-pressed', String(paused));
  motionButton.title = paused ? 'Включить анимацию' : 'Приостановить анимацию';
  if (paused && example.dataset.phase === 'select') showRedaction(true);
}

function redactExample() {
  observer?.disconnect();
  if (example.dataset.phase === 'done') {
    showRedaction(false);
    return;
  }
  if (motionPaused) {
    showRedaction(true);
    return;
  }
  example.dataset.phase = 'select';
  redactButton.disabled = true;
  status.textContent = 'Выделяем контакты…';
  redactionTimer = window.setTimeout(() => showRedaction(true), 1650);
}

function selectPlatform(platform) {
  for (const button of platforms) {
    button.setAttribute('aria-pressed', String(button.dataset.os === platform));
  }
  for (const list of instructions) {
    list.hidden = !list.classList.contains(platform);
  }
}

motionButton.addEventListener('click', () => setMotionPaused(!motionPaused));
reducedMotion.addEventListener('change', event => setMotionPaused(event.matches));
redactButton.addEventListener('click', redactExample);
for (const button of platforms) {
  button.addEventListener('click', () => selectPlatform(button.dataset.os));
}

setMotionPaused(reducedMotion.matches);
selectPlatform(/Android/i.test(navigator.userAgent) ? 'android' : 'windows');
if ('IntersectionObserver' in window) {
  observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !motionPaused) redactExample();
  }, { threshold: 0.72 });
  observer.observe(example);
}
