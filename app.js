{
// ---- the shared database (Supabase). Every request carries this device's sign-in token. ----
const CFG=window.TICKETS_CONFIG||{},HOME=location.origin+location.pathname;
const sess=(()=>{let s={};try{s=JSON.parse(localStorage.getItem('tickets')||'{}')||{}}catch(e){}return{token:s.token||'',group:s.group||null,code:s.code||''}})();
const keep=()=>{try{localStorage.setItem('tickets',JSON.stringify(sess))}catch(e){}};
let groups=[];
async function call(fn,body){
  let r;try{r=await fetch(CFG.supabaseUrl+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:CFG.supabaseKey},body:JSON.stringify(body)})}
  catch(e){throw Error('Couldn’t connect. Check your internet and try again.')}
  if(!r.ok)throw Error(r.status===404?'The database isn’t set up yet.':'The database had a problem (error '+r.status+'). Try again.');
  const j=await r.json();
  if(j&&j.signedOut&&sess.token&&body.p_token===sess.token){sess.token='';keep();group(EMPTY);if(view.v==='person')nav('home');else draw()}
  if(j&&j.error)throw Error(j.error);return j}
const EMPTY={me:'',groups:[],people:[],plans:[],about:[],ratings:[],past:[],fests:[],extras:[]};
const fresh=()=>sess.token?call('wg_state',{p_token:sess.token,p_group:sess.group}):Promise.resolve(EMPTY);
// If someone switched groups while this was on its way, get the group they're looking at now instead.
async function act(action,p){const at=sess.group,r=await call('wg_act',{p_token:sess.token,p_group:at,p_action:action,p});return r.people&&sess.group!==at?fresh():r}
const FN={getGroup:async()=>{const at=sess.group,r=await fresh();return sess.group!==at?fresh():r},
  setPlan:(m,id,st,info)=>act('plan',{show:id,status:st,info}),saveAbout:(m,venue,genres,bio)=>act('about',{venue,genres,bio}),
  rateShow:(m,id,stars,note)=>act('rate',{show:id,stars,note}),saveFestival:(m,f,on)=>act('fest',{...f,on}),
  setExtra:(m,id,on,info)=>act('extra',{show:id,on,info}),
  saveMusic:(m,artist,name,items)=>act('music',{artist:String(artist),name,items}).then(r=>r.music),
  getMusic:a=>sess.token?call('wg_ears',{p_token:sess.token,p_group:sess.group,p_artist:String(a),p_person:null}).then(r=>r.music):Promise.resolve([]),
  getLoved:p=>call('wg_ears',{p_token:sess.token,p_group:sess.group,p_artist:null,p_person:p}).then(r=>r.music),
  findMusic:(path,p)=>sess.token?call('wg_lookup',{p_token:sess.token,p_path:path,p}).then(r=>r.results):Promise.reject(Error('not signed in'))};
const api=(f,...a)=>FN[f](...a);
const FACES='🐸 🦊 🐙 🐻 🐯 🐨 🦄 🐝 🦋 🐢 🦩 🐳 🍒 🍋 🌵 🍄 🌈 🔥 ⭐ 🌙 🪩 🎧 🎸 🥁 🐀 🍕 🔊 👽 🦖 🪲 🕺 🧃 🐼'.split(' '),COL=['#ffd6e8','#ffe08a','#bfe8c9','#bcdcff','#dccbff','#ffc9a8'];
let people=[],plans=[],extras=[],soon=[],K=false,X=false,about=[],ratings=[],past=[],raw=[],me='',F=false,want=null,busy={},ver=0;
const $=i=>document.getElementById(i),pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const day=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const today=key(new Date()),fmt=(s,o)=>day(s).toLocaleDateString('en-US',o);
const ART='Electronic: artist shows',DJ='Electronic: DJ sets';
const genre=s=>s.genre==='Electronic'?(s.kind==='club'?DJ:ART):s.genre||'Other';
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
let all=[],G='',V='',Q='',D='',N=false,W='',home0='',shown=20,cur=today.slice(0,7),months=[];
const both=()=>[...all,...soon].sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue));
const base=()=>(K?soon:Q||V||F||W||X?both():all).filter(s=>(!X||extras.some(x=>x.s===s.id))&&(!N||s.isNew)&&(!F||plans.some(p=>p.s===s.id))&&(!W||plans.some(p=>p.p===W&&p.s===s.id))&&(!G||s.g===G)&&(!V||s.venue===V)&&(!Q||(s.title+' '+s.lineup+' '+s.venue).toLowerCase().includes(Q)));
const avatar=(p,c)=>{const e=el('span','av '+(c||''),p.avatar||'🙂');e.style.background=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#dccbff';return e};
const names=a=>a.map(p=>p.id===me?'You':p.name).join(', ');
// Ticket stock, one colour per genre
const STOCK={[DJ]:'#7fdcf7',[ART]:'#c9b2ff','Rock & indie':'#ffab99','Pop':'#ffb3da','Hip-hop':'#ffe05c','R&B & soul':'#ffc48a','Metal & punk':'#c7ccd6','Latin':'#ffa95e','Country & folk':'#e3c79c','Jazz':'#9fe8c6','Reggae & dancehall':'#b9e36b','Global':'#8fe0d8','Classical':'#e8e0f5','Theme parties':'#ff9ec0'};
const stock=g=>STOCK[g]||'#e9e4f2';
const link=(t,f,c)=>{const b=el('button','lk '+(c||''),t);b.onclick=e=>{e.stopPropagation();f()};return b};
const pop=(t,f,c)=>{const b=el('button','pop '+(c||''),t);b.onclick=f;return b};
const who=id=>people.find(p=>p.id===id);
const mineOn=id=>(plans.find(p=>p.p===me&&p.s===id)||{}).st;
// Details for any show, including ones that are over and have left the listings.
function info(id){
  const s=all.find(x=>x.id===id)||raw.find(x=>x.id===id)||past.find(x=>x.id===id);if(s)return s;
  const rest=id.slice(11),slug=v=>v.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const v=[...new Set([...raw,...past].map(x=>x.venue))].filter(x=>x&&rest.startsWith(slug(x)+'-')).sort((a,b)=>b.length-a.length)[0];
  const t=(v?rest.slice(slug(v).length+1):rest).replace(/-/g,' ');
  return{id,date:id.slice(0,10),time:'',title:t.charAt(0).toUpperCase()+t.slice(1),lineup:'',venue:v||'',genre:'',kind:'',url:''}}
const over=id=>id.slice(0,10)<today;
let slam='';
// When tickets go on sale, read from the scan's note, such as "Jan 18, 2027, 2 PM"
function sale(s){
  const t=String(s.onsale||''),now=new Date,out=[];
  for(const m of t.matchAll(/(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d?):(\d\d))?/g))out.push({d:new Date(+m[1],m[2]-1,+m[3],m[4]?+m[4]:23,m[4]?+m[5]:59),t:!!m[4]});
  for(const m of t.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:,? (\d{4}))?(?:,? (?:at )?(\d{1,2})(?::(\d\d))? ?([ap])\.?m)?/gi)){
    const mo='janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].toLowerCase())/3,h=m[4]?m[4]%12+(m[6].toLowerCase()==='p'?12:0):23;let y=+m[3];
    if(!y){y=now.getFullYear();if(new Date(y,mo,+m[2]+60)<now)y++}
    out.push({d:new Date(y,mo,+m[2],h,m[4]?+(m[5]||0):59),t:!!m[4]})}
  out.sort((a,b)=>a.d-b.d);return out.find(x=>x.d>now)||null}
const saleText=x=>x.d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+(x.t?' at '+x.d.toLocaleTimeString('en-US',{hour:'numeric',minute:x.d.getMinutes()?'2-digit':undefined}):'');
function saleNote(s){
  if(s.status!=='soon'||over(s.id))return[];const x=sale(s),p=el('p','sale');
  if(x){const n=Math.round((new Date(x.d.getFullYear(),x.d.getMonth(),x.d.getDate())-day(today))/864e5);p.classList.add('set');p.append(el('b','','On sale '+saleText(x)),n===0?'That’s today':n===1?'That’s tomorrow':'In '+n+' days')}
  else p.append('Tickets not confirmed yet. They may already be on sale, so tap to check.');return[p]}
const spare=id=>extras.some(x=>x.p===me&&x.s===id);
async function extra(id){
  if(!me){after=()=>extra(id);want=null;return ask()}
  if(busy[id])return;const old=extras,on=!spare(id),s=info(id);busy[id]=1;ver++;
  extras=extras.filter(x=>!(x.p===me&&x.s===id));if(on)extras=[...extras,{p:me,s:id}];draw();
  try{const g=await api('setExtra',me,id,on,{id,date:s.date,title:s.title,lineup:s.lineup,venue:s.venue,genre:s.genre,kind:s.kind,url:s.url});delete busy[id];if(!Object.keys(busy).length)group(g)}
  catch(e){delete busy[id];extras=old;say('That didn’t save. '+msg(e))}
  draw()}
function planBar(s){
  const w=el('div','plan'),mine=mineOn(s.id);
  if(!over(s.id))[['interested','Interested'],['going','Going']].forEach(([k,t])=>{const b=pop(t,()=>{slam=k==='going'&&mine!==k?s.id:'';plan(s.id,mine===k?'':k)});b.setAttribute('aria-pressed',mine===k);b.setAttribute('aria-label',t+': '+s.title);b.disabled=!!busy[s.id];w.append(b)});
  if(!over(s.id)){const b=pop('Have an extra',()=>extra(s.id));b.setAttribute('aria-pressed',spare(s.id));b.setAttribute('aria-label','Have an extra ticket: '+s.title);b.disabled=!!busy[s.id];w.append(b);
    const a=extras.filter(x=>x.s===s.id).map(x=>who(x.p)).filter(Boolean);
    if(a.length){const d=el('div','who xt'),i=el('span');a.slice(0,6).forEach(p=>i.append(avatar(p,'s')));d.append(i,el('span','','Extra ticket: '+names(a)));w.append(d)}}
  [['going',over(s.id)?'Went':'Going'],['interested','Interested']].forEach(([k,t])=>{
    const a=plans.filter(p=>p.s===s.id&&p.st===k).map(p=>who(p.p)).filter(Boolean);
    if(!a.length)return;const d=el('div','who'),i=el('span');a.slice(0,6).forEach(p=>i.append(avatar(p,'s')));d.append(i,el('span','',t+': '+names(a)));w.append(d)});
  return w}
