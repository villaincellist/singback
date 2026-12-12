/* Sight-singing: short generated melodies on the staff, sung with a count-in and checked note by note */
(function(){
const {$,esc,store,show,audio,toneMidi,INSTR,cfg}=SB;
const TPQ=NOTE.TPQ,NAT=NOTE.NAT;
let sc=Object.assign({level:'1',key:'auto',clef:'treble',time:'4',bars:'4',tempo:'72',labels:'off',answer:'sing',count:'5',cad:true},store.get('sscfg',{}));
const SS={on:false,gen:0,n:0,mel:null,res:[],phase:'idle',attempt:0,frames:null,t0:0,raf:0,custom:null};
/* keys: [name, fifths, mode] */
const KEYS={C:['C major',0,'major'],G:['G major',1,'major'],F:['F major',-1,'major'],D:['D major',2,'major'],Bb:['B♭ major',-2,'major'],A:['A major',3,'major'],Eb:['E♭ major',-3,'major'],Am:['A minor',0,'minor'],Dm:['D minor',-1,'minor'],Em:['E minor',1,'minor']};
const LEVEL_KEYS={1:['C','G','F'],2:['C','G','F','D','Bb'],3:['C','G','F','D','Bb','A','Eb','Am'],4:['C','G','F','D','Bb','A','Eb','Am','Dm','Em']};
const LEVELS={1:'Level 1: steps, Do to Sol',2:'Level 2: steps and skips',3:'Level 3: leaps and eighth notes',4:'Level 4: wider leaps, minor, sharps'};
const R4={1:[[1,1,1,1],[2,1,1],[1,1,2],[2,2],[1,1,1,1]],2:[[1,1,1,1],[2,1,1],[1,1,2],[2,2],[3,1],[1,1,1,1]],
  3:[[1,1,1,1],[2,1,1],[.5,.5,1,1,1],[1,.5,.5,1,1],[1.5,.5,1,1],[1,1,1.5,.5],[.5,.5,.5,.5,2],[3,1]],
  4:[[.5,.5,1,1,1],[1,.5,.5,1,1],[1.5,.5,1,1],[1,-1,1,1],[.5,.5,.5,.5,1,1],[1,.5,.5,2],[1.5,.5,1.5,.5],[2,-1,1]]};
const R3={1:[[1,1,1],[2,1],[1,2]],2:[[1,1,1],[2,1],[1,2],[1,1,1]],3:[[.5,.5,1,1],[1.5,.5,1],[1,.5,.5,1],[2,1],[1,1,1]],4:[[.5,.5,1,1],[1.5,.5,1],[1,.5,.5,1],[1,-1,1],[.5,.5,.5,.5,1]]};
const END4=[[2,2],[1,1,2],[4]],END3=[[3],[1,2]];
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function degreeMidi(deg,tonic,mode,raise7){const o=Math.floor(deg/7),d=((deg%7)+7)%7;const sc=mode==='minor'?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];let s=sc[d];if(raise7&&d===6&&mode==='minor')s=11;return tonic+12*o+s}
function generate(){
  const L=+sc.level,beats=+sc.time,bars=+sc.bars;
  const kk=sc.key==='auto'?rnd(LEVEL_KEYS[L]):sc.key,[kname,fifths,mode]=KEYS[kk];
  const t=NOTE.tonicOf(fifths,mode);
  let tonic=60+t.pc;if(tonic>67)tonic-=12;if(sc.clef==='bass')tonic-=24;if(sc.clef==='bass'&&tonic<45)tonic+=12;
  const rng={1:[0,4],2:[-1,5],3:[-3,7],4:[-3,8]}[L];
  /* rhythm */
  const rh=[];for(let b=0;b<bars;b++){const last=b===bars-1;const pool=last?(beats===4?END4:END3):(beats===4?R4:R3)[L];rh.push(...rnd(pool))}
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
  rh.forEach(d=>{const len=Math.round(Math.abs(d)*TPQ);
    if(d<0){ev.push({t:tt,d:len,rest:true})}
    else{const deg=degs[k++];const raise=mode==='minor'&&L>=3&&((deg%7)+7)%7===6&&k<degs.length&&degs[k]%7===0;
      let midi=degreeMidi(deg,tonic,mode,raise);
      /* level 4 major: occasional raised 4th (Fi) on the way up to Sol */
      if(L===4&&mode==='major'&&((deg%7)+7)%7===3&&k<degs.length&&degs[k]===deg+1&&Math.random()<.5)midi+=1;
      const Lt=((t.L+deg)%7+7)%7,o=Math.floor((midi-NAT[Lt]+6)/12)-1,sp={L:Lt,oct:o,acc:midi-(12*(o+1)+NAT[Lt])};
      ev.push({t:tt,d:len,midi,midis:[midi],sp:[sp],i:ev.length})}
    tt+=len});
  ev.forEach((e,i)=>e.i=i);
  return {title:kname,fifths,mode,beats,beatType:4,clef:sc.clef,tonic,events:ev,bpm:+sc.tempo};
}

/* screens */
const back=`<button class="icon" data-go="home" aria-label="Back to home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
{const st=document.createElement('style');st.textContent='.trow [data-sss] svg{max-height:none;width:100%}';document.head.appendChild(st)}
const s1=document.createElement('section');s1.id='sssetup';s1.className='screen';
s1.innerHTML=`<div class="row" style="margin-bottom:18px">${back}<h1 style="font-size:26px">Set up Sight-singing</h1></div>
<div class="set"><div><div class="lbl">Level</div><div class="chips" id="ssLevel"></div></div>
<div><div class="lbl">How you answer</div><div class="chips" id="ssAnswer"></div></div>
<div><div class="lbl">Note names under the notes</div><div class="chips" id="ssLabels"></div></div>
<div class="opts">
<label class="opt"><span>Key</span><select id="ssKey"></select></label>
<label class="opt"><span>Clef</span><select id="ssClef"><option value="treble">Treble (G) clef</option><option value="bass">Bass (F) clef</option></select></label>
<label class="opt"><span>Time signature</span><select id="ssTime"><option value="4">4/4</option><option value="3">3/4</option></select></label>
<label class="opt"><span>Length</span><select id="ssBars"><option value="2">2 bars</option><option value="4">4 bars</option></select></label>
<label class="opt"><span>Speed</span><select id="ssTempo"><option value="56">Slow (56 beats a minute)</option><option value="72">Medium (72)</option><option value="92">Faster (92)</option></select></label>
<label class="opt"><span>Melodies in a session</span><select id="ssCount"><option value="5">5</option><option value="10">10</option></select></label>
<label class="opt"><span>Play the key chords before each melody</span><input type="checkbox" id="ssCad"></label>
<label class="opt"><span>Instrument</span><select id="ssInst"></select></label></div>
<button class="pri" id="ssStart">Start</button></div>`;
const s2=document.createElement('section');s2.id='ss';s2.className='screen';
s2.innerHTML=`<div class="row sp" style="margin-bottom:14px"><button class="icon" id="ssQuit" aria-label="Stop and go home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div style="text-align:center"><h1 style="font-size:18px">Sight-singing</h1><div class="small" id="ssSub"></div></div><span style="width:44px"></span></div>
<div style="display:grid;gap:14px;max-width:900px;margin:0 auto">
<div class="row sp"><span class="small" id="ssRound"></span><span class="small" id="ssTally"></span></div>
<div class="big" id="ssBig" aria-live="assertive" style="text-align:center;font-size:clamp(22px,4vw,32px)">Get ready</div>
<div class="staffbox"><div class="stitle" id="ssStitle"></div><div id="ssStaff"></div></div>
<div class="xbtns" id="ssBtns"></div>
<div class="note" id="ssFb" aria-live="polite" hidden></div>
<div id="ssMicBox"></div></div>`;
const wrap=document.querySelector('.wrap');wrap.appendChild(s1);wrap.appendChild(s2);
const chips=(el,opts,key)=>{$(el).innerHTML=opts.map(([v,l])=>`<button class="chip" aria-pressed="${String(sc[key])===v}" data-ssk="${key}" data-v="${v}">${l}</button>`).join('')};
function renderSetup(){
  chips('ssLevel',Object.entries(LEVELS),'level');
  chips('ssAnswer',[['sing','Sing into the microphone'],['self','Sing, then check myself']],'answer');
  chips('ssLabels',[['off','None (real sight-reading)'],['solfege','Solfège'],['letters','Letter names']],'labels');
  $('ssKey').innerHTML=`<option value="auto">Mix of keys for my level</option>`+Object.entries(KEYS).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('');
  $('ssKey').value=sc.key;$('ssClef').value=sc.clef;$('ssTime').value=sc.time;$('ssBars').value=sc.bars;$('ssTempo').value=sc.tempo;$('ssCount').value=sc.count;$('ssCad').checked=sc.cad!==false;
  $('ssInst').innerHTML=INSTR.map(([v,l])=>`<option value="${v}" ${v===(cfg.inst||'piano')?'selected':''}>${l}</option>`).join('');
}
s1.addEventListener('click',e=>{const c=e.target.closest('[data-ssk]');if(!c)return;sc[c.dataset.ssk]=c.dataset.v;renderSetup()});
$('ssStart').onclick=()=>{Object.assign(sc,{key:$('ssKey').value,clef:$('ssClef').value,time:$('ssTime').value,bars:$('ssBars').value,tempo:$('ssTempo').value,count:$('ssCount').value,cad:$('ssCad').checked});cfg.inst=$('ssInst').value;store.set('cfg',cfg);SS.custom=null;startGame()};

const wait=ms=>{const g=SS.gen;return new Promise((r,j)=>setTimeout(()=>g===SS.gen?r():j('stop'),ms))};
const total=()=>SS.custom?1:+sc.count;
function startGame(){
  store.set('sscfg',sc);audio();SB.stopAll();SB.setLastMode('sight');
  Object.assign(SS,{on:true,gen:SS.gen+1,n:0,res:[],phase:'idle'});
  $('ssSub').textContent=SS.custom?esc(SS.custom.title||'Your melody'):LEVELS[sc.level];
  $('ssMicBox').innerHTML=sc.answer==='sing'?SB.tunerHTML('ssM','Sing on solfège or any vowel. Any octave counts. Headphones help.'):'';
  show('ss');
  if(sc.answer==='sing')startMic();
  nextMel();
}
let micOK=true;
async function startMic(){
  micOK=true;const st=$('ssMState');
  try{await SB.pitch.start(onPitch);if(st)st.textContent='Listening'}
  catch(e){micOK=false;if(st)st.textContent='Not available';const m=$('ssMMsg');if(m)m.innerHTML=`<div class="note warn">${SB.pitch.micError(e)} Until then, SingBack plays the melody after you sing and you mark it yourself.</div>`}
}
function lbl(){return sc.labels}
function draw(colors){
  const m=SS.mel;
  NOTE.render($('ssStaff'),{fifths:m.fifths,mode:m.mode,beats:m.beats,beatType:m.beatType,staves:[{clef:m.clef,events:m.events.filter(e=>!e.rest)}]},{labels:lbl(),color:colors?(i=>colors[i]):null,width:$('ssStaff').clientWidth-4});
}
function btns(list){$('ssBtns').innerHTML=list.map(([id,l,pri])=>`<button class="${pri?'pri':'btn'}" data-ssb="${id}">${l}</button>`).join('')}
async function nextMel(){
  try{
    SS.n++;SS.attempt=0;SS.phase='study';$('ssFb').hidden=true;
    SS.mel=SS.custom?SS.custom:generate();const m=SS.mel;
    $('ssRound').textContent=`Melody ${SS.n} of ${total()}`;tally();
    $('ssStitle').textContent=`${NOTE.keyName(m.fifths,m.mode)} · ${m.beats}/${m.beatType} · ♩ = ${m.bpm}`;
    draw();big('Study the melody');
    btns([['key','Hear the key'],['go','Start singing ▶',true]]);
    if(sc.cad!==false){await wait(500);await keyChords()}
  }catch(e){}
}
async function keyChords(){
  const m=SS.mel,t=m.tonic,minor=m.mode==='minor';
  const base=m.clef==='bass'?t:t-12;
  const I=minor?[0,3,7]:[0,4,7],IV=minor?[5,8,12]:[5,9,12],V=[-1,2,7];
  [[I,0],[IV,.7],[V,1.4],[I,2.1]].forEach(([c,w])=>c.forEach(x=>toneMidi(base+x,w,.65,.16)));
  const first=m.events.find(e=>!e.rest);
  await wait(3000);toneMidi(first.midi,0,1.3,.28);big('Your first note: '+NOTE.syllable(first.sp[0],m.fifths,m.mode));
  await wait(1500);
}
function click(when,acc){const a=audio(),o=a.createOscillator(),g=a.createGain();o.frequency.value=acc?1760:1320;o.connect(g).connect(SB.bus());const t=a.currentTime+when;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(acc?.22:.14,t+.002);g.gain.exponentialRampToValueAtTime(.0005,t+.07);o.start(t);o.stop(t+.09)}
async function sing(){
  if(SS.phase==='run')return;
  const m=SS.mel,q=60/m.bpm;SS.phase='run';SS.attempt++;$('ssFb').hidden=true;draw();btns([['stop','Stop']]);
  for(let b=0;b<m.beats;b++)click(.15+b*q,b===0);
  const startAt=performance.now()+150+m.beats*q*1000;
  SS.t0=startAt;SS.frames=m.events.map(()=>[]);
  const cnt=async()=>{for(let b=0;b<m.beats;b++){big(String(b+1),'var(--coral)');await wait(q*1000)}};
  try{await wait(150);await cnt()}catch(e){return}
  big('Sing!','var(--teal)');
  const end=m.events.reduce((a,e)=>Math.max(a,e.t+e.d),0)/TPQ*q*1000;
  let last=-1;
  const loop=()=>{if(SS.phase!=='run')return;const el=performance.now()-SS.t0;const beat=el/1000/q*TPQ;
    const i=m.events.findIndex(e=>beat>=e.t&&beat<e.t+e.d);
    if(i!==last){if(last>=0&&!m.events[last].rest)NOTE.mark($('ssStaff'),m.events[last].i,'#15122B');if(i>=0&&!m.events[i].rest)NOTE.mark($('ssStaff'),m.events[i].i,'#D9542F');last=i}
    if(el>=end+150){done();return}SS.raf=requestAnimationFrame(loop)};
  loop();
}
function onPitch(midi,now){
  SB.tunerShow('ssM',midi,SS.mel?(n=>{const sp=NOTE.spellMidi(n,SS.mel.fifths);return NOTE.syllable(sp,SS.mel.fifths,SS.mel.mode)}):null);
  if(SS.phase!=='run'||!SS.frames)return;
  const m=SS.mel,q=60/m.bpm,beat=(now-SS.t0)/1000/q*TPQ;
  const i=m.events.findIndex(e=>beat>=e.t+5&&beat<e.t+e.d-3);
  if(i<0||m.events[i].rest)return;
  const e=m.events[i],ms=(beat-e.t)/TPQ*q*1000;if(ms<90)return;
  SS.frames[i].push(midi);
}
function done(){
  cancelAnimationFrame(SS.raf);SS.phase='judge';
  const m=SS.mel,useMic=sc.answer==='sing'&&micOK;
  if(!useMic){selfCheck();return}
  const res=m.events.map((e,i)=>{if(e.rest)return null;const f=SS.frames[i],n=f.length;if(!n)return {ok:false,sung:null};
    const good=f.filter(x=>x!==null&&SB.pcOf(Math.round(x))===SB.pcOf(e.midi)).length;
    const voiced=f.filter(x=>x!==null).map(x=>Math.round(x)).sort((a,b)=>a-b);
    const med=voiced.length?voiced[Math.floor(voiced.length/2)]:null;
    return {ok:good/n>=.4,sung:med}});
  showResult(res);
}
function selfCheck(){
  const m=SS.mel;big('How did it go?');$('ssFb').textContent='Listen to the melody and compare it with what you sang.';$('ssFb').hidden=false;
  playMel();
  btns([['selfok','✓ I sang it right',true],['selfbad','Some mistakes'],['hear','Hear it again']]);
}
function showResult(res){
  const m=SS.mel,notes=res.filter(Boolean),r=notes.filter(x=>x.ok).length;
  const colors={};m.events.forEach((e,i)=>{if(res[i])colors[e.i]=res[i].ok?'#0F8A72':'#D6333A'});
  m.events.forEach((e,i)=>{if(res[i]&&!res[i].ok&&res[i].sung!==null){const sp=NOTE.spellMidi(res[i].sung,m.fifths);e.under='you: '+NOTE.syllable(sp,m.fifths,m.mode)}else delete e.under});
  const keepLabels=sc.labels;if(sc.labels==='off')sc.labels='solfege';draw(colors);sc.labels=keepLabels;
  m.events.forEach(e=>delete e.under);
  big(r===notes.length?`✓ All ${r} notes right!`:`${r} of ${notes.length} notes right`,r===notes.length?'var(--teal)':'var(--coral)');
  if(SS.attempt===1)record(res.map(x=>x&&x.ok),colors,r,notes.length);
  else{$('ssFb').textContent='Practice try: your first try is the one that counts.';$('ssFb').hidden=false}
  btns([['hear','Hear the melody'],['again','Try again'],['next',SS.n<total()?'Next melody →':'See results',true]]);
}
function record(oks,colors,r,n){SS.res.push({mel:SS.mel,oks,colors,r,n});tally()}
function tally(){const R=SS.res,n=R.reduce((a,x)=>a+x.n,0),r=R.reduce((a,x)=>a+x.r,0);$('ssTally').textContent=n?`${r} of ${n} notes · ${Math.round(r/n*100)}%`:''}
function playMel(){const m=SS.mel,q=60/m.bpm;audio();m.events.forEach(e=>{if(!e.rest)toneMidi(e.midi,e.t/TPQ*q,Math.max(.25,e.d/TPQ*q*.95),.3)});return m.events.reduce((a,e)=>Math.max(a,e.t+e.d),0)/TPQ*q*1000}
function big(t,c){const b=$('ssBig');b.textContent=t;b.style.color=c||'var(--ink)'}
s2.addEventListener('click',e=>{const b=e.target.closest('[data-ssb]');if(!b)return;const k=b.dataset.ssb;audio();
  if(k==='key')keyChords().catch(()=>{});
  else if(k==='go'||k==='again')sing();
  else if(k==='stop'){cancelAnimationFrame(SS.raf);SS.phase='study';SS.attempt=Math.max(0,SS.attempt-1);draw();big('Stopped');btns([['key','Hear the key'],['go','Start singing ▶',true]])}
  else if(k==='hear')playMel();
  else if(k==='next'){if(SS.n<total())nextMel();else finish()}
  else if(k==='selfok'||k==='selfbad'){const m=SS.mel,ok=k==='selfok',notes=m.events.filter(x=>!x.rest);const colors={};notes.forEach(x=>colors[x.i]=ok?'#0F8A72':'#8A85A8');
    if(SS.attempt===1)record(m.events.map(x=>x.rest?null:ok),colors,ok?notes.length:0,notes.length);
    draw(colors);big(ok?'✓ Well done':'Keep practising',ok?'var(--teal)':'var(--coral)');$('ssFb').hidden=true;
    btns([['hear','Hear the melody'],['again','Try again'],['next',SS.n<total()?'Next melody →':'See results',true]])}
});
function finish(){
  SS.on=false;SS.phase='idle';SB.pitch.stop();
  const R=SS.res,n=R.reduce((a,x)=>a+x.n,0),r=R.reduce((a,x)=>a+x.r,0),pct=n?Math.round(r/n*100):0,full=R.filter(x=>x.r===x.n).length;
  const hist=store.get('hist',[]);hist.push({d:SB.ymd(new Date()),mode:'sight',pct,s:full,txt:`${full}/${R.length} melodies · ${pct}%`,sc:'Sight-sing',in:sc.answer==='sing'?'Sing':'Self-check'});store.set('hist',hist.slice(-200));
  $('rMode').textContent=`Sight-singing · ${SS.custom?'your melody':LEVELS[sc.level]}`;
  $('rScore').textContent=`${full}/${R.length}`;$('rTitle').textContent='melodies fully right';$('rBest').textContent=`${r} of ${n} notes right (${pct}%)`;
  $('rStats').innerHTML=[['Notes right',`${r} of ${n}`],['Accuracy',pct+'%'],['Answer',sc.answer==='sing'?'Microphone':'Self-check']].map(([l,v])=>`<div class="card stat"><span class="small">${l}</span><b>${v}</b></div>`).join('');
  $('rListTitle').textContent='Melody by melody';
  $('rList').innerHTML=R.map((x,i)=>`<div class="trow" style="grid-template-columns:auto 1fr auto"><div class="tnum">#${i+1}<small>${x.r}/${x.n} notes</small></div><div class="staffbox" data-sss="${i}"></div><button class="icon" data-ssplay="${i}" aria-label="Play melody ${i+1}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg></button></div>`).join('');
  const drawAll=()=>R.forEach((x,i)=>{const m=x.mel,el=document.querySelector(`[data-sss="${i}"]`);NOTE.render(el,{fifths:m.fifths,mode:m.mode,beats:m.beats,beatType:4,staves:[{clef:m.clef,events:m.events.filter(e=>!e.rest)}]},{labels:'solfege',color:j=>x.colors[j],width:Math.max(260,el.clientWidth||300)})});
  $('rWeakTitle').textContent='Tip';$('rWeak').innerHTML='<div class="small">Before singing, find Do, look for steps and skips, and tap the beat. Raise the level when you get most notes right.</div>';
  SB.finished({mode:'sight',title:'Sight-singing',detail:`${SS.custom?'Melody from a score':LEVELS[sc.level]} · ${sc.answer==='sing'?'microphone':'self-check'}`,score:r,total:n,pct,summary:`${full}/${R.length} melodies · ${pct}% of notes`,
    items:R.map(x=>({q:x.mel.title+': '+x.mel.events.filter(e=>!e.rest).map(e=>NOTE.syllable(e.sp[0],x.mel.fifths,x.mel.mode)).join(' '),a:`${x.r}/${x.n} notes`,ok:x.r===x.n}))});
  show('results');drawAll();
}
$('rList').addEventListener('click',e=>{const b=e.target.closest('[data-ssplay]');if(b){const keep=SS.mel;SS.mel=SS.res[+b.dataset.ssplay].mel;playMel();SS.mel=keep}});
$('ssQuit').onclick=()=>{SS.gen++;SS.on=false;SS.phase='idle';cancelAnimationFrame(SS.raf);SB.pitch.stop();show('home')};
SB.players.ss={play(){if(SS.mel&&SS.phase!=='run')playMel()},stop(){}};
SB.hideHooks.push(()=>{if(SS.on){SS.gen++;SS.on=false;SS.phase='idle';cancelAnimationFrame(SS.raf);show('home')}});
let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(SS.on&&SS.mel&&SS.phase!=='run'&&$('ss').classList.contains('on'))draw()},200)});
SB.routes.sssetup=()=>{renderSetup();show('sssetup')};
SB.mods.sight={again:startGame,settings:()=>{SS.custom?SB.routes.score():(renderSetup(),show('sssetup'))},cfg:sc,start:startGame,
  custom:(mel)=>{SS.custom=mel;startGame()}};
})();
