import {day,monday} from './plan.js'

export const toMin=value=>Number(value.slice(0,2))*60+Number(value.slice(3,5))
export const clock=n=>[Math.floor(n/60),n%60].map(k=>String(k).padStart(2,'0')).join(':')
export const span=({start,end})=>clock(start)+'–'+clock(end)
// Old exhibition drafts predate the timing selector.
export const fixed=t=>t.timing==='fixed'||(!t.timing&&t.event==='Выставка проектов'&&t.title==='Провести пробный запуск'&&
  t.resource==='Кабинет в среду с 15 до 16 часов.'&&t.minutes===60&&t.time==='16:00')
export const exact=t=>({date:t.date,start:toMin(t.time)-t.minutes,end:toMin(t.time)})
export const finished=t=>['ready','done'].includes(t.status)
export const today=(d=new Date())=>({date:day(d),min:d.getHours()*60+d.getMinutes()+(d.getSeconds()?1:0)})
export const weekday=date=>(new Date(date+'T12:00').getDay()+6)%7
export const regular=(p,i)=>p.schedule?.days?.[i]??{from:'08:00',to:'17:00',off:i>=5,blocks:[]}
export const onDate=(p,date)=>p.schedule?.dates?.[date]??regular(p,weekday(date))
export const overlap=(a,b)=>a.start<b.end&&b.start<a.end
export const blockTitle=b=>[b.kind,b.label].filter(Boolean).join(' · ')
export function schoolDay(p,date){
  const rule=onDate(p,date),pad=p.schedule?.buffer??0
  const off=rule.off||!!p.away?.includes(date)
  const blocks=off?[]:rule.blocks.map(b=>({...b,start:toMin(b.from),end:toMin(b.to)})).sort((a,b)=>a.start-b.start)
  return {date,off,blocks,start:toMin(rule.from),end:toMin(rule.to),
    busy:blocks.map(b=>({...b,start:b.start-pad,end:b.end+pad}))}
}
export function gaps(d,now){
  if(d.off||now?.date>d.date)return []
  let start=Math.max(d.start,now?.date===d.date?now.min:0)
  const free=[]
  for(const block of [...d.busy].sort((a,b)=>a.start-b.start)){
    if(start<Math.min(block.start,d.end))free.push({date:d.date,start,end:Math.min(block.start,d.end)})
    start=Math.max(start,block.end)
  }
  if(start<d.end)free.push({date:d.date,start,end:d.end})
  return free
}

function find(t,days,now,compact){
  if(t.declined?.includes(t.owner))return {reason:'Коллега отказался от поручения'}
  const endDay=days.find(d=>d.date===t.date)
  if(endDay.away)return {reason:'День срока отмечен как недоступный'}
  const target=exact(t)
  if(fixed(t)){
    if(endDay.off)return {reason:'В этот день у коллеги выходной'}
    if(target.start<endDay.start||target.end>endDay.end)return {reason:'Вне рабочего времени '+span(endDay)}
    const block=endDay.blocks.find(b=>overlap(b,target))
    if(block)return {reason:blockTitle(block)+' · '+span(block)}
    const busy=endDay.busy.find(b=>overlap(b,target))
    if(busy)return {reason:busy.task?'Другое поручение «'+busy.task.title+'» · '+span(busy):'Слишком близко к занятию · запас '+endDay.pad+' мин'}
    if(now&&(t.date<now.date||t.date===now.date&&target.start<now.min)&&['draft','offer'].includes(t.status))
      return {reason:'Время начала уже прошло'}
    return target
  }
  let longest=0,best,spare=Infinity
  for(const d of days){
    if(d.date>t.date)break
    for(const gap of gaps(d,now)){
      const size=Math.min(gap.end,d.date===t.date?target.end:1440)-gap.start
      if(size>=t.minutes&&size<spare){
        best={...gap,end:gap.start+t.minutes}
        if(!compact||size===t.minutes)return best
        spare=size
      }
      longest=Math.max(longest,size)
    }
  }
  return best||{reason:longest?'Самое длинное окно до срока — '+longest+' мин, нужно '+t.minutes:'До срока нет свободного окна'}
}

// Fixed intervals first, then earliest deadline. All events share one calendar.
export function timetable(p,rows,w,now){
  const days=Array.from({length:7},(_,i)=>{
    const date=day(w,i)
    return {...schoolDay(p,date),away:p.away?.includes(date),pad:p.schedule?.buffer??0}
  })
  const assignments=rows.filter(t=>t.owner===p.id&&!finished(t))
  const order=t=>['draft','offer'].includes(t.status)?(t.status==='draft'?2:1):0
  assignments.sort((a,b)=>Number(fixed(b))-Number(fixed(a))||
    (fixed(a)?order(a)-order(b):0)||(a.date+a.time).localeCompare(b.date+b.time)||
    order(a)-order(b)||b.minutes-a.minutes||a.id.localeCompare(b.id))
  function place(list,compact){
    const slots=new Map(),issues=[]
    const calendar=days.map(d=>({...d,busy:d.busy.slice()}))
    for(const t of list){
      const slot=find(t,calendar,now,compact)
      slots.set(t.id,slot)
      if(slot.reason)issues.push(t)
      else calendar[weekday(slot.date)].busy.push({...slot,task:t})
    }
    return {days:calendar,slots,issues}
  }
  let result=place(assignments,false)
  if(result.issues.length&&assignments.length>1){
    // A shorter job may fit in a later gap, freeing an early long interval.
    const cost=r=>r.issues.reduce((sum,t)=>sum+(assignments.length+1)**(2-order(t)),0)
    const retry=place(assignments,true)
    if(cost(retry)<cost(result))result=retry
    if(result.issues.some(t=>order(t)<2)){
      const protect=place([...assignments].sort((a,b)=>order(a)-order(b)),true)
      if(cost(protect)<cost(result))result=protect
    }
  }
  return result
}

// Adding an earlier deadline must not evict another task from its only window.
export function tryTask(p,t,rows,now){
  const week=monday(t.date),rest=rows.filter(x=>x.id!==t.id)
  const future=timetable(p,[...rest,{...t,owner:p.id}],week,now)
  const slot=future.slots.get(t.id)
  if(!slot||slot.reason||!future.issues.length)return slot
  const before=timetable(p,rest,week,now)
  const lost=future.issues.find(x=>!before.issues.includes(x))
  return lost?{reason:'Не останется окна для «'+lost.title+'»'}:slot
}

// Nearest possible starts on the selected date, including the edges of gaps.
export function alternatives(p,t,rows,now){
  const d=schoolDay(p,t.date)
  if(d.off||t.declined?.includes(p.id))return []
  const {days}=timetable(p,rows.filter(x=>x.id!==t.id),monday(t.date),now)
  const desired=exact(t).start
  const picks=new Set()
  for(const source of [days[weekday(t.date)],d]){
    for(const g of gaps(source,now)){
      if(g.end-g.start<t.minutes)continue
      picks.add(Math.min(g.end-t.minutes,Math.max(g.start,desired)))
    }
  }
  return [...picks].sort((a,b)=>Math.abs(a-desired)-Math.abs(b-desired))
    .map(start=>({...t,time:clock(start+t.minutes)}))
    .filter(next=>!tryTask(p,next,rows,now).reason).slice(0,3).map(exact)
}

