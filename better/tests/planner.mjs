import {test} from 'node:test'
import assert from 'node:assert/strict'
import {monday,weekTasks,minutes,demo,suggest,distribute} from '../app/plan.js'

const w='2026-12-21'
const sample=()=>demo({style:0},w)

test('Выставка. Исходный план и варианты с одной и двумя передачами',()=>{
  const s=sample()
  assert.deepEqual(s.people.map(p=>minutes(weekTasks(s,w),p.id)),[110,60,30,35])
  for(const [reserve,count,expected] of [[0,1,[90,60,50,35]],[10,2,[75,75,50,35]]]){
    const result=suggest(s,w,reserve)
    assert.equal(result.moves.length,count)
    assert.deepEqual(s.people.map(p=>result.load[p.id]),expected)
    assert.equal(expected.reduce((a,b)=>a+b),235)
  }
})
test('Согласованные поручения остаются на месте, лимиты получателей соблюдаются',()=>{
  const s=sample()
  s.tasks[3].status='active'
  s.people[1].cap=70
  assert.equal(suggest(s,w).moves.length,0)
  assert.equal(suggest(s,w).cost[0],20)
})
test('При подборе учитываются отказы и завершённые задачи',()=>{
  const s=sample()
  s.tasks[3].owner=''
  s.tasks[3].declined=[s.people[2].id]
  s.tasks[0].status='done'
  assert.equal(distribute(s,w)[0].p,undefined)
  s.tasks[3].declined=[]
  assert.equal(distribute(s,w)[0].p.id,s.people[2].id)
})
test('Подбор резервирует время на каждое новое поручение',()=>{
  const s=sample()
  s.tasks[3].owner=''
  s.tasks.push({...s.tasks[3],id:'extra'})
  assert.equal(distribute(s,w).filter(x=>x.p).length,1)
})
test('Границы недель, включая переход через Новый год',()=>{
  assert.equal(monday('2027-01-03'),'2026-12-28')
  assert.equal(weekTasks(sample(),'2026-12-28').length,0)
})

test('Недоступный день исключает коллегу из предложений',()=>{
  const s=sample()
  s.people[2].away=[s.tasks[3].date]
  assert.deepEqual(suggest(s,w).moves.map(m=>m.p.id),[s.people[1].id])
  s.tasks[3].owner=''
  assert.equal(distribute(s,w)[0].p,undefined)
})
test('Недельное исключение не меняет обычный лимит',()=>{
  const s=sample()
  s.people[1].limits={[w]:60}
  assert.equal(suggest(s,w).moves.length,1)
  assert.equal(s.people[1].cap,90)
})
test('Ротация отличает занятость на предыдущей неделе от текущего плана',()=>{
  const s=sample()
  s.tasks=[{...s.tasks[3],owner:''},{...s.tasks[3],id:'last',date:'2026-12-14',status:'done'}]
  assert.equal(distribute(s,w)[0].p.id,s.people[0].id)
  s.priority='rotation'
  assert.equal(distribute(s,w)[0].p.id,s.people[2].id)
})
test('Общая сводка скрывает личные данные и неопубликованные договорённости',async()=>{
  const {prepare}=await import('../app/edition.js')
  const s=sample()
  s.private=true
  s.tasks[0].status='active'
  s.tasks[0].issue='Личная просьба'
  const args=[{draft:'Черновик',active:'В работе'},d=>d,w]
  const shared=prepare(s,s.tasks,{audience:'team',agreed:true},...args)
  assert.equal(shared.count,1)
  assert.ok(!shared.text.includes(s.people[0].name))
  assert.ok(!shared.text.includes('Личная просьба'))
  const personal=prepare(s,s.tasks,{audience:s.people[0].id},...args)
  assert.equal(personal.count,5)
  assert.ok(personal.text.includes(s.tasks[0].allow))
})


