/* Open a score: paste a link or open a file (MusicXML, compressed .mxl, MIDI, ABC) or sing/upload a recording.
   Shows the melody on a staff with chord symbols, a harmony staff and a chord chart, with playback.
   Everything runs in the browser; nothing is uploaded. */
(function(){
const {$,esc,store,show,audio,toneMidi,INSTR,cfg}=SB;
const TPQ=NOTE.TPQ,NAT=NOTE.NAT,LET=NOTE.LET;
const pcOf=m=>((m%12)+12)%12;
const MAJ_FIFTHS={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7};

/* ================= ABC ================= */
function parseABC(text){
  const lines=text.replace(/\r/g,'').split('\n');
  const S={title:'',composer:'',fifths:0,mode:'major',beats:4,beatType:4,bpm:null,pickup:0,parts:[{name:'Melody',notes:[]}],chordSyms:[],source:'abc'};
  let unit=null,inBody=false,firstVoice=null,curVoice=null,t=0,lastNote=null,barStart=0,firstBar=true,meterSet=false;
  let ka=NOTE.keyAlter(0),measAcc={};let tuplet=null,broken=null;
  const setKey=v=>{const m=v.trim().match(/^([A-G])([#b]?)\s*([A-Za-z]*)/);if(!m){if(/^none|^$/i.test(v.trim()))return;return}
    const md=(m[3]||'').toLowerCase().slice(0,3),base=MAJ_FIFTHS[m[1]+m[2]]??0,adj={'':0,maj:0,ion:0,m:-3,min:-3,aeo:-3,mix:-1,dor:-2,phr:-4,lyd:1,loc:-5}[md]??0;
    S.fifths=Math.max(-7,Math.min(7,base+adj));S.mode=['m','min','aeo','dor','phr'].includes(md)?'minor':'major';ka=NOTE.keyAlter(S.fifths);
    const ex=[...v.matchAll(/(\^|_|=)([a-gA-G])/g)];ex.forEach(x=>{ka[LET.indexOf(x[2].toUpperCase())]=x[1]==='^'?1:x[1]==='_'?-1:0})};
  const setMeter=v=>{v=v.trim();if(v==='C'){S.beats=4;S.beatType=4}else if(v==='C|'){S.beats=2;S.beatType=2}else{const m=v.match(/(\d+)\s*\/\s*(\d+)/);if(m){S.beats=+m[1];S.beatType=+m[2]}}meterSet=true};
  const setLen=v=>{const m=v.match(/(\d+)\s*\/\s*(\d+)/);if(m)unit=+m[1]/+m[2]};
  for(let raw of lines){
    let line=raw.replace(/%.*$/,'');
    const hm=line.match(/^([A-Za-z]):\s*(.*)$/);
    if(hm&&!/^[|]/.test(line)){
      const [,f,v]=hm;
      if(f==='X')continue;if(f==='T'){if(!S.title)S.title=v.trim();continue}if(f==='C'){if(!S.composer)S.composer=v.trim();continue}
      if(f==='M'){setMeter(v);continue}if(f==='L'){setLen(v);continue}
      if(f==='Q'){const m=v.match(/(\d+)\s*\/\s*(\d+)\s*=\s*(\d+)/)||v.match(/^\s*(\d+)\s*$/);if(m)S.bpm=m.length>2?Math.round(+m[3]*(+m[1]/+m[2])*4):+m[1];continue}
      if(f==='K'){setKey(v);inBody=true;continue}
      if(f==='V'){const id=v.trim().split(/\s+/)[0];if(firstVoice===null)firstVoice=id;curVoice=id;continue}
      if(f==='w'||f==='W')continue;
      if(!inBody)continue;
      continue;
    }
    if(!inBody||!line.trim())continue;
    if(curVoice!==null&&curVoice!==firstVoice)continue;
    if(unit===null)unit=(S.beats/S.beatType)<.75?1/16:1/8;
    let i=0;const L=line;
    const num=()=>{let s='';while(i<L.length&&/[0-9]/.test(L[i]))s+=L[i++];return s};
    const len=()=>{let n=num(),f=n?+n:1;if(L[i]==='/'){let k=0;while(L[i]==='/'){k++;i++}const d=num();f=f/(d?+d*Math.pow(2,k-1):Math.pow(2,k))}return f};
    while(i<L.length){
      const c=L[i];
      if(c===' '||c==='\t'||c==='\\'||c===')'){i++;continue}
      if(c==='"'){const j=L.indexOf('"',i+1);const sym=L.slice(i+1,j<0?L.length:j);i=j<0?L.length:j+1;if(sym&&!/^[\^_<>@]/.test(sym))S.chordSyms.push({t,sym:sym.replace(/b(?=[^a-z]|$)/,'♭').replace('#','♯')});continue}
      if(c==='!'||c==='+'){const j=L.indexOf(c,i+1);i=j<0?L.length:j+1;continue}
      if(c==='{'){const j=L.indexOf('}',i);i=j<0?L.length:j+1;continue}
      if(c==='['&&/[A-Za-z]:/.test(L.slice(i+1,i+3))){const j=L.indexOf(']',i);const fld=L.slice(i+1,j);i=j+1;const f=fld[0],v=fld.slice(2);if(f==='K')setKey(v);else if(f==='M')setMeter(v);else if(f==='L')setLen(v);continue}
      if(c==='['&&/[0-9]/.test(L[i+1])){i+=2;continue}
      if(c==='('&&/[0-9]/.test(L[i+1])){i++;const p=+num();let q={2:3,3:2,4:3,6:2,9:2}[p]||2,r=p;if(L[i]===':'){i++;const qq=num();if(qq)q=+qq;if(L[i]===':'){i++;const rr=num();if(rr)r=+rr}}tuplet={f:q/p,n:r};continue}
      if(c==='('){i++;continue}
      if(c==='|'||c===':'){let j=i;while(j<L.length&&/[|:\]\[]/.test(L[j])&&!(L[j]==='['&&/[0-9A-Za-z]/.test(L[j+1]||'')))j++;
        if(firstBar&&t>0){const bar=Math.round(S.beats*4/S.beatType*TPQ);if(t<bar)S.pickup=t}
        firstBar=false;measAcc={};barStart=t;i=Math.max(j,i+1);continue}
      if(c==='>'||c==='<'){let k=0;while(L[i]===c){k++;i++}const fac=1-Math.pow(.5,k);if(lastNote){const add=Math.round(lastNote.d*fac)*(c==='>'?1:-1);lastNote.d+=add;lastNote._end+=add;t+=add;broken=c==='>'?-fac:fac}continue}
      if(c==='-'){if(lastNote)lastNote.tie=true;i++;continue}
      if(c==='z'||c==='x'){i++;let f=len()*unit*4*TPQ;if(tuplet){f*=tuplet.f;if(--tuplet.n<=0)tuplet=null}if(broken!==null){f=f*(1+broken);broken=null}t+=Math.round(f);lastNote=null;continue}
      if(c==='Z'){i++;const n=num()||1;t+=Math.round(S.beats*4/S.beatType*TPQ)*+n;continue}
      if(c==='['||/[\^_=A-Ga-g]/.test(c)){
        const chord=c==='[';if(chord)i++;
        const pitches=[];let dur=null;
        do{
          let acc=null;while(L[i]==='^'||L[i]==='_'||L[i]==='='){const a=L[i]==='^'?1:L[i]==='_'?-1:0;acc=(acc===null||a===0)?a:acc+a;i++}
          const ch=L[i];if(!ch||!/[A-Ga-g]/.test(ch))break;i++;
          let Lx=LET.indexOf(ch.toUpperCase()),oct=ch===ch.toUpperCase()?4:5;
          while(L[i]==="'"){oct++;i++}while(L[i]===','){oct--;i++}
          const k=Lx+'_'+oct;let a=acc!==null?acc:(k in measAcc?measAcc[k]:ka[Lx]);if(acc!==null)measAcc[k]=acc;
          const f=len();if(dur===null)dur=f;
          pitches.push({L:Lx,acc:a,oct,midi:12*(oct+1)+NAT[Lx]+a});
          if(chord){while(L[i]===' ')i++}
        }while(chord&&i<L.length&&L[i]!==']');
        if(chord){i++;const f=len();if(f!==1||dur===null)dur=(dur||1)*f}
        if(!pitches.length){i++;continue}
        let d=dur*unit*4*TPQ;if(tuplet){d*=tuplet.f;if(--tuplet.n<=0)tuplet=null}if(broken!==null){d=d*(1+broken);broken=null}d=Math.round(d);
        const tied=lastNote&&lastNote.tie&&lastNote._end===t&&lastNote.midis.length===1&&lastNote.midis[0]===pitches[0].midi;
        if(tied){lastNote.d+=d;lastNote._end+=d;lastNote.tie=false}
        else{const n={t,d,midis:pitches.map(p=>p.midi),sp:pitches.map(p=>({L:p.L,acc:p.acc,oct:p.oct})),_end:t+d};S.parts[0].notes.push(n);lastNote=n}
        t+=d;continue;
      }
      i++;
    }
  }
  if(!S.parts[0].notes.length)throw new Error('No notes were found in this ABC text.');
  if(!S.chordSyms.length)S.chordSyms=null;
  return S;
}

/* ================= MusicXML ================= */
const KIND={major:'',minor:'m',augmented:'+',diminished:'°',dominant:'7','major-seventh':'maj7','minor-seventh':'m7','diminished-seventh':'°7','half-diminished':'ø7','augmented-seventh':'+7','major-minor':'m(maj7)','major-sixth':'6','minor-sixth':'m6','dominant-ninth':'9','major-ninth':'maj9','minor-ninth':'m9','suspended-fourth':'sus4','suspended-second':'sus2',power:'5',none:'N.C.'};
function parseMusicXML(text){
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.querySelector('parsererror'))throw new Error('This MusicXML file could not be read.');
  const root=doc.documentElement;if(root.nodeName==='score-timewise')throw new Error('This MusicXML is in the rare "timewise" layout. Export it again as standard (partwise) MusicXML.');
  const q=(el,s)=>{const x=el.querySelector(s);return x?x.textContent.trim():null};
  const S={title:q(root,'work > work-title')||q(root,'movement-title')||'',composer:q(root,'identification creator[type="composer"]')||'',fifths:0,mode:'major',beats:4,beatType:4,bpm:null,pickup:0,parts:[],chordSyms:[],source:'musicxml'};
  const names={};root.querySelectorAll('part-list score-part').forEach(sp=>names[sp.getAttribute('id')]=q(sp,'part-name')||sp.getAttribute('id'));
  let gotKey=false,gotTime=false;
  [...root.children].filter(e=>e.nodeName==='part').forEach((part,pi)=>{
    let div=1,t=0;const notes=[];let lastStart=0;const open={};
    const measures=[...part.children].filter(e=>e.nodeName==='measure');
    measures.forEach((m,mi)=>{
      const mStart=t;let maxT=t;
      for(const el of m.children){
        const n=el.nodeName;
        if(n==='attributes'){const d=q(el,'divisions');if(d)div=+d;
          if(!gotKey&&el.querySelector('key fifths')){S.fifths=+q(el,'key fifths');S.mode=(q(el,'key mode')||'major').toLowerCase()==='minor'?'minor':'major';gotKey=true}
          if(!gotTime&&el.querySelector('time beats')){S.beats=+String(q(el,'time beats')).split('+').reduce((a,b)=>a+ +b,0);S.beatType=+q(el,'time beat-type');gotTime=true}}
        else if(n==='backup'){t-=Math.round(+q(el,'duration')/div*TPQ)}
        else if(n==='forward'){t+=Math.round(+q(el,'duration')/div*TPQ);maxT=Math.max(maxT,t)}
        else if(n==='direction'||n==='sound'){const snd=n==='sound'?el:el.querySelector('sound');if(snd&&snd.getAttribute('tempo')&&!S.bpm)S.bpm=Math.round(+snd.getAttribute('tempo'))}
        else if(n==='harmony'&&pi===0){const st=q(el,'root root-step');if(st){const al=+(q(el,'root root-alter')||0),kind=el.querySelector('kind');const kt=kind?kind.getAttribute('text'):null,kv=kind?kind.textContent.trim():'major';
          const bs=q(el,'bass bass-step'),ba=+(q(el,'bass bass-alter')||0);const off=el.querySelector('offset')?Math.round(+q(el,'offset')/div*TPQ):0;
          const acc=a=>a>0?'♯':a<0?'♭':'';S.chordSyms.push({t:t+off,sym:st+acc(al)+(kt!==null?kt:(KIND[kv]??''))+(bs?'/'+bs+acc(ba):'')})}}
        else if(n==='note'){
          if(el.querySelector('grace'))continue;
          const dur=Math.round(+(q(el,'duration')||0)/div*TPQ),isChord=!!el.querySelector('chord');
          const start=isChord?lastStart:t;
          if(!el.querySelector('rest')&&el.querySelector('pitch')){
            const step=q(el,'pitch step'),alter=Math.round(+(q(el,'pitch alter')||0)),oct=+q(el,'pitch octave');
            const Lx=LET.indexOf(step),midi=12*(oct+1)+NAT[Lx]+alter;
            const voice=q(el,'voice')||'1',staff=q(el,'staff')||'1';
            const ties=[...el.querySelectorAll('tie')].map(x=>x.getAttribute('type'));
            const key=midi+'|'+voice+'|'+staff;
            if(ties.includes('stop')&&open[key]&&open[key].t+open[key].d===start){open[key].d+=dur;if(!ties.includes('start'))delete open[key]}
            else{const nn={t:start,d:dur,midis:[midi],sp:[{L:Lx,acc:alter,oct}],voice,staff};notes.push(nn);if(ties.includes('start'))open[key]=nn}
          }
          if(!isChord){lastStart=t;t+=dur;maxT=Math.max(maxT,t)}
        }
      }
      t=Math.max(t,maxT);
      if(mi===0&&pi===0){const bar=Math.round(S.beats*4/S.beatType*TPQ),len=t-mStart;if(m.getAttribute('implicit')==='yes'||(len>0&&len<bar))S.pickup=len}
    });
    if(notes.length)S.parts.push({name:names[part.getAttribute('id')]||'Part '+(pi+1),notes});
  });
  if(!S.parts.length)throw new Error('No notes were found in this MusicXML file.');
  if(!S.chordSyms.length)S.chordSyms=null;
  return S;
}

/* ================= .mxl (zip) ================= */
async function unzip(buf){
  const u8=new Uint8Array(buf),dv=new DataView(buf);
  let eocd=-1;for(let i=u8.length-22;i>=Math.max(0,u8.length-66000);i--)if(dv.getUint32(i,true)===0x06054b50){eocd=i;break}
  if(eocd<0)throw new Error('This compressed score (.mxl) could not be opened.');
  const n=dv.getUint16(eocd+10,true);let p=dv.getUint32(eocd+16,true);const files={};
  for(let k=0;k<n;k++){
    const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
    const name=new TextDecoder().decode(u8.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
    files[name]={method,csize,off};
  }
  const read=async name=>{const f=files[name];if(!f)return null;const lnl=dv.getUint16(f.off+26,true),lxl=dv.getUint16(f.off+28,true);const data=u8.subarray(f.off+30+lnl+lxl,f.off+30+lnl+lxl+f.csize);
    if(f.method===0)return new TextDecoder().decode(data);
    if(typeof DecompressionStream==='undefined')throw new Error('This browser is too old to open compressed .mxl files. Update iOS/Safari, or export uncompressed MusicXML (.musicxml).');
    const ds=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return await new Response(ds).text()};
  let rootFile=null;const cont=await read('META-INF/container.xml');
  if(cont){const m=cont.match(/full-path="([^"]+)"/);if(m)rootFile=m[1]}
  if(!rootFile)rootFile=Object.keys(files).find(f=>!f.startsWith('META-INF')&&/\.(xml|musicxml)$/i.test(f));
  const x=rootFile&&await read(rootFile);if(!x)throw new Error('No score was found inside this .mxl file.');
  return x;
}

/* ================= MIDI ================= */
function parseMIDI(buf){
  const dv=new DataView(buf);let p=0;
  const str=n=>{let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(dv.getUint8(p+i));p+=n;return s};
  if(str(4)!=='MThd')throw new Error('This is not a MIDI file.');
  const hl=dv.getUint32(p);p+=4;const ntr=dv.getUint16(p+2),division=dv.getUint16(p+4);p+=hl;
  if(division&0x8000)throw new Error('This MIDI file uses SMPTE timing, which is not supported.');
  const S={title:'',composer:'',fifths:0,mode:'major',beats:4,beatType:4,bpm:null,pickup:0,parts:[],chordSyms:null,source:'midi'};
  let gotTS=false,gotKS=false;const byCh={};
  for(let tr=0;tr<ntr&&p<buf.byteLength;tr++){
    if(str(4)!=='MTrk')break;const len=dv.getUint32(p);p+=4;const end=p+len;let t=0,run=0,name='';const on={};const notes=[];
    const vlq=()=>{let v=0,b;do{b=dv.getUint8(p++);v=(v<<7)|(b&0x7f)}while(b&0x80);return v};
    while(p<end){
      t+=vlq();let st=dv.getUint8(p);if(st&0x80){p++;if(st<0xF0)run=st}else st=run;
      if(st===0xFF){const ty=dv.getUint8(p++),l=vlq();const d0=p;
        if(ty===0x03||ty===0x01&&!S.title){const s=new TextDecoder().decode(new Uint8Array(buf,d0,l));if(ty===0x03)name=name||s}
        if(ty===0x51&&!S.bpm)S.bpm=Math.round(60000000/((dv.getUint8(d0)<<16)|(dv.getUint8(d0+1)<<8)|dv.getUint8(d0+2)));
        if(ty===0x58&&!gotTS){S.beats=dv.getUint8(d0);S.beatType=Math.pow(2,dv.getUint8(d0+1));gotTS=true}
        if(ty===0x59&&!gotKS){S.fifths=dv.getInt8(d0);S.mode=dv.getUint8(d0+1)?'minor':'major';gotKS=true}
        p=d0+l;continue}
      if(st===0xF0||st===0xF7){const l=vlq();p+=l;continue}
      const type=st&0xF0,ch=st&15;
      if(type===0x90||type===0x80){const nn=dv.getUint8(p),v=dv.getUint8(p+1);p+=2;const k=ch+'_'+nn;
        if(type===0x90&&v>0){if(on[k])notes.push({t:on[k],e:t,m:nn,ch});on[k]=t}
        else if(on[k]!==undefined){notes.push({t:on[k],e:t,m:nn,ch});delete on[k]}}
      else if(type===0xC0||type===0xD0)p+=1;else p+=2;
    }
    p=end;
    notes.forEach(n=>{if(n.ch===9)return;const key=tr+'_'+n.ch;(byCh[key]=byCh[key]||{name:name||('Part '+(Object.keys(byCh).length+1)),notes:[]}).notes.push(n)});
  }
  const q=x=>{const a=Math.round(x*TPQ/division);const g12=Math.round(a/12)*12,g16=Math.round(a/16)*16;return Math.abs(a-g16)+2<Math.abs(a-g12)?g16:g12};
  Object.values(byCh).forEach(pt=>{const ns=pt.notes.map(n=>{const t=q(n.t);let d=q(n.e)-t;if(d<12)d=12;return {t,d,midis:[n.m]}}).sort((a,b)=>a.t-b.t||b.midis[0]-a.midis[0]);if(ns.length)S.parts.push({name:pt.name,notes:ns})});
  if(!S.parts.length)throw new Error('No notes were found in this MIDI file.');
  if(!gotKS){const k=detectKey(S.parts.flatMap(p=>p.notes));S.fifths=k.fifths;S.mode=k.mode;S.keyGuessed=true}
  return S;
}

/* ================= key detection (Krumhansl-Schmuckler) ================= */
function detectKey(notes){
  const w=new Array(12).fill(0);notes.forEach(n=>n.midis.forEach(m=>w[pcOf(m)]+=n.d||1));
  const MA=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MI=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const corr=(a,b)=>{const ma=a.reduce((x,y)=>x+y)/12,mb=b.reduce((x,y)=>x+y)/12;let n=0,da=0,db=0;for(let i=0;i<12;i++){n+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2}return n/Math.sqrt(da*db||1)};
  let best={r:-2};for(let t=0;t<12;t++)for(const [prof,mode] of [[MA,'major'],[MI,'minor']]){const rot=prof.map((_,i)=>prof[(i-t+12)%12]);const r=corr(w,rot);if(r>best.r)best={r,t,mode}}
  return {fifths:NOTE.bestFifthsFor(best.t,best.mode),mode:best.mode};
}

/* ================= harmony ================= */
const TPL={'':[0,4,7],m:[0,3,7],'°':[0,3,6],'+':[0,4,8],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],'ø7':[0,3,6,10],'°7':[0,3,6,9],sus4:[0,5,7]};
const STEPS={0:0,3:2,4:2,5:3,6:4,7:4,8:4,9:6,10:6,11:6};
function segLen(S){const bar=Math.round(S.beats*4/S.beatType*TPQ);if(S.beats===4&&S.beatType===4||S.beats===2&&S.beatType===2)return bar/2;return bar}
function segments(S,end){const bar=Math.round(S.beats*4/S.beatType*TPQ),sl=segLen(S),out=[];let t=0;if(S.pickup){out.push([0,S.pickup]);t=S.pickup}while(t<end){out.push([t,Math.min(end,t+sl)]);t+=sl;if(sl<bar&&t%bar!==(S.pickup%bar)&&false)break}return out}
function weights(notes,a,b){const w=new Array(12).fill(0);let bass=null,bt=1e9;notes.forEach(n=>{const s=Math.max(a,n.t),e=Math.min(b,n.t+n.d);if(e<=s)return;n.midis.forEach(m=>{w[pcOf(m)]+=(e-s)*(n.t>=a&&(n.t-a)%TPQ===0?1.3:1);if(m<bt||(m===bt&&n.t<bass.t)){bt=m;bass={m,t:n.t}}})});return {w,bass:bass?pcOf(bass.m):null}}
function analyse(notes,S,end){
  const segs=segments(S,end),out=[];
  segs.forEach(([a,b])=>{const {w,bass}=weights(notes,a,b);const tot=w.reduce((x,y)=>x+y,0);if(tot===0){out.push(null);return}
    let best=null;for(let r=0;r<12;r++)for(const [q,iv] of Object.entries(TPL)){const set=new Set(iv.map(x=>(r+x)%12));let inn=0,outw=0,miss=0;for(let i=0;i<12;i++){if(set.has(i))inn+=w[i];else outw+=w[i]}iv.forEach(x=>{if(w[(r+x)%12]===0)miss++});
      let sc=(inn-0.7*outw)/tot-0.12*miss-(iv.length>3?0.08:0)-(q==='+'||q==='°7'||q==='sus4'?0.06:0)+(bass===r?0.1:0)+(w[r]>0?0.05:0);
      if(!best||sc>best.sc)best={sc,r,q,bass}}
    out.push(best)});
  return finishChords(out,segs,S);
}
function finishChords(list,segs,S){
  const res=[];list.forEach((c,i)=>{if(!c)return;const prev=res[res.length-1];if(prev&&prev.r===c.r&&prev.q===c.q){prev.e=segs[i][1];return}res.push({t:segs[i][0],e:segs[i][1],r:c.r,q:c.q,bass:c.bass,guess:c.guess})});
  return res.map(c=>chordObj(c,S));
}
function chordObj(c,S){
  const rs=NOTE.spellMidi(60+c.r,S.fifths),root=NOTE.spName(rs);
  let sym=root+(c.q===''?'':c.q);
  if(c.bass!==null&&c.bass!==undefined&&c.bass!==c.r&&TPL[c.q].some(x=>(c.r+x)%12===c.bass))sym+='/'+NOTE.spName(NOTE.spellMidi(60+c.bass,S.fifths));
  return {t:c.t,e:c.e,sym,r:c.r,q:c.q,roman:roman(c,S)};
}
function roman(c,S){
  const t=NOTE.tonicOf(S.fifths,S.mode),rs=NOTE.spellMidi(60+c.r,S.fifths);
  const deg=((rs.L-t.L)%7+7)%7,R=['I','II','III','IV','V','VI','VII'][deg];
  const exp=S.mode==='minor'?[0,2,3,5,7,8,10][deg]:[0,2,4,5,7,9,11][deg];const diff=pcOf(c.r-t.pc-exp);
  const pre=diff===1?'♯':diff===11?'♭':'';
  const low=['m','°','m7','ø7','°7'].includes(c.q);
  return pre+(low?R.toLowerCase():R)+({'°':'°','+':'+','7':'7',maj7:'maj7',m7:'7','ø7':'ø7','°7':'°7',sus4:'sus4'}[c.q]||'');
}
function parseSym(sym,S){
  const m=String(sym).replace('♯','#').replace('♭','b').match(/^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?/);if(!m)return null;
  const r=pcOf(NAT[LET.indexOf(m[1])]+(m[2]==='#'?1:m[2]==='b'?-1:0));let s=m[3].trim(),q='';
  if(/^(m7b5|ø)/.test(s))q='ø7';else if(/^(dim7|°7|o7)/.test(s))q='°7';else if(/^(dim|°|o)/.test(s))q='°';else if(/^(aug|\+)/.test(s))q='+';
  else if(/^(maj7|M7|Δ|maj9)/.test(s))q='maj7';else if(/^(m7|min7|-7|m9|m11)/.test(s))q='m7';else if(/^(m|min|-)/.test(s))q='m';else if(/^sus/.test(s))q='sus4';else if(/^(7|9|11|13)/.test(s))q='7';
  const bass=m[4]?pcOf(NAT[LET.indexOf(m[4])]+(m[5]==='#'?1:m[5]==='b'?-1:0)):null;
  return {r,q,bass};
}
/* suggest chords for a melody alone: best path through the key's main chords */
function harmonize(mel,S,end){
  const segs=segments(S,end),minor=S.mode==='minor',t=NOTE.tonicOf(S.fifths,S.mode).pc;
  const C=minor?[['i',0,'m'],['iv',5,'m'],['V',7,''],['V7',7,'7'],['VI',8,''],['III',3,''],['ii°',2,'°'],['VII',10,'']]:[['I',0,''],['IV',5,''],['V',7,''],['V7',7,'7'],['vi',9,'m'],['ii',2,'m'],['iii',4,'m']];
  const prior={I:{IV:.3,V:.3,vi:.2,ii:.15,I:.25},IV:{V:.35,I:.3,ii:.15,V7:.3,IV:.2},V:{I:.45,vi:.2,V:.25,V7:.2},V7:{I:.5,vi:.2},vi:{ii:.3,IV:.3,V:.2,vi:.15},ii:{V:.45,V7:.4,ii:.1},iii:{vi:.35,IV:.3},
    i:{iv:.3,V:.3,VI:.25,i:.25,'ii°':.1},iv:{V:.4,i:.25,V7:.3,iv:.15},VI:{iv:.25,V:.25,'ii°':.2,III:.1},III:{VI:.3,iv:.2},'ii°':{V:.45,V7:.4},VII:{III:.4,i:.2}};
  const fit=segs.map(([a,b])=>{const {w}=weights(mel,a,b),tot=w.reduce((x,y)=>x+y,0)||1;return C.map(([,o,q])=>{const set=new Set(TPL[q].map(x=>(t+o+x)%12));let s=0;for(let i=0;i<12;i++)s+=set.has(i)?w[i]:-0.8*w[i];return s/tot})});
  const N=segs.length;if(!N)return [];
  let V=C.map((c,j)=>fit[0][j]+(j===0?.4:0)),back=[];
  for(let i=1;i<N;i++){const nv=[],bk=[];C.forEach((c,j)=>{let bs=-1e9,bi=0;C.forEach((p,k)=>{const tr=Math.log(((prior[p[0]]||{})[c[0]]||.05)+.05);const s=V[k]+tr*.5;if(s>bs){bs=s;bi=k}});let f=fit[i][j];if(i===N-1)f+=j===0?1.2:-.6;if(i===N-2&&(c[0]==='V'||c[0]==='V7'))f+=.2;nv.push(bs+f);bk.push(bi)});V=nv;back.push(bk)}
  let j=V.indexOf(Math.max(...V));const path=[j];for(let i=N-2;i>=0;i--){j=back[i][j];path.unshift(j)}
  return finishChords(path.map(j=>({r:(t+C[j][1])%12,q:C[j][2],bass:null,guess:true})),segs,S);
}
function voicing(c,S){
  const rs=NOTE.spellMidi(48+c.r,S.fifths);let rm=NOTE.spMidi(rs);while(rm<41)rm+=12;while(rm>52)rm-=12;
  const r0={L:rs.L,acc:rs.acc,oct:Math.floor((rm-rs.acc-NAT[rs.L])/12)-1};
  const mk=(semi,step,base)=>{const m=base+semi,s=r0.oct*7+r0.L+step,L2=s%7,o2=Math.floor(s/7),a=m-(12*(o2+1)+NAT[L2]);return {midi:m,sp:{L:L2,acc:a,oct:o2}}};
  const tones=[{midi:rm,sp:r0}];
  const up=TPL[c.q].slice(1).map(x=>{let semi=x+12;const t=mk(semi,STEPS[x]+7,rm);return t});
  if(c.q!=='sus4'&&TPL[c.q].length===3)up.unshift({midi:rm+12,sp:{L:r0.L,acc:r0.acc,oct:r0.oct+1}});
  up.forEach(x=>{while(x.midi>=60){x.midi-=12;x.sp=Object.assign({},x.sp,{oct:x.sp.oct-1})}while(x.midi<48||x.midi<=rm){x.midi+=12;x.sp=Object.assign({},x.sp,{oct:x.sp.oct+1})}});
  const all=tones.concat(up).sort((a,b)=>a.midi-b.midi).filter((x,i,arr)=>i===0||x.midi!==arr[i-1].midi);
  return all;
}

/* ================= audio → melody ================= */
async function decodeAudio(buf){
  const AC=window.AudioContext||window.webkitAudioContext;const tmp=SB.audio();
  const ab=await new Promise((res,rej)=>{try{const p=tmp.decodeAudioData(buf.slice(0),res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}});
  const sr=22050,len=Math.min(ab.duration,90);const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const off=new OAC(1,Math.ceil(len*sr),sr),src=off.createBufferSource();src.buffer=ab;src.connect(off.destination);src.start(0);
  const out=await new Promise((res,rej)=>{const p=off.startRendering();if(p&&p.then)p.then(res,rej);else off.oncomplete=e=>res(e.renderedBuffer)});
  return {data:out.getChannelData(0),sr,cut:ab.duration>90};
}
async function trackAudio(data,sr,progress){
  let peak=0;for(let i=0;i<data.length;i+=4)peak=Math.max(peak,Math.abs(data[i]));const g=peak>0?.9/peak:1;
  const N=1024,H=441,frames=[];const buf=new Float32Array(N);
  for(let s=0;s+N<data.length;s+=H){
    for(let i=0;i<N;i++)buf[i]=data[s+i]*g;
    const f=SB.detect(buf,sr);frames.push({t:s/sr,m:f>65&&f<1400?69+12*Math.log2(f/440):null});
    if(frames.length%120===0){progress&&progress(s/data.length);await new Promise(r=>setTimeout(r,0))}
  }
  return frames;
}
function framesToNotes(frames){
  const r=frames.map(f=>f.m===null?null:Math.round(f.m));
  const med=r.map((_,i)=>{const w=r.slice(Math.max(0,i-2),i+3).filter(x=>x!==null);if(r[i]===null&&w.length<3)return null;if(!w.length)return null;w.sort((a,b)=>a-b);return w[Math.floor(w.length/2)]});
  const notes=[];let cur=null,gap=0;
  med.forEach((m,i)=>{const t=frames[i].t;
    if(m===null){gap++;if(cur&&gap>2){notes.push(cur);cur=null}return}
    if(cur&&m===cur.m&&gap<=2){cur.e=t;gap=0;return}
    if(cur)notes.push(cur);cur={m,s:t,e:t};gap=0});
  if(cur)notes.push(cur);
  return notes.map(n=>({s:n.s,e:n.e+0.02,m:n.m})).filter(n=>n.e-n.s>=0.07);
}
function notesToScore(raw,bpm,t0,title){
  if(!raw.length)throw new Error('No clear notes were heard. Sing louder or closer, one note at a time, in a quiet room.');
  let auto=!bpm;
  if(!bpm){const ioi=[];for(let i=1;i<raw.length;i++)ioi.push(raw[i].s-raw[i-1].s);ioi.sort((a,b)=>a-b);const m=ioi.length?ioi[Math.floor(ioi.length/2)]:.5;bpm=m<.32?30/m:60/m;bpm=Math.round(Math.max(50,Math.min(150,bpm)))}
  const q=60/bpm,grid=bpm<80?12:24,start=t0!==undefined&&t0!==null?t0:raw[0].s;
  const ev=[];raw.forEach((n,i)=>{let t=Math.round((n.s-start)/q*TPQ/grid)*grid;if(t<0)t=0;let e=Math.round((n.e-start)/q*TPQ/grid)*grid;if(e<=t)e=t+grid;
    if(ev.length&&ev[ev.length-1].t===t){if(n.e-n.s>ev[ev.length-1]._len){ev[ev.length-1].midis=[n.m]}return}
    ev.push({t,d:e-t,midis:[n.m],_len:n.e-n.s})});
  ev.forEach((e,i)=>{if(i+1<ev.length){const nx=ev[i+1].t;if(e.t+e.d>nx)e.d=nx-e.t;if(nx-(e.t+e.d)<grid)e.d=nx-e.t}});
  const S={title:title||'Your tune',composer:'',beats:4,beatType:4,bpm,pickup:0,parts:[{name:'Melody',notes:ev}],chordSyms:null,source:'audio',draft:true,autoTempo:auto};
  const k=detectKey(ev);S.fifths=k.fifths;S.mode=k.mode;return S;
}

/* ================= loading ================= */
const BLOCKED=[[/youtube\.com|youtu\.be/i,'YouTube'],[/spotify\.com/i,'Spotify'],[/music\.apple\.com|itunes\.apple/i,'Apple Music'],[/soundcloud\.com/i,'SoundCloud'],[/tiktok\.com/i,'TikTok'],[/instagram\.com|facebook\.com/i,'Instagram/Facebook'],[/deezer\.com|tidal\.com/i,'that streaming service']];
function sniff(u8,text){
  if(u8[0]===0x4D&&u8[1]===0x54&&u8[2]===0x68&&u8[3]===0x64)return 'midi';
  if(u8[0]===0x50&&u8[1]===0x4B)return 'mxl';
  if(u8[0]===0x25&&u8[1]===0x50&&u8[2]===0x44&&u8[3]===0x46)return 'pdf';
  const h=String.fromCharCode(...u8.slice(0,12));
  if((u8[0]===0xFF&&u8[1]===0xD8)||h.startsWith('\x89PNG')||h.startsWith('GIF8')||(h.startsWith('RIFF')&&h.slice(8,12)==='WEBP')||(h.slice(4,8)==='ftyp'&&/^(hei|hev|mif|msf|avi)/.test(h.slice(8,11))))return 'image';
  if(h.startsWith('ID3')||(u8[0]===0xFF&&(u8[1]&0xE0)===0xE0)||h.startsWith('RIFF')||h.startsWith('fLaC')||h.startsWith('OggS')||h.slice(4,8)==='ftyp')return 'audio';
  if(/<score-partwise|<score-timewise/.test(text.slice(0,4000)))return 'musicxml';
  if(/^\s*</.test(text)&&/<html|<!doctype html/i.test(text.slice(0,2000)))return 'html';
  if(/(^|\n)\s*K:/.test(text)&&/(^|\n)\s*(X|T|M|L):/.test(text))return 'abc';
  if(/(^|\n)\s*K:/.test(text))return 'abc';
  return 'unknown';
}
function fixUrl(u){
  u=u.trim();if(!/^https?:\/\//i.test(u))u='https://'+u;
  let m=u.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/);if(m)return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
  m=u.match(/drive\.google\.com\/file\/d\/([^/]+)/);if(m)return `https://drive.google.com/uc?export=download&id=${m[1]}`;
  if(/dropbox\.com/.test(u))return u.replace(/[?&]dl=0/,'').replace('www.dropbox.com','dl.dropboxusercontent.com');
  return u;
}
async function fetchBytes(url){
  const tries=[url,'https://api.allorigins.win/raw?url='+encodeURIComponent(url),'https://corsproxy.io/?url='+encodeURIComponent(url)];let last;
  for(const u of tries){try{const r=await fetch(u,{redirect:'follow'});if(!r.ok){last=new Error('HTTP '+r.status);continue}return {buf:await r.arrayBuffer(),via:u===url?'direct':'proxy'}}catch(e){last=e}}
  throw new Error('That web page would not let SingBack read it'+(last&&/HTTP/.test(last.message)?' ('+last.message+')':'')+'. Download the file to your phone or computer, then use “Open a file”.');
}
async function loadBytes(buf,name,depth){
  const u8=new Uint8Array(buf),text=new TextDecoder().decode(u8.slice(0,Math.min(u8.length,4e6)));
  const kind=/\.(mid|midi|kar)$/i.test(name||'')?'midi':/\.mxl$/i.test(name||'')?'mxl':/\.(jpe?g|png|heic|heif|webp|gif|avif)$/i.test(name||'')?'image':sniff(u8,text);
  if(kind==='image')return readPicture(buf,name,'photo');
  if(kind==='midi')return parseMIDI(buf);
  if(kind==='mxl')return parseMusicXML(await unzip(buf));
  if(kind==='musicxml')return parseMusicXML(text);
  if(kind==='abc')return parseABC(text);
  if(kind==='audio'&&$('scKind').value==='song'&&SB.listen){status('Listening to the recording… this can take a few seconds.');const a=await decodeAudio(buf);const S=await SB.listen.analyseBuffer(a.data,a.sr,(name||'Recording').replace(/^.*\//,'').replace(/\.[^.]+$/,''),p=>status(`Listening to the recording… ${Math.round(p*100)}%`));if(a.cut)S.note+=' Only the first 90 seconds were used.';return S}
  if(kind==='audio'){status('Listening to the recording… this can take a few seconds.');const a=await decodeAudio(buf);const fr=await trackAudio(a.data,a.sr,p=>status(`Listening to the recording… ${Math.round(p*100)}%`));const S=notesToScore(framesToNotes(fr),null,null,(name||'Recording').replace(/\.[^.]+$/,''));if(a.cut)S.note='Only the first 90 seconds were used.';return S}
  if(kind==='pdf')return readPicture(buf,name,'pdf');
  if(kind==='html'){
    const abc=text.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'\n').replace(/&quot;/g,'"').replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&#39;/g,"'");
    const m=abc.match(/(^|\n)X:\s*\d+[\s\S]*?\nK:[^\n]*\n[\s\S]*?(?=\n\s*\n|\nX:|$)/);
    if(m)return parseABC(m[0]);
    if(depth<1&&name){const links=[...text.matchAll(/href=["']([^"']+\.(?:mxl|musicxml|xml|mid|midi|abc))(?:\?[^"']*)?["']/gi)].map(x=>x[1]);
      if(links.length){const u=new URL(links[0].replace(/&amp;/g,'&'),name).href;status('Found a score file on the page. Opening it…');const r=await fetchBytes(u);return loadBytes(r.buf,u,depth+1)}}
    throw new Error('This page has no score that SingBack can read. Look on the page for a MusicXML, MIDI or ABC download, and paste that link instead.');
  }
  throw new Error('SingBack can\'t read this kind of file. It reads MusicXML (.musicxml, .xml, .mxl), MIDI (.mid), ABC notation, and recordings (.mp3, .m4a, .wav).');
}
/* ================= photos, scans and PDFs: the score reader =================
   Pictures of music have no notes inside, so they go to the SingBack score reader
   (reader/ in this repo), which reads them three times and marks the bars it is unsure of. */
const READER_DEFAULT=window.SB_READER||'';
function readerUrl(){return (store.get('readerUrl','')||READER_DEFAULT).replace(/\/+$/,'')}
(()=>{const q=new URLSearchParams(location.search).get('reader');if(q&&/^https:\/\//.test(q))store.set('readerUrl',q)})();
const PHOTO_MSG='<b>Reading notes from photos and PDFs isn’t switched on yet.</b> The score reader that does it is not connected. Until it is: scan the page with a sheet-music scanning app (for example PlayScore 2 or Sheet Music Scanner), export <b>MusicXML</b> (or MIDI), and open that file here with “Open a file”.';
async function readPicture(buf,name,what){
  const url=readerUrl();if(!url)throw new Error(PHOTO_MSG);
  const fd=new FormData();fd.append('file',new Blob([buf]),(name||'score').replace(/^.*\//,'')||'score');
  if($('scCareful').checked)fd.append('strict','1');
  const ctl=new AbortController(),t0=Date.now(),kill=setTimeout(()=>ctl.abort(),8*60e3);
  const tick=setInterval(()=>status(`Reading the music from the ${what==='pdf'?'PDF':'photo'}… ${Math.round((Date.now()-t0)/1000)} s. This takes about 30–60 seconds a page, or longer the first time in a while. Keep this page open.`),1000);
  status(`Sending the ${what==='pdf'?'PDF':'photo'} to the score reader…`);
  let r;
  try{
    const key=store.get('readerKey','');
    const res=await fetch(url+'/read',{method:'POST',body:fd,signal:ctl.signal,headers:key?{'X-Api-Key':key}:{}});
    if(!res.ok){let m='';try{m=(await res.json()).detail||''}catch(e){}throw new Error(m||`The score reader answered with an error (${res.status}). Try again in a minute.`)}
    r=await res.json();
  }catch(e){if(e.name==='AbortError')throw new Error('The score reader took too long. Try one page at a time, or a smaller photo.');if(e instanceof TypeError)throw new Error('SingBack couldn’t reach the score reader. Check your internet connection and try again. If it keeps happening, the reader may be starting up: wait a minute and try again.');throw e}
  finally{clearTimeout(kill);clearInterval(tick)}
  if(!r.ok)throw new Error((r.error||'No music was found on this page.')+' Tips: photograph the whole page from straight above, in good even light, with the page flat and filling the picture.');
  const S=parseMusicXML(r.musicxml);
  if(!S.title||/^(score|untitled)$/i.test(S.title))S.title=(name||'').replace(/^.*\//,'').replace(/\.[^.]+$/,'').replace(/^(IMG|PXL|image)[_-]?\d*$/i,'')||'Score from a photo';
  if(S.parts.length>1&&S.parts.every(p=>/^(voice|piano|part ?\d*)?$/i.test(p.name||'')))S.parts.forEach((p,i)=>p.name=`Staff ${i+1}${i===0?' (top)':i===S.parts.length-1?' (bottom)':''}`);
  S.source='photo';S.what=what;S.summary=r.summary||{};
  S.flags=(r.bars||[]).filter(b=>b.status==='doubtful').map(b=>({part:b.staff-1,k:b.bar-1,reasons:b.reasons||[]}));
  return S;
}
async function openLink(raw){
  const v=raw.trim();if(!v)return;
  if(!/^https?:|^www\.|^[\w-]+\.[a-z]{2,}\//i.test(v)){if(/K:/.test(v))return done(parseABC(v));throw new Error('Paste a link starting with https://, or ABC music text (it has lines like “K:G”).')}
  if(/youtube\.com|youtu\.be/i.test(v)&&SB.listen){status('');SB.listen.openYouTube(v);return}
  const b=BLOCKED.find(([re])=>re.test(v));
  if(b)throw new Error(`SingBack can't copy the sound out of ${b[1]} links (the service doesn't allow it). Instead: play the song on another device or speaker and tap “Listen to music playing” below, or open a MusicXML, MIDI or ABC file of the piece.`);
  if(/musescore\.com/i.test(v))throw new Error('MuseScore.com pages need a signed-in download. On MuseScore, use Download → MusicXML (or MIDI), then open that file here with “Open a file”.');
  const url=fixUrl(v);status('Fetching…');
  const r=await fetchBytes(url);return done(await loadBytes(r.buf,url,0));
}

/* ================= view ================= */
const back=`<button class="icon" data-go="home" aria-label="Back to home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
const sec=document.createElement('section');sec.id='score';sec.className='screen';
const EX=[['samples/ode-to-joy.musicxml','Ode to Joy (MusicXML, 2 parts)'],['samples/amazing-grace.abc','Amazing Grace (ABC with chords)'],['samples/ode-to-joy.mid','Ode to Joy (MIDI)']];
sec.innerHTML=`<div class="row" style="margin-bottom:12px">${back}<h1 style="font-size:26px">Open a score</h1></div>
<div style="display:grid;gap:14px;max-width:900px">
<div class="card" style="display:grid;gap:10px"><b>Paste a link or music text</b>
<textarea class="field" id="scIn" rows="3" placeholder="https://… link to a MusicXML, MIDI or ABC file, or a page that has ABC music. You can also paste ABC text." style="min-height:84px"></textarea>
<div class="xbtns"><button class="pri" id="scGo">Open</button><button class="btn" id="scFileBtn">Open a file</button><button class="btn" id="scPicBtn">Photo or PDF of a score</button></div><div class="xbtns"><button class="btn" id="scRecBtn">Sing or hum a tune</button><button class="btn" id="scLsBtn">Listen to music playing</button></div>
<label class="small row" style="gap:6px;flex-wrap:wrap">Recordings you open are<select id="scKind"><option value="voice">one voice or instrument</option><option value="song">a full song (band, piano, choir)</option></select></label>
<label class="small row" style="gap:6px"><input type="checkbox" id="scCareful">Extra careful photo reading (slower, marks more bars to check)</label>
<input type="file" id="scFile" hidden accept=".musicxml,.xml,.mxl,.mid,.midi,.kar,.abc,.txt,audio/*,.mp3,.m4a,.wav,image/*,.heic,.heif,.pdf,application/pdf">
<input type="file" id="scPic" hidden accept="image/*,.heic,.heif,.pdf,application/pdf">
<div class="small" id="scDropHint">You can also drag a file onto this page.</div>
<div id="scStatus" class="small" aria-live="polite"></div></div>
<div id="scRec" class="card" hidden style="display:grid;gap:10px"></div>
<div id="scYT" class="card" hidden style="display:grid;gap:10px"></div>
<div id="scLs" class="card" hidden style="display:grid;gap:10px"></div>
<div class="card" style="display:grid;gap:8px"><b>Try an example</b><div class="chips">${EX.map(([u,l])=>`<button class="chip" data-scx="${u}">${l}</button>`).join('')}</div></div>
<div class="note"><b>What works:</b> MusicXML (.musicxml, .xml, .mxl) from MuseScore, Sibelius, Finale, Dorico, Noteflight or IMSLP, MIDI files, ABC tunes (for example from abcnotation.com or thesession.org), and recordings of one voice or instrument (mp3, m4a, wav).<br><br><b>YouTube links:</b> the video plays here, SingBack searches free score libraries for the piece, and it can listen while the video plays to write down the tune, chords and key.<br><br><b>Spotify, Apple Music and other apps:</b> play the song on another device or speaker and use “Listen to music playing”.<br><br><b>Limits:</b> music heard from a full band is written down as a draft: chords and key are usually close, the tune is a rough guide. <br><br><b>Photos and PDFs of sheet music</b> (printed music, not handwritten): tap “Photo or PDF of a score”. On a phone or tablet you can take the photo right away or pick one; on a computer pick the file. The score reader reads each page three times and compares the readings; any bar it is unsure of is marked in yellow for you to check against your page. A page takes about 30–60 seconds. Photo reading uses the open-source reader <a href="https://github.com/liebharc/homr" target="_blank" rel="noopener">homr</a>.</div>
<details class="small"><summary>Score reader settings</summary><div style="display:grid;gap:6px;margin-top:6px"><label>Reader address<input class="field" id="scReaderUrl" placeholder="https://…" inputmode="url"></label><label>Reader key (if it has one)<input class="field" id="scReaderKey" autocomplete="off"></label><button class="btn" id="scReaderSave">Save</button></div></details>
</div>`;
const sv=document.createElement('section');sv.id='scoreview';sv.className='screen';
sv.innerHTML=`<div class="row sp" style="margin-bottom:10px"><button class="icon" data-go="score" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div style="text-align:center;flex:1"><h1 style="font-size:20px" id="svTitle"></h1><div class="small" id="svSub"></div></div><span style="width:44px"></span></div>
<div style="display:grid;gap:12px;max-width:1040px;margin:0 auto">
<div id="svNote"></div>
<div class="card" style="display:grid;gap:10px;position:sticky;top:0;z-index:5;padding:12px">
<div class="xbtns"><button class="pri" id="svPlay" style="min-height:48px">▶ Play</button><button class="btn" id="svStop">■ Stop</button></div>
<div class="row" style="flex-wrap:wrap;gap:8px 14px"><label class="small row" style="gap:6px">Play<select id="svWhat"><option value="both">melody and chords</option><option value="mel">melody only</option><option value="ch">chords only</option></select></label>
<label class="small row" style="gap:6px">Speed<select id="svSpeed"><option value="0.5">50%</option><option value="0.75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option></select></label>
<label class="small row" style="gap:6px">Sound<select id="svInst"></select></label></div></div>
<div class="card" style="display:grid;gap:10px;padding:12px">
<div class="row" style="flex-wrap:wrap;gap:8px 14px">
<label class="small row" style="gap:6px" id="svPartW">Melody from<select id="svPart"></select></label>
<label class="small row" style="gap:6px">Names<select id="svLabels"><option value="solfege">Solfège</option><option value="letters">Letters</option><option value="none">None</option></select></label>
<label class="small row" style="gap:6px">Key<span class="row" style="gap:4px"><button class="btn" id="svDown" style="min-height:36px;padding:0 12px" aria-label="Transpose down">−</button><span id="svKey" style="min-width:86px;text-align:center"></span><button class="btn" id="svUp" style="min-height:36px;padding:0 12px" aria-label="Transpose up">+</button></span></label>
<label class="small row" style="gap:6px"><input type="checkbox" id="svHarm" checked>Harmony staff</label></div></div>
<div class="staffbox" style="padding:10px 6px"><div id="svSheet"></div></div>
<div class="card" style="display:grid;gap:8px"><b>Chords bar by bar</b><div class="small" id="svChSrc"></div><div id="svChart" style="display:flex;flex-wrap:wrap;gap:6px"></div></div>
<div class="xbtns"><button class="btn" id="svSing">Sight-sing this melody</button><button class="btn" id="svPrint">Save as PDF / print</button><button class="btn" id="svCsv">Notes and chords as CSV</button></div>
</div>`;
const wrap=document.querySelector('.wrap');wrap.appendChild(sec);wrap.appendChild(sv);
function status(t,err){const s=$('scStatus');s.innerHTML=err?`<div class="note warn">${t}</div>`:esc(t)}

let SC=null,view={part:0,labels:'solfege',shift:0,harm:true};
function done(S){
  SC=S;view={part:pickMelodyPart(S),labels:store.get('svLabels','solfege'),shift:0,harm:true};
  status('');show('scoreview');build();
}
function pickMelodyPart(S){if(S.parts.length===1)return 0;let best=0,bs=-1e9;S.parts.forEach((p,i)=>{const name=p.name.toLowerCase();const avg=p.notes.reduce((a,n)=>a+Math.max(...n.midis),0)/p.notes.length;let s=avg-(i*2);if(/melod|voice|vocal|sopran|lead|flute|violin|tune|singer/.test(name))s+=30;if(/piano|bass|accomp|chord|guitar|drum/.test(name))s-=20;if(s>bs){bs=s;best=i}});return best}
function melodyOf(p){
  const by=new Map();p.notes.filter(n=>!n.voice||n.voice==='1'||p.notes.every(x=>x.voice!=='1')).forEach(n=>{const top=Math.max(...n.midis);const cur=by.get(n.t);if(!cur||top>Math.max(...cur.midis))by.set(n.t,n)});
  const arr=[...by.values()].sort((a,b)=>a.t-b.t).map(n=>{const top=Math.max(...n.midis),k=n.midis.indexOf(top);return {t:n.t,d:n.d,midi:top,sp:n.sp?n.sp[k]:null}});
  for(let i=0;i<arr.length-1;i++)if(arr[i].t+arr[i].d>arr[i+1].t)arr[i].d=arr[i+1].t-arr[i].t;
  return arr.filter(n=>n.d>0);
}
let built=null;
function build(){
  const S=SC,sh=view.shift;
  const f=sh?NOTE.bestFifthsFor(pcOf(NOTE.tonicOf(S.fifths,S.mode).pc+sh),S.mode):S.fifths;
  const mel=melodyOf(S.parts[view.part]).map((n,i)=>{const m=n.midi+sh;return {t:n.t,d:n.d,midi:m,midis:[m],sp:[sh||!n.sp?NOTE.spellMidi(m,f):n.sp],i}});
  const end=Math.max(...S.parts.flatMap(p=>p.notes.map(n=>n.t+n.d)));
  const T={fifths:f,mode:S.mode,beats:S.beats,beatType:S.beatType,pickup:S.pickup};
  let chords,src;
  if(S.chordSyms){chords=S.chordSyms.slice().sort((a,b)=>a.t-b.t).map((c,i,a)=>{const p=parseSym(c.sym,S);const e=i+1<a.length?a[i+1].t:end;if(!p)return {t:c.t,e,sym:c.sym,roman:'',r:null};
      const r=pcOf(p.r+sh),cc={t:c.t,e,r,q:p.q,bass:p.bass===null?null:pcOf(p.bass+sh)};const o=chordObj(cc,T);if(!sh)o.sym=c.sym;return o});src=S.source==='listen'?'Chords heard in the music, every half bar. A draft: check them by ear.':'Chord symbols as written in the score.'}
  else if(S.parts.length>1||S.parts.some(p=>p.notes.some(n=>n.midis.length>1))){chords=analyse(S.parts.flatMap(p=>p.notes).map(n=>({t:n.t,d:n.d,midis:n.midis.map(m=>m+sh)})),T,end);src='Worked out from all the notes of every part, half a bar at a time. Check them: passing notes can fool it.'}
  else{chords=harmonize(mel,T,end);src='Suggested chords: this music has only a melody, so SingBack chose chords from the key that fit it. They are one good choice, not the only one.'}
  chords=chords.filter(c=>c.t<end);
  const harm=chords.filter(c=>c.r!==null&&c.q!==undefined).map(c=>{const v=voicing(c,T);return {t:c.t,d:Math.max(12,c.e-c.t),midis:v.map(x=>x.midi),sp:v.map(x=>x.sp)}});
  const med=mel.map(n=>n.midi).sort((a,b)=>a-b)[Math.floor(mel.length/2)]||67;
  built={T,mel,chords,harm,end,clef:med<57?'bass':'treble',src};
  const bpm=S.bpm||100;
  $('svTitle').textContent=S.title||'Untitled';
  $('svSub').textContent=[S.composer,NOTE.keyName(f,S.mode)+(S.keyGuessed?' (key guessed)':''),`${S.beats}/${S.beatType}`,`♩ = ${bpm}${S.autoTempo?' (guessed)':''}`].filter(Boolean).join(' · ');
  $('svKey').textContent=NOTE.keyName(f,S.mode).replace(' major','').replace(' minor',' m')+(sh?` (${sh>0?'+':''}${sh})`:'');
  $('svNote').innerHTML=S.source==='listen'?`<div class="note warn"><b>Draft written down from the music it heard.</b> Key, tempo (♩ = ${bpm}) and chords are worked out from all the instruments and are usually close. The tune on the top staff is the loudest note line SingBack could follow, so with singers plus a band it can jump to another instrument or octave. Play it back and compare with the original. ${esc(S.note||'')}</div>`:S.draft?`<div class="note warn"><b>Draft written down from sound.</b> Notes are rounded to the nearest semitone and the rhythm to a grid at ♩ = ${bpm}${S.autoTempo?', a guessed tempo':''}. Check it by ear and against the music. ${esc(S.note||'')}</div>`:(S.parts.length>1?`<div class="small" style="text-align:center">${S.parts.length} parts: ${S.parts.map(p=>esc(p.name)).join(', ')}. The melody staff shows the top line of the part you choose.</div>`:'');
  if(S.source==='photo')photoNote(S);
  $('svPart').innerHTML=S.parts.map((p,i)=>`<option value="${i}" ${i===view.part?'selected':''}>${esc(p.name)}</option>`).join('');$('svPartW').hidden=S.parts.length<2;
  $('svLabels').value=view.labels;$('svHarm').checked=view.harm;
  $('svChSrc').textContent=src;
  const bar=Math.round(S.beats*4/S.beatType*TPQ);
  const barOf=t=>t<S.pickup?0:Math.floor((t-S.pickup)/bar)+(S.pickup?1:0)+(S.pickup?0:1);
  const byBar={};chords.forEach(c=>{const b=barOf(c.t);(byBar[b]=byBar[b]||[]).push(c)});
  $('svChart').innerHTML=Object.entries(byBar).map(([b,cs])=>`<div style="background:var(--card2);border-radius:10px;padding:6px 10px;min-width:64px"><div class="small">${+b===0?'pickup':'bar '+b}</div><b>${cs.map(c=>esc(c.sym)).join(' · ')}</b><div class="small">${cs.map(c=>esc(c.roman||'')).join(' · ')}</div></div>`).join('');
  draw();
}
function draw(cursor){
  if(!built)return;const B=built;
  const staves=[{clef:B.clef,events:B.mel}];if(view.harm&&B.harm.length)staves.push({clef:'bass',labels:false,hideRests:true,events:B.harm});
  const flagBars=SC.flags?new Set(SC.flags.filter(f=>f.part===view.part).map(f=>f.k)):null;
  NOTE.render($('svSheet'),Object.assign({},B.T,{staves,chords:B.chords.map(c=>({t:c.t,sym:c.sym}))}),{labels:view.labels,flagBars,width:$('svSheet').clientWidth||($('scoreview').clientWidth-30)});
  $('svSheet').querySelectorAll('[data-flag]').forEach(g=>{g.style.cursor='pointer';g.onclick=()=>playBar(+g.dataset.flag)});
}
/* photo reading: say how sure the reader is and list the bars to check */
function barLabel(k){return SC.pickup&&k===0?'pickup bar':'bar '+(k+(SC.pickup?0:1))}
function photoNote(S){
  const sm=S.summary||{},mine=S.flags.filter(f=>f.part===view.part),others=S.flags.filter(f=>f.part!==view.part);
  const src=S.what==='pdf'?'PDF':'photo',pages=sm.pages>1?` (${sm.pages} pages)`:'';
  let h=`<div class="note${S.flags.length?' warn':''}" style="display:grid;gap:8px"><div><b>Read from a ${src}${pages}.</b> `;
  h+=S.flags.length?`${sm.sure??''}${sm.bars?' of '+sm.bars:''} bars read with certainty. <b>${S.flags.length} bar${S.flags.length>1?'s':''} marked in yellow need${S.flags.length>1?'':'s'} a check</b>: tap a bar to hear it and compare it with your page.`:`Every bar was read the same way each time and adds up to the time signature, so the reader is confident. Play it once to be sure: readers are not perfect.`;
  h+=`</div>`;
  if(mine.length)h+=`<div class="chips">${mine.map(f=>`<span class="chip" style="display:inline-flex;gap:6px;align-items:center"><button class="btn" data-pb="${f.k}" style="min-height:34px;padding:0 10px" title="${esc(f.reasons.join('; '))}">▶ ${barLabel(f.k)}</button><button class="btn" data-ok="${f.k}" style="min-height:34px;padding:0 10px" aria-label="${barLabel(f.k)} looks right">✓ Looks right</button></span>`).join('')}</div>`;
  if(others.length){const by={};others.forEach(f=>(by[f.part]=by[f.part]||[]).push(f.k));h+=`<div class="small">Also to check in other parts: ${Object.entries(by).map(([p,ks])=>`${esc((S.parts[p]||{}).name||'part '+(+p+1))}: ${ks.map(barLabel).join(', ')}`).join('; ')}. Choose the part under “Melody from” to see them.</div>`}
  h+=`<div class="small">If a bar is wrong, the clearest fix is a better photo: whole page, from straight above, flat, in good even light. Correcting single notes in SingBack is not possible yet.</div></div>`;
  $('svNote').innerHTML=h;
  $('svNote').querySelectorAll('[data-pb]').forEach(b=>b.onclick=()=>playBar(+b.dataset.pb));
  $('svNote').querySelectorAll('[data-ok]').forEach(b=>b.onclick=()=>{const k=+b.dataset.ok;SC.flags=SC.flags.filter(f=>!(f.part===view.part&&f.k===k));photoNote(SC);draw()});
}
function playBar(k){
  stop();audio();const B=built,bar=Math.round(SC.beats*4/SC.beatType*TPQ);
  const s0=k===0?0:(SC.pickup?SC.pickup+(k-1)*bar:k*bar),e0=k===0&&SC.pickup?SC.pickup:s0+bar;
  const q=60/((SC.bpm||100)*+$('svSpeed').value),a=SB.audio(),t0=a.currentTime+.15;
  B.mel.filter(n=>n.t>=s0&&n.t<e0).forEach(n=>SB.voice(SB.midiHz(n.midi),t0+(n.t-s0)/TPQ*q,Math.max(.15,n.d/TPQ*q*.95),.3,$('svInst').value));
  const g=$('svSheet').querySelector(`[data-flag="${k}"]`);if(g)g.closest('svg').scrollIntoView({behavior:'smooth',block:'center'});
}
/* playback */
let P=null;
function play(){
  stop();if(!built)return;audio();const B=built,bpm=(SC.bpm||100)*+$('svSpeed').value,q=60/bpm,what=$('svWhat').value,inst=$('svInst').value;
  const evs=[];if(what!=='ch')B.mel.forEach(n=>evs.push({at:n.t/TPQ*q,dur:Math.max(.15,n.d/TPQ*q*.95),m:[n.midi],vol:.3,i:n.i,inst}));
  if(what!=='mel')B.harm.forEach(c=>evs.push({at:c.t/TPQ*q,dur:Math.max(.3,c.d/TPQ*q*.97),m:c.midis,vol:what==='ch'?.16:.1,inst:'piano'}));
  evs.sort((a,b)=>a.at-b.at);
  const a=SB.audio(),t0=a.currentTime+.25,me={evs,k:0,t0,timer:0,raf:0,last:-1};P=me;
  const pump=()=>{if(P!==me)return;const now=a.currentTime;while(me.k<evs.length&&t0+evs[me.k].at<now+.5){const e=evs[me.k++];e.m.forEach(m=>SB.voice(SB.midiHz(m),t0+e.at,e.dur,e.vol/Math.sqrt(e.m.length),e.inst))}
    if(me.k>=evs.length&&now>t0+evs[evs.length-1].at+evs[evs.length-1].dur+.3){stop();return}me.timer=setTimeout(pump,100)};
  const vis=()=>{if(P!==me)return;const el=a.currentTime-t0;let cur=-1;for(const e of B.mel){if(el>=e.t/TPQ*q&&el<(e.t+e.d)/TPQ*q){cur=e.i;break}}
    if(cur!==me.last){if(me.last>=0)NOTE.mark($('svSheet'),me.last,'');if(cur>=0){NOTE.mark($('svSheet'),cur,'#D9542F');const g=$('svSheet').querySelector(`[data-i="${cur}"]`);if(g){const svg=g.closest('svg'),r=svg.getBoundingClientRect();if(r.bottom>innerHeight-20||r.top<140)svg.scrollIntoView({behavior:'smooth',block:'center'})}}me.last=cur}
    me.raf=requestAnimationFrame(vis)};
  pump();vis();$('svPlay').textContent='▶ Playing…';
}
function stop(){if(P){clearTimeout(P.timer);cancelAnimationFrame(P.raf);if(P.last>=0)NOTE.mark($('svSheet'),P.last,'');P=null}const b=$('svPlay');if(b)b.textContent='▶ Play'}
SB.hideHooks.push(stop);
$('svPlay').onclick=play;$('svStop').onclick=()=>{stop();SB.hush()};
SB.players.scoreview={play,stop};
$('svInst').innerHTML=INSTR.map(([v,l])=>`<option value="${v}" ${v===(cfg.inst||'piano')?'selected':''}>${l}</option>`).join('');
$('svPart').onchange=()=>{view.part=+$('svPart').value;stop();build()};
$('svLabels').onchange=()=>{view.labels=$('svLabels').value;store.set('svLabels',view.labels);draw()};
$('svHarm').onchange=()=>{view.harm=$('svHarm').checked;draw()};
$('svUp').onclick=()=>{view.shift=view.shift>=6?view.shift-11:view.shift+1;stop();build()};
$('svDown').onclick=()=>{view.shift=view.shift<=-6?view.shift+11:view.shift-1;stop();build()};
$('svSing').onclick=()=>{stop();const B=built,bar=Math.round(SC.beats*4/SC.beatType*TPQ),lim=SC.pickup+bar*4;
  const mel=B.mel.filter(n=>n.t<lim).map((n,i)=>({t:n.t,d:Math.min(n.d,lim-n.t),midi:n.midi,midis:[n.midi],sp:n.sp,i}));
  if(!mel.length)return;const t=NOTE.tonicOf(B.T.fifths,B.T.mode);let tonic=48+t.pc;while(tonic<mel[0].midi-7)tonic+=12;
  SB.mods.sight.custom({title:SC.title||'Your melody',fifths:B.T.fifths,mode:B.T.mode,beats:SC.beats,beatType:SC.beatType,clef:B.clef,tonic,events:mel,bpm:Math.min(SC.bpm||80,100)})};
$('svPrint').onclick=()=>{const html=$('svSheet').innerHTML;SB.print(`<h1>${esc(SC.title||'Score')}</h1><div class="pmut">${esc($('svSub').textContent)}</div><div class="sheet" style="margin-top:8pt">${html}</div><h2>Chords</h2><div class="pmut">${esc(built.src)}</div><div>${[...$('svChart').children].map(d=>`<span style="display:inline-block;margin:2pt 8pt 2pt 0">${esc(d.innerText.replace(/\n/g,' '))}</span>`).join('')}</div>`,SC.title||'SingBack score')};
$('svCsv').onclick=()=>{const B=built,q=60/(SC.bpm||100);const rows=[['Type','Beat (quarters)','Length (quarters)','Note / chord','Solfège','Roman numeral']];
  B.mel.forEach(n=>rows.push(['note',n.t/TPQ,n.d/TPQ,NOTE.spText(n.sp[0])+n.sp[0].oct,NOTE.syllable(n.sp[0],B.T.fifths,B.T.mode),'']));
  B.chords.forEach(c=>rows.push(['chord',c.t/TPQ,(c.e-c.t)/TPQ,c.sym,'',c.roman||'']));
  rows.sort((a,b)=>a[0]==='Type'?-1:b[0]==='Type'?1:a[1]-b[1]);SB.download(SB.csv(rows),`${(SC.title||'score').replace(/[^\w]+/g,'-')}.csv`)};
let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if($('scoreview').classList.contains('on')&&!P)draw()},200)});

/* input actions */
async function guard(fn){try{$('scGo').disabled=true;await fn()}catch(e){console.error(e);const m=e.message||String(e);status(m===PHOTO_MSG?m:esc(m),true)}finally{$('scGo').disabled=false}}
$('scGo').onclick=()=>guard(()=>openLink($('scIn').value));
$('scFileBtn').onclick=()=>$('scFile').click();
$('scPicBtn').onclick=()=>$('scPic').click();
function openFile(f){if(!f)return;status('Opening '+f.name+'…');guard(async()=>{const buf=await f.arrayBuffer();done(await loadBytes(buf,f.name,1))})}
$('scPic').onchange=()=>{openFile($('scPic').files[0]);$('scPic').value=''};
$('scReaderUrl').value=store.get('readerUrl','')||READER_DEFAULT;$('scReaderKey').value=store.get('readerKey','');
$('scReaderSave').onclick=()=>{const u=$('scReaderUrl').value.trim();if(u&&!/^https:\/\//.test(u)){status('The reader address must start with https://',true);return}store.set('readerUrl',u);store.set('readerKey',$('scReaderKey').value.trim());status('Saved.')};
sec.addEventListener('dragover',e=>{e.preventDefault()});
sec.addEventListener('drop',e=>{e.preventDefault();openFile(e.dataTransfer&&e.dataTransfer.files[0])});
$('scFile').onchange=()=>{openFile($('scFile').files[0]);$('scFile').value=''};
sec.addEventListener('click',e=>{const b=e.target.closest('[data-scx]');if(b)guard(async()=>{status('Opening example…');const r=await fetch(b.dataset.scx);done(await loadBytes(await r.arrayBuffer(),b.dataset.scx,1))})});

/* sing or hum a tune */
let REC=null;
$('scKind').value=store.get('scKind','voice');$('scKind').onchange=()=>store.set('scKind',$('scKind').value);
$('scLsBtn').onclick=()=>SB.listen&&SB.listen.openListen();
$('scRecBtn').onclick=()=>{const box=$('scRec');box.hidden=false;$('scYT').hidden=true;$('scLs').hidden=true;if(SB.listen)SB.listen.stop();
  box.innerHTML=`<b>Sing or hum a tune</b><div class="small">Sing one note at a time on “la” or “doo”, in a quiet room. SingBack writes down the melody and suggests chords.</div>
  <div class="row" style="flex-wrap:wrap;gap:8px 14px"><label class="small row" style="gap:6px">Click track<select id="rcBpm"><option value="0">No click (tempo guessed)</option><option value="60">♩ = 60</option><option value="80" selected>♩ = 80</option><option value="100">♩ = 100</option></select></label></div>
  ${SB.tunerHTML('rcM','')}<div class="xbtns"><button class="pri" id="rcStart">● Start recording</button><button class="btn" id="rcStop" disabled>■ Stop and write it down</button></div>`;
  $('rcStart').onclick=recStart;$('rcStop').onclick=recStop;box.scrollIntoView({behavior:'smooth',block:'start'})};
async function recStart(){
  audio();const bpm=+$('rcBpm').value;REC={frames:[],bpm,t0:null,clicks:0};
  try{await SB.pitch.start((m,now)=>{SB.tunerShow('rcM',m);if(!REC)return;if(REC.t0!==null&&now>=REC.t0)REC.frames.push({t:(now-REC.t0)/1000,m})})}
  catch(e){const mm=$('rcMMsg');if(mm)mm.innerHTML=`<div class="note warn">${SB.pitch.micError(e)} You can also record on your phone's Voice Memos and open the file with “Open a file”.</div>`;REC=null;return}
  $('rcStart').disabled=true;$('rcStop').disabled=false;
  if(bpm){const q=60/bpm,a=SB.audio();const ck=(w,acc)=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=acc?1760:1320;o.connect(g).connect(SB.bus());const t=a.currentTime+w;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(acc?.2:.12,t+.002);g.gain.exponentialRampToValueAtTime(.0005,t+.06);o.start(t);o.stop(t+.08)};
    for(let i=0;i<4;i++)ck(.2+i*q,i===0);REC.t0=performance.now()+200+4*q*1000;$('rcMState').textContent='Count-in… start on the 5th click';
    REC.tick=setInterval(()=>{if(!REC)return;const n=Math.floor((performance.now()-REC.t0)/(q*1000));if(n>=REC.clicks&&performance.now()>=REC.t0){ck(.02,n%4===0);REC.clicks=n+1;$('rcMState').textContent='Recording'}},20)}
  else{REC.t0=performance.now();$('rcMState').textContent='Recording'}
}
function recStop(){
  if(!REC)return;clearInterval(REC.tick);SB.pitch.stop();const R=REC;REC=null;$('rcStart').disabled=false;$('rcStop').disabled=true;
  try{done(notesToScore(framesToNotes(R.frames),R.bpm||null,R.bpm?0:null,'Your tune'))}catch(e){status(esc(e.message),true)}
}
SB.hideHooks.push(()=>{if(REC){clearInterval(REC.tick);REC=null;SB.pitch.stop()}});
SB.routes.score=()=>{stop();show('score')};
SB.scoreLib={notesToScore,framesToNotes,done,fetchBytes,parseABC,decodeAudio,status};
SB.scoreTest={parseABC,parseMusicXML,parseMIDI,analyse,harmonize,notesToScore,framesToNotes,loadBytes,done};
})();
