import { empty, BOUNDS } from '../relay-metrics/metrics-v3.mjs';
const batches=new Map();
export function createSnapshotBatcher({sleep=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now,delay=10000}={}) {
  const pending=new Map(); let busy=false, retry=null, paused=0;
  return async (relay,point,send)=>{
    const key=point.id+'/'+point.day+'/'+point.seq;
    if(pending.has(key)||pending.size<256) pending.set(key,point);
    if(busy||now()<paused)return;
    busy=true;
    try {
      await sleep(delay);
      for(let round=0;round<3;round++) {
        const oldest=new Date(now()-2*86400000).toISOString().slice(0,10);
        for(const [k,p] of pending)if(p.day<oldest)pending.delete(k);
        if(retry && retry.entries.every(p=>p.day<oldest))retry=null;
        if(!retry){const entries=[...pending.values()].slice(0,32);if(!entries.length)break;retry={version:3,relay,id:crypto.randomUUID(),entries};for(const p of entries)pending.delete(p.id+'/'+p.day+'/'+p.seq);}
        let accepted=false;
        for(let i=0;i<2;i++)try {const result=await send(retry);if(result?.pausedUntil){paused=result.pausedUntil;return;}accepted=true;break;}catch{}
        if(!accepted){paused=now()+300000;break;}
        retry=null;
      }
    } finally {busy=false;}
  };
}
/** @param {{relay?:string|null,send?:(data:any)=>Promise<any>,identity?:{device?:string,platform?:string,appVersion?:string},schedule?:(task:Promise<any>)=>void,now?:()=>number,interval?:number,batcher?:Function,kind?:string,timer?:boolean,physicalWS?:boolean}} options */
export function createCumulativeMeter({relay,send,identity={},schedule=p=>{void p;},now=Date.now,interval=300000,batcher,kind='tcp',timer=true,physicalWS=true}={}) {
  const noop={up(){},down(){},wsOpened(){},attempt(){return ()=>{};},error(){},close:async()=>{},flush:async()=>{}};
  if(!relay||!send)return noop;
  if(!batcher){if(!batches.has(relay))batches.set(relay,createSnapshotBatcher());batcher=batches.get(relay);}
  const id=crypto.randomUUID();let day=new Date(now()).toISOString().slice(0,10),c=empty(),seq=0,closed=false;
  c.ws=kind==='http'||!physicalWS?0:1;c.http=kind==='http'?1:0;
  const report=(final=false)=>{const p={id,day,device:identity.device||'legacy',platform:identity.platform||'unknown',appVersion:identity.appVersion||'unknown',seq:++seq,at:Math.min(now(),Date.parse(day)+86400000-1),final,c:{...c}};const task=batcher(relay,p,send);schedule(task);return task;};
  const roll=()=>{const next=new Date(now()).toISOString().slice(0,10);if(next!==day){void report(true);day=next;c=empty();seq=0;}};
  const add=(k,n)=>{if(closed||!Number.isSafeInteger(n)||n<=0)return;roll();c[k]+=n;};
  const api={wsOpened:()=>add('ws',1),up:n=>add('up',n),down:n=>add('down',n),error:k=>add(['readError','writeError'].includes(k)?k:'readError',1),attempt(){if(closed)return ()=>{};roll();c.attempts++;if(kind==='tcp'||kind==='mux')c.tcp++;const start=now(),startedDay=day;let done=false;return (result='success')=>{if(done||closed)return;done=true;roll();if(startedDay!==day)c.attempts++;if(result==='success'){c.success++;c['lat'+(BOUNDS.find(b=>now()-start<=b)||10000)]++;}else c[result==='timeout'?'timeout':'connectError']++;};},flush:()=>{roll();return report();},close(){if(closed)return Promise.resolve();roll();closed=true;if(handle)clearInterval(handle);return report(true);}};
  const handle=timer?setInterval(()=>{roll();void report();},interval):null;
  return api;
}
