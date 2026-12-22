import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scale,distribute,weekTasks,suggest,day,minutes,participation} from '../app/plan.js'
import {timetable} from '../app/timetable.js'
import {competition,rehearsal} from '../app/olympiad.js'
import {prepare} from '../app/edition.js'
import {project,matchTeachers} from '../app/lessons.js'

test('Размер школы можно определить автоматически или выбрать вручную',()=>{
  for(const [n,key] of [[24,'small'],[25,'medium'],[69,'medium'],[70,'large']]){
    const people=Array(n)
    assert.equal(scale({people}),key)
    assert.equal(scale({people,scale:'small'}),'small')
  }
})
test('В лицее есть одна замена и 7 вакантных постов. Имена и назначения не дублируются',()=>{
  const s=rehearsal('code'),w=s.week,copy=structuredClone(s)
  assert.equal(s.people.length,100)
  assert.equal(new Set(s.people.map(x=>x.name)).size,100)
  assert.equal(s.tasks.length,24)
  assert.equal(s.tasks.filter(t=>t.status==='done'||t.status==='active').length,16)
  const action=suggest(s,w)
  assert.equal(action.moves.length,1)
  assert.match(action.moves[0].t.title,/203/)
  assert.deepEqual(copy,s)
  for(const {t,p} of action.moves)t.owner=p.id
  const offers=distribute(s,w)
  assert.equal(offers.length,7)
  for(const {t,p} of offers)t.owner=p.id
  for(const p of s.people){
    assert.equal(timetable(p,s.tasks,w).issues.length,0)
    assert.ok(minutes(s.tasks,p.id)<=p.cap)
  }
})
test('Две параллельные трассы обслуживают разные судьи',()=>{
  const s=rehearsal('robot')
  const offers=distribute(s,s.week)
  assert.equal(offers.length,7)
  assert.ok(offers.every(x=>x.p))
  const jury=offers.filter(x=>x.t.skill==='Жюри')
  assert.equal(jury.length,2)
  assert.notEqual(jury[0].p.id,jury[1].p.id)
  assert.ok(s.tasks.filter(t=>t.zone==='Смена 2').every(t=>!t.owner))
})
test('Отклик действует в одном проекте одной недели. Отказ и отсутствие навыка важнее предпочтения',()=>{
  const week='2027-01-04'
  const people=['one','two','three'].map(id=>({id,name:id,unit:id,skills:['X'],cap:120}))
  const t={owner:'',id:'t',event:'Тур',date:week,time:'10:00',minutes:30,skill:'X',status:'draft'}
  const poll={week,event:'Тур',answers:{two:'yes',three:'no'},unit:'three'}
  const s={people,tasks:[t,{...t,id:'z',event:'Квиз'}],surveys:[poll]}
  const first=()=>distribute(s,week,null,'Тур')
  assert.equal(first().length,1)
  assert.equal(first()[0].p.id,'two')
  assert.ok(participation(s,people[2],t))
  assert.equal(participation(s,people[2],{...t,date:day(week,7)}),'')
  assert.equal(participation(s,people[2],s.tasks[1]),'')
  people[1].skills=[]
  assert.equal(first()[0].p.id,'one')
  poll.only=true
  assert.equal(first()[0].p,undefined)
  people[1].skills=['X'];people[1].cap=29
  assert.equal(first()[0].p,undefined)
})
test('Посты разных мероприятий конкурируют за одно время',()=>{
  const s=rehearsal('robot')
  s.tasks.push(...competition('code',s.week))
  const event='Турнир по робототехнике'
  const list=distribute(s,s.week,null,event)
  assert.equal(list.length,7)
  for(const {t,p} of list)t.owner=p.id
  const second=distribute(s,s.week,null,'Олимпиада по информатике')
  for(const {t,p} of second)if(p)t.owner=p.id
  for(const p of s.people)assert.equal(timetable(p,weekTasks(s,s.week),s.week).issues.length,0)
})
test('Сводка команды исключает отклики, имена и задания других команд',()=>{
  const s=rehearsal('robot')
  const r=prepare(s,s.tasks,{audience:'unit:Эксперты'},{active:'В работе',done:'Готово'},d=>d,s.week)
  assert.ok(r.text.includes('Судья трассы'))
  assert.ok(!r.text.includes('Техосмотр'))
  assert.ok(!r.text.includes('Интересно'))
  for(const p of s.people)assert.ok(!r.text.includes(p.name))
})
test('Предметные команды из Excel. Равное число занятий оставляет выбор школе',()=>{
  const entries=['Физика','Физика','Математика'].map((subject,i)=>({teacher:'Алия Омарова',subject,label:subject,date:i,from:'09:00',to:'09:45'}))
  const get=(x,enabled)=>project({people:[],tasks:[]},matchTeachers(x,[]),'add','2027-01-04',90,false,enabled).next.people[0].unit
  assert.equal(get(entries,true),'Физика')
  assert.equal(get(entries,false),undefined)
  assert.equal(get(entries.slice(1),true),undefined)
})


