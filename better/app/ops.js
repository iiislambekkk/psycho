import {concentration} from './conversations.js'
import {scale,pollFor,minutes,uid,participation} from './plan.js'
import {fixed,span,exact} from './timetable.js'
import {tracks,sources} from './olympiad.js'

export const units=s=>[...new Set(s.people.map(p=>p.unit).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'))
export const scaleName=s=>({small:'Небольшая школа',medium:'Средняя школа',large:'Большая школа'})[scale(s)]
export function tools({s,w,rows,e,btn,ico,select,field,fmt,period,popup,save,toast,copy,submit,tick,weeknav,slots,statuses}){
  const byId=id=>s.people.find(p=>p.id===id)
  const groupNames=units(s)
  const events=[...new Set(rows.map(t=>t.event))]
  const headCount=(list,state)=>list.filter(p=>state(p)).length
  const confirmed=t=>!!t.owner&&!['draft','offer'].includes(t.status)&&t.beforeHelp!=='offer'
  function demos(){
    popup('Учебные сценарии',`<p>Попробуйте изменить план в отдельной копии. Рабочие данные и сообщения педагогам останутся без изменений.</p>
    ${tracks.map(([id,label,n,desc,icon])=>`<button class="pack" data-action="launch" data-value="${id}">${ico(icon)}<span><strong>${label}</strong><small>${n} · ${desc}</small></span>${ico('arrow-up-right')}</button>`).join('')}
    <details class="links"><summary>На чём основаны роли</summary><p>Время, состав команд и происшествия смоделированы. Регламенты разных олимпиад служат примерами.</p>${sources.map(([text,url])=>`<a target="_blank" rel="noreferrer" href="${url}">${text}</a>`).join('')}</details>`,true)
  }
  function dashboard(selected){
    const active=events.includes(selected)?selected:events[0],items=rows.filter(t=>t.event===active)
    const calendar=slots(),poll=pollFor(s,active,w)
    const conflict=t=>!!t.owner&&(calendar.get(t.id)?.reason||(['draft','offer'].includes(t.status)&&participation(s,byId(t.owner),t)))
    const vacant=items.filter(t=>!t.owner),risk=items.filter(conflict)
    const progress=headCount(items,t=>confirmed(t)&&!conflict(t)&&t.status!=='help')
    const pending=items.filter(t=>t.owner&&!conflict(t)&&!confirmed(t)&&t.status!=='help')
    const help=items.filter(t=>t.status==='help')
    const response=headCount(s.people,p=>poll?.answers[p.id]==='yes')
    const groups=[...new Set(items.map(t=>t.zone||'Поручения'))]
    const overview=items.length?`<div class="projectPicker">${events.map(ev=>btn('project',ev,'',ev===active?'selected':'plain',ev)).join('')}</div>
      <section class="controlDeck"><div class="spread"><div><small>${scaleName(s)} · сотрудников ${s.people.length}</small><h2>${e(active)}</h2></div>${btn('projectReport','Сводка проекта','book-open','',active)}</div>
      <div class="projectStats">${[[progress+' / '+items.length,'Подтверждено без проблем'],[vacant.length,'Без исполнителя'],[risk.length,'Конфликты'],[response,'Хотят участвовать']].map(([n,label],i)=>`<div class="${i===2&&n?'attention':''}"><strong>${n}</strong><small>${label}</small></div>`).join('')}</div>
      <div class="readiness"><i style="width:${progress*100/items.length}%"></i></div>
      <div class="line tools">${vacant.length?btn('distribute','Подобрать на свободные места','users','primary',active):''}${btn('survey',poll?'Отклики и подбор':'Собрать отклики','messages-square','',active)}${btn('eventTask','Добавить поручение','plus','plain',active)}</div>
      ${poll?`<small class="pollStatus">${poll.open?'Сбор открыт':'Сбор закрыт'} · ${poll.only?'Только добровольцы':'Сначала заинтересованные'}${poll.unit?' · приоритет команды «'+e(poll.unit)+'»':''}</small>`:''}
      <div class="talkRow">${btn('recap','Разбор проекта','messages-square','plain',active)}<small>${e(s.recaps?.find(x=>x.week===w&&x.event===active)?.lesson||'Сверьте фактическое время и выберите одно изменение к следующему разу.')}</small></div>
      ${pending.length?`<button class="pendingTask plain" data-action="card" data-value="${pending[0].id}">${ico('send')}Ещё без подтверждения · ${pending.length}. Открыть первое поручение</button>`:''}
      </section>
      ${help.map(t=>`<div class="dispatchAlert"><div class="grow">Нужна помощь · ${e(t.title)}</div>${btn('card','Открыть запрос','life-buoy','',t.id)}</div>`).join('')}
      ${risk.map(t=>`<div class="dispatchAlert">${ico('calendar-clock')}<div class="grow"><strong>${e(t.title)}</strong><small>${e(byId(t.owner)?.name)} · ${e(conflict(t))}</small></div>${btn('choose','Найти замену','users','',t.id)}</div>`).join('')}
      <div class="projectBoard"><div>${groups.map(g=>{
        const stage=items.filter(t=>(t.zone||'Поручения')===g)
        const count=headCount(stage,t=>confirmed(t)&&!conflict(t)&&t.status!=='help')
        return `<details class="stage" ${count!==stage.length?'open':''}><summary>${e(g)}<small>${count} из ${stage.length} подтверждено</small></summary>
        ${stage.sort((a,b)=>a.date.localeCompare(b.date)||(fixed(a)?exact(a).start:1440)-(fixed(b)?exact(b).start:1440)).map(t=>`<button class="post" data-action="card" data-value="${t.id}">
        <span>${fmt(t.date,{weekday:'short'})}<small>${fixed(t)?span(exact(t)):'до '+t.time}</small></span>
        <span>${e(t.title)}<small>${e(t.skill||'Любой навык')} · ${t.minutes} мин</small></span>
        <span>${e(byId(t.owner)?.name||'Свободно')}<small class="${!t.owner||conflict(t)?'late':''}">${conflict(t)?'Конфликт':!t.owner?'Нужен коллега':statuses[t.status]}</small></span>${ico('chevron-right')}</button>`).join('')}</details>`
      }).join('')}</div>
      <aside>${concentration(items).map(([id,n])=>`<section><h3>Как распределена работа</h3>
        <p>${e(byId(id)?.name)} · ${n} из ${items.length} поручений, ${minutes(items,id)} мин на проект.</p>
        <small>У одного человека половина задач или больше. Уточните лично, удобно ли это. Сверьте время по всей неделе.</small>
        ${btn('availability','Проверить нагрузку','scale','plain',id)}</section>`).join('')}<section><h3>Команда проекта</h3><p>Участники по направлениям работы</p>${[...new Set(items.map(t=>t.skill))].map(skill=>{
        const tasks=items.filter(t=>t.skill===skill),ids=[...new Set(tasks.map(t=>t.owner).filter(Boolean))]
        return `<div class="skillSummary"><strong>${e(skill||'Без специализации')}</strong><small>${ids.map(id=>e(byId(id)?.name)).join(', ')||'Нет исполнителей'}</small>${tasks.some(t=>!t.owner)?'<em>Свободных мест · '+tasks.filter(t=>!t.owner).length+'</em>':''}</div>`
      }).join('')}</section></aside></div>`:`<section class="empty"><h2>На этой неделе нет проектов</h2><p>Добавьте мероприятие или откройте один из трёх учебных сценариев.</p>${btn('library','Выбрать мероприятие','library-big')}</section>`
    return `<div class="heading"><div>${weeknav()}<h1>Проекты</h1></div><div class="line tools">${btn('demos','Демо','play')}${btn('library','Новое мероприятие','plus','primary')}</div></div>${overview}`
  }
  function survey(event){
    const existing=pollFor(s,event,w)
    const poll=structuredClone(existing||{id:uid(),week:w,event,unit:'',only:false,open:true,answers:{}})
    const people=s.people.slice().sort((a,b)=>Number(!!poll.answers[b.id])-Number(!!poll.answers[a.id])||a.name.localeCompare(b.name,'ru'))
    const tasks=rows.filter(t=>t.event===event)
    const bot=s.telegram?'https://t.me/'+s.telegram+'?start=project_'+poll.id:''
    const share='Коллеги, кто хотел бы участвовать в проекте «'+event+'» ('+period(w)+')? Направления работы — '+[...new Set(tasks.map(t=>t.skill).filter(Boolean))].join(', ')+'. Отклик добровольный. Конкретное поручение обсудим отдельно. '+(bot?'Ответьте в личном чате с ботом '+bot:'Напишите мне лично, если хотите участвовать или пропустить проект.')
    popup('Отклики на проект',`<form id="surveyBox"><h3>${e(event)} · ${period(w)}</h3>
      <p>Одного вопроса достаточно. Положительный ответ даёт приоритет среди подходящих коллег. Отказ исключает из подбора. Уже принятые поручения останутся в плане.</p>
      ${existing?.open?btn('inviteSurvey','Скопировать приглашение','copy'):''}
      <small>${bot?'Для ответа через бота нужна подтверждённая привязка.':'Можно собрать ответы в привычном чате и отметить их здесь.'} ${existing?.open?'':'После открытия сбора здесь появится приглашение.'}</small>
      <div class="pair">${select('Приоритет команды','unit',poll.unit,[['','Все команды'],...groupNames.map(v=>[v,v])])}${select('Кого предлагать','only',poll.only?'1':'0',[['0','Всех, кроме отказавшихся'],['1','Только добровольцев']])}</div>
      ${tick('open',poll.open,'Принимать отклики','После закрытия сохранённые ответы продолжат влиять на подбор.')}
      <div class="spread"><b id="replyCount"></b><input type="search" id="surveyFind" placeholder="Имя или команда" aria-label="Поиск по откликам"></div>
      <div class="responseList">${people.map((p,i)=>`<div class="replyRow"><span>${e(p.name)}<small>${e(p.unit||p.role)}</small></span>${select('','reply'+i,poll.answers[p.id]||'',[['','Нет ответа'],['yes','Интересно'],['no','Пропускаю']],'aria-label="'+e(p.name)+'"')}</div>`).join('')}</div>
      <footer>${submit('Сохранить отклики')}</footer></form>`,true)
    const form=document.querySelector('#surveyBox')
    const update=()=>{
      const query=form.querySelector('#surveyFind').value.toLowerCase()
      let count=0
      form.querySelectorAll('.replyRow').forEach((row,i)=>{
        row.hidden=![people[i].name,people[i].unit].join(' ').toLowerCase().includes(query)
        count+=Number(row.querySelector('select').value==='yes')
      })
      form.querySelector('#replyCount').textContent='Хотят участвовать · '+count
    }
    form.oninput=update;update()
    const invite=form.querySelector('[data-action=inviteSurvey]')
    if(invite)invite.onclick=ev=>{ev.stopPropagation();copy(share)}
    form.onsubmit=ev=>{
      ev.stopPropagation();ev.preventDefault()
      const values=new FormData(form)
      poll.open=values.has('open');poll.only=values.get('only')==='1';poll.unit=values.get('unit')
      poll.answers=Object.fromEntries(people.map((p,i)=>[p.id,values.get('reply'+i)]).filter(([,v])=>v))
      const next=structuredClone(s)
      next.surveys=[...(s.surveys||[]).filter(x=>x.id!==poll.id),poll]
      save(next,'Отклики учтены. Назначения сохранены.',()=>{if(!existing&&poll.open)popup('Приглашение готово',`<p>${e(share)}</p><footer>${btn('copyInviteText','Скопировать приглашение','copy','primary',share)}</footer>`)})
    }
  }
  function batch(){
    popup('Состав команды',`<form id="unitEditor"><p>Объедините коллег по методическому объединению или постоянной функции. На каждый проект можно собрать людей из разных команд.</p>
      <div class="pair">${field('Команда','unit','','text','list="unitOptions" maxlength="65" placeholder="Например, естественные науки"')}<datalist id="unitOptions">${groupNames.map(n=>'<option>'+e(n)+'</option>').join('')}</datalist>
      ${field('Добавить навыки через запятую','skills','','text','placeholder="Например, Жюри, Техника"')}</div>
      <small>Пустое название сохранит текущую команду. Чтобы убрать команду, очистите её в профиле.</small>
      <div class="pair">${field('Поиск','query','','search','placeholder="Имя, навык или роль"')}${select('Показывать','group','',[['','Весь коллектив'],['-','Без команды'],...groupNames.map(x=>[x,x])])}</div>
      <label><input type="checkbox" id="allVisible"> Выбрать всех видимых</label>
      <div class="responseList">${s.people.map((p,i)=>`<label class="replyRow"><input type="checkbox" name="staff" value="${p.id}"><span class="grow">${e(p.name)}<small>${e(p.role)} · ${e(p.skills.join(', '))}</small></span><small>${e(p.unit||'Без команды')}</small></label>`).join('')}</div>
      <footer><b id="chosen"></b>${submit('Применить')}</footer></form>`,true)
    const f=document.querySelector('#unitEditor')
    const update=ev=>{
      const list=[...f.querySelectorAll('.replyRow')],g=f.elements.group.value
      const all=f.querySelector('#allVisible')
      list.forEach((row,i)=>{
        const p=s.people[i]
        row.hidden=!!(g&&(p.unit||'-')!==g)||![p.name,p.role,...p.skills].join(' ').toLowerCase().includes(f.elements.query.value.toLowerCase())
        if(!row.hidden&&ev?.target===all)row.querySelector('input').checked=all.checked
      })
      const visible=list.filter(row=>!row.hidden)
      all.checked=visible.length>0&&visible.every(row=>row.querySelector('input').checked)
      f.querySelector('#chosen').textContent='Выбрано · '+new FormData(f).getAll('staff').length
    }
    f.oninput=update;update()
    f.onsubmit=ev=>{
      ev.preventDefault();ev.stopPropagation()
      const d=new FormData(f),ids=d.getAll('staff'),name=d.get('unit').trim(),tags=d.get('skills').split(',').map(x=>x.trim()).filter(Boolean)
      if(!ids.length||!name&&!tags.length)return toast('Укажите команду или навыки и выберите коллег.')
      const next=structuredClone(s)
      next.people.filter(p=>ids.includes(p.id)).forEach(p=>{
        if(name)p.unit=name
        p.skills=[...new Set([...p.skills,...tags])]
      })
      save(next,'Обновлено профилей · '+ids.length)
    }
  }
  function loadPanel(personal){
    const people=s.people
    if(scale(s)==='small')return personal(people)
    const groups=[...new Set(people.map(p=>p.unit||''))]
    const totals=groups.map(name=>{
      const members=people.filter(p=>(p.unit||'')===name)
      const used=members.reduce((n,p)=>n+minutes(rows,p.id),0)
      const over=members.filter(p=>minutes(rows,p.id)>(p.limits?.[w]??p.cap)).length
      return {name,members,used,over}
    })
    return totals.sort((a,b)=>b.over-a.over||b.used-a.used).map(({name,members,used,over})=>`<button class="teamLoad" data-action="showGroup" data-value="${e(name||'-')}"><span>${e(name||'Без команды')}<small>${members.length} чел. ${over?' · перегрузка у '+over:''}</small></span><b>${used} мин</b></button>`).join('')+btn('batch','Состав команд','users','plain')
  }
  return {dashboard,batch,survey,demos,loadPanel}
}
