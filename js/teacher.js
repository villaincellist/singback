/* Teacher mode without a server: an 8-character class code carries the class and the assignment settings.
   Students send their result back as a link; opening it on the teacher's device files it under the class. */
(function(){
const {$,esc,store,show}=SB;
const A32='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/* ---- bit packing ---- */
const SPEC={
 0:[['scale',3,['major','minorLa','minorDo','penta','chrom']],['len',3,['grow','3','4','5','6']],['key',4,null],['style',1,['trials','sudden']],['input',2,['any','Ladder','Piano','Sing']]],
 1:[['task',2,['hear','read','sing']],['type',2,['up','down','harm','mix']],['preset',2,['core','all','wide','every']],['clef',2,['treble','bass','both']],['timer',2,['0','8','12','16']],['songs',1,['1','0']]],
 2:[['task',2,['hear','read','sing']],['set',2,['basic','triads','sev','all']],['inv',2,['root','inv','name']],['play',2,['both','block','arp']],['clef',2,['treble','bass','both']],['timer',2,['0','10','15','25']]],
 3:[['level',2,['1','2','3','4']],['key',4,['auto','C','G','F','D','Bb','A','Eb','Am','Dm','Em']],['clef',1,['treble','bass']],['time',1,['4','3']],['bars',1,['4','2']],['tempo',2,['72','56','92']],['labels',2,['off','solfege','letters']],['answer',1,['sing','self']]]
};
const TRIALS={0:[10,5,15,20],1:[10,5,15,20],2:[10,5,15,20],3:[5,10,3,8]};
const MODES=['Echo Chain','Intervals','Chords','Sight-singing'];
const MODEKEY=['echo','intervals','chords','sight'];
const h8=n=>{let h=0x9E;for(let i=0;i<32;i+=8){h=((h^((n>>>i)&255))*31+7)&255}return h};
function encode(classId,mode,trialsIdx,params){
  let bits='01'+classId.toString(2).padStart(12,'0')+mode.toString(2).padStart(2,'0')+trialsIdx.toString(2).padStart(2,'0');
  let p='';SPEC[mode].forEach(([k,n,vals])=>{const v=vals?Math.max(0,vals.indexOf(String(params[k]))):+params[k];p+=v.toString(2).padStart(n,'0')});
  bits+=p.padEnd(14,'0');
  const v32=parseInt(bits.slice(0,32),2)>>>0;bits+=h8(v32).toString(2).padStart(8,'0');
  let s='';for(let i=0;i<40;i+=5)s+=A32[parseInt(bits.slice(i,i+5),2)];return s;
}
function clean(c){return String(c||'').toUpperCase().replace(/[^0-9A-Z]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1').replace(/U/g,'V')}
function decode(code){
  const c=clean(code);if(c.length!==8)return null;
  let bits='';for(const ch of c){const v=A32.indexOf(ch);if(v<0)return null;bits+=v.toString(2).padStart(5,'0')}
  const v32=parseInt(bits.slice(0,32),2)>>>0;if(h8(v32)!==parseInt(bits.slice(32),2))return null;
  if(bits.slice(0,2)!=='01')return null;
  const classId=parseInt(bits.slice(2,14),2),mode=parseInt(bits.slice(14,16),2),ti=parseInt(bits.slice(16,18),2);
  let pos=18;const params={};SPEC[mode].forEach(([k,n,vals])=>{const v=parseInt(bits.slice(pos,pos+n),2);pos+=n;params[k]=vals?(vals[v]!==undefined?vals[v]:vals[0]):v});
  if(mode===0&&params.key>11)params.key=0;
  return {code:c,classId,mode,trials:TRIALS[mode][ti],ti,params};
}
const pretty=c=>c.slice(0,4)+'-'+c.slice(4);
function label(a){const p=a.params;
  if(a.mode===0)return `Echo Chain · ${SB.SCALES[p.scale].label} · ${SB.KEYS[p.key]} · ${p.len==='grow'?'growing 1 to 10 notes':p.len+' notes'}${p.style==='sudden'?' · sudden death':''}${p.input!=='any'?' · answer: '+p.input:''} · ${a.trials} trials`;
  if(a.mode===1)return `Intervals · ${{hear:'Hear it',read:'Read it',sing:'Sing it'}[p.task]} · ${{up:'melodic ↑',down:'melodic ↓',harm:'harmonic',mix:'mixed'}[p.type]} · ${SB.IVPRE[p.preset][0]} · ${p.clef} clef · ${a.trials} intervals`;
  if(a.mode===2)return `Chords · ${{hear:'Hear it',read:'Read it',sing:'Sing it'}[p.task]} · ${{basic:'major and minor',triads:'all triads',sev:'7th chords',all:'all chords'}[p.set]} · ${{root:'root position',inv:'with inversions',name:'name the inversions'}[p.inv]} · ${a.trials} chords`;
  return `Sight-singing · level ${p.level} · ${p.key==='auto'?'mixed keys':p.key.replace('b','♭').replace('m',' minor')} · ${p.time}/4 · ${p.bars} bars · ${p.answer==='sing'?'microphone':'self-check'} · ${a.trials} melodies`;
}
/* ---- result links ---- */
const b64e=s=>btoa(unescape(encodeURIComponent(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const b64d=s=>decodeURIComponent(escape(atob(s.replace(/-/g,'+').replace(/_/g,'/'))));
const fnv=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h.toString(36)};
function resultLink(rec){
  const o={v:1,c:rec.cls,n:rec.student,m:rec.mode,s:rec.score,t:rec.total,p:rec.pct,d:rec.ts,u:rec.summary,i:(rec.items||[]).slice(0,25).map(x=>[String(x.q).slice(0,40),String(x.a).slice(0,24),x.ok?1:0])};
  const body=JSON.stringify(o);const tok=b64e(body)+'.'+fnv(body+'|'+rec.cls);
  return location.origin+location.pathname+'#r='+tok;
}
function readResult(tok){try{const [b,h]=tok.split('.');const body=b64d(b);const o=JSON.parse(body);if(!o||o.v!==1)return null;o.verified=fnv(body+'|'+o.c)===h;return o}catch(e){return null}}

/* ---- teacher data ---- */
const classes=()=>store.get('classes',[]);
const saveClasses=c=>store.set('classes',c);
function addResult(o){
  const a=decode(o.c);if(!a)return {err:'bad code'};
  const C=classes();const cl=C.find(x=>x.id===a.classId);
  if(!cl){const u=store.get('tunsorted',[]);if(!u.some(r=>r.d===o.d&&r.n===o.n))u.push(o);store.set('tunsorted',u);return {err:'noclass',code:a.code}}
  cl.results=cl.results||[];if(cl.results.some(r=>r.d===o.d&&r.n===o.n&&r.c===o.c))return {dup:true,cl};
  cl.results.push(o);if(!cl.assignments.some(x=>x.code===a.code))cl.assignments.push({code:a.code,label:label(a),created:Date.now()});
  saveClasses(C);return {ok:true,cl};
}

/* ---- student side ---- */
let current=store.get('student',null),running=false;
SB.assign={active:mode=>running&&current&&(MODEKEY[current.mode]===mode||(mode==='echo-sudden'&&current.mode===0)),current:()=>current};
SB.leave=id=>{if(running&&['home','setup','ivsetup','chsetup','sssetup','classjoin'].includes(id)){running=false;SB.setTrials(10)}};
function launch(a){
  const p=a.params;SB.setTrials(a.trials);running=true;
  if(a.mode===0){Object.assign(SB.cfg,{scale:p.scale,len:p.len,key:+p.key,style:p.style});if(p.input!=='any')SB.cfg.input=p.input;SB.start()}
  else if(a.mode===1){Object.assign(SB.ivc,{task:p.task,type:p.type,preset:p.preset,sel:SB.IVPRE[p.preset][1].slice(),clef:p.clef,timer:+p.timer,songs:p.songs==='1'});SB.ivStart()}
  else if(a.mode===2){Object.assign(SB.mods.chords.cfg,{task:p.task,set:p.set,inv:p.inv,play:p.play,clef:p.clef,timer:+p.timer});SB.mods.chords.start()}
  else{Object.assign(SB.mods.sight.cfg,{level:p.level,key:p.key,clef:p.clef,time:p.time,bars:p.bars,tempo:p.tempo,labels:p.labels,answer:p.answer,count:String(a.trials)});SB.mods.sight.start()}
}
SB.teacherCard=rec=>{
  if(!rec.cls)return '';
  const link=resultLink(rec);
  return `<div class="card" style="display:grid;gap:10px;border:2px solid var(--teal)"><b>Send your result to your teacher</b><div class="small">${esc(rec.student)} · class code ${esc(pretty(rec.cls))} · ${esc(rec.summary||'')}</div><div class="xbtns"><button class="pri" data-tshare="${esc(link)}">Send to teacher</button><button class="btn" data-tcopy="${esc(link)}">Copy the link</button></div><div class="small">Send it the way your teacher asked (Messages, email, your class app). Your teacher opens the link to save your result.</div></div>`;
};
document.addEventListener('click',e=>{
  const s=e.target.closest('[data-tshare]'),c=e.target.closest('[data-tcopy]');
  if(s){const link=s.dataset.tshare,r=SB.lastRec;const text=`SingBack result: ${r.student}, ${r.summary} (class ${pretty(r.cls)}). Open to save it: ${link}`;
    if(navigator.share)navigator.share({title:'SingBack result',text}).catch(()=>{});else copy(text)}
  if(c)copy(c.dataset.tcopy);
});
function copy(t){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>SB.toast('Copied')).catch(()=>{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');SB.toast('Copied')}catch(e){}ta.remove()})}

/* ---- screens ---- */
const back=(to)=>`<button class="icon" data-go="${to||'home'}" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
const wrap=document.querySelector('.wrap');
const sj=document.createElement('section');sj.id='classjoin';sj.className='screen';
sj.innerHTML=`<div class="row" style="margin-bottom:18px">${back()}<h1 style="font-size:26px">Join a class</h1></div>
<div class="set"><label><div class="lbl">Class code from your teacher</div><input class="field" id="jCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. K7Q4-M2XB" style="font:700 22px 'Space Grotesk',sans-serif;letter-spacing:2px"></label>
<label><div class="lbl">Your name (as your teacher knows you)</div><input class="field" id="jName" autocomplete="name" maxlength="40"></label>
<div id="jInfo"></div><button class="pri" id="jStart">Start the assignment</button>
<div class="small">Your result is saved on this device. At the end you'll get a button to send it to your teacher.</div></div>`;
const stc=document.createElement('section');stc.id='teacher';stc.className='screen';
stc.innerHTML=`<div class="row" style="margin-bottom:12px">${back()}<h1 style="font-size:26px">Teacher</h1></div>
<div style="display:grid;gap:14px;max-width:860px">
<div class="note">No accounts and no server. Your classes and your students' results are kept on this device only. Students join with a class code, and send their result back to you as a link (by message, email or your school app). Open that link here, or paste many at once below.</div>
<div class="card" style="display:grid;gap:10px"><b>New class</b><div class="row" style="flex-wrap:wrap"><input class="field" id="tNew" placeholder="Class name, e.g. 6B Choir" maxlength="40" style="flex:1 1 200px"><button class="btn" id="tNewBtn">Create class</button></div></div>
<div id="tClasses" style="display:grid;gap:10px"></div>
<div class="card" style="display:grid;gap:10px"><b>Add results</b><textarea class="field" id="tPaste" placeholder="Paste one or more result links from your students here"></textarea><button class="btn" id="tPasteBtn">Add these results</button><div class="small" id="tPasteMsg"></div></div>
</div>`;
const scl=document.createElement('section');scl.id='tclass';scl.className='screen';
scl.innerHTML=`<div class="row" style="margin-bottom:12px">${back('teacher')}<div><div class="small">Class</div><h1 style="font-size:24px" id="tcName"></h1></div></div>
<div style="display:grid;gap:14px;max-width:900px">
<div class="card" style="display:grid;gap:12px"><b>New assignment</b>
<div><div class="lbl">Activity</div><div class="chips" id="taMode"></div></div><div id="taOpts" style="display:grid;gap:12px"></div>
<button class="pri" id="taMake">Make the class code</button><div id="taOut"></div></div>
<div id="tcAssign" style="display:grid;gap:12px"></div>
<div class="card" style="display:grid;gap:10px"><b>Export this class</b><div class="xbtns"><button class="btn" id="tcPdf">Save as PDF / print</button><button class="btn" id="tcCsv">Spreadsheet (CSV)</button></div></div>
<button class="btn" id="tcDel" style="justify-self:start;color:var(--coral)">Delete this class from this device</button>
</div>`;
wrap.appendChild(sj);wrap.appendChild(stc);wrap.appendChild(scl);

/* join */
function joinInfo(){const a=decode($('jCode').value);$('jInfo').innerHTML=a?`<div class="card" style="border:1px solid var(--teal)"><div class="small">Assignment</div><b>${esc(label(a))}</b></div>`:clean($('jCode').value).length>=8?'<div class="note warn">That code doesn\'t look right. Check it with your teacher (letters and numbers, 8 in all).</div>':'';return a}
$('jCode').addEventListener('input',joinInfo);
$('jStart').onclick=()=>{const a=joinInfo(),n=$('jName').value.trim();if(!a){$('jCode').focus();return}if(!n){$('jName').focus();SB.toast('Please type your name');return}
  current={code:a.code,student:n,label:label(a),mode:a.mode};store.set('student',current);renderJoinSub();launch(a)};
function renderJoinSub(){const el=$('joinSub');if(el)el.textContent=current?`${current.student} · ${pretty(current.code)} · tap to continue`:'Type the code from your teacher'}
SB.routes.classjoin=()=>{if(current){$('jCode').value=pretty(current.code);$('jName').value=current.student}joinInfo();show('classjoin')};

/* teacher home */
function renderTeacher(){
  const C=classes(),u=store.get('tunsorted',[]);
  $('tClasses').innerHTML=C.length?C.map(c=>{const n=(c.results||[]).length,st=new Set((c.results||[]).map(r=>r.n.toLowerCase())).size;return `<button class="mode" data-tcl="${c.id}" style="text-align:left"><b>${esc(c.name)}</b><span class="small">${c.assignments.length} assignment${c.assignments.length===1?'':'s'} · ${n} result${n===1?'':'s'} from ${st} student${st===1?'':'s'}</span></button>`}).join(''):'<div class="small">No classes yet. Create one above.</div>';
  if(u.length)$('tClasses').innerHTML+=`<div class="note warn">${u.length} result${u.length>1?'s':''} for class codes that aren't on this device yet (${[...new Set(u.map(x=>pretty(x.c)))].map(esc).join(', ')}). Create the class on this device by making the same assignment, or open SingBack on the device where you made the class.</div>`;
}
$('tNewBtn').onclick=()=>{const n=$('tNew').value.trim();if(!n){$('tNew').focus();return}const C=classes();let id;do{id=Math.floor(Math.random()*4096)}while(C.some(c=>c.id===id));C.push({id,name:n,created:Date.now(),assignments:[],results:[]});saveClasses(C);$('tNew').value='';openClass(id)};
stc.addEventListener('click',e=>{const b=e.target.closest('[data-tcl]');if(b)openClass(+b.dataset.tcl)});
$('tPasteBtn').onclick=()=>{const t=$('tPaste').value;const toks=[...t.matchAll(/#r=([A-Za-z0-9_\-]+\.[a-z0-9]+)/g)].map(m=>m[1]);let ok=0,dup=0,bad=0,nocls=0;
  toks.forEach(k=>{const o=readResult(k);if(!o){bad++;return}const r=addResult(o);if(r.ok)ok++;else if(r.dup)dup++;else if(r.err==='noclass')nocls++;else bad++});
  $('tPasteMsg').textContent=toks.length?`Added ${ok}. ${dup?dup+' already saved. ':''}${nocls?nocls+' for a class not on this device. ':''}${bad?bad+' could not be read.':''}`:'No result links found in the text.';
  if(ok)$('tPaste').value='';renderTeacher()};
SB.routes.teacher=()=>{renderTeacher();show('teacher')};

/* class view */
let curClass=null,ta={mode:1,trials:0,params:{}};
const DEF={0:{scale:'major',len:'grow',key:0,style:'trials',input:'any'},1:{task:'hear',type:'up',preset:'core',clef:'treble',timer:'12',songs:'1'},2:{task:'hear',set:'basic',inv:'root',play:'both',clef:'treble',timer:'15'},3:{level:'1',key:'auto',clef:'treble',time:'4',bars:'4',tempo:'72',labels:'off',answer:'sing'}};
const OPTL={scale:['Scale',{major:'Major',minorLa:'Minor (La)',minorDo:'Minor (Do)',penta:'Pentatonic',chrom:'Chromatic'}],len:['Notes per trial',{grow:'Growing 1–10','3':'3','4':'4','5':'5','6':'6'}],style:['Style',{trials:'Keep going after mistakes',sudden:'Sudden death'}],input:['Answer with',{any:'Student chooses',Ladder:'Ladder',Piano:'Piano',Sing:'Sing'}],
  task:['Task',{hear:'Hear it',read:'Read it',sing:'Sing it'}],type:['Direction',{up:'Melodic ↑',down:'Melodic ↓',harm:'Harmonic',mix:'Mixed'}],preset:['Intervals',{core:'Core m2–P8',all:'All qualities',wide:'Up to 10ths',every:'Everything'}],clef:['Clef',{treble:'Treble',bass:'Bass',both:'Both'}],
  timer:['Answer time (s)',null],songs:['Song hints',{'1':'On','0':'Off'}],set:['Chords',{basic:'Major and minor',triads:'All triads',sev:'7th chords',all:'Everything'}],inv:['Inversions',{root:'Root only',inv:'Include',name:'Name them'}],play:['Played',{both:'Broken then together',block:'Together',arp:'Broken'}],
  level:['Level',{'1':'1','2':'2','3':'3','4':'4'}],time:['Time',{'4':'4/4','3':'3/4'}],bars:['Bars',{'4':'4','2':'2'}],tempo:['Speed',{'56':'Slow','72':'Medium','92':'Faster'}],labels:['Note names',{off:'None',solfege:'Solfège',letters:'Letters'}],answer:['Answer',{sing:'Microphone',self:'Self-check'}]};
function renderForm(){
  $('taMode').innerHTML=MODES.map((m,i)=>`<button class="chip" aria-pressed="${ta.mode===i}" data-tam="${i}">${m}</button>`).join('');
  const sp=SPEC[ta.mode];let h='';
  sp.forEach(([k,n,vals])=>{
    if(k==='key'&&ta.mode===0){h+=`<div><div class="lbl">Key</div><select class="field" data-tap="key" style="width:auto">${SB.KEYS.map((x,i)=>`<option value="${i}" ${+ta.params.key===i?'selected':''}>${x}</option>`).join('')}</select></div>`;return}
    if(k==='key'){h+=`<div><div class="lbl">Key</div><select class="field" data-tap="key" style="width:auto">${vals.map(v=>`<option value="${v}" ${ta.params.key===v?'selected':''}>${v==='auto'?'Mixed keys for the level':v.replace('b','♭').replace('m',' minor')+(v.endsWith('m')?'':' major')}</option>`).join('')}</select></div>`;return}
    const L=OPTL[k];h+=`<div><div class="lbl">${L[0]}</div><div class="chips">${vals.map(v=>`<button class="chip sm" aria-pressed="${String(ta.params[k])===v}" data-tap="${k}" data-v="${v}">${L[1]?L[1][v]:v==='0'?'No timer':v}</button>`).join('')}</div></div>`});
  h+=`<div><div class="lbl">${ta.mode===3?'Melodies':'Questions'}</div><div class="chips">${TRIALS[ta.mode].map((v,i)=>`<button class="chip sm" aria-pressed="${ta.trials===i}" data-tat="${i}">${v}</button>`).join('')}</div></div>`;
  $('taOpts').innerHTML=h;
}
scl.addEventListener('click',e=>{
  const m=e.target.closest('[data-tam]'),p=e.target.closest('button[data-tap]'),t=e.target.closest('[data-tat]');
  if(m){ta.mode=+m.dataset.tam;ta.params=Object.assign({},DEF[ta.mode]);ta.trials=0;renderForm();$('taOut').innerHTML=''}
  if(p){ta.params[p.dataset.tap]=p.dataset.v;renderForm()}
  if(t){ta.trials=+t.dataset.tat;renderForm()}
});
scl.addEventListener('change',e=>{const s=e.target.closest('select[data-tap]');if(s){ta.params.key=s.value}});
$('taMake').onclick=()=>{
  const code=encode(curClass.id,ta.mode,ta.trials,ta.params),a=decode(code);
  const C=classes(),cl=C.find(c=>c.id===curClass.id);if(!cl.assignments.some(x=>x.code===code))cl.assignments.unshift({code,label:label(a),created:Date.now()});saveClasses(C);curClass=cl;
  showCode(code,a);renderAssign();
};
function showCode(code,a){
  const link=location.origin+location.pathname+'#join='+code;
  $('taOut').innerHTML=`<div class="card" style="background:var(--card2);display:grid;gap:10px;justify-items:center;text-align:center"><div class="small">Class code</div><div style="font:700 clamp(34px,8vw,56px) 'Space Grotesk',sans-serif;letter-spacing:3px;color:var(--teal)">${pretty(code)}</div><div class="small">${esc(label(a))}</div><div id="taQR" style="background:#fff;border-radius:12px;padding:8px;display:none"></div><div class="xbtns" style="width:100%"><button class="btn" data-tcopy="${esc(link)}">Copy the join link</button><button class="btn" id="taShare">Share</button></div><div class="small">Students open SingBack → Join a class, and type the code with their name. Or send them the link.</div></div>`;
  $('taShare').onclick=()=>{const t=`Join my SingBack class (${curClass.name}). Code: ${pretty(code)} · ${link}`;navigator.share?navigator.share({title:'SingBack class code',text:t}).catch(()=>{}):copy(t)};
  qr(link);
}
let qrLoad=null;
function qr(link){
  qrLoad=qrLoad||new Promise((res,rej)=>{if(window.qrcode)return res();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)});
  qrLoad.then(()=>{const q=window.qrcode(0,'M');q.addData(link);q.make();const el=$('taQR');if(!el)return;el.innerHTML=q.createSvgTag({cellSize:5,margin:2,scalable:true});el.style.display='block';el.style.width='200px'}).catch(()=>{qrLoad=null});
}
function stats(rs){const by={};rs.forEach(r=>{const k=r.n.trim().toLowerCase();(by[k]=by[k]||{name:r.n,list:[]}).list.push(r)});return Object.values(by).sort((a,b)=>a.name.localeCompare(b.name))}
function renderAssign(){
  const cl=curClass,rs=cl.results||[];
  $('tcAssign').innerHTML=cl.assignments.length?cl.assignments.map(a=>{const R=rs.filter(r=>r.c===a.code),S=stats(R);
    const miss={};R.forEach(r=>(r.i||[]).forEach(([q,,ok])=>{const k=q.replace(/^.*?: /,'');miss[k]=miss[k]||[0,0];miss[k][0]++;if(!ok)miss[k][1]++}));
    const hard=Object.entries(miss).filter(([,v])=>v[1]>0).sort((a,b)=>b[1][1]/b[1][0]-a[1][1]/a[1][0]).slice(0,5);
    return `<div class="card" style="display:grid;gap:10px"><div class="row sp" style="flex-wrap:wrap"><b style="font:700 20px 'Space Grotesk',sans-serif;color:var(--teal);letter-spacing:1px">${pretty(a.code)}</b><button class="btn" data-tshow="${a.code}" style="min-height:36px">Show code</button></div><div class="small">${esc(a.label)}</div>
    ${S.length?`<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Student</th><th>Tries</th><th>Best</th><th>Latest</th></tr></thead><tbody>${S.map(s=>{const best=Math.max(...s.list.map(r=>r.p??0)),last=s.list.slice().sort((a,b)=>b.d-a.d)[0];return `<tr><td><b>${esc(s.name)}</b>${s.list.some(r=>!r.verified)?' <span class="small" title="This link was changed after it was made">⚠︎ edited</span>':''}</td><td>${s.list.length}</td><td><b>${best}%</b></td><td>${esc(last.u||'')}<div class="small">${esc(SB.fmtDate(last.d))}</div></td></tr>`}).join('')}</tbody></table></div>`:'<div class="small">No results yet.</div>'}
    ${hard.length?`<div class="small">Most missed: ${hard.map(([k,v])=>`${esc(k)} (${v[1]} of ${v[0]})`).join(', ')}</div>`:''}</div>`}).join(''):'<div class="small">No assignments yet. Make one above.</div>';
}
scl.addEventListener('click',e=>{const b=e.target.closest('[data-tshow]');if(b){const a=decode(b.dataset.tshow);showCode(a.code,a);$('taOut').scrollIntoView({behavior:'smooth',block:'center'})}});
function openClass(id){curClass=classes().find(c=>c.id===id);if(!curClass)return;$('tcName').textContent=curClass.name;ta={mode:1,trials:0,params:Object.assign({},DEF[1])};renderForm();$('taOut').innerHTML='';renderAssign();show('tclass')}
$('tcCsv').onclick=()=>{const cl=curClass,rows=[['Class','Class code','Assignment','Student','Date','Score','Out of','Percent','Summary','Link checked']];
  (cl.results||[]).slice().sort((a,b)=>a.n.localeCompare(b.n)||a.d-b.d).forEach(r=>{const a=cl.assignments.find(x=>x.code===r.c);rows.push([cl.name,pretty(r.c),a?a.label:'',r.n,SB.fmtDate(r.d),r.s,r.t,r.p,r.u,r.verified?'yes':'edited'])});
  SB.download(SB.csv(rows),`singback-${cl.name.replace(/[^\w]+/g,'-')}-${SB.ymd(new Date())}.csv`)};
$('tcPdf').onclick=()=>{const cl=curClass;SB.print(`<h1>${esc(cl.name)} · SingBack results</h1><div class="pmut">${esc(SB.ymd(new Date()))}</div>`+cl.assignments.map(a=>{const S=stats((cl.results||[]).filter(r=>r.c===a.code));return `<h2>${pretty(a.code)} · ${esc(a.label)}</h2>${S.length?`<table><thead><tr><th>Student</th><th>Tries</th><th>Best %</th><th>Latest</th><th>Date</th></tr></thead><tbody>${S.map(s=>{const last=s.list.slice().sort((x,y)=>y.d-x.d)[0];return `<tr><td>${esc(s.name)}</td><td>${s.list.length}</td><td>${Math.max(...s.list.map(r=>r.p??0))}</td><td>${esc(last.u||'')}</td><td>${esc(SB.fmtDate(last.d))}</td></tr>`}).join('')}</tbody></table>`:'<div class="pmut">No results yet.</div>'}`}).join(''),`${cl.name} SingBack results`)};
$('tcDel').onclick=()=>{if(!confirm(`Delete ${curClass.name} and its results from this device?`))return;saveClasses(classes().filter(c=>c.id!==curClass.id));SB.routes.teacher()};

/* ---- links opened from outside ---- */
function route(){
  const h=location.hash;if(!h)return;
  const j=h.match(/^#join=([A-Za-z0-9\-]+)/),r=h.match(/^#r=([A-Za-z0-9_\-]+\.[a-z0-9]+)/);
  if(j||r)history.replaceState(null,'',location.pathname+location.search);
  if(j){$('jCode').value=pretty(clean(j[1]));if(current)$('jName').value=current.student;joinInfo();show('classjoin')}
  if(r){const o=readResult(r[1]);if(!o){SB.toast('This result link could not be read');return}
    const res=addResult(o);
    if(res.ok){SB.toast(`Saved: ${o.n}, ${o.u||o.p+'%'}`,3500);openClass(res.cl.id)}
    else if(res.dup){SB.toast('This result is already saved');openClass(res.cl.id)}
    else{renderTeacher();show('teacher');SB.toast(`Saved for later: class code ${pretty(res.code||o.c)} isn't on this device`,4000)}}
}
window.addEventListener('hashchange',route);
renderJoinSub();route();
SB.classCode={encode,decode,label,resultLink,readResult};
})();
