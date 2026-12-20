import {uid,weekTasks} from './plan.js'
import {regular,weekday,clock,timetable,today} from './timetable.js'

export const weekNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
export const defaultBells=['08:00','08:55','09:50','10:45','11:40','12:35','13:30','14:25','15:20','16:15','17:10','18:05','19:00','19:55'].map((from,i)=>[from,clock(525+i*55)])
const aliases={
  teacher:'учитель|педагог|фио|фиоучителя|фиопреподавателя|фиоучителей|фамилияиинициалы|фиопедагога|преподаватель|сотрудник|фиосотрудника|фамилияимяотчество|фамилияимя|teacher|мұғалім|мұғалімніңатыжөні|атыжөні',
  day:'день|деньнедели|дни|днинедели|дата|датаурока|day|date|күн|аптакүні',
  from:'начало|началоурока|времяначала|времяначалаурока|с|start|басталуы',
  to:'конец|окончание|конецурока|окончаниеурока|времяокончания|времяконца|времяокончанияурока|по|до|end|аяқталуы',
  time:'время|интервал|звонок|звонки|времяурока|time|уақыт',
  period:'номерурока|урок|№ур|№урока|№урок|номер|пара|№пары|сабақ|period|lesson',
  subject:'предмет|дисциплина|названиепредмета|наименованиепредмета|занятие|subject|пән',
  grade:'класс|классы|группа|class|grade|сынып',
  room:'кабинет|каб|аудитория|кабинет№|№кабинета|room|бөлме'
}
const clean=x=>String(x??'').trim().replace(/\s+/gu,' ')
const norm=x=>clean(x).toLowerCase().replaceAll('ё','е')
const key=x=>norm(x).replace(/[^\p{L}\d№]/gu,'')
const field=x=>Object.keys(aliases).find(k=>aliases[k].split('|').includes(key(x)))
const dayNames=['пн|понедельник|пон|дүйсенбі|mon|monday','вт|вторник|сейсенбі|tue|tuesday','ср|среда|сәрсенбі|wed|wednesday','чт|четверг|бейсенбі|thu|thursday','пт|пятница|жұма|fri|friday','сб|суббота|сенбі|sat|saturday','вс|воскресенье|жексенбі|sun|sunday']
function dayKey(x,mac,numeric=true){
  const s=norm(x),d=dayNames.findIndex(names=>names.split('|').includes(key(s)))
  if(d!==-1)return d
  if(!numeric)return null
  if(/^[1-7]$/.test(s))return +s-1
  if(/^\d{5}(?:\.0+)?$/.test(s)&&+s<75000)
    return new Date((+s-(mac?24107:25569))*86400000).toISOString().slice(0,10)
  const iso=s.replace(/^(\d\d?)[./-](\d\d?)[./-](20\d\d)$/,(_,a,b,c)=>c+'-'+b.padStart(2,'0')+'-'+a.padStart(2,'0'))
  if(/^20\d\d-\d\d-\d\d$/.test(iso)&&Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso)return iso
  return null
}
function time(value){
  const s=clean(value)
  if(/^0([,.]\d+)?$/.test(s)&&Number(s.replace(',','.'))<1)return clock(Math.round(1440*Number(s.replace(',','.'))))
  const m=s.match(/^([01]?\d|2[0-3])[:.ч]([0-5]\d)(?::00)?$/)
  return m?m[1].padStart(2,'0')+':'+m[2]:''
}
function interval(x){
  const v=clean(x).split(/\s*[-–—−]\s*/)
  return v.length===2&&time(v[0])&&time(v[1])?v.map(time):null
}
function period(x){
  const n=norm(x).match(/^(?:урок\s*|№\s*)?(\d{1,2})(?:\s*(?:урок|пара))?$/)?.[1]
  return n&&+n>0&&+n<=14?+n:0
}
const isGrade=x=>/^(?:[1-9]|1[0-2])\s*[-"«]?\s*[\p{L}]["»]?$/iu.test(clean(x))
export function layout(sheet){
  const fallback={mode:'list',index:0,cols:{}}
  let score=0,best=fallback
  const namedDay=dayKey(sheet.name,false,false)
  for(const [i,[,row]] of sheet.rows.slice(0,45).entries()){
    const cols={}
    row.forEach((v,j)=>{const f=field(v);if(f!=null&&cols[f]==null)cols[f]=j})
    if(cols.period==null&&cols.time==null&&cols.from==null&&row.some(v=>clean(v)==='№'))cols.period=row.findIndex(v=>clean(v)==='№')
    const hasTime=cols.time!=null||cols.period!=null||cols.from!=null&&cols.to!=null
    const hasDay=cols.day!=null||namedDay!=null
    const extra=row.map((v,j)=>[v,j]).filter(([v,j])=>clean(v)&&!field(v)&&key(v)!=='№'&&!Object.values(cols).includes(j))
    let mode='list',points=0,slots=[]
    if(cols.teacher!=null){
      points=2+Number(hasDay)+Number(hasTime)
      if(hasTime&&hasDay)points+=5
      else{
        const upper=sheet.rows[i-1]?.[1]||[]
        slots=extra.map(([v,j])=>({j,when:v,d:dayKey(upper[j],false,false)}))
          .filter(x=>(hasDay||x.d!=null)&&(period(x.when)||interval(x.when)))
        if(slots.length){mode='across';points=8}
        else if(hasTime){
          slots=extra.map(([v,j])=>({j,d:dayKey(v,false,false)})).filter(x=>x.d!=null)
          if(slots.length){mode='days';points=8}
        }
      }
    }else if(hasTime&&hasDay&&extra.length){
      mode=extra.every(([v])=>isGrade(v))?'classes':'down'
      slots=extra.map(([name,j])=>({name,j}))
      points=7
    }
    if(cols.teacher==null&&i>0){
      const upper=sheet.rows[i-1][1],teacher=upper.findIndex(v=>field(v)==='teacher')
      const grid=extra.map(([v,j])=>({j,when:v,d:dayKey(upper[j],false,false)})).filter(x=>x.d!=null&&(period(x.when)||interval(x.when)))
      if(teacher>=0&&grid.length){mode='across';points=8;slots=grid;cols.teacher=teacher}
    }
    if(points>score){score=points;best={mode,index:i,cols,slots}}
  }
  return best
}
function classCell(v){
  const lines=v.trim().split(/\n|;/).map(clean).filter(Boolean)
  const initials=v.match(/\p{Lu}[\p{L}-]+\s+\p{Lu}\s*\.\s*(?:\p{Lu}\s*\.)?/u)?.[0]
  if(initials)return [initials,clean(v.replace(initials,''))]
  if(lines.length===2)return [lines[1],lines[0]]
  return ['',v]
}
export function parseSheets(sheets,bells=defaultBells){
  const lessons=[],errors=[],numbers=new Set()
  for(const sheet of sheets){
    const {mode,index,cols,slots}=sheet.mapping??layout(sheet)
    const namedDay=dayKey(sheet.name,false,false)
    let lastDay=null
    for(const [n,row] of sheet.rows.slice(index+1)){
      const get=f=>clean(row[cols[f]])
      const ref=sheet.name+' · строка '+n
      if(get('day')&&field(get('day'))==='day'||field(get('teacher'))==='teacher')continue
      if(get('day'))lastDay=dayKey(get('day'),sheet.mac)
      const d=cols.day==null?namedDay:lastDay
      const add=(teacher,date,label,when)=>{
        teacher=clean(teacher);label=clean(label)
        let pair=interval(when??get('time'))
        if(!when&&!pair&&get('from')&&get('to'))pair=[time(get('from')),time(get('to'))]
        const num=period(when??(get('period')||get('time')))
        if(!pair&&num){numbers.add(num);pair=bells[num-1]}
        const bad=!teacher||teacher.length>120||!/\p{L}/u.test(teacher)||teacher.includes('#ERROR!')?'Проверьте ФИО':
          date==null?'Не распознан день недели или дата':
          !pair?.[0]||!pair[1]||pair[0]>=pair[1]||pair[1]>'23:59'?'Проверьте время или номер урока':
          label.includes('#ERROR!')?'Ошибка в ячейке Excel':''
        if(bad){errors.push(ref+' · '+bad+(teacher?' · '+teacher:''));return}
        lessons.push({teacher,subject:mode==='list'?get('subject'):'',date,from:pair[0],to:pair[1],label:label.slice(0,160),ref})
        if(lessons.length>15000)throw Error('Больше 15 000 занятий. Выберите меньше листов.')
      }
      if(mode==='list'){
        if(!Object.values(cols).some(j=>clean(row[j])))continue
        add(get('teacher'),d,[get('subject'),get('grade'),get('room')&&'каб. '+get('room')].filter(Boolean).join(' · '))
      }else for(const slot of slots){
        const value=row[slot.j]??''
        if(!clean(value)||/^[-—–]+$/.test(clean(value)))continue
        if(mode==='classes'){
          const [teacher,subject]=classCell(value)
          add(teacher,d,subject+' · '+slot.name)
        }else if(mode==='down')add(slot.name,d,value)
        else add(get('teacher'),slot.d??d,value,slot.when)
      }
    }
  }
  return {lessons,errors,numbers:[...numbers].sort((a,b)=>a-b)}
}