function ticket(s,solo){
  const a=el('article','tk'),t=el('div','bd'),h=el('h3');a.style.setProperty('--c',stock(genre(s)));
  h.append(solo?el('span','',s.title):link(s.title,()=>nav('show',s.id)));if(s.isNew)h.append(el('span','new','New'));t.append(h);
  if(s.lineup&&s.lineup!==s.title)t.append(el('p','',s.lineup));
  t.append(el('p','v',[solo?fmt(s.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'}):'',s.venue,s.time].filter(Boolean).join(', ')));
  if(s.genre)t.append(el('p','',genre(s)));
  t.append(...saleNote(s),...warn(s),planBar(s));a.append(t);
  if(mineOn(s.id)==='going'){a.classList.add('gng');const m=el('span','stamp'+(slam===s.id?' slam':''),over(s.id)?'WENT':'GOING');m.setAttribute('aria-hidden','true');a.append(m);if(slam===s.id)setTimeout(()=>slam='',400)}
  const ok=/^https:\/\//.test(s.url)&&!over(s.id),u=el(ok?'a':'div','st',ok?(s.status==='soon'?(sale(s)?'Sale info':'Check tickets'):/\bra\.co\//.test(s.url)?'See on RA':'Get tickets'):over(s.id)?'Admitted':'Admit one');
  if(ok){u.href=s.url;u.target='_blank';u.rel='noopener';u.setAttribute('aria-label',u.textContent+': '+s.title)}
  a.append(u);
  if(!solo){a.style.cursor='pointer';a.onclick=e=>{if(!e.target.closest('button,a'))nav('show',s.id)}}
  return a}
// Show one person's plans, starting from the month of their first one
function focusOn(id){
  if(id&&!W)home0=cur;W=id;F=K=X=false;D='';shown=20;
  const f=id&&both().find(s=>plans.some(p=>p.p===id&&p.s===s.id));if(f)cur=f.date.slice(0,7);else if(!id&&home0)cur=home0;
  draw();const b=$('crew').querySelector(id?'[aria-pressed=true]':'button');if(b)b.focus({preventScroll:true})}
function whoBar(){
  const b=$('whobar'),p=who(W);b.hidden=!p;if(!p)return b.replaceChildren();
  const own=p.id===me,n=k=>plans.filter(x=>x.p===W&&x.st===k&&(all.some(s=>s.id===x.s)||soon.some(s=>s.id===x.s))).length,g=n('going'),i=n('interested'),t=el('div','g');
  t.append(el('b','',own?'Your plans':p.name+'’s plans'),el('span','',g||i?[g&&g+' going',i&&i+' interested'].filter(Boolean).join(', '):p.hid&&!own?'Kept private in this group':'Nothing yet'));
  const x=pop('✕',()=>focusOn(''),'x');x.setAttribute('aria-label','Back to all shows');
  b.replaceChildren(avatar(p),t,pop(own?'See my page ›':'See '+p.name+'’s page ›',()=>nav('person',p.id),'big'),x)}
function crew(){
  const c=$('crew'),sx=c.scrollLeft;c.replaceChildren();c.hidden=!people.length;
  [...people].sort((a,b)=>(b.id===me)-(a.id===me)||a.name.localeCompare(b.name)).forEach(p=>{
    const n=plans.filter(x=>x.p===p.id&&!over(x.s)).length,b=el('button'),l=p.id===me?'You':p.name;
    b.append(avatar(p),el('span','n',l),el('span','',p.hid?(p.id===me?'hidden here':'private'):n+' planned'));b.setAttribute('aria-label',l+', '+(p.hid?'plans hidden':n+' planned')+'. Show only these');b.setAttribute('aria-pressed',W===p.id);if(W&&W!==p.id)b.className='dim';
    b.onclick=()=>focusOn(W===p.id?'':p.id);c.append(b)});c.scrollLeft=sx;whoBar();
}
// Show ids start with the show's date, so past shows still count after they leave the listings.
function board(){
  const been=id=>new Set(plans.filter(x=>x.p===id&&x.st==='going'&&/^\d{4}-\d\d-\d\d/.test(x.s)&&x.s.slice(0,10)<today).map(x=>x.s)).size;
  const a=people.filter(p=>!p.hid).map(p=>({p,n:been(p.id)})).sort((x,y)=>y.n-x.n||x.p.name.localeCompare(y.p.name));
  a.forEach((x,i)=>x.r=i&&a[i-1].n===x.n?a[i-1].r:i+1);
  const top=a.slice(0,10),mine=a.find(x=>x.p.id===me);if(mine&&!top.includes(mine))top.push(mine);
  $('ranks').replaceChildren(...top.map(x=>{const l=el('li',x.p.id===me?'me':'');l.onclick=()=>nav('person',x.p.id);l.append(el('span','',x.n?x.r:'–'),avatar(x.p),link(x.p.id===me?'You':x.p.name,()=>nav('person',x.p.id),'n'),el('b','',x.n));return l}));
  const w=a.filter(x=>x.n&&x.r===1);
  $('lead').textContent=!w.length?'No shows yet':w.length>2?w.length+' tied with '+w[0].n:w.map(x=>x.p.id===me?'You':x.p.name).join(' & ')+': '+w[0].n+(w[0].n===1?' show':' shows')}
const wide=matchMedia('(min-width:1000px)'),fit=()=>{$('board').open=wide.matches};fit();wide.addEventListener('change',fit);
function group(g){people=g.people;if(W&&!people.some(p=>p.id===W))W='';plans=g.plans;about=g.about||[];ratings=g.ratings||[];past=g.past||[];fests=g.fests||[];extras=g.extras||[];me=g.me||'';groups=g.groups||[];if(g.group){sess.group=g.group;const x=here();if(x&&sess.code!==x.code){sess.code=x.code}keep()}chrome()}
function say(t){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>e.hidden=true,5000)}
const msg=e=>String(e&&e.message||e).replace(/^(Error|Exception): /,'');
async function plan(id,st){const snap=info(id);
  if(!me){want=[id,st];return ask()}
  if(busy[id])return;const old=plans;busy[id]=1;ver++;
  plans=plans.filter(p=>!(p.p===me&&p.s===id));if(st)plans=[...plans,{p:me,s:id,st}];draw();
  try{const g=await api('setPlan',me,id,st,snap&&{id,date:snap.date,title:snap.title,lineup:snap.lineup,venue:snap.venue,genre:snap.genre,kind:snap.kind,url:snap.url});delete busy[id];if(!Object.keys(busy).length)group(g)}
  catch(e){delete busy[id];plans=old;say('That didn’t save. '+msg(e))}
  draw()}
const here=()=>groups.find(g=>g.id===sess.group);
function chrome(){
  const g=here();$('pre').textContent=(g?g.name:'bassheads')+' presents...';$('gbtn').hidden=!g;$('gbtn').textContent=g?g.emoji+' '+g.name+(g.share?'':' (hidden)'):'';
  $('note').textContent=g?g.note:'Got an invite link? Join to see who’s going.';$('mebtn').textContent=me?'My page':'Join or sign in'}
// ---- joining, signing in and groups: one pop-up, filled in as needed ----
let after=null;
const dlg=$('dlg'),dc=$('dc'),shut=()=>{want=after=null;dlg.close()};
dlg.addEventListener('cancel',()=>{want=after=null});
function panel(title,...k){dc.replaceChildren(el('h2','',title),...k.filter(Boolean),Object.assign(el('p'),{id:'err'}));$('err').setAttribute('role','alert');if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const oops=e=>{const x=$('err');if(x&&dlg.open)x.textContent=msg(e);else say(msg(e))};
const row=(...k)=>{const a=el('div','act');a.append(...k.filter(Boolean));return a};
const field=(t,o={})=>{const l=el('label','f',t),i=el(o.area?'textarea':'input','in');Object.assign(i,o.i||{});l.append(i);l.i=i;return l};
const pinField=(t,nu)=>{const f=field(t,{i:{type:'password',maxLength:4,autocomplete:nu?'new-password':'current-password',placeholder:'4 digits'}});f.i.inputMode='numeric';f.i.oninput=()=>f.i.value=f.i.value.replace(/\D/g,'');return f};
// A button that does something online: it waits, and shows what went wrong in the pop-up.
const doing=(t,f,c)=>{const b=pop(t,async()=>{if(b.disabled)return;b.disabled=true;$('err').textContent='';try{await f(b)}catch(e){oops(e)}b.disabled=false},c);return b};
const enterKey=(f,b)=>f.i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b.click()}};
const sure=(t,t2,f)=>{let armed=0;const b=doing(t,async()=>{if(!armed){armed=1;b.textContent=t2;setTimeout(()=>{armed=0;b.textContent=t},4000);return}armed=0;b.textContent=t;await f()});return b};
function facePicker(now){
  let i=now?Math.max(0,FACES.indexOf(now)):Math.floor(Math.random()*FACES.length);const w=el('div');w.id='faces';
  const paint=()=>w.replaceChildren(...FACES.map((f,k)=>{const b=el('button','',f);b.type='button';b.style.background=COL[k%COL.length];b.setAttribute('aria-pressed',k===i);b.setAttribute('aria-label','Avatar '+f);b.onclick=()=>{i=k;paint()};return b}));
  paint();w.get=()=>({avatar:FACES[i],color:COL[i%COL.length]});return w}
const codeOf=t=>{const m=/(?:join\.|^)([a-z0-9]{10})\s*$/i.exec(String(t||'').trim());return m?m[1].toLowerCase():''};
function ask(){me?profile():sess.code?invited(sess.code):enterCode()}
function enterCode(){
  const f=field(me?'Invite link or code':'Your invite link or code',{i:{autocapitalize:'none',autocomplete:'off',spellcheck:false}}),b=doing('Continue',async()=>{const c=codeOf(f.i.value);if(!c)throw Error('That doesn’t look like an invite link. It ends in a 10-character code.');await invited(c)},'big');enterKey(f,b);
  panel(me?'Join another group':'Join or sign in',el('p','',me?'Paste the link someone sent you.':'You need an invite from someone in a group. Been here before? Use your group’s link, then tap your avatar.'),f,row(b,pop('Close',shut)))}
async function invited(code){
  let g;try{g=await call('wg_peek',{p_code:code})}catch(e){if(sess.code===code){sess.code='';keep()}if(!dlg.open)enterCode();return oops(e)}
  if(me){
    const my=groups.find(x=>x.id===g.id);if(my){if(sess.group!==g.id)await switchTo(g.id);if(dlg.open)dlg.close();return say('You’re in '+g.name+'.')}
    const c=shareBox(true,g.name);return panel('Join '+g.name+'?',el('p','',g.emoji+' '+g.people.length+(g.people.length===1?' person':' people')+' in this group.'),c,row(doing('Join',async()=>{take(await call('wg_act',{p_token:sess.token,p_group:null,p_action:'joinGroup',p:{code,share:c.i.checked}}),true);dlg.close();say('You’re in '+g.name+'.')},'big'),pop('Not now',shut)))}
  sess.code=code;keep();
  const known=el('div');known.id='known';g.people.forEach(p=>{const b=el('button');b.append(avatar(p),el('span','nm2',p.name));b.onclick=()=>pinFor(p,g);known.append(b)});
  const n=field('Your name',{i:{maxLength:24,autocomplete:'nickname'}}),f=facePicker(),pin=pinField('Make up a 4-digit PIN',true);
  const b=doing('Join',async()=>{enter(await call('wg_join',{p_code:code,p_name:n.i.value,p_pin:pin.i.value,...(({avatar,color})=>({p_avatar:avatar,p_color:color}))(f.get())}),'Welcome, '+n.i.value.trim()+'.')},'big');enterKey(pin,b);
  panel(g.emoji+' '+g.name,g.people.length&&el('h3','','Been here before? Tap your avatar'),g.people.length&&known,el('h3','','New here? Make a profile'),n,pin,el('p','hint','The PIN is only for signing in on another phone or computer. Don’t use your bank PIN.'),el('div','f','Avatar'),f,row(b,pop('Close',shut)),
    link('Use a different invite',()=>{sess.code='';keep();enterCode()},'alt'))}
function pinFor(p,g){
  const f=pinField(p.open?'Make up a 4-digit PIN':'Your PIN',p.open),b=doing(p.open?'Save PIN':'Sign in',async()=>enter(await call('wg_login',{p_code:g.code,p_person:p.id,p_pin:f.i.value}),'Hi, '+p.name+'.'),'big');enterKey(f,b);
  const h=el('div','whois');h.append(avatar(p),el('b','',p.name));
  panel(p.open?'Is this you?':'Welcome back',h,p.open&&el('p','','Your plans from the old site are here. Pick a PIN so nobody else can use your avatar.'),f,!p.open&&el('p','hint','Forgot it? The owner of your group can reset it.'),row(b,pop('Back',()=>invited(g.code))));f.i.focus()}
// Everything that comes back from the database lands here
function take(r,home){sess.group=r.group;const g=(r.groups||[]).find(x=>x.id===r.group);if(g)sess.code=g.code;keep();ver++;wipe();group(r);if(home&&view.v!=='home')nav('home');else draw()}
const wipe=()=>{Object.keys(lovedCache).forEach(k=>delete lovedCache[k]);if(crate)crate=null};
function enter(r,hello){sess.token=r.token;const w=want,f=after;want=after=null;dlg.close();take(r.state);if(w)plan(...w);if(f)f();else if(hello)say(hello)}
async function switchTo(id){W='';F=false;D='';sess.group=id;take(await fresh(),true)}
function profile(){
  const m=who(me),n=field('Your name',{i:{maxLength:24,value:m.name}}),f=facePicker(m.avatar),pin=pinField('New PIN',true);
  panel('Your profile',n,el('div','f','Avatar'),f,row(doing('Save',async()=>{take(await act('profile',{name:n.i.value,...f.get()}));dlg.close()},'big'),pop('Close',shut)),
    el('h3','','Change your PIN'),el('p','','This signs you out on your other devices.'),pin,row(doing('Change PIN',async()=>{take(await act('pin',{pin:pin.i.value}));dlg.close();say('Your PIN is changed.')}),
    doing('Sign out',async()=>{await act('signOut',{}).catch(()=>{});sess.token='';sess.group=null;keep();dlg.close();wipe();group(EMPTY);nav('home');say('Signed out.')})))}
function shareBox(on,name){const l=el('label','chk'),i=el('input');i.type='checkbox';i.checked=on;const t=el('span');t.append(el('b','','Share my plans and ratings with '+name),el('small','','If this is off, they only see your name and avatar.'));l.append(i,t);l.i=i;return l}
const linkFor=g=>HOME+'#join.'+g.code;
async function copyLink(g){const u=linkFor(g);
  if(navigator.share&&/Mobi|Android/i.test(navigator.userAgent))try{await navigator.share({title:g.name,text:'Join '+g.name+' on Who’s got tickets?',url:u});return}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(u);say('Invite link copied.')}catch(e){prompt('Copy this invite link:',u)}}
function groupsPanel(){
  const g=here();if(!g)return ask();const list=el('div','gl');
  groups.forEach(x=>{const b=el('button','fb'),d=el('span','g');d.append(el('b','',x.emoji+' '+x.name),el('small','',x.n+(x.n===1?' person':' people')+(x.share?'':', your plans are hidden')));b.setAttribute('aria-pressed',x.id===g.id);const s=el('span','tick',x.id===g.id?'Viewing':'Switch');b.append(d,s);b.onclick=()=>x.id===g.id?dlg.close():switchTo(x.id).then(()=>dlg.close()).catch(oops);list.append(b)});
  const c=shareBox(g.share,g.name);c.i.onchange=async()=>{c.i.disabled=true;try{take(await act('share',{group:g.id,on:c.i.checked}));groupsPanel()}catch(e){c.i.checked=!c.i.checked;c.i.disabled=false;oops(e)}};
  panel('Your groups',list,el('h3','',g.emoji+' '+g.name),c,row(pop('Invite people',()=>copyLink(g),'big'),pop(g.own?'Group settings':'About this group',settings)),el('h3','','More groups'),row(pop('Start a group',startGroup),pop('Join with a link',enterCode),pop('Close',shut)))}
function startGroup(){
  const n=field('Group name',{i:{maxLength:30}}),e=field('Emoji',{i:{maxLength:8,value:'🎟️'}});e.classList.add('sm');
  const b=doing('Start it',async()=>{take(await act('newGroup',{name:n.i.value,emoji:e.i.value.trim()}),true);settled()},'big');enterKey(n,b);
  const settled=()=>{const g=here();panel(g.emoji+' '+g.name+' is ready',el('p','','Send this link to anyone you want in the group. Anyone who has it can join.'),el('p','url',linkFor(g)),row(pop('Send the link',()=>copyLink(g),'big'),pop('Done',shut)))};
  panel('Start a group',el('p','','Your profile comes with you. People in this group can’t see who’s in your other groups.'),n,e,row(b,pop('Back',groupsPanel)))}
function settings(){
  const g=here(),kids=[];
  if(g.own){const n=field('Group name',{i:{maxLength:30,value:g.name}}),e=field('Emoji',{i:{maxLength:8,value:g.emoji}}),t=field('Message at the top of the page (optional)',{i:{maxLength:140,value:g.note}});e.classList.add('sm');
    kids.push(n,e,t,row(doing('Save',async()=>{take(await act('editGroup',{group:g.id,name:n.i.value,emoji:e.i.value.trim(),note:t.i.value}));say('Saved.')},'big')))}
  const list=el('div','gl');people.forEach(p=>{const r=el('div','mr'),d=el('span','g');d.append(el('b','',p.id===me?p.name+' (you)':p.name),el('small','',[p.owner?'Owner':'',p.hid?'plans hidden':''].filter(Boolean).join(', ')));r.append(avatar(p),d);
    if(g.own&&p.id!==me){const a=el('span','mb');if(p.reset)a.append(sure('Reset PIN','Reset it?',async()=>{const x=await act('resetPin',{group:g.id,person:p.id});take(x);panel('New PIN for '+p.name,el('p','pin',x.pin),el('p','','Send this to '+p.name+'. They’re signed out everywhere until they use it, and they can change it in their profile. It won’t be shown again.'),row(pop('Done',settings,'big')))}));
      a.append(sure('Remove','Remove '+p.name+'?',async()=>{take(await act('remove',{group:g.id,person:p.id}));settings();say(p.name+' is removed. The invite link changed too.')}));r.append(a)}list.append(r)});
  kids.push(el('h3','','People'),list,el('h3','','Invite link'),el('p','url',linkFor(g)),row(pop('Send the link',()=>copyLink(g),'big'),g.own&&sure('Make a new link','Turn off the old one?',async()=>{take(await act('newCode',{group:g.id}));settings();say('The old link no longer works.')})));
  if(groups.length>1)kids.push(el('h3','','Leave'),row(sure('Leave this group','Leave '+g.name+'?',async()=>{take(await act('leave',{group:g.id}),true);dlg.close();say('You left '+g.name+'.')})));
  panel(g.own?'Group settings':g.emoji+' '+g.name,...kids,row(pop('Back',groupsPanel)))}
$('gbtn').onclick=groupsPanel;
async function sync(){if(document.hidden||!all.length||$('dlg').open||typing()||Object.keys(busy).length)return;const v=ver;
  try{const g=await api('getGroup');if(v===ver&&JSON.stringify([g.people,g.plans,g.about||[],g.ratings||[],g.past||[],g.fests||[],g.extras||[]])!==JSON.stringify([people,plans,about,ratings,past,fests,extras])){group(g);draw()}}catch(e){}}
setInterval(sync,60000);document.addEventListener('visibilitychange',sync);
function calendar(b){
  const n={};b.forEach(s=>n[s.date]=(n[s.date]||0)+1);
  const[y,m]=cur.split('-').map(Number),c=$('cal');c.replaceChildren();
  $('mname').textContent=new Date(y,m-1,1).toLocaleDateString('en-US',{month:'long',year:'numeric'});
  $('prev').disabled=cur<=months[0];$('next').disabled=cur>=months[months.length-1];
  'Sun Mon Tue Wed Thu Fri Sat'.split(' ').forEach(d=>c.append(el('span','',d)));
  for(let i=0;i<new Date(y,m-1,1).getDay();i++)c.append(el('i'));
  for(let d=1;d<=new Date(y,m,0).getDate();d++){
    const k=cur+'-'+pad(d),x=n[k]||0,e=el('button',x?'has':'',d);
    e.disabled=!x;e.setAttribute('aria-pressed',D===k);
    e.setAttribute('aria-label',fmt(k,{month:'long',day:'numeric'})+', '+x+(x===1?' show':' shows'));
    if(x)e.append(el('b','',x));
    e.onclick=()=>{D=D===k?'':k;draw();if(D)$('chips').scrollIntoView({block:'start'})};c.append(e)}
}
function draw(){
  if(view.v!=='home')return page();
  const b=base();if(D&&!b.some(s=>s.date===D))D='';calendar(b);
  const r=D?b.filter(s=>s.date===D):b,L=$('list'),by=new Map,y0=scrollY;
  if(K){const x=r.map(s=>[s,sale(s)]).filter(x=>x[1]).sort((a,b)=>a[1].d-b[1].d).map(x=>x[0]);if(x.length)by.set('sale',x)}
  r.filter(s=>!K||!sale(s)).forEach(s=>by.has(s.date)?by.get(s.date).push(s):by.set(s.date,[s]));
  document.querySelectorAll('#chips button').forEach(e=>e.setAttribute('aria-pressed',e.dataset.g===G));
  $('count').textContent=r.length+(r.length===1?' show':' shows')+(D?' on '+fmt(D,{weekday:'long',month:'long',day:'numeric'}):'');
  $('clear').hidden=!(G||V||Q||D||N||F||W||K||X);$('soon').setAttribute('aria-pressed',K);$('soon').hidden=!soon.length;$('soon').textContent='Tickets TBA: '+soon.length;
  const nx=new Set(extras.filter(x=>!over(x.s)).map(x=>x.s)).size;$('spare').hidden=!nx&&!X;$('spare').textContent='Extra tickets: '+nx;$('spare').setAttribute('aria-pressed',X);$('soonnote').hidden=!K;$('any').setAttribute('aria-pressed',F);crew();board();$('fresh').setAttribute('aria-pressed',N);
  const want=[];if(!r.length)want.push(el('p','empty',N&&!all.some(s=>s.isNew)?'No new shows have been added since Sunday. The daily scan adds them here as they are announced.':W&&who(W)&&!(G||V||Q||D||N)?(W===me?'You have':who(W).name+' has')+' no upcoming plans yet.':F?'No plans here yet. Tap Interested or Going on a show to add one.':'No shows match. Try another genre or clear the filters.'));
  const old=new Map([...L.children].filter(w=>w.k).map(w=>[w.k,w])),state=s=>JSON.stringify([s.id,s.isNew,me,busy[s.id],extras.filter(x=>x.s===s.id).map(x=>x.p),s.status,clash(s).map(f=>f.i+f.a+f.b),plans.filter(p=>p.s===s.id).map(p=>[p.st,who(p.p)])]);
  [...by].slice(0,shown).forEach(([k,ss])=>{
    const id=k+ss.map(s=>s.id).join(),was=old.get(id);
    if(was){[...was.lastChild.children].forEach((a,i)=>{const n=state(ss[i]);if(a.k===n)return;
        const f=[...a.querySelectorAll('button,a')].indexOf(document.activeElement),b=ticket(ss[i]);b.k=n;a.replaceWith(b);if(f>=0){const e=b.querySelectorAll('button,a')[f];if(e)e.focus({preventScroll:true})}});return want.push(was)}
    const w=el('section','day'),g=el('div','tks');w.k=id;
    w.append(el('h2','',k==='sale'?'Dates to know':fmt(k,{weekday:'short',month:'short',day:'numeric'})+(k!=='sale'&&k.slice(0,4)!==today.slice(0,4)?', '+k.slice(0,4):'')),g);
    ss.forEach(s=>{const a=ticket(s);a.k=state(s);g.append(a)});want.push(w)});
  const keep=new Set(want);want.forEach((w,i)=>{while(L.children[i]&&L.children[i]!==w&&!keep.has(L.children[i]))L.children[i].remove();if(L.children[i]!==w)L.insertBefore(w,L.children[i]||null)});
  while(L.children.length>want.length)L.lastChild.remove();
  $('more').hidden=by.size<=shown;if(scrollY!==y0)scrollTo(0,y0);
}
const go=f=>{const[y,m]=cur.split('-').map(Number),d=new Date(y,m-1+f,1);cur=key(d).slice(0,7);D='';draw()};
$('prev').onclick=()=>go(-1);$('next').onclick=()=>go(1);
$('more').onclick=()=>{shown+=20;draw()};
$('q').oninput=e=>{Q=e.target.value.trim().toLowerCase();draw()};
$('ven').onchange=e=>{V=e.target.value;draw()};
$('fresh').onclick=()=>{K=X=false;N=!N;D='';shown=20;draw()};
$('any').onclick=()=>{K=X=false;F=!F;W='';D='';shown=20;draw()};
$('soon').onclick=()=>{K=!K;X=N=false;D='';shown=20;draw()};$('spare').onclick=()=>{X=!X;K=F=N=false;W='';D='';shown=20;draw()};
$('clear').onclick=()=>{N=F=K=X=false;if(W)cur=home0||cur;G=V=Q=D=W='';$('q').value=$('ven').value='';draw()};

const viaServer=(path,params)=>api('findMusic',path,params);
// Music lookup, from Crate Debate (Apple’s iTunes Search API)
// Looks up music in Apple's iTunes Search API, and tidies what comes back.
(function (root) {
  const BASE = "https://itunes.apple.com/";
  const cache = new Map();
  let n = 0;

  // Apple's documented way to call this from a web page is a script tag with a callback.
  function call(path, params) {
    const query = new URLSearchParams({ country: "US", ...params }).toString();
    const id = path + "?" + query;
    if (cache.has(id)) return cache.get(id);
    // On iPhones Apple sends /search to the Music app instead of answering. //search answers everywhere, so try it first.
    const load = (url, wait) => new Promise((resolve, reject) => {
      const cb = "crateCb" + ++n, tag = document.createElement("script");
      const end = (fn, v) => { clearTimeout(timer); tag.remove(); window[cb] = () => {}; fn(v); };
      const fail = () => end(reject, new Error("no answer"));
      const timer = setTimeout(fail, wait);
      window[cb] = (data) => end(resolve, data.results || []);
      tag.onerror = fail;
      tag.src = url + "&callback=" + cb;
      document.head.append(tag);
    });
    // Phones ask our database to look it up first, computers ask Apple first. Each falls back to the other.
    const direct = () => path === "search" ? load(BASE + "/" + id, 7000).catch(() => load(BASE + id, 7000)) : load(BASE + id, 12000);
    const google = () => viaServer(path, { country: "US", ...params });
    const phone = /iPhone|iPod|iPad|Android|Mobile/i.test(navigator.userAgent), why = [];
    const step = (name, f) => f().catch((e) => { why.push(name + ": " + String(e && e.message || e).replace(/^(Error|Exception): /, "")); throw e; });
    const job = (phone ? step("Server", google).catch(() => step("Direct", direct)) : step("Direct", direct).catch(() => step("Server", google)))
      .catch(() => { throw new Error("Apple Music didn’t answer. Wait a moment and try again. (" + why.join(". ") + ")"); });
    cache.set(id, job);
    job.catch(() => cache.delete(id));
    return job;
  }

  // Editions of the same release should count as one thing when friends' scores are combined.
  const EDITION = /\s*[([][^)\]]*\b(deluxe|expanded|remaster(ed)?|anniversary|explicit|clean|bonus|special edition|edition|version originale)\b[^)\]]*[)\]]/gi;
  const clean = (s) => String(s || "").replace(EDITION, "").replace(/\s+-\s+(EP|Single)$/i, "").trim();
  const slug = (s) => clean(s).toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const art = (u) => String(u || "").replace(/^http:/, "https:").replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|png)$/, "/600x600bb.jpg");
  const firstArtist = (r) => r.artistName || "Unknown artist";

  const album = (r) => ({
    id: ("a:" + slug(firstArtist(r)) + "|" + (slug(r.collectionName) || r.collectionId)).slice(0, 280), kind: "album", apple: r.collectionId,
    title: String(r.collectionName).replace(/\s+-\s+EP$/i, " EP"), artist: firstArtist(r), artistId: r.artistId, art: art(r.artworkUrl100),
    genre: r.primaryGenreName || "Other", year: String(r.releaseDate || "").slice(0, 4), count: r.trackCount, url: r.collectionViewUrl,
  });
  const song = (r) => ({
    id: ("s:" + slug(firstArtist(r)) + "|" + (slug(r.trackName) || r.trackId)).slice(0, 280), kind: "song", apple: r.trackId,
    title: r.trackName, artist: firstArtist(r), artistId: r.artistId, art: art(r.artworkUrl100),
    album: clean(r.collectionName), albumApple: r.collectionId, genre: r.primaryGenreName || "Other",
    year: String(r.releaseDate || "").slice(0, 4), ms: r.trackTimeMillis, url: r.trackViewUrl,
  });
  const unique = (list) => { const seen = new Set(); return list.filter((x) => !seen.has(x.id) && seen.add(x.id)); };
  const isAlbum = (r) => r.wrapperType === "collection" && r.collectionId && !/\s-\sSingle$/i.test(r.collectionName);
  const isSong = (r) => r.wrapperType === "track" && r.kind === "song" && r.trackId;

  const searchAlbums = async (term) => unique((await call("search", { term, media: "music", entity: "album", limit: 25 })).filter(isAlbum).map(album));
  const searchSongs = async (term) => unique((await call("search", { term, media: "music", entity: "song", limit: 25 })).filter(isSong).map(song));
  const searchArtists = async (term) => (await call("search", { term, media: "music", entity: "musicArtist", limit: 5 }))
    .filter((r) => r.artistId).map((r) => ({ id: r.artistId, name: r.artistName, genre: r.primaryGenreName || "" }));

  async function getAlbum(appleId) {
    const res = await call("lookup", { id: appleId, entity: "song", limit: 200 });
    const head = res.find((r) => r.wrapperType === "collection");
    if (!head) throw new Error("Apple doesn't have that album any more.");
    return { album: album(head), songs: unique(res.filter(isSong).map(song)) };
  }
  async function getArtist(artistId, entity) {
    const res = await call("lookup", { id: artistId, entity, limit: 200 });
    const head = res.find((r) => r.wrapperType === "artist");
    const own = res.filter((r) => r.artistId === Number(artistId));
    const items = entity === "album" ? unique(own.filter(isAlbum).map(album)).sort((a, b) => b.year.localeCompare(a.year)) : unique(own.filter(isSong).map(song));
    return { name: head ? head.artistName : "", genre: head ? head.primaryGenreName || "" : "", items };
  }

  const api = { searchAlbums, searchSongs, searchArtists, getAlbum, getArtist, slug, clean, album, song, isAlbum };
  root.Catalog = api;
})(typeof window !== "undefined" ? window : globalThis);

