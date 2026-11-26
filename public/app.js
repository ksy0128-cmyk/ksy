const $=id=>document.getElementById(id);
const app=$('app'), modal=$('modal');
const weekdays=['일','월','화','수','목','금','토'];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map((v,i)=>i?String(v).padStart(2,'0'):v).join('-');
const dateLabel=key=>{const d=new Date(key+'T12:00:00');return (d.getMonth()+1)+'월 '+d.getDate()+'일 ('+weekdays[d.getDay()]+')';};
const today=()=>dateKey(new Date());
let month=new Date(), group, me, selected, screen='home', pollBusy=false, writes=0, toastTimer;
const sessions=code=>{try{return JSON.parse(localStorage.getItem('uri:'+code)||'[]');}catch{return [];}};
const dot=color=>'<i class="dot" style="--dot:'+color+'"></i>';
const brand='<span class="brand-icon" aria-hidden="true">▦</span>우리언제';
const routeLink=code=>new URL('/?group='+code,location.href).href;
function toast(text){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),2800);}
async function request(path,data){
  const response=await fetch('/api'+path,data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store',signal:AbortSignal.timeout(4000)});
  const result=await response.json();
  if(!response.ok)throw Object.assign(new Error(result.error),{status:response.status});
  return result;
}
function setHeader(){
  $('header').innerHTML='<div class="wrap nav"><a class="brand" href="/">'+brand+'</a>'+ (screen==='calendar'?'<span class="nav-name">'+esc(group.name)+'</span>':'<nav><a href="/#how">이용 방법</a><button class="primary small" data-action="create">새 그룹 만들기</button></nav>')+'</div>';
}
function home(error=''){
  screen='home';group=undefined;me=undefined;selected=undefined;setHeader();
  const days=Array.from({length:35},(_,i)=>{
    const n=i-1, free=[5,6,10,11,13,17,18,20,24,25,27,28].includes(n);
    if(n<1||n>31)return '<span class="demo-empty"></span>';
    return '<span class="demo-day '+(free?'free':'')+(n===13?' demo-selected':'')+'">'+n+(n===13?'<b>★</b>':([3,4,9,12,16,19,23,26,30].includes(n)?'<span>'+dot(n%2?'#F97316':'#8B5CF6')+dot('#06B6D4')+'</span>':''))+'</span>';
  }).join('');
  app.innerHTML=`<section class="hero"><div class="wrap hero-grid"><div class="hero-copy"><h1>친구들 일정,<br>한 달력에서 <em>한눈에</em></h1><p>안 되는 날만 표시하면, 다 같이 만날 날이 보여요.</p><button class="primary hero-button" data-action="create"><b aria-hidden="true">＋</b> 새 그룹 만들기</button><form id="code-form"><label for="digit-0">초대 코드가 있나요?</label><div class="code-line"><div class="digits">${Array.from({length:6},(_,i)=>'<input id="digit-'+i+'" aria-label="초대 코드 '+(i+1)+'번째 문자" autocomplete="off" autocapitalize="characters" spellcheck="false">').join('')}</div><button class="secondary" disabled>참여</button></div><p class="error" role="alert">${esc(error)}</p></form></div>
  <div class="preview" aria-label="그룹 달력 미리보기"><div class="preview-top"><span class="preview-icon">▦</span><div><strong>고딩즈</strong><small>그룹 달력 미리보기</small></div><div class="avatars" aria-hidden="true"><span>하</span><span>민</span><span>서</span></div></div><div class="preview-body"><div class="preview-month"><strong>2026년 12월</strong><span aria-hidden="true">‹　 ›</span></div><div class="demo-grid">${weekdays.map(d=>'<small>'+d+'</small>').join('')}${days}</div><div class="preview-event"><span>★</span><div><small>다음 약속</small><strong>12월 13일 · 18:00 · 송년회</strong></div></div></div></div></div></section>
  <section class="wrap how" id="how"><h2>이렇게 써요</h2><div class="steps"><article><span class="step-icon violet">＋</span><h3>그룹 만들기</h3><p>그룹을 만들고 초대 링크를 친구들에게 보내요.</p></article><article><span class="step-icon blue">▦</span><h3>안 되는 날 표시</h3><p>달력에서 내가 안 되는 날만 골라 표시해요.</p></article><article><span class="step-icon green">✓</span><h3>초록 날에 약속 잡기</h3><p>모두 가능한 날짜에 시간과 장소를 정해요.</p></article></div></section><footer><div class="wrap"><span class="brand">${brand}</span><span>친구들과 약속 잡는 공유 달력</span></div></footer>`;
}
function input(name,label,max){return '<label class="field">'+label+'<span><input name="'+name+'" autocomplete="off" maxlength="'+(max*2)+'" data-max="'+max+'"><small>0/'+max+'</small></span></label>';}
function create(){
  screen='create';setHeader();
  app.innerHTML='<div class="form-area"><form id="create-form" class="card entry"><a class="back" href="/">‹ 처음으로</a><h1>새 그룹 만들기</h1><p>그룹 이름과 친구들이 알아볼 닉네임을 입력해요.</p>'+input('name','그룹 이름',15)+input('nickname','내 닉네임',8)+'<p class="error" role="alert"></p><button class="primary full" disabled>만들기</button></form></div>';
  app.querySelector('input').focus();
}
async function invite(code){
  try {
    const result=await request('/'+code);
    group=result.group;
    const ids=new Set(group.members.map(m=>m.id));
    const saved=sessions(code).filter(m=>ids.has(m.id));
    if(saved.length===1){enter(group,saved[0]);return;}
    screen='invite';setHeader();
    app.innerHTML='<div class="form-area"><form id="join-form" class="card entry"><a class="back" href="/">‹ 처음으로</a><h1>'+esc(group.name)+' 그룹에 초대됐어요</h1><div class="chips">'+group.members.map(chip).join('')+'</div>'+ (saved.length?'<div class="chips">'+saved.map(m=>'<button type="button" class="secondary small" data-identity="'+m.id+'">'+esc(m.name)+'으로 계속</button>').join('')+'</div>':'')+input('nickname','내 닉네임',8)+'<p class="error" role="alert"></p><button class="primary full" disabled>참여하기</button></form></div>';
    app.querySelector('input').focus();
  } catch(e){history.replaceState(null,'','/');home(e.status===404?e.message:'그룹을 확인하지 못했어요. 다시 시도해 주세요');}
}
const chip=m=>'<span class="chip">'+dot(m.color)+esc(m.name)+'</span>';
function enter(next,identity){
  group=next;me=identity;screen='calendar';selected=undefined;month=new Date();
  try{localStorage.setItem('uri:'+group.code,JSON.stringify([me,...sessions(group.code).filter(m=>m.id!==me.id)]));}catch{}
  history.replaceState(null,'',routeLink(group.code));setHeader();
  app.innerHTML='<div class="wrap workspace"><div class="workspace-heading"><h1>'+esc(group.name)+'</h1><p>친구들의 일정을 확인하고 약속을 잡아요.</p></div><div class="workspace-grid"><section class="card calendar" id="calendar"></section><aside id="side"></aside></div></div>';
  draw();
}
function draw(changed=new Set()){
  const yyyy=month.getFullYear(), mm=month.getMonth(), offset=new Date(yyyy,mm,1).getDay(), count=new Date(yyyy,mm+1,0).getDate();
  const dates=Array.from({length:count},(_,i)=>dateKey(new Date(yyyy,mm,i+1)));
  const noFree=dates.some(d=>d>=today())&&!dates.some(d=>d>=today()&&!group.busy[d]);
  const unmarked=group.members.filter(m=>!m.marked).length;
  const focus=document.activeElement?.dataset.date;
  $('calendar').innerHTML='<div class="calendar-head"><h2>'+yyyy+'년 '+(mm+1)+'월</h2><div><button class="secondary icon" data-action="prev" aria-label="이전 달">‹</button><button class="secondary icon" data-action="next" aria-label="다음 달">›</button></div></div>'+(noFree?'<p class="warning">이번 달은 모두 되는 날이 없어요. 1명만 안 되는 날을 확인해 보세요.</p>':'')+
  '<div class="calendar-grid">'+weekdays.map(d=>'<span class="weekday">'+d+'</span>').join('')+'<span></span>'.repeat(offset)+dates.map((d,i)=>{
    const past=d<today(), busy=group.members.filter(m=>Object.hasOwn(group.busy[d]||{},m.id)), event=group.events[d], free=!busy.length;
    return '<button class="day '+(past?'past ':free?'free ':noFree&&busy.length===1?'almost ':'')+(d===today()?'today ':'')+(d===selected?'selected ':'')+(changed.has(d)?'updated':'')+'" data-date="'+d+'" aria-label="'+esc(dateLabel(d)+', '+(free?'모두 가능'+(unmarked?', '+unmarked+'명 미표시':''):busy.length+'명 안 됨')+(event?', '+event.title:''))+'" '+(past?'disabled':'')+(d===selected?' aria-pressed="true"':'')+'><span class="day-top"><strong>'+(i+1)+'</strong>'+(event?'<b class="star">★</b>':free&&unmarked&&!past?'<b class="pending" title="'+unmarked+'명 미표시">⚠ <span>'+unmarked+'</span></b>':'')+'</span>'+(event?'<span class="day-event">'+esc(event.title)+'</span>':'')+(busy.length?'<span class="busy-info"><span>'+busy.slice(0,5).map(m=>dot(m.color)).join('')+(busy.length>5?' +'+(busy.length-5):'')+'</span><small>'+busy.length+'명 안 됨</small></span>':'')+'</button>';
  }).join('')+'</div><div class="legend"><span><i class="key"></i> 모두 가능</span><span>'+dot('#F97316')+' 안 되는 친구</span><span><b class="star">★</b> 확정된 약속</span>'+(unmarked?'<span>⚠ '+unmarked+'명 미표시</span>':'')+'</div>';
  if(focus)$('calendar').querySelector('[data-date="'+focus+'"]')?.focus({preventScroll:true});
  if(!($('side').contains(document.activeElement)&&document.activeElement?.name==='memo'))drawSide();
}
function drawSide(){
  const side=$('side');
  if(!selected){
    const next=Object.entries(group.events).filter(([d])=>d>=today()).sort(([a],[b])=>a.localeCompare(b))[0];
    side.innerHTML='<section class="card side-card"><h2>그룹 정보</h2><div class="invite-code"><div><small>그룹 코드</small><strong>'+group.code+'</strong></div><button class="secondary small" data-action="copy">링크 복사</button></div><h3>멤버 <span>'+group.members.length+'/10</span></h3><ul class="members">'+group.members.map(m=>'<li>'+dot(m.color)+'<span>'+esc(m.name)+(m.id===me.id?' <small>(나)</small>':'')+'</span>'+(!m.marked?'<small class="member-pending">미표시</small>':'')+'</li>').join('')+'</ul>'+(next?'<div class="next-event"><span class="star">★</span><div><small>다음 약속</small><strong>'+esc(next[1].title)+'</strong><p>'+esc([dateLabel(next[0]),next[1].time,next[1].place].filter(Boolean).join(' · '))+'</p></div></div>':'')+'</section>';
    return;
  }
  const entries=group.busy[selected]||{}, mine=Object.hasOwn(entries,me.id);
  const free=group.members.filter(m=>!Object.hasOwn(entries,m.id)), busy=group.members.filter(m=>Object.hasOwn(entries,m.id));
  const event=group.events[selected];
  side.innerHTML='<button class="sheet-shade" data-action="close-date" aria-label="날짜 상세 닫기"></button><section class="card side-card date-panel" aria-label="날짜 상세"><button class="back" data-action="close-date">‹ 그룹 정보로</button><h2>'+dateLabel(selected)+'</h2><h3>내 상태</h3><div class="toggle"><button data-action="free" aria-pressed="'+!mine+'">✓ 가능</button><button data-action="busy" aria-pressed="'+mine+'">안 돼요</button></div>'+(mine?'<label class="field">메모 (선택)<span><input name="memo" data-max="20" maxlength="40" placeholder="예: 알바" value="'+esc(entries[me.id])+'"><small>'+[...entries[me.id]].length+'/20</small></span></label>':'')+'<div class="status-list"><h3 class="free-text">가능 '+free.length+'명</h3><div class="chips">'+free.map(chip).join('')+'</div><h3>안 돼요 '+busy.length+'명</h3><ul class="members">'+busy.map(m=>'<li>'+dot(m.color)+esc(m.name)+(entries[m.id]?'<small>'+esc(entries[m.id])+'</small>':'')+'</li>').join('')+'</ul></div>'+(event?'<p><b class="star">★</b> '+esc([event.title,event.time,event.place].filter(Boolean).join(' · '))+'</p>':'')+(busy.length?'<p class="muted">'+busy.length+'명이 안 되는 날이에요. 그래도 잡을까요?</p>':'')+'<button class="'+(busy.length?'secondary':'primary')+' full" data-action="event">'+(event?'약속 바꾸기':'이날로 약속 잡기')+'</button></section>';
}
function showEvent(){
  const event=group.events[selected];
  modal.innerHTML='<form id="event-form"><button type="button" class="close" data-action="close-modal" aria-label="닫기">×</button><h2>'+dateLabel(selected)+' 약속 잡기</h2>'+input('title','약속 제목 (필수)',20)+'<div class="fields-two"><label class="field">시간 <input type="time" name="time"></label>'+input('place','장소',20)+'</div><p class="error" role="alert"></p><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">취소</button><button class="primary" disabled>확정</button></div></form>';
  if(event){const f=modal.querySelector('form');for(const key of ['title','place','time']){f.elements[key].value=event[key];f.elements[key].dispatchEvent(new Event('input',{bubbles:true}));}}
  modal.showModal();
}
function updateGroup(next){
  if(!group||next.code!==group.code||next.revision<=group.revision)return;
  const changed=new Set([...Object.keys(group.busy),...Object.keys(next.busy),...Object.keys(group.events),...Object.keys(next.events)].filter(d=>JSON.stringify([group.busy[d],group.events[d]])!==JSON.stringify([next.busy[d],next.events[d]])));
  group=next;draw(changed);
}
async function changeAvailability(busy,memo=''){
  const date=selected;
  writes++;
  try{const result=await request('/'+group.code+'/availability',{token:me.token,date,busy,memo});updateGroup(result.group);}
  catch{toast('저장하지 못했어요. 다시 눌러 주세요');}
  finally{writes--;}
}
let memoTimer, memoPending;
function saveMemo(){
  clearTimeout(memoTimer);
  if(!memoPending)return;
  const text=memoPending;
  memoPending=undefined;
  changeAvailability(true,text.value);
}
function selectDate(date){
  saveMemo();
  selected=date;draw();
}
async function perform(action){
  if(action==='create')create();
  if(action==='close-modal')modal.close();
  if(action==='close-date')selectDate(undefined);
  if(action==='prev'||action==='next'){
    saveMemo();selected=undefined;
    month=new Date(month.getFullYear(),month.getMonth()+(action==='prev'?-1:1),1);draw();
    $('calendar').querySelector('[data-action="'+action+'"]').focus({preventScroll:true});
  }
  if(action==='copy'){
    try{await navigator.clipboard.writeText(routeLink(group.code));toast('링크를 복사했어요. 단톡방에 붙여넣어 주세요');}
    catch{window.prompt('초대 링크를 복사해 주세요',routeLink(group.code));}
  }
  if(action==='free'||action==='busy'){
    clearTimeout(memoTimer);memoPending=undefined;
    if(!writes)await changeAvailability(action==='busy',document.querySelector('[name="memo"]')?.value||'');
  }
  if(action==='event'){saveMemo();showEvent();}
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  if(btn.dataset.action)perform(btn.dataset.action);
  if(btn.dataset.date)selectDate(btn.dataset.date);
  if(btn.dataset.identity){const identity=sessions(group.code).find(m=>m.id===btn.dataset.identity);if(identity)enter(group,identity);}
});
document.addEventListener('paste',e=>{
  if(!e.target.closest('.digits'))return;
  e.preventDefault();
  e.target.value=e.clipboardData.getData('text');
  e.target.dispatchEvent(new Event('input',{bubbles:true}));
});
document.addEventListener('input',e=>{
  const el=e.target, form=el.form;
  if(el.closest('.digits')){
    const digits=[...form.querySelectorAll('input')], i=digits.indexOf(el);
    const text=el.value.toUpperCase().replace(/[^A-Z0-9]/g,'');
    el.value='';
    [...text].slice(0,6-i).forEach((c,n)=>digits[i+n].value=c);
    if(text)digits[Math.min(5,i+text.length)].focus();
    form.querySelector('button').disabled=digits.some(d=>!d.value);
    return;
  }
  if(el.dataset.max){
    const chars=[...el.value];el.value=chars.slice(0,Number(el.dataset.max)).join('');
    el.nextElementSibling.textContent=[...el.value].length+'/'+el.dataset.max;
  }
  if(el.name==='memo'){
    memoPending={value:el.value};clearTimeout(memoTimer);memoTimer=setTimeout(saveMemo,450);
  }
  if(form){
    const required={ 'create-form':['name','nickname'],'join-form':['nickname'],'event-form':['title']}[form.id];
    if(required)form.querySelector('button:not([type="button"])').disabled=required.some(n=>!form.elements[n].value.trim());
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!modal.open&&selected){selectDate(undefined);return;}
  if(e.key==='Backspace'&&e.target.closest('.digits')&&!e.target.value){
    const previous=e.target.previousElementSibling;if(previous){previous.focus();previous.value='';previous.dispatchEvent(new Event('input',{bubbles:true}));}
  }
  const date=e.target.dataset.date, step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
  if(date&&step){
    e.preventDefault();
    const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+step);
    if(dateKey(d)<today())return;
    if(d.getMonth()!==month.getMonth()){month=d;draw();}
    $('calendar').querySelector('[data-date="'+dateKey(d)+'"]')?.focus();
  }
});
document.addEventListener('submit',async e=>{
  const form=e.target;e.preventDefault();
  if(form.id==='code-form'){
    const code=[...form.querySelectorAll('input')].map(el=>el.value).join('');
    if(code.length===6){history.replaceState(null,'',routeLink(code));await invite(code);}
    return;
  }
  const error=form.querySelector('.error'), button=form.querySelector('button:not([type="button"])');
  if(!button||button.disabled)return;
  const data=Object.fromEntries(new FormData(form));
  const eventDate=selected;
  button.disabled=true;error.textContent='';
  try{
    if(form.id==='event-form'){
      const existing=group.events[eventDate];
      if(existing&&!window.confirm('이날 이미 약속이 있어요. 바꿀까요?'))return;
      const result=await request('/'+group.code+'/event',{...data,token:me.token,date:eventDate,replace:existing?.id});
      modal.close();selected=undefined;updateGroup(result.group);drawSide();toast('약속을 확정했어요 🎉');
    } else {
      const result=await request(form.id==='create-form'?'':'/'+group.code+'/join',data);
      enter(result.group,result.me);
    }
  } catch(e){error.textContent=e.message||'잠시 후 다시 시도해 주세요';}
  finally{button.disabled=false;}
});
setInterval(async()=>{
  if(screen!=='calendar'||pollBusy)return;
  pollBusy=true;
  try{const result=await request('/'+group.code);$('offline').hidden=true;updateGroup(result.group);}
  catch{$('offline').hidden=false;}
  finally{pollBusy=false;}
},1200);
window.addEventListener('offline',()=>{$('offline').hidden=false;});
const initial=new URLSearchParams(location.search).get('group');
if(initial){home();invite(initial.toUpperCase());}else home();
