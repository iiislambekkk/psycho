// Team workspace. All writes include an account binding and the last known revision.
let principal=null, query='', scope='all', opening=false
const leader=()=>!!D?.me.owner, myId=()=>D.me.person
const nameOf=id=>person(id)?.name||'Не назначено'
const canAI=()=>!!principal?.user&&(principal.owner||principal.demo)
const logo=()=>'<div class="brand"><span class="mark"><i></i><i></i><i></i></span>Баланс</div>'
const personOptions=(optional=false)=>[...(optional?[[0,'Не выбрано']]:[]),...D.staff.map(p=>[p.id,p.name+' · '+p.role])]
const badge=(label,value)=>`<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`
const note=(k,title,value='',required=false)=>`<label>${title}<textarea name="${k}" rows="2" maxlength="800" ${required?'required':''}>${esc(value)}</textarea></label>`
const labelDate=d=>nice(d)+' '+d.slice(0,4)
const todayText=()=>week===mon(today)?'Текущая неделя':'План на '+nice(week)+' — '+nice(add(week,6))
const pupil=()=>person(myId())
const flag=t=>({pending:'Ждёт ответа',changes:'Новые условия',declined:'Возвращено',review:'На проверке',approved:'Принято',accepted:'Согласовано'})[t.agreement]||''
const flagPill=t=>flag(t)?pill(flag(t),['accepted','approved'].includes(t.agreement)?'green':t.agreement==='review'?'purple':'amber'):''
const isPending=t=>['pending','changes','declined'].includes(t.agreement)
const summary=(s,cls='green')=>`<div class="notice ${cls}">${esc(s)}</div>`
const launchDemo=async()=>{
 if(busy)return toast('Дождитесь ответа Советника.')
 await api('demo',{sample:sample()});location.reload()
}
function authPage(signup=false){
 document.body.className='entry'
 $('aside').innerHTML=''
 main.innerHTML=`<div class="welcome"><div class="scene">${logo()}
 <div class="pitch"><span class="eyebrow">ПЛАНИРОВАНИЕ ДЛЯ ШКОЛ</span>
 <h1>Общее дело.<br><em>Ясные роли.</em></h1>
 <p>Обсудите нагрузку, договоритесь о полномочиях и помогите коллегам вовремя.</p>
 <div class="illustration">${previewMap(false)}</div></div><span class="tagline">Баланс для педагогических команд</span></div>
 <div class="access"><div class="loginbox"><div class="authTabs">${button('signinTab','Вход',!signup?'chosen':'')}${button('signupTab','Регистрация',signup?'chosen':'')}</div>
 <h2>${signup?'Создать аккаунт':'Войти в «Баланс»'}</h2><p>${signup?'Создайте команду или присоединитесь по приглашению коллеги.':'Откройте план и проверьте договорённости команды.'}</p>
 <form id="authForm">
 ${signup?field('name','Имя и фамилия','','text','maxlength="80" autocomplete="name" required'):''}
 ${field('email','Электронная почта','','email','required autocomplete="email" placeholder="school@example.kz" maxlength="254"')}
 ${field('password','Пароль','','password','required minlength="8" maxlength="256" placeholder="Не меньше 8 символов" autocomplete="'+(signup?'new-password':'current-password')+'"')}
 ${signup?`<label>Как начать?<select id="joinMode"><option value="new">Создать свою команду</option><option value="join">Ввести код приглашения</option></select></label>
 <div id="joinField">${field('team','Команда или школа','','text','required maxlength="90"')}</div>`:''}
 <p class="err" role="alert" id="authError"></p>
 <button class="primary" type="submit">${signup?'Создать аккаунт':'Войти'} →</button></form>
 <div class="divider">или</div>${button('demo','Открыть демо выставки','demoCta')}
 <small>Учебный пример с четырьмя ролями. Регистрация не нужна.</small></div></div></div>`
 if(signup)$('#joinMode').onchange=e=>$('#joinField').innerHTML=e.target.value==='join'?field('invite','Одноразовый код приглашения'):field('team','Команда или школа','','text','required maxlength="90"')
 $('#authForm').onsubmit=async e=>{
  e.preventDefault()
  const b=e.target.querySelector('button');b.disabled=true
  const values=Object.fromEntries(new FormData(e.target))
  try{await api(signup?'register':'signin',values);location.reload()}
  catch(err){$('#authError').textContent=err.message;b.disabled=false}
 }
}
function setPlan(x){
 D=x;principal=x.me;demo=principal.demo
 if(x.invite)delete D.invite
}
async function boot(){
 try{
  principal=(await api('session')).me
  if(!principal){authPage();return}
  setPlan(await api('planner'))
  if(demo)week=mon(D.events.find(e=>e.id==='expo')?.date||today)
  else if(!leader())page='inbox'
  const back=sessionStorage.getItem('meetingReturn')
  sessionStorage.removeItem('meetingReturn')
  if(demo&&back){
   const state=JSON.parse(back)
   presenting=!!state.presenting
   page='meeting';meetingQuestion=state.id;meetingStep=Object.hasOwn(meetingSteps,state.step)?state.step:'plan'
   agendaId=state.event
   if(state.week)week=state.week
  }
  document.body.className=''
  render()
  if(location.pathname==='/advisor'&&canAI())openAI()
  setInterval(syncPlan,6000)
  window.addEventListener('focus',syncPlan)
 }catch(e){main.innerHTML=summary(e.message,'amber')+button('reload','Обновить')}
}
async function syncPlan(){
 if(!D||opening||document.hidden||saving||busy||dlg.open||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return
 opening=true
 try{
  const {v}=await api('revision')
  if(D.v!==v){
   const next=await api('planner')
   if(next.v>D.v&&!dlg.open&&!saving&&!busy){
    setPlan(next);undoState=null;render();toast('Изменения команды загружены')
   }
  }
 }catch(e){if([401,409].includes(e.status))location.reload()}
 finally{opening=false}
}
async function team(op,id,values={}){
 const res=await api('team',{...values,id,op,v:D.v})
 const code=res.invite
 setPlan(res);undoState=null
 return code
}
function sheet(title,body,submit,caption='Сохранить',wide=false){
 form.innerHTML=`<div class="head"><h2>${esc(title)}</h2>${button('close','✕','quiet')}</div>${body}<p id="err" role="alert"></p>${submit?`<div class="sheetEnd">${button('close','Отмена','quiet')}<button type="submit" class="primary">${caption}</button></div>`:''}`
 dlg.classList.toggle('wide',wide)
 saveFn=submit;form.removeFn=null
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
dlg.addEventListener('close',()=>dlg.classList.remove('wide'))
Object.assign(icons,{
 inbox:'M3 4h18v16H3z M3 13h6l1 3h4l1-3h6',
 decisions:'M4 4h6v6H4z M14 14h6v6h-6z M10 7h7v4 M14 8l3 3 3-3 M7 10v7h4',
 pulse:'M2 12h5l3-8 4 16 3-8h5',
 arrow:'M4 12h16 M14 6l6 6-6 6',logout:'M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5'
})
Object.assign(nav,{inbox:'Мои дела',decisions:'Кто решает',pulse:'Пульс команды',chart:'Нагрузка',people:'Команда'})
function queue(){
 let rows=[]
 if(pupil().hours?.length&&!pupil().hoursConfirmed)rows.push({title:'Подтвердите доступное время',sub:'График работы',id:myId(),act:'editHours',verb:'Проверить'})
 for(const e of D.events){
  const a=e.agenda
  if(e.date>=today&&eventGroup(e).includes(myId())){
   const slot=presence(pupil(),e.date,clockMin(e.time),eventLength(e),e.id)
   if(slot.level!=='free')rows.push({title:e.name,sub:slot.text,date:e.date,act:'openFinder',id:e.id,verb:'Сверить график'})
  }
  if(!a)continue
  if(a.pending&&leader()||a.liaison===myId()&&!a.read||a.reply&&a.coordinator===myId())
   rows.push({title:e.name,sub:a.pending&&leader()?'Запрос на продление':a.liaison===myId()&&!a.read?'Оповестить команды':'Доработать программу',act:'agendaOpen',date:e.date,verb:'Открыть',id:e.id})
 }
 const add=(t,verb,desc)=>rows.push({title:t.name,sub:desc,verb,id:t.id,act:'card',date:t.date})
 for(const t of D.tasks.filter(t=>!t.done)){
  const mine=t.who===myId()
  if(leader()&&t.stage==='help')add(t,'Помочь',t.kind||'Запрос поддержки')
  else if(leader()&&t.agreement==='review')add(t,'Проверить','Сдан результат')
  else if(leader()&&t.agreement==='changes')add(t,'Обсудить','Предложены другие условия')
  else if(leader()&&t.agreement==='declined')add(t,'Пересмотреть','Исполнитель вернул задачу')
  else if(mine&&t.agreement==='accepted'&&t.feedback)add(t,'Доработать','Есть замечания руководителя')
  else if(mine&&t.agreement==='pending')add(t,'Ответить','Вам предложили поручение')
  else if((mine||leader())&&t.agreement==='accepted'&&t.question&&!t.paired&&(!t.answered||t.both&&leader()))add(t,'Сверить','Границы полномочий')
  else if(mine)add(t,'Открыть',stages[stage(t)])
  else if(leader()&&(!t.who||t.date<today))add(t,'Открыть',!t.who?'Нет исполнителя':'Прошёл срок')
 }
 for(const d of D.decisions){
  const id=myId()
  if(!d.outcome&&d.ballot&&!d.ballot.revealed&&!d.ballot.voted)
   rows.push({title:d.name,sub:'Независимый выбор',date:d.date,id:d.id,act:'meetVoice',verb:'Ответить'})
  else if(!d.outcome&&[d.driver,d.approver,d.consult].includes(id)||d.outcome&&id===d.inform&&!d.read)
   rows.push({title:d.name,sub:d.outcome?'Новое решение':id===d.approver?'За вами решение':'Ожидается мнение',date:d.date,id:d.id,act:'decisionCard',verb:'Подробнее'})
 }
 for(let p of D.polls)if(!p.closed&&!p.voted)rows.push({title:p.name,sub:'Добровольный опрос',act:'vote',id:p.id,verb:'Ответить'})
 return rows
}
function queueList(list){
 return list.map(r=>`<div class="actionRow"><div><small>${esc(r.sub)}${r.date?' · '+nice(r.date):''}</small><b>${esc(r.title)}</b></div>${button(r.act,r.verb,'soft',r.id)}</div>`).join('')||empty('Нет дел, требующих вашего ответа.')
}
function render(){
 if(page!=='meeting')presenting=false
 document.body.classList.toggle('presenting',presenting)
 const actions=queue(), pending=actions.length
 const groupLinks=keys=>keys.map(k=>button('nav',icon(k)+nav[k]+(k==='inbox'&&pending?'<strong>'+pending+'</strong>':''),page===k?'on':'',k)).join('')
 $('aside').innerHTML=logo()+`<div class="teamTitle">${esc(D.title)}</div>
 <small>ПЛАН</small>${groupLinks(['overview','meeting','inbox','board','tasks','date'])}
 <small>ДЕЛЕГИРОВАНИЕ</small>${groupLinks(['people','hours','chart','decisions','risk','pulse','journal'])}
 <div class="bottom">${undoState?button('undo','↶ Отменить шаг','quiet'):''}
 ${button('demo',demo?(D.me.user?'Моя команда':'Выйти из демо'):'Демо выставки','soft')}
 ${button('profile',who(pupil()),'profile')}</div>`
 $('#scope').textContent=(demo?'Демо':D.title)+' · неделя с '+nice(week)
 const can=leader()
 const header=`<div class="head top"><div class="row">${button('menu','☰','mobile')}<h1>${nav[page]}</h1></div>
 <div class="row">${button('print',icon('print'),'quiet')}${canAI()?button('advisor',icon('ai')+' Советник','purple'):''}
 ${page==='meeting'?button('present','Режим показа','primary'):can?button('create','＋ Создать','primary'):button('profile','Мой профиль','primary')}</div></div>`
 const switcher=demo?`<div class="head demoStrip"><b>Демо выставки</b><div class="row"><small>Смотреть как</small><select id="persona" aria-label="Роль в демо">${options(personOptions(),myId())}</select>${button('reset','Заново','quiet')}${button('demo','Выйти','quiet')}</div></div>`:''
 const period=['overview','board','tasks','chart','risk'].includes(page)?`<div class="head period"><div class="row">${button('prev','‹')}<b>${nice(week)} — ${labelDate(add(week,6))}</b>${button('next','›')}${button('now','Сегодня','quiet')}</div>
 ${can?button('task','＋ Поручение','soft'):pill('Педагог','blue')}</div>`:''
 const views={hours:hoursPage,meeting:meetingPage,overview:()=>dashboard(actions),inbox:()=>'<section><h2>К ответу и в работе</h2><p class="note">Все сроки, включая другие недели</p>'+queueList(actions)+'</section>',board,people:teamPage,date:calendar,tasks:taskList,chart:workload,risk:risks,journal,decisions:decisionPage,pulse:pulsePage}
 main.innerHTML=(presenting?'':header+switcher+period)+views[page]()
 if(page==='chart')projection()
 if(page==='tasks')applySearch()
 if(!can){
  main.querySelectorAll('.ticket select,[data-a=coach],[data-a=pair],[data-a=newDate]').forEach(x=>{if(x.dataset.a==='newDate')x.disabled=true;else x.hidden=true})
  main.querySelectorAll('[draggable]').forEach(x=>x.draggable=false)
 }
 if(!canAI())main.querySelectorAll('[data-a=coach]').forEach(x=>x.hidden=true)
}
function dashboard(actions){
 const tasks=weekly(), capacity=D.staff.reduce((v,p)=>v+p.capacity,0), assigned=sum(tasks.filter(t=>t.who)), complete=tasks.filter(t=>t.done).length
 const over=D.staff.filter(p=>load(p)>p.capacity), top=over[0]
 const pctDone=capacity?Math.round(100*assigned/capacity):0
 const waiting=tasks.filter(isPending).length
 const reserved=sum(tasks.filter(isPending))
 let headline=top?nameOf(top.id).split(' ')[0]+' не укладывается в лимит':tasks.length?'План на неделю':'С чего начнём?'
 let caption=top?'Нужно освободить '+(load(top)-top.capacity)+' мин. Баланс времени команды за неделю — '+(capacity-assigned)+' мин.':tasks.length?'Завершено '+complete+' из '+tasks.length+' поручений. '+(waiting?'Требуют согласования — '+waiting+'.':'Проверьте, всем ли понятно, кто принимает решения.'):'Добавьте коллег, пригласите их в команду и создайте первое мероприятие по шаблону.'
 const primary=tasks.length?button('nav',top?'Начать планёрку →':'Открыть доску →','lime',top?'meeting':'board'):leader()?button('templates','Выбрать шаблон →','lime')+button('staff','Добавить коллегу','ghost'):button('nav','Мои дела →','lime','inbox')
 return `<div class="splash"><div><span class="eyebrow">${esc(todayText())}</span><h2>${esc(headline)}</h2><p>${esc(caption)}</p><div class="row">${primary}</div></div><div class="dial" style="--n:${pctDone}%"><div><strong>${capacity?pctDone+'%':'—'}</strong><small>загрузка</small></div></div></div>
 <div class="figures">${[['people','В команде',D.staff.length,'people'],['tasks','Поручения',tasks.length,'tasks'],['chart','Минут в плане',assigned+' / '+capacity,'chart'],['risk','Сигналы',issues().length,'risk']].map(([k,s,n,id])=>button('nav',icon(k)+'<span>'+s+'<b>'+n+'</b></span>','metric',id)).join('')}</div>
 <div class="grid"><section><div class="head"><h2>Нагрузка команды</h2>${button('nav','Подробнее →','quiet','chart')}</div><small>${reserved?'Из них '+reserved+' мин ещё не согласованы.':'Учитываем поручения по неделе срока.'}</small>
 ${D.staff.map(p=>`<div class="item"><div class="head">${who(p)}${pill(load(p)+' / '+p.capacity+' мин',color(load(p),p.capacity))}</div>${bar(load(p),p.capacity)}</div>`).join('')}</section>
 <section><div class="head"><h2>Мои дела</h2>${button('nav','Все '+actions.length+' →','quiet','inbox')}</div>${queueList(actions.slice(0,4))}</section></div>
 <section><div class="head"><h2>Мероприятия</h2>${leader()?button('templates','Создать по шаблону','soft'):''}</div>
 ${D.events.filter(e=>e.date>=week).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5).map(e=>`<div class="actionRow"><div><b>${esc(e.name)}</b><small>${labelDate(e.date)} · ${esc(e.time)} · ${esc(e.place)}</small></div>${button('openFinder','Проверить графики','soft',e.id)+button('openEvent','Поручения','quiet',e.id)}</div>`).join('')||empty('Предстоящих мероприятий нет.')}</section>
 ${canAI()?commandBar():''}`
}

function teamPage(){
 return `<div class="head blockTitle"><p>${D.staff.filter(p=>p.linked).length} участников с доступом · ${D.staff.length} профилей</p>${leader()?button('staff','＋ Добавить сотрудника','primary'):''}</div>
 <div class="stack">${D.staff.map(p=>`<section>${who(p)}<p class="note">${esc(p.skills||'Нет навыков')}<br>${esc(p.schedule)}</p><div class="row">${button('editHours',icon('hours')+' График','soft',p.id)}${pill(p.hoursConfirmed?'Подтверждён':p.hours?.length?'Уточнить':'Не заполнен',p.hoursConfirmed?'green':'neutral')}${p.fileName?pill('Есть файл','blue'):''}</div>${bar(load(p),p.capacity)}<div class="head blockTitle">${pill(load(p)+' / '+p.capacity+' мин',color(load(p),p.capacity))}${pill(p.linked?'В команде':'Без входа',p.linked?'green':'neutral')}</div>
 <div class="row">${leader()||p.id===myId()?button('staff','Профиль','',p.id):''}${leader()&&!p.linked?button('invite','Пригласить','soft',p.id):''}${button('byPerson','Поручения','quiet',p.id)}</div></section>`).join('')}</div>`
}
function taskList(){
 const items=filter?D.tasks.filter(t=>t.event===filter):weekly()
 const all=items.filter(t=>scope==='all'||scope==='mine'&&t.who===myId()||scope==='open'&&!t.done||scope==='late'&&!t.done&&t.date<today||scope==='waiting'&&isPending(t)||scope==='person'+t.who)
 return `<section><div class="row">
 <input id="search" placeholder="Поиск поручений" aria-label="Поиск поручений" value="${esc(query)}">
 <select id="eventFilter" aria-label="Мероприятие">${options([['','Все за неделю'],...D.events.map(e=>[e.id,e.name+' · все даты'])],filter)}</select>
 <select id="scopeFilter" aria-label="Статус">${options([['all','Все'],['mine','Мои'],['open','Открытые'],['waiting','Обсуждаются'],['late','Просрочены'],...D.staff.map(p=>['person'+p.id,p.name])],scope)}</select></div>
 ${all.sort((a,b)=>a.date.localeCompare(b.date)).map(t=>`<div class="actionRow searchable" data-find="${esc((t.name+' '+t.rule+' '+nameOf(t.who)).toLowerCase())}"><div><small>${esc(eventBy(t.event)?.name)} · ${labelDate(t.date)} · ${t.min} мин</small><b>${esc(t.name)}</b>
 <div class="row">${pill(stages[stage(t)],tones[stage(t)])}${flagPill(t)}${esc(nameOf(t.who))}</div></div><div class="row">${leader()&&!t.done?button('compare','Подбор','quiet',t.id):''}${button('card','Открыть','soft',t.id)}</div></div>`).join('')}
 <div id="noResults" class="empty" ${all.length?'hidden':''}>По этим условиям поручений нет.</div></section>`
}
function applySearch(){
 const rows=[...main.querySelectorAll('.searchable')]
 rows.forEach(x=>x.hidden=!x.dataset.find.includes(query.toLowerCase()))
 if($('#noResults'))$('#noResults').hidden=rows.some(x=>!x.hidden)
}
function risks(){
 let list=issues().map(([c,h,text,id,event])=>({c,h,text,id,event}))
 return mind()+`<section class="spaced"><h2>Что обсудить на встрече</h2><p class="note">Проверяем лимиты, сроки и распределение. Если половина из четырёх и более задач у одного человека, стоит обсудить нагрузку. Сигнал сам по себе ничего не говорит о мотивах.</p>
 ${list.map(({c,h,text,id,event})=>`<div class="notice ${c}"><b>${esc(h)}</b><small>${esc(text)}</small>${id?button('card','К поручению →','quiet',id):''}${event?button('openFinder','Найти время →','quiet',event):''}${h.startsWith('Перегрузка')?button('nav','Сравнить варианты','quiet','chart'):''}</div>`).join('')||empty('По этим правилам сигналов нет.')}</section>`
}
function workload(){
 const choices=weekly().filter(t=>!t.done)
 if(!choices.length)return '<section>'+empty('На этой неделе нет открытых поручений. '+(leader()?button('task','Создать поручение','primary'):''))+'</section>'
 const match=(p,t)=>!!t.skill&&p.skills.toLowerCase().split(/[,;]/).some(s=>s.trim()===t.skill.toLowerCase().trim())
 const relief=choices.filter(t=>person(t.who)&&load(person(t.who))>person(t.who).capacity&&D.staff.some(p=>p.id!==t.who&&match(p,t)&&load(p)+t.min<=p.capacity))
 const t=choices.find(x=>x.id===filter)||relief.sort((a,b)=>b.min-a.min)[0]||choices[0]
 filter=t.id
 const candidates=D.staff.map(p=>{
  const before=load(p),after=load(p,week,t.id)+t.min
  const timing=taskTime(p,t)
  return {p,before,after,fit:match(p,t),timing,available:after<=p.capacity&&timing.level==='free'}
 }).sort((a,b)=>Number(b.available)-Number(a.available)||Number(b.fit)-Number(a.fit)||a.after/(a.p.capacity||.01)-b.after/(b.p.capacity||.01))
 const best=candidates.find(x=>x.available&&x.fit&&x.p.id!==t.who)
 const chosen=best?.p||candidates.find(x=>x.p.id!==t.who)?.p||candidates[0].p
 return `<section class="work-picker"><div class="head"><h2>Сравнить варианты передачи</h2>${pill('Предпросмотр','purple')}</div>
 <label>Поручение<select id="chooseTask">${options(choices.map(x=>[x.id,x.name+' · '+eventBy(x.event)?.name]),t.id)}</select></label>
 <div class="row blockTitle">${pill(t.min+' мин','blue')}${pill(t.skill||'Навык не указан')} Сейчас · ${esc(nameOf(t.who))}${flagPill(t)}</div>
 <div class="sim"><div>
 ${select('candidate','Кому предложить',personOptions(),chosen.id)}
 ${field('minutes','Оценка исполнителя, мин',t.min,'number','min=1 max=10080')}
 <label>Непредвиденная задержка <b id="delayText">0 мин</b><input type="range" min="0" max="60" step="5" value="0" id="delay"></label>
 <small>Задержка меняет только прогноз.</small></div>
 <div id="projection"></div></div>
 <div class="head blockTitle">${button('card','Карта поручения','quiet',t.id)}${leader()?button('simulateApply','Предложить условия','primary',t.id):''}</div></section>
 <section><h2>Все кандидаты при исходной оценке</h2><p class="note">${best?esc(best.p.name)+' подходит по навыку и времени. Проверьте окно и согласуйте условия.':'Для передачи нужно проверить навыки или освободить время.'}</p>
 <div class="table"><table><thead><tr><th>Кандидат</th><th>Сейчас</th><th>После</th><th>Резерв</th><th>Действие</th></tr></thead><tbody>
 ${candidates.map(({p,before,after,fit,available,timing})=>`<tr><td>${who(p)}<div>${scheduleLabel(timing)}</div> ${pill(fit?'Навык совпадает':'Уточнить навык',fit?'green':'neutral')}</td><td>${before} мин</td><td>${after} / ${p.capacity} мин ${pill(pct(after,p.capacity),color(after,p.capacity))}</td><td>${p.capacity-after} мин</td><td>${p.id===t.who?'В плане':!available?after>p.capacity?pill('Перегрузка','red'):button('editHours','График','quiet',p.id):leader()?button('assign','Выбрать',p===best?.p?'primary':'',p.id):'Доступен'}</td></tr>`).join('')}
 </tbody></table></div></section>`
}
function projection(){
 if(!$('#projection'))return
 const t=taskBy(filter),p=person(+$('.sim select').value),n=+$('.sim input[type=number]').value,delta=+$('#delay').value
 if(!t||!p)return
 $('#delayText').textContent=delta+' мин'
 if(!Number.isInteger(n)||n<1||n>10080){$('#projection').innerHTML=summary('Укажите время от 1 до 10 080 минут.','amber');return}
 const gap=p.capacity-load(p,week,t.id)-n-delta
 const fits=t.skill&&p.skills.toLowerCase().split(/[,;]/).some(s=>s.trim()===t.skill.toLowerCase().trim())
 $('#projection').innerHTML=`<h3>${gap<0?'Не хватает '+(-gap)+' мин':gap?'В пределах лимита':'Запаса времени нет'}</h3>`+D.staff.filter(x=>[p.id,t.who].includes(x.id)).map(x=>{
  const before=load(x),after=load(x,week,t.id)+(x===p?n+delta:0),gap=x.capacity-after
  return `<div class="item"><div class="head"><b>${esc(x.name)}</b><span>${before} → ${after} мин</span>${pill(gap<0?'Дефицит '+(-gap)+' мин':'Остаток '+gap+' мин',color(after,x.capacity))}</div>${bar(after,x.capacity)}</div>`
 }).join('')+`<p class="note">Общий объём · ${sum(weekly())} → ${sum(weekly())-t.min+n+delta} мин</p>
 ${scheduleLabel(taskTime(p,{...t,min:n+delta}))}<br><small>${fits?'Навык совпадает. ':'Уточните навык. '}${p.linked&&p.id!==myId()?'Педагог получит предложение в «Моих делах».':'Согласуйте условия лично.'}</small>`
}
function taskForm(t={}){
 if(!leader())return t.id?card(t.id):null
 if(!D.events.length)return createMenu()
 const ev=eventBy(t.event||filter)||D.events[0]
 const body=select('event','Мероприятие',D.events.map(e=>[e.id,e.name]),ev.id)+field('name','Поручение',t.name)+
 `<div class="duo">${select('who','Кому предложить',personOptions(true),t.who||0)}${field('skill','Навык',t.skill,'text','maxlength="120"')}</div>
 <div class="duo">${field('date','Срок',t.date||ev.date,'date')}${field('min','Время, мин',t.min||30,'number','required min="1" max="10080"')}</div>`+
 select('onsite','Когда выполняется работа?',[['no','В свободное время до срока'],['yes','Нужно присутствовать на мероприятии']],t.onsite?'yes':'no')+'<div id="taskWindow"></div>'+
 note('outcome','Как поймём, что работа готова?',t.outcome)+select('autonomy','Самостоятельность',Object.entries(levels),t.autonomy||'consult')+
 note('rule','Что решаю сам и когда иду к руководителю',t.rule)+
 note('resource','Ресурсы и поддержка',t.resource)+note('question','Спорный случай для независимой сверки',t.question)+
 `<p class="note">При изменении условий участник с аккаунтом получит новое предложение. Если у сотрудника нет входа, обсудите поручение лично.</p>`
 sheet(t.id?'Изменить поручение':'Новое поручение',body+(t.id?button('deleteTask','Удалить поручение','red',t.id):''),async v=>{
  let x={stage:'todo',done:false,...t,...v,onsite:v.onsite==='yes',who:+v.who,min:+v.min,estimate:false,id:t.id||uid()}
  const p=person(x.who)
  if(p&&taskTime(p,x).level!=='free'&&!confirm(taskTime(p,x).text+'. Оставить для обсуждения?'))throw Error('Выберите другое время или исполнителя.')
  if(p&&load(p,mon(x.date),x.id)+x.min>p.capacity&&!confirm('Недельный лимит будет превышен. Оставить для обсуждения?'))throw Error('Выберите другой срок или человека.')
  await persist('tasks',x)
  week=mon(x.date);filter='';scope='all';query='';page='tasks'
 },t.id?'Сохранить':'Создать поручение')
 showTaskTime(t.id)
}
function comments(list=[]){
 return list.map(x=>`<div class="comment"><b>${esc(x.name)}</b> <small>${esc(x.at)}</small><p>${esc(x.text)}</p></div>`).join('')
}
function card(id){
 const t=taskBy(id), mine=t.who===myId(),state=t.agreement, own=leader()
 const todo=[],push=(verb,title,style='soft')=>todo.push(button('flow',title,style,verb))
 if(mine&&state==='pending'){
  push('accept','Принять','primary');push('counter','Предложить условия');push('decline','Вернуть')
 }
 if(own&&state==='changes')push('agree','Согласовать условия','primary')
 if(own&&['declined','changes'].includes(state))push('resend','Предложить снова')
 if(state==='review'&&own){push('approve','Принять результат','primary');push('revise','На доработку');push('reject','Отклонить')}
 if(mine&&!t.done&&['direct','accepted'].includes(state)&&t.stage!=='help'){
  push('help','Нужна помощь')
  if(!own)push('submit','Передать результат','primary')
 }
 if(own&&t.stage==='help')push('support','Предложить помощь','primary')
 if(own&&state==='direct')todo.push(button('toggle',t.done?'Открыть заново':'Завершить','soft',id))
 if(own&&state==='direct'&&!t.done)todo.push(button('pair','Сверить рядом','quiet',id))
 let check=''
 if(!t.done&&t.question&&(own||mine)&&state==='accepted'&&!t.paired){
  check=`<div class="focus"><b>Проверка понимания</b><p>${esc(t.question)}</p>`
  if(t.both){
   check+=`<div class="duo">${['owner','teacher'].map(k=>`<div><small>${k==='owner'?'Руководитель':'Исполнитель'}</small><b>${levels[t.both[k].choice]}</b><p>${esc(t.both[k].text)}</p></div>`).join('')}</div>`+
    summary(t.both.owner.choice===t.both.teacher.choice?'Уровень совпал. Сравните первый шаг.':'Разные границы решения. Уточните правило.','amber')
   if(own)push('resolve','Зафиксировать правило','primary')
  }else if(t.answered)check+='<small>Ответ скрыт до ответа коллеги.</small>'
  else{push('answer','Ответить независимо');check+='<small>Оба ответа откроются одновременно только вам двоим.</small>'}
  check+='</div>'
 }
 let proposal=t.proposal, p=person(t.who)
 let minutes=proposal&&p?load(p,mon(proposal.date),id)+proposal.min:0
 const specific=[['Предложение',t.message],['Запрос · '+(t.kind||'помощь'),t.support||t.block],['Ответ на запрос',t.helpReply],['Результат',t.result],['Обратная связь',t.feedback]].filter(x=>x[1])
 sheet(t.name,`<div data-current="${esc(id)}" class="row blockTitle">${pill(stages[stage(t)],tones[stage(t)])}${flagPill(t)}${t.paired?pill('Сверено','green'):''}</div>
 <div class="facts">${badge('Исполнитель',nameOf(t.who))}${badge('Срок',labelDate(t.date))}${badge('Время',t.min+' мин')}${badge('Полномочия',levels[t.autonomy])}</div>
 ${p&&!t.done?scheduleLabel(taskTime(p,t)):''}
 ${[['Ожидаемый результат',t.outcome],['Правило',t.rule],['Поддержка',t.resource],...specific].filter(x=>x[1]).map(([k,v])=>`<p class="fieldText"><small>${esc(k)}</small>${esc(v)}</p>`).join('')}
 ${proposal?summary('Предлагает '+proposal.min+' мин к '+labelDate(proposal.date)+'. Сумма за неделю '+minutes+' из '+p.capacity+' мин.',minutes>p.capacity?'red':'green'):''}
 ${check}<div class="row blockTitle">${todo.join('')}${own?button('editTask','Изменить','quiet',id):''}</div>
 <hr><div class="head"><h3>Обсуждение команды</h3>${button('flow','Написать','quiet','comment')}</div>${comments(t.comments)}`)
}
async function flow(op,id){
 const t=taskBy(id)
 const titles={comment:'Комментарий для всей команды',counter:'Предложить новые условия',decline:'Вернуть без назначения',help:'Какая поддержка нужна?',support:'Чем вы поможете и когда?',submit:'Передать результат на проверку',approve:'Принять результат',reject:'Отклонить результат',revise:'Что изменить в работе?',answer:'Как вы поступите?',resolve:'Уточните границы решения',resend:'Повторное предложение'}
 if(['accept','agree'].includes(op)){
  if(op==='agree'&& !confirm('Передать новые условия педагогу для окончательного подтверждения?'))return
  await team(op,id);finish();return
 }
 let fields=''
 if(op==='counter')fields=`<div class="duo">${field('min','Нужно минут',t.min,'number','min=1 max=10080 required')}${field('date','Новый срок',t.date,'date')}</div>`
 if(op==='help')fields=select('kind','Чего не хватает?',[['resource','Ресурса или помощи'],['permission','Разрешения на исключение']],'resource')
 if(['answer','resolve'].includes(op))fields=summary(t.question)+select('choice','Как действует исполнитель?',op==='answer'?[['','Выберите'],...Object.entries(levels)]:Object.entries(levels),op==='answer'?'':t.autonomy)
 const msg={answer:'Ваш первый шаг и кого уведомите',resolve:'Совместное правило',comment:'Сообщение',decline:'Комментарий по желанию',help:'Опишите препятствие без личных подробностей',submit:'Результат, ссылка или описание',approve:'За что хотите поблагодарить?',counter:'Пояснение по желанию'}
 sheet(titles[op],fields+note('text',msg[op]||'Комментарий',op==='resolve'?t.rule:'',!['decline','approve','counter','resend'].includes(op))+
 '<small>'+(op==='comment'?'Сообщение увидит команда.':'Текст доступен руководителю и исполнителю.')+'</small>',async v=>{
  if(op==='counter')v.min=+v.min
  await team(op,id,v)
 },op==='resolve'?'На подтверждение':'Отправить')
}

const roleNames={driver:'Ведёт вопрос',approver:'Принимает решение',consult:'Консультирует',inform:'Получает итог'}
function decisionPage(){
 return `<div class="head blockTitle"><p>У каждого вопроса один человек с правом последнего слова.</p>${leader()?button('decide','＋ Поставить вопрос','primary'):''}</div>`+
 D.decisions.map(d=>`<section class="spaced"><div class="head">${pill(d.outcome?'Решено':'Обсуждение',d.outcome?'green':'amber')}<small>${esc(eventBy(d.event)?.name)} · до ${labelDate(d.date)}</small></div>
 <h2 class="blockTitle">${esc(d.name)}</h2><div class="facts">${Object.entries(roleNames).map(([k,v])=>badge(v,nameOf(d[k]))).join('')}</div>
 ${d.outcome?summary(d.outcome):''}<div class="head"><small>Мнения · ${d.comments.length}</small>${button('decisionCard','Открыть →','soft',d.id)}</div></section>`).join('')+(!D.decisions.length?empty('Здесь появятся спорные вопросы и согласованные решения.'):'')
}
function decide(){
 sheet('Новый вопрос',field('name','Какое решение нужно принять?')+select('event','Мероприятие',[['-','Вся команда'],...D.events.map(e=>[e.id,e.name])],'-')+
 field('date','Принять до',today,'date')+note('options','Варианты и ограничения','',true)+
 '<div class="duo">'+Object.entries(roleNames).map(([k,v])=>select(k,v,personOptions(['consult','inform'].includes(k)).filter(([id])=>k!=='approver'||person(id)?.linked),['consult','inform'].includes(k)?0:myId())).join('')+'</div>',async v=>{
  for(const k in roleNames)v[k]=+v[k]
  if(v.event==='-')v.event=''
  await team('decide','',v)
  if(page==='meeting')meetingQuestion=D.decisions[0].id
  else page='decisions'
 },'Открыть обсуждение')
}
function decisionCard(id){
 const d=D.decisions.find(x=>x.id===id)
 const canDecide=myId()===d.approver, voice=[d.driver,d.consult,d.approver].includes(myId())
 sheet(d.name,`<p class="note">${esc(d.options)}</p>${page!=='meeting'?button('meetVoice',d.ballot?'Мнения команды →':'Собрать мнения →','soft',id):''}${comments(d.comments)}
 ${d.outcome?summary(d.outcome)+'<p class="note">'+esc(d.reason)+'</p>'+((d.inform===myId()&&!d.read)?button('receipt','Получил решение','primary',id):''):`<div class="row blockTitle">${voice?button('advise','Высказать мнение','soft',id):''}${canDecide?button('choose','Зафиксировать решение','primary',id):''}</div>`}`)
}
const prompts=['Я понимаю, какие решения могу принимать самостоятельно.','У меня хватает времени и ресурсов.','Я могу сообщить об ошибке или перегрузке без опасений.','Я могу повлиять на распределение работы.']
const concepts=['Ясность полномочий','Время и ресурсы','Безопасность высказывания','Справедливость процедуры']
function pulsePage(){
 const open=D.polls.some(x=>!x.closed)
 return `<div class="head blockTitle"><p>Четыре вопроса об условиях работы. Участие добровольное.</p>${leader()&&!open?button('poll','＋ Начать опрос','primary'):''}</div>
 <section><h2>Как защищены ответы</h2><p class="note">Храним общие суммы и отдельную отметку об участии. Средние видны после закрытия при трёх и более ответах. В маленькой группе возможны догадки. Это повод для разговора, без оценки отдельных людей.</p></section>`+
 D.polls.map(p=>`<section class="spaced"><div class="head">${pill(p.closed?'Завершён':'Идёт сбор',p.closed?'neutral':'green')}<small>Ответов · ${p.count}</small></div><h2 class="blockTitle">${esc(p.name)}</h2>
 ${p.scores?p.scores.map((n,i)=>`<div class="item"><div class="head"><b>${concepts[i]}</b><strong>${n} / 5</strong></div><small>${prompts[i]}</small><div class="bar"><i class="${n<3?'amber':'green'}" style="width:${n*20}%"></i></div></div>`).join(''):summary(p.closed?'Недостаточно ответов для публикации.':p.voted?'Ваш ответ учтён.':'Оцените недавнее поручение от 1 до 5.','neutral')}
 ${p.action?'<h3 class="blockTitle">Что изменим</h3>'+summary(p.action):''}
 <div class="row blockTitle">${!p.voted&&!p.closed?button('vote','Ответить','primary',p.id):''}${leader()?button(p.closed?'improve':'closePoll',p.closed?'Записать договорённость':'Завершить сбор','quiet',p.id):''}</div></section>`).join('')
}
function vote(id){
 sheet('Обратная связь','<p class="note">1 — совсем не согласен, 5 — полностью согласен. Можно закрыть форму без ответа.</p>'+prompts.map((s,i)=>`<fieldset><legend>${s}</legend><div class="scores">${[1,2,3,4,5].map(n=>`<label><input type="radio" required name="q${i}" value="${n}"><span>${n}</span></label>`).join('')}</div></fieldset>`).join(''),v=>team('vote',id,{values:prompts.map((_,i)=>+v['q'+i])}),'Отправить ответы')
}
const kits=[
 ['Школьная выставка',['Согласовать кабинет','кабинет',30],['Собрать заявки','заявки',25],['Подготовить программу','программа',35],['Проверить технику','техника',60],['Разослать программу','рассылка',20]],
 ['Выезд на олимпиаду',['Утвердить состав','заявки',25],['Согласовать маршрут','координация',40],['Организовать сопровождение','согласование',35],['Уведомить семьи','рассылка',20]],
 ['Педсовет',['Собрать вопросы','связь',25],['Составить повестку','программа',30],['Подготовить материалы','форматы',30],['Разослать решения','рассылка',15]]
]
function templates(){
 sheet('Мероприятие по шаблону',select('kit','Набор поручений',kits.map(([n,...ts],i)=>[i,n+' · '+ts.length]),0)+field('name','Название',kits[0][0])+field('date','Дата мероприятия',add(today,7),'date')+field('place','Место')+'<div class="note" id="kitInfo"></div>',async v=>{
  const [type,...rows]=kits[+v.kit], event={id:uid(),name:v.name,type,date:v.date,place:v.place,time:'14:00'}
  const created=rows.map(([name,skill,min],i)=>({id:uid(),event:event.id,name,skill,min,who:0,stage:'todo',done:false,autonomy:'consult',rule:'',date:add(v.date,i-rows.length),estimate:true}))
  await commit([...D.events,event],[...D.tasks,...created],'Из шаблона · '+v.name,created.length+' поручений')
  week=mon(created[0].date);page='tasks';filter=event.id;scope='all';query=''
 },'Создать с поручениями')
 const update=()=>{
  const [name,...rows]=kits[+form.elements.kit.value]
  form.elements.name.value=name
  $('#kitInfo').innerHTML=rows.map(([n,s,m])=>esc(n)+' · '+m+' мин').join('<br>')+'<p>Сроки отсчитываются от даты события. Проверьте оценки и выберите исполнителей.</p>'
 }
 form.elements.kit.onchange=update;update()
}
function createMenu(){
 sheet('Создать','<div class="choices">'+[['templates','Мероприятие по шаблону'],['event','Пустое мероприятие'],...(D.events.length?[['task','Поручение']]:[]),['staff','Профиль сотрудника'],['decide','Вопрос на обсуждение']].map(([a,t])=>button(a,t+' →','soft')).join('')+'</div>')
}
function profileSheet(){
 sheet(pupil().name,`<p class="note">${esc(D.title)} · ${esc(D.me.email||'Демо')}<br>${leader()?'Руководитель':'Участник команды'}</p><div class="choices">${button('staff','Изменить профиль','soft',myId())+button('editHours','Мой график','soft',myId())}${demo?button('demo','Закрыть демо','soft'):button('signout','Выйти из «Баланса»','red')}</div>`)
}
const teamActions={
 reload:()=>location.reload(),signinTab:()=>authPage(),signupTab:()=>authPage(true),
 demo:async()=>{if(D&&demo){await api('switch',{id:0});location.reload()}else await launchDemo()},
 reset:async()=>{if(confirm('Начать демонстрацию заново?'))await launchDemo()},
 signout:async()=>{if(busy)return toast('Дождитесь ответа Советника.');await api('signout',{});location.reload()},
 profile:profileSheet,create:createMenu,templates,card,editTask:id=>taskForm(taskBy(id)),
 deleteTask:async id=>{if(confirm('Удалить поручение и обсуждение?')){await persist('tasks',taskBy(id),true);finish()}},
 flow:op=>flow(op,$('[data-current]').dataset.current),
 invite:async id=>{
  const code=await team('invite',+id)
  sheet('Приглашение для '+nameOf(+id),`<p class="note">Коллеге нужно открыть «Регистрация» → «Ввести код приглашения» на этом компьютере. Код действует 48 часов и используется один раз. Новый код отменит старый.</p><input readonly id="inviteCode" aria-label="Код приглашения" value="${esc(code)}"> ${button('copy','Копировать','soft')}`)
 },
 copy:async()=>{const el=$('#inviteCode');el.select();await navigator.clipboard.writeText(el.value);toast('Код скопирован')},
 byPerson:id=>{page='tasks';filter='';query='';scope='person'+id;render()},
 simulateApply:async id=>{
  const t=taskBy(id),p=person(+$('.sim select').value),min=+$('.sim input[type=number]').value
  if(!Number.isInteger(min)||min<1||min>10080)return toast('Проверьте минуты.')
  if(taskTime(p,{...t,min}).level!=='free')return toast('Нет подтверждённого времени. Обсудите график с сотрудником.')
  if(p.id===t.who&&min===t.min)return toast('Условия не изменились.')
  if(load(p,week,id)+min>p.capacity)return toast('Превышен лимит. Измените условия.')
  if(!confirm('Предложить «'+t.name+'» · '+p.name+' · '+min+' мин?'))return
  await persist('tasks',{...t,who:p.id,min,estimate:false});render();card(id)
 },
 decide,decisionCard,
 advise:id=>sheet('Мнение для команды',note('text','Что стоит учесть?','',true),v=>team('advise',id,v),'Опубликовать'),
 choose:chooseDecision,
 receipt:async id=>{await team('receipt',id);finish()},
 poll:()=>sheet('Новый опрос',field('name','Тема','Как распределили работу?')+'<p class="note">Для публикации нужны три разных участника.</p>',v=>team('poll','',v),'Открыть сбор'),
 vote,closePoll:async id=>{if(confirm('Закрыть сбор? Если ответов меньше трёх, итоги останутся скрыты.')){await team('closePoll',id);render()}},
 improve:id=>sheet('Договорённость',note('text','Что изменим, кто отвечает и когда проверим?','',true),v=>team('improve',id,v))
}
document.addEventListener('input',e=>{
 if(e.target.id==='search'){query=e.target.value;applySearch()}
 if(e.target.closest('.sim'))projection()
})
document.addEventListener('change',async e=>{
 if(e.target.id==='persona'){
  if(busy){e.target.value=myId();return toast('Дождитесь ответа Советника.')}
  if(page==='meeting')return meetRole(e.target.value).catch(fail)
  try{await api('switch',{id:+e.target.value});location.reload()}catch(err){fail(err)}
 }
 if(e.target.id==='scopeFilter'){scope=e.target.value;render()}
})
