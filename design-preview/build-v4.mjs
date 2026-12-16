import './city.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const directory=dirname(fileURLToPath(import.meta.url));
const read=file=>readFile(resolve(directory,file),'utf8');
const write=(file,content)=>writeFile(resolve(directory,file),content);
const uri=async(file,type)=>'data:'+type+';base64,'+(await readFile(resolve(directory,file))).toString('base64');
const original=await read('../index.html');
const logo=(await read('assets/wordmark-v3.svg')).replace(/<style>.*?<\/style>/,'').replaceAll('#222a30','#172032');
const logoUri='data:image/svg+xml;base64,'+Buffer.from(logo).toString('base64');
const icon=await uri('../icon.svg','image/svg+xml');
const assets=html=>html.replaceAll('../wordmark.svg',logoUri).replaceAll('../icon.svg',icon);
const editorSource=await read('../workshop/index.html'),editorJs=await read('../workshop/workshop.js');
const guardSource=await read('../workshop/file-guard.mjs'),importsSource=await read('../workshop/imports.mjs');
const portable=await read('portable-imports.js'),main=await read('rooftop.js');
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
editor=assets(editor).replace('Предпросмотр','').replace('Покажи главное.<br><span>Личное прикрой.</span>','Мастерская<span>.</span>').replace('Сохранить картинку','Сохранить').replace('Оригинал</button>','Сравнить</button>');

const guard=guardSource.replace(/\bexport\s+(?=(?:const|function)\b)/g,'');
const pdf=importsSource.slice(importsSource.indexOf('export async function rasterPdf')).replace('export async function','async function');
let application=editorJs.replace(/^import[^\n]+\n/m,'')
  .replace('const $ = id => document.getElementById(id);','const $ = id => scope.querySelector(`[id="${id}"]`);')
  .replaceAll('document.querySelectorAll(','scope.querySelectorAll(')
  .replaceAll("document.addEventListener('keydown'","scope.addEventListener('keydown'")
  .replaceAll("document.addEventListener('paste'","scope.addEventListener('paste'");
application=application.replace(/if \(demo\) state\.regions = \[[\s\S]*?\];/,'if (demo) state.regions = [{...newRegion(68,501,610,193),type:"solid"}];')
 .replace(/    box\(0, 0, 1440,[\s\S]*?(?=    acceptImage\(demo,)/,await read('chat-example.js')+'\n')
 .replace("scope.addEventListener('paste', event => {","document.addEventListener('paste', event => { if(scope.hidden)return;")
 .replace("scope.addEventListener('keydown', event => {","document.addEventListener('keydown', event => { if(scope.hidden)return;");
const editorRuntime=`function initPortableWorkshop(root) {\nconst scope=root.querySelector('#workshop-page');\nconst guard=(()=>{\n${guard}\nreturn {checkName,checkBytes,dimensions};\n})();\n${pdf}\nconst {prepareFile,ACCEPT}=createPortableImageTools(guard,rasterPdf);\n${application}\n}\n`;

const cards=[...original.matchAll(/<article class="download-card">([\s\S]*?)<\/article>/g)];
const files=cards.map(([,card],i)=>{
 const link=card.match(/href="([^"]+)"/)[1],url=new URL(link,'https://unseen-app.github.io/').href;
 const name=card.match(/<h3>(.*?)<\/h3>/)[1],ver=card.match(/<span>(v[.\d]+)<\/span>/)[1];
 return '<a href="'+url+'" aria-label="Скачать Unseen для '+name+' '+ver+'">@'+['monitor','phone','tv'][i]+'<div><strong>'+name+'</strong><small>'+ver+' · '+(i===0?'x64 · ZIP':'8.0+ · APK')+'</small></div>@download</a>';
}).join('');
const steps=[...original.matchAll(/<ol class="steps [^"]*">[\s\S]*?<\/ol>/g)].map(([s],i)=>i?s.replace('<ol ','<ol hidden '):s).join('');
const faq=original.match(/<div class="faq">[\s\S]*?<\/div>/)[0];
const paths={
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8Z',download:'M12 3v12M7 10l5 5 5-5M4 16v4h16v-4',
 phone:'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2M11 18h2',
 monitor:'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M12 17v4M8 21h8',
 tv:'M4 6h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2M8 2l4 4 4-4M7 20v2m10-2v2',
 pointer:'M3 3l18 11-8 1-3 7Z',check:'M2 13l4 4L16 7m-6 8 2 2L22 7'
};
const home=(await read('rooftop.html')).replace('@downloads',files).replace('@steps',steps).replace('@faq',faq)
 .replaceAll('@logo',logoUri).replace('@sunset',await uri('assets/sunset.png','image/png')).replace('@night',await uri('assets/night.png','image/png')).replace('@mascot',await uri('assets/mascot-seated-web.png','image/png'));
const body=inline=>home.replace(/@(\w+)/g,(_,name)=>{
 if(!paths[name])throw Error(name);
 const host=({pointer:'mouse-pointer-2',check:'check-check',phone:'smartphone'})[name]||name;
 return inline?'<i data-lucide="'+host+'" class="ico" aria-hidden="true"></i>':'<svg viewBox="0 0 24 24" aria-hidden="true" class="ico" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
});
const font=await uri('../golos-text.ttf','font/ttf');
const editorStyles=(await Promise.all(['../workshop/workshop.css','workshop-v2.css','roof-editor.css'].map(read))).join('\n')
 .replace(/@font-face\{[^}]*\}/g,'').replace(/([^{}]+)\{([^{}]*)\}/g,(_,sel,decl)=>sel.split(',').map(s=>s.trim()===':root'?'#workshop-page':':where(#workshop-page) '+s.trim()).join(',')+'{'+decl+'}');
const css='@font-face{font-family:Golos;src:url('+font+') format("truetype");font-weight:100 900;font-display:swap}\n'+await read('rooftop.css')+'\n'+await read('responsive.css')+'\n'+editorStyles;
const script='(()=>{\n'+portable+'\n'+editorRuntime.replace("'Сохранить картинку '","'Сохранить '").replace("'Пример · вымышленные данные'","'Пример чата'")+'\n'+main+'\n})();';
new vm.Script(script);
const markup=(inline,page)=>'<div id="unseen4" data-initial-page="'+page+'" '+(inline?'data-fragment':'')+'><div id="home-page"'+(page==='home'?'':' hidden')+'>'+body(inline)+'</div><div id="workshop-page"'+(page==='workshop'?'':' hidden')+'>'+editor+'</div></div>';
const documentFor=page=>'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="icon" href="'+icon+'"><title>Unseen — Линия связи</title><style>body{margin:0;background:#fffbef}'+css+'</style></head><body>'+markup(false,page)+'<script>'+script+'</script></body></html>';
const html=documentFor('home');
await mkdir(resolve(directory,'unseen-rooftop/dist'),{recursive:true});
await Promise.all(['unseen-v4.html','index.html','unseen-rooftop/dist/index.html'].map(name=>write(name,html)));
await write('workshop.html',documentFor('workshop'));
const demo='<style>'+css.replaceAll('cursor:pointer','cursor:var(--cursor-interaction,auto)').replaceAll('100vh','100%')+'</style>'+markup(true,'home')+'<script>'+script+'</script>';
if(Buffer.byteLength(demo)>1000000)throw Error('Oversized mockup');
await write('../unseen-rooftop.html',demo);
console.log('bytes',Buffer.byteLength(html),Buffer.byteLength(demo));
