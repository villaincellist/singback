/* SingBack notation engine: draws melodies and chords as SVG staves that reflow to the screen width.
   Time is counted in ticks: 48 ticks = one quarter note. */
(function(){
const TPQ=48;
const LET='CDEFGAB',NAT=[0,2,4,5,7,9,11];
const SHARP_ORDER=[3,0,4,1,5,2,6],FLAT_ORDER=[6,2,5,1,4,0,3];
const SH_POS=[8,5,9,6,3,7,4],FL_POS=[4,7,3,6,2,5,1];
const pc=m=>((m%12)+12)%12;
const accS=a=>a===2?'𝄪':a===1?'♯':a===-1?'♭':a===-2?'𝄫':a===0?'♮':'';
const accT=a=>a===2?'##':a===1?'#':a===-1?'b':a===-2?'bb':'';

function keyAlter(f){const a=[0,0,0,0,0,0,0];if(f>0)for(let i=0;i<Math.min(7,f);i++)a[SHARP_ORDER[i]]=1;else for(let i=0;i<Math.min(7,-f);i++)a[FLAT_ORDER[i]]=-1;return a}
function mk(L,acc,midi){return {L,acc,oct:Math.floor((midi-acc-NAT[L])/12)-1}}
/* spell a MIDI note in a key (fifths): scale notes first, then sharps in sharp keys and flats in flat keys */
function spellMidi(midi,f){
  const p=pc(midi),ka=keyAlter(f||0);
  for(let L=0;L<7;L++)if(pc(NAT[L]+ka[L])===p)return mk(L,ka[L],midi);
  const pref=(f||0)<0?-1:1;
  if((f||0)===0&&(p===10||p===3))return mk(p===10?6:2,-1,midi);
  for(const d of [pref,-pref])for(let L=0;L<7;L++)if(pc(NAT[L]+ka[L]+d)===p&&Math.abs(ka[L]+d)<=1)return mk(L,ka[L]+d,midi);
  for(let L=0;L<7;L++)for(const a of [1,-1,0,2,-2])if(pc(NAT[L]+a)===p)return mk(L,a,midi);
}
const spMidi=s=>12*(s.oct+1)+NAT[s.L]+s.acc;
const spName=s=>LET[s.L]+accS(s.acc).replace('♮','');
const spText=s=>LET[s.L]+accT(s.acc);
/* major key tonic pitch class and letter for a key signature */
function tonicOf(f,mode){const majPc=pc(7*f),majL=((4*f)%7+7)%7;if(mode==='minor')return {pc:pc(majPc+9),L:(majL+5)%7};return {pc:majPc,L:majL}}
const FIFTHS_NAME=f=>{const t=tonicOf(f,'major');const ka=keyAlter(f);return LET[t.L]+accS(ka[t.L]).replace('♮','')};
function keyName(f,mode){const t=tonicOf(f,mode),ka=keyAlter(f);return LET[t.L]+accS(ka[t.L]).replace('♮','')+(mode==='minor'?' minor':' major')}
/* movable-do syllable. doBased: Do = tonic in minor too */
const SYLB=['Do','Re','Mi','Fa','Sol','La','Ti'],MAJ=[0,2,4,5,7,9,11];
const RAISE={Do:'Di',Re:'Ri',Mi:'Fa',Fa:'Fi',Sol:'Si',La:'Li',Ti:'Do'},LOWER={Do:'Ti',Re:'Ra',Mi:'Me',Fa:'Mi',Sol:'Se',La:'Le',Ti:'Te'};
function syllable(sp,f,mode,doBased){
  let t=tonicOf(f,'major');if(mode==='minor'&&doBased){const m=tonicOf(f,'minor');t={pc:m.pc,L:m.L}}
  const deg=((sp.L-t.L)%7+7)%7,base=SYLB[deg];
  let want=MAJ[deg];if(mode==='minor'&&doBased)want=[0,2,3,5,7,8,10][deg];
  const d=pc(spMidi(sp)-t.pc-want);
  if(mode==='minor'&&doBased){const mb=['Do','Re','Me','Fa','Sol','Le','Te'][deg];if(d===0)return mb;if(d===1)return {Me:'Mi',Le:'La',Te:'Ti'}[mb]||RAISE[mb];if(d===11)return LOWER[mb]||mb;return mb}
  return d===0?base:d===1?RAISE[base]:d===11?LOWER[base]:base;
}
function bestFifthsFor(tonicPc,mode){const want=mode==='minor'?pc(tonicPc+3):tonicPc;let best=0,bd=99;for(let f=-6;f<=6;f++)if(pc(7*f)===want&&Math.abs(f)<bd){bd=Math.abs(f);best=f}return best}

/* --- rhythm: split a duration that starts at position p (ticks into the bar) into writable values --- */
const VALS=[[192,'w',0],[144,'h',1],[96,'h',0],[72,'q',1],[48,'q',0],[36,'e',1],[24,'e',0],[18,'s',1],[12,'s',0],[6,'t',0]];
const BASE={w:192,h:96,q:48,e:24,s:12,t:6};
const TRIP=[[64,'h'],[32,'q'],[16,'e'],[8,'s']];
function splitDur(p,d,beat){
  const out=[];let guard=0;
  while(d>0&&guard++<40){
    if(d%6!==0||p%6!==0){ /* triplet values */
      const t=TRIP.find(([v])=>v<=d&&p%v===0)||TRIP.find(([v])=>v<=d);
      if(t){out.push({len:t[0],type:t[1],dots:0,trip:true});p+=t[0];d-=t[0];continue}
      out.push({len:d,type:'t',dots:0,trip:false});break;
    }
    let pick=null;
    for(const [v,type,dots] of VALS){if(v>d)continue;const b=BASE[type];const unit=Math.min(b,beat);if((p%beat)%unit!==0)continue;if(dots&&b>=beat&&p%beat!==0)continue;pick=[v,type,dots];break}
    if(!pick)pick=VALS.find(([v])=>v<=d)||[d,'t',0];
    out.push({len:pick[0],type:pick[1],dots:pick[2],trip:false});p+=pick[0];d-=pick[0];
  }
  return out;
}

/* Build measures for one staff: events [{t,d,midis:[..],sp:[..]|null,rest,i}] → measures with pieces */
function measuresOf(score){
  const bar=Math.round(score.beats*4/score.beatType*TPQ),pick=score.pickup||0;
  let end=0;score.staves.forEach(st=>st.events.forEach(e=>end=Math.max(end,e.t+e.d)));
  (score.chords||[]).forEach(c=>end=Math.max(end,c.t+1));
  const starts=[];let t=0;if(pick>0&&pick<bar){starts.push(0);t=pick}
  while(t<end||starts.length===0){starts.push(t);t+=bar}
  return starts.map((s,k)=>({s,e:k+1<starts.length?starts[k+1]:s+(pick>0&&k===0?pick:bar),pickup:k===0&&pick>0&&pick<bar}));
}
function fillRests(evs,from,to){
  const out=[];let t=from;evs.slice().sort((a,b)=>a.t-b.t).forEach(e=>{if(e.t>t)out.push({t,d:e.t-t,rest:true,auto:true});if(e.t>=t||e.t+e.d>t){const st=Math.max(e.t,t);out.push(Object.assign({},e,{t:st,d:e.t+e.d-st}));t=e.t+e.d}});
  if(t<to)out.push({t,d:to-t,rest:true,auto:true});return out;
}
function pieces(st,meas,score){
  const bar=Math.round(score.beats*4/score.beatType*TPQ);
  const compound=score.beatType===8&&score.beats%3===0&&score.beats>3;
  const beat=compound?72:Math.round(4/score.beatType*TPQ);
  const all=fillRests(st.events.filter(e=>e.d>0),0,meas[meas.length-1].e);
  return meas.map(m=>{
    const res=[];
    all.forEach(e=>{const a=Math.max(e.t,m.s),b=Math.min(e.t+e.d,m.e);if(b<=a)return;
      const p0=(m.pickup?bar-(m.e-m.s):0)+(a-m.s);
      const parts=(e.rest&&e.auto&&a===m.s&&b===m.e&&!m.pickup)?[{len:b-a,type:'w',dots:0,whole:true}]:splitDur(p0,b-a,beat);
      let t=a;parts.forEach((pp,k)=>{res.push(Object.assign({},pp,{t,ev:e,rest:!!e.rest,tie:!e.rest&&(k<parts.length-1||b<e.t+e.d),cont:!e.rest&&(t>e.t)}));t+=pp.len});
    });
    return res;
  });
}

/* --- drawing --- */
const INK='#15122B',LINE='#6B6690',MUT='#8A85A8';
const FONT="'Noto Music','Apple Symbols','Segoe UI Symbol',serif";
function clefSVG(clef,x,Y){return clef==='bass'?`<text x="${x+2}" y="${Y(6)+22}" font-family="${FONT}" font-size="38" fill="${INK}">𝄢</text>`:`<text x="${x}" y="${Y(0)+9}" font-family="${FONT}" font-size="64" fill="${INK}">𝄞</text>`}
function keySVG(f,clef,x,Y){let s='';const n=Math.abs(f),pos=f>0?SH_POS:FL_POS,off=clef==='bass'?-2:0;
  for(let i=0;i<n;i++){const y=Y(pos[i]+off);s+=`<text x="${x+i*9}" y="${y+(f>0?5:3)}" font-size="${f>0?17:19}" fill="${INK}">${f>0?'♯':'♭'}</text>`}return s}
function timeSVG(score,x,Y){return `<text x="${x}" y="${Y(4)-2}" text-anchor="middle" font-size="22" font-weight="800" font-family="Georgia,serif" fill="${INK}">${score.beats}</text><text x="${x}" y="${Y(0)-2}" text-anchor="middle" font-size="22" font-weight="800" font-family="Georgia,serif" fill="${INK}">${score.beatType}</text>`}
function restSVG(type,x,Y,col){
  const y4=Y(4);
  if(type==='w')return `<rect x="${x-6}" y="${Y(6)}" width="12" height="5" fill="${col}"/>`;
  if(type==='h')return `<rect x="${x-6}" y="${y4-5}" width="12" height="5" fill="${col}"/>`;
  if(type==='q')return `<path d="M${x-2} ${y4-15} l6 7 l-5 6 l6 7 c-5 -2 -8 1 -4 6 c-7 -3 -6 -10 0 -8 l-6 -6 l5 -6 z" fill="${col}"/>`;
  const flags=type==='e'?1:type==='s'?2:3;let s='';
  for(let k=0;k<flags;k++){const yy=y4-6+k*8;s+=`<circle cx="${x-3-k*1.6}" cy="${yy}" r="2.6" fill="${col}"/><path d="M${x-3-k*1.6} ${yy+1.5} Q${x+1-k*1.6} ${yy+2} ${x+4-k*1.6} ${yy-3}" stroke="${col}" stroke-width="1.4" fill="none"/>`}
  return s+`<line x1="${x+4}" y1="${y4-9}" x2="${x-2}" y2="${y4+10+(flags-1)*6}" stroke="${col}" stroke-width="1.5"/>`;
}

/* Render. opts: {width, labels:'solfege'|'letters'|'none', doBased, color:(i,ev)=>css, mark idx, title, onTap} */
function render(el,score,opts){
  opts=opts||{};
  const W=Math.max(260,Math.floor(opts.width||el.clientWidth||340));
  const meas=measuresOf(score);
  const staves=score.staves.map(st=>({st,P:pieces(st,meas,score)}));
  const f=score.fifths||0,ka=keyAlter(f);
  const chords=(score.chords||[]).slice().sort((a,b)=>a.t-b.t);
  const ref=c=>c==='bass'?18:30;
  /* accidental needs per measure */
  staves.forEach(({st,P})=>P.forEach(ps=>{const state={};ps.forEach(pc_=>{if(pc_.rest)return;const sps=pc_.ev.sp||pc_.ev.midis.map(m=>spellMidi(m,f));pc_.sps=sps;pc_.accs=sps.map(sp=>{const k=sp.L+'_'+sp.oct,cur=k in state?state[k]:ka[sp.L];if(pc_.cont){state[k]=sp.acc;return null}if(cur!==sp.acc){state[k]=sp.acc;return sp.acc}return null})})}));
  /* measure natural widths */
  const gapFor=d=>10+7*Math.log2(1+d/12);
  const mw=meas.map((m,k)=>{
    const on=new Set();staves.forEach(({P})=>P[k].forEach(p=>on.add(p.t)));chords.forEach(c=>{if(c.t>=m.s&&c.t<m.e)on.add(c.t)});
    const ts=[...on].sort((a,b)=>a-b);
    const g=ts.map((t,i)=>{const nx=i+1<ts.length?ts[i+1]:m.e;let w=gapFor(nx-t);
      staves.forEach(({P})=>P[k].forEach(p=>{if(p.t!==t)return;if(p.accs&&p.accs.some(a=>a!==null))w+=9;if(p.dots)w+=5;if(p.type==='e'||p.type==='s'||p.type==='t')w+=p.rest?0:3}));
      const ch=chords.find(c=>c.t===t);if(ch)w=Math.max(w,ch.sym.length*7.5+6);
      if(opts.labels&&opts.labels!=="none")w=Math.max(w,26);
      return w});
    let lead=10;staves.forEach(({P})=>P[k].forEach(p=>{if(p.t===ts[0]&&p.accs){const n=p.accs.filter(x=>x!==null).length;if(n)lead=Math.max(lead,n>1?28:20)}}));
    return {ts,g,lead,w:lead+2+g.reduce((a,b)=>a+b,0)};
  });
  const headW=st=>44+Math.abs(f)*9+6;
  const timeW=opts.noTime?0:24;
  /* systems */
  const systems=[];let cur=[],used=0;
  meas.forEach((m,k)=>{const extra=headW()+(systems.length===0&&cur.length===0?timeW:0);const w=mw[k].w;
    if(cur.length&&used+w+extra>W-4){systems.push(cur);cur=[];used=0}
    cur.push(k);used+=w});
  if(cur.length)systems.push(cur);
  let html='';
  const TOP=opts.labels&&opts.labels!=='none'?0:0;
  systems.forEach((sys,si)=>{
    const head=headW()+(si===0?timeW:0);
    const nat=sys.reduce((a,k)=>a+mw[k].w,0);
    const last=si===systems.length-1;
    let scale=(W-4-head)/nat;if(last)scale=Math.min(scale,1.35);if(scale<1)scale=1;
    const sysW=Math.ceil(Math.min(W,head+nat*scale+4));
    /* vertical layout per staff */
    const blocks=[];let y=0;
    staves.forEach(({st,P},sj)=>{
      let hi=8,lo=0;sys.forEach(k=>P[k].forEach(p=>{if(p.rest)return;p.sps.forEach(sp=>{const pos=sp.oct*7+sp.L-ref(st.clef);hi=Math.max(hi,pos+(pos>=4?2:8));lo=Math.min(lo,pos-(pos<4?2:8))})}));
      const chordRow=sj===0&&chords.length?20:0,title=0;
      const top=y+chordRow+8+Math.max(0,(hi-8))*5;
      const bottom=top+40+Math.max(0,-lo)*5+(st.labels!==false&&opts.labels&&opts.labels!=='none'?22:6)+(st.name?0:0);
      blocks.push({st,P,top,chordY:y+14});y=bottom+(sj<staves.length-1?10:4);
    });
    const H=Math.ceil(y);
    let s=`<svg viewBox="0 0 ${sysW} ${H}" width="${sysW}" height="${H}" role="img" aria-label="Music, bars ${sys[0]+1} to ${sys[sys.length-1]+1}" style="display:block;max-width:100%;height:auto">`;
    blocks.forEach((b,bj)=>{
      const Y=p=>b.top+40-p*5,clef=b.st.clef||'treble',R=ref(clef);
      for(let k=0;k<5;k++)s+=`<line x1="1" x2="${sysW-1}" y1="${Y(k*2)}" y2="${Y(k*2)}" stroke="${LINE}" stroke-width="1"/>`;
      s+=`<line x1="1" x2="1" y1="${Y(8)}" y2="${Y(0)}" stroke="${LINE}"/>`;
      s+=clefSVG(clef,3,Y);s+=keySVG(f,clef,42,Y);
      if(si===0&&!opts.noTime)s+=timeSVG(score,head-timeW/2-2,Y);
      if(bj===0&&sys[0]>0)s+=`<text x="3" y="${Y(8)-8}" font-size="10" font-family="Inter,sans-serif" fill="${MUT}">${sys[0]+1-(meas[0].pickup?1:0)}</text>`;
      let x=head;
      sys.forEach(k=>{
        const m=meas[k],M=mw[k],xs={};let xx=x+M.lead*scale;M.ts.forEach((t,i)=>{xs[t]=xx;xx+=M.g[i]*scale});
        const mEnd=x+M.w*scale;
        /* bars the photo reader was unsure of */
        if(bj===0&&opts.flagBars&&opts.flagBars.has(k))s+=`<g data-flag="${k}"><rect x="${x+1}" y="${Y(8)-6}" width="${mEnd-x-2}" height="${Y(0)-Y(8)+12}" rx="4" fill="#F2B233" opacity=".28"/><text x="${mEnd-12}" y="${Y(8)-9}" font-size="13" font-weight="700" font-family="Inter,sans-serif" fill="#B07800">?</text></g>`;
        /* chord symbols */
        if(bj===0)chords.forEach(c=>{if(c.t>=m.s&&c.t<m.e&&xs[c.t]!==undefined)s+=`<text x="${xs[c.t]-6}" y="${b.chordY}" font-size="13" font-weight="700" font-family="Inter,sans-serif" fill="${opts.chordColor||'#2A4FB8'}">${esc(c.sym)}</text>`});
        s+=drawMeasure(b.P[k],xs,Y,R,score,opts,f,b.st,mEnd);
        if(!opts.noBars)s+=`<line x1="${mEnd}" x2="${mEnd}" y1="${Y(8)}" y2="${Y(0)}" stroke="${LINE}" stroke-width="${k===meas.length-1?3:1}"/>`;
        if(k===meas.length-1&&!opts.noBars)s+=`<line x1="${mEnd-5}" x2="${mEnd-5}" y1="${Y(8)}" y2="${Y(0)}" stroke="${LINE}" stroke-width="1"/>`;
        x=mEnd;
      });
    });
    if(blocks.length>1)s+=`<line x1="1" x2="1" y1="${blocks[0].top}" y2="${blocks[blocks.length-1].top+40}" stroke="${LINE}" stroke-width="2"/>`;
    html+=s+'</svg>';
  });
  el.innerHTML=html;
  el.querySelectorAll('[data-i]').forEach(g=>{});
  return {systems:systems.length};
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function drawMeasure(ps,xs,Y,R,score,opts,f,st,mEnd){
  let s='';const notes=[];
  ps.forEach(p=>{
    const x=xs[p.t];if(x===undefined)return;
    const idx=p.ev.i,col=(opts.color&&idx!==undefined&&opts.color(idx,p.ev))||INK;
    const gi=idx!==undefined?` data-i="${idx}"`:'';
    if(p.rest){
      if(p.ev.auto&&st.hideRests)return;
      const rx=p.whole?(x+(mEnd-x)/2-6):x;
      s+=`<g${gi} style="color:${col}">${restSVG(p.whole?'w':p.type,rx,Y,'currentColor')}${p.dots?`<circle cx="${rx+10}" cy="${Y(5)}" r="1.8" fill="currentColor"/>`:''}</g>`;return;
    }
    const poss=p.sps.map(sp=>sp.oct*7+sp.L-R).sort((a,b)=>a-b);
    const avg=(poss[0]+poss[poss.length-1])/2,up=avg<4;
    notes.push({p,x,poss,up,col,gi});
  });
  /* beaming groups */
  const compound=score.beatType===8&&score.beats%3===0&&score.beats>3;
  const beatLen=compound?72:Math.round(4/score.beatType*TPQ);
  const groups=[];let g=[];
  const beatOf=p=>Math.floor((p.t-ps[0].t+((ps[0].t)%1))/beatLen);
  ps.forEach(p=>{
    const n=notes.find(q=>q.p===p);
    const beamable=n&&['e','s','t'].includes(p.type);
    if(beamable&&g.length&&beatOf(g[g.length-1].p)===beatOf(p)&&!!g[0].p.trip===!!p.trip)g.push(n);
    else{if(g.length)groups.push(g);g=beamable?[n]:[]}
  });
  if(g.length)groups.push(g);
  const beamed=new Set();
  groups.filter(gr=>gr.length>1).forEach(gr=>{
    gr.forEach(n=>beamed.add(n));
    const allPos=gr.flatMap(n=>n.poss),up=(allPos.reduce((a,b)=>a+b,0)/allPos.length)<4;
    gr.forEach(n=>n.up=up);
    const sx=n=>up?n.x+5.8:n.x-5.8;
    const tipY=n=>up?Y(n.poss[n.poss.length-1])-32:Y(n.poss[0])+32;
    const a=gr[0],z=gr[gr.length-1];
    let y0=tipY(a),y1=tipY(z);const dx=sx(z)-sx(a)||1;let slope=Math.max(-0.18,Math.min(0.18,(y1-y0)/dx));
    let off=0;gr.forEach(n=>{const by=y0+(sx(n)-sx(a))*slope,ty=tipY(n);if(up?by>ty:by<ty)off=up?Math.min(off,ty-by):Math.max(off,ty-by)});
    y0+=off;
    const by=n=>y0+(sx(n)-sx(a))*slope;
    gr.forEach(n=>{n.stemEnd=by(n)});
    const th=up?5:-5;
    s+=`<g style="color:${a.col}"><path d="M${sx(a)} ${by(a)} L${sx(z)} ${by(z)} L${sx(z)} ${by(z)+th} L${sx(a)} ${by(a)+th} Z" fill="currentColor"/>`;
    const lv=n=>n.p.type==='s'?2:n.p.type==='t'?3:1;
    for(let L=2;L<=3;L++){const d=(L-1)*(up?8:-8);
      for(let i=0;i<gr.length;i++){if(lv(gr[i])<L)continue;
        if(i+1<gr.length&&lv(gr[i+1])>=L){s+=`<path d="M${sx(gr[i])} ${by(gr[i])+d} L${sx(gr[i+1])} ${by(gr[i+1])+d} L${sx(gr[i+1])} ${by(gr[i+1])+d+th} L${sx(gr[i])} ${by(gr[i])+d+th} Z" fill="currentColor"/>`}
        else if(!(i>0&&lv(gr[i-1])>=L)){const dir=i+1<gr.length?1:-1,x2=sx(gr[i])+dir*8;s+=`<path d="M${sx(gr[i])} ${by(gr[i])+d} L${x2} ${by(gr[i])+d+slope*8*dir} L${x2} ${by(gr[i])+d+th+slope*8*dir} L${sx(gr[i])} ${by(gr[i])+d+th} Z" fill="currentColor"/>`}}}
    s+='</g>';
    if(gr[0].p.trip)s+=`<text x="${(sx(a)+sx(z))/2}" y="${up?Math.min(by(a),by(z))-6:Math.max(by(a),by(z))+14}" text-anchor="middle" font-size="11" font-style="italic" font-family="Georgia,serif" fill="${MUT}">3</text>`;
  });
  notes.forEach(n=>{
    const {p,x,poss,up,col,gi}=n;let t=`<g${gi} style="color:${col}">`;
    poss.forEach(pos=>{for(let q=-2;q>=pos;q-=2)t+=`<line x1="${x-10}" x2="${x+10}" y1="${Y(q)}" y2="${Y(q)}" stroke="${LINE}"/>`;for(let q=10;q<=pos;q+=2)t+=`<line x1="${x-10}" x2="${x+10}" y1="${Y(q)}" y2="${Y(q)}" stroke="${LINE}"/>`});
    const hollow=p.type==='h'||p.type==='w',whole=p.type==='w';
    /* seconds: shift heads */
    const shift=poss.map(()=>0);for(let i=1;i<poss.length;i++)if(poss[i]-poss[i-1]===1&&shift[i-1]===0)shift[i]=up?11.6:-11.6;
    const sorted=p.sps.slice().sort((a,b)=>(a.oct*7+a.L)-(b.oct*7+b.L));
    const accList=sorted.map((sp,i)=>{const k=p.sps.indexOf(sp);return p.accs?p.accs[k]:null});
    let col_=0;
    for(let i=poss.length-1;i>=0;i--){
      const pos=poss[i],y=Y(pos),hx=x+shift[i];
      if(accList[i]!==null&&accList[i]!==undefined){const ax=x-14-(col_%2)*9;col_++;t+=`<text x="${ax}" y="${y+5}" text-anchor="middle" font-size="16" fill="currentColor">${accS(accList[i])}</text>`}
      t+=whole?`<ellipse cx="${hx}" cy="${y}" rx="7" ry="4.6" fill="none" stroke="currentColor" stroke-width="2.4"/>`:hollow?`<ellipse cx="${hx}" cy="${y}" rx="6.2" ry="4.3" transform="rotate(-20 ${hx} ${y})" fill="none" stroke="currentColor" stroke-width="1.8"/>`:`<ellipse cx="${hx}" cy="${y}" rx="6.4" ry="4.6" transform="rotate(-20 ${hx} ${y})" fill="currentColor"/>`;
      for(let d=0;d<p.dots;d++)t+=`<circle cx="${x+11+d*5+(shift.some(Boolean)&&up?11:0)}" cy="${pos%2===0?y-5:y}" r="1.9" fill="currentColor"/>`;
    }
    if(!whole){
      const sx=up?x+5.8:x-5.8,y0=up?Y(poss[0]):Y(poss[poss.length-1]);
      const yEnd=n.stemEnd!==undefined?n.stemEnd:(up?Math.min(Y(poss[poss.length-1])-32,Y(4)):Math.max(Y(poss[0])+32,Y(4)));
      t+=`<line x1="${sx}" x2="${sx}" y1="${y0}" y2="${yEnd}" stroke="currentColor" stroke-width="1.4"/>`;
      if(!beamed.has(n)){const fl=p.type==='e'?1:p.type==='s'?2:p.type==='t'?3:0;
        for(let k=0;k<fl;k++){const yy=yEnd+(up?k*7:-k*7);t+=up?`<path d="M${sx} ${yy} c1 7 9 9 8 19 c2 -7 -2 -11 -8 -13 z" fill="currentColor"/>`:`<path d="M${sx} ${yy} c1 -7 9 -9 8 -19 c2 7 -2 11 -8 13 z" fill="currentColor"/>`}
        if(p.trip)t+=`<text x="${x}" y="${up?yEnd-6:yEnd+14}" text-anchor="middle" font-size="11" font-style="italic" font-family="Georgia,serif" fill="${MUT}">3</text>`;}
    }
    /* tie to next */
    if(p.tie){const nx=Math.min(x+34,mEnd+20),yy=up?Y(poss[0])+8:Y(poss[poss.length-1])-8,dir=up?1:-1;t+=`<path d="M${x+5} ${yy} Q${(x+nx)/2} ${yy+dir*9} ${nx-3} ${yy}" stroke="currentColor" stroke-width="1.3" fill="none"/>`}
    /* labels */
    if(st.labels!==false&&opts.labels&&opts.labels!=='none'&&!p.cont&&p.sps.length===1){
      const sp=p.sps[0],txt=opts.labels==='letters'?spName(sp):syllable(sp,f,score.mode,opts.doBased);
      const ly=Math.max(Y(0),Y(Math.min(...poss))+(up?0:32))+20;
      t+=`<text x="${x}" y="${ly}" text-anchor="middle" font-size="12" font-weight="700" font-family="Inter,sans-serif" fill="currentColor">${esc(txt)}</text>`;
      if(p.ev.under)t+=`<text x="${x}" y="${ly+12}" text-anchor="middle" font-size="9.5" font-family="Inter,sans-serif" fill="#D6333A">${esc(p.ev.under)}</text>`;
    }
    s+=t+'</g>';
  });
  return s;
}

/* Highlight helper for playback: colour every element of event i */
function mark(el,i,color){el.querySelectorAll(`[data-i="${i}"]`).forEach(g=>g.style.color=color)}

window.NOTE={TPQ,LET,NAT,keyAlter,spellMidi,spMidi,spName,spText,accS,tonicOf,keyName,syllable,bestFifthsFor,render,mark,splitDur,FIFTHS_NAME};
})();