$('eq').append(...Array.from({length:64},(_,i)=>{const b=el('i');b.style.setProperty('--h',28+Math.round(72*Math.abs(Math.sin(i*1.7)*Math.cos(i*.45)))+'%');b.style.setProperty('--w',-(i*13%17)/9+'s');b.style.setProperty('--d',(.45+(i*7%11)/12)+'s');return b}));
// Daylight or After hours: starts with the device's setting, then remembers the choice
const root=document.documentElement,dusk=matchMedia('(prefers-color-scheme:dark)');
const label=()=>document.querySelectorAll('.theme').forEach(b=>{const n=root.dataset.theme==='dark'?'Darty':'Afters';b.textContent=n;b.setAttribute('aria-label','Switch to '+n)});
document.querySelectorAll('.theme').forEach(b=>b.onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('tickets_theme',root.dataset.theme)}catch(e){}label()});
dusk.addEventListener('change',()=>{let t;try{t=localStorage.getItem('tickets_theme')}catch(e){}if(!t){root.dataset.theme=dusk.matches?'dark':'light';label()}});label();
// ---- moving between the calendar, a show and a person ----
let view={v:'home',id:''},homeY=0,edit=false;
const hist=()=>({push:(s,_,h)=>history.pushState(s,'',h?'#'+encodeURI(h):HOME)});
const hash=()=>{try{return decodeURI(location.hash.slice(1))}catch(e){return''}};
function nav(v,id,quiet){
  if(view.v==='home')homeY=scrollY;
  if(v==='person'&&!who(id)||v==='show'&&!/^\d{4}-\d\d-\d\d-/.test(id||''))v='home';
  view={v,id};edit=fopen=false;crate=null;
  $('home').hidden=v!=='home';$('page').hidden=v==='home';
  if(!quiet)try{hist().push({v,id},{},v==='home'?'':v+'.'+id)}catch(e){}
  draw();scrollTo(0,v==='home'?homeY:0);if(v!=='home')$('back').focus({preventScroll:true})}
