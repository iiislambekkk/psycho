import {openStudy} from './study.js'
import {conversations,support,supportText,forgetPersonal} from './conversations.js'
const talk=()=>conversations({s,w,modal,practice,popup,e,btn,ico,field,area,select,submit,toast,task,update,copy,save,rows:schoolWeek()})
import {sizeOptions,scale,reply,participation,preference} from './plan.js'
import {tools as projectTools,units,scaleName} from './ops.js'
import {tracks,competition,rehearsal} from './olympiad.js'
window.addEventListener('hashchange',()=>location.reload())
const practice=tracks.find(([id])=>id===(location.hash==='#study'?'expo':location.hash.slice(1)))
let selectedProject='',unitFilter='',staffQuery=''
const ops=()=>projectTools({s,w,rows:schoolWeek(),e,btn,ico,select,field,fmt,period,popup,save,toast,copy,submit,tick,weeknav,slots:()=>slotMap(schoolWeek()),statuses})
const projects=()=>ops().dashboard(selectedProject)
function schoolScale(x){
  return select('Масштаб коллектива','scale',x.scale||'auto',sizeOptions)+
    '<small>До 24 сотрудников показываем индивидуальную нагрузку, с 25 группируем её по командам, с 70 включаем компактный список. Это настройки интерфейса школы.</small>'
}
function filterStaff(){
  const query=staffQuery.trim().toLowerCase()
  let count=0
  document.querySelectorAll('.teamGrid>section').forEach((el,i)=>{
    const p=s.people[i]
    if(!p)return
    el.hidden=!!(unitFilter&&(p.unit||'-')!==unitFilter)||![p.name,p.role,p.unit,...p.skills].join(' ').toLowerCase().includes(query)
    if(!el.hidden)count++
  })
  if($('#staffTotal'))$('#staffTotal').textContent='Найдено · '+count+' из '+s.people.length
}
const rehearsalTask=()=>s.tasks.find(x=>x.title==='Составить программу выставки'&&x.owner)?.id
function study(){openStudy({popup,modal,btn,id:rehearsalTask()})}
function demoInfo(){
  if(!practice)return ''
  const guide={code:'У дежурного в кабинете 203 появился урок. Найдите замену, затем закройте свободные посты.',robot:'Вторая смена без команды. Проверьте отклики и найдите двух судей на одно время.',expo:'Проверьте расчёты и решения команды.'}
  return `<div class="demoStrip"><div class="wrap spread"><span><b>Демо · ${practice[1]}</b> ${guide[practice[0]]}<small>Изменения действуют до перезагрузки. Сообщения и ИИ отключены.</small></span>
  <div class="line">${practice[0]==='expo'?btn('study','Исследование','chart-column','', '')+(rehearsalTask()?btn('rehearse','Репетиция выставки','messages-square','primary',rehearsalTask()):''):''}${btn('restartDemo','Сначала','rotate-ccw','plain')}${btn('exitDemo','Выйти','x')}</div></div></div>`
}
import {openImport} from './import.js'
import {editSchedule} from './calendar.js'
import {timetable,tryTask,alternatives,today,span,clock,toMin,fixed,exact,finished} from './timetable.js'
import {prepare,drawReport} from './edition.js'
import {packs,makePack,repeat} from './blueprints.js'
import {capacity,roster,effort} from './plan.js'
import {uid,day,monday,weekTasks,minutes,matches,styles,demo,suggest,distribute} from './plan.js'
const $=sel=>document.querySelector(sel), main=$('main'), modal=$('dialog')
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ico=name=>name?'<i data-lucide="'+name+'"></i>':''
const icons=()=>window.lucide?.createIcons()
const btn=(action,label,icon='',cls='',value='')=>`<button type="button" class="${cls}" data-action="${action}" data-value="${e(value)}" aria-label="${e(label)}" title="${e(label)}">${ico(icon)}${cls.includes('iconOnly')?'':e(label)}</button>`
const submit=(text,icon='check')=>`<button class="primary" type="submit">${ico(icon)}${text}</button>`
const field=(label,name,value='',type='text',attrs='required')=>`<label>${label}<input type="${type}" name="${name}" value="${e(value)}" ${attrs}></label>`
const area=(label,name,value='',attrs='required')=>`<label>${label}<textarea rows="2" name="${name}" ${attrs}>${e(value)}</textarea></label>`
const select=(label,name,value,options,attrs='')=>`<label>${label}<select name="${name}" ${attrs}>${options.map(([k,v])=>`<option value="${e(k)}" ${k==value?'selected':''}>${e(v)}</option>`).join('')}</select></label>`
const logo='<div class="logo"><span><b></b><b></b><b></b></span>Баланс</div>'
const statuses={draft:'Черновик',offer:'Ждём ответ',active:'В работе',help:'Нужна помощь',ready:'На проверке',done:'Готово'}
const fmt=(d,options={day:'numeric',month:'short'})=>new Date(d+'T12:00').toLocaleDateString('ru-RU',options).replaceAll('.','')
const period=w=>w.slice(0,4)===day(w,6).slice(0,4)?fmt(w)+' – '+fmt(day(w,6)):fmt(w)+' '+w.slice(0,4)+' – '+fmt(day(w,6))+' '+day(w,6).slice(0,4)
const clone=structuredClone
let s,rev,token,api,w=monday(),tab='plan',filter='',search='',event='',undo,locked=false,timer
let step=0
function toast(msg){
  const t=$('#toast')
  ;(modal.open?modal:document.body).append(t)
  t.textContent=msg;t.className='show';clearTimeout(timer)
  timer=setTimeout(()=>t.className='',4500)
}
function close(){document.body.append($('#toast'));modal.close()}
function popup(title,html,wide=false){
  document.body.append($('#toast'))
  modal.className=wide?'wide':''
  modal.innerHTML=`<header><h2>${e(title)}</h2>${btn('close','Закрыть','x','iconOnly plain')}</header>${html}`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0;icons()
}
modal.oncancel=()=>document.body.append($('#toast'))
modal.addEventListener('close',()=>{if(!modal.open&&modal.querySelector('.talkBand'))modal.replaceChildren()})
const person=id=>s.people.find(p=>p.id===id)
const task=id=>s.tasks.find(t=>t.id===id)
const avatar=p=>`<span class="avatar c${s.people.findIndex(x=>x.id===p?.id)%5}">${p?e(p.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('')):'?'}</span>`
const name=p=>p?.name||'Не назначено'
async function post(url,body={}){
  if(practice){
    if(url==='save'&&body.state)return {state:body.state,rev:rev+1}
    throw Error('В демо внешние сервисы и сброс школы отключены.')
  }
  const res=await fetch('/'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Balance':token},body:JSON.stringify(body)})
  const r=await res.json()
  if(!res.ok)throw Error(r.error||'Откройте страницу заново')
  return r
}
async function save(next,message='Изменения сохранены',after,remember=true,editedId=null){
  if(locked)return
  locked=true
  try{
    if(next){
      next.week=w
      if(remember&&s){
        const prior=new Map(s.tasks.map(t=>[t.id,t.owner]))
        for(const t of next.tasks)if(prior.has(t.id)&&t.owner!==prior.get(t.id)){
          const revised=t.support&&editedId===t.id?{support:t.support,contact:t.contact}:null
          forgetPersonal(t)
          if(revised)Object.assign(t,revised)
        }
      }
    }
    const r=await post('save',{rev,state:next})
    undo=remember&&s?{state:s,w}:null
    s=r.state?{...defaults,...r.state}:null;rev=r.rev
    close();after?.();render();toast(message)
    if(s&&!practice)localStorage.setItem('week',w)
  }catch(err){toast(err.message)}finally{locked=false}
}
const defaults={scale:'auto',reserve:10,priority:'even',strict:false,rotation:false,backup:'',due:'16:00',reviewHint:true,telegram:'',provider:'codex',private:true,style:0}
let mode='dates',draftConfig,editing=false,botAvailable=false,contacts={},syncWarning='',lastPoll=false
const priorities=[['even','Равномерная нагрузка','Сравниваем долю занятого времени у каждого.'],['continuity','Одна команда на событие','Сначала рассматриваем коллег, уже занятых на том же мероприятии.'],['rotation','Ротация обязанностей','Даём приоритет тем, кто не делал эту работу на прошлой неделе.']]
const stylesIcons=['messages-square','list-checks','compass']
const option=(key,value,selected,title,text,icon='')=>`<label class="choice"><input type="radio" name="${key}" value="${e(value)}" ${selected==value?'checked':''}>${ico(icon)}<span><strong>${title}</strong><small>${text}</small></span></label>`
const tick=(key,on,title,text)=>`<label class="toggle"><span><strong>${title}</strong><small>${text}</small></span><input type="checkbox" name="${key}" ${on?'checked':''}></label>`
const weeknav=()=>`<div class="line dates">${btn('week','Предыдущая неделя','chevron-left','iconOnly',-7)}<strong>${period(w)}${w.slice(0,4)===day(w,6).slice(0,4)?' · '+w.slice(0,4):''}</strong>${btn('week','Следующая неделя','chevron-right','iconOnly',7)}${w!==monday()?btn('today','Сегодня','','plain'):''}</div>`
const rules=x=>`${priorities.map(([k,l,d],i)=>option('priority',k,x.priority,l,d,['scale','users','repeat-2'][i])).join('')}
<div class="pair">${field('Запас на человека, мин','reserve',x.reserve,'number','required min="0" max="480"')}${field('Обычный срок сдачи','due',x.due,'time')}</div>
${tick('strict',x.strict,'Строгие ограничения','Блокировать передачу при превышении лимита и отсутствии навыка. Черновик сохранить можно.')}`
const climate=x=>`${field('Резервный контакт, если руководитель недоступен','backup',x.backup,'text','maxlength="120" placeholder="Например, дежурный заместитель"')}
${tick('private',x.private,'Обсуждать нагрузку лично','Скрывать имена в общей сводке и предлагать личный разговор в поручении.')}
${tick('reviewHint',x.reviewHint,'Напоминать о сверке полномочий','Показывать в плане спорные случаи, которые ещё не обсудили.')}`
const styleChoices=x=>styles.map(([title,tag,detail],i)=>option('style',i,x,title,detail,stylesIcons[i])).join('')
const orgFields=x=>field('Школа или объединение','org',x.org,'text','required maxlength="80" placeholder="Например, школа № 16"')+field('Кто принимает спорные решения','lead',x.lead,'text','required maxlength="70" placeholder="Имя или должность руководителя"')
function startWizard(existing=false){
  editing=existing
  draftConfig={...defaults,...(existing?s:{org:'',lead:'',people:[],tasks:[],sample:true}),advanced:existing}
  step=0;close();onboarding()
}
function steps(){
  return [...(editing?[]:['start']),'style',...(draftConfig.advanced?['rules','climate']:[]),'org']
}
function onboarding(){
  if(!draftConfig)return startWizard()
  const x=draftConfig,k=steps()[step]
  const [title,sub,body]={
    start:['С чего начнём?','Выберите задачу для первого запуска. Можно спокойно изучить систему на примере школьной выставки.',
      option('sample','true',String(x.sample),'Выставка проектов','Четыре коллеги, восемь поручений и один перегруженный координатор.','school')+
      option('sample','false',String(x.sample),'Своя команда','Начать с чистого плана и добавить педагогов.','users')+
      tick('advanced',x.advanced,'Расширенная настройка','Подбор, запас времени, ограничения и порядок обращения за помощью.')+'<div class="line previewLinks"><a class="sampleLaunch" href="#study">Исследование выставки</a><a class="sampleLaunch" href="#code">Олимпиада на 100 сотрудников</a></div>'],
    style:['Кто принимает решения?','Выберите обычный порядок работы. Для отдельного поручения его можно изменить.',styleChoices(x.style)],
    rules:['Как выбирать коллег?','Сначала проверим навык, доступность и лимит. При прочих равных применим ваш приоритет.',rules(x)],
    climate:['Как обсуждать сложности?','Дайте коллеге понятный способ попросить о помощи, если планы изменились.',climate(x)],
    org:['Всё готово к работе','Проверьте данные, которые попадут в карточки поручений.',orgFields(x)+schoolScale(x)+(!x.advanced?tick('private',x.private,'Скрыть имена в общей сводке','Личные карточки останутся адресными.'):'')+
      '<div class="recap"><b>'+styles[x.style][0]+' стиль</b><small>'+priorities.find(a=>a[0]===x.priority)[1]+' · запас '+x.reserve+' мин</small></div>']
  }[k]
  main.innerHTML=`<div class="setupPage"><div class="setupBox"><div class="setupPanel"><div class="spread">${logo}${editing?btn('cancelSetup','Выйти','x','plain'):'<small>Настройка школы</small>'}</div>
  <form id="setup"><div class="progress">${steps().map((_,i)=>'<b class="'+(i<=step?'lit':'')+'"></b>').join('')}<span>Шаг ${step+1} из ${steps().length}</span></div>
  <h1>${title}</h1><p>${sub}</p>${body}<footer>${step?btn('back','Назад','arrow-left','plain'):''}${submit(k==='org'?(editing?'Сохранить правила':'Открыть план'):'Продолжить','arrow-right')}</footer></form>
  </div><div class="setupArt"><div id="illustrated"></div></div></div></div>`
  previewSetup();icons();window.scrollTo(0,0)
}
function previewSetup(){
  const x=draftConfig,k=steps()[step]
  const examples=[
    '«Можете проверить форматы к среде? Если потребуется больше времени, обсудим срок».',
    '«Проверьте форматы к среде. В полдень сообщите, какие файлы не открылись».',
    '«К среде нужна папка с рабочими файлами. Выберите удобный способ проверки».'
  ]
  const r=x.reserve
  const texts={
    start:[x.sample?'Школьная выставка':'План вашей школы',x.sample?'У Алии 110 минут работы при лимите 90. Сравните два способа освободить её время.':'Начните с одного мероприятия. Коллегам достаточно ответить в привычном чате.'],
    style:['Как прозвучит поручение',examples[x.style]],
    rules:['Пример расчёта','После проверки файлов у Армана останется 15 из 90 минут. '+(r<=15?'Запас в '+r+' мин сохраняется.':'Для запаса в '+r+' мин поищем другой вариант.')],
    climate:['Сообщение педагогу',(x.private?'«Если не хватает времени, напишите мне лично.':'«Если возникнет сложность, сообщите до срока.')+(x.backup?' Если я недоступен, обратитесь к резервному контакту.':'')+'»'],
    org:['Ваш порядок работы',(x.strict?'Назначения только в пределах лимита. ':'Вы сами решаете, допустить ли превышение лимита. ')+(x.private?'В общей сводке скроем имена.':'В общей сводке укажем исполнителей.')]
  }[k]
  $('#illustrated').innerHTML='<small>'+texts[0]+'</small><strong>'+texts[1]+'</strong>'
}
function readWizard(){
  const f=$('#setup'),d=capture(f),x=draftConfig
  for(const k of Object.keys(d))if(!['strict','advanced','private','reviewHint','sample'].includes(k))x[k]=['reserve','style'].includes(k)?Number(d[k]):d[k]
  for(const k of ['strict','advanced','private','reviewHint'])if(f.elements[k])x[k]=!!d[k]
  if(d.sample!==undefined&&x.sample!==(d.sample==='true')){x.sample=!x.sample;x.org=x.lead=''}
}
function nextSetup(){
  readWizard()
  const x=draftConfig
  if(step<steps().length-1){
    if(x.sample&&!x.org){x.org='Школа № 16';x.lead='Заместитель директора'}
    step++;return onboarding()
  }
  delete x.advanced
  if(!editing)w=day(monday(),x.sample?7:0)
  const result=editing||!x.sample?x:demo(x,w)
  if(!editing&&x.sample)result.tasks.forEach(t=>t.time=fixed(t)||t.skill==='Связь'?t.time:x.due)
  return save(result,'Настройки сохранены',()=>{tab='plan';reset();draftConfig=null;editing=false},editing)
}
function head(){
  return `<div class="top"><div class="wrap line">${logo}<nav>${[['plan','План недели','calendar-range'],['projects','Проекты','layers'],['team','Коллектив','users'],['summary','Сводка','book-open'],['settings','Настройки','settings-2']].map(([id,l,i])=>btn('tab',l,i,tab===id?'selected':'plain',id)).join('')}</nav><div class="org"><strong>${e(s.org)}</strong><small>${s.sample?'Учебный пример':e(s.lead)}</small></div>${btn('undo','Отменить изменение','undo-2','iconOnly '+(undo?'':'hidden'))}</div></div>`
}
function settings(){
  return `<div class="heading"><div><small>Управление школой</small><h1>Настройки</h1></div>${btn('configure','Пошаговая настройка','sliders-horizontal','primary')}</div>
  <form id="settings"><div class="grid"><div><section><h2>Организация</h2>${orgFields(s)}${schoolScale(s)}${climate(s)}</section>
  <section><h2>Стиль руководства</h2><p>Для новых поручений. Действующие договорённости сохранят свой порядок работы.</p>${styleChoices(s.style)}</section></div>
  <div><section><h2>Подбор исполнителей</h2>${rules(s)}</section>
  <section><h2>Помощник</h2>${select('Подготовка черновиков','provider',s.provider,[['codex','Codex CLI · ChatGPT'],...(api?[['api','OpenAI API · платные запросы']]:[]),['off','Без ИИ']])}<p id="connection">Для Codex используйте команду codex login и вход через ChatGPT.</p>${btn('status','Проверить вход в Codex','plug')}</section>
  <section><h2 class="line">${ico('send')} Telegram</h2><p>${s.telegram?'Подключён @'+e(s.telegram)+'. Привяжите аккаунты в разделе «Коллектив».':botAvailable?'Бот из .env готов к проверке. Для работы нужен отдельный бот без других получателей обновлений.':'Добавьте TELEGRAM_BOT_TOKEN в .env рядом с balance.py и перезапустите сервер.'}</p>
  ${tick('telegram',!!s.telegram,'Личные поручения через бота','Подтверждение, отказ, просьба о помощи и сдача результата. Отправка только по вашей команде.')}
  ${s.telegram?btn('tab','Аккаунты коллег','users','','team'):''}</section></div></div>
  <footer class="sticky">${submit('Сохранить настройки')}</footer></form>
  <section class="spread"><div><h3>Начать заново</h3><small>Сброс удаляет все профили и поручения. Для изменения правил используйте мастер выше.</small></div>${btn('restart','Сбросить данные','trash-2','danger')}</section>`
}
async function applySettings(d){
  let telegram=s.telegram
  if(practice&&d.telegram)return toast('В демо Telegram отключён.')
  if(!d.telegram&&telegram&&!confirm('Отключить Telegram и удалить привязки аккаунтов?'))return
  if(d.telegram&&!telegram){
    try{telegram=(await post('telegram',{op:'verify'})).bot}
    catch(err){return toast(err.message)}
  }
  return save({...s,...d,telegram:d.telegram?telegram:'',reserve:+d.reserve,strict:!!d.strict,reviewHint:!!d.reviewHint,style:+d.style,private:!!d.private})
}
function meter(p,n){
  return `<div class="meter ${n>p.cap?'over':''}"><b style="width:${Math.min(100,n*100/p.cap)}%"></b></div>`
}
function label(p,n){
  const left=p.cap-n
  return left<0?`<em>Перегрузка ${-left} мин</em>`:`<small>В запасе ${left} мин</small>`
}
const schoolWeek=()=>weekTasks(s,w)
const colleagues=()=>roster(s,w)
const currentPerson=(id,week=w)=>{
  const p=person(id)
  return p&&{...p,cap:capacity(p,week)}
}
const overdue=t=>t.status!=='done'&&new Date(t.date+'T'+t.time)<new Date()
const count=(rows,k)=>rows.filter(t=>t.status===k).length
const events=()=>[...new Set(schoolWeek().map(t=>t.event))]
const displayDate=d=>fmt(d,{weekday:'long',day:'numeric',month:'long'})
function weeklyLoad(rows,p){
  const total=minutes(rows,p.id),confirmed=minutes(rows.filter(t=>!['draft','offer'].includes(t.status)),p.id)
  return `<button class="load" data-action="availability" data-value="${p.id}">${avatar(p)}<div class="grow"><div class="spread"><strong>${e(p.name)}</strong><span>${total} / ${p.cap}</span></div>
    <div class="meter ${total>p.cap?'over':''}"><b style="width:${Math.min(100,total*100/(p.cap||1))}%"><i style="width:${confirmed*100/(total||1)}%"></i></b></div>
    ${label(p,total)}</div></button>`
}
const describeSlot=slot=>slot?.reason|| (slot?fmt(slot.date,{weekday:'short',day:'numeric',month:'short'})+' · '+span(slot):'')
function slotMap(rows){
  const now=today(),slots=new Map()
  for(const p of s.people)for(const [key,value] of timetable(p,rows,w,now).slots)slots.set(key,value)
  return slots
}
function candidate(p,t){
  return tryTask(p,t,weekTasks(s,monday(t.date)),today())
}
function hint(p,t,link=false){
  const slot=candidate(p,t)
  if(!slot)return ''
  return `<div class="scheduleInfo spread ${slot.reason?'problem':''}"><div><b>${slot.reason?'Конфликт':fixed(t)?'Точное время':'Возможное окно'} · ${e(describeSlot(slot))}</b>
  ${!p.schedule?'<small>Базовый график · пн–пт, 08:00–17:00. Уроки не указаны.</small>':''}</div>
  ${link?btn('calendar','Расписание','calendar-days','plain',p.id):''}</div>`
}
function scheduleBadge(p){
  const {days,issues}=timetable(p,schoolWeek(),w,today())
  const count=days.reduce((n,d)=>n+d.blocks.length,0)
  return `<button type="button" class="scheduleBadge" data-action="calendar" data-value="${p.id}" aria-label="Расписание">
    ${ico('calendar-days')}<span class="grow">Расписание<small>${p.schedule?'Рабочих дней · '+days.filter(d=>!d.off).length+' &nbsp; Занятий · '+count:'Пн–пт, 08:00–17:00 · добавить уроки'}</small>${issues.length?'<em>Конфликты · '+issues.length+'</em>':''}</span>${ico('chevron-right')}</button>`
}
function calendar(id){
  editSchedule({person:person(id),week:w,rows:schoolWeek(),modal,popup,fmt,btn,icons,e,toast,commit:schedule=>{
    const next=clone(s)
    next.people.find(p=>p.id===id).schedule=schedule
    save(next,'Расписание сохранено. Окна пересчитаны.')
  }})
}
function availability(id){
  const p=person(id),rows=schoolWeek().filter(t=>t.owner===id)
  popup(p.name,`<form id="availability" data-id="${id}"><strong>${period(w)}</strong><p>Обычный лимит — ${p.cap} мин. На этой неделе уже запланировано ${minutes(rows,id)} мин.</p>
  ${scheduleBadge(p)}
  ${field('Сколько минут доступно на эту неделю','limit',p.limits?.[w]??'','number','min="0" max="10080" placeholder="Обычный лимит"')}
  <h3>Недоступные дни</h3><p>Исключить поручения со сроком в выбранные дни. Для отпуска на всю неделю укажите лимит 0.</p>
  <div class="weekdays">${Array.from({length:7},(_,i)=>{const d=day(w,i);return `<label><input type="checkbox" name="${d}" ${p.away?.includes(d)?'checked':''}><span>${fmt(d,{weekday:'short'})}<b>${Number(d.slice(-2))}</b></span></label>`}).join('')}</div>
  ${rows.map(t=>`<div class="spread compact"><span>${e(t.title)}</span><small>${fmt(t.date)} · ${effort(t)} мин</small></div>`).join('')}
  <footer>${submit('Сохранить на неделю')}</footer></form>`)
}
function missingExamples(){
  if(!s.sample)return []
  const profiles=demo({style:0},w).people
  return s.people.filter(p=>!p.schedule).flatMap(p=>{
    const example=profiles.find(x=>x.name===p.name&&x.role===p.role)
    return example?[{id:p.id,schedule:example.schedule}]:[]
  })
}
function team(){
  return `<div class="heading"><div>${weeknav()}<h1>Коллектив</h1></div><div class="line staffActions">${s.people.length?btn('batch','Команды','users'):''}${btn('importExcel','Импорт из Excel','file-spreadsheet')}${btn('person','Добавить коллегу','user-plus','primary')}</div></div>
  ${s.people.length?`<div class="staffSearch line">${select('','staffUnit',unitFilter,[['',scaleName(s)],...units(s).map(n=>[n,n]),['-','Без команды']],'aria-label="Команда"')}<input type="search" id="staffSearch" value="${e(staffQuery)}" aria-label="Найти коллегу" placeholder="Имя, роль или навык"><small id="staffTotal"></small></div>`:''}
  ${missingExamples().length?`<div class="scheduleInfo spread"><div><b>Расписание для учебного примера</b><small>Добавьте уроки и перерывы коллегам без графика. Заполненные расписания сохранятся.</small></div>${btn('exampleSchedules','Добавить пример','calendar-plus')}</div>`:''}
  <div class="teamGrid ${scale(s)==='large'?'dense':''}">${s.people.map(p=>`<section><div class="spread"><span class="role">${e(p.unit||p.role)}</span>${btn('person','Изменить профиль','pencil','iconOnly plain',p.id)}</div>
    ${weeklyLoad(schoolWeek(),currentPerson(p.id))}
    <div class="tags">${p.skills.map(k=>'<span>'+e(k)+'</span>').join('')||'<small>Навыки пока не указаны</small>'}</div>
    ${scheduleBadge(p)}<div class="spread">${btn('availability','Доступность','calendar-days','plain',p.id)}${s.telegram?btn('link',contacts[p.id]?.trusted?'Подключён':'Telegram','send','',p.id):''}</div></section>`).join('')||'<section>Добавьте коллег и укажите время, доступное после уроков.</section>'}</div>`
}
function focus(rows){
  const over=colleagues().reduce((n,p)=>n+Math.max(0,minutes(rows,p.id)-p.cap),0)
  const slots=slotMap(rows),blocked=rows.filter(t=>slots.get(t.id)?.reason)
  const issues=rows.filter(t=>t.status==='help')
  const late=rows.filter(overdue)
  const free=rows.filter(t=>!t.owner)
  const ready=rows.filter(t=>t.status==='ready')
  const question=rows.find(t=>t.owner&&t.situation&&!t.review&&t.status!=='done')
  const waiting=rows.filter(t=>t.status==='offer')
  const draft=rows.find(t=>t.status==='draft')
  const actions=[]
  const changed=rows.find(t=>t.owner&&['draft','offer'].includes(t.status)&&participation(s,person(t.owner),t))
  if(changed)actions.push(['users','Проверьте отклик',changed.title+' · '+participation(s,person(changed.owner),changed),'choose','Найти замену',changed.id])
  if(issues.length)actions.push(['life-buoy','Нужна помощь · '+issues.length,issues[0].title,'card','Открыть запрос',issues[0].id])
  if(over||blocked.length)actions.push(['scale',over?'Не хватает '+over+' мин':'Поручения не помещаются в график',blocked.length?'Конфликты с графиком · '+blocked.length:'Можно передать часть работы коллегам.','balance','Сравнить варианты',''])
  if(blocked.length)actions.push(['calendar-clock','Проверить время',blocked[0].title+' · '+slots.get(blocked[0].id).reason,'card','Открыть поручение',blocked[0].id])
  if(ready.length)actions.push(['circle-check','Ждут приёмки · '+ready.length,ready[0].title,'card','Проверить',ready[0].id])
  if(late.length)actions.push(['clock','Срок прошёл · '+late.length,late[0].title,'card','Открыть',late[0].id])
  if(free.length)actions.push(['user-plus','Без исполнителя · '+free.length,'Подбор по навыкам и свободному времени.','distribute','Подобрать коллег',''])
  if(waiting.length)actions.push(['message-circle','Ждём ответа · '+waiting.length,waiting[0].title,'card','Внести ответ',waiting[0].id])
  if(s.reviewHint&&question)actions.push(['messages-square','Спорная ситуация',question.situation,'review','Сверить полномочия',question.id])
  if(draft?.owner)actions.push(['send','Передать поручение',draft.title,'card','Открыть карточку',draft.id])
  return actions.map(([ic,title,desc,key,label,id],i)=>`<div class="decision ${!i&&(issues.length||over||blocked.length)?'urgent':''}"><div class="line">${ico(ic)}<strong>${e(title)}</strong></div><p>${e(desc)}</p>${btn(key,label,'arrow-right',i?'plain':'primary',id)}</div>`).join('')||'<div class="ok line">'+ico('circle-check')+'Нет срочных решений</div>'
}
function recap(rows){
  const measured=rows.filter(t=>t.status==='done'&&t.actual!=null)
  if(!measured.length)return ''
  const expected=measured.reduce((sum,t)=>sum+t.minutes,0)
  const actual=measured.reduce((sum,t)=>sum+t.actual,0)
  return `<section class="recap"><h3>План и факт</h3>
    <p>Сравнение по завершённым поручениям с отметкой времени · ${measured.length} из ${count(rows,'done')}</p>
    <div class="spread"><span>План</span><b>${expected} мин</b></div>
    <div class="spread"><span>Факт</span><b>${actual} мин</b></div>
    <p>${actual===expected?'Оценка совпала с фактическим временем.':'На '+Math.abs(actual-expected)+' мин '+(actual>expected?'больше':'меньше')+' ожидаемого.'}</p>
    ${btn('library','Повторить мероприятие','repeat-2','plain')}</section>`
}
let chosenDay=''
function weekStrip(rows){
  const days=Array.from({length:7},(_,i)=>{
    const date=day(w,i),items=rows.filter(t=>t.date===date)
    return {date,minutes:items.reduce((n,t)=>n+effort(t),0),count:items.length}
  })
  const max=Math.max(1,...days.map(d=>d.minutes))
  return `<div class="weekStrip" aria-label="Поручения по дням недели"><button type="button" data-action="day" data-value="" aria-pressed="${!chosenDay}">Вся<br>неделя</button>${days.map(({date,minutes,count})=>`<button type="button" data-action="day" data-value="${date}" aria-label="${fmt(date)} · ${count} поручений · ${minutes} мин" aria-pressed="${date===chosenDay}" title="${count} поручений · ${minutes} мин"><b>${fmt(date,{weekday:'short'})} ${Number(date.slice(-2))}</b><small>${minutes?minutes+' мин':'—'}</small><i><u style="width:${100*minutes/max}%"></u></i></button>`).join('')}</div>`
}
function plan(){
  const rows=schoolWeek(),total=rows.reduce((n,t)=>n+effort(t),0),done=count(rows,'done')
  if(!events().includes(event))event=''
  return `<div class="heading">${weeknav()}<div class="actions line">${btn('demos','Демо','play')}${btn('library','Мероприятие','library-big')}${s.provider==='off'?'':btn('ai','План с ИИ','sparkles')}${btn('task','Поручение','plus','primary')}</div></div>
  <div class="landscape"><div class="eyebrow">${ico('school')}${e(s.org)} <span>/</span> ${styles[s.style][0]} стиль</div>
  <h1>${events().length===1?e(events()[0]):'План недели'}</h1>
  <div class="stats">${[[rows.length,'Поручений'],[done+' из '+rows.length,'Готово'],[total+' мин','Подготовка']].map(([n,k])=>'<div><b>'+n+'</b><small>'+k+'</small></div>').join('')}</div>
  <div class="heroActions">${btn('summary','Подготовить сводку','book-open','paperBtn')}${s.sample&&!practice?btn('launch','Исследование выставки','chart-column','studyLink','study'):''}</div></div>
  ${!s.people.length?`<section class="empty"><h2>Кому можно поручить работу?</h2><p>Добавьте коллегу, укажите навыки и время на дополнительную работу.</p>${btn('person','Добавить коллегу','user-plus','primary')}</section>`:''}
  <div class="board"><div class="tasks"><section class="list"><div class="spread"><h2>Поручения</h2><div class="switch">${[['dates','По дням','calendar-days'],['people','По людям','users'],['states','По этапам','columns-3']].map(([id,l,i])=>btn('mode',l,i,mode===id?'selected':'plain',id)).join('')}</div></div>
  ${rows.length?weekStrip(rows):''}
  <div class="filters">${select('','event',event,[['','Все мероприятия'],...events().map(x=>[x,x])],'aria-label="Мероприятия"')}${select('','filter',filter,[['','Все статусы'],...Object.entries(statuses),['none','Без исполнителя'],['late','Просрочено'],['conflict','Конфликт расписания']],'aria-label="Статусы"')}<input type="search" value="${e(search)}" placeholder="Поиск по плану" aria-label="Поиск"></div>
  <div id="rows">${taskRows()}</div></section></div>
  <aside><section class="decisions"><h2>Требуют внимания</h2>${rows.length?focus(rows):'<p>Добавьте событие из библиотеки или опишите его помощнику.</p>'}</section>
  <section><div class="spread"><h2>Нагрузка</h2>${btn('tab','Коллектив','users','iconOnly plain','team')}</div><small>Все события недели · минуты</small>
  ${ops().loadPanel(()=>colleagues().map(p=>weeklyLoad(rows,p)).join(''))}<div class="legend"><span>В плане</span><span>Подтверждено</span></div>
  <small>${scale(s)==='small'?'Нажмите на коллегу, чтобы изменить доступность на неделю.':'Выберите команду, чтобы увидеть нагрузку каждого.'}</small></section>
  ${recap(rows)}<section><h3>Правила подбора</h3><p>${priorities.find(x=>x[0]===s.priority)[1]} · запас ${s.reserve} мин</p>${btn('configure','Настроить правила','settings-2','plain')}</section></aside></div>`
}
function taskRows(){
  const slots=slotMap(schoolWeek())
  const rows=schoolWeek().filter(t=>(!chosenDay||t.date===chosenDay)&&(!filter||(filter==='conflict'?slots.get(t.id)?.reason:filter==='none'?!t.owner:filter==='late'?overdue(t):t.status===filter))&&(!event||t.event===event)&&[t.title,name(person(t.owner)),t.event,t.skill].join(' ').toLowerCase().includes(search.toLowerCase()))
  rows.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  const groups=mode==='states'?Object.entries(statuses):mode==='people'?[...s.people.map(p=>[p.id,p.name]),['','Без исполнителя']]:[...new Set(rows.map(t=>t.date))].map(d=>[d,displayDate(d)])
  const key={dates:'date',people:'owner',states:'status'}[mode]
  return groups.map(([id,title])=>{
    const items=rows.filter(t=>t[key]===id)
    if(!items.length)return ''
    return `<div class="groupTitle spread"><b>${e(title)}</b><small>${items.reduce((n,t)=>n+effort(t),0)} мин</small></div>`+items.map(t=>{
      const p=person(t.owner),conflict=slots.get(t.id)?.reason
      return `<button class="row" data-state="${conflict?'conflict':t.status}" data-action="card" data-value="${t.id}"><span class="when ${overdue(t)?'late':''}">${mode==='dates'?(fixed(t)?clock(exact(t).start):t.time):fmt(t.date)}<small>${effort(t)} мин</small></span><span class="grow"><strong>${e(t.title)}</strong><small>${e(t.event)}${fixed(t)?' · '+span(exact(t)):''}${conflict?' · <em>Конфликт расписания</em>':overdue(t)?' · <em>Срок прошёл</em>':''}</small></span><span class="executor">${avatar(p)}<small>${e(p?.name.split(' ')[0]||'Назначить')}</small></span><span class="pill ${t.status}">${statuses[t.status]}</span>${ico('chevron-right')}</button>`
    }).join('')
  }).join('')||`<div class="empty"><h3>${schoolWeek().length?'Нет совпадений':'Неделя свободна'}</h3>${schoolWeek().length?btn('reset','Сбросить фильтры','x'):btn('library','Выбрать мероприятие','library-big')}</div>`
}
function render(){
  if(!s)return onboarding()
  if(chosenDay&&monday(chosenDay)!==w)chosenDay=''
  if(unitFilter&&unitFilter!=='-'&&!units(s).includes(unitFilter))unitFilter=''
  main.innerHTML=demoInfo()+head()+'<div class="wrap content">'+({plan,team,settings,summary,projects}[tab]())+'</div>'
  icons()
  if(tab==='team')filterStaff()
  if(tab==='summary')previewReport()
}
function reset(){chosenDay=filter=event=search=''}

function editPerson(id){
  const p=person(id)||{skills:[],cap:90}
  popup(id?'Профиль коллеги':'Новый коллега',`<form id="person" data-id="${id}">${field('Имя и фамилия','name',p.name)}${field('Роль в коллективе','role',p.role)}${field('Постоянная команда','unit',p.unit,'text','list="teamOptions" maxlength="65" placeholder="Например, ИТ-служба"')}<datalist id="teamOptions">${units(s).map(x=>'<option>'+e(x)+'</option>').join('')}</datalist>${field('Лимит в неделю, мин','cap',p.cap,'number','required min="0" max="10080"')}${field('Навыки через запятую','skills',p.skills.join(', '),'text','placeholder="Техника, Связь, Заявки"')}<p>Укажите доступное время после уроков и обязательных дел. Изменение лимита влияет на все недели.</p><footer>${id?btn('deletePerson','Удалить','trash-2','danger plain',id):''}${submit('Сохранить')}</footer></form>`)
}
const skills=()=>[...new Set(s.people.flatMap(p=>p.skills))]
function editTask(id){
  const t=task(id)||{event:event||weekTasks(s,w)[0]?.event,minutes:30,date:w===monday()?day():w,time:s.due,style:s.style}
  popup(id?'Изменить поручение':'Новое поручение',`<form id="task" data-id="${id}">
  ${field('Что сделать','title',t.title)}<div class="pair">${field('Мероприятие','event',t.event)}${field('Сколько минут займёт','minutes',t.minutes,'number','required min="1" max="10080"')}</div>
  ${select('Когда выполнять','timing',fixed(t)?'fixed':'flex',[['flex','В любое свободное окно до срока'],['fixed','В точное время']])}
  <div class="pair">${field('Дата','date',t.date,'date','required min="2000-01-01" max="2099-12-31"')}
  <div class="line"><div class="grow" id="fixedStart">${field('Начало','startAt','','time','')}</div><label class="grow"><span id="timeLabel">К какому времени</span><input type="time" name="time" value="${e(t.time)}" required></label></div></div>
  <small id="timingHint"></small>
  <div class="pair">${field('Навык','skill',t.skill,'text','list="skills" placeholder="Любой"')}<datalist id="skills">${skills().map(x=>'<option>'+e(x)+'</option>').join('')}</datalist>${select('Исполнитель','owner',t.owner,[['','Пока не выбран'],...s.people.map(p=>[p.id,p.name])])}</div><div id="fit"></div>
  ${area('Как проверить результат','outcome',t.outcome)}${select('Стиль','style',t.style,styles.map(([v],i)=>[i,v]))}
  <div class="pair">${area('Можно решить самостоятельно','allow',t.allow)}${area('Когда нужно согласование','ask',t.ask)}</div>
  <div id="check">${field('Когда показать промежуточный результат','check',t.check,'text','')}</div>
  ${field('Доступные ресурсы и помощь','resource',t.resource,'text','')}${field('Какой спорный случай обсудить','situation',t.situation,'text','placeholder="Можно добавить позже"')}
  <details class="talkLog" ${t.support?'open':''}><summary>Поддержка исполнителя</summary>
  <small>Договоритесь о помощи именно в этой задаче. Право принимать решение остаётся прежним.</small>
  ${select('Как помочь','support',t.support,support)}
  <div id="supportNote"><p></p>${field('Как и когда связаться','contact',t.contact,'text','maxlength="200" placeholder="В среду на пробном запуске в 15:00"')}<small>Если нужен второй педагог, добавьте его время в план отдельным поручением.</small></div></details>
  ${id?'<p>После изменения условий вернём поручение в черновики. Прежнюю договорённость нужно подтвердить заново.</p>':''}
  <footer>${id?btn('delete','Удалить','trash-2','danger plain',id):''}${submit('Сохранить черновик')}</footer></form>`,true)
  fit()
}
function fit(source){
  const f=$('#task'),fields=f.elements
  if(source?.name==='owner'){fields.support.value='';fields.contact.value=''}
  $('#supportNote').hidden=!fields.support.value
  $('#supportNote p').textContent=support.find(([k])=>k===fields.support.value)[2]
  const precise=fields.timing.value==='fixed'
  const duration=Number(fields.minutes.value)
  $('#fixedStart').hidden=!precise
  fields.startAt.required=precise
  fields.time.readOnly=precise
  $('#timeLabel').textContent=precise?'Окончание':'К какому времени'
  if(precise){
    if(source?.name==='timing'||!source){
      const begin=fields.time.value?toMin(fields.time.value)-duration:-1
      fields.startAt.value=begin>=0?clock(begin):'08:00'
    }
    const end=fields.startAt.value?toMin(fields.startAt.value)+duration:1440
    fields.time.value=end<1440?clock(end):''
    fields.startAt.setCustomValidity(end>=1440?'Укажите время в пределах одного дня.':'')
  }else fields.startAt.setCustomValidity('')
  const d=Object.fromEntries(new FormData(f))
  $('#timingHint').textContent=precise?'Укажите начало. Окончание рассчитывается по длительности.':'Найдём одно свободное окно с начала недели до срока с учётом текущего времени.'
  $('#check').hidden=d.style!=='1'
  fields.check.required=d.style==='1'
  $('#fit').innerHTML=''
  if(!d.date||!fields.date.validity.valid||!d.time||!duration||!fields.minutes.validity.valid)return
  const p=currentPerson(d.owner,monday(d.date))
  if(!p)return
  const n=minutes(weekTasks(s,monday(d.date)).filter(t=>t.id!==f.dataset.id),p.id)+duration
  const trial={...d,id:f.dataset.id||'preview',minutes:duration,status:'draft'}
  const choices=precise&&candidate(p,trial)?.reason?alternatives(p,trial,weekTasks(s,monday(d.date)),today()):[]
  $('#fit').innerHTML=`<div class="line">${n} / ${p.cap} мин ${label(p,n)} ${matches(p,d)?'':'<em>Проверьте навык</em>'}</div>`+
    hint(p,trial)+(choices.length?'<div class="line tools"><small>Свободно в этот день</small>'+choices.map(slot=>btn('pickTime',span(slot),'','selected',clock(slot.start))).join('')+'</div>':'')
}
function balance(reserve=s.reserve){
  const best=suggest(s,w,reserve,today())
  const rows=weekTasks(s,w)
  popup('Как снять перегрузку',`<div class="switch">${[s.reserve||10,0].map(n=>btn('balance',n?'Оставить запас':'Меньше передач','',reserve===n?'selected':'plain',n)).join('')}</div>
  <p>${reserve?'Пытаемся оставить каждому хотя бы '+reserve+' мин на непредвиденные изменения. Это ориентир для обсуждения.':'Сначала устраняем перегрузку, затем сокращаем число передач.'} Переносим только черновики между коллегами с подходящим навыком.</p>
  ${best.moves.map(({t,p,slot})=>`<div class="move"><strong>${e(t.title)} · ${t.minutes} мин</strong><p>${e(name(person(t.owner)))} → ${e(p.name)} · ${describeSlot(slot)}</p><small>${e(t.skill?'Навык · '+t.skill:'Специальный навык не требуется')}</small></div>`).join('')}
  ${colleagues().filter(p=>s.people.length<12||minutes(rows,p.id)!==best.load[p.id]||best.load[p.id]>p.cap).map(p=>`<div class="compare line">${avatar(p)}<div class="grow"><div class="spread"><strong>${e(p.name)}</strong><b>${minutes(rows,p.id)} → ${best.load[p.id]} / ${p.cap} мин</b></div>${meter(p,best.load[p.id])}</div></div>`).join('')}
  ${best.blocked?'<div class="warn">Остались конфликты расписания · '+best.blocked+'. Измените сроки в карточках.</div>':''}
  ${best.cost[0]?'<div class="warn">Остаётся превышение на '+best.cost[0]+' мин. Обсудите перенос срока или разделите работу.</div>':''}
  ${best.limited?'<p>Показан лучший из 30 000 рассмотренных вариантов.</p>':''}
  <footer>${best.moves.length?btn('apply','Применить к плану','check','primary',reserve):btn('tab','Проверить навыки','users','','team')}</footer>`,true)
}
function message(t){
  const p=person(t.owner)
  const opening=t.style===0&&['draft','offer'].includes(t.status)
  const load=minutes(weekTasks(s,monday(t.date)),p.id),cap=capacity(p,monday(t.date))
  return [name(p).split(' ')[0]+', '+(t.style===0&&['draft','offer'].includes(t.status)?'предлагаю взять поручение':'поручение')+' «'+t.title+'».',
    t.event+' · '+(fixed(t)?fmt(t.date)+' с '+clock(exact(t).start)+' до '+t.time:'сдать до '+fmt(t.date)+' к '+t.time)+' · около '+t.minutes+' мин.',
    t.outcome,'Самостоятельно — '+t.allow,'Согласование ('+s.lead+') — '+t.ask,
    s.backup&&'Если нет ответа — '+s.backup,t.resource&&'Ресурсы — '+t.resource,styles[t.style][3],t.style===1&&t.check,supportText(t),
    opening&&t.skill&&matches(p,t)&&'Предлагаю вам эту задачу с учётом навыка «'+t.skill+'».',
    opening&&'С этим поручением на неделю выходит '+load+' мин при лимите '+cap+'. Если ваша оценка другая, предложите её или другой срок.',
    s.private?'Если не хватает времени или нужна помощь, напишите мне лично.':'Если требуется помощь, сообщите об этом до срока.'].filter(Boolean).join('\n')
}
function card(id){
  const t=task(id),p=currentPerson(t.owner,monday(t.date)),n=minutes(weekTasks(s,monday(t.date)),t.owner)
  const checkpoint=t.style===1&&!t.checked
  const actions={
    draft:btn('advance',t.style===0?'Отметить как предложенное':'Назначить','send','primary',id),
    offer:btn('advance','Согласие получено','check','primary',id)+btn('revise','Изменить условия','pencil','',id)+btn('decline','Снять предложение','user-minus','plain',id),
    active:checkpoint?btn('checked','Промежуточная проверка пройдена','check','primary',id):btn('advance','Принять результат','check','primary',id),
    help:btn('advance','Помощь оказана','check','primary',id),
    ready:checkpoint?btn('checked','Промежуточная проверка пройдена','check','primary',id):btn('advance','Принять результат','check','primary',id)+btn('return','Вернуть на доработку','rotate-ccw','plain',id),
    done:btn('advance','Вернуть в работу','rotate-ccw','',id)
  }
  popup(t.title,`<div class="spread"><span class="pill ${t.status}">${statuses[t.status]}</span><small>${e(t.event)} · ${fmt(t.date)} · ${fixed(t)?span(exact(t)):'до '+e(t.time)} · ${t.minutes} мин</small>${btn('task','Изменить','pencil','plain',id)}</div>
  <div class="person line">${avatar(p)}<div class="grow"><strong>${e(name(p))}</strong><small>${e(t.skill||'Любой навык')} ${p&&!matches(p,t)?'· навык не указан в профиле':''}</small></div>${p?label(p,n):''}${t.status!=='done'?btn('choose','Сравнить','users','',id):''}</div>
  ${p?hint(p,t,true):''}
  ${t.response?'<div class="ok line">'+ico('send')+e(t.response)+'</div>':''}
  ${t.issue?'<div class="warn">Нужна помощь · '+e(t.issue)+'</div>':''}
  <div class="details">${[['Результат',t.outcome],['Самостоятельно',t.allow],['Согласовать',t.ask],['К кому обратиться',s.lead],['Если нет ответа',s.backup],['Ресурсы',t.resource],['Поддержка',supportText(t)],['Проверка',t.style===1?t.check:t.style===2?'Только результат':'По договорённости']].filter(([,v])=>v).map(([l,v])=>'<div><small>'+l+'</small>'+e(v)+'</div>').join('')}</div>
  <div class="move"><strong>${styles[t.style][0]} стиль</strong><p>${styles[t.style][2]}</p>
  <div class="line tools">${p?btn('copy','Скопировать для чата','copy','',id):'Сначала выберите исполнителя.'}${s.telegram&&p&&['draft','active','offer'].includes(t.status)?btn('handoff','Telegram','send','',id):''}</div></div>
  ${t.review?'<p><b>После сверки</b> · '+e(t.review)+'</p>':''}
  <div class="line tools">${p?btn('review','Сверить полномочия','messages-square','plain',id):''}${t.status==='help'?btn('help','Подготовить ответ','life-buoy','selected',id):''}${t.status==='active'?btn('help','Нужна помощь','life-buoy','plain',id):''}</div>
  ${['active','ready'].includes(t.status)&&!checkpoint?field('Фактическое время, мин · по желанию','actual',t.actual,'number','min="1" max="10080" placeholder="Оценка по плану · '+t.minutes+' мин"'):''}
  ${t.status==='done'&&t.actual!=null?'<div class="ok">План · '+t.minutes+' мин &nbsp; Факт · '+t.actual+' мин</div>':''}
  <footer>${p?actions[t.status]:btn('choose','Подобрать коллегу','users','primary',id)}</footer>`,true)
}
function choose(id){
  const t=task(id),rows=weekTasks(s,monday(t.date)).filter(x=>x.id!==id)
  const ranked=colleagues().map(p=>{
    const n=minutes(rows,p.id)+t.minutes
    const slot=candidate(p,{...t,status:'draft'})
    const reason=participation(s,p,t)||slot.reason||(s.strict&&n>p.cap?'Недостаточно минут':s.strict&&!matches(p,t)?'Нет нужного навыка':'')
    const answer=reply(s,p,t)
    return {p,n,slot,reason,answer,rank:1000*Number(!!reason)+100*Number(n>p.cap)+20*Number(!matches(p,t))+8*Number(p.cap-n<s.reserve)-preference(s,p,t)+n/Math.max(1,p.cap)}
  }).sort((a,b)=>a.rank-b.rank)
  const many=ranked.length>8
  popup('Кому поручить',`<p>${e(t.title)} · ${t.minutes} мин. ${fixed(t)?fmt(t.date)+' · '+span(exact(t)):'Срок до '+fmt(t.date)+' к '+t.time}.</p>
    ${many?`<div class="pair">${field('Поиск','findPerson','','search','placeholder="Имя или команда"')}${select('Показывать','scope','fit',[['fit','Подходящие'],['yes','Есть отклик'],['all','Весь коллектив']])}</div>`:''}
    <div id="ranking"></div><small>Смена исполнителя вернёт поручение в черновики. Обсудите передачу с коллегой.</small>${btn('card','К поручению','arrow-left','plain',id)}`,many)
  const show=()=>{
    const scope=$('[name=scope]')?.value||'all',q=$('[name=findPerson]')?.value.toLowerCase()||''
    const list=ranked.filter(({p,n,answer,reason})=>(scope==='all'||(scope==='yes'?answer==='yes':!reason&&n<=p.cap&&matches(p,t)))&&[p.name,p.unit,...p.skills].join(' ').toLowerCase().includes(q))
    $('#ranking').innerHTML=(many?'<small>Кандидаты · '+list.length+' из '+ranked.length+'</small>':'')+list.map(({p,n,slot,reason,answer})=>`<div class="compare line">${avatar(p)}<div class="grow"><strong>${e(p.name)} · ${n} / ${p.cap}</strong><small>${matches(p,t)?'Навык подходит':'Уточните навык'} · ${e(p.unit||p.role)}${answer==='yes'?' · Есть отклик':''}</small>${label(p,n)}
    <small>${reason?'<em>'+e(reason)+'</em>':(fixed(t)?'Свободно · ':'Окно · ')+describeSlot(slot)}</small>${p.schedule?'':'<small>Уроки не указаны</small>'}</div>
    ${reason?btn('calendar','График','calendar-days','plain',p.id):btn('assign',t.owner===p.id?'Текущий':'Выбрать','','',id+'|'+p.id)}</div>`).join('')+(list.length?'':'<p>Совпадений нет. Выберите весь коллектив, чтобы увидеть причины.</p>')
    icons()
  }
  if(many)for(const input of modal.querySelectorAll('select,input'))input.oninput=show
  show()
}
let reportState={audience:'team',event:'',theme:[11,0].includes(new Date().getMonth())?'winter':'sunrise',open:false,agreed:false,note:''},reportPages=[],reportText='',drawing=0
function summary(){
  if(!events().includes(reportState.event))reportState.event=''
  if(!['team','lead'].includes(reportState.audience)&&!schoolWeek().some(t=>t.owner===reportState.audience)&&!units(s).includes(reportState.audience.slice(5)))reportState.audience='team'
  const x=reportState
  return `<div class="heading"><div>${weeknav()}<h1>Сводка недели</h1></div><div class="line actions">${btn('copySummary','Текст для чата','copy')}${btn('print','Печать / PDF','printer')}${btn('png','Скачать PNG','download','primary')}</div></div>
  <div class="edition"><form id="report"><section><h2>Содержание</h2>
  ${select('Для кого','audience',x.audience,[['team','Общая сводка'],['lead','Для руководителя'],...units(s).map(n=>['unit:'+n,'Команда · '+n]),...s.people.filter(p=>schoolWeek().some(t=>t.owner===p.id)).sort((a,b)=>a.name.localeCompare(b.name,'ru')).map(p=>[p.id,p.name])])}
  <div id="notice"></div>
  ${select('Мероприятие','event',x.event,[['','Все мероприятия'],...events().map(k=>[k,k])])}
  ${tick('agreed',x.agreed,'Только согласованные','Без черновиков и предложений до ответа.')}
  ${tick('open',x.open,'Скрыть выполненные','Оставить только предстоящую работу.')}
  ${area('Обращение к коллегам','note',x.note,'maxlength="220" placeholder="Например, в четверг сверяем финальную версию в 15:00."')}
  <h3>Оформление</h3><div class="themes">${[['winter','Новый год'],['sunrise','Осень'],['evening','Вечер'],['plain','Бумага']].map(([v,n])=>`<label><input type="radio" name="theme" value="${v}" ${x.theme===v?'checked':''}><i class="${v}"></i>${n}</label>`).join('')}</div>
  </section></form><div class="proof"><div class="spread"><b>Предпросмотр</b><small id="pageCount"></small></div><div id="posters"></div></div></div>`
}
async function previewReport(){
  const id=++drawing
  const x=capture($('#report'))
  reportState=x
  const r=prepare(s,schoolWeek(),x,statuses,fmt,period(w))
  $('#notice').textContent=(x.audience==='team'||x.audience.startsWith('unit:'))?(s.private?'Без имён и личных комментариев.':'Имена видны. Личные комментарии скрыты.'):(x.audience==='lead'?'Включены имена, оценки времени и результаты.':'Личная версия с ресурсами и границами решений.')
  $('#pageCount').textContent='Подготовка…'
  reportPages=[];reportText=''
  try{
    const pages=r.count?await drawReport(r,x.theme):[]
    if(id!==drawing||!$('#posters'))return
    reportPages=pages;reportText=r.text
    $('#pageCount').textContent='Страниц · '+pages.length
    $('#posters').replaceChildren(...pages)
    if(!pages.length)$('#posters').innerHTML='<section class="empty">В этой подборке нет поручений. Измените неделю или фильтры.</section>'
    if(pages.length>1)pages.forEach((c,i)=>c.insertAdjacentHTML('afterend',btn('png','Скачать страницу '+(i+1),'download','',i)))
    icons()
  }catch(err){toast('Не удалось подготовить изображение. Обновите страницу.')}
}
function downloadPage(i){
  const a=document.createElement('a')
  a.download='Баланс-'+w+'-'+(i+1)+'.png'
  reportPages[i].toBlob(blob=>{
    a.href=URL.createObjectURL(blob);a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
}
function library(){
  popup('Мероприятие на неделю',`<p>${period(w)} · выберите основу. Перед добавлением можно убрать лишние поручения и изменить сроки.</p>
  ${packs.map(([title,icon,items],i)=>`<button class="pack" data-action="pack" data-value="${i}">${ico(icon)}<span><strong>${title}</strong><small>${items.length} поручения · ${items.reduce((n,a)=>n+a[1],0)} мин</small></span>${ico('chevron-right')}</button>`).join('')}
  <h3>Олимпиады с распределением постов</h3>
  ${tracks.slice(0,2).map(([key,name,,,icon])=>`<button class="pack" data-action="competition" data-value="${key}">${ico(icon)}<span><strong>${name}</strong><small>${key==='code'?'24 поручения · 4 кабинета':'22 поручения · 2 смены'} · тур в четверг</small></span>${ico('chevron-right')}</button>`).join('')}
  ${btn('demos','Попробовать с учебной командой','play','plain')}
  ${events().length?`<form id="repeat"><h3>Повторить своё мероприятие</h3>${select('Из этой недели','event',event,events().map(k=>[k,k]))}${field('Любая дата целевой недели','week',day(w,7),'date')}
  <div id="previousLesson"></div>
  ${schoolWeek().some(t=>t.status==='done'&&t.actual!=null)?tick('estimate',true,'Учесть фактическое время','Для поручений с отметкой заменим прежнюю оценку.'):''}
  ${tick('retain',false,'Оставить исполнителей','Начать в статусе черновика без прежних ответов.')}<footer>${submit('Проверить копию','copy')}</footer></form>`:''}`)
  const source=$('#repeat select')
  if(source){
    const refresh=()=>{
      const rule=s.recaps?.find(x=>x.week===w&&x.event===source.value)?.lesson
      $('#previousLesson').innerHTML=rule?'<div class="ok"><b>Из прошлого разбора</b><br>'+e(rule)+'</div>':''
    }
    source.onchange=refresh;refresh()
  }
}
function confirmDrafts(items){
  drafts=items
  popup('Проверьте черновики',`<form id="drafts">${field('Мероприятие','event',items[0].event)}
  <p>Проверьте сроки и трудоёмкость. Полномочия и ресурсы можно изменить в карточке до передачи.</p>
  ${items.map((t,i)=>`<div class="draftItem"><label><input type="checkbox" name="${i}" checked> ${e(t.title)}</label><small>${e(t.outcome)} · ${e(t.skill)}${fixed(t)?' · '+span(exact(t)):''}</small>
  <div class="pair">${field('Срок','date'+i,t.date,'date')}${field('Минут','min'+i,t.minutes,'number','required min="1" max="10080"')}</div></div>`).join('')}
  <footer>${submit('Добавить в план')}</footer></form>`,true)
}
function restriction(t){
  const week=monday(t.date),p=currentPerson(t.owner,week)
  if(!p)return 'Сначала выберите коллегу.'
  if(['draft','offer'].includes(t.status)&&participation(s,p,t))return participation(s,p,t)
  if(!p.cap)return 'На эту неделю указано 0 минут. Проверьте доступность коллеги.'
  const issue=candidate(p,t)?.reason
  if(issue)return issue+'. Измените срок, график или исполнителя.'
  if(s.strict&&(minutes(weekTasks(s,week),p.id)>p.cap||!matches(p,t)))return 'По правилам школы передача запрещена. Проверьте навык и лимит.'
  return ''
}
const tg=(op,payload={})=>post('telegram',{op,rev,...payload})
async function syncContacts(){
  if(!s?.telegram){contacts={};return}
  const res=await tg('contacts')
  contacts=res.contacts;syncWarning=res.error
}
async function link(id){
  await syncContacts()
  const contact=contacts[id],p=person(id)
  popup('Telegram · '+p.name,`${syncWarning?'<p class="warn">'+e(syncWarning)+'</p>':''}
  ${contact?`<div class="move"><strong>${e(contact.account)}</strong><p>Telegram ID ${contact.chat}</p>${contact.trusted?'Аккаунт подтверждён.':'Сверьте аккаунт с коллегой перед подтверждением.'}</div>
  <footer>${btn('unlink','Отключить','unlink','plain',id)}${contact.trusted?'':btn('confirm','Подтвердить аккаунт','check','primary',id)}</footer>`:
  `<p>Передайте приглашение только этому человеку. После запуска бота проверьте аккаунт в этом окне.</p>
  <footer>${btn('link','Проверить ответ','refresh-cw','',id)}${btn('invite','Создать QR-код','qr-code','primary',id)}</footer>`}`)
}
let invitation
async function invite(id){
  const {url,qr}=await tg('invite',{person:id})
  invitation=url
  popup('Приглашение для '+person(id).name,`<p>Ссылка действует 15 минут. Наведите камеру на QR-код, откройте Telegram и нажмите «Запустить».</p><canvas class="qr" width="${qr.length*7}" height="${qr.length*7}"></canvas><small>Не показывайте код на общем экране. Нажмите «Проверить ответ» после запуска бота.</small><footer>${btn('copyLink','Скопировать ссылку','copy')}${btn('link','Проверить ответ','refresh-cw','primary',id)}</footer>`)
  const ctx=$('.qr').getContext('2d')
  ctx.fillStyle='#113d38'
  qr.forEach((row,y)=>row.forEach((b,x)=>{if(b)ctx.fillRect(x*7,y*7,7,7)}))
}
let pending
async function telegramPreview(t){
  const error=restriction(t)
  if(error)return toast(error)
  await syncContacts()
  const c=contacts[t.owner]
  if(!c?.trusted)return link(t.owner)
  pending={task:t.id,recipient:c.chat,message:message(t)}
  popup('Передача в Telegram',`<strong>${e(name(person(t.owner)))} · ${e(c.account)}</strong>
    <div class="move letter">${e(pending.message)}</div>
    <p>Сразу после отправки поручение получит статус «${statuses[t.style===0&&t.status!=='active'?'offer':'active']}». Отозвать сообщение через отмену нельзя.</p>
    <footer>${btn('card','Назад','arrow-left','plain',t.id)}${btn('deliver','Отправить в Telegram','send','primary',t.id)}</footer>`)
}
async function deliver(id){
  if(pending?.task!==id)return
  if(restriction(task(id)))return toast(restriction(task(id)))
  locked=true
  try{
    const result=await tg('send',pending)
    s={...defaults,...result.state};rev=result.rev;pending=null;undo=null
    close();render();toast('Поручение отправлено')
  }finally{locked=false}
}
async function poll(){
  if(!s?.telegram||lastPoll||locked||modal.open||document.hidden||editing||!['plan','team','projects'].includes(tab))return
  lastPoll=true
  try{
    const old=JSON.stringify(contacts)
    await syncContacts()
    const r=await (await fetch('/workspace')).json()
    if(locked||modal.open||editing||!['plan','team'].includes(tab))return
    if(r.rev>rev){
      s=r.state?{...defaults,...r.state}:null;rev=r.rev;undo=null
      render();toast('Обновили план по новым данным')
    }else if(tab==='team'&&old!==JSON.stringify(contacts))render()
  }catch{}finally{lastPoll=false}
}
setInterval(poll,6000)
function ai(){
  popup('План с ИИ',`<form id="ai">${field('Мероприятие','event',event)}${field('Общий срок черновиков','date',day(w,4),'date')}${area('Опишите событие и ограничения','brief','','required maxlength="1800" placeholder="В пятницу шесть команд покажут проекты в кабинете информатики. Нужны программа, проверка техники и рассылка."')}<p>В ${s.provider==='codex'?'Codex через ChatGPT':'платный OpenAI API'} уйдут описание, навыки и стиль работы. Не указывайте личные данные. Проверьте сроки и оценки перед назначением.</p><footer>${submit('Подготовить черновики','sparkles')}</footer></form>`)
}
let drafts
async function generate(f,d){
  const button=f.querySelector('button[type=submit]')
  button.disabled=true;button.textContent='Готовлю план…'
  try{
    const data=await post('draft',{brief:d.brief,skills:skills(),style:styles[s.style][0],provider:s.provider})
    if(!modal.open||!f.isConnected)return
    drafts=data.tasks.map(t=>({...t,event:d.event,date:d.date,id:uid(),owner:'',style:s.style,status:'draft',time:s.due,check:'За день до срока покажите промежуточный результат.'}))
    confirmDrafts(drafts)
  }catch(err){if(f.isConnected){toast(err.message);button.disabled=false;button.textContent='Повторить'}}
}

function update(id,fields,msg){
  const next=clone(s)
  const target=next.tasks.find(t=>t.id===id)
  if(fields.status==='draft')Object.assign(target,{response:'',beforeHelp:''})
  Object.assign(target,fields)
  save(next,msg)
}
function capture(f){
  const d=Object.fromEntries(new FormData(f))
  for(const k in d) d[k]=d[k].trim()
  return d
}
document.addEventListener('submit',ev=>{
  ev.preventDefault()
  const f=ev.target,id=f.dataset.id,d=capture(f),next=clone(s)
  for(const input of f.querySelectorAll('[required]'))if(!input.value.trim()){input.focus();return toast('Заполните обязательные поля')}
  switch(f.id){
    case 'setup':return nextSetup()
    case 'settings':return applySettings(d).catch(err=>toast(err.message))
    case 'report':return
    case 'availability':{
      const p=next.people.find(p=>p.id===id)
      p.limits??={}
      if(d.limit==='')delete p.limits[w]
      else p.limits[w]=+d.limit
      p.away=[...(p.away||[]).filter(date=>monday(date)!==w),...Object.keys(d).filter(k=>k!=='limit')]
      return save(next,'Доступность обновлена')
    }
    case 'repeat':{
      if(monday(d.week)===w)return toast('Выберите другую неделю.')
      const copies=repeat(schoolWeek().filter(t=>t.event===d.event).map(t=>d.estimate?{...t,minutes:effort(t)}:t),monday(d.week))
      if(!d.retain)copies.forEach(t=>t.owner='')
      return confirmDrafts(copies)
    }
    case 'person':{
      const p={...person(id),...d,id:id||uid(),cap:+d.cap,skills:[...new Set(d.skills.split(',').map(x=>x.trim()).filter(Boolean))]}
      if(id)next.people[next.people.findIndex(x=>x.id===id)]=p
      else next.people.push(p)
      return save(next)
    }
    case 'task':{
      if(d.timing==='fixed'&&(!d.time||toMin(d.time)<+d.minutes))return toast('Укажите интервал в пределах дня.')
      if(d.resource&&task(id)&&d.resource===task(id).resource&&fixed(task(id))&&(d.time!==task(id).time||+d.minutes!==task(id).minutes||d.date!==task(id).date||d.timing!=='fixed')){
        if(!confirm('Время изменилось. Проверьте, доступны ли ресурсы в новый срок. Сохранить с прежним описанием ресурсов?'))return f.elements.resource.focus()
      }
      if(!d.support){delete d.support;delete d.contact}
      delete d.startAt
      const t={...d,zone:task(id)?.zone||'',id:id||uid(),minutes:+d.minutes,style:+d.style,status:'draft'}
      if(t.owner&&participation(s,person(t.owner),t))return toast(participation(s,person(t.owner),t))
      const conflict=t.owner&&candidate(person(t.owner),t)?.reason
      if(conflict&&!confirm(conflict+'. Сохранить черновик с конфликтом? До устранения конфликта передача будет недоступна.'))return
      if(id)next.tasks[next.tasks.findIndex(x=>x.id===id)]=t
      else next.tasks.push(t)
      return save(next,'Черновик сохранён',()=>{w=monday(t.date);reset()},true,id)
    }
    case 'ai':return generate(f,d)
    case 'drafts':{
      const selected=drafts.flatMap((t,i)=>d[i]?[{...t,event:d.event,date:d['date'+i],minutes:+d['min'+i]}]:[])
      if(!selected.length)return toast('Выберите хотя бы одно поручение')
      if(selected.some(t=>fixed(t)&&exact(t).start<0))return toast('Для точного времени длительность должна помещаться в один день.')
      if(selected.some(t=>s.tasks.some(x=>x.event===t.event&&x.date===t.date&&x.title===t.title))&&!confirm('Похожие поручения на эти даты уже есть. Добавить ещё раз?'))return
      next.tasks.push(...selected)
      return save(next,'Черновики добавлены',()=>{w=monday(selected[0].date);selectedProject=d.event;reset()})
    }
  }
})
async function copy(text){
  try{await navigator.clipboard.writeText(text);toast('Скопировано. Отправьте сообщение в привычном чате.')}
  catch{popup('Текст сообщения',area('Скопируйте текст','copy',text,'readonly class="summary"'));$('dialog textarea').select()}
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-action]')
  if(!b||locked)return
  const {action:a,value:v}=b.dataset,t=s&&task(v)
  switch(a){
    case 'launch':if(location.hash==='#'+v)location.reload();else location.hash=v;return
    case 'exitDemo':location.hash='';return
    case 'restartDemo':location.reload();return
    case 'project':selectedProject=v;tab='projects';break
    case 'showGroup':unitFilter=v;staffQuery='';tab='team';break
    case 'batch':return ops().batch()
    case 'demos':return ops().demos()
    case 'survey':return ops().survey(v)
    case 'projectReport':reportState.agreed=false;reportState.open=false;reportState.event=v;reportState.audience='team';reportState.unit='';reportState.note='';tab='summary';break
    case 'eventTask':event=v;return editTask('')
    case 'copyInviteText':return copy(v)
    case 'competition':return confirmDrafts(competition(v,w,s.style))
    case 'pickTime':$('#task').elements.startAt.value=v;return fit($('#task').elements.startAt)
    case 'importExcel':return openImport({s,w,token,modal,popup,save,toast,e,ico,icons,period})
    case 'exampleSchedules':{
      const next=clone(s)
      for(const {id,schedule} of missingExamples())next.people.find(p=>p.id===id).schedule=schedule
      return save(next,'Пример добавлен. Откройте расписание любого коллеги.')
    }
    case 'calendar':return calendar(v)
    case 'close':close();return
    case 'back':readWizard();step--;onboarding();return
    case 'tab':if(v==='team'){unitFilter='';staffQuery=''}tab=v;close();if(v==='team'&&s.telegram)poll();break
    case 'today':w=monday();reset();break
    case 'week':w=day(w,+v);reset();break
    case 'reset':reset();break
    case 'helpFilter':reset();filter='help';break
    case 'person':return editPerson(v)
    case 'task':return editTask(v)
    case 'card':return card(v)
    case 'choose':return choose(v)
    case 'distribute':{
      const items=distribute(s,w,today(),v)
      return popup(v?'Подбор · '+v:'Подбор на неделю','<p>Начинаем с редких навыков. Учитываем доступность и стараемся оставить запас '+s.reserve+' мин. Приоритет — '+priorities.find(x=>x[0]===s.priority)[1].toLowerCase()+'. Сначала сверьте график и согласие.</p>'+
        items.map(({t,p,used,slot,reason})=>`<div class="move"><strong>${e(t.title)} · ${t.minutes} мин</strong><small>${e(t.skill||'Любой навык')}</small>${p?e(p.name)+' · '+used+' из '+p.cap+' мин · '+describeSlot(slot)+(reply(s,p,t)==='yes'?' · Есть отклик':'')+(p.schedule?'':' · уроки не указаны'):e(reason)+'. Оставим без назначения.'}</div>`).join('')+
        '<footer>'+ (items.some(x=>x.p)?btn('place','Обновить черновики','check','primary',v):btn('tab','Проверить навыки','users','','team'))+'</footer>')
    }
    case 'place':{
      const next=clone(s)
      for(const {t,p} of distribute(next,w,today(),v))if(p)t.owner=p.id
      return save(next,'Составлен предварительный план',reset)
    }
    case 'assign':{
      const [id,owner]=v.split('|')
      const conflict=candidate(person(owner),{...task(id),status:'draft'})?.reason
      if(conflict)return toast(conflict)
      if(participation(s,person(owner),task(id)))return toast(participation(s,person(owner),task(id)))
      if(task(id).owner===owner)return card(id)
      if(task(id).status!=='draft'&&!confirm('Сменить исполнителя и вернуть поручение в черновики?'))return
      return update(id,{owner,status:'draft',checked:false,issue:''},'Выбран исполнитель')
    }
    case 'deletePerson':
      if(s.tasks.some(t=>t.owner===v))return toast('У коллеги есть поручения. Сначала передайте их.')
      if(confirm('Удалить профиль?'))return save({...s,people:s.people.filter(p=>p.id!==v)})
      return
    case 'delete':
      if(confirm('Удалить поручение?'))return save({...s,tasks:s.tasks.filter(t=>t.id!==v)})
      return
    case 'balance':return balance(v===''?s.reserve:+v)
    case 'apply':{
      const next=clone(s)
      for(const {t,p} of suggest(s,w,+v,today()).moves)next.tasks.find(x=>x.id===t.id).owner=p.id
      return save(next,'План обновлён. Обсудите новые условия с коллегами.')
    }
    case 'copy':return !finished(t)&&restriction(t)?toast(restriction(t)):copy(message(t))
    case 'copySummary':return reportPages.length?copy(reportText):toast('Нет готовых страниц.')
    case 'summary':reportState.event=event;tab='summary';break
    case 'print':if(reportPages.length)window.print();else toast('Нет готовых страниц.');return
    case 'png':
      if(!reportPages.length)return toast('Нет готовых страниц.')
      if(v===''&&reportPages.length>1)return toast('У каждой страницы есть кнопка скачивания. Для всех сразу выберите PDF.')
      return downloadPage(+v)
    case 'day':{
      chosenDay=v===chosenDay?'':v
      document.querySelectorAll('[data-action=day]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.value===chosenDay))
      $('#rows').innerHTML=taskRows();icons();return
    }
    case 'mode':mode=v;break
    case 'availability':return availability(v)
    case 'configure':return startWizard(true)
    case 'cancelSetup':editing=false;draftConfig=null;break
    case 'library':return library()
    case 'pack':return confirmDrafts(makePack(+v,packs[+v][0],w,s.style).map(t=>({...t,time:s.due})))
    case 'return':return update(v,{status:'active',response:''},'Возвращено в работу. Передайте замечания коллеге.')
    case 'copyLink':return copy(invitation)
    case 'handoff':case 'link':case 'invite':case 'unlink':case 'confirm':case 'deliver':{
      if(b.disabled)return
      b.disabled=true
      try{
        if(a==='link')return await link(v)
        if(a==='invite')return await invite(v)
        if(a==='handoff')return await telegramPreview(t)
        if(a==='deliver')return await deliver(v)
        if(a==='unlink'&&!confirm('Отключить Telegram этого коллеги?'))return
        await tg(a,{person:v,recipient:contacts[v]?.chat})
        await syncContacts();close();render();toast('Привязка обновлена')
      }catch(err){toast(err.message)}finally{b.disabled=false}
      return
    }
    case 'review':return talk().review(v)
    case 'study':return study()
    case 'rehearse':return talk().review(v,true)
    case 'help':return talk().help(v)
    case 'recap':return talk().recap(v)
    case 'checked':return update(v,{checked:true},'Проверка отмечена. Следующий шаг — приём результата.')
    case 'decline':return update(v,{declined:[...(t.declined||[]),t.owner],owner:'',status:'draft'},'Снято. При подборе на тех же условиях учтём отказ.')
    case 'revise':return editTask(v)
    case 'advance':{
      const status={draft:t.style===0?'offer':'active',offer:'active',help:t.beforeHelp||'active',active:'done',ready:'done',done:'active'}[t.status]
      const p=currentPerson(t.owner)
      if(['draft','offer'].includes(t.status)&&restriction(t))return toast(restriction(t))
      if(t.status==='draft'&&(minutes(weekTasks(s,w),p.id)>p.cap||!matches(p,t))&&!confirm('Превышен лимит или не подтверждён навык. Вы обсудили это с педагогом?'))return
      const actual=$('[name=actual]')
      if(actual&&!actual.reportValidity())return
      return update(v,{status,actual:actual?.value?+actual.value:null,issue:'',response:'',beforeHelp:''},statuses[status])
    }
    case 'undo':{
      const previous=undo
      if(previous)return save(previous.state,'Изменение отменено',()=>{w=previous.w;reset()},false)
      return
    }
    case 'restart':
      if(practice)return location.reload()
      if(confirm('Удалить все поручения, профили и привязки Telegram и начать настройку заново?')){
        draftConfig=null;step=0;editing=false;contacts={};return save(null,'План очищен',reset,false)
      }
      return
    case 'ai':return ai()
    case 'status':{
      const target=$('#connection')
      target.textContent='Проверяю вход…'
      try{target.textContent=(await post('status')).connected?'Вход через ChatGPT подтверждён.':'Выполните codex login и выберите Sign in with ChatGPT.'}
      catch(err){target.textContent=err.message}
      return
    }
  }
  if(s&&!practice)localStorage.setItem('week',w)
  render()
})
document.addEventListener('input',ev=>{
  const x=ev.target
  if(x.closest('#report')){if(x.name==='audience')document.querySelector('#report textarea').value='';return previewReport()}
  if(x.closest('#setup')){readWizard();if(x.name==='advanced')return onboarding();previewSetup();return}
  if(x.closest('#task'))return fit(x)
  if(x.id==='staffSearch'||x.name==='staffUnit'){
    staffQuery=$('#staffSearch').value;unitFilter=$('[name=staffUnit]').value
    return filterStaff()
  }
  if(!x.closest('.filters'))return
  if(x.type==='search')search=x.value
  if(x.name==='filter')filter=x.value
  if(x.name==='event')event=x.value
  $('#rows').innerHTML=taskRows();icons()
})
try{
  const r=practice?{rev:0,state:rehearsal(practice[0]),token:(await (await fetch('/workspace')).json()).token}:await (await fetch('/workspace')).json()
  ;({rev,token,api,state:s,bot:botAvailable}=r)
  if(s)s={...defaults,...s}
  if(practice){w=s.week;tab=practice[0]==='expo'?'plan':'projects'}
  else if(s?.week)w=localStorage.getItem('week')||s.week
  render()
  if(location.hash==='#study')study()
}catch(err){main.textContent='Не удалось открыть план. Перезапустите сервер и обновите страницу.';console.error(err)}
