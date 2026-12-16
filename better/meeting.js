// Meetings use the same team revision, assignments and authority as the board.
icons.meeting='M3 4h18v13H9l-5 4v-4H3z M7 10h.3 M12 10h.3 M17 10h.3'
nav.meeting='Планёрка'
let presenting=false, meetingStep='plan', meetingQuestion='', reserveMode=true, planKey='', excludedMoves=new Set(), stressPerson=0
const shortName=id=>nameOf(id).split(' ')[0]
const meetingSteps={plan:'Нагрузка',hours:'Графики',agenda:'Программа',voice:'Мнения',record:'Протокол'}
const currentQuestion=()=>D.decisions.find(d=>d.id===meetingQuestion)||D.decisions.find(d=>!d.outcome)||D.decisions[0]
function goMeeting(step,id){
 if(dlg.open)dlg.close()
 page='meeting';meetingStep=step
 if(id)meetingQuestion=id
 render()
 window.scrollTo(0,0)
}
function meetingPage(){
 return `${presenting?`<div class="head showBanner">${logo()}<div class="row">${demo?`<select id="persona" aria-label="Роль в демо">${options(personOptions(),myId())}</select>`:esc(D.title)}${button('present','Завершить показ','quiet')}</div></div>`:''}<div class="meetNav"><div class="meetTabs">${Object.entries(meetingSteps).map(([key,text],i)=>button('meetStep',`<i>${i+1}</i>${text}`,meetingStep===key?'picked':'',key)).join('')}</div>
 ${meetingStep==='hours'?button('editHours','Мой график','soft',myId()):meetingStep==='agenda'?'':meetingStep!=='voice'?`<div class="row">${button('prev','‹')}<b>${nice(week)} — ${nice(add(week,6))}</b>${button('next','›')}</div>`:leader()?button('decide','＋ Новый вопрос','soft'):''}</div>
 <div id="meeting">${({plan:planPanel,hours:hoursPage,agenda:agendaPanel,voice:voicePanel,record:minutesPanel})[meetingStep]()}</div>`
}
function meetingPlan(){
 const key=[D.v,week,reserveMode,myId()].join('/')
 if(planKey!==key){planKey=key;excludedMoves.clear()}
 const tasks=weekly(), staff=D.staff
 const rows=staff.map(p=>({p,before:0,after:0,skills:new Set(p.skills.toLowerCase().split(/[,;\n]/).map(s=>s.trim()).filter(Boolean))}))
 const byId=new Map(rows.map(r=>[r.p.id,r]))
 for(const t of tasks)if(t.who)byId.get(t.who).before+=t.min
 for(const row of rows)row.after=row.before
 // Keep agreed and in-progress work in place. For each move, first reduce
 // minutes over capacity, then preserve a buffer. Never reuse a recipient as a donor.
 const eligible=tasks.filter(t=>t.stage==='todo'&&['direct','pending','declined'].includes(t.agreement)&&t.skill.trim())
 const reservedWindows=new Map()
 const moves=[], recipients=new Set(), donors=new Set(), used=new Set()
 const loss=(n,c)=>Math.max(0,n-c)*100000+Math.max(0,100*n-(reserveMode?85:100)*c)
 function pick(unassigned){
  let best, score=0
  for(const t of eligible){
   if(used.has(t.id)||Boolean(t.who)===unassigned||recipients.has(t.who))continue
   const src=byId.get(t.who), skill=t.skill.trim().toLowerCase()
   const benefit=src?loss(src.after,src.p.capacity)-loss(src.after-t.min,src.p.capacity):t.min*100000
   if(!benefit)continue
   for(const dst of rows){
    const {id,capacity}=dst.p
    if(id===t.who||donors.has(id)||!dst.skills.has(skill)||dst.after+t.min>capacity)continue
    const timing=taskTime(dst.p,t,reservedWindows.get(id))
    if(timing.level!=='free')continue
    const gain=benefit+loss(dst.after,capacity)-loss(dst.after+t.min,capacity)
    if(gain>score||gain===score&&best&&(dst.after+t.min)/capacity<(best.dst.after+best.t.min)/best.dst.p.capacity){
     score=gain;best={t,src,dst,timing}
    }
   }
  }
  return best
 }
 for(let i=0;i<30;i++){
  const choice=pick(false)||pick(true)
  if(!choice)break
  const {t,src,dst,timing}=choice
  if(timing.slot)reservedWindows.set(dst.p.id,[...(reservedWindows.get(dst.p.id)||[]),timing.slot])
  used.add(t.id);recipients.add(dst.p.id)
  if(src){src.after-=t.min;donors.add(src.p.id)}
  dst.after+=t.min
  moves.push({t,to:dst.p,timing,active:!excludedMoves.has(t.id)})
 }
 const selected=moves.filter(m=>m.active)
 for(const r of rows)r.after=r.before
 for(const {t,to} of selected){
  if(t.who)byId.get(t.who).after-=t.min
  byId.get(to.id).after+=t.min
 }
 const deficit=k=>rows.reduce((total,r)=>total+Math.max(0,r[k]-r.p.capacity),0)
 const unassigned=sum(tasks.filter(t=>!t.who))-sum(selected.filter(m=>!m.t.who).map(m=>m.t))
 return {rows,moves,selected,unassigned,before:deficit('before'),after:deficit('after')}
}
function planPanel(){
 const {rows,moves,selected,unassigned,before,after}=meetingPlan()
 const spare=rows.reduce((s,r)=>s+Math.max(0,r.p.capacity-r.after),0)
 const loadRows=rows.map(({p,before,after})=>{
  const cap=p.capacity, max=Math.max(1,cap*1.3,before,after)
  const width=n=>(n/max*100).toFixed(2)+'%'
  const delta=after-before
  return `<div class="planLine"><div class="head">${who(p)}
  <div class="loadNum">${delta?`<span>${before} → </span>`:''}<b>${after}</b> / ${cap} мин</div></div>
  <div class="ruler" title="Линия обозначает лимит в ${cap} мин"><div style="width:${width(before)}"></div>
  <div style="width:${width(after)}" class="${after>cap?'hot':''}"></div><i style="left:${width(cap)}"></i></div>
  <small class="${after>cap?'danger':''}">${after>cap?'Сверх лимита на '+(after-cap)+' мин':after===cap?'Без запаса':'В запасе '+(cap-after)+' мин'}${delta?' · '+(delta>0?'+':'−')+Math.abs(delta)+' мин':''}</small></div>`
 }).join('')
 const stress=rows.find(r=>r.p.id===stressPerson)
 const extras=stress?Math.max(0,stress.after+20-stress.p.capacity):0
 return `<div class="planHero"><div><span class="eyebrow">Сверх лимита · мин</span><div class="heroNum">${before} <span>→</span> <b>${after}</b></div></div>
 <div><h2>${after?'Нужно освободить ещё '+after+' мин':before?'Перегрузку можно снять':unassigned?'Кому доверить работу?':'Все в пределах лимита'}</h2>
 <p>${selected.length?'Предложено изменений — '+selected.length+'. ':''}Свободно ${spare} мин. ${unassigned?'Без исполнителя — '+unassigned+' мин.':''}</p></div>
 ${button('meetStep','Сверить графики →','lime','hours')}</div>
 <div class="meetSplit"><section class="loadMap"><div class="head"><h2>Нагрузка по людям</h2><div class="keyDots"><span>Сейчас</span><span>По плану</span><span>Лимит</span></div></div>
 ${loadRows}
 <div class="stress"><label>Если работа затянется на 20 минут<select id="stressTest">${options([[0,'Проверить участника'],...personOptions()],stressPerson)}</select></label>
 ${stress?summary(extras?'После изменений не хватит '+extras+' мин. Обсудите резерв или перенос.':'Запаса хватит. Останется '+(stress.p.capacity-stress.after-20)+' мин.',extras?'amber':'green'):''}</div></section>
 <section class="suggestions"><h2>Что передать</h2><div class="planMode">${button('planMode','Снять перегрузку',reserveMode?'':'picked','limit')}${button('planMode','Запас 15%',reserveMode?'picked':'','reserve')}</div>
 <p class="note">${reserveMode?'Стараемся оставить каждому 15% времени на неожиданности.':'Ищем передачи, которые уменьшают превышение лимита.'} Учитываем навык, лимит и подтверждённые окна.</p>
 ${moves.map(({t,to,active,timing})=>`<label class="moveOption ${active?'enabled':''}"><input type="checkbox" data-transfer="${esc(t.id)}" ${active?'checked':''}><div><div class="head"><b>${esc(t.name)}</b><strong>${t.min} мин</strong></div>
 <div>${esc(t.who?nameOf(t.who):'Свободно')} → <b>${esc(to.name)}</b></div>
 <small>${esc(t.skill)} · ${nice(t.date)} · ${esc(levels[t.autonomy])}</small><small>${esc(timing.text)}</small>
 ${t.agreement==='pending'?'<small>Заменит прежнее предложение</small>':''}${!to.linked?'<small>Без аккаунта · договоритесь лично</small>':''}</div></label>`).join('')||empty('Подходящих передач нет. Проверьте навыки, сроки и доступное время команды.')}
 <small>Согласованные и начатые поручения остаются у исполнителей. Время работы согласуйте отдельно.</small>
 ${leader()&&selected.length?button('planCommit','Согласовать изменения · '+selected.length,'primary'):button('nav','К поручениям →','soft','tasks')}
 ${!leader()?'<small>Изменить общий план может руководитель.</small>':''}
 ${leader()&&undoState?button('undo','↶ Отменить последний шаг','quiet'):''}</section></div>`
}
function planCommit(){
 const {selected,after}=meetingPlan(), revision=D.v
 if(!selected.length||!leader())return
 const changes=new Map(selected.map(({t,to})=>[t.id,to.id]))
 const rows=selected.map(({t,to})=>`<div class="item"><b>${esc(t.name)} · ${t.min} мин</b><p>${esc(nameOf(t.who))} → ${esc(to.name)}</p><small>${!to.linked?'Договоритесь лично':to.id===myId()?'Беру на себя':'Ждём согласия исполнителя'}${t.agreement==='pending'?' · прежнее предложение будет отозвано':''}</small></div>`).join('')
 sheet('Согласовать изменения',rows+summary(after?'Сверх лимита останется '+after+' мин.':'По этому плану все укладываются в лимит.',after?'amber':'green')+'<p class="note">У коллег с аккаунтом появятся предложения в разделе «Мои дела». Они смогут принять их или предложить другие условия.</p>',async()=>{
  if(D.v!==revision)throw Error('План изменился. Откройте расчёт заново.')
  await commit(D.events,D.tasks.map(t=>changes.has(t.id)?{...t,who:changes.get(t.id),stage:'todo',block:''}:t),'Планёрка · перераспределение работы',selected.map(({t,to})=>t.name+' → '+to.name).join(' · ').slice(0,2900))
  meetingStep='record';window.scrollTo(0,0)
 },'Применить план')
}
function ballotResults(b){
 if(!b?.totals)return ''
 const split=b.totals.filter(Boolean).length
 return b.choices.map((choice,i)=>`<div class="opinion"><div class="head"><b>${esc(choice)}</b><strong>${b.totals[i]} · ${Math.round(b.totals[i]*100/b.count)}%</strong></div><div><i style="width:${100*b.totals[i]/b.count}%"></i></div></div>`).join('')+
 summary(split>1?'Мнения разделились. Какой риск видят сторонники менее популярного варианта?':'Ответившие единодушны. При каких условиях этот вариант подведёт команду?',split>1?'amber':'green')
}
function voicePanel(){
 const d=currentQuestion()
 if(!d)return `<section class="blankMeeting"><h2>Какое решение нужно принять?</h2><p>Сначала сформулируйте вопрос. Команда сможет выбрать варианты до обсуждения, а ответственный объяснит своё решение.</p>${leader()?button('decide','＋ Поставить вопрос','primary'):''}</section>`
 const b=d.ballot, active=b&&!b.revealed&&!d.outcome, canLead=leader()||[d.driver,d.approver].includes(myId())
 const linked=D.staff.filter(p=>p.linked).length
 let content=''
 if(!b&&!d.outcome)content=`<p>Предложите от двух до четырёх вариантов. Участники выберут по одному до обсуждения.</p>${canLead?button('startBallot','Задать варианты','primary',d.id):summary('Сбор может открыть ведущий, руководитель или принимающий решение.','neutral')}`
 if(active)content=`<div class="head"><b>${b.voted?'Ответ учтён':'Как бы вы поступили?'}</b>${pill('Ответов · '+b.count+' из '+linked,'purple')}</div>
 ${b.voted?`<div class="sealed">${icon('meeting')}<h2>Ваш выбор скрыт</h2><p>До публикации виден только счётчик ответов.</p></div>`:
 b.choices.map((c,i)=>button('castBallot',`<em>${i+1}</em><span>${esc(c)}</span>`,'voiceOption',i)).join('')}
 <p class="note">Один ответ от каждого желающего. В отчёте видны только общие итоги. В небольшой группе возможны догадки.</p>
 ${canLead&&b.count>=3?button('revealBallot','Завершить и показать итоги','primary',d.id):summary(b.count<3?'До публикации нужно ещё ответов — '+(3-b.count)+'.'+(linked<3?' Пригласите участников в разделе «Команда».':''):'Организатор может открыть итоги.','neutral')}`
 if(b?.revealed)content=`<div class="head"><h2>Мнения команды</h2>${pill('Ответов · '+b.count,'green')}</div>${ballotResults(b)}`
 if(d.outcome)content+=`<h3>Принятое решение</h3>${summary(d.outcome)}<p>${esc(d.reason)}</p>${d.inform?pill(d.read?'Получение подтверждено':'Ждём подтверждения · '+nameOf(d.inform),d.read?'green':'amber'):''}`
 return `<div class="questionSelect"><label>Вопросы команды<select id="meetQuestion">${options(D.decisions.map(x=>[x.id,(x.outcome?'✓ ':'')+x.name]),d.id)}</select></label></div>
 <div class="meetSplit"><section class="opinionBox"><div class="head">${pill(d.outcome?'Решено':active?'Сбор мнений':'Обсуждение','green')}<small>До ${labelDate(d.date)}</small></div><h2 class="qHeading">${esc(d.name)}</h2><p>${esc(d.options)}</p>
 ${content}</section>
 <section class="ownership"><h2>Право решения</h2><p class="note">Голоса помогают увидеть разногласия. За итог отвечает один человек.</p>
 ${Object.entries(roleNames).filter(([k])=>d[k]).map(([k,v])=>`<div class="roleLine"><small>${v}</small>${who(person(d[k]))}</div>`).join('')}
 <div class="row">${button('decisionCard','Обсуждение · '+d.comments.length,'soft',d.id)}
 ${!d.outcome&&myId()===d.approver?button('choose','Принять решение','primary',d.id):d.outcome&&myId()===d.inform&&!d.read?button('receipt','Получил решение','primary',d.id):''}</div></section></div>
 ${demo?`<div class="row demoRoles"><b>Сменить роль в демо</b>${D.staff.map(p=>button('meetRole',esc(shortName(p.id)),p.id===myId()?'primary':'',p.id)).join('')}</div>`:''}`
}
function startBallot(id){
 sheet('Независимый выбор',`<p>${esc(currentQuestion().name)}</p><p class="note">Сформулируйте варианты нейтрально. После запуска их нельзя менять. Для публикации нужны минимум три ответа.</p>`+
 [1,2,3,4].map(i=>field('variant'+i,'Вариант '+i+(i>2?' · необязательно':''),'','text','maxlength="160" '+(i<=2?'required':''))).join(''),
 v=>team('startBallot',id,{choices:Object.values(v).filter(Boolean)}),'Открыть сбор')
}
function chooseDecision(id){
 const d=D.decisions.find(x=>x.id===id), b=d.ballot
 const warning=b&&!b.revealed?summary('Сбор ещё идёт. Если принять решение сейчас, голоса останутся скрытыми и сбор прекратится.','amber'):''
 sheet('Итоговое решение',warning+ballotResults(b)+note('text','Что решили?','',true)+note('reason','Почему? Какие риски учли?','',true),v=>team('decision',id,v),'Опубликовать')
}
function meetingRecords(){
 const dates=weekly().slice().sort((a,b)=>a.date.localeCompare(b.date))
 const groups=[{title:'Поручения на неделю',items:dates.map(t=>({
  title:t.name, info:[labelDate(t.date),nameOf(t.who),t.min+' мин',t.stage==='help'?'Нужна помощь':flag(t)||stages[stage(t)]].join(' · '),
  note:[levels[t.autonomy],t.rule].filter(Boolean).join(' — '), action:'card',id:t.id
 }))},{title:'Все решения команды',items:D.decisions.map(d=>({
  title:d.name,info:'Решает '+nameOf(d.approver)+' · до '+labelDate(d.date)+(d.outcome&&d.inform?' · '+nameOf(d.inform)+(d.read?' подтвердил(а) получение':' — ждём подтверждения'):''),
  note:[d.outcome?'Итог — '+d.outcome+'. '+d.reason:'Обсуждение продолжается',d.ballot?.totals?d.ballot.choices.map((c,i)=>c+' — '+d.ballot.totals[i]).join(' / '):''].filter(Boolean).join('\n'),action:'meetVoice',id:d.id
 }))}]
 const agendas=D.events.filter(e=>e.agenda&&mon(e.date)===week).map(e=>{
  const a=e.agenda,times=agendaTimes(e,a.slots)
  return {title:e.name+' · версия '+a.version,info:labelDate(e.date)+' · '+nameOf(a.coordinator)+(a.liaison?' · '+nameOf(a.liaison)+(a.read?' — оповещение подтверждено':' — ждём оповещения'):'')+(a.pending?' · продление на рассмотрении':''),note:a.slots.map((s,i)=>times[i]+' · '+s.name).join('\n'),action:'agendaOpen',id:e.id}
 })
 if(agendas.length)groups.splice(1,0,{title:'Программы на неделю',items:agendas})
 const followUp=D.polls.filter(p=>p.action).map(p=>({title:p.name,note:p.action,info:'По итогам опроса'}))
 if(followUp.length)groups.push({title:'Договорённости команды',items:followUp})
 return groups
}
function minutesPanel(){
 const outstanding=weekly().filter(isPending).length
 return `<section class="minutes"><div class="head"><div><small>${esc(D.title)} · ${nice(week)} — ${labelDate(add(week,6))}</small><h2>Протокол планёрки</h2></div>
 <div class="row">${undoState&&leader()?button('undo','↶ Отменить изменения','quiet'):''}${button('print',icon('print')+' Печать')}${button('exportMinutes','Скачать .txt','soft')}</div></div>
 <div class="head recordHint"><b>${outstanding?'Ждут согласования · '+outstanding:'Нет открытых согласований по поручениям'}</b>${button('meetStep','К мнениям команды →','primary','voice')}</div>
 ${meetingRecords().map(group=>`<h3>${group.title}</h3>${group.items.map(r=>`<div class="actionRow"><div><b>${esc(r.title)}</b><small>${esc(r.info)}</small><p>${esc(r.note)}</p></div>${r.action?button(r.action,'Открыть','quiet',r.id):''}</div>`).join('')||empty('Нет записей.') }`).join('')}</section>`
}
function exportMinutes(){
 const text=['БАЛАНС · Протокол планёрки',D.title+' · '+labelDate(week)+' — '+labelDate(add(week,6)),
 'Сформирован '+new Date().toLocaleString('ru-RU'),
 ...meetingRecords().map(g=>'\n'+g.title.toUpperCase()+'\n'+(g.items.map(r=>[r.title,r.info,r.note].join('\n')).join('\n\n')||'Нет записей.'))].join('\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+text.replaceAll('\n','\r\n')],{type:'text/plain;charset=utf-8'}))
 a.download='Планёрка '+week+'.txt';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
async function meetRole(id){
 if(busy||!demo||+id===myId())return
 await api('switch',{id:+id})
 sessionStorage.setItem('meetingReturn',JSON.stringify({presenting,step:meetingStep,id:currentQuestion()?.id,week,event:chosenEvent()?.id}))
 location.reload()
}
Object.assign(teamActions,{
 meetStep:step=>goMeeting(step),meetVoice:id=>goMeeting('voice',id),meetRole,planCommit,exportMinutes,startBallot,
 planMode:id=>{reserveMode=id==='reserve';render()},
 castBallot:i=>{
  const d=currentQuestion()
  sheet('Подтвердить выбор',`<p>${esc(d.name)}</p>${summary(d.ballot.choices[i])}<p class="note">После отправки изменить ответ нельзя.</p>`,()=>team('castBallot',d.id,{choice:+i}),'Отправить мнение')
 },
 revealBallot:async id=>{
  if(confirm('Показать общие результаты? После этого новые ответы приниматься не будут.')){
   await team('revealBallot',id);render()
  }
 }
})
document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='meetQuestion')goMeeting('voice',el.value)
 if(el.id==='stressTest'){stressPerson=+el.value;render()}
 if(el.dataset.transfer){
  if(el.checked)excludedMoves.delete(el.dataset.transfer)
  else excludedMoves.add(el.dataset.transfer)
  render()
 }
})
// The draft stays local until explicitly published or submitted for an extension.
let agendaId='', agendaKey='', draftSlots=[]
const chosenEvent=()=>eventBy(agendaId)||D.events.find(e=>mon(e.date)===week)||D.events[0]
const agendaLength=(a,slots)=>slots.reduce((n,s)=>n+s.min,0)+a.gap*(slots.length-1)
function atMinute(e,n){
 if(!/^\d\d:\d\d$/.test(e.time))return '+'+n+' мин'
 const [h,m]=e.time.split(':').map(Number), minutes=h*60+m+n
 return String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')+(minutes>=1440?' (+1)':'')
}
function agendaTimes(e,slots){
 let offset=0
 return slots.map(s=>{
  const from=atMinute(e,offset)
  offset+=s.min
  const to=atMinute(e,offset)
  offset+=e.agenda.gap
  return from+'–'+to
 })
}
function agendaPanel(){
 const e=chosenEvent()
 if(!e)return `<section class="blankMeeting"><h2>Сначала добавьте мероприятие</h2><p>Здесь можно распределить время выступлений и договориться, кто меняет программу.</p>${leader()?button('event','Создать мероприятие','primary'):''}</section>`
 const a=e.agenda
 const header=`<div class="head agendaHead"><select aria-label="Мероприятие" id="agendaPicker">${options(D.events.map(x=>[x.id,x.name+' · '+labelDate(x.date)]),e.id)}</select>${leader()&&a&&!a.pending?button('agendaSetup','Настроить программу','soft',e.id):''}</div>`
 if(!a)return header+`<section class="blankMeeting"><h2>Кто может менять порядок выступлений?</h2><p>Руководитель назначает координатора, задаёт время и список выступлений. В пределах лимита координатор может сам публиковать изменения.</p>${leader()?button('agendaSetup','Составить программу','primary',e.id):''}</section>`
 const key=[e.id,a.version,!!a.pending,e.time,e.date].join('/')
 if(key!==agendaKey){agendaKey=key;draftSlots=structuredClone(a.pending?.slots||a.slots)}
 const slots=draftSlots, used=agendaLength(a,slots), left=a.limit-used, scale=Math.max(a.limit,used), changed=JSON.stringify(slots)!==JSON.stringify(a.slots)
 const times=agendaTimes(e,slots), original=agendaTimes(e,a.slots), editable=leader()||a.coordinator===myId()
 const extra=left<0, status=a.pending?'Ждёт решения':changed?'Черновик':'Опубликовано'
 const hue=['#96dfbc','#c7bbfe','#93d8ec','#fbd38d','#c0ef90','#f6b293']
 const stamp=`<div class="head"><span>${esc(atMinute(e,0))}</span><span>${used} из ${a.limit} мин</span><span>${esc(atMinute(e,used))}</span></div>`
 const rail=`<div class="timeRail">${slots.map((s,i)=>`<div style="width:${100*s.min/scale}%;background:${hue[s.id%6]};margin-left:${i?a.gap*100/scale:0}%" title="${esc(s.name)} · ${s.min} мин">${s.min/scale>.05?'№'+(s.id+1):''}</div>`).join('')}<i style="left:${100*a.limit/scale}%"></i></div>`
 const control=(action,text,i,label)=>`<button type="button" data-a="${action}" data-id="${i}" aria-label="${esc(label+' · '+slots[i].name)}">${text}</button>`
 const list=slots.map((s,i)=>{
  const old=a.slots.findIndex(x=>x.id===s.id), diff=original[old]!==times[i]
  return `<div class="slotLine"><span style="background:${hue[s.id%6]}">${s.id+1}</span><div><b>${esc(s.name)}</b><small>${diff?'<s>'+original[old]+'</s> → ':''}${times[i]}</small></div>
  <div class="slotKeys">${!a.pending?control('slotLess','−',i,'Убрать минуту'):''}<b>${s.min} мин</b>${!a.pending?control('slotMore','+',i,'Добавить минуту')+(i?control('slotUp','↑',i,'На позицию выше'):'<span></span>'):''}</div></div>`
 }).join('')
 let action=''
 if(a.pending)action=summary(a.pending.author+' просит продление. '+a.pending.reason,'amber')+(leader()?`<div class="row">${button('agendaApprove','Продлить до '+atMinute(e,used),'primary',e.id)}${button('agendaReject','Вернуть','',e.id)}</div>`:'')
 else if(changed)action=(editable?button('agendaPublish',extra?'Запросить продление':'Опубликовать изменения','primary',e.id):summary('Предпросмотр. Опубликовать может координатор или руководитель.','neutral'))+button('slotReset','Сбросить черновик','quiet')
 const previous=a.pending?`<details><summary>Действующая программа</summary>${a.slots.map((s,i)=>`<p>${original[i]} · ${esc(s.name)}</p>`).join('')}</details>`:''
 return header+`<div class="agendaHero ${extra?'overTime':''}"><div class="head"><div><span class="eyebrow">${status} · версия ${a.version}</span><h2>${extra?'Не хватает '+(-left)+' мин':left?'В запасе '+left+' мин':'Время использовано полностью'}</h2></div><div>Лимит до <b>${atMinute(e,a.limit)}</b></div></div>${rail}${stamp}</div>
 <div class="meetSplit"><section><div class="head"><h2>Выступления</h2><small>Перерыв · ${a.gap} мин</small></div>${list}${previous}</section>
 <section class="agendaAuthority"><h2>${extra?'Решает руководитель':'В пределах полномочий'}</h2>
 ${who(person(extra?demo?4:1:a.coordinator))}
 <p>${esc(nameOf(a.coordinator))} может менять порядок и длительность выступлений в пределах ${a.limit} минут. Продление утверждает руководитель.</p>
 ${a.pending?'':`<div class="tryCase"><b>Проверить ситуацию</b>${slots.length>1?button('slotUp','Поменять местами первые две команды','',1):''}${button('slotExtra','+3 минуты первой команде')}</div>`}
 ${action}${a.reply?summary('Продление отклонено. '+a.reply,'amber'):''}
 <hr><small>Версию ${a.version} опубликовал(а) ${esc(a.author)}</small>${a.liaison?`<p>${esc(nameOf(a.liaison))} · ${a.read?'оповещение подтверждено':'нужно сообщить время командам'}</p>${myId()===a.liaison&&!a.read?button('agendaReceipt','Подтверждаю оповещение','soft',e.id):''}`:''}
 ${demo?`<div class="row demoRoles">${[...new Set([a.coordinator,4,a.liaison])].filter(Boolean).map(i=>button('meetRole',esc(shortName(i)),myId()===i?'primary':'',i)).join('')}</div>`:''}
 </section></div>`
}
function agendaSetup(id){
 const e=eventBy(id),a=e.agenda||{}, roles=personOptions().filter(([i])=>person(i).linked)
 const initial=(a.slots||[]).map(s=>s.name+' | '+s.min).join('\n')
 sheet('Программа мероприятия',`<p>${esc(e.name)} · ${labelDate(e.date)} · ${esc(e.time)}</p>
 <div class="duo">${select('coordinator','Координатор',roles,a.coordinator||myId())}${select('liaison','Оповещает команды',[[0,'Без подтверждения'],...roles],a.liaison||0)}</div>
 <div class="duo">${field('limit','Лимит, мин',a.limit||60,'number','required min="1" max="1440"')}${field('gap','Перерыв, мин',a.gap??2,'number','required min="0" max="60"')}</div>
 <label>Выступления · название и минуты через |<textarea rows="6" name="slots" placeholder="Первый проект | 8&#10;Второй проект | 10" required>${esc(initial)}</textarea></label>
 <small>По одному в строке, до 30 выступлений. Согласуйте роль с координатором. Публикация даст ему право менять программу в пределах лимита.</small>`,async v=>{
  const slots=v.slots.split('\n').filter(x=>x.trim()).map(x=>{
   const parts=x.match(/^(.+)\|\s*(\d+)\s*$/)
   if(!parts)throw Error('Укажите название и минуты через | в каждой строке.')
   return {name:parts[1].trim(),min:+parts[2]}
  })
  await team('agendaSetup',id,{slots,limit:+v.limit,gap:+v.gap,coordinator:+v.coordinator,liaison:+v.liaison})
 },'Опубликовать')
}
function changeSlot(i,delta){
 const s=draftSlots[+i]
 if(s.min+delta<1||s.min+delta>180)return toast('Выступление может длиться от 1 до 180 минут.')
 s.min+=delta;render()
}
Object.assign(teamActions,{
 agendaSetup,agendaOpen:id=>{agendaId=id;goMeeting('agenda')},
 slotUp:i=>{draftSlots.splice(i-1,0,draftSlots.splice(+i,1)[0]);render()},
 slotExtra:()=>changeSlot(0,3),slotLess:i=>changeSlot(i,-1),slotMore:i=>changeSlot(i,1),slotReset:()=>{agendaKey='';render()},
 agendaPublish:id=>{
  const a=eventBy(id).agenda, over=agendaLength(a,draftSlots)-a.limit
  sheet(over>0?'Запросить продление':'Обновить программу',over>0?summary('Дополнительно нужно '+over+' мин. До решения действует опубликованная версия.','amber')+note('reason','Почему нужно продление?','',true):summary('Лимит соблюдён. Команда увидит новую версию программы.'),v=>team('agendaPublish',id,{slots:draftSlots,...v}),over>0?'Передать руководителю':'Опубликовать')
 },
 agendaApprove:async id=>{if(confirm('Увеличить лимит и опубликовать новую программу?')){await team('agendaApprove',id);render()}},
 agendaReject:id=>sheet('Вернуть на доработку',note('reason','Что нужно изменить?','',true),v=>team('agendaReject',id,v),'Вернуть'),
 agendaReceipt:async id=>{await team('agendaReceipt',id);render()}
})
document.addEventListener('change',e=>{if(e.target.id==='agendaPicker'){agendaId=e.target.value;render()}})
function previewMap(after){
 const rows=[['АС','Алия','Координатор',110,75,90,'#20866f'],['АБ','Арман','Эксперт',60,75,90,'#9475cf'],['ДА','Дана','Связь с командами',30,50,60,'#4290c8'],['ЕО','Ерлан','Зам. директора',35,35,45,'#c58139']]
 return `<div class="head"><b>Выставка ИТ-проектов</b>${after?pill('В пределах лимита','green'):pill('Перегрузка 20 мин','red')}</div>
 ${rows.map(([a,n,r,b,f,cap,c])=>{
  const min=after?f:b
  return `<div class="mini"><span style="background:${c}">${a}</span><div><b>${n}</b><small>${r}</small></div><div class="bar"><i style="width:${Math.min(100,min*100/cap)}%;background:${min>cap?'#e36755':c}"></i></div><b style="color:${min>cap?'#aa362d':'inherit'}">${min} / ${cap} мин</b></div>`
 }).join('')}
 <div class="head previewFoot">${button('flipPreview',after?'Вернуть исходный план':'Передать две задачи','soft',after?'before':'after')}${button('demoMeeting','На планёрку →','quiet')}</div>`
}
Object.assign(teamActions,{
 present:()=>{presenting=!presenting;render();window.scrollTo(0,0)},
 flipPreview:id=>$('.illustration').innerHTML=previewMap(id==='after'),
 demoMeeting:async()=>{
  await api('demo',{sample:sample()})
  sessionStorage.setItem('meetingReturn',JSON.stringify({step:'plan',presenting:true}))
  location.reload()
 }
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&presenting&&!dlg.open&&!busy)teamActions.present()
})
