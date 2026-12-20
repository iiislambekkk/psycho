import {test} from 'node:test'
import assert from 'node:assert/strict'
import {layout,parseSheets,matchTeachers,project,defaultBells} from '../app/lessons.js'
import {tryTask} from '../app/timetable.js'

const w='2026-12-21'
const rows=(data,name='Уроки')=>({name,rows:data.map((r,i)=>[i+1,r])})
const p={id:'p',name:'Алия Омарова',skills:['Техника'],cap:45,limits:{[w]:20},away:['2026-12-22']}
const state=()=>({people:[structuredClone(p)],tasks:[]})
const main=['Учитель','День недели','Начало','Конец','Предмет']
const make=(values,people)=>matchTeachers(parseSheets([rows([main,...values])]).lessons,people)

test('Excel. Время в долях суток, несколько листов, даты и ссылки на ошибки',()=>{
  const data=parseSheets([rows([['Кафедра'],main,['Алия Омарова','Пн','0.333333333333','0.3645833333333','Биология'],['Арман Ким','Пн','09:15','08:15']]),
    rows([['Ф.И.О.','Время'],['Омарова Алия','9:10–9:55']],'Ср'),
    rows([main,['Алия Омарова','26.12.2026','08:00','08:45']])])
  assert.equal(data.lessons.length,3)
  assert.equal(data.lessons[0].from,'08:00')
  assert.equal(data.lessons[0].to,'08:45')
  assert.equal(data.lessons[1].date,2)
  assert.equal(data.lessons[2].date,'2026-12-26')
  assert.match(data.errors[0],/строка 4/)
  assert.equal(matchTeachers(data.lessons,[p]).length,1)
})
test('Excel. Сетки по учителям, по дням недели и по классам',()=>{
  const sheets=[
    rows([['Учитель','День','1','2'],['Алия Омарова','Пт','7А','8Б']]),
    rows([['День','№ урока','Арман Ким','Алия Омарова'],['Пн','1','7Б','—']]),
    rows([['Учитель','Урок','Пн','Вт'],['Арман Ким','3','6В','']]),
    rows([['День','Время','7 А','8Б'],['Чт','08:30-09:15','География\nОмарова Алия','Биология Ким А.']]),
    rows([['ФИО','Пн','Пн','Вт'],['','1','2','1'],['Алия Омарова','Математика','','Физика']])
  ]
  assert.deepEqual(sheets.map(sh=>layout(sh).mode),['across','down','days','classes','across'])
  const bells=structuredClone(defaultBells)
  bells[0]=['08:20','09:05']
  const result=parseSheets(sheets,bells)
  assert.deepEqual(result.errors,[])
  assert.equal(result.lessons.length,8)
  assert.equal(result.lessons[0].from,'08:20')
  assert.equal(result.lessons.at(-1).date,1)
  assert.equal(result.lessons[5].teacher,'Ким А.')
})
test('Excel. Неоднозначные инициалы требуют выбора, полное ФИО распознаётся',()=>{
  const other={...p,id:'q',name:'Анна Омарова'}
  const entries=[['Омарова А.','пн','8:00','8:45']]
  assert.equal(make(entries,[p,other])[0].choice,'')
  assert.equal(make(entries,[p])[0].choice,'p')
  assert.equal(make([['Омарова Алия','пн','8:00','8:45']],[p,other])[0].choice,'p')
  assert.equal(make(entries,[])[0].choice,'')
})
test('Excel. Обновление сохраняет личные параметры, ручные уроки и разовые замены',()=>{
  const s=state(),regular={from:'08:00',to:'17:00',off:false,blocks:[
    {from:'10:00',to:'10:45',kind:'Урок',label:'Ручной'},
    {from:'12:30',to:'13:00',kind:'Перерыв',label:'Обед'}]}
  s.people[0].schedule={days:{0:regular},dates:{'2026-12-28':{...regular,off:true}},buffer:5}
  const groups=make([['Омарова Алия','пн','8:00','8:45','Математика']],[p])
  const {next,stats}=project(s,groups,'add',w)
  assert.equal(stats.added,1)
  assert.equal(s.people[0].schedule.days[0].blocks.length,2)
  assert.equal(project(next,groups,'add',w).stats.duplicates,1)
  const changed=make([['Омарова Алия','вт','08:00','08:45','География']],[p])
  const updated=project(next,changed,'refresh',w).next.people[0]
  assert.deepEqual(updated.schedule.days[0],regular)
  assert.equal(updated.schedule.days[1].blocks[0].label,'География')
  assert.equal(updated.schedule.buffer,5)
  assert.ok(updated.schedule.dates['2026-12-28'].off)
  for(const key of ['limits','away','id','skills','cap'])assert.deepEqual(updated[key],p[key])
  const replaced=project(next,changed,'replace',w).next.people[0]
  assert.equal(replaced.schedule.days[0].blocks.length,1)
  assert.equal(replaced.schedule.days[0].blocks[0].kind,'Перерыв')
})
test('Excel. Двойная бронь не сохраняется даже частично, поручения перепроверяются',()=>{
  const s=state(),t={id:'task',title:'Пробный запуск',date:w,owner:p.id,status:'active',time:'08:45',minutes:30,timing:'fixed'}
  s.tasks.push(t)
  const groups=make([['Алия Омарова','Понедельник','08:00','08:45'],['Алия Омарова','Пн','08:30','09:00']],[p])
  const conflict=project(s,groups,'add',w)
  assert.equal(conflict.stats.unresolved,1)
  assert.deepEqual(conflict.next,s)
  groups[0].lessons.pop()
  const result=project(s,groups,'add',w)
  assert.equal(result.stats.conflicts,1)
  assert.match(tryTask(result.next.people[0],t,[t]).reason,/Урок/)
  assert.deepEqual(result.next.tasks,s.tasks)
})
test('Excel. Сотня сотрудников, 2500 уроков, повторный импорт без дублей',()=>{
  const values=[]
  for(let i=1;i<=100;i++)for(let d=1;d<=5;d++)for(let j=1;j<=5;j++)values.push(['Учитель '+i,String(d),String(j),'Английский язык'])
  const {lessons,errors}=parseSheets([rows([['ФИО','День','Урок','Предмет'],...values])])
  assert.equal(errors.length,0)
  const {next,stats}=project({people:[],tasks:[]},matchTeachers(lessons,[]),'add',w)
  assert.equal(stats.created,100)
  assert.equal(stats.added,2500)
  const again=project(next,matchTeachers(lessons,next.people),'add',w)
  assert.equal(again.stats.duplicates,2500)
  assert.deepEqual(again.next,next)
})
