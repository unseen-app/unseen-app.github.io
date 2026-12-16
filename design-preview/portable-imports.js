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