$('back').onclick=()=>crate&&crate.sub?sub('',{},true):nav('home');
function page(){
  const y=scrollY;crew();$('back').textContent=view.v==='show'&&crate&&crate.sub?'‹ The fam’s ranking':'‹ All shows';$('pg').replaceChildren(...(view.v==='person'?personPage(who(view.id)):showPage(info(view.id))));scrollTo(0,y)}
const typing=()=>view.v!=='home'&&(edit||fopen||fbusy||crate&&crate.sub==='rate'||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
function start(){
  const open=h=>{const m=/^(show|person)\.(.+)$/.exec(h||'');m?nav(m[1],m[2],true):draw()};
  // Invite links look like #join.code. The code comes off the address bar once it's read.
  const invite=()=>{const m=/^join\.([a-z0-9]{10})$/i.exec(hash());if(m){history.replaceState({},'',HOME);if(dlg.open)dlg.close();invited(m[1].toLowerCase())}return!!m};
  addEventListener('popstate',e=>{if(invite())return;const s=e.state||{},m=/^(show|person)\.(.+)$/.exec(hash());
    if(s.v==='show'&&view.v==='show'&&view.id===s.id&&crate&&(!s.sub||s.sub==='album'&&crate.album||s.sub==='rate'&&crate.deck))return sub(s.sub||'',{},true);
    s.v?nav(s.v,s.id,true):m?nav(m[1],m[2],true):nav('home','',true)});
  if(invite())draw();else open(hash())}
$('mebtn').onclick=()=>{want=null;me?nav('person',me):ask()};$('festbtn').onclick=()=>openFests();
const send=async(fn,...a)=>{try{group(await api(fn,...a));return true}catch(e){say('That didn’t save. '+msg(e));return false}};
const sec=(t,...k)=>{const s=el('section','sec');s.append(el('h3','',t),...k);return s};
const card=(t,...k)=>{const s=el('section','card');s.append(el('h3','',t),...k);return s};
const starText=n=>'★'.repeat(n)+'☆'.repeat(5-n);
function starPick(id,mine){
  const w=el('div','stars');w.setAttribute('role','group');w.setAttribute('aria-label','Your rating');
  for(let i=1;i<=5;i++){const b=el('button',mine&&mine.n>=i?'on':'','★');b.setAttribute('aria-label',i+(i===1?' star':' stars'));b.setAttribute('aria-pressed',!!mine&&mine.n===i);
    b.onclick=async()=>{const n=mine&&mine.n===i?0:i,old=ratings;ratings=ratings.filter(r=>!(r.p===me&&r.s===id));if(n)ratings=[...ratings,{p:me,s:id,n,note:mine?mine.note:''}];draw();if(!await send('rateShow',me,id,n,mine?mine.note:''))ratings=old;draw()};w.append(b)}
  return w}
function noteBox(id,mine){
  const i=el('input','in');i.maxLength=280;i.placeholder='How was it? Press Enter to save';i.value=mine.note||'';i.setAttribute('aria-label','Your note');
  i.onchange=async()=>{if(await send('rateShow',me,id,mine.n,i.value))say('Saved.')};i.onkeydown=e=>{if(e.key==='Enter')i.blur()};return i}
// ---- a person's page ----
function personPage(p){
  if(!p){setTimeout(()=>nav('home','',true));return[]}
  const own=p.id===me,ps=plans.filter(x=>x.p===p.id),went=ps.filter(x=>x.st==='going'&&over(x.s)),next=ps.filter(x=>!over(x.s)).sort((a,b)=>a.s.localeCompare(b.s)),rs=ratings.filter(r=>r.p===p.id),ab=about.find(a=>a.p===p.id)||{};
  const top=el('div','hero'),g=el('div','g'),nums=el('div','nums');
  [[went.length,went.length===1?'show seen':'shows seen'],[next.length,'planned'],...(rs.length?[[(rs.reduce((n,r)=>n+r.n,0)/rs.length).toFixed(1),'average rating']]:[])].forEach(([n,t])=>{const s=el('span');s.append(el('b','',n),t);nums.append(s)});
  g.append(el('h2','',p.name),nums);top.append(avatar(p,'xl'),g);
  if(own)top.append(pop('Edit profile',()=>{want=null;ask()}));
  if(p.hid&&!own){const c=card('Private here');c.append(el('p','',p.name+' isn’t sharing plans or ratings with this group.'));const w=el('div','two');w.append(c);nums.remove();return[top,w]}
  if(p.hid)g.append(el('p','hint','Only you can see this. You’re not sharing with '+here().name+'.'));
  // counted by how many different shows they went to, are going to or are interested in
  const bars=(title,what,f)=>{const vs={};ps.forEach(x=>{const v=f(info(x.s));if(v){vs[v]=vs[v]||[0,0];vs[v][x.st==='going'?0:1]++}});
    const list=Object.entries(vs).sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]||b[1][0]-a[1][0]||a[0].localeCompare(b[0])).slice(0,6),max=list.length?list[0][1][0]+list[0][1][1]:1,vc=card(title);
    if(!list.length)vc.append(el('p','',(own?'Your':p.name+'’s')+' '+what+' show up here after marking shows Going or Interested.'));
    else{list.forEach(([v,[a,b]])=>{const r=el('div','bar'),i=el('i');[a,b].forEach(n=>{const s=el('span');s.style.width=100*n/max+'%';i.append(s)});r.append(el('span','',v),el('span','',a+b),i);vc.append(r)});
      const k=el('p','key');k.append(el('i'),'Going or went',el('i','k2'),'Interested');vc.append(k)}return vc};
  const two=el('div','two'),taste=own&&edit?aboutForm(ab):aboutCard(p,ab,own);const fc=festCard(p,own);if(own&&(edit||fopen))taste.classList.add('full'),fc.classList.add('full');
  two.append(taste,fc,bars('Most frequented venues','venues',s=>s.venue),bars('Most frequented genres','genres',s=>s.genre&&genre(s)));
  const out=[top,two];
  const loved=el('div');out.push(loved);lovedAlbums(p,loved);
  if(next.length){const c=el('div','card');next.forEach(x=>c.append(gig(x.s,el('p','',x.st==='going'?'Going':'Interested'))));out.push(sec('Coming up',c))}
  const c=el('div','card');
  if(!went.length)c.append(el('p','',own?'Shows you mark Going land here the day after, ready to rate.':'No past shows yet.'));
  went.sort((a,b)=>b.s.localeCompare(a.s)).forEach(x=>{const r=rs.find(r=>r.s===x.s);
    c.append(own?gig(x.s,starPick(x.s,r),...(r?[noteBox(x.s,r)]:[])):gig(x.s,r?el('p','rt',starText(r.n)):el('p','','Not rated yet'),...(r&&r.note?[el('p','','“'+r.note+'”')]:[])))});
  out.push(sec('Past performances',c));return out}
