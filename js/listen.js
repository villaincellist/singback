/* Listen to full music (band, piano, choir): melody + chords + key from the microphone or a recording.
   Also: YouTube links (play the video here, read its title, search free score libraries). */
(function(){
const {$,esc,store,show}=SB;
const L=()=>SB.scoreLib;
const TPQ=NOTE.TPQ,pcOf=m=>((m%12)+12)%12;
const st=document.createElement('style');
st.textContent=`[hidden]{display:none!important}
.ytbox{position:relative;width:100%;padding-top:56.25%;border-radius:12px;overflow:hidden;background:#000}.ytbox iframe,.ytbox>div{position:absolute;inset:0;width:100%;height:100%;border:0}
.lsnow{display:flex;gap:10px;flex-wrap:wrap}.lsnow>div{flex:1 1 110px;background:var(--card2);border-radius:12px;padding:8px 12px}.lsnow b{font:700 28px 'Space Grotesk',sans-serif;display:block;line-height:1.2}
.lsbar{height:8px;border-radius:4px;background:var(--card2);overflow:hidden}.lsbar>i{display:block;height:100%;width:0;background:var(--teal);transition:width .1s}
.scres{display:grid;gap:6px}.scres a,.scres button.res{display:block;text-align:left;background:var(--card2);border-radius:10px;padding:10px 12px;color:var(--ink);text-decoration:none;border:0;font:inherit;width:100%;min-height:44px}
.scres .small{display:block}`;
document.head.appendChild(st);

/* ---------- spectrum → features ---------- */
const MEL_LO=50,MEL_HI=86,NM=MEL_HI-MEL_LO+1;
function features(mag,binHz){
  // mag: linear magnitudes. Pick spectral peaks (55 Hz – 5 kHz).
  const n=mag.length,lo=Math.max(2,Math.floor(50/binHz)),hi=Math.min(n-2,Math.ceil(5000/binHz));
  let mx=0;for(let i=lo;i<hi;i++)if(mag[i]>mx)mx=mag[i];
  const chroma=new Float32Array(12),bass=new Float32Array(12),sal=new Float32Array(NM);
  if(mx<=0)return {chroma,bass,sal,energy:0};
  const th=mx*0.02,pk=[];let energy=0;
  for(let i=lo;i<hi;i++){const v=mag[i];energy+=v*v;if(v>th&&v>=mag[i-1]&&v>mag[i+1]){
    const a=mag[i-1],b=v,c=mag[i+1],d=(a-c)/(2*(a-2*b+c)||1);const f=(i+Math.max(-.5,Math.min(.5,d)))*binHz;pk.push([f,Math.sqrt(v/mx)])}}
  pk.sort((x,y)=>y[1]-x[1]);if(pk.length>60)pk.length=60;
  for(const [f,a] of pk){const m=69+12*Math.log2(f/440),r=Math.round(m),dev=Math.abs(m-r);if(dev>.4)continue;const w=a*Math.cos(dev*Math.PI/.8);
    if(f>=60&&f<=2100)chroma[pcOf(r)]+=w;if(f>=40&&f<=260)bass[pcOf(r)]+=w}
  for(let k=0;k<NM;k++){const f0=440*Math.pow(2,(k+MEL_LO-69)/12);let s=0;
    for(const [f,a] of pk){if(f<f0*.97||f>f0*8.5)continue;const h=Math.round(f/f0);if(h<1||h>8)continue;const dev=Math.abs(12*Math.log2(f/(h*f0)));if(dev>.5)continue;s+=a*Math.pow(.8,h-1)*Math.cos(dev*Math.PI/1)}
    sal[k]=s}
  return {chroma,bass,sal,energy:Math.sqrt(energy)};
}
function fluxOf(prev,cur,binHz){if(!prev)return 0;let s=0,b=0;const hi=Math.min(cur.length,Math.ceil(4000/binHz)),bh=Math.ceil(200/binHz);
  for(let i=1;i<hi;i++){const d=Math.log(1+1000*cur[i])-Math.log(1+1000*prev[i]);if(d>0){s+=d;if(i<bh)b+=d}}return [s,b]}

/* ---------- offline FFT for recordings ---------- */
function fftMag(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
  for(let len=2;len<=n;len<<=1){const ang=-2*Math.PI/len,wr=Math.cos(ang),wi=Math.sin(ang);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2,xr=re[b]*cr-im[b]*ci,xi=re[b]*ci+im[b]*cr;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}
  const m=new Float32Array(n/2);for(let i=0;i<n/2;i++)m[i]=Math.hypot(re[i],im[i])/n;return m}
async function framesFromBuffer(data,sr,progress){
  const N=4096,H=512,win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));
  const re=new Float32Array(N),im=new Float32Array(N),binHz=sr/N,fr=[];let prev=null;
  for(let s=0;s+N<=data.length;s+=H){for(let i=0;i<N;i++){re[i]=data[s+i]*win[i];im[i]=0}const mag=fftMag(re,im);
    const f=features(mag,binHz);const fl=fluxOf(prev,mag,binHz);f.flux=fl[0]||0;f.bflux=fl[1]||0;f.t=(s+N/2)/sr;fr.push(f);prev=mag;
    if(fr.length%150===0){progress&&progress(s/data.length);await new Promise(r=>setTimeout(r,0))}}
  return fr;
}