const tokens=name=>norm(name).split(/[^\p{L}\d-]+/u).filter(Boolean)
const nameKey=name=>tokens(name).sort().join(' ')
function possible(a,b){
  const left=tokens(a),right=tokens(b)
  if(!left.some(k=>k.length>1&&right.includes(k)))return false
  return left.every(k=>right.some(l=>l===k||k.length===1&&l.startsWith(k)||l.length===1&&k.startsWith(l)))
    ||right.every(k=>left.includes(k))||left.filter(k=>k.length>1).every(k=>right.includes(k))
}
export function matchTeachers(lessons,people){
  const byName=new Map()
  for(const lesson of lessons){
    const key=nameKey(lesson.teacher)
    if(!byName.has(key))byName.set(key,{name:lesson.teacher,key,lessons:[],newId:uid()})
    byName.get(key).lessons.push(lesson)
  }
  if(byName.size>600)throw Error('Получилось больше 600 имён. Проверьте столбец с ФИО.')
  return [...byName.values()].map(g=>{
    const exact=people.filter(p=>nameKey(p.name)===g.key)
    const candidates=exact.length?exact:people.filter(p=>possible(g.name,p.name))
    const short=tokens(g.name).length<2||tokens(g.name).some(k=>k.length===1&&/\p{L}/u.test(k))
    const parts=tokens(g.name)
    const initials=parts.filter(x=>x.length===1)
    const family=parts.filter(x=>x.length>1)
    const sure=family.length===1&&initials.length&&candidates.length===1&&(()=>{
      const parts=tokens(candidates[0].name).filter(x=>x!==family[0])
      return parts.length>=initials.length&&initials.every((v,i)=>parts[i].startsWith(v))
    })()
    const choice=exact.length===1?exact[0].id:sure?candidates[0].id:short||candidates.length?'':'new'
    return {...g,choice,candidates}
  }).sort((a,b)=>Number(!!a.choice)-Number(!!b.choice)||a.name.localeCompare(b.name,'ru',{numeric:true}))
}