function gig(id,...k){
  const s=info(id),r=el('div','gig'),d=el('div','d',fmt(s.date,{month:'short',day:'numeric'})),m=el('div');
  m.append(link(s.title,()=>nav('show',id)),el('p','',s.venue),...k);r.append(d,m);return r}
function aboutCard(p,ab,own){
  const c=card('Taste'),d=el('dl'),add=(t,n)=>{const x=el('div'),q=el('dd');q.append(n);x.append(el('dt','',t),q);d.append(x)};
  if(ab.venue)add('Favorite venue',ab.venue);
  if(ab.genres){const w=el('div','tags');ab.genres.split(' | ').forEach(g=>{const s=el('span','',g);s.style.setProperty('--c',stock(g));w.append(s)});add('Into',w)}
  if(ab.bio)add('In their words',ab.bio);
  c.append(d.children.length?d:el('p','',own?'Tell everyone your favorite venue and what you listen to.':p.name+' hasn’t filled this in yet.'));
  if(own){const w=el('div','act');w.append(pop(d.children.length?'Edit':'Fill it in',()=>{edit=true;draw()},'big'));c.append(w)}
  return c}
function aboutForm(ab){
  const c=card('Taste'),f=(t,n)=>{const l=el('label','f',t);l.append(n);c.append(l);return n};
  const v=f('Favorite venue',el('input','in'));v.id='favv';v.maxLength=80;v.value=ab.venue||'';v.setAttribute('list','vlist');
  const dl=el('datalist');dl.id='vlist';[...new Set(raw.map(x=>x.venue))].sort().forEach(x=>{const o=el('option');o.value=x;dl.append(o)});
  const got=new Set((ab.genres||'').split(' | ').filter(Boolean)),w=el('div','tags');
  Object.keys(STOCK).forEach(g=>{const b=el('button','',g);b.style.setProperty('--c',stock(g));b.setAttribute('aria-pressed',got.has(g));b.onclick=()=>{got.has(g)?got.delete(g):got.size<6?got.add(g):say('Pick up to 6.');b.setAttribute('aria-pressed',got.has(g))};w.append(b)});
  const l=el('div','f');l.append(el('span','','Music you’re into (up to 6)'),w);c.append(dl,l);
  const b=f('Anything else? Favorite artists, hot takes',el('textarea','in'));b.maxLength=280;b.value=ab.bio||'';
  const a=el('div','act'),s=pop('Save',async()=>{s.disabled=true;if(await send('saveAbout',me,v.value,[...got].join(' | '),b.value))edit=false;s.disabled=false;if(!edit)draw()},'big');
  a.append(s,pop('Cancel',()=>{edit=false;draw()}));c.append(a);return c}
const lovedCache={};
async function lovedAlbums(p,box){
  const show=a=>{if(!a.length)return;const c=el('div','crate');a.slice(-12).reverse().forEach(x=>{const l=el('div','lp'),t=el('div','top'),d=el('div');d.append(el('h4','',x.t),el('p','',x.a));t.append(sleeve(x.art),d);l.append(t);c.append(l)});box.append(sec('Albums '+(p.id===me?'you love':p.name+' loves'),c))};
  try{if(!lovedCache[p.id])lovedCache[p.id]=await api('getLoved',p.id);show(lovedCache[p.id])}catch(e){}}