import {compareCases,forgetPersonal,supportText,projectTime,concentration} from '../app/conversations.js'
test('Роль и шаг проверяются отдельно. Две неопределённости не дают согласия',()=>{
  const set=(...roles)=>roles.map(role=>({role}))
  const a=set('lead','lead','teacher','unknown','teacher')
  const b=set('teacher','lead','teacher','unknown','teacher')
  assert.deepEqual(compareCases(a,b,['yes','no','yes','yes']),['role','step','same','unknown','pending'])
})
test('Поддержка привязана к исполнителю, границы полномочий к задаче',()=>{
  const t={support:'example',contact:'После урока',review:'сверено',issue:'запрос',actual:20,checked:true,allow:'обмен'}
  assert.ok(supportText(t).includes('После урока'))
  forgetPersonal(t)
  assert.deepEqual(t,{allow:'обмен'})
  assert.equal(supportText(t),'')
})
test('Для сравнения времени нужны завершённые задания с фактом',()=>{
  const rows=[{status:'done',minutes:60,actual:80},{status:'done',minutes:25},{status:'active',minutes:15,actual:12}]
  assert.deepEqual(projectTime(rows),{n:1,plan:60,actual:80})
})
test('Концентрация видна с четырёх задач, пустые места не считаются исполнителем',()=>{
  const run=(...ids)=>concentration(ids.map(owner=>({owner})))
  assert.deepEqual(run('a','a','a'),[])
  assert.deepEqual(run('a','a','',''),[['a',2]])
  assert.deepEqual(run('a','a','b','b'),[['a',2],['b',2]])
})
test('Личные условия и обсуждения не попадают в общую сводку',()=>{
  const s=rehearsal('expo')
  s.recaps=[{event:s.tasks[0].event,week:s.week,lesson:'СЕКРЕТ'}]
  for(const t of s.tasks)Object.assign(t,{status:'active',support:'example',contact:'СЕКРЕТ',review:'СЕКРЕТ',issue:'СЕКРЕТ'})
  const r=prepare(s,s.tasks,{audience:'team'},{active:'В работе'},d=>d,s.week)
  assert.equal(r.count,8)
  assert.ok(!JSON.stringify(r).includes('СЕКРЕТ'))
})

import {compareRules,simulate} from '../app/study.js'
test('Методика выставки. Строгая и расширенная трактовки расходятся ровно в одной строке',()=>{
  const strict=compareRules(false), broad=compareRules(true)
  assert.deepEqual(strict.rows.map(d=>Number(d.before)),[1,0,0,1,0,0])
  assert.deepEqual(broad.rows.map(d=>Number(d.before)),[1,1,0,1,0,0])
  assert.deepEqual([strict.initial,strict.delta,broad.initial,broad.delta],[2,'66,7',3,'50,0'])
})
test('Изменение распределения не меняет сумму минут. Резервы проверяются по людям',()=>{
  const states=[0,1,2].map(i=>simulate(i,0))
  for(const s of states)assert.deepEqual([s.total,s.spare],[235,50])
  assert.deepEqual(states.map(s=>s.load.map(x=>x.used)),[[110,60,30,35],[90,60,50,35],[75,75,50,35]])
})
test('Граница запаса эксперта зависит от передачи проверки форматов',()=>{
  assert.equal(simulate(2,15).load[1].left,0)
  assert.equal(simulate(2,20).load[1].left,-5)
  assert.equal(simulate(1,20).load[1].left,10)
  assert.equal(simulate(2,20).spare,30)
  for(let d=0;d<=30;d+=5)for(let plan=0;plan<3;plan++){
    const {load,spare,total}=simulate(plan,d)
    assert.equal(spare,load.reduce((s,p)=>s+p.left,0))
    assert.equal(total,235+d)
  }
})
