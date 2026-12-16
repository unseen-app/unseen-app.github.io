// A small indexed drawing grid. Render once at build time, animate only the live wire.
import {deflateSync,crc32} from 'node:zlib';
import {writeFile} from 'node:fs/promises';
const W=720,H=360;
function png(rgb){
 const uint=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
 function chunk(name,data){const b=Buffer.concat([Buffer.from(name),data]);return Buffer.concat([uint(data.length),b,uint(crc32(b))])}
 const raw=Buffer.alloc((W*3+1)*H);
 for(let y=0;y<H;y++)rgb.copy(raw,y*(3*W+1)+1,y*W*3,(y+1)*W*3);
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([uint(W),uint(H),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
function city(night){
 const buffer=Buffer.alloc(W*H*3);
 let seed=139;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const R=(a,b)=>a+Math.floor(rand()*(b-a+1));
 const col=h=>h.match(/../g).map(s=>parseInt(s,16));
 const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*Math.min(1,Math.max(0,t))));
 function dot(x,y,c){x=Math.round(x);y=Math.round(y);if(x<0||x>=W||y<0||y>=H)return;let p=(x+W*y)*3;buffer[p]=c[0];buffer[p+1]=c[1];buffer[p+2]=c[2]}
 function rect(x,y,w,h,c){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)dot(i,j,c)}
 function line(x,y,a,b,c,w=1){let n=Math.max(Math.abs(x-a),Math.abs(y-b));for(let i=0;i<=n;i++)rect(x+(a-x)*i/n,y+(b-y)*i/n,w,w,c)}
 function wire(x0,y0,x1,y1,sag,c,w=1){for(let x=x0;x<=x1;x++){let t=(x-x0)/(x1-x0);rect(x,y0+(y1-y0)*t+4*t*(1-t)*sag,1,w,c)}}
 const [sky,haze,light,sun,low,cloud,shade,ink,mid,edge,orange,lit]=
 (night?'131d35 504b78 907193 fff4ca ffe3ac 645985 45466e 101628 222a44 404765 ff7846 ffc073':'fffbef ffc289 ffa576 ff893f ff5922 fff9dc ffd097 172032 303851 55556b ff6129 ffcd80').split(' ').map(col);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const d=Math.hypot(x-509,y-161);
  let t=Math.max(0,(y-28)/205)*(.12+.88*Math.min(1,Math.max(0,(x-170)/305)))+Math.max(0,(y-241)/85);
  let c=mix(sky,haze,t);
  c=mix(c,light,(132-d)/100*.42);
  if(d<61)c=mix(sun,low,(y-100)/115);
  if(d<60&&night&&Math.hypot(x-490,y-147)<53)c=mix(sky,haze,(y-28)/205);
  dot(x,y,c)
 }
 if(night)for(let i=0;i<180;i++){let x=R(0,719),y=R(0,180);if(Math.hypot(x-509,y-161)>64)dot(x,y,mix(sky,sun,rand()))}
 seed=581;
 function bank(x,y,w,h){
  const pale=mix(shade,cloud,.48);
  for(let n=0;n<16;n++){
   const a=R(0,w),b=R(3,Math.round(w*.22)),k=Math.max(1,Math.round(h*Math.sin(a*Math.PI/w)*(.25+.75*rand())));
   for(let j=0;j<k;j+=2){
    let u=Math.floor(b*Math.sqrt(1-j*j/k/k));
    rect(x+a-u,y-j,u*2,2,j>=k-3?cloud:j>k*.53?pale:shade)
   }
  }
  rect(x-12,y+2,w+25,1,pale);
  for(let i=0;i<7;i++)rect(x+R(-31,w),y+R(3,10),R(3,32),1,pale)
 }
 bank(652,113,106,32);bank(351,146,78,13);bank(413,157,49,6);bank(563,182,156,32);bank(310,227,106,22);bank(38,305,128,19);
 for(const [x,y,w] of [[462,123,33],[448,125,24],[534,141,55],[564,138,29],[414,164,92],[488,167,18],[513,191,78],[446,198,49],[366,102,34],[397,102,6],[591,84,38]])rect(x,y,w,1,cloud);
 const pal=(night?['6d6284 64547a 9a7a95','4d4a73 43436b 806288','313958 2a3152 615375','252e4a 1c2640 4c4763','171f36 141a30 283250']:['efa876 e69b74 ffd594','d48062 c57360 ffac71','a16564 845666 f38e56','56516a 3e415b b16858','29334b 1c263d 625263']).map(p=>p.split(' ').map(col));
 function block(x,y,w,n,antenna=false){
  let [c,s,e]=pal[n],side=Math.floor(w*.32),start=x+(x<509?w-side:0);
  let dx=R(1,Math.max(1,w-5));
  rect(x,y,w,H-y,s);rect(start,y,side,H-y,c);
  rect(start,y,1,H-y,e);rect(x,y,w,1,e);
  rect(x+dx,y-3,4,3,c);rect(x+dx,y-3,1,3,e);
  if(antenna){
   let h=R(8,27);rect(x+dx+2,y-h,1,h,c);rect(x+dx,y-h+5,6,1,c);
   dot(x+dx+2,y-h,orange)
  }
  const pitch=R(4,6),wh=R(1,3);
  for(let j=y+4;j<H;j+=pitch){
   if(rand()<.11){rect(x,j,w,1,c);continue}
   for(let i=x+2;i<x+w-2;i+=4){
    const t=rand();
    if(t<.27)continue;
    let color=t>.92?lit:t>.78?e:(i>=start&&i<start+side?s:c);
    rect(i,j,2,wh,color)
   }
  }
  if(n>1&&w>13){
   rect(x+2,y-1,w-4,2,c);
   if(rand()<.5){rect(x+2,y+4,3,14,s);rect(x+3,y+4,1,14,e)}
  }
 }
 for(let n=0;n<5;n++){
  let x=-5;
  while(x<720){
   let w=R(6+n*3,14+5*n);
   let level=209+n*26+Math.min(109,Math.max(0,(442-x)*.67))-Math.max(0,(x-565)*.27);
   let y=Math.round(level)+R(-13,19);
   block(x,y,w,n,rand()<.26&&x>308);x+=w-R(0,2);
  }
  if(n===0){block(456,177,12,1,true);block(447,188,12,1);block(474,191,6,0);block(600,150,18,1,true)}
  if(n===1){block(410,190,17,2,true);block(405,208,26,2);block(497,203,12,2,true);block(693,136,18,2,true)}
  if(n===2){block(467,224,18,3,true);block(443,245,21,3);block(535,215,16,3);block(663,176,32,3,true)}
 }
 // Elevated railway, lamps and guardrails.
 for(let x=0;x<560;x++){
  let y=343-Math.floor(x*.103);
  rect(x,y,1,7,mid);dot(x,y,edge);dot(x,y+3,orange);dot(x,y-4,mid);
  if(x%8===0)rect(x,y-4,1,5,mid);
  if(x%51===0){rect(x,y+7,6,70,mid);rect(x-3,y+7,12,3,mid)}
 }
 const pole=(x,y,k)=>{
  rect(x,y,5*k,230,ink);rect(x,y,1,220,edge);
  for(const off of [9,20,45]){
   rect(x-14*k,y+off*k,34*k,2*k,ink);
   for(const a of [-12,-6,9,16]){rect(x+a*k,y+(off-4)*k,k,4*k,ink);rect(x+(a-1)*k,y+(off-3)*k,3*k,2*k,mid)}
   line(x-10*k,y+off*k,x,y+(off+10)*k,ink,k);
   line(x+15*k,y+off*k,x+4*k,y+(off+10)*k,ink,k)
  }
  rect(x-5*k,y+27*k,8*k,10*k,mid);rect(x-5*k,y+27*k,k,10*k,edge);
  rect(x+6*k,y+29*k,3*k,9*k,ink);rect(x-2*k,y+40*k,9*k,k,edge)
 };
 pole(362,233,1);pole(646,70,2);
 for(const [a,b,c,d,h] of [[350,239,622,82,42],[356,239,634,82,51],[371,239,664,82,62],[378,239,678,82,59],[350,251,622,104,57],[378,251,678,104,70],[350,276,622,154,53],[371,276,664,154,45],[378,276,678,154,60]]){
  wire(a,b,c,d,h,mid);wire(c,d,745,d-R(15,46),5,ink);
  wire(98,b+92,a,b,28,mid)
 }
 // Foreground roof, sunlit lip, conduit and aerial.
 rect(544,252,185,108,ink);rect(543,252,178,4,edge);rect(541,251,180,2,ink);rect(541,250,180,1,orange);
 rect(546,256,2,104,mid);rect(546,263,178,2,mid);
 for(let x=554;x<720;x+=25){rect(x,260,2,2,edge);rect(x,273,1,84,mid)}
 for(const x of [595,599,603]){rect(x,255,2,102,mid);rect(x,260,2,2,edge)}
 rect(648,232,77,18,mid);rect(647,231,77,2,ink);rect(649,232,2,18,edge);
 for(let i=0;i<5;i++)rect(656,235+3*i,25,2,ink);
 for(let x=610;x<=720;x+=16)rect(x,229,1,21,ink);
 rect(610,229,113,1,ink);rect(610,238,113,1,ink);
 for(let x=-15;x<544;){let w=R(20,66),y=R(337,357);rect(x,y,w,360-y,ink);rect(x+6,y-3,9,3,ink);x+=w}
 for(const [x,y] of [[408,114],[425,107],[433,118],[384,125],[584,69]]){
  line(x,y,x+3,y+2,mid);line(x+3,y+2,x+6,y-1,mid)
 }
 return png(buffer)
}
for(const mode of ['sunset','night'])await writeFile(new URL('assets/'+mode+'.png',import.meta.url),city(mode==='night'));
