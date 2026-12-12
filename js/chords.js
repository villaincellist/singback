/* Chords mode: hear, read or sing triads and seventh chords, with or without inversions */
(function(){
const {$,esc,store,show,audio,toneMidi,INSTR,cfg}=SB;
const Q={
 M:{n:'Major',t:[[2,4],[4,7]],feel:'bright and settled: a major 3rd, then a minor 3rd on top'},
 m:{n:'Minor',t:[[2,3],[4,7]],feel:'darker: a minor 3rd, then a major 3rd on top'},
 dim:{n:'Diminished',t:[[2,3],[4,6]],feel:'tense and squeezed: two minor 3rds'},
 aug:{n:'Augmented',t:[[2,4],[4,8]],feel:'dreamy and unresolved: two major 3rds'},
 sus4:{n:'Suspended 4th',t:[[3,5],[4,7]],feel:'open and waiting: the 3rd is replaced by a 4th'},
 '7':{n:'Dominant 7th',t:[[2,4],[4,7],[6,10]],feel:'a major chord with a minor 7th: it wants to move home (V7 → I)'},
 maj7:{n:'Major 7th',t:[[2,4],[4,7],[6,11]],feel:'soft and jazzy: major chord with a major 7th'},
 m7:{n:'Minor 7th',t:[[2,3],[4,7],[6,10]],feel:'mellow: minor chord with a minor 7th'},
 hd7:{n:'Half-diminished 7th',t:[[2,3],[4,6],[6,10]],feel:'diminished chord with a minor 7th (ii in minor)'},
 dim7:{n:'Diminished 7th',t:[[2,3],[4,6],[6,9]],feel:'three minor 3rds stacked: very tense'}
};
const SYM={M:'',m:'m',dim:'°',aug:'+',sus4:'sus4','7':'7',maj7:'maj7',m7:'m7',hd7:'ø7',dim7:'°7'};
const SETS={basic:['Major and minor',['M','m']],triads:['All triads',['M','m','dim','aug']],sev:['7th chords',['7','maj7','m7','hd7','dim7']],all:['Everything',['M','m','dim','aug','sus4','7','maj7','m7','hd7','dim7']]};
const INV=['Root position','1st inversion','2nd inversion','3rd inversion'];
const ROOTS=[[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[6,0],[0,0],[4,0],[3,0],[6,-1],[2,-1],[5,-1],[3,1],[1,-1],[0,1],[4,-1]];
const NAT=NOTE.NAT,LET=NOTE.LET;
let cc=Object.assign({task:'hear',set:'basic',inv:'root',play:'both',clef:'treble',timer:15},store.get('chcfg',{}));
const CH={on:false,gen:0,trial:0,cur:null,res:[],phase:'idle',pickQ:null,pickI:null,raf:0,timerEnd:0,sing:null};

function build(q,inv,clef){
  const lo=clef==='bass'?40:55,hi=clef==='bass'?64:81;
  for(let k=0;k<300;k++){
    const [L,acc]=ROOTS[Math.floor(Math.random()*ROOTS.length)],oct=2+Math.floor(Math.random()*4);
    const rm=12*(oct+1)+NAT[L]+acc;
    const tones=[{L,acc,oct,midi:rm}];let bad=false;
    Q[q].t.forEach(([st,se])=>{const s=oct*7+L+st,L2=s%7,o2=Math.floor(s/7),m=rm+se,a=m-(12*(o2+1)+NAT[L2]);if(Math.abs(a)>1)bad=true;tones.push({L:L2,acc:a,oct:o2,midi:m})});
    if(bad)continue;
    for(let i=0;i<inv;i++){const t=tones[i];tones[i]=Object.assign({},t,{oct:t.oct+1,midi:t.midi+12})}
    const sorted=tones.slice().sort((a,b)=>a.midi-b.midi);
    if(sorted[0].midi<lo||sorted[sorted.length-1].midi>hi)continue;
    return {q,inv,clef,root:{L,acc},tones:sorted};
  }
  return null;
}
const rootName=c=>LET[c.root.L]+(c.root.acc>0?'♯':c.root.acc<0?'♭':'');
const chordName=c=>`${rootName(c)} ${Q[c.q].n.toLowerCase()}`;
const chordSym=c=>rootName(c)+SYM[c.q]+(c.inv?'/'+NOTE.spName(c.tones[0]):'');
function staff(el,c,showIt){
  if(!showIt){el.innerHTML=`<div style="height:120px;display:grid;place-items:center;color:#8A85A8;font:700 28px Inter,sans-serif">?</div>`;return}
  NOTE.render(el,{fifths:0,mode:'major',beats:4,beatType:4,staves:[{clef:c.clef,events:[{t:0,d:192,midis:c.tones.map(t=>t.midi),sp:c.tones.map(t=>({L:t.L,acc:t.acc,oct:t.oct}))}]}],chords:[{t:0,sym:chordSym(c)}]},{width:200,noTime:true,noBars:true,chordColor:showIt==='name'?'#2A4FB8':'transparent'});
}
function play(c,how){
  audio();const m=c.tones.map(t=>t.midi);how=how||cc.play;
  if(how==='block'){m.forEach(x=>toneMidi(x,0,2.2,.2));return 2400}
  if(how==='arp'){m.forEach((x,i)=>toneMidi(x,i*.55,1.6-i*.1,.22));return m.length*550+1300}
  m.forEach((x,i)=>toneMidi(x,i*.5,.9,.22));const d=m.length*.5+.2;m.forEach(x=>toneMidi(x,d,2,.18));return (d+2.2)*1000;
}
const wait=ms=>{const g=CH.gen;return new Promise((r,j)=>setTimeout(()=>g===CH.gen?r():j('stop'),ms))};

/* screens */
const back=`<button class="icon" data-go="home" aria-label="Back to home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
const s1=document.createElement('section');s1.id='chsetup';s1.className='screen';
s1.innerHTML=`<div class="row" style="margin-bottom:18px">${back}<h1 style="font-size:26px">Set up Chords</h1></div>
<div class="set"><div><div class="lbl">Task</div><div class="chips" id="chTask"></div></div>
<div><div class="lbl">Chords</div><div class="chips" id="chSet"></div></div>
<div><div class="lbl">Inversions</div><div class="chips" id="chInv"></div></div>
<div><div class="lbl">How the chord is played</div><div class="chips" id="chPlay"></div></div>
<div class="opts"><label class="opt"><span>Clef</span><select id="chClef"><option value="treble">Treble (G) clef</option><option value="bass">Bass (F) clef</option><option value="both">Both, mixed</option></select></label>
<label class="opt"><span>Instrument</span><select id="chInst"></select></label>
<label class="opt"><span>Time to answer</span><select id="chTimer"><option value="0">No timer</option><option value="10">10 s</option><option value="15">15 s</option><option value="25">25 s</option></select></label></div>
<button class="pri" id="chStart">Start</button></div>`;
const s2=document.createElement('section');s2.id='ch';s2.className='screen';
s2.innerHTML=`<div class="row sp" style="margin-bottom:14px"><button class="icon" id="chQuit" aria-label="Stop and go home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div style="text-align:center"><h1 style="font-size:18px">Chords</h1><div class="small" id="chSub"></div></div><button class="icon" id="chReplay" aria-label="Play again"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/></svg></button></div>
<div class="game"><div class="status"><div class="small" id="chRound"></div><div class="big" id="chBig" aria-live="assertive" style="font-size:clamp(22px,4vw,32px)">Get ready</div>
<div class="staffbox"><div class="stitle" id="chStitle"></div><div id="chStaff" style="display:flex;justify-content:center"></div></div>
<div class="bar" aria-hidden="true"><i id="chTimer"></i></div><div class="row sp" style="width:100%"><span class="small" id="chTally"></span></div><div class="note" id="chFb" aria-live="polite" hidden></div></div>
<div id="chPad"></div></div>`;
const wrap=document.querySelector('.wrap');wrap.appendChild(s1);wrap.appendChild(s2);
const chips=(el,opts,key)=>{$(el).innerHTML=opts.map(([v,l])=>`<button class="chip" aria-pressed="${String(cc[key])===v}" data-chk="${key}" data-v="${v}">${l}</button>`).join('')};
function renderSetup(){
  chips('chTask',[['hear','Hear it: name the chord'],['read','Read it: name the written chord'],['sing','Sing it: sing the chord notes']],'task');
  chips('chSet',Object.entries(SETS).map(([k,v])=>[k,v[0]]),'set');
  chips('chInv',[['root','Root position only'],['inv','Include inversions'],['name','Inversions, and name them']],'inv');
  chips('chPlay',[['both','Broken, then together'],['block','Together'],['arp','Broken (low to high)']],'play');
  $('chClef').value=cc.clef;$('chTimer').value=String(cc.timer);
  $('chInst').innerHTML=INSTR.map(([v,l])=>`<option value="${v}" ${v===(cfg.inst||'piano')?'selected':''}>${l}</option>`).join('');
}
s1.addEventListener('click',e=>{const c=e.target.closest('[data-chk]');if(!c)return;cc[c.dataset.chk]=c.dataset.v;renderSetup()});
$('chInst').addEventListener('change',()=>{cfg.inst=$('chInst').value;store.set('cfg',cfg);audio();toneMidi(60,0,1);toneMidi(64,0,1);toneMidi(67,0,1)});
$('chStart').onclick=()=>{cc.clef=$('chClef').value;cc.timer=+$('chTimer').value;cfg.inst=$('chInst').value;store.set('cfg',cfg);startGame()};

function startGame(){
  store.set('chcfg',cc);audio();SB.stopAll();SB.setLastMode('chords');
  Object.assign(CH,{on:true,gen:CH.gen+1,trial:0,cur:null,res:[],phase:'intro'});
  $('chSub').textContent=`${{hear:'Hear it',read:'Read it',sing:'Sing it'}[cc.task]} · ${SETS[cc.set][0]}`;
  $('chReplay').hidden=cc.task==='read';
  renderPad();show('ch');tally();
  if(cc.task==='sing')startMic();
  next();
}
function pickQ(){const pool=SETS[cc.set][1],st=store.get('chstats',{});const w=pool.map(q=>{const r=st[q];return r&&r[0]?1+2*(1-r[1]/r[0]):1.4});let x=Math.random()*w.reduce((a,b)=>a+b,0);for(let i=0;i<pool.length;i++){x-=w[i];if(x<=0)return pool[i]}return pool[0]}
async function next(){
  try{
    CH.trial++;CH.phase='listen';CH.pickQ=null;CH.pickI=null;stopT();$('chFb').hidden=true;
    const q=pickQ(),n=Q[q].t.length+1,inv=cc.inv==='root'?0:Math.floor(Math.random()*n);
    const clef=cc.clef==='both'?(Math.random()<.5?'treble':'bass'):cc.clef;
    CH.cur=build(q,inv,clef)||build('M',0,clef);
    const c=CH.cur;
    $('chRound').textContent=`Chord ${CH.trial} of ${SB.getTrials()} · ${clef} clef`;$('chStitle').textContent='';
    s2.querySelectorAll('.ivb').forEach(b=>b.classList.remove('ok','bad','sel'));
    if(cc.task==='read'){staff($('chStaff'),c,true);big('What chord is this?')}
    else if(cc.task==='sing'){staff($('chStaff'),c,'name');big(`Sing ${chordName(c)}${c.inv?' ('+INV[c.inv].toLowerCase()+')':''}`);$('chStitle').textContent='Start on the lowest note';
      CH.sing={i:0,cand:null,since:0,hits:[]};singDots();await wait(400);toneMidi(c.tones[0].midi,0,1.4,.26);await wait(1600)}
    else{staff($('chStaff'),c,false);big('Listen…');await wait(400);const ms=play(c);await wait(ms);big(cc.inv==='name'?'Which chord and inversion?':'Which chord?')}
    CH.phase='turn';if(cc.task==='sing')big('Sing the notes from the bottom up');
    timer();
  }catch(e){}
}
function big(t,c){const b=$('chBig');b.textContent=t;b.style.color=c||'var(--ink)'}
function timer(){stopT();const T=cc.task==='sing'?Math.max(cc.timer,20):cc.timer;if(!T){$('chTimer').style.width='0';return}
  CH.timerEnd=performance.now()+T*1000;const tick=()=>{const left=CH.timerEnd-performance.now();$('chTimer').style.width=Math.max(0,left/(T*10))+'%';if(left<=0){answer(null,null,true);return}CH.raf=requestAnimationFrame(tick)};tick()}
function stopT(){cancelAnimationFrame(CH.raf)}
function renderPad(){
  if(cc.task==='sing'){$('chPad').innerHTML=SB.tunerHTML('chM','Sing each note on any vowel and hold it for half a second. Any octave counts.')+`<div class="row" style="flex-wrap:wrap;margin-top:10px;gap:8px"><button class="btn" id="chHear">Hear the chord</button><button class="btn" id="chLow">Hear the lowest note</button><button class="btn" id="chSkip">Skip</button></div><div class="dots" id="chDots" style="margin-top:10px"></div>`;
    $('chHear').onclick=()=>CH.cur&&play(CH.cur);$('chLow').onclick=()=>CH.cur&&toneMidi(CH.cur.tones[0].midi,0,1.2);$('chSkip').onclick=()=>answer(null,null,true);return}
  const qs=SETS[cc.set][1];
  let h=`<div class="ivgrid"><div class="ivbtns">${qs.map(q=>`<button class="ivb" data-chq="${q}" style="min-width:96px"><b>${esc(SYM[q]||'M')}</b><small>${esc(Q[q].n)}</small></button>`).join('')}</div>`;
  if(cc.inv==='name'){const mx=qs.some(q=>Q[q].t.length===3)?4:3;h+=`<div class="lbl" style="margin-top:12px">Inversion (lowest note)</div><div class="ivbtns">${INV.slice(0,mx).map((l,i)=>`<button class="ivb" data-chi="${i}" style="min-width:96px"><b>${['Root','1st','2nd','3rd'][i]}</b><small>${['root at bottom','3rd at bottom','5th at bottom','7th at bottom'][i]}</small></button>`).join('')}</div>`}
  $('chPad').innerHTML=h+'</div>';
}
s2.addEventListener('click',e=>{
  const q=e.target.closest('[data-chq]'),i=e.target.closest('[data-chi]');
  if(CH.phase!=='turn'||(!q&&!i))return;
  if(q){CH.pickQ=q.dataset.chq;s2.querySelectorAll('[data-chq]').forEach(b=>b.classList.toggle('sel',b===q))}
  if(i){CH.pickI=+i.dataset.chi;s2.querySelectorAll('[data-chi]').forEach(b=>b.classList.toggle('sel',b===i))}
  if(CH.pickQ&&(cc.inv!=='name'||CH.pickI!==null))answer(CH.pickQ,CH.pickI);
});
function answer(q,inv,timeout){
  if(!CH.on||CH.phase!=='turn')return;stopT();CH.phase='fb';
  const c=CH.cur;let ok,qOk=null,iOk=null;
  if(cc.task==='sing'){ok=c.tones.every((t,k)=>CH.sing.hits[k])}
  else{qOk=q===c.q;iOk=cc.inv!=='name'||inv===c.inv;ok=!!(qOk&&iOk)}
  CH.res.push({c,q,inv,ok,qOk,iOk,sungN:cc.task==='sing'?CH.sing.hits.filter(Boolean).length:null});
  const st=store.get('chstats',{}),r=st[c.q]||[0,0];r[0]++;if(ok)r[1]++;st[c.q]=r;store.set('chstats',st);
  staff($('chStaff'),c,'name');
  $('chStitle').textContent=`${chordSym(c)} · ${c.tones.map(t=>NOTE.spName(t)).join(' ')}${c.inv?' · '+INV[c.inv]:''}`;
  big((ok?'✓ ':'✕ ')+Q[c.q].n+(cc.inv==='name'||cc.task!=='hear'?(c.inv?' · '+INV[c.inv].toLowerCase():' · root position'):''),ok?'var(--teal)':'var(--coral)');
  let fb='';
  if(cc.task==='sing'){const h=CH.sing.hits.filter(Boolean).length;fb=ok?'All notes sung in order.':`You sang ${h} of ${c.tones.length} notes right.`}
  else if(q===null)fb='Time ran out.';
  else if(!qOk)fb=`You chose ${Q[q].n.toLowerCase()}. It was ${chordName(c)}.`;
  else if(!iOk)fb=`Right chord. The lowest note is the ${['root','3rd','5th','7th'][c.inv]}, so it is in ${INV[c.inv].toLowerCase()}${inv!==null?`, not ${INV[inv].toLowerCase()}`:''}.`;
  else fb=`Right: ${chordName(c)}.`;
  $('chFb').innerHTML=esc(fb)+`<div style="margin-top:6px;color:var(--ink)">🎵 ${esc(Q[c.q].n)}: ${esc(Q[c.q].feel)}.</div>`;$('chFb').hidden=false;
  s2.querySelectorAll('[data-chq]').forEach(b=>{b.classList.remove('sel');if(b.dataset.chq===c.q)b.classList.add('ok');else if(b.dataset.chq===q)b.classList.add('bad')});
  s2.querySelectorAll('[data-chi]').forEach(b=>{b.classList.remove('sel');if(+b.dataset.chi===c.inv)b.classList.add('ok');else if(inv!==null&&+b.dataset.chi===inv)b.classList.add('bad')});
  tally();
  const ms=cc.task==='hear'&&ok?0:play(c,'both');
  wait(Math.max(2800,ms+700)).then(()=>CH.trial<SB.getTrials()?next():finish()).catch(()=>{});
}
function tally(){const n=CH.res.length,r=CH.res.filter(x=>x.ok).length;$('chTally').textContent=n?`${r} of ${n} right · ${Math.round(r/n*100)}%`:`${SB.getTrials()} chords · mistakes don't stop you`}
function singDots(){const c=CH.cur;if(!$('chDots')||!c)return;$('chDots').innerHTML=c.tones.map((t,i)=>`<span class="dot" style="width:auto;padding:0 8px;border-radius:12px;${i<CH.sing.i?(CH.sing.hits[i]?'background:var(--teal);border-color:var(--teal);color:#15122B':'border-color:var(--coral);color:var(--coral)'):''}">${esc(NOTE.spName(t))}</span>`).join('')}
async function startMic(){
  const st=$('chMState');
  try{await SB.pitch.start((midi,now)=>{
      SB.tunerShow('chM',midi);
      if(!CH.on||CH.phase!=='turn'||cc.task!=='sing'||now<SB.playingUntil())return;
      const c=CH.cur,S_=CH.sing;if(midi===null){S_.cand=null;return}
      const p=SB.pcOf(Math.round(midi));
      if(S_.cand!==p){S_.cand=p;S_.since=now;return}
      if(now-S_.since>380){ /* the expected note, or one of the next two: then the skipped ones count as missed */
        for(let k=S_.i;k<Math.min(c.tones.length,S_.i+3);k++)if(p===SB.pcOf(c.tones[k].midi)){while(S_.i<k){S_.hits[S_.i]=false;S_.i++}S_.hits[S_.i]=true;S_.i++;S_.cand=null;singDots();if(S_.i>=c.tones.length)answer(null,null,false);break}}
    });if(st)st.textContent='Listening'}
  catch(e){if(st)st.textContent='Not available';const m=$('chMMsg');if(m)m.innerHTML=`<div class="note warn">${SB.pitch.micError(e)}</div>`}
}
function finish(){
  CH.on=false;stopT();SB.pitch.stop();
  const R=CH.res,n=R.length,r=R.filter(x=>x.ok).length,pct=n?Math.round(r/n*100):0;
  const hist=store.get('hist',[]);hist.push({d:SB.ymd(new Date()),mode:'chords',pct,s:r,txt:`${r}/${n} chords · ${pct}%`,sc:'Chords',in:{hear:'Hear',read:'Read',sing:'Sing'}[cc.task]});store.set('hist',hist.slice(-200));
  const bk='bestCH:'+cc.task,prev=store.get(bk,0);if(pct>prev)store.set(bk,pct);
  $('rMode').textContent=`Chords · ${{hear:'Hear it',read:'Read it',sing:'Sing it'}[cc.task]} · ${SETS[cc.set][0]}`;
  $('rScore').textContent=`${r}/${n}`;$('rTitle').textContent='chords right';
  $('rBest').textContent=pct>prev&&prev>0?`New best! (was ${prev}%)`:`Best for this task ${Math.max(prev,pct)}%`;
  const by={};R.forEach(e=>{const k=e.c.q;by[k]=by[k]||[0,0];by[k][0]++;if(e.ok)by[k][1]++});
  $('rStats').innerHTML=[['Accuracy',pct+'%'],...Object.entries(by).map(([k,v])=>[Q[k].n,`${v[1]} of ${v[0]}`])].map(([l,v])=>`<div class="card stat"><span class="small">${esc(l)}</span><b>${esc(v)}</b></div>`).join('');
  $('rListTitle').textContent='Chord by chord';
  $('rList').innerHTML=R.map((e,i)=>{const what=cc.task==='sing'?`${e.sungN} of ${e.c.tones.length} notes`:e.q===null?'no answer':e.ok?'right':`you: ${Q[e.q].n.toLowerCase()}${cc.inv==='name'&&e.inv!==null?', '+['root','1st','2nd','3rd'][e.inv]:''}`;
    return `<div class="trow"><div class="tnum">#${i+1}<small>${esc(chordSym(e.c))} · ${esc(what)}</small></div><div class="staffbox" data-chs="${i}" style="display:flex;justify-content:center"></div><button class="icon" data-chplay="${i}" aria-label="Play chord ${i+1}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg></button></div>`}).join('');
  R.forEach((e,i)=>staff(document.querySelector(`[data-chs="${i}"]`),e.c,'name'));
  const st=store.get('chstats',{}),rows=Object.entries(st).map(([k,x])=>[k,Math.round(x[1]/x[0]*100),x[0]]).sort((a,b)=>a[1]-b[1]).slice(0,6);
  $('rWeakTitle').textContent='Chords you find hardest (all sessions)';
  $('rWeak').innerHTML=rows.map(([k,p,c])=>`<div class="wrow" style="grid-template-columns:150px 1fr 44px"><span>${esc(Q[k]?Q[k].n:k)} <span class="small">(${c})</span></span><div class="bar"><i style="width:${p}%;background:${p<60?'var(--coral)':p<85?'#FFD166':'var(--teal)'}"></i></div><span style="text-align:right">${p}%</span></div>`).join('');
  SB.finished({mode:'chords',title:'Chords',detail:`${{hear:'Hear it',read:'Read it',sing:'Sing it'}[cc.task]} · ${SETS[cc.set][0]} · ${{root:'root position',inv:'with inversions',name:'name inversions'}[cc.inv]}`,score:r,total:n,pct,summary:`${r}/${n} chords · ${pct}%`,
    items:R.map(e=>({q:chordSym(e.c)+(e.c.inv?' ('+INV[e.c.inv]+')':''),a:cc.task==='sing'?`${e.sungN}/${e.c.tones.length} notes`:e.q===null?'–':Q[e.q].n+(cc.inv==='name'&&e.inv!==null?' · '+INV[e.inv]:''),ok:e.ok}))});
  show('results');
}
$('rList').addEventListener('click',e=>{const b=e.target.closest('[data-chplay]');if(b)play(CH.res[+b.dataset.chplay].c,'both')});
$('chReplay').onclick=()=>{if(CH.cur&&CH.on&&CH.phase!=='listen')play(CH.cur)};
SB.players.ch={
  play(){if(CH.cur&&CH.on&&(CH.phase!=='listen'||cc.task==='sing'))play(CH.cur)},
  stop(){if(CH.on&&CH.phase==='listen'){CH.gen++;CH.phase='turn';big(cc.task==='sing'?'Sing the notes from the bottom up':cc.inv==='name'?'Which chord and inversion?':'Which chord?');timer()}}
};
$('chQuit').onclick=()=>{CH.gen++;CH.on=false;stopT();SB.pitch.stop();show('home')};
SB.hideHooks.push(()=>{if(CH.on){CH.gen++;CH.on=false;stopT();show('home')}});
const st=document.createElement('style');st.textContent='.ivb.sel{outline:3px solid var(--coral);outline-offset:-3px}';document.head.appendChild(st);
SB.routes.chsetup=()=>{renderSetup();show('chsetup')};
SB.mods.chords={again:startGame,settings:()=>{renderSetup();show('chsetup')},cfg:cc,start:startGame};
})();