/* ---------- frames → score ---------- */
const MA=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MI=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
function keyOf(ch){const corr=(a,b)=>{const ma=a.reduce((x,y)=>x+y)/12,mb=b.reduce((x,y)=>x+y)/12;let n=0,da=0,db=0;for(let i=0;i<12;i++){n+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2}return n/Math.sqrt(da*db||1)};
  let best={r:-2};for(let t=0;t<12;t++)for(const [p,mode] of [[MA,'major'],[MI,'minor']]){const r=corr(Array.from(ch),p.map((_,i)=>p[(i-t+12)%12]));if(r>best.r)best={r,t,mode}}return best}
function beatsOf(fr){
  // Dynamic-programming beat tracker on the onset envelope (resampled to 100 Hz).
  const T=fr[fr.length-1].t,dt=.01,n=Math.floor(T/dt)+1,o=new Float32Array(n);let j=0;
  for(let i=0;i<n;i++){const t=i*dt;while(j+1<fr.length&&fr[j+1].t<=t)j++;const a=fr[j],b=fr[Math.min(j+1,fr.length-1)];const w=b.t>a.t?Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t))):0;o[i]=a.flux*(1-w)+b.flux*w}
  let mean=0;for(const v of o)mean+=v;mean/=n;let sd=0;for(const v of o)sd+=(v-mean)**2;sd=Math.sqrt(sd/n)||1;for(let i=0;i<n;i++)o[i]=Math.max(0,(o[i]-mean)/sd);
  let bestL=50,bestS=-1;for(let L=33;L<=100;L++){let s=0;for(let i=L;i<n;i++)s+=o[i]*o[i-L];s/=(n-L);const bpm=6000/L;s*=Math.exp(-.5*(Math.log2(bpm/110)/.9)**2);if(s>bestS){bestS=s;bestL=L}}
  const P=bestL,sc=new Float32Array(n),bk=new Int32Array(n).fill(-1);
  for(let i=0;i<n;i++){let best=0,bi=-1;for(let k=Math.max(0,i-2*P);k<=i-Math.round(P/2);k++){const v=sc[k]-120*Math.log((i-k)/P)**2*.05;if(bi<0||v>best){best=v;bi=k}}sc[i]=o[i]+(bi>=0?Math.max(0,best):0);bk[i]=bi>=0&&best>0?bi:-1}
  let e=n-1,bv=-1;for(let i=Math.max(0,n-P);i<n;i++)if(sc[i]>bv){bv=sc[i];e=i}
  const beats=[];for(let i=e;i>=0;i=bk[i]){beats.push(i*dt);if(bk[i]<0)break}beats.reverse();
  while(beats.length&&beats[0]>P*dt*1.5)beats.unshift(beats[0]-P*dt);
  while(beats[beats.length-1]<T-P*dt)beats.push(beats[beats.length-1]+P*dt);
  return {beats,bpm:6000/P};
}
function toBeat(t,B){if(t<=B[0])return (t-B[0])/((B[1]-B[0])||.5);for(let i=0;i<B.length-1;i++)if(t<B[i+1])return i+(t-B[i])/(B[i+1]-B[i]);const p=B[B.length-1]-B[B.length-2];return B.length-1+(t-B[B.length-1])/p}
function melodyFrames(fr){
  const mx=fr.map(f=>Math.max(...f.sal)).sort((a,b)=>a-b),ref=mx[Math.floor(mx.length*.9)]||1;
  const K=NM+1,REST=NM,n=fr.length;let prev=new Float32Array(K),bp=[];
  const em=(f,k)=>k===REST?.3:f.sal[k]/ref*(.85+.3*k/NM);
  for(let k=0;k<K;k++)prev[k]=em(fr[0],k);
  for(let i=1;i<n;i++){const cur=new Float32Array(K),b=new Int16Array(K);let pb=0;for(let k=1;k<K;k++)if(prev[k]>prev[pb])pb=k;
    for(let k=0;k<K;k++){let best=prev[k],bi=k;const jump=prev[pb]-(k===REST||pb===REST?.25:.2+.02*Math.abs(k-pb));if(jump>best){best=jump;bi=pb}
      if(k!==REST){for(const d of [-1,1,-2,2]){const q=k+d;if(q>=0&&q<NM){const v=prev[q]-.12-.02*Math.abs(d);if(v>best){best=v;bi=q}}}}
      cur[k]=best+em(fr[i],k);b[k]=bi}
    prev=cur;bp.push(b)}
  let k=0;for(let q=1;q<K;q++)if(prev[q]>prev[k])k=q;const path=new Array(n);path[n-1]=k;
  for(let i=n-1;i>0;i--){k=bp[i-1][k];path[i-1]=k}
  return fr.map((f,i)=>({t:f.t,m:path[i]===REST||f.sal[path[i]]<ref*.25?null:path[i]+MEL_LO}));
}
const CQ=[['',[0,4,7]],['m',[0,3,7]],['7',[0,4,7,10]]];
function chordsOf(fr,beats,key){
  const nb=beats.length,seg=[];const per=2;
  for(let b=0;b<nb;b+=per){const t0=beats[b],t1=b+per<nb?beats[b+per]:Infinity;const c=new Float32Array(12),ba=new Float32Array(12);let cnt=0;
    for(const f of fr)if(f.t>=t0&&f.t<t1){for(let i=0;i<12;i++){c[i]+=f.chroma[i];ba[i]+=f.bass[i]}cnt++}
    seg.push({b,c,ba,cnt})}
  const scale=(key.mode==='major'?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10,11]).map(x=>pcOf(x+key.t));
  const states=[];for(let r=0;r<12;r++)CQ.forEach(([q,iv],qi)=>states.push({r,q,iv,dia:iv.every(x=>scale.includes(pcOf(r+x)))}));
  const emit=(s,st)=>{const tot=s.c.reduce((a,b)=>a+b,0);if(!s.cnt||tot<=0)return 0;const nrm=Math.hypot(...s.c);let dot=0;const w=st.iv.map((x,i)=>i===3?.7:1);st.iv.forEach((x,i)=>dot+=w[i]*s.c[pcOf(st.r+x)]);
    let sc=dot/(nrm*Math.hypot(...w));const bt=s.ba.reduce((a,b)=>a+b,0);if(bt>0)sc+=.25*s.ba[st.r]/bt;if(st.dia)sc+=.06;if(st.q==='7')sc-=.04;return sc};
  const S=states.length;let prev=states.map(st=>emit(seg[0],st)),bp=[];
  for(let i=1;i<seg.length;i++){let pb=0;for(let k=1;k<S;k++)if(prev[k]>prev[pb])pb=k;const cur=new Array(S),b=new Int16Array(S);
    for(let k=0;k<S;k++){let best=prev[k],bi=k;if(prev[pb]-.1>best){best=prev[pb]-.1;bi=pb}cur[k]=best+emit(seg[i],states[k]);b[k]=bi}prev=cur;bp.push(b)}
  let k=0;for(let q=1;q<S;q++)if(prev[q]>prev[k])k=q;const path=new Array(seg.length);path[seg.length-1]=k;for(let i=seg.length-1;i>0;i--){k=bp[i-1][k];path[i-1]=k}
  return seg.map((s,i)=>({b:s.b,st:states[path[i]],ok:s.cnt>0}));
}
function nameOf(pc,fifths){return (fifths<0?SB.FLATN:SB.SHARPN)[pc].join('').replace('#','♯').replace(/b$/,'♭').replace('♯','#').replace('♭','b')}
function build(fr,title,extraNote){
  if(fr.length<40)throw new Error('That was too short. Let SingBack listen for at least 10 seconds of music.');
  const tot=new Float32Array(12);fr.forEach(f=>{for(let i=0;i<12;i++)tot[i]+=f.chroma[i]});
  const key=keyOf(tot),fifths=NOTE.bestFifthsFor(key.t,key.mode);
  const {beats,bpm}=beatsOf(fr);
  // downbeat: the phase (of 4) with most bass onsets
  const bfl=beats.map(t=>{let s=0;for(const f of fr)if(Math.abs(f.t-t)<.06)s+=f.bflux;return s});
  let ph=0,pv=-1;for(let p=0;p<4;p++){let s=0;for(let i=p;i<beats.length;i+=4)s+=bfl[i];if(s>pv){pv=s;ph=p}}
  const B=beats.slice(ph);if(B.length<4)throw new Error('SingBack could not find a steady beat. Try a longer stretch of music.');
  const mf=melodyFrames(fr.filter(f=>f.t>=B[0]-.05));
  const raw=L().framesToNotes(mf).map(n=>({s:Math.max(0,toBeat(n.s,B)),e:toBeat(n.e,B),m:n.m})).filter(n=>n.e>.2&&n.e-n.s>=.2);
  // split held notes where the music clearly re-attacks (repeated notes)
  {const fl=fr.map(f=>f.flux),mu=fl.reduce((a,b)=>a+b,0)/fl.length,sd=Math.sqrt(fl.reduce((a,b)=>a+(b-mu)**2,0)/fl.length)||1;
   const on=[];for(let i=3;i<fl.length-3;i++){const v=fl[i];if(v>mu+1.5*sd&&v>=Math.max(...fl.slice(i-3,i+4)))on.push(toBeat(fr[i].t,B))}
   for(let i=0;i<raw.length;i++){const n=raw[i];const c=on.find(o=>o>n.s+.4&&o<n.e-.3);if(c!==undefined){raw.splice(i+1,0,{s:c,e:n.e,m:n.m});n.e=c-.02}}}
  const ch=chordsOf(fr,B,key);
  let S;
  if(raw.length>=3){S=L().notesToScore(raw,60,0,title)}
  else{S={title,composer:'',beats:4,beatType:4,pickup:0,parts:[{name:'Bass notes',notes:[]}],source:'audio',draft:true}}
  S.parts[0].name=raw.length>=3?'Melody (heard)':'Chord roots';
  S.fifths=fifths;S.mode=key.mode;S.bpm=Math.round(bpm);S.autoTempo=true;S.source='listen';
  const syms=[];ch.forEach(c=>{if(!c.ok)return;const sym=nameOf(c.st.r,fifths)+c.st.q;if(syms.length&&syms[syms.length-1].sym===sym)return;syms.push({t:c.b*TPQ,sym,r:c.st.r})});
  S.chordSyms=syms.map(({t,sym})=>({t,sym}));
  if(raw.length<3){const end=B.length*TPQ;S.parts[0].notes=syms.map((c,i)=>{let m=48+c.r;return {t:c.t,d:Math.max(TPQ,(i+1<syms.length?syms[i+1].t:end)-c.t),midis:[m]}})}
  S.note=(extraNote||'')+(raw.length<3?' No clear melody line was heard, so the top staff shows the chord roots.':'');
  S.listenNote=true;
  return S;
}