// ---- a show's page ----
function showPage(s){
  if(crate&&crate.show===s.id&&crate.sub){const box=el('div');drawCrate(box);crate.box=box;return[box]}
  const out=[ticket(s,true)];
  if(over(s.id)){const c=el('div','card'),rs=ratings.filter(r=>r.s===s.id&&who(r.p)),mine=rs.find(r=>r.p===me);
    if(rs.length)c.append(el('p','rt',(rs.reduce((n,r)=>n+r.n,0)/rs.length).toFixed(1)+' ★ from '+rs.length+(rs.length===1?' person':' people')));
    if(mineOn(s.id)==='going'){c.append(starPick(s.id,mine));if(mine)c.append(noteBox(s.id,mine))}
    else if(!rs.length)c.append(el('p','','Nobody has rated this one yet.'));
    rs.filter(r=>r.p!==me).forEach(r=>{const d=el('div','gig');d.append(avatar(who(r.p)));const m=el('div');m.append(el('p','rt',starText(r.n)),el('p','',who(r.p).name+(r.note?': '+r.note:'')));d.append(m);c.append(d)});
    out.push(sec('How was it?',c))}
  const box=el('div');out.push(sec('The lineup',box));
  if(!crate||crate.show!==s.id){crate={show:s.id,names:acts(s),sub:'',tracks:[],open:{},songs:{},votes:[],q:''};if(crate.names[0])findArtist(crate.names[0],true)}
  drawCrate(box);crate.box=box;return out}
