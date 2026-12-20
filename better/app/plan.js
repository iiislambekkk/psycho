import {timetable,tryTask} from './timetable.js'
export const uid=()=>crypto.randomUUID()
export function day(date=new Date(),offset=0){
  const d=new Date(typeof date==='string'?date+'T12:00':date)
  d.setDate(d.getDate()+offset)
  return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function monday(date=day()){
  return day(date,-((new Date(date+'T12:00').getDay()+6)%7))
}
export const weekTasks=(s,w)=>s.tasks.filter(t=>monday(t.date)===w)
export const effort=t=>t.status==='done'&&t.actual!=null?t.actual:t.minutes
export const minutes=(tasks,id)=>tasks.reduce((sum,t)=>sum+(t.owner===id?effort(t):0),0)
export const matches=(p,t)=>!t.skill||p.skills.some(s=>s.toLowerCase()===t.skill.toLowerCase())
export const capacity=(p,w)=>p.limits?.[w]??p.cap
export const roster=(s,w)=>s.people.map(p=>({...p,cap:capacity(p,w)}))
export const available=(p,t)=>!p.away?.includes(t.date)&&!t.declined?.includes(p.id)
const eligible=(p,t)=>matches(p,t)&&available(p,t)
export const sizeOptions=[['auto','Автоматически по числу сотрудников'],['small','Небольшая · до 24'],['medium','Средняя · 25–69'],['large','Большая · от 70']]
export const scale=s=>s.scale&&s.scale!=='auto'?s.scale:s.people.length<25?'small':s.people.length<70?'medium':'large'
export const pollFor=(s,event,w)=>s.surveys?.find(x=>x.event===event&&x.week===w)
export const reply=(s,p,t)=>pollFor(s,t.event,monday(t.date))?.answers?.[p.id]||''
export function participation(s,p,t){
  const poll=pollFor(s,t.event,monday(t.date))
  if(!poll)return ''
  const answer=poll.answers?.[p.id]
  return answer==='no'?'Не участвует в этом проекте':poll.only&&answer!=='yes'?'Нет положительного отклика':''
}
export function preference(s,p,t){
  const poll=pollFor(s,t.event,monday(t.date))
  if(!poll)return 0
  return (poll.answers?.[p.id]==='yes'?4:0)+(poll.unit&&p.unit===poll.unit?1:0)
}
export const styles=[
  ['Демократический','Сначала предложить','Педагог может изменить условия. В план работы поручение попадёт после личного согласия.','Обсудите способ работы и подтвердите, что срок подходит.'],
  ['Директивный','Назначить по инструкции','Руководитель назначает исполнителя и задаёт обязательную точку проверки.','Действуйте по инструкции. В контрольной точке покажите промежуточный результат.'],
  ['Автономный','Передать результат','Педагог выбирает способ работы. Руководитель проверяет только итог и исключения.','Выберите способ работы самостоятельно. Передайте готовый результат к сроку.']
]
export function demo(s,w){
  s.people=[
    ['Алия Омарова','Координатор',90,'Программа,Заявки,Форматы,Связь'],
    ['Арман Ким','Технический эксперт',90,'Техника,Форматы'],
    ['Дана Ахметова','Классный руководитель',60,'Связь,Списки'],
    ['Марат Исаев','Заместитель директора',45,'Решения']
  ].map(([name,role,cap,tags])=>({id:uid(),name,role,cap,skills:tags.split(',')}))
  const bells=[['08:00','08:45'],['08:55','09:40'],['09:55','10:40'],['11:00','11:45'],['11:55','12:40'],['12:50','13:35']]
  const patterns=[
    ['0123','123','014','345','01234'],
    ['1345','012','024','0134','123'],
    ['01245','135','0123','145','012'],
    ['01','','12','','01']
  ]
  for(const [i,p] of s.people.entries()){
    const days={}
    for(const [j,lessons] of patterns[i].entries()){
      const blocks=[...lessons].map(k=>({kind:'Урок',label:(6+(Number(k)+j)%5)+' класс',from:bells[k][0],to:bells[k][1]}))
      blocks.push({kind:'Перерыв',from:'13:40',to:'14:10',label:'Обед'})
      if(i===3&&j===1)blocks.push({kind:'Совещание',from:'09:00',to:'10:00',label:'Методсовет'})
      days[j]={off:false,from:'08:00',to:'17:00',blocks}
    }
    p.schedule={days,dates:{},buffer:5}
  }
  s.tasks=[
    [0,'Составить программу выставки',35,'Программа',3,'Передать завучу ссылку на программу шести команд с указанием времени и кабинета.','Менять порядок выступлений в пределах часа.','Седьмую заявку, смену кабинета или выход за рамки часа.','Список команд и общий файл программы.','После рассылки две команды хотят поменяться местами. Длительность прежняя.'],
    [0,'Сверить заявки команд',10,'Заявки',1,'Сверить имена участников шести команд со списком.','Исправлять опечатки.','Изменение состава команд.','Реестр заявок.','Команда заменила участника. Кто утверждает список?'],
    [0,'Проверить форматы файлов',15,'Форматы',2,'Отметить для каждого из шести проектов, открывается ли файл на школьном ПК.','Запросить совместимую копию.','Замену живого показа записью.','Школьный ПК и папка с проектами.','Проект открывается только дома. Кто меняет формат показа?'],
    [0,'Сообщить время командам',20,'Связь',3,'Получить подтверждения от всех шести команд по одной ссылке.','Выбирать канал связи и напоминать лично.','Любое изменение программы.','Контакты капитанов и ссылка.','Одна команда не отвечает. Можно ли изменить её время?'],
    [0,'Собрать изменения программы',30,'Программа',3,'Свести правки в одну версию и передать её классному руководителю.','Исправлять подписи и ссылки.','Продление выступлений.','Общий файл программы.','Команде нужны ещё пять минут. Кто решает?'],
    [1,'Провести пробный запуск',60,'Техника',2,'Проверить шесть проектов и подготовить резервные записи.','Включить проверенную запись после двух минут неудачного запуска.','Действия при отсутствии записи или общем сбое.','Кабинет информатики, проектор и резервный ноутбук.','Проектор не работает у всех. Можно ли переносить показ?'],
    [2,'Уточнить состав участников',30,'Списки',1,'Передать координатору список присутствующих.','Связаться с капитанами.','Допуск дополнительной команды.','Списки классов.','Заявилась седьмая команда. Кто решает?'],
    [3,'Подтвердить кабинет и время',35,'Решения',0,'Подтвердить бронь кабинета на пятницу с 14 до 15 часов.','Выбрать доступный кабинет.','Перенос уроков с директором.','Расписание кабинетов.','Нужен другой час. Кто утверждает перенос?']
  ].map(([i,title,minutes,skill,d,outcome,allow,ask,resource,situation])=>({
    id:uid(),event:'Выставка проектов',date:day(w,d),time:d===3&&skill==='Связь'?'17:00':'16:00',
    timing:skill==='Техника'?'fixed':'flex',owner:s.people[i].id,title,minutes,skill,outcome,allow,ask,resource,situation,
    status:'draft',style:s.style,check:'В день сдачи до 12 часов подтвердить готовность ресурсов.'}))
  return s
}

// Reserve scarce skills first, then favour the lower projected utilisation.
export function distribute(s,w,now,project=""){
  const rows=weekTasks(s,w),people=roster(s,w)
  const load=Object.fromEntries(people.map(p=>[p.id,minutes(rows,p.id)]))
  const known=new Set(rows.filter(t=>t.owner).map(t=>t.owner+'|'+t.event))
  const previous=weekTasks(s,day(w,-7))
  const projected=rows.slice()
  const items=rows.filter(t=>(!project||t.event===project)&&!t.owner&&t.status==='draft')
    .map(t=>({t,options:people.filter(p=>eligible(p,t)&&!participation(s,p,t)&&load[p.id]+t.minutes<=p.cap&&!tryTask(p,t,rows,now)?.reason)}))
    .sort((a,b)=>a.options.length-b.options.length||Number(b.t.timing==='fixed')-Number(a.t.timing==='fixed')||b.t.minutes-a.t.minutes)
    .map(({t,options})=>{
      const ratio=p=>(load[p.id]+t.minutes)/p.cap
      const score=p=>{
        const reserve=Number(p.cap-load[p.id]-t.minutes<(s.reserve??10))
        const continuity=s.priority==='continuity'&&known.has(p.id+'|'+t.event)
        const rotation=s.priority==='rotation'&&previous.some(x=>x.owner===p.id&&x.skill===t.skill)
        return 8*reserve+ratio(p)-preference(s,p,t)-2*Number(continuity)+2*Number(rotation)
      }
      const p=options.filter(p=>ratio(p)<=1&&!tryTask(p,t,projected,now)?.reason).sort((a,b)=>score(a)-score(b))[0]
      if(p){projected.push({...t,owner:p.id});load[p.id]+=t.minutes;known.add(p.id+'|'+t.event)}
      let reason=''
      if(!p){
        const skilled=people.filter(x=>matches(x,t))
        const willing=skilled.filter(x=>available(x,t)&&!participation(s,x,t))
        reason=!skilled.length?'В профилях нет этого навыка':!willing.length?'Нет доступных участников с учётом отказов и откликов':
          !willing.some(x=>load[x.id]+t.minutes<=x.cap)?'Не хватает недельного лимита':'Нет подходящего окна в расписании'
      }
      return {t,p,reason,used:p&&load[p.id]}
    })
  return items.map(x=>({...x,slot:x.p&&timetable(x.p,projected,w,now).slots.get(x.t.id)}))
}

// Search skill-compatible transfers from overloaded people only. Accepted work stays fixed.
// Rank by overflow, protection of the last ten minutes, then number of handoffs.
export function suggest(s,w,reserve=s.reserve??10,now){
  const rows=weekTasks(s,w), people=roster(s,w)
  const load=Object.fromEntries(people.map(p=>[p.id,minutes(rows,p.id)]))
  const excess=()=>people.reduce((n,p)=>n+Math.max(0,load[p.id]-p.cap),0)
  const memo=new Map()
  const calendar=(p,assigned)=>{
    const key=p.id+':'+assigned.map(t=>t.id).join(',')
    if(memo.has(key))return memo.get(key)
    const result=timetable(p,assigned,w,now)
    if(memo.size<2000)memo.set(key,result)
    return result
  }
  const booked=Object.fromEntries(people.map(p=>[p.id,rows.filter(t=>t.owner===p.id)]))
  const initial=p=>calendar(p,booked[p.id]).issues
  const conflicts=new Set(people.filter(p=>initial(p).length).map(p=>p.id))
  const unwilling=rows.filter(t=>t.status==='draft'&&people.some(p=>p.id===t.owner&&participation(s,p,t)))
  const pool=rows.filter(t=>t.status==='draft'&&people.some(p=>p.id===t.owner&&(load[p.id]>p.cap||conflicts.has(p.id)||unwilling.includes(t))))
    .map(t=>[t,people.filter(p=>p.id!==t.owner&&eligible(p,t)&&!participation(s,p,t)&&load[p.id]+t.minutes<=p.cap).sort((a,b)=>preference(s,b,t)-preference(s,a,t))])
    .filter(([,ps])=>ps.length).sort(([a],[b])=>b.minutes-a.minutes)
  let best,steps=0
  const moves=[]
  function search(start,assigned){
    if(++steps>30000)return
    const blocked=people.reduce((n,p)=>n+calendar(p,assigned[p.id]).issues.length,0)
    const cost=[blocked+unwilling.filter(t=>!moves.some(m=>m.t===t)).length,excess(),people.reduce((n,p)=>n+Math.max(0,Math.min(reserve,p.cap)-Math.max(0,p.cap-load[p.id])),0),moves.length]
    if(!best||cost.some((v,i)=>v<best.cost[i]&&cost.slice(0,i).every((x,j)=>x===best.cost[j])))
      best={cost,moves:[...moves],load:{...load}}
    if(!cost[0]&&!cost[1]&&!cost[2])return
    for(let j=start;j<pool.length&&steps<=30000;j++){
      const [t,targets]=pool[j]
      for(const p of targets){
        if(steps>30000)break
        if(load[p.id]+t.minutes>p.cap)continue
        const dest=[...assigned[p.id],{...t,owner:p.id}]
        if(calendar(p,dest).issues.length)continue
        const from=assigned[t.owner].filter(x=>x!==t)
        load[t.owner]-=t.minutes
        load[p.id]+=t.minutes
        moves.push({t,p})
        search(j+1,{...assigned,[p.id]:dest,[t.owner]:from})
        moves.pop()
        load[t.owner]+=t.minutes
        load[p.id]-=t.minutes
      }
    }
  }
  search(0,booked)
  const next=rows.map(t=>{
    const move=best.moves.find(m=>m.t===t)
    return move?{...t,owner:move.p.id}:t
  })
  best.moves=best.moves.map(m=>({...m,slot:timetable(m.p,next,w,now).slots.get(m.t.id)}))
  return {...best,blocked:best.cost[0],cost:best.cost.slice(1),limited:steps>30000}
}
