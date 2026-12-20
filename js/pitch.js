/* Shared microphone pitch stream for the new modes (chords, sight-singing, sing-a-tune) */
(function(){
let cur=null;
function micError(err){
  const name=err&&err.name,inFrame=window.top!==window.self;
  if(!window.isSecureContext||!navigator.mediaDevices)return 'This page isn\'t allowed to use a microphone. Open SingBack from its own web address (starting with https://) in Safari or Chrome.';
  if(name==='NotAllowedError'||name==='SecurityError')return inFrame?'The microphone is blocked inside this preview. Open SingBack from its own web address in Safari or Chrome.':'Microphone access is turned off. iPhone: tap <b>aA</b> in Safari\'s address bar → Website Settings → Microphone → Allow, then reload.';
  if(name==='NotFoundError')return 'No microphone was found on this device.';
  if(name==='NotReadableError')return 'Another app is using the microphone. Close it and try again.';
  return 'The microphone could not start ('+SB.esc(name||'unknown')+').';
}
async function start(onFrame){
  stop();
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw {name:'none'};
  SB.session('play-and-record');
  let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}})}
  catch(e){SB.session('playback');throw e}
  const a=SB.audio(),src=a.createMediaStreamSource(stream),an=a.createAnalyser();an.fftSize=2048;src.connect(an);
  const me={stream,an,buf:new Float32Array(2048),raf:0,on:true};cur=me;
  const loop=()=>{if(!me.on)return;an.getFloatTimeDomainData(me.buf);const f=SB.detect(me.buf,a.sampleRate);
    let midi=null;if(f>65&&f<1400)midi=69+12*Math.log2(f/440);
    try{onFrame(midi,performance.now())}catch(e){console.error(e)}
    me.raf=requestAnimationFrame(loop)};
  loop();
  return stop;
}
function stop(){if(!cur)return;cur.on=false;cancelAnimationFrame(cur.raf);cur.stream.getTracks().forEach(t=>t.stop());cur=null;SB.session('playback')}
SB.hideHooks.push(stop);
SB.pitch={start,stop,micError,active:()=>!!cur,stream:()=>cur&&cur.stream};
/* small live tuner widget used by several screens */
SB.tunerHTML=(id,tip)=>`<div class="card sing"><div class="row sp"><b>Microphone</b><span class="small" id="${id}State">Starting…</span></div><div class="sungnote" id="${id}Sung" aria-live="polite">–</div><div class="meter" aria-hidden="true"><div class="needle" id="${id}Needle"></div></div><div class="row sp small"><span>flat</span><span id="${id}Cents">in tune</span><span>sharp</span></div>${tip?`<div class="tip">${tip}</div>`:''}<div id="${id}Msg"></div></div>`;
SB.tunerShow=(id,midi,label)=>{const s=SB.$(id+'Sung'),n=SB.$(id+'Needle'),c=SB.$(id+'Cents');if(!s)return;
  if(midi===null){s.textContent='–';return}
  const near=Math.round(midi),cents=Math.round((midi-near)*100);
  s.textContent=label?label(near):SB.SHARPN[SB.pcOf(near)].join('')+(Math.floor(near/12)-1);
  if(n)n.style.left=(50+cents)+'%';if(c)c.textContent=Math.abs(cents)<12?'in tune':(cents>0?cents+' cents sharp':(-cents)+' cents flat')};
})();
