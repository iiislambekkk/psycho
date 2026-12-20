import {day} from './plan.js'
import {toMin,clock,span,regular,blockTitle,gaps,timetable,today} from './timetable.js'

const days=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
const kinds=['Урок','Дежурство','Совещание','Перерыв','Другое']
const time=(name,v,label)=>`<input type="time" name="${name}" aria-label="${label}" value="${v}" required>`
export function editSchedule({person,week,rows,modal,popup,fmt,btn,icons,e,toast,commit}){
  const p=structuredClone(person)
  p.schedule??={days:{},dates:{},buffer:0}
  const {days:rules,dates}=p.schedule
  let i=0,once=false
  const date=()=>day(week,i)
  const rule=()=>once?dates[date()]??regular(p,i):regular(p,i)
  const store=entry=>{if(once)dates[date()]=entry;else rules[i]=entry}
  const form=()=>modal.querySelector('#timetable')
  const button=(action,text,value='',style='',icon='')=>`<button type="button" data-cal="${action}" data-key="${value}" class="${style}" title="${text}" aria-label="${text}">${icon?'<i data-lucide="'+icon+'"></i>':''}${style.includes('iconOnly')?'':text}</button>`
  const bar=(b,min,max,cls,title)=>`<i class="${cls}" style="left:${(b.start-min)*100/(max-min)}%;width:${(b.end-b.start)*100/(max-min)}%" title="${e(title)}"></i>`
  function overview(){
    const now=today(),plan=timetable(p,rows,week,now)
    const min=Math.floor(Math.min(480,...plan.days.flatMap(d=>[d.start,...d.blocks.map(b=>b.start)]))/60)*60
    const max=Math.ceil(Math.max(1080,...plan.days.flatMap(d=>[d.end,...d.blocks.map(b=>b.end)]))/60)*60
    const chosen=plan.days[i]
    const openings=gaps(chosen,now).filter(g=>g.end-g.start>=10)
    const jobs=chosen.busy.filter(b=>b.task).sort((a,b)=>a.start-b.start)
    form().querySelector('.weekChart').innerHTML=`
      <div class="spread scale"><span>${clock(min)}</span><span>${clock(Math.floor((min+max)/2))}</span><span>${clock(max)}</span></div>
      ${plan.days.map((d,j)=>`<button type="button" class="graphDay ${i===j?'marked':''}" data-cal="day" data-key="${j}" aria-pressed="${i===j}">
        <b>${days[j]} ${+d.date.slice(-2)}${dates[d.date]?' •':''}</b>
        <span class="dayTrack">${d.off?'Выходной':bar(d,min,max,'working',span(d))+d.blocks.map(b=>bar(b,min,max,'lesson',blockTitle(b)+' '+span(b))).join('')+d.busy.filter(b=>b.task).map(b=>bar(b,min,max,'job',b.task.title+' '+span(b))).join('')}</span>
      </button>`).join('')}
      <div class="keys"><span>Рабочий день</span><span>Занято</span><span>Поручения</span></div>
      <div class="daily"><b>${fmt(date(),{weekday:'long',day:'numeric',month:'long'})}</b>
        ${chosen.away?'<small>День закрыт в разделе «Доступность»</small>':chosen.off?'<small>Выходной</small>':`<small>Свободные окна от 10 минут</small><div class="freeTimes">${openings.map(g=>'<span>'+span(g)+'</span>').join('')||'Нет окон'}</div>`}
        ${jobs.map(b=>`<small><b>${span(b)}</b> · ${e(b.task.title)}</small>`).join('')}
      </div>
      ${plan.issues.length?`<div class="clashes"><b>Конфликты за неделю · ${plan.issues.length}</b>${plan.issues.map(t=>`<small>${e(t.title)} — ${e(plan.slots.get(t.id).reason)}</small>`).join('')}</div>`:''}`
  }
  function render(){
    const r=rule()
    const content=`<form id="timetable">
      <div class="plannerGrid"><aside><div class="spread"><strong>${fmt(week)} – ${fmt(day(week,6))}</strong><small>План недели</small></div>
        <div class="weekChart"></div></aside>
      <div class="dayEdit">
        <div class="switch">${button('regular','Каждую неделю','',once?'plain':'selected')+button('once','Только '+fmt(date()),'',once?'selected':'plain')}</div>
        <div class="spread editTop"><h3>${fmt(date(),{weekday:'long'})}</h3><label><input name="off" type="checkbox" ${r.off?'checked':''}> Выходной</label></div>
        ${dates[date()]?`<div class="special">${fmt(date())} действует отдельный график. ${button('reset','Вернуть обычный','','plain')}</div>`:''}
        ${p.away?.includes(date())?'<div class="special">Доступность на эту дату закрыта. Снять отметку можно в разделе «Доступность».</div>':''}
        ${!r.off?`<div class="shift"><label>Начало дня${time('from',r.from,'Начало дня')}</label><label>Конец дня${time('to',r.to,'Конец дня')}</label></div>
        <div class="spread"><strong>Занятия и перерывы</strong>${button('add','Добавить','','plain','plus')}</div>
        <div class="blocks">${r.blocks.map((b,j)=>`<div class="blockEdit">
          <select name="kind" aria-label="Занятие ${j+1}">${kinds.map(k=>`<option ${b.kind===k?'selected':''}>${k}</option>`).join('')}</select>
          <input name="label" aria-label="Подпись ${j+1}" value="${e(b.label)}" placeholder="Класс, предмет" maxlength="70">
          ${time('start',b.from,'Начало занятия '+(j+1))}${time('end',b.to,'Конец занятия '+(j+1))}
          ${button('remove','Убрать занятие '+(j+1),j,'plain iconOnly','x')}
        </div>`).join('')||'<small>Весь рабочий день свободен. Добавьте уроки, дежурства и обед.</small>'}</div>
        ${button('series','Добавить 4 урока по 45 мин','','plain more','list-plus')}
        <small>Между уроками оставим 10 минут. Любое время можно изменить.</small>`:''}
        <div id="calendarError" role="alert"></div>
        ${once?'<p>Изменения затронут только выбранную дату. Обычное расписание сохранится.</p>':`<details><summary>Скопировать на другие дни</summary>
        <div class="copyDays">${days.map((name,j)=>j===i?'':`<label><input type="checkbox" name="copyto" value="${j}"> ${name}</label>`).join('')}</div>
        ${button('copy','Заменить выбранные дни')}</details>`}
      </div></div>
      <footer><label>Запас до и после занятий <select name="buffer">${[0,5,10,15,20,30].map(n=>`<option value="${n}" ${p.schedule.buffer===n?'selected':''}>${n} мин</option>`).join('')}</select></label>
      <button type="submit" class="primary"><i data-lucide="check"></i>Сохранить график</button></footer>
    </form>`
    popup('Расписание · '+p.name,content,true)
    modal.classList.add('calendar')
    overview()
    form().oninput=event=>{
      if(event.target.name==='copyto')return
      if(event.target.name==='buffer'){p.schedule.buffer=+event.target.value;overview();return}
      if(event.target.name==='off'){store({...rule(),off:event.target.checked});return render()}
      if(read())overview()
    }
    form().onclick=action
    form().onsubmit=ev=>{
      ev.preventDefault();ev.stopPropagation()
      if(!read())return
      const issues=timetable(p,rows,week,today()).issues
      if(issues.length&&!confirm('После сохранения останутся конфликты на этой неделе ('+issues.length+'). Поручения останутся у исполнителя. Сохранить?'))return
      commit(p.schedule)
    }
  }
  function error(message){
    form().querySelector('#calendarError').textContent=message
    return false
  }
  function read(remove=-1){
    const f=form()
    if(rule().off)return true
    const from=f.elements.from.value,to=f.elements.to.value
    const blocks=Array.from(f.querySelectorAll('.blockEdit'),(row,j)=>{
      const get=k=>row.querySelector('[name='+k+']').value
      const block={from:get('start'),to:get('end'),kind:get('kind'),label:get('label')}
      const original=rule().blocks[j]
      if(original?.excel&&Object.keys(block).every(k=>block[k]===original[k]))block.excel=true
      return block
    }).filter((_,j)=>j!==remove)
    if(!from||!to||from>=to)return error('Проверьте границы рабочего дня.')
    const sorted=[...blocks].sort((a,b)=>a.from.localeCompare(b.from))
    for(const [j,b] of sorted.entries()){
      if(!b.from||!b.to||b.from>=b.to)return error('Конец занятия должен быть позже начала.')
      if(b.from<from||b.to>to)return error('Занятие выходит за границы рабочего дня.')
      if(j&&sorted[j-1].to>b.from)return error('Занятия пересекаются в '+b.from+'.')
    }
    error('')
    const entry={from,to,off:false,blocks}
    const prev=rule()
    if(prev.from!==from||prev.to!==to||JSON.stringify(prev.blocks)!==JSON.stringify(blocks))store(entry)
    return true
  }
  function action(ev){
    const el=ev.target.closest('[data-cal]')
    if(!el)return
    const {cal,key}=el.dataset
    if(cal==='reset'){
      delete dates[date()];once=false;return render()
    }
    if(!read(cal==='remove'?+key:-1))return
    if(cal==='add'||cal==='series'){
      const entry=structuredClone(rule())
      let start=Math.max(toMin(entry.from),...entry.blocks.map(b=>toMin(b.to)+10))
      const end=toMin(entry.to)
      if(start>=end||cal==='series'&&start+210>end)return error('В конце дня мало места. Измените время занятия или границы дня.')
      for(let j=0;j<(cal==='add'?1:4);j++,start+=55)
        entry.blocks.push({from:clock(start),to:clock(Math.min(end,start+45)),kind:'Урок',label:''})
      store(entry)
    }
    if(cal==='day'){i=+key;once=!!dates[date()]}
    if(cal==='regular')once=false
    if(cal==='once')once=true
    if(cal==='copy'){
      const dest=new FormData(form()).getAll('copyto')
      if(!dest.length)return error('Отметьте дни для копирования.')
      if(dest.some(j=>rules[j])&&!confirm('Заменить обычное расписание отмеченных дней?'))return
      for(const j of dest)rules[j]=structuredClone(rule())
    }
    render()
    if(cal==='copy')toast('Дни скопированы. Сохраните график.')
    if(cal==='add'||cal==='series')form().querySelector('.blockEdit:last-child input[name=label]').focus()
  }
  once=!!dates[date()]
  render()
}
