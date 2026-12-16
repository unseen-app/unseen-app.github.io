import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const directory=dirname(fileURLToPath(import.meta.url));
const read=file=>readFile(resolve(directory,file),'utf8');
const uri=async(file,type)=>`data:${type};base64,${(await readFile(resolve(directory,file))).toString('base64')}`;
const [source,baseCss,revisionCss,v3Css,privacy,main,portable,editorSource,editorCss,editorTheme,guardSource,importsSource,editorJs,font,mascot,background,icon,originalLogo]=await Promise.all([
  read('home-template.html'),read('preview.css'),read('revision.css'),read('v3.css'),read('privacy-demo.js'),read('v3-main.js'),read('portable-imports.js'),
  read('../workshop/index.html'),read('../workshop/workshop.css'),read('workshop-v2.css'),read('../workshop/file-guard.mjs'),read('../workshop/imports.mjs'),read('../workshop/workshop.js'),
  uri('../golos-text.ttf','font/ttf'),uri('assets/mascot-seated-web.png','image/png'),uri('assets/background-v3.svg','image/svg+xml'),uri('../icon.svg','image/svg+xml'),read('../wordmark.svg')
]);

/* Preserve the original six glyph paths; redraw the dissolving edge as vectors. */
const logo=originalLogo.replace('viewBox="0 -8 324 78"','viewBox="0 -8 352 78"')
  .replaceAll('#252525','#222a30').replaceAll('#F6821F','#f66327')
  .replace('<path d="M279 0h3v3h-3zM280 9h2v3h-2zM279 48h3v3h-3zM280 57h2v3h-2z" fill="black"/>','<path d="M277 0h6v5h-6zM275 11h8v5h-8zM279 22h4v5h-4zM275 34h8v5h-8zM278 46h5v5h-5zM275 57h8v5h-8z" fill="black"/>')
  .replace('</svg>','<g fill="#f66327" class="edge-fragments"><rect x="316" y="4" width="3" height="3"/><rect x="318" y="40" width="3" height="3"/><rect x="325" y="19" width="2" height="2"/><rect x="332" y="51" width="2" height="2"/><rect x="339" y="30" width="1.5" height="1.5"/></g><style>.edge-fragments{animation:drift 4s ease-in-out infinite}@keyframes drift{50%{transform:translateX(4px);opacity:.28}}@media(prefers-reduced-motion:reduce){.edge-fragments{animation:none}}</style></svg>');
await writeFile(resolve(directory,'assets/wordmark-v3.svg'),logo);
const logoUri='data:image/svg+xml;base64,'+Buffer.from(logo).toString('base64');
const assets=html=>html.replaceAll('../wordmark.svg',logoUri).replaceAll('../icon.svg',icon);
const cssAssets=css=>css.replaceAll('../golos-text.ttf',font).replaceAll('assets/background-v3.svg',background);

