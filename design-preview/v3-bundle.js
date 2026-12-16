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

function createPortableImageTools(guard, rasterPdf) {
  const ACCEPT = '.jpg,.jpeg,.jpe,.jfif,.png,.webp,.gif,.bmp';
  async function prepareFile(file, signal) {
    guard.checkName(file.name,file.size);
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(signal?.aborted) throw new DOMException('Отменено','AbortError');
    const kind=guard.checkBytes(file,bytes);
    if(!['jpeg','png','webp','gif','bmp'].includes(kind)) throw new Error('В этом автономном макете открываются JPEG, PNG, WebP, GIF и BMP.');
    const mime={jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',bmp:'image/bmp'}[kind];
    const blob=new Blob([bytes],{type:mime});
    let image,url,timer;
    try {
      const decode = async () => {
        if('createImageBitmap' in window) return createImageBitmap(blob,{imageOrientation:'from-image'});
        url=URL.createObjectURL(blob);
        const element=new Image();element.src=url;await element.decode();return element;
      };
      image=await Promise.race([decode(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Не удалось открыть изображение за 15 секунд.')),15000);})]);
      clearTimeout(timer);
      guard.dimensions(image.width,image.height);
      if(signal?.aborted) throw new DOMException('Отменено','AbortError');
      return {count:1,note:kind==='gif'?'GIF · открыт первый кадр.':'',render:async()=>image,dispose(){image?.close?.();if(url)URL.revokeObjectURL(url);}};
    } catch(error) {
      clearTimeout(timer);image?.close?.();if(url)URL.revokeObjectURL(url);throw error;
    }
  }
  return {ACCEPT,prepareFile,rasterPdf};
}

function initPortableWorkshop(root) {
const scope=root.querySelector('#workshop-page');
const guard=(()=>{
const MAX_FILE = 35 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const MAX_PAGES = 50;
const ACCEPT = '.jpg,.jpeg,.jpe,.jfif,.png,.webp,.gif,.bmp,.avif,.heic,.heif,.tif,.tiff,.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.csv';
const extensions = new Map([
  ['jpg','jpeg'],['jpeg','jpeg'],['jpe','jpeg'],['jfif','jpeg'],['png','png'],['webp','webp'],['gif','gif'],['bmp','bmp'],['avif','avif'],['heic','heif'],['heif','heif'],['tif','tiff'],['tiff','tiff'],
  ['pdf','pdf'],['docx','docx'],['xlsx','xlsx'],['pptx','pptx'],['odt','odt'],['ods','ods'],['odp','odp'],['txt','txt'],['csv','txt'],
]);
const executable = /^(exe|dll|com|scr|msi|msix|appx|bat|cmd|ps1|vbs|vbe|js|jse|mjs|cjs|hta|html?|xhtml|svgz?|php|py|sh|jar|wasm|lnk|url|reg)$/i;
const ascii = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const fail = text => { throw new Error(text); };
function dimensions(width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 20000 || height > 20000 || width * height > MAX_PIXELS) fail('Изображение слишком большое: максимум 40 Мп и 20 000 px по стороне.');
  return { width, height };
}

function checkName(name, size) {
  if (typeof name !== 'string' || name.length > 240 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069<>:"|?*\\/]/.test(name)) fail('Недопустимое имя файла. Переименуй файл без специальных символов.');
  if (!size || size > MAX_FILE) fail('Выбери непустой файл размером до 35 МБ.');
  const parts = name.toLowerCase().split('.');
  const kind = extensions.get(parts.pop());
  if (!kind) fail('Этот формат не поддерживается. Открой список разрешённых форматов под кнопкой загрузки.');
  if (parts.some(part => executable.test(part))) fail('Файл с двойным исполняемым расширением не принимается.');
  return kind;
}

function sniff(bytes) {
  if (bytes.length < 4) return 'unknown';
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 8 && bytes.subarray(0,8).every((value,index) => value === [137,80,78,71,13,10,26,10][index])) return 'png';
  if (ascii(bytes,0,4) === 'RIFF' && ascii(bytes,8,12) === 'WEBP') return 'webp';
  if (['GIF87a','GIF89a'].includes(ascii(bytes,0,6))) return 'gif';
  if (ascii(bytes,0,2) === 'BM') return 'bmp';
  if ((ascii(bytes,0,2) === 'II' && v.getUint16(2,true) === 42) || (ascii(bytes,0,2) === 'MM' && v.getUint16(2,false) === 42)) return 'tiff';
  if (ascii(bytes,0,5) === '%PDF-') return 'pdf';
  if (v.getUint32(0,true) === 0x04034b50) return 'zip';
  if (ascii(bytes,0,2) === 'MZ' || ascii(bytes,0,4) === '\x7fELF' || ascii(bytes,0,4) === '\0asm' || [0xd0,0xcf,0x11,0xe0].every((b,i)=>bytes[i]===b)) return 'executable';
  if (bytes.length >= 16 && ascii(bytes,4,8) === 'ftyp') {
    const size = v.getUint32(0);
    if (size < 16 || size > Math.min(bytes.length,4096) || size % 4) return 'unknown';
    const brands = [ascii(bytes,8,12)];
    for (let i=16;i<size;i+=4) brands.push(ascii(bytes,i,i+4));
    if (brands.some(b=>['avif','avis'].includes(b))) return 'avif';
    if (brands.some(b=>['heic','heix','hevc','hevx','mif1','msf1'].includes(b))) return 'heif';
  }
  return 'unknown';
}

function checkImage(bytes, kind) {
  const v = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (kind === 'png') {
    if (bytes.length < 45 || ascii(bytes,12,16) !== 'IHDR' || v.getUint32(8) !== 13) fail('Повреждена структура PNG.');
    const size = dimensions(v.getUint32(16),v.getUint32(20));
    let offset=8, count=0, ended=false;
    while (offset+12<=bytes.length && ++count<10000) {
      const length=v.getUint32(offset), type=ascii(bytes,offset+4,offset+8);
      if (length>MAX_FILE || offset+length+12>bytes.length) fail('Повреждена структура PNG.');
      offset+=length+12;
      if(type==='IEND'){if(length!==0 || offset!==bytes.length) fail('После PNG обнаружены посторонние данные.');ended=true;break;}
    }
    if(!ended) fail('PNG не завершён.');
    return size;
  }
  if (kind === 'jpeg') {
    if(bytes.length<4 || bytes.at(-2)!==0xff || bytes.at(-1)!==0xd9) fail('JPEG повреждён или содержит данные после конца изображения.');
    let offset=2;
    while(offset+4<bytes.length){
      if(bytes[offset++]!==0xff) fail('Повреждена структура JPEG.');
      while(bytes[offset]===0xff)offset++;
      const marker=bytes[offset++];
      if(marker===0xda || marker===0xd9)break;
      if(marker===0x01 || (marker>=0xd0&&marker<=0xd7))continue;
      const length=v.getUint16(offset);
      if(length<2 || offset+length>bytes.length) fail('Повреждена структура JPEG.');
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker))return dimensions(v.getUint16(offset+5),v.getUint16(offset+3));
      offset+=length;
    }
    fail('В JPEG не найдены размеры изображения.');
  }
  if(kind==='gif'){
    if(bytes.length<14 || bytes.at(-1)!==0x3b)fail('GIF повреждён или содержит посторонние данные.');
    return dimensions(v.getUint16(6,true),v.getUint16(8,true));
  }
  if(kind==='bmp'){
    if(bytes.length<54 || v.getUint32(2,true)!==bytes.length || v.getUint32(10,true)>=bytes.length)fail('Повреждена структура BMP.');
    if(v.getUint32(14,true)<40)fail('Эта версия BMP не поддерживается.');
    return dimensions(v.getInt32(18,true),Math.abs(v.getInt32(22,true)));
  }
  if(kind==='webp'){
    if(bytes.length<30 || v.getUint32(4,true)+8!==bytes.length)fail('Повреждена структура WebP.');
    const type=ascii(bytes,12,16);
    if(type==='VP8X')return dimensions(1+bytes[24]+bytes[25]*256+bytes[26]*65536,1+bytes[27]+bytes[28]*256+bytes[29]*65536);
    if(type==='VP8L' && bytes[20]===0x2f)return dimensions(1+((bytes[21]|bytes[22]<<8)&0x3fff),1+((bytes[22]>>6|bytes[23]<<2|bytes[24]<<10)&0x3fff));
    if(type==='VP8 ' && ascii(bytes,23,26)==='\x9d\x01\x2a')return dimensions(v.getUint16(26,true)&0x3fff,v.getUint16(28,true)&0x3fff);
    fail('Этот вариант WebP не поддерживается.');
  }
  if(kind==='tiff'){
    const little=ascii(bytes,0,2)==='II';
    const offset=v.getUint32(4,little);
    if(offset<8 || offset+2>bytes.length)fail('Повреждена структура TIFF.');
    const count=v.getUint16(offset,little);
    if(count>512 || offset+2+count*12+4>bytes.length)fail('Слишком сложная или повреждённая структура TIFF.');
    let width=0,height=0;
    for(let i=0;i<count;i++){
      const p=offset+2+i*12,tag=v.getUint16(p,little),type=v.getUint16(p+2,little),amount=v.getUint32(p+4,little);
      if(tag===256||tag===257){if(amount!==1 || ![3,4].includes(type))fail('Некорректные размеры TIFF.');const n=type===3?v.getUint16(p+8,little):v.getUint32(p+8,little);if(tag===256)width=n;else height=n;}
    }
    return dimensions(width,height);
  }
  // ISO-BMFF containers are decoded only by the resource-limited, terminable worker.
  if(kind==='avif'||kind==='heif'){
    let offset=0,boxes=0;
    while(offset<bytes.length && ++boxes<10000){
      if(offset+8>bytes.length)fail('Повреждён контейнер изображения.');
      let size=v.getUint32(offset),header=8;
      if(size===1){if(offset+16>bytes.length || v.getUint32(offset+8)!==0)fail('Слишком большой блок изображения.');size=v.getUint32(offset+12);header=16;}
      if(size===0)size=bytes.length-offset;
      if(size<header || offset+size>bytes.length)fail('Повреждён контейнер изображения.');
      offset+=size;
    }
    if(offset!==bytes.length)fail('Слишком сложный контейнер изображения.');
    return null;
  }
  return null;
}

function checkBytes(file, bytes) {
  const kind=checkName(file.name,file.size);
  const actual=sniff(bytes);
  const office=['docx','xlsx','pptx','odt','ods','odp'].includes(kind);
  if(kind==='txt'){
    if(actual!=='unknown')fail('Содержимое файла не соответствует текстовому документу.');
  }else if((office&&actual!=='zip')||(!office&&actual!==kind))fail('Содержимое файла не соответствует его расширению. Переименование файла не меняет его формат.');
  if(!office&&!['pdf','txt'].includes(kind))checkImage(bytes,kind);
  if(kind==='pdf'){
    const tail=new TextDecoder('latin1').decode(bytes.subarray(Math.max(0,bytes.length-1024)));
    if(!/%%EOF[\x00\t\n\r\f ]*$/.test(tail))fail('PDF повреждён или содержит посторонние данные после конца документа.');
  }
  return kind;
}

function zipDirectory(bytes) {
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=-1;
  for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--){if(v.getUint32(p,true)===0x06054b50 && p+22+v.getUint16(p+20,true)===bytes.length){end=p;break;}}
  if(end<0)fail('Повреждена структура офисного документа.');
  const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true),start=v.getUint32(end+16,true);
  if(v.getUint16(end+4,true)||v.getUint16(end+6,true)||v.getUint16(end+8,true)!==count||count>1500||!count||start+size!==end)fail('Многотомные, ZIP64 и слишком сложные документы не поддерживаются.');
  let offset=start,total=0;
  const entries=new Map(),ranges=[];
  for(let i=0;i<count;i++){
    if(offset+46>end || v.getUint32(offset,true)!==0x02014b50)fail('Повреждён каталог офисного документа.');
    const flags=v.getUint16(offset+8,true),method=v.getUint16(offset+10,true),crc=v.getUint32(offset+16,true),compressed=v.getUint32(offset+20,true),original=v.getUint32(offset+24,true);
    const n=v.getUint16(offset+28,true),extra=v.getUint16(offset+30,true),comment=v.getUint16(offset+32,true),local=v.getUint32(offset+42,true);
    if(offset+46+n+extra+comment>end)fail('Повреждён каталог офисного документа.');
    let name;
    try{name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset+46,offset+46+n));}catch{fail('Некорректное имя части документа.');}
    if(!name || name.length>240 || /[\x00-\x1f\\:]/.test(name)||name.startsWith('/')||name.split('/').some(p=>p==='..'||p==='.')||entries.has(name))fail('Небезопасная структура офисного документа.');
    if(flags&0x2041 || ![0,8].includes(method))fail('Зашифрованные документы и этот тип сжатия не поддерживаются.');
    total+=original;
    if(original>16*1024*1024 || total>64*1024*1024 || original>Math.max(1024*1024,compressed*200))fail('Документ превышает ограничения на распаковку.');
    if(/(?:^|\/)(?:vba|activex|embeddings|externallinks|scripts|basic|macros)(?:\/|\.|$)|\.(?:exe|dll|js|vbs|bin|ole|wasm|jar|html?|svg)$/i.test(name))fail('Документ содержит макросы, вложенный код или активное содержимое.');
    if(local+30>start || v.getUint32(local,true)!==0x04034b50)fail('Повреждён блок офисного документа.');
    const ln=v.getUint16(local+26,true),le=v.getUint16(local+28,true),data=local+30+ln+le;
    if(v.getUint16(local+6,true)!==flags || v.getUint16(local+8,true)!==method || ascii(bytes,local+30,local+30+ln)!==name || data+compressed>start)fail('Несогласованная структура офисного документа.');
    ranges.push([local,data+compressed]);
    entries.set(name,{name,original,compressed,crc,method,data});
    offset+=46+n+extra+comment;
  }
  if(offset!==end)fail('Некорректный каталог документа.');
  ranges.sort((a,b)=>a[0]-b[0]);
  for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])fail('Части документа перекрываются.');
  return entries;
}

