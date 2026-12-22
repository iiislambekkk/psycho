// A conversation belongs to one assignment. Never serialize either person's answers.
export const support=[
  ['','По общим правилам',''],
  ['example','Разобрать первый шаг','Давайте вместе разберём первый пример. Дальше вы сможете продолжить самостоятельно.'],
  ['advice','Обсудить вариант','Предложите свой вариант. Если есть сомнения, обсудим их до начала работы.'],
  ['request','Помочь по запросу','Способ работы в согласованных пределах выбираете вы. Обратиться за помощью можно в любой момент.']
]
export const supportText=t=>[support.find(([k])=>k===t.support)?.[2],t.support&&t.contact].filter(Boolean).join(' ')
export function forgetPersonal(t){
  for(const key of ['review','support','contact','actual','response','beforeHelp','checked','issue'])delete t[key]
}
export function compareCases(left,right,steps){
  return left.map((a,i)=>{
    if(a.role==='unknown'||right[i].role==='unknown')return 'unknown'
    if(a.role!==right[i].role)return 'role'
    return steps[i]==='yes'?'same':steps[i]==='no'?'step':'pending'
  })
}
export function projectTime(rows){
  const measured=rows.filter(t=>t.status==='done'&&t.actual>0)
  const sum=k=>measured.reduce((n,t)=>n+t[k],0)
  return {n:measured.length,plan:sum('minutes'),actual:sum('actual')}
}
export function concentration(items){
  if(items.length<4)return []
  const counts=new Map()
  for(const {owner} of items)if(owner)counts.set(owner,(counts.get(owner)||0)+1)
  return [...counts].filter(([,count])=>count*2>=items.length)
}
const roles=[['','Выберите роль'],['teacher','Исполнитель'],['lead','Руководитель'],['other','Другой участник'],['unknown','Пока неясно']]
const roleLabel=x=>roles.find(([id])=>id===x)?.[1]
const cases=[
  ['После рассылки две команды просят поменяться местами. Время прежнее.',
   ['teacher','Обновлю программу и попрошу классного руководителя подтвердить получение.'],
   ['lead','Подготовлю новую версию и подожду разрешения завуча.']],
  ['Команде нужны ещё три минуты. В запасе всего две.',
   ['lead','Сохраню расписание и передам запрос завучу.'],
   ['lead','Сначала обращусь к завучу. Пока оставлю время прежним.']],
  ['Во время показа погас единственный проектор. Свободных кабинетов нет.',
   ['lead','Остановлю показ и предложу завучу устный разбор.'],
   ['lead','Попрошу эксперта включить резервное видео. Затем позвоню завучу.']]
]
const reasons=[
  ['Неясно, кто решает','Полномочия','Какое решение вы бы приняли, если бы все ресурсы были доступны? Чьё согласие для этого нужно?','Уточните границу решения на конкретном примере. Сверьте первые шаги по отдельности.','review','Сверить полномочия'],
  ['Два требования несовместимы','Конфликт ролей','Какие два обязательства сейчас нельзя выполнить вместе? Давайте определим приоритет. Я сообщу об изменении второй стороне.','Согласуйте с обеими сторонами, что можно перенести. Если сроки обязательны, найдите замену.','choose','Сравнить исполнителей'],
  ['Не хватает времени или доступа','Ресурсы','Что сейчас мешает продолжить? Что уже проверили? Подскажите, какой ресурс или сколько времени нужно дополнительно.','Проверьте свободное окно, доступ к кабинету и технике. Если условия меняются, согласуйте их заново.','task','Изменить условия'],
  ['Вопрос лучше обсудить лично','Безопасность разговора','Давайте поговорим один на один. Что нужно сделать прямо сейчас, чтобы работа продолжилась? Подробности можно обсудить позже.','Сначала договоритесь о помощи. Уточните, что можно сообщить коллегам. Причины обсудите после события наедине.','card','К поручению']
]
export function conversations({s,w,modal,practice,popup,e,btn,ico,field,area,select,submit,toast,task,update,copy,save,rows}){
  const get=name=>modal.querySelector(name)
  function bind(fn){
    get('form').onsubmit=ev=>{
      ev.preventDefault();ev.stopPropagation()
      const data=Object.fromEntries([...new FormData(ev.target)].map(([k,v])=>[k,v.trim()]))
      for(const el of ev.target.querySelectorAll('[required]'))if(!el.value.trim()){el.focus();return toast('Заполните обязательные поля')}
      fn(data)
    }
  }
  const local=(k,label,cls='')=>`<button type="button" class="${cls}" data-local="${k}">${label}</button>`
  const on=(k,fn)=>{const b=get('[data-local="'+k+'"]');if(b)b.onclick=fn}
  const band=(tag,title,note)=>`<div class="talkBand"><small>${e(tag)}</small><h3>${e(title)}</h3><div>${e(note)}</div></div>`
  function review(id,training=false){
    const t=task(id)
    if(!t.owner)return toast('Сначала выберите исполнителя для сверки.')
    const sample=training&&practice?.[0]==='expo'
    const answers=[]
    const labels=['Руководитель','Педагог']
    function record(side,n,prev=[]){
      const values=side?answers[0]:prev
      popup(sample?'Репетиция выставки':'Сверка полномочий',`<form autocomplete="off">
        ${band('0'+(side+1)+' / 03   ·   '+labels[side],t.title,side?'Первый ответ скрыт. Запишите ответ педагога без подсказок.':'Сначала запишите свой вариант. Педагогу передайте только вопросы.')}
        <div class="spread talkIntro"><small>${sample?'Учебный пример · можно подставить реплики':'Личные ответы исчезнут после закрытия окна'}</small>
        ${sample?local('sample','Подставить пример','plain'):''}${side?local('questions','Скопировать вопросы','plain'):''}</div>
        ${Array.from({length:n},(_,i)=>{
          const q=values[i]?.q??(sample?cases[i][0]:i?'':t.situation)
          return `<div class="talkCase">${side||sample?`<strong>${i+1}. ${e(q)}</strong>`:field('Ситуация '+(i+1),'q'+i,q,'text','required placeholder="Что может измениться в последний момент?"')}
          <div class="talkPair">${select('За кем последнее слово','r'+i,side?'':values[i]?.role,roles,'required')}
          ${field('Первый шаг и кого уведомить','a'+i,side?'':values[i]?.a,'text','required placeholder="Что сделаете сначала?"')}</div></div>`
        }).join('')}
        <small>Если решает другой участник, укажите его роль в ответе.</small>
        <footer>${!side&&!sample?(n>1?local('less','Убрать последнюю','plain'):'')+(n<3?local('more','Добавить ситуацию','plain'):''):''}
        ${submit(side?'Сравнить ответы':'Скрыть мой ответ','arrow-right')}</footer></form>`,true)
      const f=get('form'),read=()=>Array.from({length:n},(_,i)=>({
        q:side?answers[0][i].q:sample?cases[i][0]:f.elements['q'+i].value.trim(),
        role:f.elements['r'+i].value,a:f.elements['a'+i].value.trim()
      }))
      on('more',()=>record(side,n+1,read()))
      on('less',()=>record(side,n-1,read()))
      on('sample',()=>cases.forEach((c,i)=>{
        f.elements['r'+i].value=c[side+1][0];f.elements['a'+i].value=c[side+1][1]
      }))
      on('questions',()=>copy(answers[0].map(({q},i)=>(i+1)+'. '+q).join('\n')+'\nПо каждому случаю укажите, за кем последнее слово, что сделаете сначала и кого уведомите. Когда потребуется согласование?'))
      bind(()=>{answers.push(read());if(!side)record(1,n);else compare()})
    }
    function compare(){
      const [a,b]=answers,results=compareCases(a,b,[])
      const status={role:'Разные роли',unknown:'Роль неясна',step:'Разный первый шаг',pending:'Сверьте действия',same:'Роль и шаг совпали'}
      const original=sample&&cases.every((c,i)=>[a,b].every((set,k)=>set[i].role===c[k+1][0]&&set[i].a===c[k+1][1]))
      popup('Сверка полномочий',`<form autocomplete="off">
        ${band('03 / 03   ·   '+(sample?'Учебная сверка':'Совместный разбор'),'','Сверьте смысл первого действия и адресата. Разные слова могут означать один шаг.')}
        ${a.map(({q},i)=>`<div class="talkCase">
          <div class="spread"><strong>${i+1}. ${e(q)}</strong><span data-result>${status[results[i]]}</span></div>
          <div class="pair">${[a[i],b[i]].map(({role,a},k)=>`<div><small>${labels[k]} · решает ${roleLabel(role).toLowerCase()}</small>${e(a)}</div>`).join('')}</div>
          ${results[i]==='pending'?select('Совпали ли действия и тот, кто принимает решение?','step'+i,original?(i===1?'yes':'no'):'',[['','Выберите вместе'],['yes','Да, смысл совпадает'],['no','Нет, порядок действий разный']],'required'):''}</div>`).join('')}
        <small>${original?'Разбор примера уже заполнен. Можно изменить оценку. ':''}В план попадёт только согласованное правило.</small>
        <footer>${submit('Уточнить правило','arrow-right')}</footer></form>`,true)
      const f=get('form')
      function refresh(){
        const r=compareCases(a,b,a.map((_,i)=>f.elements['step'+i]?.value))
        get('.talkBand h3').textContent='Совпало по роли и первому шагу · '+r.filter(x=>x==='same').length+' из '+r.length+(r.includes('pending')?'   ·   осталось сверить '+r.filter(x=>x==='pending').length:'')
        modal.querySelectorAll('[data-result]').forEach((el,i)=>{el.textContent=status[r[i]];el.dataset.result=r[i]})
      }
      f.onchange=refresh;refresh()
      bind(()=>rule(a.map(x=>x.q)))
    }
    function rule(questions){
      const editable=t.status!=='done'
      popup('Договорённость',`<form>${band('Финальный шаг',t.title,'Укажите границу самостоятельности, кому сообщить об изменении и когда передать решение дальше.')}
      ${sample?`<div class="projectorCase"><img alt="Проектор в школьном кабинете" src="projector.png"><div><strong>А если экран погас у всех?</strong><p>Для видео тоже нужен проектор. Решите, кто остановит показ и кто разрешит перейти к устному разбору.</p>${local('rule','Подставить правило из отчёта')}</div></div>`:''}
      ${area('Можно решить самостоятельно','allow',t.allow)}
      ${area('Когда нужно согласование','ask',t.ask)}
      ${field('Новый случай для следующей проверки','nextCase',questions[0],'text','')}
      <p>${editable?'При изменении условий поручение вернётся в черновики для нового согласования.':'Поручение завершено. Скопируйте правило для следующего мероприятия.'}</p>
      <footer>${local('copy','Скопировать правило')}${editable?submit('Сохранить договорённость'):btn('close','Закрыть')}</footer></form>`,true)
      const f=get('form').elements
      on('rule',()=>{
        f.allow.value='До начала выставки, даже после рассылки, менять порядок в пределах часа. Обновить ту же ссылку и получить через классного руководителя подтверждение обеих команд.'
        f.ask.value='С завучем согласовать седьмую заявку, смену кабинета, выход за пределы часа и смену формата. При отказе проектора остановить показ и предложить завучу устный разбор.'
        f.nextCase.value='Время прежнее, но одна команда не подтвердила обмен. Можно ли менять программу?'
      })
      on('copy',()=>copy('Самостоятельно — '+f.allow.value+'\nСогласовать — '+f.ask.value))
      bind(({allow,ask,nextCase})=>{
        if(!editable)return
        const changed=allow!==t.allow||ask!==t.ask
        if(changed&&t.status!=='draft'&&!confirm('Вернуть поручение в черновики? Прежние подтверждения и запрос помощи будут сняты.'))return
        update(id,{allow,ask,situation:nextCase,review:'Правило обсуждено с исполнителем.',...changed?{status:'draft',checked:false,issue:''}:{}},changed?'Передайте новую версию педагогу.':'Сверка отмечена. Статус сохранён.')
      })
    }
    record(0,sample?3:1)
  }
  function help(id,i=2){
    const t=task(id),[,tag,question,hint,route,action]=reasons[i]
    popup('Как ответить на просьбу о помощи',`<form>
      ${band('Личный разговор',t.title,'Начните с вопроса. Уточните причину вместе с педагогом. Выбор темы и текст ответа не сохраняются.')}
      ${t.issue?`<div class="move">${e(t.issue)}</div>`:''}
      ${select('Что нужно обсудить','reason',i,reasons.map(([title],k)=>[k,title]))}
      ${area('Черновик личного ответа','letter','Спасибо, что сообщили. '+question,'')}
      <div class="talkAdvice">${ico('messages-square')}<div><strong>${tag}</strong><small>${hint}</small></div></div>
      <footer>${btn(route,action,'','plain',id)}${local('copy','Скопировать ответ','primary')}</footer>
      ${t.status==='active'?`<details class="talkLog"><summary>Отметить запрос в плане</summary>
      ${area('Что требуется для работы · без личных подробностей','issue','','placeholder="Например, нужен запасной ноутбук"')}
      <footer>${submit('Отметить в плане')}</footer></details>`:'<small>Запрос останется открытым. После разговора отметьте помощь в карточке.</small>'}</form>`,true)
    const f=get('form').elements
    f.reason.onchange=()=>{
      if(!f.reason.value){f.reason.value=i;return}
      if((f.letter.value!==f.letter.defaultValue||f.issue?.value)&&!confirm('Сменить тему? Ваш черновик будет заменён.')){f.reason.value=i;return}
      help(id,+f.reason.value)
    }
    on('copy',()=>f.letter.value.trim()?copy(f.letter.value.trim()):toast('Напишите ответ.'))
    bind(({issue})=>{
      if(t.status!=='active')return
      if(!issue){get('details').open=true;return f.issue.focus()}
      update(id,{status:'help',issue},'Запрос отмечен')
    })
  }
  function recap(event){
    const group=rows.filter(t=>t.event===event)
    const {plan,actual,n}=projectTime(group),done=group.filter(t=>t.status==='done').length
    const note=s.recaps?.find(x=>x.week===w&&x.event===event)
    const reviewed=group.filter(t=>t.review).length
    const count=(name,title)=>field(title,name,note?.[name]??'','number','min="0" max="10000" placeholder="Нет данных"')
    popup('Разбор проекта',`<form>
      ${band('После мероприятия',event,'Обсудите работу наедине с коллегами. Сохраните только общие числа и одно изменение без имён.')}
      <div class="talkStats">${[[done+' / '+group.length,'Готово'],[reviewed,'Сверили роли'],[n?plan+' → '+actual:'—','План и факт, мин']].map(([v,k])=>`<div><b>${v}</b><small>${k}</small></div>`).join('')}</div>
      <small>В сравнении времени только завершённые поручения с фактом · ${n} из ${done}. ${n&&actual>plan?'Обсудите, где понадобились ещё '+(actual-plan)+' мин.':''}</small>
      <div class="pair">${count('permissions','Повторно просили разрешение')+count('requests','Просили помочь с работой')}</div>
      <div class="talkAdvice">${ico('messages-square')}<div><strong>«Пришлите ноутбук» или «Можно включить запись?»</strong><small>Первое — просьба о ресурсе. Второе считайте повторным согласованием, только если педагог уже имел это право.</small></div></div>
      ${area('Что изменим в следующий раз','lesson',note?.lesson,'maxlength="500" placeholder="Проверим резервную запись на втором устройстве."')}
      <small>Спросите лично, когда было трудно возразить и что помогло бы это сделать. Решение появится при повторе проекта на другую неделю.</small>
      <footer>${submit('Сохранить разбор')}</footer></form>`,true)
    bind(({permissions,requests,lesson})=>{
      const recaps=(s.recaps||[]).filter(x=>x!==note)
      if(permissions||requests||lesson)recaps.push({event,week:w,permissions,requests,lesson})
      save({...s,recaps},'Разбор проекта обновлён.')
    })
  }
  return {review,help,recap}
}