const motionControl=source.match(/<button class="motion-control"[\s\S]*?<\/button>/)[0];
let home=source.match(/<body[^>]*>([\s\S]*)<\/body>/)[1]
  .replace(/[ \t]*<section class="hero[^\n]*?data-view="(?:quiet|type)"[\s\S]*?<\/section>/g,'')
  .replace(/<div class="mascot-wrap">[\s\S]*?<\/div>/,'<div class="talisman-perch"><img src="'+mascot+'" width="280" height="420" alt="Талисман Unseen сидит на краю линии связи"></div>')
  .replace(/<span class="studio-mark"[\s\S]*?<\/span>/,'')
  .replace(/<aside class="studio"[\s\S]*?<\/aside>/,'')
  .replace(/<div class="concept-note"[\s\S]*?<\/div>/,'')
  .replace('<button class="button header-download"',motionControl+'<button class="button header-download"')
  .replace('Линия связи · доработка','Линия связи · макет')
  .replace('Ваш персонаж. Больше характера. Личное — под прикрытием.','Связь возвращается. Личное остаётся при тебе.')
  .replaceAll('href="workshop.html"','href="#workshop-page" data-page="workshop"')
  .replaceAll('class="reveal"','class="reveal visible"');
home=assets(home);

let editor=editorSource.match(/<body[^>]*>([\s\S]*)<\/body>/)[1]
  .replace('href="../" aria-label="На сайт Unseen"','href="#home-page" data-page="home" aria-label="На сайт Unseen"')
  .replace(/<a class="feedback"[\s\S]*?<\/a>/,'<a class="back-site" href="#home-page" data-page="home">На сайт</a>')
  .replace('0.5.1 / бета','Предпросмотр')
  .replace(/<details class="format-help">[\s\S]*?<\/details>/,'<details class="format-help"><summary>Форматы файлов</summary><p>JPEG, PNG, WebP, GIF и BMP. До 35 МБ и 40 Мп. GIF открывается первым кадром. Можно сохранить PNG, JPEG или PDF.</p></details>')
  .replace('Или попробовать на примере <span aria-hidden="true">↗</span>','Попробовать на примере')
  .replace('<section class="control-group watermark-settings">','<details class="advanced-control"><summary>Водяной знак</summary><section class="control-group watermark-settings">')
  .replace(/<\/section>\s*<section class="control-group export-settings">/,'</section></details><details class="advanced-control"><summary>Размер и формат</summary><section class="control-group export-settings">')
  .replace(/<\/section>\s*(<button class="button save")/,'</section></details>$1');
const save=editor.match(/<button class="button save"[^\n]+?<\/button>/)[0];
editor=editor.replace(save,'').replace('<button class="compare" id="compare" type="button" aria-pressed="false">Сравнить</button>','<div class="toolbar-actions"><button class="compare" id="compare" type="button" aria-pressed="false">Оригинал</button>'+save.replace(' <span aria-hidden="true">↓</span>','')+'</div>')
  .replaceAll('Скачать ещё раз ↓','Скачать ещё раз').replaceAll('Открыть картинку ↗','Открыть картинку');
editor=assets(editor);

const guard=guardSource.replace(/\bexport\s+(?=(?:const|function)\b)/g,'');
const pdf=importsSource.slice(importsSource.indexOf('export async function rasterPdf')).replace('export async function','async function');
let application=editorJs.replace(/^import[^\n]+\n/m,'')
  .replace('const $ = id => document.getElementById(id);','const $ = id => scope.querySelector(`[id="${id}"]`);')
  .replaceAll('document.querySelectorAll(','scope.querySelectorAll(')
  .replaceAll("document.addEventListener('keydown'","scope.addEventListener('keydown'")
  .replaceAll("document.addEventListener('paste'","scope.addEventListener('paste'");
const editorRuntime=`function initPortableWorkshop(root) {\nconst scope=root.querySelector('#workshop-page');\nconst guard=(()=>{\n${guard}\nreturn {checkName,checkBytes,dimensions};\n})();\n${pdf}\nconst {prepareFile,ACCEPT}=createPortableImageTools(guard,rasterPdf);\n${application}\n}\ninitPortableWorkshop(document.getElementById('unseen-v3'));`;
const script=privacy+'\n'+portable+'\n'+editorRuntime+'\n'+main;
new vm.Script(script,{filename:'unseen-v3-bundle.js'});
await writeFile(resolve(directory,'v3-bundle.js'),script);

let common=cssAssets(baseCss+'\n'+revisionCss+'\n'+v3Css);
const face=common.match(/@font-face\{[^}]+\}/)[0];
common=common.replace(face,'').replaceAll(':root{',':scope{');
let scopedEditor=cssAssets(editorCss+'\n'+editorTheme).replace(/@font-face\{[^}]+\}/,'').replaceAll(':root{',':scope{');
let styles=face+'\n@scope (#unseen-v3) {\n'+common+'\n}\n@scope (#workshop-page) {\n'+scopedEditor+'\n}\n#unseen-v3{font-family:Golos,Arial,sans-serif;font-size:16px;color:#222a30;--orange:#f66327;--ink:#222a30;--muted:#66727a;--line:#cbd4da;--paper:#dfe7ed;--ease:cubic-bezier(.22,1,.36,1)}\n#unseen-v3 [hidden]{display:none!important}\n#unseen-v3 .js .reveal,#unseen-v3 .reveal{opacity:1;transform:none}\n#unseen-v3 .skip{display:none}\n#unseen-v3 .studio{position:relative}\n#unseen-v3 .workshop-app{background-image:url('+background+');background-repeat:repeat-y;background-position:center top;background-size:1440px 1600px}\n';
for(const name of ['paper','ink','muted','line','orange','white','soft','ease'])styles=styles.replaceAll('--'+name,'--uv3-'+name);
const markup=`<div id="unseen-v3" data-initial-page="home" aria-label="Unseen — главная и мастерская"><section id="home-page">${home}</section><section id="workshop-page" class="workshop-app" hidden>${editor}</section></div>`;
const safeScript=script.replace(/<\/script/gi,'<\\/script');
const documentFor=initial=>`<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#dfe7ed"><title>Unseen — Линия связи</title><link rel="icon" href="${icon}"><style>html{scroll-behavior:smooth;scroll-padding-top:20px}body{margin:0;background:#dfe7ed}${styles}</style></head><body>${markup.replace('data-initial-page="home"',`data-initial-page="${initial}"`)}<script>${safeScript}</script></body></html>`;
const combined=documentFor('home'),editorOnly=documentFor('workshop');
await writeFile(resolve(directory,'unseen-v3.html'),combined);
await writeFile(resolve(directory,'index.html'),combined);
await writeFile(resolve(directory,'workshop.html'),editorOnly);