// The preview owns a separate state. A teacher is imported atomically across sheets.
export function project(s,groups,mode,w,cap=90,extend=false,bySubject=false){
  const next=structuredClone(s),targets=new Map(),results=new Map()
  const stats={added:0,created:0,updated:0,removed:0,duplicates:0,skipped:0,unresolved:0,conflicts:0,exceptions:0}
  const rows=weekTasks(s,w),now=today()
  for(const g of groups){
    if(g.choice==='skip'){stats.skipped+=g.lessons.length;continue}
    if(!g.choice){stats.unresolved++;continue}
    const id=g.choice==='new'?g.newId:g.choice
    if(!targets.has(id))targets.set(id,[])
    targets.get(id).push(g)
  }
  for(const [id,group] of targets){
    const isNew=group[0].choice==='new'
    const person=isNew?{id,name:group[0].name,role:'Учитель',skills:[],cap}:next.people.find(p=>p.id===id)
    if(!person)throw Error('Состав коллектива изменился. Откройте файл повторно.')
    if(isNew&&bySubject){
      const count=new Map()
      for(const x of group[0].lessons)if(x.subject)count.set(x.subject,(count.get(x.subject)||0)+1)
      const rank=[...count].sort((a,b)=>b[1]-a[1])
      if(rank.length&&rank[0][1]!==rank[1]?.[1])person.unit=rank[0][0].slice(0,65)
    }
    const schedule=structuredClone(person.schedule??{days:{},dates:{},buffer:0})
    const p={...person,schedule},report={added:0,removed:0,duplicates:0,notes:[],issues:[],exceptions:0}
    for(const g of group)results.set(g.key,report)
    const incoming=group.flatMap(g=>g.lessons)
    const weekdays=incoming.some(x=>typeof x.date==='number')
    const dates=new Set(incoming.filter(x=>typeof x.date==='string').map(x=>x.date))
    if(weekdays)report.exceptions=Object.keys(schedule.dates).filter(d=>!dates.has(d)).length
    function clear(rule){
      if(mode==='add')return
      const old=rule.blocks.length
      rule.blocks=rule.blocks.filter(b=>b.kind!=='Урок'||mode==='refresh'&&!b.excel)
      report.removed+=old-rule.blocks.length
    }
    if(weekdays)Object.values(schedule.days).forEach(clear)
    // Date overrides are independent snapshots. Seed from the updated regular day.
    for(const x of incoming.sort((a,b)=>Number(typeof a.date==='string')-Number(typeof b.date==='string'))){
      const once=typeof x.date==='string',day=once?weekday(x.date):x.date
      const table=once?schedule.dates:schedule.days
      if(!table[x.date])table[x.date]=structuredClone(regular(p,day))
      const rule=table[x.date]
      if(once&&dates.delete(x.date))clear(rule)
      const hit=rule.blocks.find(b=>x.from<b.to&&b.from<x.to)
      if(hit){
        if(hit.kind==='Урок'&&hit.from===x.from&&hit.to===x.to&&norm(hit.label)===norm(x.label)){
          report.duplicates++;continue
        }
        report.issues.push(x.ref+' · '+(once?x.date:weekNames[day])+' '+x.from+'–'+x.to+' · пересечение с «'+[hit.kind,hit.label].filter(Boolean).join(' · ')+'»')
        continue
      }
      if(rule.off||x.from<rule.from||x.to>rule.to){
        if(!extend&&person.schedule&&(once?person.schedule.dates[x.date]||person.schedule.days[day]:person.schedule.days[day])){
          report.issues.push(x.ref+' · '+(once?x.date:weekNames[day])+' '+x.from+'–'+x.to+' · вне рабочего дня')
          continue
        }
        if(!report.notes.includes('Изменятся рабочие часы'))report.notes.push('Изменятся рабочие часы')
        if(rule.off){rule.from=x.from;rule.to=x.to}
        rule.off=false
        if(x.from<rule.from)rule.from=x.from
        if(x.to>rule.to)rule.to=x.to
      }
      rule.blocks.push({from:x.from,to:x.to,kind:'Урок',label:x.label,excel:true})
      rule.blocks.sort((a,b)=>a.from.localeCompare(b.from))
      report.added++
    }
    if(report.issues.length){stats.unresolved+=group.length;continue}
    if(report.exceptions)report.notes.push('Сохранятся отдельные даты · '+report.exceptions)
    const after=timetable(p,rows,w,now).issues
    for(const t of after)report.notes.push('Проверьте поручение «'+t.title+'»')
    stats.conflicts+=after.length
    for(const k of ['added','removed','duplicates','exceptions'])stats[k]+=report[k]
    if(isNew){next.people.push(p);stats.created++}
    else if(report.added||report.removed){person.schedule=schedule;stats.updated++}
  }
  return {next,results,stats}
}