return {checkName,checkBytes,dimensions};
})();
async function rasterPdf(canvas) {
  const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
  if(!jpeg)fail('Не удалось подготовить PDF.');
  const data=new Uint8Array(await jpeg.arrayBuffer());
  const encoder=new TextEncoder(),parts=[],offsets=[0];let length=0;
  const push=value=>{const bytes=typeof value==='string'?encoder.encode(value):value;parts.push(bytes);length+=bytes.length;};
  const object=(id,text)=>{offsets[id]=length;push(`${id} 0 obj\n${text}\nendobj\n`);};
  const w=canvas.width*.75,h=canvas.height*.75;
  push('%PDF-1.4\n%Unseen raster copy\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets[4]=length;push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`);push(data);push('\nendstream\nendobj\n');
  const content=`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q\n`;object(5,`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`);
  const xref=length;push('xref\n0 6\n0000000000 65535 f \n');
  for(let i=1;i<=5;i++)push(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
}

const {prepareFile,ACCEPT}=createPortableImageTools(guard,rasterPdf);
'use strict';

(() => {
  const $ = id => scope.querySelector(`[id="${id}"]`);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const source = document.createElement('canvas');
  const scene = document.createElement('canvas');
  const tile = document.createElement('canvas');
  const state = { regions: [], selected: null, history: [], tool: 'solid', color: '#252525', size: 24, soft: false, original: false, ready: false, busy: false, name: 'Пример', serial: 0, turns: 0, cropMode: 'full', cropRect: null, cropping: false, cropDraft: null };
  let drag = null;
  let frame = 0;
  let loadVersion = 0;
  let savedURL = null;
  let savedBlob = null;
  let savedName = '';
  let documentFile = null;
  let pageIndex = 0;
  let pageEdits = new Map();
  let importAbort = null;
  $('file').accept = ACCEPT;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const selected = () => state.regions.find(region => region.id === state.selected);
  const validCrop = () => state.cropDraft && state.cropDraft.w >= 4 && state.cropDraft.h >= 4;
  const snapshot = () => JSON.stringify({ regions: state.regions, turns: state.turns, cropMode: state.cropMode, cropRect: state.cropRect });
  const status = (text, error = false) => { $('status').textContent = text; $('status').classList.toggle('error', error); };

  function restore(previous) {
    Object.assign(state, JSON.parse(previous));
    state.cropping = false;
    state.cropDraft = null;
    $('crop').value = state.cropMode;
  }

  function remember(previous = snapshot()) {
    state.history.push(previous);
    if (state.history.length > 40) state.history.shift();
  }

  function view() {
    if (!state.cropping && state.cropMode === 'custom' && state.cropRect) return { ...state.cropRect };
    if (!state.cropping && state.cropMode === 'avatar') {
      const side = Math.min(source.width, source.height);
      return { x: Math.floor((source.width - side) / 2), y: Math.floor((source.height - side) / 2), w: side, h: side };
    }
    return { x: 0, y: 0, w: source.width, h: source.height };
  }

  function oriented(area = view()) {
    return state.turns % 2 ? { w: area.h, h: area.w } : { w: area.w, h: area.h };
  }

  function outputSize() {
    const size = oriented();
    const limit = $('resize').value === 'original' ? Math.max(size.w, size.h) : $('resize').value === 'custom' ? clamp(Number($('long-edge').value) || 1200, 64, 4096) : Number($('resize').value);
    const scale = Math.min(1, limit / Math.max(size.w, size.h));
    return { w: Math.max(1, Math.round(size.w * scale)), h: Math.max(1, Math.round(size.h * scale)) };
  }

  function rotateContext(c, size) {
    if (state.turns === 1) { c.translate(size.h, 0); c.rotate(Math.PI / 2); }
    if (state.turns === 2) { c.translate(size.w, size.h); c.rotate(Math.PI); }
    if (state.turns === 3) { c.translate(0, size.w); c.rotate(-Math.PI / 2); }
  }

  function paintImage(c, image, area, size) {
    const rotated = oriented(area);
    c.save();
    c.scale(size.w / rotated.w, size.h / rotated.h);
    rotateContext(c, area);
    c.drawImage(image, area.x, area.y, area.w, area.h, 0, 0, area.w, area.h);
    c.restore();
  }

  function paintWatermark(c, size) {
    const label = $('watermark-text').value.trim();
    if (!$('watermark').checked || !label) return;
    const date = $('watermark-date-enabled').checked ? $('watermark-date').value : '';
    const suffix = /^\d{4}-\d{2}-\d{2}$/.test(date) ? ` · ${date.split('-').reverse().join('.')}` : '';
    const text = label + suffix;
    const font = Math.max(10, Math.min(size.w, size.h) * .043);
    c.save();
    c.globalAlpha = Number($('watermark-opacity').value) / 100;
    c.fillStyle = '#252525';
    c.font = `600 ${font}px Golos, Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.translate(size.w / 2, size.h / 2);
    c.rotate(-Math.PI / 6);
    const span = Math.hypot(size.w, size.h);
    const stepX = c.measureText(text).width + font * 3;
    const stepY = font * 4.5;
    for (let row = -Math.ceil(span / stepY); row <= Math.ceil(span / stepY); row++) {
      for (let col = -Math.ceil(span / stepX); col <= Math.ceil(span / stepX); col++) {
        c.fillText(text, col * stepX + (row % 2 ? stepX / 2 : 0), row * stepY);
      }
    }
    c.restore();
  }

  function compose() {
    const c = scene.getContext('2d');
    c.clearRect(0, 0, scene.width, scene.height);
    c.drawImage(source, 0, 0);
    // Opaque masks stay on top even when a later pixel region overlaps them.
    const ordered = [...state.regions.filter(r => r.type === 'pixel'), ...state.regions.filter(r => r.type === 'solid')];
    for (const r of ordered) {
      const x = Math.floor(r.x), y = Math.floor(r.y);
      const w = Math.min(scene.width - x, Math.ceil(r.x + r.w) - x);
      const h = Math.min(scene.height - y, Math.ceil(r.y + r.h) - y);
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      if (r.type === 'solid') {
        c.fillStyle = r.color;
        c.fillRect(x, y, w, h);
      } else {
        tile.width = Math.max(1, Math.ceil(w / r.size));
        tile.height = Math.max(1, Math.ceil(h / r.size));
        const t = tile.getContext('2d');
        t.imageSmoothingEnabled = true;
        t.imageSmoothingQuality = 'high';
        t.drawImage(source, x, y, w, h, 0, 0, tile.width, tile.height);
        c.imageSmoothingEnabled = false;
        if (r.soft) c.filter = `blur(${Math.max(1, r.size * .08)}px)`;
        c.drawImage(tile, 0, 0, tile.width, tile.height, x - (r.soft ? 2 : 0), y - (r.soft ? 2 : 0), w + (r.soft ? 4 : 0), h + (r.soft ? 4 : 0));
      }
      c.restore();
    }
  }

  function fitCanvas() {
    const area = oriented();
    const css = getComputedStyle($('stage'));
    const available = $('stage').clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const limit = innerWidth <= 720 ? Math.max(240, Math.min(480, innerHeight * .55)) : 620;
    const width = Math.min(area.w, available, limit * area.w / area.h);
    canvas.style.width = `${Math.max(1, width)}px`;
    canvas.style.height = `${Math.max(1, width * area.h / area.w)}px`;
  }

  function render() {
    frame = 0;
    if (!state.ready) return;
    const area = view();
    const size = oriented(area);
    if (canvas.width !== size.w || canvas.height !== size.h) { canvas.width = size.w; canvas.height = size.h; }
    compose();
    ctx.clearRect(0, 0, size.w, size.h);
    paintImage(ctx, state.original ? source : scene, area, size);
    if (!state.original) paintWatermark(ctx, size);
    const r = state.cropping ? state.cropDraft : selected();
    if (r && !state.original) {
      const scale = size.w / (canvas.getBoundingClientRect().width || size.w);
      ctx.save();
      rotateContext(ctx, area);
      if (state.cropping) {
        ctx.fillStyle = '#25252588';
        ctx.beginPath(); ctx.rect(0, 0, area.w, area.h); ctx.rect(r.x, r.y, r.w, r.h); ctx.fill('evenodd');
      }
      ctx.strokeStyle = '#f6821f';
      ctx.lineWidth = 2 * scale;
      ctx.setLineDash([5 * scale, 4 * scale]);
      ctx.strokeRect(r.x - area.x, r.y - area.y, r.w, r.h);
      ctx.setLineDash([]);
      ctx.fillStyle = '#f6821f';
      ctx.fillRect(r.x + r.w - area.x - 5 * scale, r.y + r.h - area.y - 5 * scale, 10 * scale, 10 * scale);
      ctx.restore();
    }
    const output = outputSize();
    $('dimensions').textContent = `${size.w} × ${size.h}` + (output.w !== size.w || output.h !== size.h ? ` → ${output.w} × ${output.h}` : '');
    $('filename').textContent = state.name;
    $('region-count').textContent = `Областей: ${state.regions.length}`;
    $('selection-state').textContent = state.cropping ? 'Режим обрезки' : r ? `Область ${state.regions.indexOf(r) + 1}` : 'Новая область';
    $('undo').disabled = (!state.history.length && !state.cropping) || state.busy;
    $('clear').disabled = (!state.regions.length && !state.cropping) || state.busy;
    $('clear').textContent = state.cropping ? 'Отменить обрезку' : 'Сбросить маски';
    $('remove').disabled = !selected() || state.busy || state.cropping;
    $('save').disabled = state.busy;
    $('page-prev').disabled = state.busy || pageIndex <= 0;
    $('page-next').disabled = state.busy || !documentFile || pageIndex >= documentFile.count-1;
    $('page-select').disabled = state.busy;
    $('save').firstChild.textContent = state.cropping && validCrop() ? 'Обрезать и сохранить ' : 'Сохранить картинку ';
    $('crop-toolbar').hidden = !state.cropping;
    $('crop-apply').disabled = !validCrop();
    $('crop-edit').textContent = state.cropping ? '✓ Обрезать' : '✂ Выбрать кадр';
    $('crop-cancel-side').hidden = !state.cropping;
    $('crop-redraw').disabled = !state.cropDraft;
    $('crop-guide').textContent = validCrop() ? 'Кадр выбран. Нажми «Обрезать» или «Сохранить».' : 'Выдели фрагмент на фото';
    $('compare').setAttribute('aria-pressed', String(state.original));
    $('compare').textContent = state.original ? 'К обработке' : 'Сравнить';
    $('original-label').hidden = !state.original;
    $('instruction').textContent = state.cropping ? 'Для возврата к маскам нажми «Закрыть» или «Пиксели».' : state.original ? 'Сохранится обработанная версия. Нажми «К обработке», чтобы продолжить.' : 'Проведи пальцем или мышью, чтобы выделить область';
    fitCanvas();
    window.UnseenTelegram?.sync();
    window.UnseenTelegram?.ready();
  }

  function requestRender() { if (!frame) frame = requestAnimationFrame(render); }
  function showCanvas() { requestAnimationFrame(() => canvas.scrollIntoView({ block: 'center', behavior: 'instant' })); }

  function syncTools() {
    const r = selected();
    if (r) { state.tool = r.type; state.color = r.color; state.size = r.size; state.soft = r.soft; }
    scope.querySelectorAll('[data-tool]').forEach(button => {
      const active = !state.cropping && button.dataset.tool === state.tool;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    scope.querySelectorAll('[data-color]').forEach(button => {
      const active = button.dataset.color === state.color;
      button.classList.toggle('chosen', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $('solid-options').hidden = state.tool !== 'solid';
    $('pixel-options').hidden = state.tool !== 'pixel';
    $('strength').value = state.size;
    $('strength-value').value = state.size;
    $('soft').checked = state.soft;
  }

  function newRegion(x, y, w, h) {
    return { id: ++state.serial, x, y, w, h, type: state.tool, color: state.color, size: state.size, soft: state.soft };
  }

  function acceptImage(image, name, originalWidth, originalHeight, demo = false) {
    const scale = Math.min(1, 4096 / image.width, 4096 / image.height, Math.sqrt(6_000_000 / (image.width * image.height)));
    source.width = Math.max(1, Math.round(image.width * scale));
    source.height = Math.max(1, Math.round(image.height * scale));
    source.getContext('2d').drawImage(image, 0, 0, source.width, source.height);
    scene.width = source.width;
    scene.height = source.height;
    state.regions = [];
    state.history = [];
    state.selected = null;
    state.original = false;
    state.turns = 0;
    state.cropMode = 'full';
    state.cropRect = null;
    state.cropDraft = null;
    state.cropping = false;
    state.ready = true;
    state.name = name;
    $('crop').value = 'full';
    if (demo) state.regions = [
      { ...newRegion(120, 245, 220, 220), type: 'pixel', size: 34 },
      { ...newRegion(392, 455, 382, 56), type: 'solid' },
    ];
    syncTools();
    render();
    status(demo ? 'Открыт пример с вымышленными данными. Попробуй двигать маски или загрузи своё фото.' : scale < 1 ? `Фото уменьшено с ${originalWidth} × ${originalHeight} до ${source.width} × ${source.height} для обработки на устройстве.` : 'Изображение открыто на устройстве. Выдели то, что хочешь прикрыть.');
  }

  async function openFile(file) {
    if (!file) return;
    importAbort?.abort();
    const controller = new AbortController();
    importAbort = controller;
    const version = ++loadVersion;
    state.busy = true;
    $('editor').setAttribute('aria-busy', 'true');
    $('save').disabled = true;
    status('Проверяем содержимое файла и открываем на устройстве…');
    let prepared;
    try {
      prepared = await prepareFile(file,controller.signal);
      const image = await prepared.render(0);
      if (version !== loadVersion) { prepared.dispose(); return; }
      documentFile?.dispose();
      documentFile = prepared;
      documentFile.name = file.name;
      pageIndex = 0; pageEdits = new Map();
      acceptImage(image, file.name, image.width, image.height);
      updatePages();
      if (prepared.note) status(prepared.note);
    } catch(error) {
      if (prepared && prepared !== documentFile) prepared.dispose();
      if (version === loadVersion && error.name !== 'AbortError') status(/[а-яё]/i.test(error.message||'') ? error.message : 'Не удалось открыть файл. Он повреждён, слишком сложен или не поддерживается.', true);
    } finally {
      if (version === loadVersion) {
        if(importAbort === controller) importAbort = null;
        state.busy = false;
        $('editor').setAttribute('aria-busy', 'false');
        $('save').disabled = !state.ready;
        requestRender();
      }
    }
  }

  function updatePages() {
    const count = documentFile?.count || 1;
    $('document-nav').hidden = count <= 1;
    $('document-note').hidden = !documentFile?.note;
    $('document-note').textContent = documentFile?.note || '';
    $('page-select').replaceChildren(...Array.from({length:count},(_,index)=>{
      const option = document.createElement('option'); option.value = String(index); option.textContent = `${index+1} / ${count}`; return option;
    }));
    $('page-select').value = String(pageIndex);
  }
  async function changePage(index) {
    if(!documentFile || state.busy || !Number.isInteger(index) || index<0 || index>=documentFile.count || index===pageIndex)return;
    finishCropForEditing();
    pageEdits.set(pageIndex,snapshot());
    const current = documentFile, version = ++loadVersion;
    state.busy = true; $('editor').setAttribute('aria-busy','true'); requestRender();
    status('Открываем страницу…');
    try {
      const image = await current.render(index);
      if(version!==loadVersion)return;
      pageIndex=index;
      acceptImage(image,current.name,image.width,image.height);
      if(pageEdits.has(index)){restore(pageEdits.get(index));syncTools();}
      updatePages();
      status(`Страница ${index+1} из ${current.count}. Сохраняется только текущая страница.`);
    }catch(error){if(version===loadVersion)status(error.message||'Не удалось открыть страницу.',true);}
    finally{if(version===loadVersion){state.busy=false;$('editor').setAttribute('aria-busy','false');$('page-select').value=String(pageIndex);requestRender();}}
  }
  $('page-prev').addEventListener('click',()=>changePage(pageIndex-1));
  $('page-next').addEventListener('click',()=>changePage(pageIndex+1));
  $('page-select').addEventListener('change',()=>changePage(Number($('page-select').value)));

  function drawExample() {
    importAbort?.abort(); importAbort=null;
    documentFile?.dispose(); documentFile=null; pageEdits=new Map(); pageIndex=0; updatePages();
    ++loadVersion;
    state.busy = false;
    $('editor').setAttribute('aria-busy', 'false');
    const demo = document.createElement('canvas');
    demo.width = 1440;
    demo.height = 1000;
    const c = demo.getContext('2d');
    const box = (x, y, w, h, color, radius = 20) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill(); };
    const text = (value, x, y, size = 30, color = '#252525', weight = 400) => { c.font = `${weight} ${size}px Golos, Arial, sans-serif`; c.fillStyle = color; c.fillText(value, x, y); };
    box(0, 0, 1440, 1000, '#f4f4f4', 0);
    box(60, 55, 1320, 100, '#ffffff');
    text('UNSEEN / ЛИЧНОЕ', 105, 117, 30, '#252525', 650);
    box(920, 83, 410, 44, '#fff0e3', 9);
    text('ДЕМО · ВЫМЫШЛЕННЫЕ ДАННЫЕ', 943, 111, 17, '#a94e05', 550);
    box(60, 185, 1320, 750, '#ffffff');
    box(120, 245, 220, 220, '#fff0e3', 35);
    // A fictional face drawn locally, with no remote or personal image involved.
    c.fillStyle = '#252525'; c.beginPath(); c.arc(230, 325, 63, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f1b78d'; c.beginPath(); c.ellipse(230, 330, 48, 61, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#252525'; c.beginPath(); c.ellipse(227, 291, 53, 28, -.15, 0, Math.PI * 2); c.fill();
    box(147, 389, 166, 76, '#f6821f', 40);
    text('Алексей · пример', 390, 303, 54, '#252525', 600);
    text('Скриншот профиля', 393, 353, 27, '#777777');
    text('Телефон', 393, 432, 21, '#777777');
    text('+7 000 123-45-67', 393, 499, 39, '#252525', 520);
    text('Имя пользователя', 393, 577, 21, '#777777');
    text('@example_user', 393, 634, 35, '#252525', 500);
    box(889, 401, 420, 368, '#fff0e3');
    text('Можно делиться.', 927, 466, 32, '#252525', 600);
    text('Личное прикрыто.', 927, 509, 32, '#252525', 600);
    text('Выдели любую область', 927, 588, 23, '#9c5b26');
    text('и попробуй инструменты.', 927, 624, 23, '#9c5b26');
    for (let i = 0; i < 9; i++) box(929 + (i % 5) * 39, 676 + Math.floor(i / 5) * 30, 20, 20, i % 3 === 0 ? '#252525' : '#f6821f', 0);
    c.strokeStyle = '#ebebeb'; c.lineWidth = 2; c.beginPath(); c.moveTo(120, 814); c.lineTo(1310, 814); c.stroke();
    text('Сначала проверь результат, затем отправляй.', 120, 875, 25, '#777777');
    acceptImage(demo, 'Пример · вымышленные данные', 1440, 1000, true);
  }

  function point(event) {
    const bounds = canvas.getBoundingClientRect();
    const area = view();
    const size = oriented(area);
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1) * size.w;
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1) * size.h;
    if (state.turns === 1) return { x: area.x + y, y: area.y + area.h - x };
    if (state.turns === 2) return { x: area.x + area.w - x, y: area.y + area.h - y };
    if (state.turns === 3) return { x: area.x + area.w - y, y: area.y + x };
    return { x: x + area.x, y: y + area.y };
  }

  canvas.addEventListener('pointerdown', event => {
    if (!state.ready || state.busy || drag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    state.original = false;
    const p = point(event);
    const area = view();
    const margin = 16 * oriented(area).w / canvas.getBoundingClientRect().width;
    const r = state.cropping ? state.cropDraft : selected();
    const resize = r && Math.abs(p.x - r.x - r.w) < margin && Math.abs(p.y - r.y - r.h) < margin;
    const candidates = state.cropping ? (r ? [r] : []) : [...state.regions].reverse();
    const hit = resize ? r : candidates.find(item => p.x >= item.x && p.x <= item.x + item.w && p.y >= item.y && p.y <= item.y + item.h);
    if (!state.cropping && !hit && state.regions.length >= 50) { status('В тестовой версии можно добавить до 50 областей. Удали лишнюю область.', true); return; }
    drag = { pointer: event.pointerId, start: p, previous: snapshot(), cropping: state.cropping, oldDraft: state.cropDraft ? { ...state.cropDraft } : null, mode: resize ? 'resize' : hit ? 'move' : 'draw', before: hit ? { ...hit } : null };
    if (hit) { drag.region = hit; if (!state.cropping) { state.selected = hit.id; syncTools(); } }
    else {
      drag.region = newRegion(p.x, p.y, 0, 0);
      if (state.cropping) state.cropDraft = drag.region;
      else { state.regions.push(drag.region); state.selected = drag.region.id; }
    }
    canvas.setPointerCapture(event.pointerId);
    requestRender();
  });

  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const p = point(event), r = drag.region, start = drag.start, before = drag.before;
    if (drag.mode === 'draw') { r.x = Math.min(start.x, p.x); r.y = Math.min(start.y, p.y); r.w = Math.abs(p.x - start.x); r.h = Math.abs(p.y - start.y); }
    else if (drag.mode === 'move') { r.x = clamp(before.x + p.x - start.x, 0, source.width - r.w); r.y = clamp(before.y + p.y - start.y, 0, source.height - r.h); }
    else { r.w = clamp(p.x - r.x, 5, source.width - r.x); r.h = clamp(p.y - r.y, 5, source.height - r.y); }
    requestRender();
  });

  function finishPointer(event, cancel = false) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const previous = drag.previous;
    const tooSmall = drag.mode === 'draw' && (drag.region.w < 4 || drag.region.h < 4);
    if (drag.cropping) {
      if (cancel || tooSmall) state.cropDraft = drag.oldDraft;
    } else if (cancel || tooSmall) { restore(previous); state.selected = null; }
    else if (snapshot() !== previous) remember(previous);
    drag = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    syncTools();
    requestRender();
  }
  canvas.addEventListener('pointerup', event => finishPointer(event));
  canvas.addEventListener('pointercancel', event => finishPointer(event, true));
  canvas.addEventListener('lostpointercapture', event => finishPointer(event, true));

  function addRegion() {
    if (!state.ready || state.busy || state.regions.length >= 50) return;
    finishCropForEditing();
    remember();
    const area = view();
    const r = newRegion(area.x + area.w * .3, area.y + area.h * .4, area.w * .4, area.h * .2);
    state.regions.push(r);
    state.selected = r.id;
    state.original = false;
    syncTools();
    requestRender();
  }
  $('add-region').addEventListener('click', addRegion);

  function undo() {
    if (state.busy) return;
    if (state.cropping) { cancelCrop(); return; }
    if (!state.history.length) return;
    restore(state.history.pop());
    state.selected = null;
    state.original = false;
    syncTools();
    requestRender();
  }
  $('undo').addEventListener('click', undo);
  $('remove').addEventListener('click', () => {
    if (!selected()) return;
    remember(); state.regions = state.regions.filter(r => r.id !== state.selected); state.selected = null; syncTools(); requestRender();
  });
  $('clear').addEventListener('click', () => { if (state.cropping) { cancelCrop(); return; } remember(); state.regions = []; state.selected = null; state.original = false; syncTools(); requestRender(); });
  $('compare').addEventListener('click', () => { finishCropForEditing(); state.original = !state.original; requestRender(); });

  function startCrop() {
    if (!state.ready || state.busy) return;
    if (state.cropping) return;
    state.original = false;
    state.cropping = true;
    state.cropDraft = state.cropMode === 'custom' && state.cropRect ? { ...state.cropRect } : null;
    state.selected = null;
    $('crop').value = 'custom';
    syncTools();
    requestRender();
    status('Выдели кадр и нажми «Обрезать». Можно сразу нажать «Сохранить» или перейти к маскам.');
    showCanvas();
  }
  function cancelCrop() {
    state.cropping = false; state.cropDraft = null; $('crop').value = state.cropMode; syncTools(); requestRender();
    status('Обрезка отменена. Можно скрывать фрагменты или сохранить изображение.');
    showCanvas();
  }
  function applyCrop() {
    if (!validCrop()) { status('Сначала выдели кадр на изображении. Для выхода нажми «Отмена» или выбери инструмент скрытия.', true); return false; }
    remember();
    const r = state.cropDraft;
    const x = Math.floor(r.x), y = Math.floor(r.y);
    state.cropRect = { x, y, w: Math.min(source.width - x, Math.ceil(r.x + r.w) - x), h: Math.min(source.height - y, Math.ceil(r.y + r.h) - y) };
    state.cropMode = 'custom'; state.cropping = false; state.cropDraft = null;
    $('crop').value = 'custom'; syncTools(); requestRender();
    status('Кадр обрезан. Теперь можно скрыть фрагменты или сохранить изображение.');
    showCanvas();
    return true;
  }
  function finishCropForEditing() {
    if (!state.cropping) return;
    if (validCrop()) applyCrop(); else cancelCrop();
  }
  $('crop-edit').addEventListener('click', () => { if (state.cropping) applyCrop(); else startCrop(); });
  $('crop-cancel').addEventListener('click', cancelCrop);
  $('crop-cancel-side').addEventListener('click', cancelCrop);
  $('crop-apply').addEventListener('click', applyCrop);
  $('crop-redraw').addEventListener('click', () => { state.cropDraft = null; requestRender(); });
  $('crop').addEventListener('change', () => {
    if ($('crop').value === 'custom') { startCrop(); return; }
    remember(); state.cropMode = $('crop').value; state.cropping = false; state.cropDraft = null; state.original = false; syncTools(); requestRender();
  });
  function turn(delta) {
    if (!state.ready || state.busy) return;
    remember(); state.turns = (state.turns + delta + 4) % 4; state.original = false; requestRender();
  }
  $('rotate-left').addEventListener('click', () => turn(-1));
  $('rotate-right').addEventListener('click', () => turn(1));
  $('resize').addEventListener('change', () => { $('custom-size-options').hidden = $('resize').value !== 'custom'; requestRender(); });
  $('long-edge').addEventListener('input', requestRender);
  $('format').addEventListener('change', () => { $('quality-options').hidden = $('format').value !== 'image/jpeg'; });
  $('quality').addEventListener('input', () => { $('quality-value').value = `${$('quality').value}%`; });
  $('watermark').addEventListener('change', () => { $('watermark-options').hidden = !$('watermark').checked; requestRender(); });
  for (const id of ['watermark-text', 'watermark-date', 'watermark-date-enabled', 'watermark-opacity']) {
    $(id).addEventListener('input', () => { $('watermark-opacity-value').value = `${$('watermark-opacity').value}%`; requestRender(); });
  }
  const today = new Date();
  $('watermark-date').value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  scope.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => {
    finishCropForEditing();
    state.tool = button.dataset.tool;
    const r = selected(); if (r && r.type !== state.tool) { remember(); r.type = state.tool; }
    syncTools(); requestRender();
  }));
  scope.querySelectorAll('[data-color]').forEach(button => button.addEventListener('click', () => {
    state.color = button.dataset.color;
    const r = selected(); if (r && r.color !== state.color) { remember(); r.color = state.color; }
    syncTools(); requestRender();
  }));
  $('strength').addEventListener('input', () => {
    state.size = Number($('strength').value);
    const r = selected(); if (r && r.size !== state.size) { remember(); r.size = state.size; }
    $('strength-value').value = state.size; requestRender();
  });
  $('soft').addEventListener('change', () => {
    state.soft = $('soft').checked;
    const r = selected(); if (r) { remember(); r.soft = state.soft; }
    requestRender();
  });
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Escape') { if (state.cropping) cancelCrop(); else { state.selected = null; requestRender(); } return; }
    if (event.key === 'Enter') { event.preventDefault(); if (state.cropping) applyCrop(); else addRegion(); return; }
    const r = state.cropping ? state.cropDraft : selected();
    if (!r) return;
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); if (state.cropping) { state.cropDraft = null; requestRender(); } else $('remove').click(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault(); if (!state.cropping) remember();
    const step = Math.max(1, Math.round(view().w / 200));
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
    if (event.shiftKey) { r.w = clamp(r.w + dx, 5, source.width - r.x); r.h = clamp(r.h + dy, 5, source.height - r.y); }
    else { r.x = clamp(r.x + dx, 0, source.width - r.w); r.y = clamp(r.y + dy, 0, source.height - r.h); }
    requestRender();
  });
  scope.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) { event.preventDefault(); undo(); }
  });
  $('upload').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', () => { openFile($('file').files[0]); $('file').value = ''; });
  $('example').addEventListener('click', drawExample);
  $('stage').addEventListener('dragover', event => { event.preventDefault(); $('drop-message').hidden = false; });
  $('stage').addEventListener('dragleave', event => { if (!$('stage').contains(event.relatedTarget)) $('drop-message').hidden = true; });
  $('stage').addEventListener('drop', event => { event.preventDefault(); $('drop-message').hidden = true; openFile(event.dataTransfer.files[0]); });
  scope.addEventListener('paste', event => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const file = [...(event.clipboardData?.items || [])].find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile();
    if (file) { event.preventDefault(); openFile(file); }
  });

  function download() {
    const a = document.createElement('a');
    a.href = savedURL; a.download = savedName; document.body.append(a); a.click(); a.remove();
  }

  $('save').addEventListener('click', async () => {
    if (!state.ready || state.busy || drag) return;
    if ($('watermark').checked && !$('watermark-text').value.trim()) { status('Введи подпись для водяного знака или отключи его.', true); $('watermark-text').focus(); return; }
    if ($('resize').value === 'custom' && !$('long-edge').checkValidity()) { $('long-edge').reportValidity(); return; }
    finishCropForEditing();
    state.busy = true; $('save').disabled = true;
    window.UnseenTelegram?.sync();
    status('Сохраняем обработанную картинку…');
    try {
      compose();
      const area = view();
      const size = outputSize();
      const output = document.createElement('canvas');
      output.width = size.w; output.height = size.h;
      const c = output.getContext('2d');
      const type = $('format').value;
      if (type !== 'image/png') { c.fillStyle = '#ffffff'; c.fillRect(0, 0, output.width, output.height); }
      c.imageSmoothingQuality = 'high';
      paintImage(c, scene, area, size);
      paintWatermark(c, size);
      // Export only the newly rasterized canvas, never the source file or selection outlines.
      const blob = type === 'application/pdf' ? await rasterPdf(output) : await new Promise(resolve => output.toBlob(resolve, type, Number($('quality').value) / 100));
      if (!blob) throw new Error('Image export failed');
      if (savedURL) URL.revokeObjectURL(savedURL);
      savedBlob = blob;
      savedURL = URL.createObjectURL(blob);
      const suffix = { 'image/png':'png','image/jpeg':'jpg','application/pdf':'pdf' }[type];
      savedName = `Unseen-${$('crop').value === 'avatar' ? 'avatar' : 'private'}${documentFile?.count>1?`-page-${pageIndex+1}`:''}.${suffix}`;
      $('saved-preview').src = type === 'application/pdf' ? output.toDataURL('image/png') : savedURL;
      $('download-again').href = savedURL; $('download-again').download = savedName;
      $('open-image').href = savedURL;
      const file = new File([blob], savedName, { type: blob.type });
      $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      download();
      if (!$('saved-dialog').open) $('saved-dialog').showModal();
      window.UnseenTelegram?.sync();
      const weight = blob.size >= 1048576 ? `${(blob.size / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(blob.size / 1024))} КБ`;
      status(`Готово · ${size.w} × ${size.h} · ${suffix.toUpperCase()} · ${weight} · без исходных EXIF. Проверь результат перед отправкой.`);
    } catch { status('Браузеру не удалось сохранить картинку. Попробуй PNG или изображение меньшего размера.', true); }
    finally { state.busy = false; requestRender(); }
  });
  $('share').addEventListener('click', async () => {
    if (!savedBlob) return;
    try { await navigator.share({ files: [new File([savedBlob], savedName, { type: savedBlob.type })] }); }
    catch (error) { if (error.name !== 'AbortError') { if (!$('saved-dialog').open) $('saved-dialog').showModal(); } }
  });
  $('close-dialog').addEventListener('click', () => $('saved-dialog').close());
  new ResizeObserver(() => { if (state.ready) fitCanvas(); }).observe($('stage'));
  document.fonts.load('600 32px Golos').catch(() => {}).then(() => { if (!state.ready && !state.busy) drawExample(); });
})();

}
initPortableWorkshop(document.getElementById('unseen-v3'));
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
