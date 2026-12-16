import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const original = name => execFileSync('git', ['show', 'HEAD:' + name], { encoding: 'utf8' });
const read = name => readFile(new URL(name, import.meta.url), 'utf8');
const put = (name, value) => writeFile(new URL('../' + name, import.meta.url), value);
const homepage = original('index.html');
const prototype = await read('unseen-v5.html');
const approved = prototype.match(/<div id="home-page">([\s\S]+?)<\/div><div id="workshop-page"/)[1];
const relay = homepage.match(/<section class="relay-demo[\s\S]+?<\/section>/)[0];
const consent = homepage.match(/<aside class="privacy-banner[\s\S]+?<\/aside>/)[0];
const links = {
  workshop: 'workshop/',
  'https://unseen-app.github.io/privacy.html': 'privacy.html',
  'https://unseen-app.github.io/Unseen-0.99.7-108.apk': 'Unseen-0.99.7-108.apk',
  'https://unseen-app.github.io/Unseen-TV-0.1.4.apk': 'Unseen-TV-0.1.4.apk',
};
let images = 0;
const content = approved
  .replace(/data:image\/jpeg;base64,[A-Za-z0-9+/=]+/g, () => ['hero-sunset-v5.jpg', 'hero-night-v5.jpg'][images++])
  .replace(/data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+/g, 'wordmark-rooftop.svg')
  .replaceAll('href="#workshop" data-workshop','href="workshop/" data-workshop')
  .replace(/href="([^"]+)"/g, (attr, href) => links[href] ? `href="${links[href]}"` : attr)
  .replace(/(<a href="[^"]+" )(aria-label="Скачать Unseen для )/g, (match, start, label) => {
    const event = start.includes('github.com') ? 'windows' : start.includes('Unseen-TV-') ? 'tv' : 'android';
    return start + `data-umami-event="download_${event}" ` + label;
  })
  .replace('<nav>', '<nav aria-label="Основная навигация">')
  .replace('<div class="sky" id="start">', '<div class="sky" id="start"><span id="top"></span>')
  .replace('<div class="contact"><span><strong>Алексей Иванов</strong><br>+7 (000) 123-45-67<i>', '<div class="contact"><span><span class="contact-data"><strong>Алексей Иванов</strong><br>+7 (000) 123-45-67</span><i>')
  .replace('<div class="price">Бесплатно, без регистрации и подписки</div>', '<div class="price">Бесплатно, без регистрации и подписки</div>')
  .replace('class="how" href="https://www.instagram.com', 'class="how" data-umami-event="contact_instagram" href="https://www.instagram.com')
  .replace('</main>', '  <details class="relay-entry wrap" id="try-unseen">\n    <summary>Пробный запуск Unseen</summary>\n    '+relay.replace(' relay-demo',' relay-demo').replace('relay-demo wrap','relay-demo').replace(' id="try-unseen"','')+'\n  </details>\n</main>')
  .replace('<a href="https://yoomoney.ru/', '<a id="support" data-umami-event="support_project" href="https://yoomoney.ru/')
  .replace('</div></footer>', '<button id="privacy-settings" type="button" aria-controls="privacy-banner" aria-expanded="false">Настройки статистики</button></div></footer>');
if (images !== 2 || !content || !consent) throw Error('Approved homepage or expected source components missing');
const head = homepage.slice(0, homepage.indexOf('<body>'))
 .replace('<link rel="stylesheet" href="styles.css?v=6">', '<link rel="stylesheet" href="unseen-home.css?v=5">\n  <script defer src="unseen-home.js?v=5"></script>');
