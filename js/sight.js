/* Sight-singing: short generated melodies on the staff, sung with a count-in and checked note by note.
   Extras: rhythm styles, an in-time example, an on-screen piano, recording with a pitch graph to compare with the piano */
(function(){
const {$,esc,store,show,audio,toneMidi,INSTR,cfg}=SB;
const TPQ=NOTE.TPQ,NAT=NOTE.NAT;
let sc=Object.assign({level:'1',key:'auto',clef:'treble',time:'4',bars:'4',tempo:'72',labels:'off',answer:'sing',count:'5',cad:true,rhythm:'level',guide:false,rec:true},store.get('sscfg',{}));
const SS={on:false,gen:0,n:0,mel:null,res:[],phase:'idle',attempt:0,frames:null,t0:0,raf:0,custom:null,rec:null,recs:{},trace:null,mr:null,anim:0,playing:null};
/* keys: [name, fifths, mode] */
const KEYS={C:['C major',0,'major'],G:['G major',1,'major'],F:['F major',-1,'major'],D:['D major',2,'major'],Bb:['B♭ major',-2,'major'],A:['A major',3,'major'],Eb:['E♭ major',-3,'major'],Am:['A minor',0,'minor'],Dm:['D minor',-1,'minor'],Em:['E minor',1,'minor']};
const LEVEL_KEYS={1:['C','G','F'],2:['C','G','F','D','Bb'],3:['C','G','F','D','Bb','A','Eb','Am'],4:['C','G','F','D','Bb','A','Eb','Am','Dm','Em']};
const LEVELS={1:'Level 1: steps, Do to Sol',2:'Level 2: steps and skips',3:'Level 3: leaps and eighth notes',4:'Level 4: wider leaps, minor, sharps'};
const TIMES={2:'2/4',3:'3/4',4:'4/4',6:'6/8'};
/* rhythm styles: cells in quarter notes, negative = rest */
const RSTYLES=[['level','Match my level'],['simple','Quarters and halves'],['eighths','Eighth notes'],['dotted','Dotted rhythms'],['sync','Syncopation'],['rests','With rests'],['six','Sixteenth notes'],['trip','Triplets'],['mixed','Mix of everything']];
const T3=1/3,T6=2/3;
const CELLS={
  simple:[[1],[1],[2],[2],[3],[4]],eighths:[[.5,.5],[.5,.5]],dotted:[[1.5,.5],[.75,.25]],sync:[[.5,1,.5],[1,2,1]],
  rests:[[-1],[-.5,.5],[.5,-.5]],six:[[.25,.25,.25,.25],[.5,.25,.25],[.25,.25,.5]],trip:[[T3,T3,T3],[T3,T3,T3,1]]};
const CELLS68={
  simple:[[1.5],[1.5],[3],[1,.5]],eighths:[[.5,.5,.5]],dotted:[[.75,.25,.5]],sync:[[.5,-.5,.5],[1,.5]],
  rests:[[1,-.5],[-.5,.5,.5]],six:[[.25,.25,.5,.5],[.5,.25,.25,.5]],trip:[[.5,.5,.5]]};
const LEVEL_STYLES={1:['simple'],2:['simple','eighths'],3:['eighths','dotted','rests'],4:['eighths','dotted','sync','six','rests']};
const tk=c=>c.map(x=>Math.sign(x)*Math.round(Math.abs(x)*TPQ));
const clen=c=>c.reduce((a,x)=>a+Math.abs(x),0);
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function rhythmPool(L,six8){
  const C=six8?CELLS68:CELLS,st=sc.rhythm,pool=[];
  const add=(name,w)=>{for(let i=0;i<w;i++)C[name].forEach(c=>pool.push(tk(c)))};
  if(st==='level'){LEVEL_STYLES[L].forEach(n=>add(n,n==='simple'?2:1));if(L>1)add('simple',1)}
  else if(st==='mixed'){Object.keys(C).forEach(n=>add(n,1))}
  else{add('simple',1);add(st,3)}
  return pool;
}
function fill(len,pool,six8,barLen){
  const out=[];let pos=0,g=0;
  while(pos<len&&g++<60){
    const ok=pool.filter(c=>{const L=clen(c);if(pos+L>len)return false;
      if(six8){if(L>=144)return pos===0;if(L===72)return pos%72===0;return true}
      if(L>=192||L===144)return pos===0;
      if(L>=96)return barLen===144||pos%96===0;
      if(L===48&&c.length>1)return pos%48===0;
      return true});
    const c=ok.length?rnd(ok):[len-pos];
    if(c[0]<0&&(out.length===0||out[out.length-1]<0))continue;
    out.push(...c);pos+=clen(c);
  }
  return out;
}
function makeRhythm(L,beats,six8,bars){
  const barLen=six8?144:beats*TPQ,pool=rhythmPool(L,six8),rh=[];
  for(let b=0;b<bars;b++){
    if(b<bars-1){rh.push(...fill(barLen,pool,six8,barLen));continue}
    /* last bar ends on a long note */
    const half=six8?72:beats===4?96:beats===3?96:48;
    if(Math.random()<.35)rh.push(barLen);
    else{rh.push(...fill(barLen-half,pool.filter(c=>c.every(x=>x>0)),six8,barLen));rh.push(half)}
  }
  if(rh[0]<0)rh[0]=-rh[0];
  return rh;
}
function degreeMidi(deg,tonic,mode,raise7){const o=Math.floor(deg/7),d=((deg%7)+7)%7;const sc=mode==='minor'?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];let s=sc[d];if(raise7&&d===6&&mode==='minor')s=11;return tonic+12*o+s}
function generate(){
  const L=+sc.level,six8=sc.time==='6',beats=six8?6:+sc.time,beatType=six8?8:4,bars=+sc.bars;
  const kk=sc.key==='auto'?rnd(LEVEL_KEYS[L]):sc.key,[kname,fifths,mode]=KEYS[kk];
  const t=NOTE.tonicOf(fifths,mode);
  let tonic=60+t.pc;if(tonic>67)tonic-=12;if(sc.clef==='bass')tonic-=24;if(sc.clef==='bass'&&tonic<45)tonic+=12;
  const rng={1:[0,4],2:[-1,5],3:[-3,7],4:[-3,8]}[L];
  /* rhythm (in ticks, negative = rest) */
  let rh,tries=0;do{rh=makeRhythm(L,beats,six8,bars)}while(rh.filter(x=>x>0).length<Math.min(4,bars*2)&&++tries<20);
  const notesN=rh.filter(x=>x>0).length;
  /* pitches */
  const degs=[];let cur=L===1?0:rnd([0,0,2,4].concat(L>=3?[-3]:[]));
  for(let i=0;i<notesN;i++){
    if(i===notesN-1){cur=0}else if(i===notesN-2){cur=rnd([1,-1])}
    else if(i>0){
      let mv,tries=0;
      do{const r=Math.random();
        if(L===1)mv=r<.15?0:rnd([1,-1]);
        else if(L===2)mv=r<.1?0:r<.7?rnd([1,-1]):rnd([2,-2]);
        else if(L===3)mv=r<.05?0:r<.55?rnd([1,-1]):r<.8?rnd([2,-2]):rnd([3,-3,4,-4]);
        else mv=r<.45?rnd([1,-1]):r<.7?rnd([2,-2]):r<.9?rnd([3,-3,4,-4]):rnd([5,-5,7,-7]);
        const prev=degs.length>1?degs[degs.length-1]-degs[degs.length-2]:0;
        if(Math.abs(prev)>=3&&Math.sign(mv)===Math.sign(prev))mv=-Math.sign(prev);
        tries++;
      }while((cur+mv<rng[0]||cur+mv>rng[1]||(L===2&&Math.abs(mv)===2&&![0,2,4,7,-3].includes(((cur%7)+7)%7)))&&tries<30);
      if(cur+mv<rng[0]||cur+mv>rng[1])mv=cur>0?-1:1;
      cur+=mv;
    }
    degs.push(cur);
  }
  /* build events */
  const ev=[];let tt=0,k=0;
  rh.forEach(d=>{const len=Math.abs(d);
    if(d<0){ev.push({t:tt,d:len,rest:true})}
    else{const deg=degs[k++];const raise=mode==='minor'&&L>=3&&((deg%7)+7)%7===6&&k<degs.length&&degs[k]%7===0;
      let midi=degreeMidi(deg,tonic,mode,raise);
      /* level 4 major: occasional raised 4th (Fi) on the way up to Sol */
      if(L===4&&mode==='major'&&((deg%7)+7)%7===3&&k<degs.length&&degs[k]===deg+1&&Math.random()<.5)midi+=1;
      const Lt=((t.L+deg)%7+7)%7,o=Math.floor((midi-NAT[Lt]+6)/12)-1,sp={L:Lt,oct:o,acc:midi-(12*(o+1)+NAT[Lt])};
      ev.push({t:tt,d:len,midi,midis:[midi],sp:[sp]})}
    tt+=len});
  ev.forEach((e,i)=>e.i=i);
  return {title:kname,fifths,mode,beats,beatType,clef:sc.clef,tonic,events:ev,bpm:+sc.tempo};
}

/* timing helpers: q = seconds per quarter note */
const qOf=m=>60/m.bpm;
const melEnd=m=>m.events.reduce((a,e)=>Math.max(a,e.t+e.d),0);
const secOf=(m,ticks)=>ticks/TPQ*qOf(m);
function countIn(m){const q=qOf(m);if(m.beatType===8)return {n:m.beats,step:q/2,acc:i=>i%3===0,big:i=>i===0};return {n:m.beats,step:q*4/m.beatType,acc:i=>i===0,big:i=>i===0}}

/* screens */
const back=`<button class="icon" data-go="home" aria-label="Back to home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
{const st=document.createElement('style');st.textContent=`.trow [data-sss] svg{max-height:none;width:100%}
.sskb{position:relative;height:118px;display:flex;user-select:none;-webkit-user-select:none;touch-action:manipulation;margin-top:6px}
.sskb .w{flex:1;background:#FBFAFF;border:1px solid #C9C4E6;border-radius:0 0 7px 7px;margin-right:2px;position:relative;cursor:pointer;color:#5A5480;font-size:11px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;font-weight:600}
.sskb .b{position:absolute;top:0;height:62%;background:#221D44;border-radius:0 0 5px 5px;z-index:2;cursor:pointer;border:1px solid #0B0918}
.sskb .on{background:var(--coral)!important;color:#15122B}
.sskb .w.do::after{content:'';position:absolute;top:8px;left:50%;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:var(--teal)}
.sstog{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.ssgraph{width:100%;height:auto;background:#FBFAFF;border-radius:12px;display:block}
.ssleg{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;opacity:.85}
.ssleg i{display:inline-block;width:18px;height:8px;border-radius:3px;margin-right:6px;vertical-align:middle}`;document.head.appendChild(st)}
const s1=document.createElement('section');s1.id='sssetup';s1.className='screen';
s1.innerHTML=`<div class="row" style="margin-bottom:18px">${back}<h1 style="font-size:26px">Set up Sight-singing</h1></div>
<div class="set"><div><div class="lbl">Level</div><div class="chips" id="ssLevel"></div></div>
<div><div class="lbl">Rhythm</div><div class="chips" id="ssRhythm"></div></div>
<div><div class="lbl">How you answer</div><div class="chips" id="ssAnswer"></div></div>
<div><div class="lbl">Note names under the notes</div><div class="chips" id="ssLabels"></div></div>
<div class="opts">
<label class="opt"><span>Key</span><select id="ssKey"></select></label>
<label class="opt"><span>Clef</span><select id="ssClef"><option value="treble">Treble (G) clef</option><option value="bass">Bass (F) clef</option></select></label>
<label class="opt"><span>Time signature</span><select id="ssTime"><option value="2">2/4</option><option value="3">3/4</option><option value="4">4/4</option><option value="6">6/8</option></select></label>
<label class="opt"><span>Length</span><select id="ssBars"><option value="2">2 bars</option><option value="4">4 bars</option><option value="8">8 bars</option></select></label>
<label class="opt"><span>Speed</span><select id="ssTempo"><option value="56">Slow (56 beats a minute)</option><option value="72">Medium (72)</option><option value="92">Faster (92)</option><option value="112">Fast (112)</option></select></label>
<label class="opt"><span>Melodies in a session</span><select id="ssCount"><option value="5">5</option><option value="10">10</option></select></label>
<label class="opt"><span>Play the key chords before each melody</span><input type="checkbox" id="ssCad"></label>
<label class="opt"><span>Record my singing so I can compare it with the piano</span><input type="checkbox" id="ssRec"></label>
<label class="opt"><span>Instrument</span><select id="ssInst"></select></label></div>
<button class="pri" id="ssStart">Start</button></div>`;
const s2=document.createElement('section');s2.id='ss';s2.className='screen';
s2.innerHTML=`<div class="row sp" style="margin-bottom:14px"><button class="icon" id="ssQuit" aria-label="Stop and go home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div style="text-align:center"><h1 style="font-size:18px">Sight-singing</h1><div class="small" id="ssSub"></div></div><span style="width:44px"></span></div>
<div style="display:grid;gap:14px;max-width:900px;margin:0 auto">
<div class="row sp"><span class="small" id="ssRound"></span><span class="small" id="ssTally"></span></div>
<div class="big" id="ssBig" aria-live="assertive" style="text-align:center;font-size:clamp(22px,4vw,32px)">Get ready</div>
<div class="staffbox"><div class="stitle" id="ssStitle"></div><div id="ssStaff" title="Tap a note to hear it"></div></div>
<div class="xbtns" id="ssBtns"></div>
<div class="sstog" id="ssTog"></div>
<div class="note" id="ssFb" aria-live="polite" hidden></div>
<div class="card" id="ssCmp" hidden></div>
<div class="card"><div class="row sp"><b>Piano</b><span class="small" id="ssKbSay">Tap a key, or a note on the staff, to hear it</span></div><div class="sskb" id="ssKb" role="group" aria-label="Piano keyboard"></div><div class="small" style="margin-top:6px">The green dot marks Do (the key note).</div></div>
<div id="ssMicBox"></div></div>`;
const wrap=document.querySelector('.wrap');wrap.appendChild(s1);wrap.appendChild(s2);
const chips=(el,opts,key)=>{$(el).innerHTML=opts.map(([v,l])=>`<button class="chip" aria-pressed="${String(sc[key])===v}" data-ssk="${key}" data-v="${v}">${l}</button>`).join('')};
function renderSetup(){
  chips('ssLevel',Object.entries(LEVELS),'level');
  chips('ssRhythm',RSTYLES,'rhythm');
  chips('ssAnswer',[['sing','Sing into the microphone'],['self','Sing, then check myself']],'answer');
  chips('ssLabels',[['off','None (real sight-reading)'],['solfege','Solfège'],['letters','Letter names']],'labels');
  $('ssKey').innerHTML=`<option value="auto">Mix of keys for my level</option>`+Object.entries(KEYS).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('');
  $('ssKey').value=sc.key;$('ssClef').value=sc.clef;$('ssTime').value=sc.time;$('ssBars').value=sc.bars;$('ssTempo').value=sc.tempo;$('ssCount').value=sc.count;$('ssCad').checked=sc.cad!==false;$('ssRec').checked=sc.rec!==false;
  $('ssInst').innerHTML=INSTR.map(([v,l])=>`<option value="${v}" ${v===(cfg.inst||'piano')?'selected':''}>${l}</option>`).join('');
}
s1.addEventListener('click',e=>{const c=e.target.closest('[data-ssk]');if(!c)return;sc[c.dataset.ssk]=c.dataset.v;renderSetup()});
$('ssStart').onclick=()=>{Object.assign(sc,{key:$('ssKey').value,clef:$('ssClef').value,time:$('ssTime').value,bars:$('ssBars').value,tempo:$('ssTempo').value,count:$('ssCount').value,cad:$('ssCad').checked,rec:$('ssRec').checked});cfg.inst=$('ssInst').value;store.set('cfg',cfg);SS.custom=null;startGame()};

const wait=ms=>{const g=SS.gen;return new Promise((r,j)=>setTimeout(()=>g===SS.gen?r():j('stop'),ms))};
const total=()=>SS.custom?1:+sc.count;
function startGame(){
  store.set('sscfg',sc);audio();SB.stopAll();SB.setLastMode('sight');
  Object.assign(SS,{on:true,gen:SS.gen+1,n:0,res:[],phase:'idle',recs:{},rec:null});
  $('ssSub').textContent=SS.custom?(SS.custom.title||'Your melody'):LEVELS[sc.level]+(sc.rhythm!=='level'?' · '+RSTYLES.find(r=>r[0]===sc.rhythm)[1]:'');
  const wantMic=sc.answer==='sing'||sc.rec!==false;
  $('ssMicBox').innerHTML=wantMic?SB.tunerHTML('ssM',sc.answer==='sing'?'Sing on solfège or any vowel. Any octave counts. Headphones help.':'The microphone is only used to record you, so you can compare.'):'';
  show('ss');
  if(wantMic)startMic();else micOK=false;
  nextMel();
}
let micOK=true;
async function startMic(){
  micOK=true;const st=$('ssMState');
  try{await SB.pitch.start(onPitch);if(st)st.textContent='Listening'}
  catch(e){micOK=false;if(st)st.textContent='Not available';const m=$('ssMMsg');if(m)m.innerHTML=`<div class="note warn">${SB.pitch.micError(e)} Until then, SingBack plays the melody after you sing and you mark it yourself. Recording needs the microphone too.</div>`}
}
function lbl(){return sc.labels==='off'?'none':sc.labels}
function draw(colors){for(const k in PREV)delete PREV[k];
  const m=SS.mel;
  NOTE.render($('ssStaff'),{fifths:m.fifths,mode:m.mode,beats:m.beats,beatType:m.beatType,staves:[{clef:m.clef,events:m.events.filter(e=>!e.rest)}]},{labels:lbl(),color:colors?(i=>colors[i]):null,width:$('ssStaff').clientWidth-4});
}
function btns(list){$('ssBtns').innerHTML=list.map(([id,l,pri])=>`<button class="${pri?'pri':'btn'}" data-ssb="${id}">${l}</button>`).join('')}
function toggles(){
  const t=[['guide',sc.guide?'✓ Piano plays along while I sing':'Piano plays along while I sing'],['rec',sc.rec!==false?'✓ Record me':'Record me']];
  $('ssTog').innerHTML=t.map(([k,l])=>`<button class="chip sm" aria-pressed="${k==='guide'?!!sc.guide:sc.rec!==false}" data-sst="${k}">${l}</button>`).join('');
}
function studyBtns(){btns([['key','Hear the key'],['example','▶ Example in time'],['go','Start singing ▶',true]]);toggles()}
async function nextMel(){
  try{
    SS.n++;SS.attempt=0;SS.phase='study';$('ssFb').hidden=true;$('ssCmp').hidden=true;SS.rec=null;
    SS.mel=SS.custom?SS.custom:generate();const m=SS.mel;
    $('ssRound').textContent=`Melody ${SS.n} of ${total()}`;tally();
    $('ssStitle').textContent=`${NOTE.keyName(m.fifths,m.mode)} · ${m.beats}/${m.beatType} · ♩ = ${m.bpm}`;
    draw();buildKb();big('Study the melody');
    studyBtns();
    if(SS.n===1){$('ssFb').innerHTML='How to stay in time: tap <b>Example in time</b>. You hear one bar of clicks to count you in, then the melody, and the red note on the staff moves with the beat. When you sing, the same count-in starts you off.';$('ssFb').hidden=false}
    if(sc.cad!==false){await wait(500);await keyChords()}
  }catch(e){}
}
async function keyChords(){
  const m=SS.mel,t=m.tonic,minor=m.mode==='minor';
  const base=m.clef==='bass'?t:t-12;
  const I=minor?[0,3,7]:[0,4,7],IV=minor?[5,8,12]:[5,9,12],V=[-1,2,7];
  [[I,0],[IV,.7],[V,1.4],[I,2.1]].forEach(([c,w])=>c.forEach(x=>toneMidi(base+x,w,.65,.16)));
  const first=m.events.find(e=>!e.rest);
  await wait(3000);toneMidi(first.midi,0,1.3,.28);kbFlash(first.midi,1300);big('Your first note: '+NOTE.syllable(first.sp[0],m.fifths,m.mode));
  await wait(1500);
}
function click(when,acc){const a=audio(),o=a.createOscillator(),g=a.createGain();o.frequency.value=acc?1760:1320;o.connect(g).connect(SB.bus());const t=a.currentTime+when;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(acc?.22:.14,t+.002);g.gain.exponentialRampToValueAtTime(.0005,t+.07);o.start(t);o.stop(t+.09)}
function schedMel(m,when,vol){m.events.forEach(e=>{if(!e.rest)toneMidi(e.midi,when+secOf(m,e.t),Math.max(.2,secOf(m,e.d)*.95),vol)})}

const PREV={};
function markOn(i){const g=$('ssStaff').querySelector(`[data-i="${i}"]`);if(!g)return;if(!(i in PREV))PREV[i]=g.style.color;NOTE.mark($('ssStaff'),i,'#D9542F')}
function markOff(i){if(i in PREV){NOTE.mark($('ssStaff'),i,PREV[i]);delete PREV[i]}}
/* follow the music on the staff and keyboard. clock() returns seconds since the melody's first beat */
function follow(m,clock,endSec,onEnd,extra){
  cancelAnimationFrame(SS.anim);let last=-1;const mine={};SS.playing=mine;
  const unmark=()=>{if(last>=0){const e=m.events[last];if(!e.rest){markOff(e.i);kbLight(e.midi,false)}}};
  const loop=()=>{if(SS.playing!==mine)return;const s=clock(),tick=s/qOf(m)*TPQ;
    const i=s<0?-1:m.events.findIndex(e=>tick>=e.t&&tick<e.t+e.d);
    if(i!==last){unmark();if(i>=0&&!m.events[i].rest){markOn(m.events[i].i);kbLight(m.events[i].midi,true)}last=i}
    if(extra)extra(s);
    if(s>=endSec){unmark();SS.playing=null;if(onEnd)onEnd();return}
    SS.anim=requestAnimationFrame(loop)};
  loop();
  return ()=>{unmark();SS.playing=null;cancelAnimationFrame(SS.anim)};
}
let stopFollow=null;
function stopPlayback(){if(stopFollow){stopFollow();stopFollow=null}if(SS.src){try{SS.src.stop()}catch(e){}SS.src=null}SB.hush()}
/* example: count-in clicks + melody, with the moving note */
function playExample(){
  if(SS.phase==='run')return;stopPlayback();
  const m=SS.mel,a=audio(),c=countIn(m),lead=.15;
  for(let b=0;b<c.n;b++)click(lead+b*c.step,c.acc(b));
  const t0=a.currentTime+lead+c.n*c.step;
  schedMel(m,lead+c.n*c.step,.3);
  big('Listen: count-in…','var(--coral)');
  let shown=-1;
  stopFollow=follow(m,()=>a.currentTime-t0,secOf(m,melEnd(m))+.1,()=>{big('Now you try');stopFollow=null},s=>{
    if(s<0){const b=Math.floor((s+c.n*c.step)/c.step);if(b!==shown&&b>=0){shown=b;big(String(m.beatType===8?b+1:b+1),'var(--coral)')}}
    else if(shown!==99){shown=99;big('♪ Example','var(--teal)')}});
}
/* playing the melody alone (piano) */
function playMel(){stopPlayback();const m=SS.mel,a=audio(),lead=.08;schedMel(m,lead,.3);const t0=a.currentTime+lead;stopFollow=follow(m,()=>a.currentTime-t0,secOf(m,melEnd(m))+.1,()=>{stopFollow=null});return secOf(m,melEnd(m))*1000}

/* recording */
function pickMime(){if(!window.MediaRecorder)return null;for(const t of ['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg'])try{if(MediaRecorder.isTypeSupported(t))return t}catch(e){}return ''}
function startRec(){
  SS.mr=null;if(sc.rec===false||!micOK)return;
  const stream=SB.pitch.stream&&SB.pitch.stream();const mime=pickMime();if(!stream||mime===null)return;
  try{
    const mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined),chunks=[],rec={mel:SS.mel,start:performance.now(),attempt:SS.attempt,n:SS.n};
    mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    mr.onstart=()=>{rec.start=performance.now()};
    mr.onstop=()=>{if(!chunks.length)return;rec.blob=new Blob(chunks,{type:mr.mimeType||mime||'audio/webm'});rec.url=URL.createObjectURL(rec.blob);rec.ready=true;if(SS.rec===rec)renderCompare()};
    mr.start();SS.mr={mr,rec};
  }catch(e){SS.mr=null}
}
function stopRec(keep){
  const r=SS.mr;SS.mr=null;if(!r)return;
  if(keep){r.rec.offset=Math.max(0,(SS.t0-r.rec.start)/1000);r.rec.trace=SS.trace||[];r.rec.guide=!!SS.guideOn;SS.rec=r.rec;SS.recs[SS.n]=r.rec}
  try{if(r.mr.state!=='inactive')r.mr.stop()}catch(e){}
}
async function recBuffer(rec){
  if(rec.buf)return rec.buf;
  const ab=await rec.blob.arrayBuffer(),a=audio();
  rec.buf=await new Promise((res,rej)=>{const p=a.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)});
  return rec.buf;
}
async function playRec(withPiano,pianoOnly){
  const rec=SS.rec;if(!rec)return;stopPlayback();const m=rec.mel,a=audio(),lead=.12,pre=.3;
  const endS=secOf(m,melEnd(m))+.4;
  if(!pianoOnly){
    let buf;try{buf=await recBuffer(rec)}catch(e){$('ssCmpMsg').textContent='This browser could not play the recording back. Use Save recording to listen to it.';return}
    const src=a.createBufferSource();src.buffer=buf;src.connect(SB.bus());
    const from=Math.max(0,rec.offset-pre);src.start(a.currentTime+lead+(rec.offset-from-pre),from,Math.min(buf.duration-from,endS+pre+.3));SS.src=src;
  }
  if(withPiano||pianoOnly)schedMel(m,lead+pre,withPiano?.2:.3);
  const t0=a.currentTime+lead+pre;
  const head=$('ssHead');
  stopFollow=follow(m,()=>a.currentTime-t0,endS,()=>{stopFollow=null;if(head)head.setAttribute('x1',-10),head.setAttribute('x2',-10)},s=>{if(head){const x=gx(s);head.setAttribute('x1',x);head.setAttribute('x2',x)}});
}
/* pitch graph: written notes as bars, your voice as a line (moved to the octave of the written note) */
let GW=640,GH=200,GT=1,GLo=60,GHi=72;
const gx=s=>40+Math.max(0,Math.min(1,s/GT))*(GW-50);
const gy=mi=>14+(GHi-mi)/(GHi-GLo)*(GH-34);
function graphSVG(rec){
  const m=rec.mel,ns=m.events.filter(e=>!e.rest);GT=secOf(m,melEnd(m))+.3;
  const lo=Math.min(...ns.map(e=>e.midi)),hi=Math.max(...ns.map(e=>e.midi));GLo=lo-2;GHi=hi+2;
  let s=`<svg class="ssgraph" viewBox="0 0 ${GW} ${GH}" role="img" aria-label="Your pitch compared with the written notes">`;
  for(let mi=Math.ceil(GLo);mi<=GHi;mi++){const y=gy(mi);const pc=((mi%12)+12)%12,nat=[0,2,4,5,7,9,11].includes(pc);s+=`<line x1="40" x2="${GW-10}" y1="${y}" y2="${y}" stroke="${nat?'#E4E1F2':'#F1EFF8'}" stroke-width="1"/>`;
    if(ns.some(e=>e.midi===mi)){const e=ns.find(x=>x.midi===mi);s+=`<text x="34" y="${y+4}" text-anchor="end" font-size="11" fill="#5A5480">${esc(NOTE.syllable(e.sp[0],m.fifths,m.mode))}</text>`}}
  /* bar lines */
  const bar=m.beatType===8?m.beats*TPQ/2:m.beats*TPQ*4/m.beatType;for(let t=0;t<=melEnd(m);t+=bar)s+=`<line x1="${gx(secOf(m,t))}" x2="${gx(secOf(m,t))}" y1="8" y2="${GH-14}" stroke="#D6D2EA" stroke-width="1" stroke-dasharray="3 3"/>`;
  ns.forEach(e=>{const x1=gx(secOf(m,e.t)),x2=gx(secOf(m,e.t+e.d));s+=`<rect x="${x1+1}" y="${gy(e.midi)-5}" width="${Math.max(4,x2-x1-2)}" height="10" rx="4" fill="#1FBFA0" fill-opacity=".45"/>`});
  /* voice */
  const q=qOf(m);let path='',pen=false;
  (rec.trace||[]).forEach(([ms,mi])=>{const sec=ms/1000;if(sec<-.1||sec>GT){pen=false;return}
    if(mi===null){pen=false;return}
    const tick=sec/q*TPQ;let ref=m.events.find(e=>!e.rest&&tick>=e.t&&tick<e.t+e.d);if(!ref){const before=ns.filter(e=>e.t<=tick);ref=before[before.length-1]||ns[0]}
    let v=mi;while(v-ref.midi>6)v-=12;while(ref.midi-v>6)v+=12;
    v=Math.max(GLo-.5,Math.min(GHi+.5,v));
    path+=(pen?'L':'M')+gx(sec).toFixed(1)+' '+gy(v).toFixed(1)+' ';pen=true});
  if(path)s+=`<path d="${path}" fill="none" stroke="#E5484D" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
  s+=`<line id="ssHead" x1="-10" x2="-10" y1="6" y2="${GH-10}" stroke="#15122B" stroke-width="2"/>`;
  return s+'</svg>';
}
function renderCompare(){
  const rec=SS.rec,box=$('ssCmp');if(!rec){box.hidden=true;return}
  const ext=(rec.blob&&rec.blob.type.includes('mp4'))?'m4a':(rec.blob&&rec.blob.type.includes('ogg'))?'ogg':'webm';
  box.innerHTML=`<div class="row sp"><b>Compare your singing with the piano</b><span class="small">Try ${rec.attempt}${rec.guide?' · piano helped':''}</span></div>
  ${graphSVG(rec)}
  <div class="ssleg" style="margin:8px 0"><span><i style="background:#1FBFA0;opacity:.6"></i>Written notes</span><span><i style="background:#E5484D"></i>Your voice</span></div>
  <div class="xbtns"><button class="btn" data-ssc="me" ${rec.ready?'':'disabled'}>▶ My recording</button><button class="btn" data-ssc="piano">▶ Piano</button><button class="pri" data-ssc="both" ${rec.ready?'':'disabled'}>▶ Both together</button><button class="btn" data-ssc="stop">■ Stop</button>${rec.ready?`<a class="btn" style="color:inherit;display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="${rec.url}" download="singback-melody-${rec.n}-try-${rec.attempt}.${ext}">⬇ Save recording</a>`:''}</div>
  <div class="small" id="ssCmpMsg" style="margin-top:6px">${rec.ready?'Where the red line sits on a green bar, you were in tune. Above it means sharp, below means flat.':'Preparing the recording…'}</div>`;
  box.hidden=false;
}
$('ssCmp').addEventListener('click',e=>{const b=e.target.closest('[data-ssc]');if(!b)return;audio();const k=b.dataset.ssc;
  if(k==='me')playRec(false);else if(k==='both')playRec(true);else if(k==='piano')playRec(false,true);else stopPlayback()});

/* on-screen piano */
let KB={lo:48,hi:72};
function buildKb(){
  const m=SS.mel,ns=m.events.filter(e=>!e.rest).map(e=>e.midi);
  let lo=Math.min(...ns)-2,hi=Math.max(...ns)+2;lo=12*Math.floor(lo/12);hi=12*Math.ceil((hi+1)/12)-1;
  if(hi-lo<23)hi=lo+23;
  KB={lo,hi};const whites=[];for(let n=lo;n<=hi;n++)if(NAT.includes(((n%12)+12)%12))whites.push(n);
  const W=100/whites.length,tpc=((m.tonic%12)+12)%12;
  let h='',bl='';whites.forEach((n,i)=>{const pc=n%12,name=SB.SHARPN[pc].join('');h+=`<div class="w${pc===tpc?' do':''}" data-k="${n}" aria-label="${name}${Math.floor(n/12)-1}">${pc===0?'C'+(Math.floor(n/12)-1):''}</div>`;
    if([0,2,5,7,9].includes(pc)&&n+1<=hi)bl+=`<div class="b${(pc+1)%12===tpc?' do':''}" data-k="${n+1}" style="left:calc(${(i+1)*W}% - ${W*.32}%);width:${W*.62}%"></div>`});
  $('ssKb').innerHTML=h+bl;
}
function kbEl(mi){return $('ssKb').querySelector(`[data-k="${mi}"]`)}
function kbLight(mi,on){const k=kbEl(mi);if(k)k.classList.toggle('on',on)}
function kbFlash(mi,ms){kbLight(mi,true);setTimeout(()=>kbLight(mi,false),ms||450)}
function sayNote(mi){const m=SS.mel;if(!m)return;const sp=NOTE.spellMidi(mi,m.fifths);$('ssKbSay').textContent=`${NOTE.spName(sp)}${sp.oct} · ${NOTE.syllable(sp,m.fifths,m.mode)}`}
$('ssKb').addEventListener('pointerdown',e=>{const k=e.target.closest('[data-k]');if(!k)return;e.preventDefault();audio();const mi=+k.dataset.k;toneMidi(mi,0,.9,.32);kbFlash(mi);sayNote(mi)});
$('ssStaff').addEventListener('click',e=>{const g=e.target.closest('[data-i]');if(!g||!SS.mel||SS.phase==='run')return;const ev=SS.mel.events[+g.dataset.i];if(!ev||ev.rest)return;audio();toneMidi(ev.midi,0,.9,.32);kbFlash(ev.midi,700);sayNote(ev.midi);markOn(ev.i);setTimeout(()=>markOff(ev.i),700)});

async function sing(){
  if(SS.phase==='run')return;stopPlayback();
  const m=SS.mel,c=countIn(m);SS.phase='run';SS.attempt++;$('ssFb').hidden=true;draw();btns([['stop','Stop']]);$('ssTog').innerHTML='';
  SS.guideOn=!!sc.guide;SS.trace=[];
  startRec();
  const lead=.35;
  for(let b=0;b<c.n;b++)click(lead+b*c.step,c.acc(b));
  if(SS.guideOn)schedMel(m,lead+c.n*c.step,.13);
  SS.t0=performance.now()+(lead+c.n*c.step)*1000;SS.frames=m.events.map(()=>[]);
  const cnt=async()=>{for(let b=0;b<c.n;b++){big(String(b+1),'var(--coral)');await wait(c.step*1000)}};
  try{await wait(lead*1000);await cnt()}catch(e){return}
  big('Sing!','var(--teal)');
  const end=secOf(m,melEnd(m))*1000;
  let last=-1;
  const loop=()=>{if(SS.phase!=='run')return;const el=performance.now()-SS.t0;const tick=el/1000/qOf(m)*TPQ;
    const i=m.events.findIndex(e=>tick>=e.t&&tick<e.t+e.d);
    if(i!==last){if(last>=0&&!m.events[last].rest){NOTE.mark($('ssStaff'),m.events[last].i,'#15122B');kbLight(m.events[last].midi,false)}if(i>=0&&!m.events[i].rest){NOTE.mark($('ssStaff'),m.events[i].i,'#D9542F');if(SS.guideOn)kbLight(m.events[i].midi,true)}last=i}
    if(el>=end+250){if(last>=0&&!m.events[last].rest)kbLight(m.events[last].midi,false);done();return}SS.raf=requestAnimationFrame(loop)};
  loop();
}
function onPitch(midi,now){
  SB.tunerShow('ssM',midi,SS.mel?(n=>{const sp=NOTE.spellMidi(n,SS.mel.fifths);return NOTE.syllable(sp,SS.mel.fifths,SS.mel.mode)}):null);
  if(SS.phase!=='run'||!SS.frames)return;
  if(SS.trace)SS.trace.push([now-SS.t0,midi]);
  const m=SS.mel,tick=(now-SS.t0)/1000/qOf(m)*TPQ;
  const i=m.events.findIndex(e=>tick>=e.t+Math.min(5,e.d*.15)&&tick<e.t+e.d-Math.min(3,e.d*.1));
  if(i<0||m.events[i].rest)return;
  const e=m.events[i],ms=(tick-e.t)/TPQ*qOf(m)*1000;if(ms<Math.min(90,secOf(m,e.d)*1000*.3))return;
  SS.frames[i].push(midi);
}
function done(){
  cancelAnimationFrame(SS.raf);SS.phase='judge';
  stopRec(true);
  const m=SS.mel,useMic=sc.answer==='sing'&&micOK;
  if(SS.rec)renderCompare();
  if(!useMic){selfCheck();return}
  const res=m.events.map((e,i)=>{if(e.rest)return null;const f=SS.frames[i],n=f.length;if(!n)return {ok:false,sung:null};
    const good=f.filter(x=>x!==null&&SB.pcOf(Math.round(x))===SB.pcOf(e.midi)).length;
    const voiced=f.filter(x=>x!==null).map(x=>Math.round(x)).sort((a,b)=>a-b);
    const med=voiced.length?voiced[Math.floor(voiced.length/2)]:null;
    return {ok:good/n>=.4,sung:med}});
  showResult(res);
}
function afterBtns(){btns([['hear','Hear the melody'],['example','▶ Example in time'],['again','Try again'],['next',SS.n<total()?'Next melody →':'See results',true]]);toggles()}
function selfCheck(){
  big('How did it go?');$('ssFb').textContent=SS.rec?'Compare your recording with the piano below, then mark it.':'Listen to the melody and compare it with what you sang.';$('ssFb').hidden=false;
  if(!SS.rec)playMel();
  btns([['selfok','✓ I sang it right',true],['selfbad','Some mistakes'],['hear','Hear it again']]);
}
function showResult(res){
  const m=SS.mel,notes=res.filter(Boolean),r=notes.filter(x=>x.ok).length;
  const colors={};m.events.forEach((e,i)=>{if(res[i])colors[e.i]=res[i].ok?'#0F8A72':'#D6333A'});
  m.events.forEach((e,i)=>{if(res[i]&&!res[i].ok&&res[i].sung!==null){const sp=NOTE.spellMidi(res[i].sung,m.fifths);e.under='you: '+NOTE.syllable(sp,m.fifths,m.mode)}else delete e.under});
  const keepLabels=sc.labels;if(sc.labels==='off')sc.labels='solfege';draw(colors);sc.labels=keepLabels;
  m.events.forEach(e=>delete e.under);
  big(r===notes.length?`✓ All ${r} notes right!`:`${r} of ${notes.length} notes right`,r===notes.length?'var(--teal)':'var(--coral)');
  const counts=SS.attempt===1&&!SS.guideOn&&!SS.res.some(x=>x.n_===SS.n);
  if(counts)record(res.map(x=>x&&x.ok),colors,r,notes.length);
  else{$('ssFb').textContent=SS.guideOn?'The piano played along, so this was a practice try.':'Practice try: your first try is the one that counts.';$('ssFb').hidden=false}
  afterBtns();
}
function record(oks,colors,r,n){SS.res.push({mel:SS.mel,oks,colors,r,n,n_:SS.n});tally()}
function tally(){const R=SS.res,n=R.reduce((a,x)=>a+x.n,0),r=R.reduce((a,x)=>a+x.r,0);$('ssTally').textContent=n?`${r} of ${n} notes · ${Math.round(r/n*100)}%`:''}
function big(t,c){const b=$('ssBig');b.textContent=t;b.style.color=c||'var(--ink)'}
s2.addEventListener('click',e=>{
  const t=e.target.closest('[data-sst]');if(t){const k=t.dataset.sst;if(k==='guide')sc.guide=!sc.guide;else{sc.rec=sc.rec===false;if(sc.rec&&!SB.pitch.active())startMic()}store.set('sscfg',sc);toggles();return}
  const b=e.target.closest('[data-ssb]');if(!b)return;const k=b.dataset.ssb;audio();
  if(k==='key'){stopPlayback();keyChords().catch(()=>{})}
  else if(k==='example')playExample();
  else if(k==='go'||k==='again')sing();
  else if(k==='stop'){cancelAnimationFrame(SS.raf);SS.gen++;stopRec(false);SB.hush();SS.phase='study';SS.attempt=Math.max(0,SS.attempt-1);draw();big('Stopped');studyBtns()}
  else if(k==='hear')playMel();
  else if(k==='next'){stopPlayback();if(SS.n<total())nextMel();else finish()}
  else if(k==='selfok'||k==='selfbad'){const m=SS.mel,ok=k==='selfok',notes=m.events.filter(x=>!x.rest);const colors={};notes.forEach(x=>colors[x.i]=ok?'#0F8A72':'#8A85A8');
    if(SS.attempt===1&&!SS.guideOn&&!SS.res.some(x=>x.n_===SS.n))record(m.events.map(x=>x.rest?null:ok),colors,ok?notes.length:0,notes.length);
    draw(colors);big(ok?'✓ Well done':'Keep practising',ok?'var(--teal)':'var(--coral)');$('ssFb').hidden=true;
    afterBtns()}
});
function finish(){
  SS.on=false;SS.phase='idle';SB.pitch.stop();
  const R=SS.res,n=R.reduce((a,x)=>a+x.n,0),r=R.reduce((a,x)=>a+x.r,0),pct=n?Math.round(r/n*100):0,full=R.filter(x=>x.r===x.n).length;
  const hist=store.get('hist',[]);hist.push({d:SB.ymd(new Date()),mode:'sight',pct,s:full,txt:`${full}/${R.length} melodies · ${pct}%`,sc:'Sight-sing',in:sc.answer==='sing'?'Sing':'Self-check'});store.set('hist',hist.slice(-200));
  $('rMode').textContent=`Sight-singing · ${SS.custom?'your melody':LEVELS[sc.level]}`;
  $('rScore').textContent=`${full}/${R.length}`;$('rTitle').textContent='melodies fully right';$('rBest').textContent=`${r} of ${n} notes right (${pct}%)`;
  $('rStats').innerHTML=[['Notes right',`${r} of ${n}`],['Accuracy',pct+'%'],['Answer',sc.answer==='sing'?'Microphone':'Self-check'],['Rhythm',RSTYLES.find(x=>x[0]===sc.rhythm)[1]]].map(([l,v])=>`<div class="card stat"><span class="small">${l}</span><b>${v}</b></div>`).join('');
  $('rListTitle').textContent='Melody by melody';
  const recBtn=i=>{const x=R[i],rec=SS.recs[x.n_];return rec&&rec.ready?`<a class="icon" style="color:inherit;text-decoration:none;display:inline-flex;align-items:center;justify-content:center" href="${rec.url}" download="singback-melody-${x.n_}.${rec.blob.type.includes('mp4')?'m4a':'webm'}" aria-label="Save your recording of melody ${i+1}" title="Save your recording">⬇</a><button class="icon" data-ssrec="${i}" aria-label="Play your recording of melody ${i+1}" title="Your recording">🎤</button>`:''};
  $('rList').innerHTML=R.map((x,i)=>`<div class="trow" style="grid-template-columns:auto 1fr auto"><div class="tnum">#${i+1}<small>${x.r}/${x.n} notes</small></div><div class="staffbox" data-sss="${i}"></div><div style="display:grid;gap:6px"><button class="icon" data-ssplay="${i}" aria-label="Play melody ${i+1}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg></button>${recBtn(i)}</div></div>`).join('');
  const drawAll=()=>R.forEach((x,i)=>{const m=x.mel,el=document.querySelector(`[data-sss="${i}"]`);NOTE.render(el,{fifths:m.fifths,mode:m.mode,beats:m.beats,beatType:m.beatType,staves:[{clef:m.clef,events:m.events.filter(e=>!e.rest)}]},{labels:'solfege',color:j=>x.colors[j],width:Math.max(260,el.clientWidth||300)})});
  $('rWeakTitle').textContent='Tip';$('rWeak').innerHTML='<div class="small">Before singing, find Do, look for steps and skips, and tap the beat. Use Example in time to hear how the rhythm goes. Raise the level or try a new rhythm when you get most notes right.</div>';
  SB.finished({mode:'sight',title:'Sight-singing',detail:`${SS.custom?'Melody from a score':LEVELS[sc.level]} · ${sc.answer==='sing'?'microphone':'self-check'}`,score:r,total:n,pct,summary:`${full}/${R.length} melodies · ${pct}% of notes`,
    items:R.map(x=>({q:x.mel.title+': '+x.mel.events.filter(e=>!e.rest).map(e=>NOTE.syllable(e.sp[0],x.mel.fifths,x.mel.mode)).join(' '),a:`${x.r}/${x.n} notes`,ok:x.r===x.n}))});
  show('results');drawAll();
}
$('rList').addEventListener('click',async e=>{const b=e.target.closest('[data-ssplay]');if(b){audio();const mel=SS.res[+b.dataset.ssplay].mel;schedMel(mel,.05,.3);return}
  const r=e.target.closest('[data-ssrec]');if(r){audio();const x=SS.res[+r.dataset.ssrec],rec=SS.recs[x.n_];if(!rec)return;try{const buf=await recBuffer(rec),a=audio(),src=a.createBufferSource();src.buffer=buf;src.connect(SB.bus());src.start(0,Math.max(0,rec.offset-.3))}catch(err){}}});
function quit(){SS.gen++;SS.on=false;SS.phase='idle';cancelAnimationFrame(SS.raf);stopRec(false);stopPlayback();SB.pitch.stop()}
$('ssQuit').onclick=()=>{quit();show('home')};
SB.players.ss={play(){if(SS.mel&&SS.phase!=='run')playExample()},stop(){stopPlayback()}};
SB.hideHooks.push(()=>{if(SS.on){quit();show('home')}});
let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(SS.on&&SS.mel&&SS.phase!=='run'&&$('ss').classList.contains('on'))draw()},200)});
SB.routes.sssetup=()=>{renderSetup();show('sssetup')};
SB.mods.sight={again:startGame,settings:()=>{SS.custom?SB.routes.score():(renderSetup(),show('sssetup'))},cfg:sc,start:startGame,
  custom:(mel)=>{SS.custom=mel;startGame()},debug:()=>({SS,sc,generate,makeRhythm})};
})();