/* The same application in the conversation, with host icons instead of authored UI glyphs. */
let inlineMarkup=markup
  .replace('<svg class="power-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3v12M8 7a12 12 0 1 0 16 0"/></svg>','<i data-lucide="power" aria-hidden="true"></i>')
  .replace(/<svg viewBox="0 0 24 24"><rect x="2" y="5"[\s\S]*?<\/svg>/,'<i data-lucide="play" aria-hidden="true"></i>')
  .replace(/<svg viewBox="0 0 24 24"><path d="m3 11[\s\S]*?<\/svg>/,'<i data-lucide="send" aria-hidden="true"></i>')
  .replace(/<svg viewBox="0 0 20 20" aria-hidden="true">[\s\S]*?<\/svg>/g,'')
  .replace('<svg viewBox="0 0 24 24" fill="none"><path d="m4 3 15 11-7 1-3 6z" fill="currentColor" stroke="white" stroke-width="1.5"/></svg>','<i data-lucide="mouse-pointer-2" aria-hidden="true"></i>')
  .replace('<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M11 3v10"/></svg>','<i data-lucide="pause" aria-hidden="true"></i>');
const fragment=`<style>\n${styles}\n#unseen-v3 .connection-switch>svg{width:30px;height:30px;color:#f66327;stroke-width:1.7}#unseen-v3 .service-chip svg{width:22px;height:22px}#unseen-v3 .enter,#unseen-v3 .service-chip{animation:none}#unseen-v3 .motion-control>svg{width:16px;height:16px}\n</style>\n${inlineMarkup}\n<script>\n${safeScript}\n</script>\n`;
if(Buffer.byteLength(fragment)>1048576)throw Error('Inline file exceeds 1 MiB');
await writeFile(resolve(directory,'..','unseen-v3-inline.html'),fragment);
process.stdout.write(JSON.stringify({combined:'design-preview/unseen-v3.html',editor:'design-preview/workshop.html',standaloneKB:Math.round(Buffer.byteLength(combined)/1024),inlineKB:Math.round(Buffer.byteLength(fragment)/1024),bundledScriptSyntax:'passed'}));
