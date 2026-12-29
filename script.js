// Shared behavior for register.html, display.html and admin.html.
const mode=document.body.dataset.mode, $=id=>document.getElementById(id);
const fmt=new Intl.DateTimeFormat('he-IL',{timeZone:'Asia/Jerusalem',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const sessionLabels={morning:'לפני ההפסקה',afternoon:'אחרי ההפסקה'};
const sessionHours={morning:'08:00–12:50',afternoon:'13:35–16:00'};
const kindOf=s=>s?.kind==='quick'?'quick':'regular';
const kindLabel=s=>kindOf(s)==='quick'?'תור מהיר':'תור רגיל';
const kindTag=s=>state?.quickEnabled?'<span class="kind-tag '+kindOf(s)+'">'+kindLabel(s)+'</span>':'';
const statuses={active:'בסדנה',waiting:'ממתין/ה',returning:'המשך לאחר ההפסקה',done:'הסתיים',cancelled:'בוטל'};
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const ticket=n=>'<span class="ticket" dir="ltr">#'+String(n).padStart(2,'0')+'</span>';
const text=(id,value)=>{if($(id))$(id).textContent=value};
const show=(id,on)=>{if($(id))$(id).hidden=!on};
function alertMsg(id,message){text(id,message||'');show(id,Boolean(message));}
function timer(ms){const s=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(s/3600)).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function timerHtml(ms,cl=''){return '<strong class="'+cl+'" dir="ltr" data-ms="'+Number(ms||0)+'">'+timer(ms)+'</strong>'}
let state=null,received=0,busy=false,polling=false,token='',staffSession='',kioskConnected=false;
try{if(mode==='admin')staffSession=sessionStorage.getItem('makers-staff')||'';}catch{}
function saveSession(v){staffSession=v||'';try{if(v)sessionStorage.setItem('makers-staff',v);else sessionStorage.removeItem('makers-staff')}catch{}}
try{if(mode==='register')token=localStorage.getItem('makers-ticket')||'';}catch{}
function saveTicket(t){token=t||'';try{if(t)localStorage.setItem('makers-ticket',t);else localStorage.removeItem('makers-ticket')}catch{}}
const form=$('registration-form');
function updateClock(){
 text('clock',fmt.format(Date.now()));
 const elapsed=Math.max(0,Date.now()-received);
 document.querySelectorAll('[data-ms]').forEach(el=>el.textContent=timer(Number(el.dataset.ms)-elapsed));
}
function header(){
 const phase=state?.phase;
 const label=!state?'מתחבר...':phase==='break'?'הסדנה בהפסקה':state.closed?'ההרשמה סגורה':'הסדנה פתוחה';
 $('open-status').className='status '+(!state||state.closed?'muted':phase==='break'?'orange':'green');
 $('open-status').innerHTML='<i></i>'+esc(label);
}
function updateForm(){
 if(!form)return;
 const enabled=Boolean(state?.quickEnabled);
 show('kind-picker',enabled);
 if(!enabled&&form.querySelector('[name=kind][value=regular]'))form.querySelector('[name=kind][value=regular]').checked=true;
 text('duration-label',enabled?'1 / 3.5':'3.5');text('duration-caption',enabled?'שעות · מהיר / רגיל':'שעות עבודה');
 text('duration-consent',enabled?'זמן עבודה מרבי: תור רגיל 3.5 שעות, תור מהיר שעה, עד שעת הסגירה.':'זמן עבודה מרבי: 3.5 שעות, עד שעת הסגירה.');
 const morning=form.querySelector('[value="morning"]');
 morning.disabled=state?.phase!=='morning';if(morning.disabled)morning.checked=false;
 form.querySelector('.morning-closed').hidden=!morning.disabled;
 form.querySelectorAll('.session-option').forEach(el=>el.classList.toggle('selected',el.querySelector('input').checked));
 form.querySelector('button[type=submit]').disabled=busy||!state||state.closed||!form.querySelector('input[name=session]:checked');
}
async function request(payload){
 const response=await fetch(window.WORKSHOP_API,{method:'POST',headers:{'Content-Type':'application/json',...(mode==='admin'&&staffSession?{'x-workshop-session':staffSession}:{})},body:JSON.stringify({...payload,view:mode}),cache:'no-store'});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'אירעה שגיאה.');
 return data;
}
async function fetchState(force=false){
 if((busy&&!force)||polling)return;
 polling=true;
 try{
  const data=await request({action:'state',...(mode==='register'&&token?{ticket:token}:{})});
  if(mode==='admin'&&data.role!=='admin')saveSession('');
  state=data;received=Date.now();kioskConnected=true;
  if(mode==='register'&&token&&!data.mine)saveTicket('');
  if($('error')?.textContent.startsWith('אין חיבור'))alertMsg('error','');
  render();
 }catch(e){kioskConnected=false;alertMsg(mode==='admin'&&$('dashboard').hidden?'login-error':'error','אין חיבור למערכת. מנסים להתחבר מחדש...');}
 finally{polling=false;updateForm();updateKiosk();}
}
async function action(payload){
 if(busy)return;
 busy=true;updateForm();alertMsg('error','');alertMsg('login-error','');alertMsg('notice','');
 try{
  if(payload.action==='logout'){saveSession('');state={...state,role:'public',students:[]};render();return;}
  const data=await request(payload);
  if(payload.action==='register'){saveTicket(data.token);state=data;received=Date.now();render();}
  else if(payload.action==='staffRegister'){form.reset();state=data;received=Date.now();alertMsg('notice','הסטודנט נרשם בהצלחה.');render();}
  else if(payload.action==='login'){saveSession(data.session);$('login-form')?.reset();state=await request({action:'state'});received=Date.now();render();}
  else{state=data;received=Date.now();alertMsg('notice','עודכן בהצלחה');render();}
 }catch(e){alertMsg(mode==='admin'&&$('dashboard').hidden?'login-error':'error',e.message);}
 finally{busy=false;updateForm();}
}
function render(){
 header();if(!state)return;
 if(mode==='register')renderRegistration();
 else if(mode==='display')renderDisplay();
 else renderAdmin();
 updateClock();updateForm();
}
function renderRegistration(){
 text('occupied',state.active+'/5');text('waiting-count',state.waiting);
 const mine=state.mine;
 show('registration-form',!mine);show('my-ticket',!!mine);text('form-title',mine?'התור שלי':'הרשמה לסדנה');
 if(mine){
  alertMsg('notice','');const future=mine.session==='afternoon'&&state.phase!=='afternoon'&&mine.status==='waiting';
  let detail='';
  if(mine.status==='active')detail=timerHtml(mine.remaining,'big-timer')+'<p>ניתן להיכנס לסדנה. עקבו אחר ההנחיות של הצוות.</p>';
  else if(mine.status==='waiting')detail='<p>'+(future?'תורכם יתחיל מ-13:35 בהתאם למקום פנוי. ':'כאשר יתפנה מקום, התור יתעדכן אוטומטית. ')+'מיקום ברשימה: <b>'+esc(mine.position)+'</b>.</p>';
  else if(mine.status==='returning')detail='<p>ניתן להמשיך לאחר ההפסקה רק אם קיים מקום פנוי.</p>';
  else detail='<p>ההרשמה נסגרה. פנו לצוות במקרה הצורך.</p>';
  if(mine.status==='cancelled'&&!state.closed)detail+='<button id="new-ticket" class="ghost">הרשמה חדשה</button>';
  $('my-ticket').innerHTML=ticket(mine.ticket)+'<h2>'+esc(mine.name)+'</h2>'+kindTag(mine)+'<p class="session-badge">'+esc(sessionLabels[mine.session])+' · <bdi dir="ltr">'+esc(sessionHours[mine.session])+'</bdi></p><span class="status '+(mine.status==='active'?'green':'orange')+'"><i></i>'+esc(future?'נרשמתם לאחר ההפסקה':statuses[mine.status])+'</span>'+detail;
  $('new-ticket')?.addEventListener('click',()=>{saveTicket('');state.mine=null;form.reset();render();});
 }else if(state.closed)alertMsg('notice','ההרשמה אינה זמינה כעת.');
 else if(state.phase==='break')alertMsg('notice','ההרשמה פתוחה לאחר ההפסקה. הכניסה תתחדש ב-13:35.');
 else alertMsg('notice','');
}
function groups(){
 const students=state.students||[];
 const active=students.filter(s=>s.status==='active');
 const waiting=students.filter(s=>s.status==='waiting').sort((a,b)=>a.ticket-b.ticket);
 return {active,waiting,current:waiting.filter(s=>s.session===state.phase),future:waiting.filter(s=>s.session==='afternoon'&&state.phase!=='afternoon'),returning:students.filter(s=>s.status==='returning'),done:students.filter(s=>['done','cancelled'].includes(s.status))};
}
function queueNames(rows,future=false){
 if(!rows.length)return '<p class="empty-queue">'+(future?'אין הרשמות לאחר ההפסקה':'אין ממתינים כרגע')+'</p>';
 return '<div class="queue-names">'+rows.map(s=>'<div class="queue-person '+(future?'future-person':'')+'">'+ticket(s.ticket)+'<b>'+esc(s.name)+'</b>'+kindTag(s)+'</div>').join('')+'</div>';
}
function renderDisplay(){
 const g=groups();text('active-count',g.active.length);text('waiting-count',g.current.length);text('future-count',g.future.length);
 text('board-title',state.phase==='break'?'הפסקה עד 13:35':state.phase==='closed'?'הסדנה סגורה':'מי בסדנה?');
 text('waiting-title','רשימת המתנה'+(state.phase==='morning'?' · בוקר':state.phase==='afternoon'?' · אחר הצהריים':''));
 const regular=g.active.filter(s=>kindOf(s)==='regular'),quick=g.active.find(s=>kindOf(s)==='quick');
 const layout=state.quickEnabled?[...Array.from({length:4},(_,i)=>({row:regular[i],kind:'regular'})),{row:quick||regular[4],kind:regular[4]&&!quick?'regular':'quick'}]:Array.from({length:5},(_,i)=>({row:g.active[i],kind:'regular'}));
 $('slots').innerHTML=layout.map(({row,kind})=>{
   const label=state.quickEnabled?'<span class="slot-kind">'+(kind==='quick'?'תור מהיר · שעה':'תור רגיל · 3.5 שעות')+'</span>':'';
   const cls=kind==='quick'?' quick-slot':'';
   return row?'<div class="slot occupied'+cls+'"><div class="slot-top">'+label+ticket(row.ticket)+'</div><div class="slot-name">'+esc(row.name)+'</div><div class="slot-bottom"><span>'+(row.flexible?'המשך עבודה':'זמן נותר')+'</span>'+timerHtml(row.remaining)+'</div></div>':'<div class="slot empty'+cls+'"><div class="slot-top">'+label+'<span class="free-dot"></span></div><div class="slot-free">מקום פנוי</div></div>';
 }).join('');

 $('waiting-list').innerHTML=queueNames(g.current);
 show('future-queue',['morning','break'].includes(state.phase));
 $('future-list').innerHTML=queueNames(g.future,true);
 show('return-line',g.returning.length>0);text('return-line','ממתינים להמשך עבודה: '+g.returning.map(s=>s.name).join(' · '));
}
function info(s){return s.department&&s.phone?esc(s.department)+' · <bdi dir="ltr">'+esc(s.phone)+'</bdi>':'הוספה ידנית'}
function adminRow(s){
 let controls='';
 if(s.status==='active')controls=timerHtml(s.remaining,'row-timer')+'<button class="primary small" data-action="finish" data-id="'+esc(s.id)+'">סיים וקרא לבא</button><button class="ghost small" data-action="cancel" data-id="'+esc(s.id)+'">בטל</button>';
 else if(['waiting','returning'].includes(s.status))controls='<span class="state-tag">'+esc(s.status==='returning'?statuses[s.status]:sessionLabels[s.session])+'</span><button class="ghost small" data-action="cancel" data-id="'+esc(s.id)+'">הסר</button>';
 else controls='<span>'+esc(statuses[s.status])+'</span>';
 return '<div class="admin-row">'+ticket(s.ticket)+'<div class="person"><b>'+esc(s.name)+'</b>'+kindTag(s)+'<small>'+info(s)+(s.flexible?' · המשך מותנה':'')+'</small></div>'+controls+'</div>';
}
function renderAdmin(){
 const authorized=state.role==='admin';show('login',!authorized);show('dashboard',authorized);
 if(!authorized)return;
 const g=groups();text('occupied',g.active.length+'/5');text('waiting-count',g.current.length);text('future-count',g.future.length);text('returning-count',g.returning.length);text('done-count',g.done.length);
 text('toggle',state.manualClosed?'פתח הרשמה':'סגור הרשמה');
 $('active-list').innerHTML=g.active.map(adminRow).join('')||'<p class="empty-queue">אין סטודנטים בסדנה</p>';
 $('waiting-list').innerHTML=[...g.waiting,...g.returning].map(adminRow).join('')||'<p class="empty-queue">אין ממתינים</p>';
 $('done-list').innerHTML=g.done.map(adminRow).join('')||'<p class="empty-queue">אין תורים שהסתיימו היום.</p>';
}
async function renderQR(){
 try{
  const registrationUrl=new URL('register.html',location.href).href;
  const matrix=window.workshopQR(registrationUrl),n=matrix.length;
  const path=matrix.flatMap((line,y)=>line.map((cell,x)=>cell?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'')).join('');
  $('qr').innerHTML='<svg viewBox="0 0 '+(n+8)+' '+(n+8)+'" role="img" aria-label="קוד QR להרשמה" shape-rendering="crispEdges"><rect width="'+(n+8)+'" height="'+(n+8)+'" fill="white"/><path d="'+path+'" fill="black"/></svg>';

 }catch{ $('qr').textContent='לא ניתן לטעון QR';}
}
if(form){
 form.addEventListener('change',updateForm);
 form.addEventListener('submit',e=>{e.preventDefault();const fields=Object.fromEntries(new FormData(form));action({action:mode==='admin'?'staffRegister':'register',...fields});});
}
$('login-form')?.addEventListener('submit',e=>{e.preventDefault();action({action:'login',code:new FormData(e.target).get('code')});});
$('logout')?.addEventListener('click',()=>action({action:'logout'}));
$('toggle')?.addEventListener('click',()=>action({action:'toggle'}));
$('reset')?.addEventListener('click',()=>{if(confirm('למחוק את כל ההרשמות של היום?'))action({action:'reset'});});
$('dashboard')?.addEventListener('click',e=>{const button=e.target.closest('button[data-action]');if(!button||busy)return;if(button.dataset.action==='cancel'&&!confirm('לבטל את ההרשמה?'))return;action({action:button.dataset.action,id:button.dataset.id});});

// Kiosk uses the existing live queue and the same registration fields and API.
// The shared kiosk never stores student tokens or details in browser storage.
const kioskForm=$('kiosk-form'), kioskDialog=$('kiosk-dialog'), staffDialog=$('staff-dialog');
let kioskTimer, staffTimer;
function updateKiosk(){
 if(!kioskForm)return;
 const ready=kioskConnected&&!!state&&!state.closed;
 const quick=Boolean(state?.quickEnabled);
 show('kiosk-kind-picker',quick);
 if(!quick)kioskForm.querySelector('[name=kind][value=regular]').checked=true;
 const morning=kioskForm.querySelector('[value=morning]');
 morning.disabled=state?.phase!=='morning';if(morning.disabled)morning.checked=false;
 kioskForm.querySelector('.morning-closed').hidden=!morning.disabled;
 kioskForm.querySelectorAll('.session-option').forEach(el=>el.classList.toggle('selected',el.querySelector('input').checked));
 text('kiosk-duration-consent',quick?'זמן עבודה מרבי: תור רגיל 3.5 שעות, תור מהיר שעה, עד שעת הסגירה.':'זמן עבודה מרבי: 3.5 שעות, עד שעת הסגירה.');
 kioskForm.querySelector('button[type=submit]').disabled=busy||!ready||!kioskForm.querySelector('[name=session]:checked');
 $('kiosk-open').disabled=!ready||busy;
 $('kiosk-close').disabled=busy;
 $('staff-open').disabled=busy;
}
function resetKiosk(){
 clearTimeout(kioskTimer);kioskForm.reset();show('kiosk-form',true);show('kiosk-success',false);alertMsg('kiosk-error','');updateKiosk();
}
function kioskIdle(){
 clearTimeout(kioskTimer);kioskTimer=setTimeout(()=>{if(kioskDialog.open&&!busy)kioskDialog.close()},90000);
}
function clearKioskStaff(){try{sessionStorage.removeItem('makers-staff')}catch{}}
function staffIdle(){clearTimeout(staffTimer);staffTimer=setTimeout(()=>{if(staffDialog.open)staffDialog.close()},120000);}
if(kioskForm){
 $('kiosk-open').addEventListener('click',()=>{if(busy)return;resetKiosk();kioskDialog.showModal();kioskIdle();});
 $('kiosk-close').addEventListener('click',()=>{if(!busy)kioskDialog.close();});
 $('kiosk-done').addEventListener('click',()=>kioskDialog.close());
 kioskDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 kioskDialog.addEventListener('close',()=>{resetKiosk();fetchState();});
 kioskForm.addEventListener('input',()=>{updateKiosk();kioskIdle();});
 kioskForm.addEventListener('change',()=>{updateKiosk();kioskIdle();});
 kioskForm.addEventListener('submit',async(e)=>{
   e.preventDefault();if(busy||!kioskConnected||!state||state.closed||!kioskForm.reportValidity())return;
   busy=true;clearTimeout(kioskTimer);alertMsg('kiosk-error','');updateKiosk();
   try{
     const fields=Object.fromEntries(new FormData(kioskForm));
     const data=await request({action:'register',...fields});
     if(!data.mine)throw Error('לא התקבל אישור הרשמה. פנו לצוות.');
     kioskForm.reset();show('kiosk-form',false);show('kiosk-success',true);
     text('kiosk-ticket','#'+String(data.mine.ticket).padStart(2,'0'));
     text('kiosk-confirmation',data.mine.status==='active'?'אפשר להיכנס לסדנה.':'עקבו אחר מסך התורים.');
     kioskTimer=setTimeout(()=>{if(kioskDialog.open)kioskDialog.close()},15000);
   }catch(e){alertMsg('kiosk-error',e.message||'לא ניתן להשלים את ההרשמה.');kioskIdle();}
   finally{busy=false;updateKiosk();fetchState();}
 });
 const frame=$('staff-frame');
 $('staff-open').addEventListener('click',()=>{if(busy)return;clearKioskStaff();staffDialog.showModal();frame.src='admin.html';staffIdle();});
 $('staff-close').addEventListener('click',()=>staffDialog.close());
 staffDialog.addEventListener('close',()=>{clearTimeout(staffTimer);frame.src='about:blank';clearKioskStaff();fetchState();});
 staffDialog.addEventListener('pointerdown',staffIdle);
 staffDialog.addEventListener('keydown',staffIdle);
 frame.addEventListener('load',()=>{if(!staffDialog.open)return;try{
   const doc=frame.contentDocument;
   doc.querySelectorAll('.toolbar a').forEach(a=>a.hidden=true);
   ['pointerdown','keydown','input','touchstart'].forEach(evt=>doc.addEventListener(evt,staffIdle,{passive:true}));
 }catch{}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(staffDialog.open)staffDialog.close();if(kioskDialog.open&&!busy)kioskDialog.close();}});
 updateKiosk();
}

if(location.protocol==='file:'){
 alertMsg(mode==='admin'?'login-error':'error','יש לפרסם את האתר ב-GitHub Pages ולפתוח את הקישור. אין לפתוח את קובץ ה-HTML ישירות.');
 if($('login-form'))$('login-form').querySelector('button').disabled=true;
}else{
 fetchState();setInterval(()=>{if(!document.hidden)fetchState();},mode==='register'?15000:10000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)fetchState();});
 if(mode==='display'&&$('qr'))window.addEventListener('load',renderQR,{once:true});
}
updateClock();setInterval(updateClock,1000);
