/* Familiar-song hints for every interval, plus a library screen where teachers can add their own songs */
(function(){
const {$,esc,store,toneMidi,audio,show,IVLIST,IVB,ivName}=SB;
const SONGS={
 P1:{solf:'Do → Do',up:[['Jingle Bells','jin-gle → bells, same note']],down:[['Jingle Bells','jin-gle → bells, same note']]},
 m2:{solf:'Ti → Do',up:[['Jaws theme','the two "shark" notes'],['White Christmas','I\'m → dream']],down:[['Joy to the World','Joy → to'],['Für Elise','first two notes']]},
 M2:{solf:'Do → Re',up:[['Happy Birthday','hap-py → birth'],['Frère Jacques','Frè → re']],down:[['Mary Had a Little Lamb','Ma → ry'],['Three Blind Mice','three → blind']]},
 m3:{solf:'La → Do',up:[['Greensleeves','A → las'],['Brahms\' Lullaby','lul-la → by']],down:[['Hey Jude','Hey → Jude'],['Jesus Loves Me','Je → sus']]},
 M3:{solf:'Do → Mi',up:[['Oh When the Saints','Oh → when'],['Kumbaya','Kum → ba']],down:[['Swing Low, Sweet Chariot','Swing → low'],['Beethoven\'s 5th Symphony','da-da-da → dum']]},
 P4:{solf:'Sol → Do',up:[['Here Comes the Bride','Here → comes'],['Amazing Grace','A → ma']],down:[['Eine kleine Nachtmusik (Mozart)','first two notes'],['O Come, All Ye Faithful','come → all']]},
 A4:{solf:'Fa → Ti',up:[['Maria (West Side Story)','Ma → ri'],['The Simpsons theme','The → Simp']],down:[['Black Sabbath (Black Sabbath)','2nd → 3rd note of the riff']]},
 P5:{solf:'Do → Sol',up:[['Twinkle, Twinkle, Little Star','twin-kle → twin-kle'],['Star Wars main theme','first leap']],down:[['The Flintstones','Flint → stones']]},
 m6:{solf:'Mi → Do′',up:[['The Entertainer (Joplin)','3rd → 4th note']],down:[['Love Story theme','Where do → I']]},
 M6:{solf:'Sol → Mi',up:[['My Bonnie Lies Over the Ocean','My → Bon'],['Jingle Bells (verse)','Dash → ing']],down:[['Nobody Knows the Trouble I\'ve Seen','No → bo']]},
 m7:{solf:'Sol → Fa',up:[['Somewhere (West Side Story)','There\'s → a'],['Star Trek (original theme)','first leap']],down:[]},
 M7:{solf:'Do → Ti',up:[['Bali Ha\'i (South Pacific)','Ba → Ha\'i']],down:[['I Love You (Cole Porter)','I → love']]},
 P8:{solf:'Do → Do′',up:[['Somewhere Over the Rainbow','Some → where'],['Singin\' in the Rain','I\'m → sing']],down:[['There\'s No Business Like Show Business','There\'s → no']]},
 m9:{solf:'Ti → Do′′',up:[],down:[]},M9:{solf:'Do → Re′',up:[],down:[]},m10:{solf:'La → Do′′',up:[],down:[]},M10:{solf:'Do → Mi′',up:[],down:[]}
};
const SAME={A1:'m2',A2:'m3',d4:'M3',d5:'A4',A5:'m6',d7:'M6'};
const WIDE={m9:'P8',M9:'P8',m10:'P8',M10:'P8'};
const WIDE2={m9:'m2',M9:'M2',m10:'m3',M10:'M3'};
const mine=()=>store.get('mysongs',{});
function list(id,dir){
  const own=(mine()[id]||{})[dir==='down'?'down':'up'];
  const base=SONGS[id]||{};const L=(base[dir==='down'?'down':'up']||[]).slice();
  if(own)L.unshift([own,'your song']);
  return L;
}
function hint(id,type){
  const dir=type==='down'?'down':'up';
  let L=list(id,dir);
  if(!L.length&&SAME[id]){L=list(SAME[id],dir);if(L.length)return `Sounds the same as ${esc(SAME[id])}: <b>${esc(L[0][0])}</b> (${esc(L[0][1])})`}
  if(!L.length&&WIDE[id]){const a=list('P8',dir),b=list(WIDE2[id],dir);return `An octave plus a ${esc(WIDE2[id])}${b.length?`: think <b>${esc(a[0][0])}</b>, then <b>${esc(b[0][0])}</b>`:''}`}
  if(!L.length&&id==='m7'&&dir==='down'){return 'An octave down, then back up a whole step'}
  if(!L.length)return '';
  const t=L[0];return `<b>${esc(t[0])}</b> (${esc(t[1])})${type==='harm'?' · played together here':''}`;
}
SB.songHint=hint;

/* library screen */
const sec=document.createElement('section');sec.id='songs';sec.className='screen';sec.setAttribute('aria-labelledby','sgTitle');
sec.innerHTML=`<div class="row" style="margin-bottom:12px"><button class="icon" data-go="home" aria-label="Back to home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1 id="sgTitle" style="font-size:26px">Interval songs</h1></div>
<p class="mut" style="margin:0 0 12px;max-width:640px">A familiar tune helps you hear each interval. Tap ▶ to hear it going up or down. Add a song your students know in the box: it shows first during practice. These are common teaching examples; change any that don't fit your class.</p>
<div id="sgList" style="display:grid;gap:10px;max-width:760px"></div>`;
document.querySelector('.wrap').appendChild(sec);
const ORDER=['P1','m2','M2','m3','M3','P4','A4','P5','m6','M6','m7','M7','P8','m9','M9','m10','M10'];
function render(){
  const my=mine();
  $('sgList').innerHTML=ORDER.map(id=>{const v=IVB[id],s=SONGS[id],m=my[id]||{};
    const col=dir=>{const L=(s[dir]||[]);return `<div style="display:grid;gap:4px"><div class="row" style="gap:8px"><button class="btn" style="min-height:40px;padding:0 12px" data-sgp="${id}" data-dir="${dir}" aria-label="Play ${esc(ivName(v))} ${dir}">▶ ${dir==='up'?'Up ↑':'Down ↓'}</button></div>${L.map(t=>`<div class="small" style="color:var(--ink)"><b>${esc(t[0])}</b> <span class="mut">(${esc(t[1])})</span></div>`).join('')||(id==='m7'&&dir==='down'?'<div class="small">An octave down, then up a whole step</div>':v.n>8?`<div class="small">An octave plus a ${esc(WIDE2[id])}</div>`:'')}<input type="text" data-sgi="${id}" data-dir="${dir}" value="${esc(m[dir]||'')}" placeholder="Your song (optional)" aria-label="Your own song for ${esc(ivName(v))} ${dir}" style="background:var(--card2);border:1px solid #4A4380;border-radius:10px;min-height:40px;padding:0 10px;font-size:16px;color:var(--ink);width:100%"></div>`};
    return `<div class="card" style="display:grid;gap:10px"><div class="row sp"><div><b style="font:700 18px 'Space Grotesk',sans-serif">${id}</b> <span class="mut">${esc(ivName(v))}</span></div><span class="small">${v.semi} semitone${v.semi===1?'':'s'} · ${esc(s.solf)}</span></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px">${col('up')}${col('down')}</div></div>`}).join('');
}
sec.addEventListener('click',e=>{const b=e.target.closest('[data-sgp]');if(!b)return;audio();const v=IVB[b.dataset.sgp],root=b.dataset.dir==='up'?60:72,d=b.dataset.dir==='up'?1:-1;toneMidi(root,0,1.1);toneMidi(root+d*v.semi,1.25,1.4)});
sec.addEventListener('change',e=>{const i=e.target.closest('[data-sgi]');if(!i)return;const my=mine(),id=i.dataset.sgi;my[id]=my[id]||{};my[id][i.dataset.dir]=i.value.trim().slice(0,80);store.set('mysongs',my)});
SB.players.songs={stop(){}};
SB.routes.songs=()=>{render();show('songs')};
})();