await put('index.html', head + '<body>\n<div id="unseen">\n<div id="home-page">\n' + content.trim() + '\n</div>\n' + consent + '\n</div>\n</body>\n</html>\n');
const css = (await read('rooftop-hd.css') + await read('responsive.css')).replaceAll('#unseen4', '#unseen');
await put('unseen-home.css', `@font-face {
  font-family: Golos;
  src: url("golos-text.ttf") format("truetype");
  font-weight: 100 900;
  font-display: swap;
}

html {
  scroll-behavior: smooth;
}

body {
  margin: 0;
  background: #fffbef;
}

`+css+`
#home-page .relay-entry { margin-block: 0 42px; }
#home-page .relay-entry > summary { padding: 18px 0; font-weight: 520; }
#home-page .relay-demo { margin: 12px 0 0; color: #252525; }
#home-page .demo-copy h2 { font-size: clamp(30px, 3.5vw, 52px); }
#home-page .demo-copy p { margin-top: 12px; }
#home-page .demo-submit { padding: 10px 14px; color: #fff; background: #252525; }
#home-page .demo-foot a { color: #8a3700; }
#home-page footer #privacy-settings { text-align: left; text-decoration: underline; text-underline-offset: 3px; }
#home-page footer #privacy-settings:hover { color: #ff9958; }
#unseen .privacy-banner { color: #252525; box-sizing: border-box; }
#unseen.paused .city * { transition: none; }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
}
`);
const editor = original('workshop/index.html');
const save = editor.match(/<button class="button save"[^\n]+?<\/button>/)[0];
const newEditor = editor.replace('href="workshop.css?v=6"','href="workshop.css?v=6"')
  .replace('<script src="workshop.js?v=6"', '<link rel="stylesheet" href="workshop-theme.css?v=5">\n  <script src="workshop.js?v=7"')
  .replace('../wordmark.svg','../wordmark-rooftop.svg')
  .replace('Покажи главное.<br><span>Личное прикрой.</span>', 'Мастерская<span>.</span>')
  .replace('Или попробовать на примере <span aria-hidden="true">↗</span>', 'Попробовать на примере')
  .replace(/<section class="control-group watermark-settings">/, '<details class="advanced-control"><summary>Водяной знак</summary><section class="control-group watermark-settings">')
  .replace(/<\/section>\s*<section class="control-group export-settings">/, '</section></details>\n        <details class="advanced-control"><summary>Размер и формат</summary><section class="control-group export-settings">')
  .replace('</section>\n\n        '+save, '</section></details>')
  .replace(/(<button class="compare"[^\n]+?<\/button>)/,'<div class="toolbar-actions">$1'+save.replace('Сохранить картинку <span aria-hidden="true">↓</span>', 'Сохранить')+'</div>');
if (newEditor.match(/id="save"/g).length !== 1 || newEditor.includes('class="button save" id="save" type="button">Сохранить картинку')) throw Error('Save button insertion failed');
await put('workshop/index.html', newEditor);
await put('workshop/workshop-theme.css', (await read('workshop-v2.css'))+'\n'+(await read('roof-editor.css'))+`
:root { font-weight: 400; }
.workspace-toolbar, .workspace-bottom { gap: 12px; }
.workspace .selection-row { padding-inline: 8px; }
.editor .workspace .save { margin: 0; }
.stage canvas { max-height: none; }
@media (max-width: 760px) {
  .format-help { width: 100%; }
  .document-nav { flex-wrap: wrap; }
  .toolbar-actions { margin-left: auto; }
}
`.replace(/:root \{ font-weight: 400; \}\n/,''));
const editorJs = original('workshop/workshop.js');
const example = await read('chat-example.js');
await put('workshop/workshop.js', editorJs
  .replace(/if \(demo\) state\.regions = \[[\s\S]*?\];/, 'if (demo) state.regions = [{ ...newRegion(68, 501, 610, 193), type: "solid" }];')
  .replace(/    box\(0, 0, 1440,[\s\S]*?(?=    acceptImage\(demo,)/, example+'\n')
  .replace('Пример · вымышленные данные', 'Пример чата')
  .replace("'Сохранить картинку '","'Сохранить '"));
await put('wordmark-rooftop.svg', (await read('assets/wordmark-v3.svg')).replace(/<style>.*?<\/style>/,'').replaceAll('#222a30','#172032'));
await copyFile(new URL('assets/hdhero-96.jpg', import.meta.url), new URL('../hero-sunset-v5.jpg', import.meta.url));
await copyFile(new URL('assets/hdnight-96.jpg', import.meta.url), new URL('../hero-night-v5.jpg', import.meta.url));
