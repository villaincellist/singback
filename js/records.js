/* Session log, results export (CSV and printable PDF) and the Progress screen */
(function(){
const {$,esc,store,show,ymd}=SB;
const st=document.createElement('style');
st.textContent=`#printArea{display:none}
@media print{body{background:#fff!important;color:#15122B!important}body>.wrap{display:none!important}#printArea{display:block!important;font:12pt/1.45 Inter,system-ui,sans-serif;color:#15122B;padding:0}
#printArea h1{font:700 20pt 'Space Grotesk',sans-serif;margin:0 0 4pt}#printArea h2{font:700 14pt 'Space Grotesk',sans-serif;margin:14pt 0 4pt}
#printArea table{border-collapse:collapse;width:100%;font-size:10pt;margin-top:6pt}#printArea th,#printArea td{border-bottom:1px solid #ccc;text-align:left;padding:3pt 4pt;vertical-align:top}
#printArea .pmut{color:#555;font-size:10pt}#printArea svg{max-width:100%;height:auto}#printArea .sheet svg{display:block;margin-bottom:6pt}
#printArea .ok{color:#0F7A64;font-weight:700}#printArea .bad{color:#C4262E;font-weight:700}#printArea .avoid{break-inside:avoid}}
@page{margin:14mm}
.xbtns{display:flex;flex-wrap:wrap;gap:8px}.xbtns .btn{flex:1 1 140px;min-height:48px}
.tbl{width:100%;border-collapse:collapse;font-size:14px}.tbl th{color:var(--mut);font-weight:600;text-align:left;font-size:12px;padding:6px 6px;border-bottom:1px solid #3A3466}.tbl td{padding:8px 6px;border-bottom:1px solid #2F2A58;vertical-align:top}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--teal);color:#15122B;font-weight:700;padding:12px 18px;border-radius:14px;z-index:50;max-width:90vw;box-shadow:0 6px 20px rgba(0,0,0,.4)}
.field{background:var(--card2);border:1px solid #4A4380;border-radius:10px;min-height:44px;padding:0 12px;font-size:16px;color:var(--ink);width:100%}
textarea.field{padding:10px 12px;min-height:110px;font-family:inherit;resize:vertical}`;
document.head.appendChild(st);
const pa=document.createElement('div');pa.id='printArea';document.body.appendChild(pa);

SB.toast=(t,ms)=>{const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),ms||2600)};
const log=()=>store.get('log',[]);
const fmtDate=ts=>{const d=new Date(ts);return ymd(d)+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const pctOf=r=>r.pct!=null?r.pct:(r.total?Math.round(r.score/r.total*100):null);

SB.finished=function(rec){
  rec=Object.assign({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),ts:Date.now()},rec);
  if(SB.assign&&SB.assign.active&&SB.assign.active(rec.mode)){const a=SB.assign.current();rec.student=a.student;rec.cls=a.code;rec.clsName=a.label}
  const L=log();L.push(rec);store.set('log',L.slice(-500));
  SB.lastRec=rec;
  const ex=$('rExtra');
  ex.innerHTML=(SB.teacherCard?SB.teacherCard(rec):'')+`<div class="card" style="display:grid;gap:10px"><b>Save these results</b><div class="xbtns"><button class="btn" data-xp="pdf">Save as PDF / print</button><button class="btn" data-xp="csv">Download spreadsheet (CSV)</button></div><div class="small">On iPhone, “Save as PDF” opens the print screen: tap the share button there, then “Save to Files”.</div></div>`;
};
$('rExtra').addEventListener('click',e=>{const b=e.target.closest('[data-xp]');if(!b||!SB.lastRec)return;
  if(b.dataset.xp==='csv')download(csvItems([SB.lastRec]),`singback-${SB.lastRec.mode}-${ymd(new Date(SB.lastRec.ts))}.csv`);
  else printSession(SB.lastRec)});

/* CSV */
const cq=v=>{v=v==null?'':String(v);return /[",\n;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const csv=rows=>'﻿'+rows.map(r=>r.map(cq).join(',')).join('\r\n');
function csvSessions(L){return csv([['Date','Student','Class code','Activity','Settings','Score','Out of','Percent','Summary'],...L.map(r=>[fmtDate(r.ts),r.student||'',r.cls||'',r.title,r.detail||'',r.score,r.total,pctOf(r),r.summary||''])])}
function csvItems(L){const rows=[['Date','Student','Class code','Activity','Settings','Question #','Question','Answer given','Right?']];
  L.forEach(r=>(r.items||[]).forEach((it,i)=>rows.push([fmtDate(r.ts),r.student||'',r.cls||'',r.title,r.detail||'',i+1,it.q,it.a,it.ok?'yes':'no'])));return csv(rows)}
function download(text,name,type){
  const blob=new Blob([text],{type:type||'text/csv;charset=utf-8'});
  const touch=matchMedia('(pointer:coarse)').matches;
  try{const file=new File([blob],name,{type:blob.type});if(touch&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});return}}catch(e){}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
}
SB.download=download;SB.csv=csv;SB.fmtDate=fmtDate;