// Best guesses at who is playing, headliner first
function acts(s){
  const cut=x=>x.replace(/\([^)]*\)/g,'').replace(/^\s*an? (evening|night) with\s+/i,'').replace(/\s+[-–|]\s+.*$/,'').replace(/\s+(presents?|performing|feat\.?|ft\.?|live|dj set|all (night|day)( long)?|open to close|and more|w\/)(?=\s|$|[:!,.]).*$/i,'').replace(/\s+(world |us |north america(n)? )?tour( \d{4})?$/i,'').replace(/[:*"“”]+$/,'').replace(/\s+/g,' ').trim();
  const split=x=>x.split(/\s*,\s*|\s+b2b\s+|\s+x\s+|\s+\/\s+|\s+with\s+|\s+w\/\s+|\s+\+\s+/i);
  const club=s.kind==='club',t=(s.title||'').replace(/^\s*an? (evening|night) with\s+/i,''),l=split(s.lineup||'').filter(x=>x.trim()),at=t.search(/:\s/);
  const party=x=>/\b(night|invites|\w*days?|party|presents|club|focus|showcase|bowl|fest|festival|nye|nyd|series|sessions?|anniversary|records|nonstop|blackout|guests|friends|happy hour)\b/i.test(x);
  let a=[],z=[];
  // "Artist: Tour Name" is one act. "Party Name: A, B, C" is a list of acts, and the party isn't one of them.
  if(at>0){const head=t.slice(0,at),tail=t.slice(at+1).trim(),many=split(tail).length>2;
    if(/\b(tour|anniversary|celebrat\w+|tribute|experience|music of)\b/i.test(tail)||!many&&/\b(live|years?|shows?|matinee|album|release|covers|concert|party|night)\b/i.test(tail))a=split(head);
    else if(many||party(head)||club&&!l.length)a=split(tail);
    else if(!club)a=split(head);
    else if(split(tail).length>1)a=split(tail)}
  // A club night's title can be the party or the headliner, so it goes last, and only if the lineup doesn't already cover it
  else if(club&&l.length){if(!party(t)&&!l.some(x=>t.toLowerCase().includes(cut(x).toLowerCase())))t.includes(',')?a=split(t):z=split(t)}
  else a=split(t);
  const seen=new Set;
  return[...a,...l,...z].map(cut).filter(x=>x.length>1&&x.length<50&&!/new year|christmas|xmas|festival|\bparty\b|^performing\b/i.test(x)&&!seen.has(x.toLowerCase())&&seen.add(x.toLowerCase())).slice(0,8)}
let crate=null;
const VT=[['love','Love','#d79bbd'],['like','Like','#b7a4e6'],['meh','Meh','#cbc4d8'],['never','Never heard','#e6e2ee']],PTS={love:10,like:7,meh:3};
const redraw=()=>{if(crate&&crate.box&&crate.box.isConnected)drawCrate(crate.box)};
async function findArtist(name,first){
  const c=crate;Object.assign(c,{q:name,busy:true,failed:false,err:'',artist:null,albums:null,hits:[]});if(!first)redraw();
  try{const hits=await Catalog.searchArtists(name);if(crate!==c||c.q!==name)return;c.hits=hits;
    const hit=hits.find(h=>Catalog.slug(h.name)===Catalog.slug(name));
    if(hit)return openArtist(hit);c.busy=false;c.err=hits.length?'':'Apple Music has no artist called “'+name+'”.'}
  catch(e){if(crate!==c)return;c.busy=false;c.failed=true;c.err=msg(e)}
  redraw()}
async function openArtist(h){
  const c=crate;Object.assign(c,{artist:h,busy:true,failed:false,err:'',albums:null,tracks:[],votes:[],open:{},songs:{}});redraw();
  try{const[m,v]=await Promise.all([Catalog.getArtist(h.id,'album'),api('getMusic',h.id).catch(()=>[])]);
    const t=m.items.length?[]:(await Catalog.getArtist(h.id,'song')).items.slice(0,25); // singles only
    if(crate!==c||c.artist!==h)return;c.albums=m.items.slice(0,40);c.tracks=t;c.votes=v}
  catch(e){if(crate!==c||c.artist!==h)return;c.failed=true;c.err=msg(e)}
  c.busy=false;redraw()}
const cover=(u,px)=>{const i=el('img');i.alt='';i.draggable=false;if(/^https:\/\/[\w.-]+\.mzstatic\.com\//.test(u))i.src=u.replace('600x600',px+'x'+px);return i};
function sleeve(u){const s=el('div','slv'),i=cover(u,300);i.loading='lazy';s.append(el('i'),i);return s}
// Ratings are saved together a moment after the last tap
let queue={},timer=0;
const myVote=id=>(crate.votes.find(v=>v.p===me&&v.i===id)||{}).r||'';
function setVote(x,albumId,to){
  const c=crate,h=c.artist;c.votes=c.votes.filter(v=>!(v.p===me&&v.i===x.id));
  const row={i:x.id,t:x.title,al:albumId,art:x.art,r:to};if(to)c.votes.push({p:me,a:h.name,...row});
  (queue[h.id]=queue[h.id]||{h,c,items:{}}).items[x.id]=row;clearTimeout(timer);timer=setTimeout(flush,700)}
async function flush(){
  clearTimeout(timer);const q=queue;queue={};
  for(const{h,c,items}of Object.values(q))try{const v=await api('saveMusic',me,h.id,h.name,Object.values(items));delete lovedCache[me];if(!queue[h.id]&&c.artist===h){c.votes=v;if(c===crate&&c.sub!=='rate')redraw()}}
    catch(e){say('Those ratings didn’t save. '+msg(e));if(c.artist===h){c.votes=await api('getMusic',h.id).catch(()=>c.votes);if(c.sub!=='rate')redraw()}}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
function voteRow(x,albumId){
  const w=el('div','v4'),r=myVote(x.id);w.setAttribute('role','group');w.setAttribute('aria-label',x.title);
  VT.forEach(([k,t,col])=>{const b=el('button','',t);b.style.setProperty('--k',col);b.setAttribute('aria-pressed',r===k);b.onclick=()=>{setVote(x,albumId,myVote(x.id)===k?'':k);redraw()};w.append(b)});return w}
async function getSongs(a){const c=crate;return c.songs[a.id]=c.songs[a.id]||(await Catalog.getAlbum(a.apple)).songs}
async function songs(a){
  const c=crate;c.open[a.id]=!c.open[a.id];if(!c.open[a.id]||c.songs[a.id])return redraw();
  redraw();try{await getSongs(a)}catch(e){c.open[a.id]=false;say(msg(e))}
  if(crate===c)redraw()}
// The ranking is the front of the crate. Rating and one album's songs open over it.
function sub(s,more,quiet){
  if(!crate)return;Object.assign(crate,{sub:s},more);
  if(!quiet&&s)try{hist().push({v:'show',id:view.id,sub:s},{},'show.'+view.id)}catch(e){}
  draw();scrollTo(0,s?0:crate.y||0);if(s)$('back').focus({preventScroll:true})}
const keepY=()=>{if(crate&&!crate.sub)crate.y=scrollY};
function rank(pre,albumId){
  const by={};crate.votes.filter(v=>v.i.startsWith(pre)&&who(v.p)&&(!albumId||v.al===albumId)).forEach(v=>(by[v.i]=by[v.i]||[]).push(v));
  return Object.values(by).map(v=>{const h=v.filter(x=>PTS[x.r]);return{x:v[0],h,avg:h.length?h.reduce((n,x)=>n+PTS[x.r],0)/h.length:0}}).filter(r=>r.h.length).sort((a,b)=>b.avg-a.avg||b.h.length-a.h.length||a.x.t.localeCompare(b.x.t))}
const score=n=>n===10?'10':n.toFixed(1);
const said=h=>VT.slice(0,3).map(([k,t])=>[t,h.filter(y=>y.r===k).map(y=>who(y.p))]).filter(x=>x[1].length).map(([t,a])=>el('small','',t+': '+names(a)));
const raters=()=>[...new Set(crate.votes.map(v=>v.p))].map(who).filter(Boolean);
function drawCrate(box){
  const c=crate,k=[];
  if(c.sub==='rate'&&c.artist)return box.replaceChildren(c.list?listView(c):deckView(c));
  if(c.sub==='album')return box.replaceChildren(albumView(c));
  // the bill, set like a gig poster: headliner on top, then smaller lines
  if(c.names.length>1||c.names[0]&&c.q!==c.names[0]){const w=el('div','bill');w.setAttribute('role','group');w.setAttribute('aria-label','Lineup. Pick an artist');
    [c.names.slice(0,1),c.names.slice(1,3),c.names.slice(3)].forEach((row,n)=>{if(!row.length)return;const l=el('div','b'+n);
      row.forEach(x=>{const b=el('button','',x);b.setAttribute('aria-pressed',c.q===x);b.onclick=()=>findArtist(x);const s=el('span');s.append(b);l.append(s)});w.append(l)});k.push(w);requestAnimationFrame(dots)}
  const f=el('form','find'),i=el('input','in');i.id='afind';i.placeholder=c.names.length?'Someone else? Search an artist':'Search an artist';i.setAttribute('aria-label','Search an artist');f.append(i,pop('Find'));f.onsubmit=e=>{e.preventDefault();if(i.value.trim())findArtist(i.value.trim())};
  if(c.busy)k.push(el('p','','Digging through the crates…'));
  if(c.err)k.push(el('p','',c.err));
  if(c.err&&c.failed){const r=el('div','act');r.append(pop('Try again',()=>c.artist?openArtist(c.artist):findArtist(c.q),'big'));k.push(r)}
  const others=(c.hits||[]).filter(h=>!c.artist||h.id!==c.artist.id);
  if(!c.busy&&!c.artist&&others.length)k.push(el('p','','Which one?'));
  if(c.artist&&c.albums)k.push(famView(c));
  if(!c.busy&&others.length){const w=el('div','pick');w.style.marginTop='10px';others.forEach(h=>w.append(pop(h.name+(h.genre?' ('+h.genre+')':''),()=>openArtist(h))));if(c.artist)k.push(el('p','src','Wrong artist? Try one of these:'));k.push(w)}
  k.push(f,el('p','src','Music and covers come from Apple Music.'));f.style.marginTop='22px';
  const typed=document.activeElement&&document.activeElement.id==='afind'?document.activeElement.value:null;box.replaceChildren(...k);if(typed!==null){i.value=typed;i.focus()}}
// no stray dot where a line of the bill wraps
function dots(){document.querySelectorAll('.bill span').forEach(s=>s.classList.toggle('eol',!!s.nextSibling&&s.nextSibling.offsetTop>s.offsetTop+4))}
addEventListener('resize',dots);if(document.fonts)document.fonts.ready.then(dots);
function startRating(){
  if(!me){after=startRating;want=null;return ask()}
  const c=crate,all=c.albums.length?c.albums:c.tracks;keepY();
  sub('rate',{list:false,deck:{items:all.filter(x=>!myVote(x.id)),n:0,done:[],album:null,total:all.length}})}
async function rateSongs(a){
  if(!me){after=()=>rateSongs(a);want=null;return ask()}
  const c=crate;try{const s=await getSongs(a);if(crate!==c)return;
    const back=c.sub==='rate'&&c.deck&&!c.deck.album?c.deck:null,more={list:false,deck:{items:s.filter(x=>!myVote(x.id)),n:0,done:[],album:a,back,total:s.length}};
    sub('rate',more,c.sub==='rate')}catch(e){say(msg(e))}}
function famView(c){
  const w=el('div','fam'),kind=c.albums.length?'a:':'s:',rows=rank(kind),n=raters().length,has=c.albums.length||c.tracks.length;
  const top=el('div','famtop'),t=el('div','g');t.append(el('h4','',c.artist.name));
  if(rows.length){const v=rows.flatMap(r=>r.h),b=el('div','big10');b.append(el('b','',score(v.reduce((s,x)=>s+PTS[x.r],0)/v.length)),el('span','','fam score'));top.append(b);
    const p=el('div','who'),i=el('span');raters().slice(0,8).forEach(x=>i.append(avatar(x,'s')));p.append(i,el('span','',n+(n===1?' person has':' people have')+' rated '+(n===1&&raters()[0].id===me?'(you)':'')));t.append(p)}
  else t.append(el('p','',has?'No ranking yet. Rate the music to build the fam’s view.':'Apple Music has no releases for this artist.'));
  top.append(t);if(has)top.append(pop('What do you think of this artist’s music?',startRating,'big'));w.append(top);
  if(!rows.length)return w;
  const everyone=n>1?rows.filter(r=>r.h.length===n):[],rest=rows.filter(r=>!everyone.includes(r)),word=kind==='a:'?'albums':'songs';
  const put=(title,a)=>{if(!a.length)return;w.append(el('h4','gh',title));const g=el('div','tiles');a.forEach(r=>g.append(tile(r,n,kind)));w.append(g)};
  put('Everyone’s heard',everyone);put(everyone.length?'Some of us have heard':'The '+word+' so far',rest);
  w.append(el('p','src','Scores are out of 10: Love is 10, Like is 7, Meh is 3. Never heard doesn’t count.'));return w}
function tile(r,n,kind){
  const b=el(kind==='a:'?'button':'div','tile'),a=el('div','art'),p=el('div','who'),i=el('span');a.append(cover(r.x.art,400),el('b','',score(r.avg)));
  r.h.slice(0,5).forEach(v=>i.append(avatar(who(v.p),'s')));p.append(i,el('span','',r.h.length+' of '+n));
  b.append(a,el('span','tt',r.x.t),p);
  if(kind==='a:'){b.setAttribute('aria-label',r.x.t+', '+score(r.avg)+' out of 10, heard by '+r.h.length+' of '+n+'. See songs');b.onclick=()=>{keepY();sub('album',{album:r.x.i})}}return b}
function albumView(c){
  const w=el('div'),r=rank('a:').find(r=>r.x.i===c.album),a=(c.albums||[]).find(x=>x.id===c.album);
  if(!r)return el('p','','Nobody has rated this album yet.');
  const top=el('div','abtop'),d=el('div'),s=el('div','big10');s.append(el('b','',score(r.avg)),el('span','','fam score'));
  d.append(el('h2','',r.x.t),el('p','',c.artist.name+(a?', '+a.year:'')),s,...said(r.h));top.append(cover(r.x.art,600),d);w.append(top);
  const list=rank('s:',c.album),box=card('Songs');
  if(!list.length)box.append(el('p','','No songs rated yet.'));
  list.forEach((x,n)=>{const q=el('div','res'),m=el('div');m.append(el('h4','',x.x.t),...said(x.h));q.append(el('b','r',n+1),m,el('b','sc',score(x.avg)));box.append(q)});
  if(a){const g=el('div','act');g.append(pop('Rate these songs',()=>rateSongs(a),'big'));box.append(g)}
  box.style.marginTop='24px';w.append(box);return w}
// The deck: swipe right to like, left for meh, up to love, down if you've never heard it
const WAY={right:['like',1,0],left:['meh',-1,0],up:['love',0,-1],down:['never',0,1]};
function deckView(c){
  const d=c.deck,w=el('div','deck'),h=el('h2','',d.album?d.album.title:c.artist.name),pr=el('p','prog'),st=el('div','stack'),bs=el('div','ways'),ft=el('div','dfoot');
  pr.setAttribute('aria-live','polite');let flying=false;const al=()=>d.album?d.album.id:'',alOf=x=>x.kind==='album'?x.id:al();
  const face=x=>{const k=el('div','dcard'),t=el('div','dt');k.append(cover(x.art,600));t.append(el('h3','',x.title),el('p','',x.kind==='album'?x.year+(x.count?', '+x.count+(x.count===1?' song':' songs'):''):x.album||x.year));
    if(/^https:\/\//.test(x.url)){const u=el('a','','Listen');u.href=x.url;u.target='_blank';u.rel='noopener';u.draggable=false;t.append(u)}k.append(t);return k};
  const paint=()=>{
    const x=d.items[d.n],nx=d.items[d.n+1],last=d.done[d.done.length-1];st.replaceChildren();ft.replaceChildren();bs.hidden=!x;
    if(x){pr.textContent=(d.n+1)+' of '+d.items.length+(d.album?' songs':c.albums.length?' albums':' songs');
      if(nx){const u=face(nx);u.classList.add('under');u.setAttribute('aria-hidden','true');u.inert=true;st.append(u)}
      const k=face(x),m=el('span','mark');m.setAttribute('aria-hidden','true');k.append(m);st.append(k);drag(k,m)}
    else{pr.textContent='';const e=el('div','fin');e.append(el('h3','',d.items.length?'That’s all of them':'You’ve rated all of these'),el('p','','Your ratings are in the fam’s view.'));
      if(d.back&&d.back.n<d.back.items.length)e.append(pop('Keep going on albums',()=>sub('rate',{deck:d.back},true),'big'));
      e.append(pop('See the fam’s ranking',()=>sub('',{},true),d.back&&d.back.n<d.back.items.length?'':'big'));st.append(e)}
    if(last&&last.x.kind==='album'&&last.r!=='never'){const b=pop('Rate the songs on '+last.x.title,async()=>{b.disabled=true;await rateSongs(last.x);b.disabled=false});b.classList.add('wide');ft.append(b)}
    if(last)ft.append(pop('Undo',()=>{if(flying)return;d.done.pop();d.n--;setVote(last.x,alOf(last.x),'');paint()}));
    ft.append(pop('See as a list',()=>{c.list=true;redraw();scrollTo(0,0)}))};
  const fly=(way,k)=>{const x=d.items[d.n];if(flying||!x)return;flying=true;const[r,dx,dy]=WAY[way];k=k||st.querySelector('.dcard:not(.under)');mark(k.querySelector('.mark'),way,1);
    k.style.transition='transform .28s ease-in,opacity .28s';k.style.transform='translate('+dx*460+'px,'+dy*560+'px) rotate('+dx*22+'deg)';k.style.opacity=0;
    setVote(x,alOf(x),r);d.done.push({x,r});setTimeout(()=>{d.n++;flying=false;paint()},270)};
  const mark=(m,way,o)=>{const v=VT.find(v=>v[0]===WAY[way][0]);m.textContent=v[1];m.className='mark '+way;m.style.opacity=o};
  const drag=(k,m)=>{let on=false,x0=0,y0=0,x=0,y=0,t0=0;
    const way=()=>Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):(y<0?'up':'down');
    k.onpointerdown=e=>{if(flying||e.button||e.target.closest('a'))return;on=true;x0=e.clientX;y0=e.clientY;x=y=0;t0=e.timeStamp;k.setPointerCapture(e.pointerId);k.style.transition='none'};
    k.onpointermove=e=>{if(!on)return;x=e.clientX-x0;y=e.clientY-y0;k.style.transform='translate('+x+'px,'+y+'px) rotate('+x/18+'deg)';mark(m,way(),Math.min(1,Math.hypot(x,y)/90))};
    const end=e=>{if(!on)return;on=false;const far=Math.max(Math.abs(x),Math.abs(y)),fast=far/Math.max(1,e.timeStamp-t0)>.6;
      if(e.type==='pointerup'&&(far>75||far>32&&fast))return fly(way(),k);k.style.transition='transform .35s var(--bob)';k.style.transform='';m.style.opacity=0};
    k.onpointerup=end;k.onpointercancel=end};
  [['left','←','meh'],['down','↓','never'],['up','↑','love'],['right','→','like']].forEach(([way,ar,r])=>{const v=VT.find(v=>v[0]===r),b=el('button');b.style.setProperty('--k',v[2]);const s=el('span','',ar);s.setAttribute('aria-hidden','true');b.append(s,v[1]);b.onclick=()=>fly(way);bs.append(b)});
  w.tabIndex=-1;w.onkeydown=e=>{const way={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];if(way){e.preventDefault();fly(way)}};
  w.append(h,pr,st,bs,ft);paint();setTimeout(()=>{if(w.isConnected&&!$('dlg').open)w.focus({preventScroll:true})});return w}
// Everything at once, to change a rating or skip around
function listView(c){
  const w=el('div'),g=el('div','crate'),h=el('div','lh');h.append(el('h2','',c.artist.name),pop('Back to swiping',()=>{c.list=false;const d=c.deck;d.items=d.items.slice(0,d.n).concat(d.items.slice(d.n).filter(x=>!myVote(x.id)));redraw()}));w.append(h,g);
  if(!c.albums.length)c.tracks.forEach(x=>{const l=el('article','lp'),t=el('div','top'),d=el('div');d.append(el('h4','',x.title),el('p','',x.year));t.append(sleeve(x.art),d);l.append(t,voteRow(x,''));g.append(l)});
  c.albums.forEach(a=>{const l=el('article','lp'),t=el('div','top'),d=el('div'),m=myVote(a.id);
    d.append(el('h4','',a.title),el('p','',a.year));if(/^https:\/\//.test(a.url)){const u=el('a','','Listen');u.href=a.url;u.target='_blank';u.rel='noopener';u.setAttribute('aria-label','Listen to '+a.title+' on Apple Music');d.append(u)}
    t.append(sleeve(a.art),d);l.append(t,voteRow(a,a.id));
    if(m&&m!=='never'){l.append(pop(c.open[a.id]?'Hide songs':'Rate the songs',()=>songs(a)));
      if(c.open[a.id]){const s=el('div');if(!c.songs[a.id])s.append(el('p','sg','Loading songs…'));else c.songs[a.id].forEach(x=>{const r=el('div','sg');r.append(el('p','',x.title),voteRow(x,a.id));s.append(r)});l.append(s)}}
    g.append(l)});return w}

// ---- festivals: pick yours, and tickets on those dates get a heads-up ----
// The list is in festivals.json. x means the festival hasn't confirmed its dates yet.
let FESTS=[];
fetch('festivals.json',{cache:'no-cache'}).then(r=>r.json()).then(l=>{FESTS=l;if(all.length&&!typing())draw()}).catch(()=>{});
let fests=[],fopen=false,fbusy=0;
const festsOf=id=>fests.filter(f=>f.p===id).map(f=>({...f,...(FESTS.find(x=>x.i===f.i)||{})})).filter(f=>f.b>=today).sort((a,b)=>a.a.localeCompare(b.a));
const span=f=>{const o={month:'short',day:'numeric'},s=fmt(f.a,o);return f.a===f.b?s:f.a.slice(0,7)===f.b.slice(0,7)?s+'–'+Number(f.b.slice(8)):s+' – '+fmt(f.b,o)};
const clash=s=>me&&!over(s.id)?festsOf(me).filter(f=>f.a<=s.date&&s.date<=f.b&&!s.title.toLowerCase().includes(f.n.split(',')[0].toLowerCase())):[];
function warn(s){return clash(s).map(f=>{const p=el('p','clash');p.append(el('b','','Festival clash'),' You’re at '+f.n+', '+span(f)+(f.x?' (expected dates)':''));return p})}
async function setFest(f,on){
  const old=fests;fests=fests.filter(x=>!(x.p===me&&x.i===f.i));if(on)fests=[...fests,{p:me,i:f.i,n:f.n,a:f.a,b:f.b}];ver++;fbusy++;
  try{const g=await api('saveFestival',me,{i:f.i,n:f.n,a:f.a,b:f.b},on);if(--fbusy===0)group(g)}
  catch(e){fbusy--;fests=old;say('That didn’t save. '+msg(e));draw()}}
function openFests(){if(!me){after=openFests;want=null;return ask()}nav('person',me);fopen=true;draw();const c=$('fests');if(c)c.scrollIntoView({block:'start'})}
function festCard(p,own){
  const c=card('Festivals');c.id='fests';const mine=festsOf(p.id);
  if(own&&fopen){c.classList.add('full');return festPicker(c)}
  if(!mine.length)c.append(el('p','',own?'Going to any festivals this year? Add them, and shows on the same dates get a warning.':'No festivals added yet.'));
  mine.forEach(f=>{const r=el('div','fr'),d=el('div'),w=el('div','who'),i=el('span'),o=fests.filter(x=>x.i===f.i&&x.p!==p.id).map(x=>who(x.p)).filter(Boolean);
    d.append(el('b','',f.n),el('small','',[span(f),f.x?'expected dates':'',f.c].filter(Boolean).join(', ')));
    if(o.length){o.slice(0,5).forEach(x=>i.append(avatar(x,'s')));w.append(i,el('span','',names(o)+(o.length===1&&o[0].id!==me?' is':' are')+' going too'));d.append(w)}r.append(d);c.append(r)});
  if(own){const a=el('div','act');a.append(pop(mine.length?'Change festivals':'Add festivals',()=>{fopen=true;draw()},'big'));c.append(a)}
  return c}
function festPicker(c){
  const q=el('input','in'),L=el('div','fl');q.type='search';q.placeholder='Search festivals';q.setAttribute('aria-label','Search festivals');
  const cap=key(new Date(day(today).getFullYear()+1,day(today).getMonth(),day(today).getDate()));
  const list=()=>{const t=Catalog.slug(q.value),own=festsOf(me).filter(f=>!FESTS.some(x=>x.i===f.i)),a=[...FESTS.filter(f=>f.b>=today&&f.a<=cap),...own].filter(f=>!t||Catalog.slug(f.n+' '+(f.c||'')).includes(t)).sort((x,y)=>x.a.localeCompare(y.a));
    let m='';L.replaceChildren();
    if(!a.length)L.append(el('p','','Not on the list. Add it below.'));
    a.forEach(f=>{const k=fmt(f.a,{month:'long',year:'numeric'});if(k!==m)L.append(el('h4','',m=k));
      const b=el('button','fb'),d=el('span','g'),i=el('span','av2'),on=()=>fests.some(x=>x.p===me&&x.i===f.i);
      d.append(el('b','',f.n),el('small','',[span(f),f.x?'expected dates':'',f.c].filter(Boolean).join(', ')));
      fests.filter(x=>x.i===f.i&&x.p!==me).map(x=>who(x.p)).filter(Boolean).slice(0,4).forEach(x=>i.append(avatar(x,'s')));
      const s=el('span','tick'),set=()=>{b.setAttribute('aria-pressed',on());s.textContent=on()?'Going':'Add'};b.append(d,i,s);set();b.onclick=()=>{setFest(f,!on());set()};L.append(b)})};
  q.oninput=list;list();
  const f=el('form','own'),n=el('input','in'),a=el('input','in'),b=el('input','in'),lab=(t,x)=>{const l=el('label','f',t);l.append(x);return l};
  n.maxLength=60;n.placeholder='Festival name';a.type=b.type='date';a.min=b.min=today;a.onchange=()=>{b.min=a.value||today;if(!b.value||b.value<a.value)b.value=a.value};
  f.append(el('h4','','Not listed? Add your own'),lab('Name',n),lab('First day',a),lab('Last day',b),pop('Add it'));
  f.onsubmit=e=>{e.preventDefault();const v=n.value.trim();if(!v||!a.value||!b.value)return say('Add a name and both dates.');
    if(b.value<a.value)return say('The last day is before the first day.');if((day(b.value)-day(a.value))/864e5>30)return say('That’s longer than a month. Check the dates.');
    setFest({i:'own-'+a.value+'-'+(Catalog.slug(v).replace(/ /g,'-')||'festival').slice(0,60),n:v,a:a.value,b:b.value},true);n.value=a.value=b.value='';q.value='';list();say(v+' added.')};
  const x=el('div','act');x.append(pop('Done',()=>{fopen=false;draw();$('fests').scrollIntoView({block:'nearest'})},'big'));
  c.append(el('p','','Tap every festival you’re going to. It saves as you go.'),q,L,f,x);return c}

const getList=u=>fetch(u,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(l=>{if(!l.shows||!l.shows.length)throw Error('empty');return l});
async function load(){
  const[l,g]=await Promise.all([getList('listings.json').catch(()=>getList('https://raw.githubusercontent.com/abbobogail/nyc-shows/main/listings.json')),api('getGroup').catch(e=>{setTimeout(()=>say(msg(e)),500);return EMPTY})]);
  return{shows:l.shows,info:l,group:g}}
load().then(({shows:s,info:m,group:gr})=>{
  raw=s;group(gr);
  const wk=new Date();wk.setDate(wk.getDate()-wk.getDay());const since=key(wk);
  all=s.filter(x=>x.status==='onsale'&&x.date>=today).map(x=>({...x,g:genre(x),isNew:!x.baseline&&x.first_seen>=since})).sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue));
  soon=s.filter(x=>x.status==='soon'&&x.date>=today).map(x=>({...x,g:genre(x),isNew:!x.baseline&&x.first_seen>=since})).sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue));
  months=[today.slice(0,7),...both().map(x=>x.date.slice(0,7))];
  const vs=[...new Set(all.map(x=>x.venue))].sort(),c={};all.forEach(x=>c[x.g]=(c[x.g]||0)+1);
  [...new Set(both().map(x=>x.venue))].sort().forEach(v=>{const o=el('option','',v);o.value=v;$('ven').append(o)});
  const gs=[ART,DJ,...Object.keys(c).filter(g=>g!==ART&&g!==DJ).sort()].filter(g=>c[g]);
  const chip=(g,t)=>{const b=el('button','pop',t);if(g)b.style.setProperty('--c',stock(g));b.dataset.g=g;b.onclick=()=>{G=G===g?'':g;shown=20;draw()};$('chips').append(b)};
  chip('','All');$('fresh').textContent='Added since Sunday: '+all.filter(x=>x.isNew).length;gs.forEach(g=>chip(g,g+' '+c[g]));
  $('sum').textContent=all.length+' upcoming shows on sale at '+vs.length+' venues.';
  if(all.length)$('far').textContent='Looking ahead through '+fmt(all[all.length-1].date,{month:'long',day:'numeric',year:'numeric'})+'.';
  $('upd').textContent='Updated '+fmt(m.updated,{month:'long',day:'numeric',year:'numeric'})+'. '+(m.note||'');
  if(all.length&&!all.some(x=>x.date.startsWith(cur)))cur=all[0].date.slice(0,7);
  start();
}).catch(()=>{$('sum').textContent='The listings didn’t load. Refresh the page to try again.'});
}