import {timetable,span,tryTask,alternatives,schoolDay,gaps} from '../app/timetable.js'
import {repeat} from '../app/blueprints.js'
const lesson=(from,to)=>({from,to,kind:'Урок',label:'7 Б'})
const shift=(from,to,...blocks)=>({from,to,blocks,off:false})
const teacher=(rule,buffer=0)=>({id:'p',skills:[],cap:200,schedule:{days:{0:rule},dates:{},buffer}})
const job=(time,minutes,fields={})=>({id:'t',owner:'p',date:w,time,minutes,status:'draft',title:'Проверить',...fields})
test('Точное время, касание границы урока, запас и ближайшее окно',()=>{
  const p=teacher(shift('08:00','12:00',lesson('09:00','09:45')))
  const t=job('10:00',30,{timing:'fixed'})
  assert.match(tryTask(p,t,[]).reason,/Урок · 7 Б/)
  assert.equal(span(tryTask(p,{...t,time:'09:00'},[])),'08:30–09:00')
  assert.equal(span(tryTask(p,{...t,time:'10:15'},[])),'09:45–10:15')
  p.schedule.buffer=5
  assert.match(tryTask(p,{...t,time:'09:00'},[]).reason,/запас/)
  assert.equal(span(alternatives(p,t,[])[0]),'09:50–10:20')
  assert.match(tryTask(p,{...t,time:'12:05'},[]).reason,/Вне рабочего/)
})
test('Окно непрерывное, перенос на предыдущий день и недоступная дата',()=>{
  const p=teacher(shift('08:00','09:00',lesson('08:20','08:40')))
  const t=job('09:00',30)
  assert.match(tryTask(p,t,[]).reason,/20 мин/)
  t.minutes=20;t.date='2026-12-22'
  assert.equal(tryTask(p,t,[]).date,w)
  p.away=[w]
  assert.equal(tryTask(p,t,[]).date,t.date)
  p.away.push(t.date)
  assert.match(tryTask(p,t,[]).reason,/недоступный/)
})
test('Разовая замена и выходной не портят шаблон понедельника',()=>{
  const p=teacher(shift('09:00','11:00',lesson('09:00','09:45')))
  p.schedule.dates[w]=shift('14:00','16:00')
  assert.deepEqual(gaps(schoolDay(p,w)).map(span),['14:00–16:00'])
  assert.deepEqual(gaps(schoolDay(p,'2026-12-28')).map(span),['09:45–11:00'])
  assert.deepEqual(gaps(schoolDay(p,'2026-12-26')),[])
  p.schedule.days[5]=shift('11:00','12:00')
  assert.equal(gaps(schoolDay(p,'2026-12-26')).length,1)
})
test('Подбор не использует прошедшее время и не назначает дважды одно окно',()=>{
  const p=teacher(shift('08:00','09:00'))
  const t=job('09:00',45,{owner:''}),s={people:[p],tasks:[t,{...t,id:'extra'}]}
  assert.equal(distribute(s,w).filter(x=>x.p).length,1)
  assert.equal(distribute(s,w,{date:w,min:496}).filter(x=>x.p).length,0)
  assert.equal(distribute(s,w,{date:'2026-12-22',min:0}).filter(x=>x.p).length,0)
})
test('Назначение не вытесняет принятое поручение другого мероприятия',()=>{
  const p=teacher(shift('08:00','09:00'))
  const old=job('09:00',45,{id:'old',status:'active',event:'Совещание'})
  const t=job('08:30',30,{timing:'fixed',event:'Выставка'})
  const {slots,issues}=timetable(p,[old,t],w)
  assert.equal(span(slots.get('old')),'08:00–08:45')
  assert.deepEqual(issues,[t])
  assert.ok(tryTask(p,t,[old]).reason)
  for(const status of ['ready','done'])assert.equal(span(tryTask(p,t,[{...old,status}])),'08:00–08:30')
})
test('Короткую работу можно поместить во второе окно, сохранив длинное',()=>{
  const p=teacher(shift('08:00','10:00',lesson('09:00','09:40')))
  const plan=timetable(p,[job('09:59',15),job('10:00',60,{id:'long'})],w)
  assert.equal(plan.issues.length,0)
  assert.equal(span(plan.slots.get('long')),'08:00–09:00')
})
test('Перераспределение устраняет пересечение с уроком без превышения лимита',()=>{
  const p=teacher(shift('08:00','11:00',lesson('08:00','08:45')))
  const other={...teacher(shift('08:00','09:00')),id:'other'}
  const t=job('08:45',45,{timing:'fixed'}),s={people:[p,other],tasks:[t]}
  assert.equal(suggest(s,w).moves[0].p.id,'other')
  other.schedule.days[0].off=true
  assert.equal(suggest(s,w).blocked,1)
  other.schedule.days[0].off=false
  t.status='active'
  assert.equal(suggest(s,w).moves.length,0)
})
test('Повтор мероприятия и сводка сохраняют точное время без подписей уроков',async()=>{
  const {prepare}=await import('../app/edition.js')
  const s=sample()
  const t=repeat([s.tasks[5]],'2026-12-28')[0]
  assert.equal(t.timing,'fixed')
  assert.equal(t.date,'2026-12-30')
  const report=prepare(s,[t],{audience:'team'},{draft:'Черновик'},d=>d,w)
  assert.match(report.text,/15:00/)
  assert.match(report.text,/16:00/)
  assert.doesNotMatch(report.text,/Урок|класс|Методсовет/)
})