/* ---------- live listening ---------- */
let LS=null;
async function startLive(ui,opts){
  stopLive();
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw {name:'none'};
  SB.audio();SB.session('play-and-record');
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}catch(e){SB.session('playback');throw e}
  const a=SB.audio(),src=a.createMediaStreamSource(stream),an=a.createAnalyser();an.fftSize=8192;an.smoothingTimeConstant=0;src.connect(an);
  const db=new Float32Array(an.frequencyBinCount),binHz=a.sampleRate/an.fftSize;
  const me={stream,an,fr:[],prev:null,t0:performance.now(),paused:0,lastLive:0,opts};LS=me;
  me.timer=setInterval(()=>{if(LS!==me)return;
    const playing=!opts.isPlaying||opts.isPlaying();const now=performance.now();
    if(!playing){if(!me.pauseAt)me.pauseAt=now;ui.state(me.fr.length?'Paused — press play on the video to go on':'Waiting for the video to play…');return}
    if(me.pauseAt){me.paused+=now-me.pauseAt;me.pauseAt=0}
    an.getFloatFrequencyData(db);const mag=new Float32Array(db.length);for(let i=0;i<db.length;i++)mag[i]=db[i]>-160?Math.pow(10,db[i]/20):0;
    const f=features(mag,binHz),fl=fluxOf(me.prev,mag,binHz);f.flux=fl[0]||0;f.bflux=fl[1]||0;f.t=(now-me.t0-me.paused)/1000;me.prev=mag;me.fr.push(f);
    const sec=f.t;ui.time(sec);
    if(now-me.lastLive>350){me.lastLive=now;const rec=me.fr.slice(-24);const c=new Float32Array(12);rec.forEach(x=>{for(let i=0;i<12;i++)c[i]+=x.chroma[i]});
      let best='–',bs=0;const nrm=Math.hypot(...c);if(nrm>0)for(let r=0;r<12;r++)for(const [q,iv] of CQ.slice(0,2)){const s=iv.reduce((a,x)=>a+c[pcOf(r+x)],0)/(nrm*Math.sqrt(3));if(s>bs){bs=s;best=nameOf(r,0)+q}}
      const sl=f.sal;let k=0;for(let i=1;i<NM;i++)if(sl[i]>sl[k])k=i;ui.now(bs>.55?best:'–',sl[k]>0?SB.SHARPN[pcOf(k+MEL_LO)].join('')+(Math.floor((k+MEL_LO)/12)-1):'–',Math.min(1,f.energy*30))}
    if(sec>=180){ui.state('3 minutes reached');ui.finish()}
  },25);
  return me;
}
function stopLive(){if(!LS)return null;const me=LS;LS=null;clearInterval(me.timer);me.stream.getTracks().forEach(t=>t.stop());SB.session('playback');return me}
const prevLeave=SB.leave;SB.leave=id=>{if(prevLeave)prevLeave(id);if(id!=='score')stopLive()};

