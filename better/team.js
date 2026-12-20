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
const landscape = `<svg class="landscape" aria-hidden="true" viewBox="0 0 600 240" preserveAspectRatio="none">
 <circle cx="430" cy="106" r="71" fill="#ffcb86"/>
 <path fill="#aa9fff" d="M0 200Q160 7 373 156Q465 206 600 70V240H0Z"/>
 <path fill="#7062de" d="M0 140Q121 265 330 144T600 129V240H0Z"/>
 <path fill="#4438ac" d="M0 110C215 96 303 315 600 132V240H0Z"/>
 <path fill="#292564" d="M0 220C200 262 395 97 600 193V240H0Z"/>
 <path d="M260 63q12-2 17 8q3-12 17-15M322 38q9 0 13 6q4-9 13-10M204 37q8 0 11 5q3-7 11-8" fill="none" stroke="#292564" stroke-width="3" stroke-linecap="round"/>
</svg>`
function authPage(signup=false){
 document.body.className='entry'
 $('aside').innerHTML=''
 main.innerHTML=`<div class="welcome"><div class="scene">${logo()}
 <div class="pitch"><span class="eyebrow">ПОМОЩНИК ЗАВУЧА</span>
 <h1>От идеи<br>до <em>поручений</em></h1>
 <p>Планируйте школьные мероприятия с учётом нагрузки коллег и собирайте ответы в Telegram.</p>
 </div>${landscape}</div>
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
 <div class="divider">или</div>${button('demo','Попробовать на примере школы','demoCta')}
 <small>Четыре сотрудника и готовые графики. Регистрация не нужна.</small></div></div></div>`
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
  if(leader())page='compose'
  if(demo)week=mon(D.events.find(e=>e.id==='expo')?.date||today)
  else if(!leader())page='inbox'
  document.body.className=''
  render()
  if(location.pathname==='/advisor'&&canAI())openAI()
  syncPlan();setInterval(syncPlan,1500)
  window.addEventListener('focus',syncPlan)
 }catch(e){main.innerHTML=summary(e.message,'amber')+button('reload','Обновить')}
}
async function syncPlan(){
 if(page==='chats')refreshChat()
 const reading=dlg.open&&$('dialog [data-current]')?.dataset.current
 if(!D||opening||document.hidden||saving||busy||!reading&&!$("#tgWait")&&(dlg.open||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)))return
 opening=true
 try{
  const {v,telegram,unread}=await api('revision');if(page!=='chats')unreadChats(unread);if($('#tgStatus'))$('#tgStatus').textContent='Telegram · '+telegram
  if(D.v!==v){
   const next=await api('planner')
   if(next.v>D.v&&(!dlg.open||$('#tgWait')||reading&&$('dialog [data-current]')?.dataset.current===reading)&&!saving&&!busy){
    if($('#tgWait')&&next.staff.some(p=>p.id===+$('#tgWait').dataset.person&&p.telegram))dlg.close()
    const old=reading&&taskBy(reading)
    setPlan(next);undoState=null;if(page!=='chats')render()
    if(reading&&dlg.open&&JSON.stringify(old)!==JSON.stringify(taskBy(reading))){
     if(taskBy(reading))card(reading);else dlg.close()
    }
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
  if(e.date>=today&&eventGroup(e).includes(myId())){
   const slot=presence(pupil(),e.date,clockMin(e.time),eventLength(e),e.id)
   if(slot.level!=='free')rows.push({title:e.name,sub:slot.text,date:e.date,act:'openFinder',id:e.id,verb:'Сверить график'})
  }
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
 return rows
}
function queueList(list){
 return list.map(r=>`<div class="actionRow"><div><small>${esc(r.sub)}${r.date?' · '+nice(r.date):''}</small><b>${esc(r.title)}</b></div>${button(r.act,r.verb,'soft',r.id)}</div>`).join('')||empty('Нет дел, требующих вашего ответа.')
}

let selectedEvent='',eventSearch=''
nav.events='Мероприятия';icons.events=icons.date
function render(){
 const can=leader()
 if(!(can&&page==='chats')&&!['compose','events','people','hours','inbox'].includes(page))page=can?'events':'inbox'
 const links=can?['compose','events','chats','people']:['inbox','people']
 $('aside').innerHTML=logo()+`<div class="teamTitle">${esc(D.title)}</div>
 ${links.map(k=>button('nav',icon(k)+nav[k]+(k==='chats'?'<span id="chatCount">'+(chatCount||'')+'</span>':''),page===k||page==='hours'&&k==='events'?'on':'',k)).join('')}
 <div class="bottom">${can?'<small id="tgStatus">Telegram · '+esc(D.telegram)+'</small>':''}${undoState?button('undo','↶ Отменить шаг','quiet'):''}
 ${button('demo',demo?(D.me.user?'Моя школа':'Выйти из демо'):'Попробовать демо','soft')}
 ${button('profile',who(pupil()),'profile')}</div>`
 $('#scope').textContent=D.title+' · '+nice(week)
 const header=`<div class="head top"><div class="row">${button('menu','☰','mobile')}<h1>${page==='compose'&&(dispatchId||draftPlan?.messages)?'Рассылка':page==='compose'&&draftPlan?'Карта делегирования':nav[page]}</h1></div>
 <div class="row">${demo?button('reset','Демо · начать заново','soft'):''}${canAI()?button('advisor',icon('ai')+' Советник','quiet'):''}</div></div>`
 const views={chats:chatsPage,compose:composeHome,events:eventDesk,people:teamPage,hours:hoursPage,inbox:()=>'<section>'+queueList(queue().filter(x=>['card','editHours','openFinder'].includes(x.act)))+'</section>'}
 main.innerHTML=header+views[page]()
 if(page==="chats")refreshChat()
}
function teamPage(){
 return `<div class="head blockTitle"><p>${D.staff.length} в команде · ${D.staff.filter(p=>p.hoursConfirmed).length} с подтверждённым графиком</p>${leader()?button('staff','＋ Добавить сотрудника','primary'):''}</div>
 <div class="stack">${D.staff.map(p=>`<section>${who(p)}<p class="note">${esc(p.skills||'Укажите навыки для подбора')}</p>
 <small>Лимит на неделю · ${p.capacity} мин</small>
 ${leader()&&p.id!==myId()?(p.telegram?'<p>'+pill('Telegram · '+esc(p.telegram),'green')+'</p>'+button('openChat','Написать','soft','p'+p.id)+button('tgUnlink','Отвязать','quiet',p.id):button('tgLink','Подключить Telegram','soft',p.id)):''}
 <div class="row">${leader()||myId()===p.id?button('staff','Изменить','',p.id):''}${button('editHours','График','soft',p.id)}</div></section>`).join('')}</div>`
}
function eventList(list){
 return list.map(e=>{
  const tasks=D.tasks.filter(t=>t.event===e.id),issues=tasks.filter(t=>!t.done&&(!t.who||t.agreement==='declined')).length
  return `<div class="actionRow" data-event-name="${esc(e.name.toLowerCase())}"><div><small>${labelDate(e.date)} · ${esc(e.time)} · ${esc(e.place)}</small><b>${esc(e.name)}</b>
  <small>${tasks.length?'Готово '+tasks.filter(t=>t.done).length+' из '+tasks.length:'Пока нет поручений'} ${issues?' · Нужна замена или назначение — '+issues:''}</small></div>
  <div class="row">${button('manage','Открыть','',e.id)}${tasks.length?button('dispatch','Сообщения','soft',e.id):''}</div></div>`
 }).join('')||empty('Сохранённые планы появятся здесь.')
}
function eventDesk(){
 const e=eventBy(selectedEvent)
 if(!e)return `<section><div class="head"><h2>Все планы</h2>${button('nav','＋ Новое мероприятие','primary','compose')}</div><input id="searchEvents" placeholder="Найти по названию" aria-label="Поиск мероприятий">${eventList([...D.events].sort((a,b)=>b.date.localeCompare(a.date)))}</section>`
 const tasks=D.tasks.filter(t=>t.event===e.id)
 return `<div class="head">${button('manage','‹ Все мероприятия','quiet')}${button('dispatch','Сообщения →','primary',e.id)}</div>
 <section><div class="head"><div><h2>${esc(e.name)}</h2><small>${labelDate(e.date)} · ${esc(e.time)} · ${esc(e.place)}</small></div>
 <div class="row">${button('openChat','Беседа','soft','e'+e.id)}${button('openFinder','Проверить время','quiet',e.id)}${button('addDuty','＋ Поручение','soft',e.id)}</div></div>
 ${e.reserved?'<div class="mandate"><b>Решения завуча</b><p>'+esc(e.reserved)+'</p></div>':''}
 ${tgDispatch(e,tasks)}
 ${reflection(e,tasks)}
 ${tasks.map(t=>`<div class="actionRow duty"><div><b>${esc(t.name)}</b><small>${esc(nameOf(t.who))} · ${nice(t.date)} · ${t.min} мин</small>
 ${checkStatus(t)?button('card',esc(checkStatus(t)),'soft',t.id):''}
 ${t.delivery?'<small>Telegram · '+esc(t.delivery)+'</small>':''}
 ${t.agreement==='declined'?'<small>'+esc(t.message||'Отказ без пояснения')+'</small>':''}</div>
 <div class="row">${['Ошибка','Бот заблокирован','Доставка не подтверждена'].includes(t.delivery)?button('tgRetry','Повторить','soft',t.id):''}
 ${t.who&&!t.delivery&&!t.tgResume&&(demo||!person(t.who).linked||myId()===t.who)?`<select aria-label="Ответ · ${esc(t.name)}" data-reply="${t.id}">${options([['waiting','Жду ответа'],['yes','Согласие'],['no','Отказ'],['done','Готово']],t.done?'done':t.agreement==='declined'?'no':t.replyStatus||'waiting')}</select>`:pill(t.stage==='help'?'Нужна помощь':flag(t)||stages[stage(t)],t.agreement==='declined'||t.stage==='help'?'amber':['accepted','approved'].includes(t.agreement)?'green':'purple')}
 ${!t.done?button('replaceDuty',t.agreement==='declined'?'Подобрать замену':t.who?'Заменить':'Назначить',t.agreement==='declined'||!t.who?'primary':'soft',t.id):''}${button('card','Подробнее','quiet',t.id)}</div></div>`).join('')}</section>`
}
function replaceDuty(id){
 const t=taskBy(id)
 const choices=D.staff.filter(p=>p.id!==t.who).map(p=>{
  const timing=taskTime(p,t),after=load(p,mon(t.date),id)+t.min
  const fit=p.skills.toLowerCase().split(/[,;]/).some(x=>x.trim()===t.skill?.toLowerCase()&&t.skill)
  return {p,score:(timing.level==='busy'?100:timing.level==='free'?0:3)+(after>p.capacity?50:0)+(fit?0:5)+after/Math.max(1,p.capacity),text:[p.telegram?'Telegram':'Без Telegram',fit?'Навык совпадает':'Уточнить навык',timing.text,(after-t.min)+' → '+after+' / '+p.capacity+' мин'].join(' · ')}
 }).sort((a,b)=>a.score-b.score)
 if(!choices.length)return toast('Добавьте коллегу в разделе «Команда».')
 sheet('Кому передать?',`<p>${esc(t.name)} · ${t.min} мин</p>${choices.map(({p,text},i)=>`<label class="candidate"><input type="radio" name="person" value="${p.id}" ${i?'':'checked'}><div><b>${esc(p.name)}${i?'':' · лучший по оценке'}</b><small>${esc(text)}</small></div></label>`).join('')}`,async v=>{
  await persist('tasks',{...t,who:+v.person,stage:'todo',block:''})
 },'Передать поручение')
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
 note('resource','Ресурсы и поддержка',t.resource)+cardExtras(t)+note('question','Спорный случай для независимой сверки',t.question)+
 `<p class="note">При изменении условий участник с аккаунтом получит новое предложение. Если у сотрудника нет входа, обсудите поручение лично.</p>`
 sheet(t.id?'Изменить поручение':'Новое поручение',body+(t.id?button('deleteTask','Удалить поручение','red',t.id):''),async v=>{
  let x={stage:'todo',done:false,...t,...v,onsite:v.onsite==='yes',who:+v.who,min:+v.min,estimate:false,id:t.id||uid()}
  const p=person(x.who)
  if(p&&taskTime(p,x).level!=='free'&&!confirm(taskTime(p,x).text+'. Оставить для обсуждения?'))throw Error('Выберите другое время или исполнителя.')
  if(p&&load(p,mon(x.date),x.id)+x.min>p.capacity&&!confirm('Недельный лимит будет превышен. Оставить для обсуждения?'))throw Error('Выберите другой срок или человека.')
  await persist('tasks',x)
  week=mon(x.date);filter='';scope='all';query='';selectedEvent=x.event;page='events'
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
 
 
 let check=''
 if(t.delivery&&own&&state==='accepted'&&!t.answered&&!t.both){
  todo.push(button('scenario',t.paired?'Проверить на другом примере':'Сверить полномочия','primary',id))
  check=summary(t.paired?'Уточнённое правило принято.':'Проверьте на конкретной ситуации, кто принимает решение.')
 }else if(!t.done&&t.question&&(own||mine)&&state==='accepted'&&!t.paired){
  check=`<div class="focus"><b>Проверка понимания</b><p>${esc(t.question)}</p>`
  if(t.both){
   check+=`<div class="duo">${['owner','teacher'].map(k=>`<div><small>${k==='owner'?'Руководитель':'Исполнитель'}</small><b>${levels[t.both[k].choice]}</b><p>${esc(t.both[k].text)}</p></div>`).join('')}</div>`+
    summary(t.both.owner.choice===t.both.teacher.choice?'Уровень совпал. Сравните первый шаг.':'Разные границы решения. Уточните правило.','amber')
   if(own)push('resolve','Уточнить и отправить правило','primary')
   if(t.skill==='программа'&&t.both.owner.choice!==t.both.teacher.choice)check+=summary('Уточните, действует ли право менять порядок после рассылки, кто обновляет программу и кто уведомляет команды.')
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
 ${[['Ожидаемый результат',t.outcome],['Правило',t.rule],['Поддержка',t.resource],['Контрольная точка',t.checkpoint],['Если завуч недоступен',t.fallback],...specific].filter(x=>x[1]).map(([k,v])=>`<p class="fieldText"><small>${esc(k)}</small>${esc(v)}</p>`).join('')}
 ${proposal?summary('Предлагает '+proposal.min+' мин к '+labelDate(proposal.date)+'. Сумма за неделю '+minutes+' из '+p.capacity+' мин.',minutes>p.capacity?'red':'green'):''}
 ${check}<div class="row blockTitle">${todo.join('')}${own&&p?.telegram?button('openChat','Личный чат','soft','p'+p.id):''}${own?button('editTask','Изменить','quiet',id):''}</div>
 ${t.tgHistory?.length?'<details><summary>История Telegram</summary>'+t.tgHistory.map(line=>'<p>'+esc(line)+'</p>').join('')+'</details>':''}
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
 if(['answer','resolve'].includes(op))fields=summary(t.question)+select('choice','Как действует исполнитель?',op==='answer'?[['','Выберите'],...Object.entries(levels)]:Object.entries(levels),op==='answer'?'':t.autonomy)+(op==='resolve'&&t.both?summary('Вы ожидали — '+t.both.owner.text+' · Педагог — '+t.both.teacher.text):'')
 const msg={comment:'Сообщение',counter:'Комментарий',decline:'Причина',support:'Ответ сотруднику',submit:'Результат или ссылка',approve:'Комментарий по желанию',revise:'Что нужно исправить?',help:'Какая помощь нужна?'}
 sheet(titles[op],fields+note('text',msg[op]||'Комментарий',op==='resolve'?t.rule:'',!['decline','approve','counter','resend'].includes(op))+
 '<small>'+(op==='comment'?'Сообщение увидит команда.':'Текст доступен руководителю и исполнителю.')+'</small>',async v=>{
  if(op==='counter')v.min=+v.min
  await team(op,id,v)
 },op==='resolve'?'На подтверждение':'Отправить')
}

const roleNames={driver:'Ведёт вопрос',approver:'Принимает решение',consult:'Консультирует',inform:'Получает итог'}
const kits=[
 ['Школьная выставка',['Согласовать кабинет','кабинет',30],['Собрать заявки','заявки',25],['Подготовить программу','программа',35],['Проверить технику','техника',60],['Разослать программу','рассылка',20]],
 ['Выезд на олимпиаду',['Утвердить состав','заявки',25],['Согласовать маршрут','координация',40],['Организовать сопровождение','согласование',35],['Уведомить семьи','рассылка',20]],
 ['Педсовет',['Собрать вопросы','связь',25],['Составить повестку','программа',30],['Подготовить материалы','форматы',30],['Разослать решения','рассылка',15]]
]
function createMenu(){page='compose';render()}
function profileSheet(){
 sheet(pupil().name,`<p class="note">${esc(D.title)} · ${esc(D.me.email||'Демо')}<br>${leader()?'Руководитель':'Участник команды'}</p><div class="choices">${button('staff','Изменить профиль','soft',myId())+button('editHours','Мой график','soft',myId())}${demo?button('demo','Закрыть демо','soft'):button('signout','Выйти из «Баланса»','red')}</div>`)
}
const teamActions={
 reload:()=>location.reload(),signinTab:()=>authPage(),signupTab:()=>authPage(true),
 demo:async()=>{if(D&&demo){await api('switch',{id:0});location.reload()}else await launchDemo()},
 reset:async()=>{if(confirm('Начать демонстрацию заново?'))await launchDemo()},
 signout:async()=>{if(busy)return toast('Дождитесь ответа Советника.');await api('signout',{});location.reload()},
 profile:profileSheet,create:createMenu,card,editTask:id=>taskForm(taskBy(id)),
 deleteTask:async id=>{if(confirm('Удалить поручение и обсуждение?')){await persist('tasks',taskBy(id),true);finish()}},
 flow:op=>flow(op,$('[data-current]').dataset.current),
 manage:id=>{selectedEvent=id;page='events';render();window.scrollTo(0,0)},replaceDuty,addDuty:id=>{filter=id;taskForm({event:id})}
}
document.addEventListener('change',async e=>{
 if(!e.target.dataset.reply)return
 try{await team('replyStatus',e.target.dataset.reply,{status:e.target.value})}catch(err){fail(err)}
 render()
})
document.addEventListener('input',e=>{
 if(e.target.id==='searchEvents')for(const row of main.querySelectorAll('[data-event-name]'))row.hidden=!row.dataset.eventName.includes(e.target.value.toLowerCase().trim())
})
nav.compose='Главная';icons.compose=icons.ai

let brief='',draftPlan=null,dispatchId=''
const examples=[
 'Выставка IT-проектов для 60 учеников в актовом зале '+add(mon(today),17).split('-').reverse().join('.')+' в 14:00. На подготовку три дня.',
 'Завтра в 16:00 родительское собрание в кабинете 204. Нужен проектор.',
 'Через 10 дней выезд на олимпиаду для 25 учеников. Нужны автобус и согласие родителей.'
]
function parseBrief(text){
 const lower=text.toLowerCase(),when=new Date()
 const d=lower.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?/)||lower.match(/(\d{1,2})\s+(январ|феврал|март|апрел|мая|июн|июл|август|сентябр|октябр|ноябр|декабр)/)
 const suffix=lower.match(/через\s+(\d+|два|три|пять|семь|неделю)/)?.[1]
 const weekday=['понедельник','вторник','среду','четверг','пятниц','суббот','воскресень'].findIndex(v=>lower.includes(v))
 let date=add(today,7),guessed=true
 if(d){
  const m=+d[2]||'январ феврал март апрел мая июн июл август сентябр октябр ноябр декабр'.split(' ').indexOf(d[2])+1
  const stamp=y=>y+'-'+String(m).padStart(2,'0')+'-'+d[1].padStart(2,'0')
  date=stamp(d[3]||when.getFullYear())
  if(!d[3]&&date<today)date=stamp(when.getFullYear()+1)
  if(!canonicalDate(date))throw Error('Проверьте дату мероприятия.')
 }else if(lower.includes('завтра'))date=add(today,lower.includes('послезавтра')?2:1)
 else if(lower.includes('сегодня'))date=today
 else if(suffix)date=add(today,Number(suffix)||({два:2,три:3,пять:5,семь:7,неделю:7})[suffix])
 else if(weekday>=0)date=add(today,(weekday-dayNo(today)+7)%7||7)
 else guessed=false
 const time=lower.match(/(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)/)
 const place=text.match(/(?:в|во|на)\s+((?:актовом |спортивном |конференц-)?зал[е]?|кабинет[е]?\s*[\dа-яa-z-]+|стадионе|библиотеке|спортзале)/iu)?.[1]||''
 const size=lower.match(/\d+\s*(?:ученик[а-я]*|школьник[а-я]*|участник[а-я]*|человек|детей)/)?.[0]
 const rows=[
 [/выстав|проектов|ярмарк/,'Выставка проектов',kits[0].slice(1)],
 [/выезд|экскурс|поездк|олимпиад/,'Выезд на олимпиаду',kits[1].slice(1)],
 [/родител|собрани/,'Родительское собрание',[['Собрать вопросы семей','связь',20],['Подготовить повестку','программа',25],['Подтвердить кабинет','кабинет',15],['Уведомить родителей','рассылка',15]]],
 [/педсовет|совещан|семинар/,'Педсовет',kits[2].slice(1)],
 [/концерт|праздник|выпускн/,'Школьный праздник',[['Составить сценарий','программа',40],['Согласовать зал','кабинет',20],['Проверить звук и свет','техника',30],['Разослать приглашения','рассылка',15]]],
 [/турнир|соревнован|спортивн/,'Соревнования',[['Собрать составы команд','заявки',20],['Составить сетку игр','программа',25],['Проверить площадку и инвентарь','техника',30],['Сообщить расписание','рассылка',15]]]
 ]
 const match=rows.find(([re])=>re.test(lower))
 const jobs=match?match[2].map(a=>[...a]):[['Согласовать место и время','согласование',15],['Составить план проведения','программа',30],['Уведомить участников','рассылка',15]]
 if(/проектор|микрофон|техник|оборудован/.test(lower)&&!jobs.some(x=>x[1]==='техника'))jobs.push(['Подключить и проверить оборудование','техника',25])
 if(/автобус|транспорт/.test(lower))jobs.push(['Подтвердить транспорт и время отправления','согласование',20])
 if(/фото|съёмк/.test(lower))jobs.push(['Организовать фотосъёмку','фото',20])
 if(/регистрац/.test(lower))jobs.push(['Встретить и зарегистрировать участников','связь',30,true])
 const name=text.match(/[«"]([^»"]+)[»"]/)?.[1]||text.split(/[.!?\n]/)[0].replace(/^(в |во )?(пятницу|понедельник|среду|вторник|четверг|субботу|воскресенье|завтра|сегодня|через \d+ д[а-я]+)\s*(в \d\d?:\d\d)?\s*(проводим|организуем|будет)?\s*/iu,'').split(/,| в актовом| в кабинет| для \d/i)[0].trim()||match?.[1]||'Мероприятие'
 const event={id:uid(),name:(name[0].toUpperCase()+name.slice(1)+(size?' · '+size:'')).slice(0,260),type:match?.[1]||'Встреча',date,time:time?time[1].padStart(2,'0')+':'+time[2]:'14:00',place:place||'Уточнить',duration:60}
 const rules={кабинет:'Выберите свободное помещение. Смену площадки согласуйте со мной.',программа:'Порядок определите сами. Продление обсудите со мной.',техника:'Способ проверки выберите сами. При поломке сообщите мне, я помогу с заменой.',рассылка:'Текст составьте сами. Перед отправкой сверьте время со мной.',заявки:'Список составьте сами. Если мест не хватит, сообщите мне.'}
 const resources={техника:'Школьное оборудование и помощь завуча с заменой',программа:'Описание мероприятия и отведённое время',рассылка:'Дата, время и место из карточки мероприятия',кабинет:'Расписание кабинетов, помощь завуча',заявки:'Сведения от участников и поддержка завуча'}
 const outcomes={техника:'Подтверждение готовности оборудования или перечень неисправностей',программа:'Программа с порядком выступлений и временем каждого этапа',рассылка:'Текст уведомления и подтверждение отправки',кабинет:'Номер свободного кабинета и подтверждение брони',заявки:'Проверенный список участников и спорные заявки'}
 const tasks=jobs.map(([name,skill,min,onsite=false],i)=>({id:uid(),event:event.id,name,skill,min,onsite,outcome:outcomes[skill]||name,resource:resources[skill]||"Карточка мероприятия и помощь завуча",who:0,date:onsite?date:[today,add(date,-Math.max(1,3-Math.floor(i/2)))].sort().at(-1),stage:'todo',estimate:true,autonomy:skill==='согласование'?'approve':'self',rule:rules[skill]||(skill==='согласование'?'Предложите вариант и дождитесь моего подтверждения.':'Действуйте самостоятельно. Если понадобится помощь, напишите мне.')}))
 return {event,tasks,hint:[match?'По описанию подобран школьный сценарий.':'Базовый план. Уточните специальные поручения.',!guessed?'Дата предложена через неделю.':'',!time?'Время предложено на 14:00.':'','Проверьте сроки и оценки.'].join(' ')}
}
function rankPlan(plan,auto){
 const rows=[],totals=new Map(),reserved=new Map()
 for(const t of plan.tasks){
  const w=mon(t.date)
  const choices=D.staff.map(p=>{
   const key=w+'/'+p.id,before=totals.get(key)??load(p,w),after=before+t.min
   const fit=!!t.skill&&p.skills.toLowerCase().split(/[,;\n]/).some(x=>x.trim()===t.skill.trim().toLowerCase())
   const timing=t.onsite?presence(p,plan.event.date,clockMin(plan.event.time),eventLength(plan.event)):taskTime(p,t,reserved.get(p.id))
   const score=(fit?0:3)+(timing.level==='free'?0:2)+after/Math.max(1,p.capacity)
   return {key,p,before,after,fit,timing,score}
  }).sort((a,b)=>a.score-b.score)
  if(auto)t.who=choices.find(c=>!plan.exclude.has(c.p.id)&&(D.staff.length>1||c.fit)&&c.after<=c.p.capacity&&c.timing.level!=='busy'&&(!c.p.hoursConfirmed||c.timing.level==='free'))?.p.id||0
  const c=choices.find(c=>c.p.id===t.who)
  if(c){
   totals.set(c.key,c.after)
   if(c.timing.slot)reserved.set(c.p.id,[...(reserved.get(c.p.id)||[]),c.timing.slot])
  }
  rows.push({t,c})
 }
 return {rows,totals}
}
function composeHome(){
 if(dispatchId&&eventBy(dispatchId))return outbox(eventBy(dispatchId),D.tasks.filter(t=>t.event===dispatchId&&!t.done&&(t.tgResume||t.agreement!=='declined'&&t.replyStatus!=='yes'&&!['accepted','review'].includes(t.agreement))),true)
 if(draftPlan?.messages)return outbox(draftPlan.event,draftPlan.tasks,false)
 if(draftPlan)return reviewBrief()
 return `<section class="composer">${landscape}<span class="eyebrow">НОВОЕ МЕРОПРИЯТИЕ</span><h2>Что нужно поручить команде?</h2>
 <p>Опишите мероприятие. Вместе определим, кто за что отвечает и какие решения вы оставляете за собой.</p>
 <div class="writeBrief"><textarea id="brief" maxlength="1800" aria-label="Описание мероприятия" placeholder="${examples[0]}">${esc(brief)}</textarea>
 <div class="head"><small>${D.staff.length} в команде · ${D.staff.filter(p=>p.hoursConfirmed).length} с графиком</small><div class="row">${canAI()?button('draftAI','С помощью GPT','quiet'):''}${button('draftLocal','Подготовить делегирование →','primary')}</div></div></div>
 <div class="row sampleBrief">${['Выставка','Собрание','Выезд'].map((n,i)=>button('briefExample',n,'',i)).join('')}<small>Локально · без расхода лимита</small></div></section>
 ${D.staff.length===1?summary('В команде пока только вы. Добавьте сотрудников с навыками и лимитами. Аккаунты им не нужны.','amber')+button('staff','Добавить сотрудника','soft'):''}
 ${attention()}
 <section><div class="head"><h2>Последние планы</h2>${button('manage','Все мероприятия →','quiet')}</div>${eventList(D.events.filter(e=>D.tasks.some(t=>t.event===e.id)).slice(-3).reverse())}</section>`
}
function reviewBrief(){
 const plan=draftPlan,{event:e,tasks}=plan,{rows,totals}=rankPlan(plan,false)
 const free=tasks.filter(t=>!t.who).length
 const metrics=rs=>[new Set(rs.filter(r=>r.c&&r.c.after>r.c.p.capacity).map(r=>r.c.p.id)).size,rs.filter(r=>r.c?.timing.level==='busy').length,rs.filter(r=>r.c&&!r.c.fit).length,rs.filter(r=>!r.c).length]
 const actual=metrics(rows),suggested=metrics(rankPlan({...plan,tasks:structuredClone(tasks)},true).rows)
 return `<div class="head briefHead">${button('backBrief','‹ Описание','quiet')}${button('showMessages','Сообщения →','primary')}</div>
 <section class="briefEvent"><div class="head"><h2>${esc(e.name)}</h2>${button('changeBrief','Изменить','quiet')}</div>
 <p>${labelDate(e.date)} · ${esc(e.time)} · ${esc(e.place)}</p><small>${esc(plan.hint)}</small>
 <div class="mandate"><b>Решения завуча</b><p>${esc(e.reserved)}. Перераспределение нагрузки обсудите с исполнителями.</p></div></section>
 <div class="briefGrid"><section><div class="head"><h2>Поручения · ${tasks.length}</h2>${button('briefJob','＋ Добавить','soft')}</div>
 ${rows.map(({t,c},i)=>`<div class="jobLine"><div class="head"><b>${esc(t.name)}</b>${button('briefJob',nice(t.date)+' · '+t.min+' мин ✎','quiet',t.id)}</div>
 <select aria-label="Исполнитель ${i+1}" data-allocate="${i}">${options([[0,'Оставить без исполнителя'],...personOptions()],t.who)}</select>
 ${c?`<div class="row">${pill(c.fit?'Навык · '+t.skill:'Уточните навык · '+t.skill,c.fit?'green':'amber')}${scheduleLabel(c.timing)}${pill(c.after+' / '+c.p.capacity+' мин',color(c.after,c.p.capacity))}</div>`:'<small>Нет подходящего назначения. Проверьте время и лимиты.</small>'}
 ${assignmentReason(t,c)}${authoritySummary(t)}${button('briefJob','Изменить карту','quiet',t.id)}</div>`).join('')}</section>
 <section><div class="head"><h2>Нагрузка</h2>${button('replan','Пересчитать','soft')}</div><small>С учётом черновика по неделям срока. Снимите отметку, если коллега отказался.</small>
 ${D.staff.map(p=>`<div class="jobLine"><label class="acceptRisk"><input type="checkbox" data-include="${p.id}" ${plan.exclude.has(p.id)?'':'checked'}>${esc(p.name)}</label>
 ${[...new Set(tasks.map(t=>mon(t.date)))].sort().map(w=>{const a=load(p,w),b=totals.get(w+'/'+p.id)??a;return `<div class="head"><small>с ${nice(w)}</small><b>${a} → ${b} / ${p.capacity} мин</b></div>${bar(b,p.capacity)}`}).join('')}</div>`).join('')}
 <h3>Сравнение вариантов</h3><small>Текущий выбор → после пересчёта</small>
 ${['Перегружены','Конфликты графика','Без совпадения навыка','Без исполнителя'].map((label,i)=>`<div class="head" style="margin:9px 0"><span>${label}</span><b>${actual[i]} → ${suggested[i]}</b></div>`).join('')}
  ${button('showMessages','Проверить сообщения →','primary')}</section></div>`
}

function outbox(e,tasks,saved){
 const ids=[...new Set(tasks.map(t=>t.who).filter(i=>i&&i!==myId()))]
 const mine=tasks.filter(t=>t.who===myId())
 const missing=tasks.filter(t=>!t.who)
 return `<div class="head briefHead">${button(saved?'backBrief':'backJobs',saved?'‹ Мероприятия':'‹ К распределению','quiet')}${!saved?button('confirmBrief','Сохранить план','primary'):button('manage','Ответы коллег','soft',e.id)}</div>
 <section><h2>${esc(e.name)}</h2><p>${saved?'Telegram отправит отдельную карточку каждого поручения с кнопками ответа.':'Сохраните план, чтобы разослать поручения.'}</p>
 ${saved?tgDispatch(e,tasks):''}
 ${mine.length?summary('Беру на себя — '+mine.map(t=>t.name+' ('+nice(t.date)+')').join(', ')):''}
 ${missing.length?summary('Без адресата — '+missing.map(t=>t.name).join(', '),'amber'):''}
 ${ids.map(id=>{
 const group=tasks.filter(t=>t.who===id)
 return `<div class="jobLine">${who(person(id))}
 ${group.map(t=>`<p>${esc(t.name)} · ${nice(t.date)} · ${t.min} мин</p><small>${esc(t.rule||levels[t.autonomy])}</small>`).join('')}
 </div>`
 }).join('')||empty('Пока нет поручений для коллег.')}</section>`
}
function beginBrief(result){
 result.event.reserved ||= /выстав/i.test(result.event.name)?'Приём дополнительных заявок, смена кабинета и продление показа':'Перенос мероприятия, дополнительные расходы и изменение состава команды'
 for(const t of result.tasks){
  t.question ||= situation(t)
  t.checkpoint ||= t.skill==='программа'?'До рассылки покажите черновик с длительностью выступлений.':'Перед завершением сообщите, что готово и где нужна помощь.'
  t.fallback ||= 'Сохраните действующий план. Передайте срочный вопрос дежурному заместителю.'
  if(t.skill==='программа'&&/выстав/i.test(result.event.name)){
   t.outcome='Единая программа с очередностью команд, временем выступлений и ссылкой на актуальную версию.'
   t.rule='Порядок выступлений определяете вы. Увеличение общей длительности согласуйте с завучем.'
  }
 }
 draftPlan={...result,exclude:new Set(),v:D.v}
 rankPlan(draftPlan,true);render();window.scrollTo(0,0)
}
async function generateBrief(useAI){
 brief=$('#brief').value.trim()
 if(!brief)return toast('Опишите мероприятие или выберите пример.')
 if(!useAI)return beginBrief(parseBrief(brief))
 if(busy)return
 await account()
 if(!aiReady)return openAI()
 if(!confirm('Использовать лимит '+(activeAccount.email||'аккаунта ChatGPT')+'? В модель уйдут описание и список навыков.'))return
 busy=true
 try{
  toast('Составляю поручения…')
  const r=await api('advisor/command',{text:privacy(brief)+'\nСоздай одно новое мероприятие и 4–8 задач подготовки. who=0 у всех, назначу локально. Для каждого поручения укажи в rule конкретное право исполнителя и ситуацию, требующую согласования. Оставь решения о бюджете и безопасности руководителю. Выбирай навыки из списка: '+D.staff.map(p=>p.skills).join(', '),context:{week:mon(today),staff:[],tasks:[],events:[]},model:modelSelect.value,accountKey:activeAccount.accountKey})
  if(r.events.length!==1||!r.tasks.length)return toast(r.reply||'Уточните описание и дату.')
  const batch=projectChanges(r),event=batch.events[D.events.length],tasks=batch.tasks.slice(D.tasks.length)
  if(!event||!tasks.length||tasks.some(t=>t.event!==event.id))throw Error('Уточните одно событие и срок.')
  beginBrief({event,tasks:tasks.map(t=>({...t,stage:'todo',done:false,autonomy:t.autonomy||'consult'})),hint:'Черновик GPT. Проверьте сроки и оценки.'})
 }finally{busy=false}
}
function recalcBrief(){
 draftPlan.messages=false;rankPlan(draftPlan,true);render()
}
function briefJob(id){
 const plan=draftPlan,t=plan.tasks.find(t=>t.id===id)||{id:uid(),event:plan.event.id,date:plan.event.date,min:20,stage:'todo',who:0,autonomy:'self',estimate:true}
 sheet('Карта делегирования',field('name','Поручение',t.name)+field('skill','Навык',t.skill)+field('date','Срок',t.date,'date')+field('min','Минут',t.min,'number','required min=1 max=1440')+select('autonomy','Полномочия',Object.entries(levels),t.autonomy)+note('outcome','Ожидаемый результат',t.outcome)+note('resource','Доступные ресурсы',t.resource)+note('rule','Что можно решить самостоятельно и что согласовать?',t.rule,true)+cardExtras(t)+note('question','Ситуация для сверки',t.question)+(id?button('removeJob','Убрать из плана','quiet',id):''),v=>{
  Object.assign(t,v,{min:+v.min})
  if(!id){plan.tasks.push(t);t.who=rankPlan({...plan,tasks:structuredClone(plan.tasks)},true).rows.at(-1).t.who}
 })
}
Object.assign(teamActions,{
 briefExample:i=>{brief=examples[i];$('#brief').value=brief;$('#brief').focus()},
 draftLocal:()=>generateBrief(false),draftAI:()=>generateBrief(true),briefJob,replan:recalcBrief,
 removeJob:id=>{draftPlan.tasks=draftPlan.tasks.filter(t=>t.id!==id);dlg.close();render()},
 changeBrief:()=>{
  const e=draftPlan.event
  sheet('Мероприятие',field('name','Название',e.name)+field('date','Дата',e.date,'date')+field('time','Начало',e.time,'time')+field('place','Место',e.place)+field('reserved','Какие решения остаются за завучем',e.reserved,'text','maxlength=300 required'),v=>{
   const diff=Math.round((dt(v.date)-dt(e.date))/86400000)
   for(const t of draftPlan.tasks)t.date=add(t.date,diff)
   Object.assign(e,v);recalcBrief()
  },'Пересчитать')
 },
 backBrief:()=>{if(dispatchId){page='events';selectedEvent=''}else draftPlan=null;dispatchId='';render()},
 showMessages:()=>{if(!draftPlan.tasks.length)return toast('Добавьте поручения.');draftPlan.messages=true;render();window.scrollTo(0,0)},
 backJobs:()=>{draftPlan.messages=false;render()},
 dispatch:id=>{page='compose';dispatchId=id;render();window.scrollTo(0,0)},
 confirmBrief:async()=>{
  const {event,tasks,v}=draftPlan
  if(v!==D.v){draftPlan.v=D.v;recalcBrief();return toast('План команды изменился. Проверьте новые назначения.')}
  if(tasks.some(t=>!t.who)&&!confirm('Часть поручений без исполнителя. Сохранить их для последующего назначения?'))return
  await commit([...D.events,event],[...D.tasks,...tasks],'Подготовка · '+event.name,tasks.length+' поручений')
  week=mon(event.date);dispatchId=event.id;draftPlan=null;brief='';render();toast('План сохранён')
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='brief')brief=e.target.value
})
document.addEventListener('change',e=>{
 const x=e.target
 if(x.dataset.include){if(x.checked)draftPlan.exclude.delete(+x.dataset.include);else draftPlan.exclude.add(+x.dataset.include);recalcBrief()}
 if(x.dataset.allocate!=null){draftPlan.tasks[+x.dataset.allocate].who=+x.value;render()}
})

// Telegram · личные приглашения, отправка и контроль доставки
async function telegram(op,id){
 const result=await api('telegram',{op,id,v:D.v})
 const {link,qr,...plan}=result
 setPlan(plan);undoState=null;render()
 if(link){
  const path=qr.map((row,y)=>row.map((on,x)=>on?'M'+x+' '+y+'h1v1h-1z':'').join('')).join('')
  sheet('Telegram · '+nameOf(id),`<p>Покажите код только этому сотруднику. В Telegram нажмите Start и подтвердите имя.</p>
   <svg class="telegramQR" role="img" aria-label="QR-код для подключения Telegram" viewBox="0 0 ${qr.length} ${qr.length}" shape-rendering="crispEdges"><path fill="black" d="${path}"/></svg>
   <small id="tgWait" data-person="${id}">Одно подключение · 15 минут</small><input aria-label="Ссылка для подключения" readonly id="tgLink" value="${esc(link)}">${button('tgCopy','Скопировать ссылку','soft')}`)
 }
}
Object.assign(teamActions,{
 tgLink:id=>telegram('link',+id),
 tgCopy:async()=>{await navigator.clipboard.writeText($('#tgLink').value);toast('Ссылка скопирована')},
 tgUnlink:id=>confirm('Отключить Telegram у '+nameOf(+id)+'? Старые кнопки перестанут работать.')&&telegram('unlink',+id),
 tgSend:async id=>{await telegram('send',id);teamActions.manage(id)},
 tgRetry:id=>confirm('Повторить отправку? При обрыве связи предыдущее сообщение могло дойти.')&&telegram('retry',id)
})
function tgDispatch(e,tasks){
 const open=tasks.filter(t=>t.who&&t.who!==myId()&&!t.delivery&&!t.done&&(t.tgResume||['pending','direct'].includes(t.agreement)&&t.replyStatus!=='yes'))
 const ready=open.filter(t=>person(t.who)?.telegram)
 const missing=[...new Set(open.filter(t=>!person(t.who)?.telegram).map(t=>nameOf(t.who)))]
 return `<div class="row">${ready.length?button('tgSend','Разослать в Telegram · '+ready.length,'primary',e.id):''}
 ${missing.length?button('nav','Подключить в «Команде»','soft','people'):''}</div>
 ${missing.length?'<small>Без Telegram · '+esc(missing.join(', '))+'</small>':''}`
}
