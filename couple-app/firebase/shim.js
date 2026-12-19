// Firebase stand-in for window.claude.use(...): the app (../index.html) runs unchanged on top of it.
// db -> Firestore, user -> Firebase Auth (Google), sample -> /api/ai (Cloud Function), dictation -> Web Speech,
// downloads -> share sheet or a download link. Google Calendar (mcp) is not offered in this build.
(()=>{
'use strict';
const C=window.__FB||{};
if(!window.firebase||!C.apiKey){console.warn('futari: Firebase is not configured');return}
// sign-in must come back to this same site, or Safari on iPhone drops the session
if(/\.(web\.app|firebaseapp\.com)$/.test(location.hostname))C.authDomain=location.hostname;
firebase.initializeApp(C);
const auth=firebase.auth(),fs=firebase.firestore();
if(C.emu){auth.useEmulator('http://'+C.emu+':9099');fs.useEmulator(C.emu,8080)} // local testing only
fs.enablePersistence({synchronizeTabs:true}).catch(()=>{});
// App Check proves requests come from this site; Firebase AI Logic refuses Gemini calls without it.
if(C.appCheckSiteKey&&window.__fbai&&!C.emu){try{const F=window.__fbai;F.initializeAppCheck(F.getApp(),{provider:new F.ReCaptchaV3Provider(C.appCheckSiteKey),isTokenAutoRefreshEnabled:true})}catch(e){console.warn('futari: App Check',e)}}

// ---------- login / access screen ----------
const css=`#fbGate{position:fixed;inset:0;z-index:99;background:#000;color:#d8f7fa;display:grid;place-items:center;padding:24px;font:15px/1.6 "Noto Sans JP",system-ui,sans-serif}
#fbGate .box{max-width:340px;width:100%;text-align:center;display:grid;gap:14px}
#fbGate h1{font:600 20px "Chakra Petch","Noto Sans JP",sans-serif;letter-spacing:.12em;margin:0;color:#7ff6ff;text-shadow:0 0 12px rgba(127,246,255,.5)}
#fbGate p{margin:0;color:#7fb7bd;font-size:13px}
#fbGate button{appearance:none;border:1px solid #7ff6ff;background:rgba(127,246,255,.08);color:#7ff6ff;border-radius:999px;padding:12px 18px;font:inherit;font-weight:600;cursor:pointer}
#fbGate button:disabled{opacity:.5}
#fbGate .ring{width:120px;height:120px;margin:0 auto;border-radius:50%;border:1px solid rgba(127,246,255,.35);box-shadow:0 0 30px rgba(127,246,255,.18) inset,0 0 18px rgba(127,246,255,.12)}
#fbGate .lnk{background:none;border:0;color:#7fb7bd;font-size:12px;text-decoration:underline;padding:4px}
body.fb-gate #offline{display:none!important}
#gcCard{display:none!important}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
let gate=null;
function showGate(title,msg,btn,onBtn,alt){
 const draw=()=>{document.body.classList.add('fb-gate');
  if(!gate){gate=document.createElement('div');gate.id='fbGate';document.body.appendChild(gate)}
  gate.innerHTML='<div class="box"><div class="ring"></div><h1></h1><p></p></div>';
  gate.querySelector('h1').textContent=title;gate.querySelector('p').textContent=msg;
  const box=gate.querySelector('.box');
  if(btn){const b=document.createElement('button');b.type='button';b.textContent=btn;b.onclick=async()=>{b.disabled=true;try{await onBtn()}finally{b.disabled=false}};box.appendChild(b)}
  if(alt){const a=document.createElement('button');a.type='button';a.className='lnk';a.textContent=alt[0];a.onclick=alt[1];box.appendChild(a)}};
 if(document.body)draw();else addEventListener('DOMContentLoaded',draw,{once:true})}
function hideGate(){document.body?.classList.remove('fb-gate');gate?.remove();gate=null;const o=document.getElementById('offline');if(o)o.hidden=true}

// In-app browsers (LINE, Instagram, Facebook…) are refused by Google sign-in. LINE can be told to open Safari/Chrome.
const UA=navigator.userAgent||'';
const inApp=/\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK|; wv\)/i.test(UA);
if(/\bLine\//i.test(UA)&&!/openExternalBrowser=1/.test(location.search)){
 const u=new URL(location.href);u.searchParams.set('openExternalBrowser','1');location.replace(u.toString())}
const why=e=>{const c=e?.code||'';return c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request'?'ログインを中断しました。':
 c==='auth/network-request-failed'?'通信できませんでした。電波を確かめてください。':
 c==='auth/unauthorized-domain'?'このURLからのログインがまだ許可されていません。（'+c+'）':
 'ログインできませんでした。（'+(c||'不明なエラー')+'）'};
// Popup first: it keeps the session in this tab (also in a home-screen app). Redirect only if popups can't open.
const signIn=async()=>{const p=new firebase.auth.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
 // a home-screen app can't get a popup's result back on iPhone, so it goes through the page instead
 const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
 if(standalone){try{await auth.signInWithRedirect(p);return}catch(e){loginGate(why(e));return}}
 try{await auth.signInWithPopup(p)}
 catch(e){
  if(e?.code==='auth/popup-blocked'||e?.code==='auth/operation-not-supported-in-this-environment'){
   try{await auth.signInWithRedirect(p);return}catch(e2){e=e2}}
  loginGate(why(e))}};
function loginGate(msg){
 if(inApp){showGate('ふたり','LINEなどのアプリの中ではGoogleでログインできません。右上のメニューから「Safariで開く」（Androidは「ブラウザで開く」）を選んでください。','URLをコピー',
  async()=>{try{await navigator.clipboard.writeText(location.href.replace(/([?&])openExternalBrowser=1&?/,'$1').replace(/[?&]$/,''))}catch(e){}});return}
 showGate('ふたり',msg||'二人の家計・予定・記念日を、Googleアカウントでログインして使います。','Googleでログイン',signIn)}
const signOut=()=>auth.signOut().then(()=>location.reload());

// invite code from ?invite=CODE is kept across the Google redirect
const q=new URLSearchParams(location.search);
// The invite code stays in the address bar until the partner is in, so "open in Safari" from LINE keeps it.
const INV='futari-invite',keep=(k,v)=>{for(const st of[sessionStorage,localStorage])try{v==null?st.removeItem(k):st.setItem(k,v)}catch(e){}};
if(q.get('invite'))keep(INV,q.get('invite'));
const dropInviteFromUrl=()=>{const u=new URL(location.href);if(!u.searchParams.has('invite')&&!u.searchParams.has('openExternalBrowser'))return;
 u.searchParams.delete('invite');u.searchParams.delete('openExternalBrowser');history.replaceState(null,'',u.pathname+u.search+u.hash)};
const peekInvite=()=>{for(const st of[sessionStorage,localStorage])try{const c=st.getItem(INV);if(c)return c}catch(e){}return null};

// Access: the first person to sign in owns this app; anyone else needs an invite link from a member.
async function ensureAccess(uid){
 const ref=fs.doc('access/'+uid);
 const has=async()=>{try{return(await ref.get({source:'server'})).exists}catch(e){try{return(await ref.get()).exists}catch(_){return false}}};
 if(await has())return true;
 const code=peekInvite();
 if(code&&/^[A-Za-z0-9]{12,40}$/.test(code)){
  try{await ref.set({code,at:Date.now()});keep(INV,null);return true}catch(e){}
  keep(INV,null);return'bad-invite'}
 try{await fs.doc('meta/owner').set({uid,at:Date.now()});await ref.set({owner:true,at:Date.now()});return true}catch(e){}
 return false}

const ready=new Promise(res=>{
 let redirErr=null;auth.getRedirectResult().catch(e=>{redirErr=e;if(!auth.currentUser)loginGate(why(e))});
 auth.onAuthStateChanged(async user=>{
  if(!user){loginGate(redirErr?why(redirErr):null);return}
  showGate('ふたり','確認しています…');
  const ok=await ensureAccess(user.uid);
  if(ok===true){keep(INV,null);dropInviteFromUrl();hideGate();res(user);return}
  showGate('ふたり',ok==='bad-invite'?'この招待リンクは使えません。パートナーに新しいリンクを作ってもらってください。':'このアプリには招待されたアカウントだけが入れます。パートナーから届いた招待リンクを、SafariかChromeで開き直してください。',
   null,null,['別のアカウントでログイン',signOut]);});
});

// ---------- invite card in settings ----------
const rnd=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',b=new Uint32Array(20);crypto.getRandomValues(b);return Array.from(b,x=>a[x%a.length]).join('')};
function inviteCard(){
 const bk=document.getElementById('bkSave')?.closest('.card');if(!bk||document.getElementById('fbInv'))return;
 // replace the claude.ai sharing steps with this build's
 for(const c of document.querySelectorAll('.card h3'))if(c.textContent==='二人で使うには'){const ol=c.parentElement.querySelector('ol');
  if(ol)ol.innerHTML='<li>上の「招待リンクを作る」を押して、リンクをパートナーに送る</li><li>パートナーがリンクを開いて、Googleでログインし、呼び名を入れる</li><li>iPhoneはSafariの共有ボタン →「ホーム画面に追加」、Androidはメニュー →「ホーム画面に追加」でアプリのように開けます</li>'}
 const card=document.createElement('div');card.className='card';card.id='fbInv';
 card.innerHTML='<h3>パートナーを招待</h3><p class="sub" style="margin:0 0 10px">リンクを知っている人だけが入れます。パートナーが入ったら「無効にする」を押すと安心です。</p><div class="row" style="gap:8px"><button type="button" class="btn sm" id="fbInvNew">招待リンクを作る</button><button type="button" class="btn sm ghost" id="fbInvOff" hidden>無効にする</button></div><p class="sub" id="fbInvUrl" style="margin:8px 0 0;word-break:break-all"></p><div class="row" style="gap:8px;margin-top:10px"><button type="button" class="btn sm ghost" id="fbAiTest">AIの接続を確かめる</button><button type="button" class="btn sm ghost" id="fbOut">ログアウト</button></div><p class="sub" id="fbAiRes" style="margin:8px 0 0;word-break:break-all"></p>';
 bk.after(card);
 const $=i=>document.getElementById(i);let cur=null;
 $('fbInvNew').onclick=async()=>{const code=rnd();
  try{await fs.doc('invites/'+code).set({by:auth.currentUser.uid,at:Date.now()})}catch(e){$('fbInvUrl').textContent='作れませんでした。通信を確かめてください。';return}
  if(cur)fs.doc('invites/'+cur).delete().catch(()=>{});cur=code;
  const url=location.origin+location.pathname+'?invite='+code;$('fbInvUrl').textContent=url;$('fbInvOff').hidden=false;
  try{if(navigator.share){await navigator.share({title:'ふたり',text:'二人のアプリに招待します',url});return}}catch(e){if(e?.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);$('fbInvUrl').textContent=url+'（コピーしました）'}catch(e){}};
 $('fbInvOff').onclick=async()=>{if(!cur)return;try{await fs.doc('invites/'+cur).delete();cur=null;$('fbInvUrl').textContent='招待リンクを無効にしました';$('fbInvOff').hidden=true}catch(e){$('fbInvUrl').textContent='無効にできませんでした'}};
 $('fbAiTest').onclick=async()=>{const r=$('fbAiRes');
  if(!(C.ai==='gemini'||C.ai==='claude')){r.textContent='AIはオフの設定です';return}
  r.textContent='確かめています…';lastAIError=null;
  try{const t=await makeAI()('「OK」とだけ返してください');r.textContent='つながっています（'+(C.ai==='gemini'?(gemOk||C.geminiModel):'Claude')+'）：'+String(t).slice(0,40)}
  catch(e){const x=lastAIError||e;r.textContent='つながりませんでした：'+[x?.customErrorData?.status,x?.code,String(x?.message||'').slice(0,160)].filter(Boolean).join(' / ')}};
 $('fbOut').onclick=()=>{if(confirm('ログアウトしますか？'))signOut()}}
ready.then(()=>{if(document.readyState==='loading')addEventListener('DOMContentLoaded',inviteCard,{once:true});else inviteCard()});

// ---------- capabilities ----------
const err=(code,message)=>Object.assign(new Error(message||code),{code});
const b64=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(blob)});
async function callAI(prompt,json,opts){
 const user=await ready,token=await user.getIdToken();
 const images=[];for(const im of(opts?.images||[]).slice(0,4)){if(im instanceof Blob)images.push({media_type:/^image\/(png|gif|webp)$/.test(im.type)?im.type:'image/jpeg',data:await b64(im)})}
 let r;try{r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({prompt:String(prompt),json:!!json,images})})}
 catch(e){throw err('network','通信できませんでした')}
 const body=await r.json().catch(()=>({}));
 if(!r.ok)throw err(r.status===429?'rate_limited':r.status===403||r.status===401?'not_granted':body.code||'failed',body.message);
 if(!json)return body.text||'';
 if(body.data!==undefined)return body.data;
 throw err('bad_json','読み取れませんでした')}
// Gemini through Firebase AI Logic: called straight from the app, no server of our own
const SYS='あなたは二人暮らしのカップルが使う家計・予定・家事のアプリの中のアシスタントです。どちらか一方の味方はしません。指示された形式だけで答えてください。';
function parseJson(text){const t=String(text).replace(/^```(?:json)?\s*|\s*```$/g,'').trim();try{return JSON.parse(t)}catch(e){}
 const a=t.search(/[[{]/),b=Math.max(t.lastIndexOf('}'),t.lastIndexOf(']'));if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1))}catch(e){}}return undefined}
let gem=null,lastAIError=null;
function gemModel(json){const F=window.__fbai;if(!F)throw err('failed','AIを読み込めませんでした');
 gem=gem||F.getAI(F.getApp(),{backend:new F.GoogleAIBackend()});
 return F.getGenerativeModel(gem,{model:C.geminiModel||'gemini-3.6-flash',systemInstruction:SYS,generationConfig:json?{responseMimeType:'application/json'}:{}})}
// Gemini API straight from the browser with a site-restricted key (no App Check needed)
const GEM_MODELS=()=>[...new Set([C.geminiModel||'gemini-3.6-flash','gemini-3.6-flash','gemini-3.5-flash-lite','gemini-2.5-flash'])];
let gemOk=null;
async function geminiRest(parts,json){
 const body={systemInstruction:{parts:[{text:SYS}]},contents:[{role:'user',parts:parts.map(x=>typeof x==='string'?{text:x}:x)}],generationConfig:json?{responseMimeType:'application/json'}:{}};
 let last=null;
 for(const m of gemOk?[gemOk]:GEM_MODELS()){
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':C.geminiKey},body:JSON.stringify(body)}).catch(()=>null);
  if(!r)throw Object.assign(err('network','通信できませんでした'),{customErrorData:{status:0}});
  const d=await r.json().catch(()=>({}));
  if(r.ok){gemOk=m;const c=d.candidates?.[0];if(!c?.content)throw err(d.promptFeedback?.blockReason?'refused':'failed','safety blocked');return(c.content.parts||[]).map(x=>x.text||'').join('')}
  last=Object.assign(new Error(d.error?.message||('HTTP '+r.status)),{code:d.error?.status,customErrorData:{status:r.status}});
  if(r.status!==404)break}
 throw last}
async function callGemini(prompt,json,opts){await ready;
 const parts=[String(prompt)];
 for(const im of(opts?.images||[]).slice(0,4))if(im instanceof Blob)parts.push({inlineData:{mimeType:/^image\/(png|gif|webp)$/.test(im.type)?im.type:'image/jpeg',data:await b64(im)}});
 let text;
 try{text=C.geminiKey?await geminiRest(parts,json):(await gemModel(json).generateContent(parts)).response.text()}
 catch(e){lastAIError=e;const st=e?.customErrorData?.status;
  if(st===429)throw err('rate_limited','混み合っています');
  if(st===401||st===403)throw err('not_granted','AIの設定が終わっていません');
  if(e?.code)console.warn('futari AI:',e.code,e.message);
  throw err(/blocked|safety/i.test(e?.message||'')?'refused':'failed','うまくいきませんでした')}
 if(!json)return text||'';
 const d=parseJson(text);if(d===undefined)throw err('bad_json','読み取れませんでした');return d}
function makeAI(){const call=C.ai==='gemini'?callGemini:callAI;const f=(p,o)=>call(p,false,o);f.json=(p,o)=>call(p,true,o);f.limits=()=>({images:true});return f}

function makeDictation(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return null;
 let rec=null,cb={},state='idle';
 const set=s=>{state=s;cb.state?.({state:s})};
 return{onPartial:f=>{cb.partial=f},onFinal:f=>{cb.final=f},onState:f=>{cb.state=f},
  start:()=>new Promise((ok,no)=>{if(rec)try{rec.abort()}catch(e){}
   rec=new SR();rec.lang='ja-JP';rec.interimResults=true;rec.continuous=true;set('starting');
   rec.onstart=()=>{set('listening');ok()};
   rec.onresult=e=>{let part='';for(let i=e.resultIndex;i<e.results.length;i++){const x=e.results[i];if(x.isFinal)cb.final?.({text:x[0].transcript});else part+=x[0].transcript}if(part)cb.partial?.({text:part})};
   rec.onerror=e=>{const c=e.error==='not-allowed'||e.error==='service-not-allowed'?'not_granted':e.error;if(state==='starting')no(err(c));set('idle')};
   rec.onend=()=>{rec=null;set('idle')};
   try{rec.start()}catch(e){set('idle');no(err('failed'))}}),
  stop:async()=>{try{rec?.stop()}catch(e){}}}}

const downloads={save:async({filename,data})=>{
 const blob=data instanceof Blob?data:new Blob([data],{type:/\.csv$/.test(filename)?'text/csv':/\.json$/.test(filename)?'application/json':'application/octet-stream'});
 const file=new File([blob],filename,{type:blob.type});
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:filename});return}catch(e){if(e?.name==='AbortError')throw err('cancelled')}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}};

const caps={
 db:()=>ready.then(()=>({doc:p=>fs.doc(p),collection:p=>fs.collection(p)})),
 user:()=>ready.then(u=>({id:async()=>u.uid})),
 sample:()=>ready.then(()=>C.ai==='gemini'||C.ai==='claude'||C.ai===true?makeAI():null),
 dictation:()=>Promise.resolve(makeDictation()),
 downloads:()=>Promise.resolve(downloads),
 mcp:()=>Promise.resolve(null)};
window.claude={use:name=>caps[name]?caps[name]():Promise.resolve(null)};
})();