function panelHTML(id,yt){return `<b>${yt?'2. Listen while it plays':'Listen to music playing'}</b>
<div class="small">${yt?'Tap <b>Start listening</b>, then press play on the video. SingBack listens through the microphone and writes down the tune, the chords and the key. Turn the volume up. Best results: play the video on a laptop, TV or speaker and hold this phone near it.':'Play the song on another device or a speaker (Spotify, YouTube, a CD, a piano…), hold this phone near it, and tap <b>Start listening</b>. SingBack writes down the tune, the chords and the key.'}</div>
<div class="lsnow"><div><span class="small">Chord now</span><b id="${id}Ch">–</b></div><div><span class="small">Loudest tune note</span><b id="${id}Nt">–</b></div><div><span class="small">Time</span><b id="${id}Tm">0:00</b></div></div>
<div class="lsbar" aria-hidden="true"><i id="${id}Lv"></i></div><div class="small" id="${id}St" aria-live="polite"></div>
<div class="xbtns"><button class="pri" id="${id}Go">● Start listening</button><button class="btn" id="${id}End" disabled>■ Stop and write it down</button></div>
<div class="small">Listen to 20 seconds to 3 minutes. A verse or a chorus works best. The result is a draft: chords are usually close, the tune is a rough guide when there are many instruments.</div>`}
function wirePanel(id,title,opts){
  opts=opts||{};
  const ui={state:t=>{$(id+'St').textContent=t},time:s=>{$(id+'Tm').textContent=Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')},
    now:(c,n,lv)=>{$(id+'Ch').textContent=c;$(id+'Nt').textContent=n;$(id+'Lv').style.width=Math.round(lv*100)+'%'},finish:()=>end()};
  async function go(){try{$(id+'Go').disabled=true;ui.state('Starting the microphone…');await startLive(ui,opts);$(id+'End').disabled=false;ui.state(opts.isPlaying?'Listening. Now press play on the video.':'Listening…');opts.onStart&&opts.onStart()}
    catch(e){$(id+'Go').disabled=false;ui.state('');$(id+'St').innerHTML=`<div class="note warn">${SB.pitch.micError(e)}</div>`}}
  function end(){const me=stopLive();$(id+'Go').disabled=false;$(id+'End').disabled=true;if(!me)return;
    ui.state('Writing it down…');setTimeout(()=>{try{const S=build(me.fr,typeof title==='function'?title():title,'Heard through the microphone.');ui.state('');L().done(S)}catch(e){console.error(e);$(id+'St').innerHTML=`<div class="note warn">${esc(e.message)}</div>`}},30)}
  $(id+'Go').onclick=go;$(id+'End').onclick=end;
}

/* ---------- YouTube ---------- */
function ytId(u){const m=u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);return m?m[1]:null}
function cleanTitle(t){return t.replace(/\[[^\]]*\]|\([^)]*(official|video|audio|lyric|live|hd|4k|remaster|visuali[sz]er|cover|karaoke|instrumental)[^)]*\)/gi,'').replace(/\b(official (music )?video|lyrics?|hd|4k)\b/gi,'').replace(/\s*[|•].*$/,'').replace(/\s+(ft\.?|feat\.?)\s.*$/i,'').replace(/\s{2,}/g,' ').trim()}
let ytApi=null;
function loadYTApi(){if(ytApi)return ytApi;ytApi=new Promise((res,rej)=>{if(window.YT&&YT.Player)return res();const prev=window.onYouTubeIframeAPIReady;window.onYouTubeIframeAPIReady=()=>{prev&&prev();res()};const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.onerror=()=>rej(new Error('api'));document.head.appendChild(s);setTimeout(()=>rej(new Error('timeout')),9000)});return ytApi}
async function titleViaOembed(url){
  for(const u of ['https://noembed.com/embed?url='+encodeURIComponent(url),'https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(url)]){
    try{const r=await fetch(u);if(r.ok){const j=await r.json();if(j&&j.title)return {title:j.title,author:j.author_name||''}}}catch(e){}}
  return null;
}
let YTS=null;
function openYouTube(url){
  const id=ytId(url);if(!id)throw new Error('That YouTube link has no video in it. Copy the link from the video\'s Share button.');
  const box=$('scYT');box.hidden=false;$('scRec').hidden=true;$('scLs').hidden=true;
  YTS={id,url,title:'',author:'',playing:false,player:null};const me=YTS;
  box.innerHTML=`<b>From YouTube</b>
<div class="ytbox"><iframe id="ytFrame" src="https://www.youtube.com/embed/${id}?playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
<div id="ytTitle" class="small">Reading the video's title…</div>
<div class="note"><b>What SingBack can do with a video:</b> it can't copy the sound out of YouTube (YouTube doesn't allow that). It can <b>look for a free score</b> of the piece, or <b>listen while the video plays</b> and write the music down.</div>
<div class="card" style="background:var(--card2);display:grid;gap:8px"><b>1. Find a free score of this piece</b>
<div class="row" style="gap:8px"><input class="field" id="ytQ" placeholder="Name of the piece" style="flex:1"><button class="btn" id="ytFind" style="min-height:44px">Search</button></div>
<div id="ytRes" class="scres"></div></div>
<div class="card" style="background:var(--card2);display:grid;gap:10px" id="ytLs">${panelHTML('yl',true)}</div>`;
  box.scrollIntoView({behavior:'smooth',block:'start'});
  const setTitle=(t,a)=>{if(YTS!==me||!t||me.title)return;me.title=t;me.author=a||'';$('ytTitle').innerHTML=`<b>${esc(t)}</b>${a?' · '+esc(a):''}`;if(!$('ytQ').value){$('ytQ').value=cleanTitle(t);search()}};
  titleViaOembed(url).then(r=>r&&setTitle(r.title,r.author));
  loadYTApi().then(()=>{if(YTS!==me)return;me.player=new YT.Player('ytFrame',{events:{onReady:e=>{try{const d=e.target.getVideoData();setTitle(d.title,d.author)}catch(x){}},onStateChange:e=>{me.playing=e.data===1;if(e.data===1&&!me.title){try{const d=me.player.getVideoData();setTitle(d.title,d.author)}catch(x){}}}}})}).catch(()=>{});
  setTimeout(()=>{if(YTS===me&&!me.title)$('ytTitle').textContent='Type the name of the piece below to search for a score.'},6000);
  $('ytFind').onclick=search;$('ytQ').onkeydown=e=>{if(e.key==='Enter')search()};
  wirePanel('yl',()=>me.title?cleanTitle(me.title):'From YouTube',{isPlaying:()=>!me.player||typeof me.player.getPlayerState!=='function'?true:me.playing});
}
/* ---------- free score search ---------- */
const enc=encodeURIComponent;
async function getJSON(url){try{const r=await fetch(url);if(r.ok)return await r.json()}catch(e){}
  const r=await L().fetchBytes(url);return JSON.parse(new TextDecoder().decode(r.buf))}
const METER={reel:'4/4',hornpipe:'4/4',barndance:'4/4',strathspey:'4/4',march:'4/4',jig:'6/8','slip jig':'9/8',slide:'12/8',polka:'2/4',waltz:'3/4',mazurka:'3/4',three_two:'3/2','three-two':'3/2'};
async function openSession(tid){
  const j=await getJSON(`https://thesession.org/tunes/${tid}?format=json`);const s=j.settings&&j.settings[0];if(!s)throw new Error('That tune has no music on The Session.');
  const k=s.key.replace(/major$/,'').replace(/minor$/,'m').replace(/dorian$/,'dor').replace(/mixolydian$/,'mix').replace(/lydian$/,'lyd').replace(/phrygian$/,'phr');
  const abc=`X:1\nT:${j.name}\nM:${METER[j.type]||'4/4'}\nL:1/8\nK:${k}\n${s.abc.replace(/!/g,'\n')}`;
  const S=L().parseABC(abc);S.title=j.name;S.composer='The Session (traditional)';L().done(S)}
async function search(){
  const q=$('ytQ').value.trim();const out=$('ytRes');if(!q){out.innerHTML='';return}
  const ext=[['IMSLP (classical, public domain)',`https://imslp.org/index.php?title=Special:Search&search=${enc(q)}`],['MuseScore (many songs; download as MusicXML)',`https://musescore.com/sheetmusic?text=${enc(q)}`],['abcnotation.com (folk tunes)',`https://abcnotation.com/searchTunes?q=${enc(q)}`],['Web search for a free MusicXML or MIDI',`https://www.google.com/search?q=${enc(q+' musicxml OR midi free sheet music')}`]];
  out.innerHTML='<div class="small">Searching…</div>';
  const [ses,ims]=await Promise.allSettled([getJSON(`https://thesession.org/tunes/search?q=${enc(q)}&format=json&perpage=5`),getJSON(`https://imslp.org/api.php?action=query&list=search&srsearch=${enc(q)}&srnamespace=0&srlimit=5&format=json&origin=*`)]);
  let h='';
  const tunes=ses.status==='fulfilled'&&ses.value.tunes||[];
  if(tunes.length)h+=`<div class="small"><b>Opens right here</b> (folk tunes from The Session):</div>`+tunes.map(t=>`<button class="res" data-ses="${+t.id}"><b>${esc(t.name)}</b><span class="small">${esc(t.type||'')} · open the score</span></button>`).join('');
  const works=ims.status==='fulfilled'&&ims.value.query&&ims.value.query.search||[];
  if(works.length)h+=`<div class="small"><b>On IMSLP</b> (free classical scores; download the MusicXML or MIDI if there is one, then use “Open a file”):</div>`+works.map(w=>`<a href="https://imslp.org/wiki/${enc(w.title.replace(/ /g,'_'))}" target="_blank" rel="noopener"><b>${esc(w.title)}</b><span class="small">opens IMSLP in a new tab</span></a>`).join('');
  if(!tunes.length&&!works.length)h+=`<div class="small">No score found that opens directly. Try these free libraries:</div>`;
  else h+=`<div class="small">More places to look:</div>`;
  h+=ext.map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(l)}<span class="small">opens in a new tab</span></a>`).join('');
  h+=`<div class="small">Found a MusicXML, MIDI or ABC file? Paste its link above, or download it and use “Open a file”. PDF scores are pictures, so they can't be read.</div>`;
  out.innerHTML=h;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ses]');if(!b)return;const st=$('ytRes');b.disabled=true;
  openSession(b.dataset.ses).catch(err=>{b.disabled=false;const d=document.createElement('div');d.className='note warn';d.textContent='Could not open that tune: '+(err.message||err);st.prepend(d)})});

/* generic "listen to music playing" (no video) */
function openListen(){const box=$('scLs');box.hidden=false;$('scRec').hidden=true;$('scYT').hidden=true;if(YTS){YTS=null;$('scYT').innerHTML=''}
  box.innerHTML=panelHTML('ls',false);wirePanel('ls','Music heard',{});box.scrollIntoView({behavior:'smooth',block:'start'})}

/* recordings of full songs */
async function analyseBuffer(data,sr,title,progress){const fr=await framesFromBuffer(data,sr,progress);return build(fr,title,'Worked out from the whole recording.')}

SB.listen={openYouTube,openListen,analyseBuffer,ytId,stop:stopLive,_build:build,_framesFromBuffer:framesFromBuffer,_cleanTitle:cleanTitle};
})();
