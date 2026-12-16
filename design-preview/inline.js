(() => {
  const root = document.getElementById('unseen-variants');
  if (!root) return;
  const connection = root.querySelector('.connection-switch');
  connection.classList.add('cursor-interaction');
  connection.addEventListener('click', () => {
    const active = connection.getAttribute('aria-pressed') !== 'true';
    connection.setAttribute('aria-pressed',String(active));
    connection.setAttribute('aria-label',active ? 'Выключить демонстрацию подключения' : 'Включить демонстрацию подключения');
    root.querySelector('.signal-art').dataset.connected = String(active);
    root.querySelector('[data-connection-text]').textContent = active ? 'Путь открыт' : 'Нажми, чтобы включить';
  });
  root.querySelectorAll('[data-download]').forEach(button => {
    button.classList.add('cursor-interaction');
    button.addEventListener('click',() => {
      const site = button.closest('.site');
      const current = site.querySelector('.inline-download');
      if (current) { current.remove(); return; }
      const panel = document.createElement('div');
      panel.className = 'inline-download';
      panel.setAttribute('role','region');
      panel.setAttribute('aria-label','Выбор устройства');
      panel.innerHTML = '<strong>На твоём устройстве.</strong><button type="button">Windows · x64 · ZIP</button><button type="button">Android · 8.0+ · APK</button><button type="button">Android TV · 8.0+ · APK</button><p aria-live="polite">Макет выбора устройства</p>';
      panel.querySelectorAll('button').forEach(choice => {
        choice.classList.add('cursor-interaction');
        choice.addEventListener('click',() => {panel.querySelector('p').textContent = 'Выбрано: ' + choice.textContent.split(' · ')[0] + '. В готовом сайте здесь начнётся скачивание.';});
      });
      site.appendChild(panel);
    });
  });
  root.querySelectorAll('.brand').forEach(brand => brand.addEventListener('click', event => event.preventDefault()));
  const replay = root.querySelector('.type-play');
  replay.classList.add('cursor-interaction');
  replay.addEventListener('click',() => {
    const hero = root.querySelector('.hero-type');
    hero.classList.remove('playing');
    requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('playing')));
  });
})();
