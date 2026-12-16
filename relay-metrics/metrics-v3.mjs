// Additive SQLite schema: existing days/devices/sites are never rewritten.
export const COUNTERS = ['up','down','tcp','ws','http','attempts','success','connectError','timeout','readError','writeError'];
export const BOUNDS = [10,25,50,100,250,500,1000,2500,10000];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export const empty = () => Object.fromEntries([...COUNTERS, ...BOUNDS.map(b=>'lat'+b)].map(k=>[k,0]));
export function validV3(d, now=Date.now()) {
  return d.version===3 && uuid.test(d.id) && Array.isArray(d.entries) && d.entries.length>0 && d.entries.length<=32 && d.entries.every(e=>
    e && uuid.test(e.id) && (e.device==='legacy'||uuid.test(e.device)) && ['android','android-tv','windows','unknown'].includes(e.platform) &&
    typeof e.appVersion==='string' && /^[a-zA-Z0-9._+-]{1,32}$/.test(e.appVersion) &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.day) && new Date(Number.isFinite(Date.parse(e.day))?Date.parse(e.day):0).toISOString().slice(0,10)===e.day &&
    Date.parse(e.day)<=Math.floor(now/86400000)*86400000 && Date.parse(e.day)>=Math.floor(now/86400000)*86400000-2*86400000 &&
    Number.isSafeInteger(e.seq) && e.seq>0 && e.seq<=10000 && typeof e.final==='boolean' &&
    Number.isSafeInteger(e.at) && e.at<=now+60000 && e.at>=Date.parse(e.day) && e.at<Date.parse(e.day)+86400000 &&
    Object.keys(empty()).every(k=>Number.isSafeInteger(e.c?.[k])&&e.c[k]>=0&&e.c[k]<=1e14) &&
    e.c.success+e.c.connectError+e.c.timeout<=e.c.attempts && BOUNDS.reduce((n,b)=>n+e.c['lat'+b],0)===e.c.success);
}
export function migrateV3(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS metric_sessions (id TEXT, day TEXT, data TEXT NOT NULL, PRIMARY KEY(id,day))');
  sql.exec('CREATE INDEX IF NOT EXISTS metric_sessions_day ON metric_sessions(day)');
  sql.exec('CREATE TABLE IF NOT EXISTS metric_days (day TEXT PRIMARY KEY, data TEXT NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS metric_installs (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
}
function read(sql,table,key,value) { const row=sql.exec(`SELECT data FROM ${table} WHERE ${key}=?`,value).toArray()[0]; return row?JSON.parse(row.data):null; }
export function recordV3(storage,d) {
  return storage.transactionSync(()=>{
    const sql=storage.sql, today=new Date().toISOString().slice(0,10), now=Date.now();
    const budget=sql.exec('SELECT * FROM budgets WHERE day=?',today).toArray()[0]||{writes:0,devices:0};
    // Reserve conservatively for PK/index writes, aggregates, installs and bookkeeping.
    if(budget.writes+ d.entries.length*12+4>=17900) return {ok:true,accepted:false,pausedUntil:Date.parse(today)+86400000};
    let writes=0, duplicates=0;
    const write=(q,...a)=>{const r=sql.exec(q,...a);r.toArray();writes+=r.rowsWritten;};
    const days=new Map();
    for(const e of d.entries) {
      const oldRow=sql.exec('SELECT data FROM metric_sessions WHERE id=? AND day=?',e.id,e.day).toArray()[0];
      const old=oldRow?JSON.parse(oldRow.data):null;
      const day=days.get(e.day)||read(sql,'metric_days','day',e.day)||{...empty(),reports:0,duplicates:0,gaps:0,late:0,conflicts:0,overflow:0,updated:0,maxLagMs:0};
      days.set(e.day,day);
      if(old && (old.device!==e.device||old.platform!==e.platform||old.appVersion!==e.appVersion)) throw Error('session identity conflict');
      if(old?.seen.includes(e.seq)) {
        if(e.seq===old.seq && (Object.keys(empty()).some(k=>e.c[k]!==old.c[k])||e.final!==old.final)) {day.conflicts++;continue;}
        day.duplicates++;duplicates++;continue;
      }
      if(old && e.seq<old.seq && Object.keys(empty()).some(k=>e.c[k]>old.c[k])) {day.conflicts++;continue;}
      if(old && e.seq>old.seq && (Object.keys(empty()).some(k=>e.c[k]<old.c[k]) || old.final)) {day.conflicts++;continue;}
      const seen=[...(old?.seen||[]),e.seq];
      const seq=Math.max(e.seq,old?.seq||0), previousGaps=old?old.seq-old.seen.length:0;
      day.gaps+=seq-seen.length-previousGaps;
      if(old && e.seq<old.seq) day.late++;
      const c=Object.fromEntries(Object.keys(empty()).map(k=>[k,Math.max(e.c[k],old?.c[k]||0)]));
      for(const k of Object.keys(c)) {day[k]+=c[k]-(old?.c[k]||0);if(!Number.isSafeInteger(day[k]))throw Error("counter overflow");}
      day.reports++; day.updated=now;day.maxLagMs=Math.max(day.maxLagMs,now-e.at);
      const state={id:e.id,day:e.day,device:e.device,platform:e.platform,appVersion:e.appVersion,at:e.at,c,seq,seen,final:(old?.final||false)||e.final,received:now};
      write('INSERT INTO metric_sessions VALUES (?,?,?) ON CONFLICT(id,day) DO UPDATE SET data=excluded.data',e.id,e.day,JSON.stringify(state));
      if(e.device!=='legacy') {
        const install=read(sql,'metric_installs','id',e.device);
        if(install||sql.exec('SELECT COUNT(*) n FROM metric_installs').one().n<2000) {
          const first=Math.min(install?.first??e.at,e.at),last=Math.max(install?.last??0,e.at);
          const legacy=sql.exec('SELECT updated FROM devices WHERE device=?',e.device).toArray()[0];
          const value={first,last,knownBefore:install?.knownBefore||!!legacy,platform:e.at>= (install?.last||0)?e.platform:install.platform,appVersion:e.at>=(install?.last||0)?e.appVersion:install.appVersion};
          write('INSERT INTO metric_installs VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',e.device,JSON.stringify(value));
        } else day.overflow++;
      }
    }
    for(const [day,value] of days) write('INSERT INTO metric_days VALUES (?,?) ON CONFLICT(day) DO UPDATE SET data=excluded.data',day,JSON.stringify(value));
    write('INSERT INTO budgets VALUES (?,?,?) ON CONFLICT(day) DO UPDATE SET writes=excluded.writes',today,budget.writes+writes+2,budget.devices);
    return {ok:true,accepted:true,duplicates};
  });
}
export function summaryV3(sql) {
  const days=sql.exec('SELECT day,data FROM metric_days ORDER BY day DESC LIMIT 400').toArray().map(r=>({day:r.day,...JSON.parse(r.data)}));
  const installs=sql.exec('SELECT id,data FROM metric_installs').toArray().map(r=>({id:r.id,...JSON.parse(r.data)}));
  const cutoff=Date.now()-600000;
  // Bounded by retention (same acceptance window as reports).
  const recent=sql.exec('SELECT data FROM metric_sessions WHERE day>=?',new Date(Date.now()-86400000).toISOString().slice(0,10)).toArray().map(r=>JSON.parse(r.data));
  return {days,installs,unfinished:recent.filter(s=>!s.final&&s.received<cutoff).length,activeSessions:recent.filter(s=>!s.final&&s.received>=cutoff).length};
}
export function combineMetrics(relays, now=Date.now()) {
  const installs=new Map(), today=new Date(now).toISOString().slice(0,10), rows=relays.flatMap(r=>r.metrics?.days||[]);
  for(const r of relays) for(const i of r.metrics?.installs||[]) {
    const old=installs.get(i.id);
    installs.set(i.id,old?{...(old.last>i.last?old:i),first:Math.min(old.first,i.first),knownBefore:old.knownBefore||i.knownBefore}:i);
  }
  const values=[...installs.values()], active=values.filter(i=>i.last>=now-86400000), platforms={},versions={};
  for(const i of active){platforms[i.platform]=(platforms[i.platform]||0)+1;versions[i.appVersion]=(versions[i.appVersion]||0)+1;}
  const current=rows.filter(r=>r.day===today), total=empty();
  for(const r of current) for(const k of Object.keys(total))total[k]+=r[k];
  const quantile=q=>{const n=total.success;if(!n)return null;let count=0;for(const b of BOUNDS){count+=total['lat'+b];if(count>=n*q)return b;}return null;};
  return {scope:'UTC calendar day; relay payload only',today:current.length?total:null,online:values.filter(i=>i.last>=now-600000).length,active24h:active.length,newToday:values.filter(i=>!i.knownBefore&&new Date(i.first).toISOString().slice(0,10)===today).length,platforms,versions,p50:quantile(.5),p95:quantile(.95),days:rows,quality:{status:'partial',reason:'Only instrumented relays are observed; abrupt process loss and legacy coverage cannot be proven complete',gaps:current.length?current.reduce((n,r)=>n+r.gaps,0):null,duplicates:current.length?current.reduce((n,r)=>n+r.duplicates,0):null,conflicts:current.length?current.reduce((n,r)=>n+r.conflicts,0):null,overflow:current.length?current.reduce((n,r)=>n+r.overflow,0):null,maxLagMs:current.length?Math.max(...current.map(r=>r.maxLagMs)):null,unfinished:relays.reduce((n,r)=>n+(r.metrics?.unfinished||0),0),lastReport:rows.length?Math.max(...rows.map(r=>r.updated)):null},billing:{verifiedAccountUsage:false,note:'Local write guards are not account billing. Shared account headroom, CPU and DO duration must be checked in Cloudflare.'}};
}
