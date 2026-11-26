const colors = ['#EF4444','#F97316','#EAB308','#22C55E','#06B6D4','#3B82F6','#8B5CF6','#EC4899','#14B8A6','#A16207'];
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const respond = (value, status=200) => Response.json(value,{status,headers:{'cache-control':'no-store'}});
function fail(message,status=400){throw Object.assign(new Error(message),{status});}
function field(value,max,message,required=true){
  const text = typeof value==='string' ? value.trim() : '';
  if((required&&!text)||[...text].length>max) fail(message);
  return text;
}
const notFound='그룹을 찾을 수 없어요. 코드를 다시 확인해 주세요';
const publicGroup = ({members,...group}) => ({...group,members:members.map(({token,...member})=>member)});
const member = (name,index) => ({id:crypto.randomUUID(),token:crypto.randomUUID(),name,color:colors[index],marked:false});
function validDate(date){
  const parsed = new Date(date+'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(+parsed)&&parsed.toISOString().slice(0,10)===date;
}
export async function api(request, db){
  try {
    const [,prefix,code,action]=new URL(request.url).pathname.split('/');
    if(prefix!=='api') return respond({error:'경로를 찾을 수 없어요'},404);
    if(request.method==='POST'&&!request.headers.get('content-type')?.startsWith('application/json')) fail('JSON 요청이 필요해요',415);
    if(request.method==='POST'&&!code){
      const body=await request.json();
      const name=field(body.name,15,'그룹 이름은 1~15자로 입력해 주세요');
      const me=member(field(body.nickname,8,'닉네임은 1~8자로 입력해 주세요'),0);
      for(let attempt=0;attempt<8;attempt++){
        const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%alphabet.length]).join('');
        const group={code,name,members:[me],busy:{},events:{},revision:1};
        if(await db.create(code,group)) return respond({group:publicGroup(group),me},201);
      }
      fail('코드를 발급하지 못했어요. 다시 시도해 주세요',503);
    }
    if(!/^[A-Z0-9]{6}$/.test(code||'')) fail(notFound,404);
    if(request.method==='GET'&&!action){
      const group=await db.get(code);
      if(!group) fail(notFound,404);
      return respond({group:publicGroup(group)});
    }
    if(request.method!=='POST') fail('요청을 처리할 수 없어요',405);
    const body=await request.json();
    for(let attempt=0;attempt<8;attempt++){
      const group=await db.get(code);
      if(!group) fail(notFound,404);
      let me;
      if(action==='join'){
        const name=field(body.nickname,8,'닉네임은 1~8자로 입력해 주세요');
        if(group.members.some(m=>m.name.normalize('NFKC').toLowerCase()===name.normalize('NFKC').toLowerCase())) fail('이미 있는 닉네임이에요',409);
        if(group.members.length>=10) fail('이 그룹은 가득 찼어요 (최대 10명)',409);
        me=member(name,group.members.length);
        group.members.push(me);
      } else {
        me=group.members.find(m=>m.token===body.token);
        if(!me) fail('이 기기에서 먼저 그룹에 참여해 주세요',403);
        if(!validDate(body.date)) fail('날짜를 다시 확인해 주세요');
        if(action==='availability'){
          const entries=group.busy[body.date]??={};
          if(body.busy) entries[me.id]=field(body.memo,20,'메모는 20자까지 쓸 수 있어요',false);
          else delete entries[me.id];
          if(!Object.keys(entries).length) delete group.busy[body.date];
          me.marked=true;
        } else if(action==='event'){
          if(group.events[body.date] && group.events[body.date].id!==body.replace) fail('이날 이미 약속이 있어요. 바꿀까요?',409);
          const title=field(body.title,20,'약속 제목은 1~20자로 입력해 주세요');
          const place=field(body.place,20,'장소는 20자까지 쓸 수 있어요',false);
          const time=body.time||'';
          if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail('시간을 다시 확인해 주세요');
          group.events[body.date]={id:crypto.randomUUID(),title,time,place};
        } else fail('요청을 처리할 수 없어요',404);
      }
      const previous=group.revision++;
      if(await db.update(code,previous,group)) return respond({group:publicGroup(group),...(action==='join'?{me}:{})});
    }
    fail('변경이 많아요. 잠시 후 다시 시도해 주세요',409);
  } catch(error){
    if(error instanceof SyntaxError) return respond({error:'입력값을 다시 확인해 주세요'},400);
    if(!error.status) console.error(error);
    return respond({error:error.status?error.message:'잠시 후 다시 시도해 주세요'},error.status||500);
  }
}