/* printing */
function doPrint(html,title){pa.innerHTML=html;const t=document.title;document.title=title||t;setTimeout(()=>{window.print();setTimeout(()=>{document.title=t},500)},60)}
SB.print=doPrint;
function printSession(r){
  const list=$('rList').cloneNode(true);list.querySelectorAll('button').forEach(b=>b.remove());
  const rows=(r.items||[]).map((it,i)=>`<tr><td>${i+1}</td><td>${esc(it.q)}</td><td>${esc(it.a)}</td><td class="${it.ok?'ok':'bad'}">${it.ok?'✓':'✕'}</td></tr>`).join('');
  doPrint(`<h1>SingBack · ${esc(r.title)}</h1><div class="pmut">${esc(fmtDate(r.ts))}${r.student?' · '+esc(r.student):''}${r.cls?' · class '+esc(r.cls):''}</div><div class="pmut">${esc(r.detail||'')}</div>
  <h2>Result: ${esc(r.summary||(r.score+' / '+r.total))}</h2>
  ${rows?`<table><thead><tr><th>#</th><th>Question</th><th>Answer</th><th></th></tr></thead><tbody>${rows}</tbody></table>`:''}
  <h2>On the staff</h2><div class="sheet">${[...list.querySelectorAll('svg')].map(s=>`<div class="avoid">${s.outerHTML}</div>`).join('')}</div>`,`SingBack ${r.title} ${ymd(new Date(r.ts))}`);
}

/* Progress screen */
const sec=document.createElement('section');sec.id='progress';sec.className='screen';sec.setAttribute('aria-labelledby','pgTitle');
sec.innerHTML=`<div class="row" style="margin-bottom:12px"><button class="icon" data-go="home" aria-label="Back to home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1 id="pgTitle" style="font-size:26px">Progress and export</h1></div>
<div style="display:grid;gap:14px;max-width:860px">
<div class="chips" id="pgFilter"></div>
<div class="stats" id="pgStats"></div>
<div class="card" style="display:grid;gap:10px"><b>Export</b><div class="xbtns"><button class="btn" id="pgPdf">Save report as PDF / print</button><button class="btn" id="pgCsv">Spreadsheet: one row per session</button><button class="btn" id="pgCsv2">Spreadsheet: every question</button></div><div class="small">CSV files open in Excel, Numbers and Google Sheets. Everything stays on this device.</div></div>
<div class="card" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Date</th><th>Activity</th><th>Result</th></tr></thead><tbody id="pgRows"></tbody></table></div>
</div>`;
document.querySelector('.wrap').appendChild(sec);
let filt='all';
const MODES=[['all','All'],['echo','Echo Chain'],['intervals','Intervals'],['chords','Chords'],['sight','Sight-sing']];
const pick=()=>log().filter(r=>filt==='all'||r.mode===filt||(filt==='echo'&&r.mode==='echo-sudden')).reverse();
function render(){
  $('pgFilter').innerHTML=MODES.map(([v,l])=>`<button class="chip" aria-pressed="${filt===v}" data-pgf="${v}">${l}</button>`).join('');
  const L=pick(),ps=L.map(pctOf).filter(x=>x!=null);
  const days=new Set(L.map(r=>ymd(new Date(r.ts))));
  $('pgStats').innerHTML=[['Sessions',L.length],['Days practised',days.size],['Average',ps.length?Math.round(ps.reduce((a,b)=>a+b,0)/ps.length)+'%':'–'],['Best',ps.length?Math.max(...ps)+'%':'–']].map(([l,v])=>`<div class="card stat"><span class="small">${l}</span><b>${v}</b></div>`).join('');
  $('pgRows').innerHTML=L.length?L.slice(0,150).map(r=>`<tr><td style="white-space:nowrap">${esc(fmtDate(r.ts))}</td><td><b>${esc(r.title)}</b><div class="small">${esc(r.detail||'')}${r.student?' · '+esc(r.student):''}</div></td><td style="min-width:90px"><b>${pctOf(r)!=null?pctOf(r)+"%":""}</b><div class="small">${esc(r.summary||'')}</div></td></tr>`).join(''):'<tr><td colspan="3" class="small">No sessions saved yet. Results from today onward are kept here.</td></tr>';
}
sec.addEventListener('click',e=>{const c=e.target.closest('[data-pgf]');if(c){filt=c.dataset.pgf;render()}});
$('pgCsv').onclick=()=>download(csvSessions(pick().reverse()),`singback-sessions-${ymd(new Date())}.csv`);
$('pgCsv2').onclick=()=>download(csvItems(pick().reverse()),`singback-questions-${ymd(new Date())}.csv`);
$('pgPdf').onclick=()=>{const L=pick();const ps=L.map(pctOf).filter(x=>x!=null);
  doPrint(`<h1>SingBack progress report</h1><div class="pmut">${esc(ymd(new Date()))} · ${esc(MODES.find(m=>m[0]===filt)[1])} · ${L.length} sessions${ps.length?' · average '+Math.round(ps.reduce((a,b)=>a+b,0)/ps.length)+'%':''}</div>
  <table><thead><tr><th>Date</th><th>Activity</th><th>Settings</th><th>Result</th><th>%</th></tr></thead><tbody>${L.map(r=>`<tr><td>${esc(fmtDate(r.ts))}</td><td>${esc(r.title)}${r.student?'<div class="pmut">'+esc(r.student)+'</div>':''}</td><td>${esc(r.detail||'')}</td><td>${esc(r.summary||'')}</td><td>${pctOf(r)??''}</td></tr>`).join('')}</tbody></table>`,`SingBack progress ${ymd(new Date())}`)};
SB.routes.progress=()=>{render();show('progress')};
})();
