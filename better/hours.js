// Weekly patterns and dated exceptions use local minutes and half-open intervals.
icons.hours='M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16 M8 13v4 M12 13v4 M16 13v4'
nav.hours='Графики'
const dayNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
const kinds={lesson:'Урок',meeting:'Совещание',duty:'Дежурство',break:'Перерыв',away:'Отсутствие',busy:'Занято',free:'Доступен'}
const dayNo=d=>(dt(d).getDay()+6)%7
const clockMin=s=>/^\d{1,2}:\d\d$/.test(s)?Number(s.split(':')[0])*60+Number(s.split(':')[1]):NaN
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
const spanTime=(a,b)=>hm(a)+'–'+hm(b)
const overlaps=(a,b)=>a.start<b.end&&b.start<a.end
const eventLength=e=>e.agenda?.limit||e.duration||60
const eventGroup=e=>[...new Set([...(e.attendees||[]),...D.tasks.filter(t=>t.event===e.id&&t.onsite&&t.who&&!t.done).map(t=>t.who)])]
function busyDay(p,date,skip='',except=''){
 const blocks=(p.hours||[]).filter(b=>b.date?b.date===date:b.day===dayNo(date))
 for(const e of D.events){
  if(e.id===skip||!e.time||e.date!==date&&add(e.date,1)!==date)continue
  if(!e.attendees?.includes(p.id)&&!D.tasks.some(t=>t.id!==except&&t.onsite&&!t.done&&t.event===e.id&&t.who===p.id))continue
  const start=clockMin(e.time)-(e.date===date?0:1440),end=start+eventLength(e)
  if(end>0)blocks.push({kind:'event',title:e.name,start:Math.max(0,start),end:Math.min(1440,end)})
 }
 return blocks
}
function windowsFor(p,date,skip='',except=''){
 if(!p.hoursConfirmed)return []
 const all=busyDay(p,date,skip,except)
 let free=[]
 for(const b of all.filter(b=>b.kind==='free').sort((a,b)=>a.start-b.start)){
  const last=free.at(-1)
  if(last&&last.end===b.start)last.end=b.end
  else free.push({...b})
 }
 for(const busy of all.filter(b=>b.kind!=='free')){
  free=free.flatMap(f=>!overlaps(busy,f)?[f]:[{start:f.start,end:busy.start},{start:busy.end,end:f.end}].filter(x=>x.start<x.end))
 }
 return free
}
function presence(p,date,start,length,skip=''){
 if(!Number.isFinite(start))return {level:'unknown',text:'Уточните начало'}
 const end=start+length
 const hit=busyDay(p,date,skip).find(b=>b.kind!=='free'&&overlaps(b,{start,end}))
 if(hit)return {level:'busy',text:(hit.title||kinds[hit.kind])+' · '+spanTime(hit.start,hit.end)}
 if(!windowsFor(p,date,skip).some(b=>b.start<=start&&b.end>=Math.min(1440,end)))return {level:'unknown',text:'Доступность не подтверждена'}
 if(end>1440)return presence(p,add(date,1),0,end-1440,skip)
 return {level:'free',text:'Доступен · '+spanTime(start,end)}
}
function taskTime(p,t,reserved=[]){
 if(!p)return {level:'unknown',text:'Выберите исполнителя'}
 if(t.onsite){
  const e=eventBy(t.event)
  if(!e)return {level:'unknown',text:'Выберите мероприятие'}
  const info=presence(p,e.date,clockMin(e.time),eventLength(e),e.id)
  const slot={date:e.date,start:clockMin(e.time),end:clockMin(e.time)+eventLength(e),event:e.id}
  if(reserved.some(q=>q.date===slot.date&&q.event!==e.id&&overlaps(q,slot)))return {level:'busy',text:'Окно уже занято'}
  return {...info,slot,text:'Присутствие '+nice(e.date)+' · '+info.text}
 }
 const monday=mon(t.date)
 for(let i=0;i<=dayNo(t.date);i++){
  const date=add(monday,i)
  if(date<today)continue
  const now=new Date(), earliest=date===today?now.getHours()*60+now.getMinutes()+1:0
  for(const w of windowsFor(p,date,'',t.id)){
   let start=Math.max(w.start,earliest)
   for(const q of reserved.filter(q=>q.date===date).sort((a,b)=>a.start-b.start)){
    if(start+t.min<=q.start)break
    start=Math.max(start,q.end)
   }
   if(w.end-start>=t.min)return {level:'free',slot:{start,end:start+t.min,date},text:'Окно '+nice(date)+' · '+spanTime(start,Math.min(w.end,...reserved.filter(q=>q.date===date&&q.start>=start+t.min).map(q=>q.start)))}
  }
 }
 return {level:'unknown',text:p.hoursConfirmed?'Нет подтверждённого окна до срока':'График нужно уточнить'}
}
const scheduleLabel=info=>pill(info.text,({free:'green',busy:'red',unknown:'amber'})[info.level])
function sharedWindows(group,date,len,skip){
 if(!group.length)return []
 let ranges=[{start:0,end:1440}]
 for(const id of group){
  const free=windowsFor(person(id),date,skip)
  ranges=ranges.flatMap(r=>free.filter(f=>overlaps(r,f)).map(f=>({start:Math.max(f.start,r.start),end:Math.min(f.end,r.end)}))).filter(r=>r.end-r.start>=len)
  if(!ranges.length)break
 }
 return ranges
}
function timeRisks(){
 const signals=[]
 for(const e of D.events.filter(x=>mon(x.date)===week)){
  for(const id of eventGroup(e)){
   const info=presence(person(id),e.date,clockMin(e.time),eventLength(e),e.id)
   if(info.level!=='free')signals.push([info.level==='busy'?'red':'amber',nameOf(id)+' · '+e.name,nice(e.date)+' '+e.time+' · '+info.text,'',e.id])
  }
 }
 return signals
}
let finder=null
function setFinder(id=''){
 const e=eventBy(id)
 finder={id:e?.id||'',date:e?.date||[week,today].sort().at(-1),start:e?.time||'11:00',len:e?eventLength(e):60,
  group:e?eventGroup(e):D.staff.map(p=>p.id)}
 if(!finder.group.length)finder.group=D.staff.map(p=>p.id)
}
function openFinder(id){
 if(dlg.open)dlg.close()
 setFinder(id)
 page='hours';render();window.scrollTo(0,0)
}
function hoursPage(){
 if(!finder||finder.id&&!eventBy(finder.id))setFinder(D.events.find(x=>mon(x.date)===week)?.id||'')
 const f=finder,e=eventBy(f.id)
 f.group=[...new Set([...f.group.filter(id=>person(id)),...D.tasks.filter(t=>t.onsite&&t.event===f.id&&!t.done&&t.who).map(t=>t.who)])]
 if(e?.agenda)f.len=eventLength(e)
 const required=D.tasks.filter(t=>t.onsite&&t.event===f.id&&!t.done).map(t=>t.who)
 return `${page==='meeting'?'':`<div class="head hoursIntro"><div><h2>Общее время</h2><small>Проверяем только подтверждённые интервалы. Время на подготовку и отдых остаётся за сотрудником.</small></div>${button('editHours',icon('hours')+' Мой график','soft',myId())}</div>`}
 <section class="findBox"><div class="findFields"><label>Что планируем<select id="findEvent">${options([['','Новая встреча'],...D.events.map(x=>[x.id,x.name])],f.id)}</select></label>
 <label>Дата<input type="date" id="findDate" value="${esc(f.date)}"></label><label>Начало<input type="time" id="findStart" value="${esc(f.start)}"></label><label>Минут<input type="number" min="1" max="1440" id="findLen" value="${f.len}" ${e?.agenda?'disabled title="Лимит задаётся в программе"':''}></label></div>
 <div class="roster">${D.staff.map(p=>`<label><input data-attend="${p.id}" type="checkbox" ${f.group.includes(p.id)?'checked':''} ${required.includes(p.id)?'disabled':''}>${esc(p.name)}${required.includes(p.id)?' · очно':''}</label>`).join('')}</div>
 ${demo&&e?.id==='expo'?`<div class="row trial"><small>Проверить перенос выставки</small>${button('tryTime','11:00','quiet','11:00')}${button('tryTime','13:30','quiet','13:30')}${button('tryTime','14:00','quiet','14:00')}</div>`:''}</section>
 <div id="findResults">${findResults()}</div>`
}
function findResults(){
 const f=finder, start=clockMin(f.start),end=start+f.len
 if(!f.group.length||!f.date||!Number.isFinite(start)||!Number.isInteger(f.len)||f.len<1||f.len>1440)return summary('Выберите участников, дату и длительность от 1 до 1440 минут.','amber')
 const rows=f.group.map(person).map(p=>({p,blocks:busyDay(p,f.date,f.id),...presence(p,f.date,start,f.len,f.id)}))
 const clashes=rows.filter(r=>r.level==='busy').length,unknown=rows.filter(r=>r.level==='unknown').length
 const available=rows.length-clashes-unknown
 const windows=[]
 for(let n=0;n<7&&windows.length<5;n++){
  const d=add(f.date,n)
  if(d<today)continue
  const now=new Date()
  for(const w of sharedWindows(f.group,d,f.len,f.id)){
   const earliest=Math.max(w.start,n?0:start,d===today?now.getHours()*60+now.getMinutes()+1:0)
   if(w.end-earliest>=f.len)windows.push({d,start:earliest,end:earliest+f.len})
  }
 }
 const low=Math.min(480,Math.floor(start/60)*60),high=Math.min(1440,Math.max(1080,Math.ceil(end/60)*60))
 const pos=v=>100*(Math.min(high,Math.max(v,low))-low)/(high-low)
 const bars=rows.map(({p,blocks,text,level})=>`<div class="timeRow">
 ${button('editHours',who(p),'timeWho',p.id)}
 <div class="tracks">${blocks.filter(b=>b.start<high&&b.end>low).sort((a,b)=>Number(b.kind==='free')-Number(a.kind==='free')).map(b=>`<i class="h-${b.kind==='free'&&!p.hoursConfirmed?'unknown':b.kind}" style="left:${pos(b.start)}%;width:${pos(b.end)-pos(b.start)}%" title="${esc(b.title||kinds[b.kind])} · ${spanTime(b.start,b.end)}"></i>`).join('')}
 <span class="selectedTime ${level}" style="left:${pos(start)}%;width:${pos(end)-pos(start)}%"></span></div>
 <div class="timeStatus ${level}">${esc(text)}</div></div>`).join('')
 return `<div class="timeHero ${clashes?'clash':''}"><div><span class="eyebrow">${dayNames[dayNo(f.date)]}, ${nice(f.date)} · ${spanTime(start,end)}</span>
 <h2>${clashes?'Конфликты расписания · '+clashes:unknown?'Нужно уточнить график · '+unknown:'Время подходит всем'}</h2>
 <p>Подтвердили доступность ${available} из ${rows.length}${clashes&&unknown?' · без подтверждения '+unknown:''}</p></div>
 ${windows.length&&(clashes||unknown)?`<div><small>Ближайшее общее время</small>${windowChoice(windows[0],'lime')}</div>`:''}</div>
 <section class="teamTime"><div class="head"><h2>График на день</h2><div class="timeKey"><span>Доступны</span><span>Заняты</span><span>Нет данных</span></div></div>
 <div class="timeRow hourScale"><small>Участник</small><div>${Array.from({length:high/60-low/60+1},(_,i)=>`<span>${hm(low+i*60)}</span>`).join('')}</div><small>В выбранное время</small></div>
 ${bars}<small>Нажмите на имя, чтобы открыть график. Рамка показывает выбранное время. События и разовые ограничения имеют приоритет.</small></section>
 <section class="hoursChoices"><div class="head"><h2>Общие окна на 7 дней</h2>${leader()?button('bookTime',f.id?'Сохранить время и состав':'Создать встречу','primary'):''}</div>
 <div class="row">${windows.slice(0,5).map(w=>windowChoice(w,'soft')).join('')||'Подтверждённых окон после выбранного времени нет. Измените начало поиска или состав.'}</div>
 <small>Поиск начинается с выбранного времени. Результат учитывает графики и другие мероприятия. Согласуйте участие с коллегами.</small></section>`
}
function windowChoice(w,style){return button('tryTime',nice(w.d)+' · '+spanTime(w.start,w.end),style,w.d+'_'+hm(w.start))}
function bookTime(){
 const f=finder,e=eventBy(f.id)
 const warnings=f.group.map(person).map(p=>({p,...presence(p,f.date,clockMin(f.start),f.len,f.id)})).filter(x=>x.level!=='free')
 const text=warnings.map(x=>summary(x.p.name+' · '+x.text,x.level==='busy'?'red':'amber')).join('')
 sheet(e?'Изменить мероприятие':'Новая встреча',`<p>${esc(e?.name||'Встреча команды')} · ${labelDate(f.date)} · ${f.start} · ${f.len} мин</p>
 <p>${esc(f.group.map(nameOf).join(', '))}</p>${text}${warnings.length?'<label class="acceptRisk"><input type="checkbox" required> Оставить в плане для обсуждения с коллегами</label>':''}${e?'':field('name','Название')+field('place','Место')}`,async v=>{
  const mandatory=D.tasks.filter(t=>t.onsite&&t.event===f.id&&!t.done).map(t=>t.who)
  const obj={...e,...v,id:e?.id||uid(),type:e?.type||'Встреча',date:f.date,time:f.start,duration:f.len,attendees:f.group.filter(id=>!mandatory.includes(id)||e?.attendees?.includes(id))}
  await persist('events',obj);week=mon(f.date);setFinder(obj.id);selectedEvent=obj.id;page='events'
 },'Сохранить')
}
Object.assign(teamActions,{openFinder,bookTime,tryTime:val=>{
 const parts=val.split('_')
 finder.start=parts.pop()
 if(parts.length)finder.date=parts[0]
 render()
}})
function updateFinder(){
 const f=finder
 f.date=$('#findDate').value;f.start=$('#findStart').value;f.len=+$('#findLen').value
 f.group=[...main.querySelectorAll('[data-attend]:checked')].map(el=>+el.dataset.attend)
 $('#findResults').innerHTML=findResults()
}
document.addEventListener('input',e=>{
 if(e.target.matches('#findDate,#findStart,#findLen,[data-attend]'))updateFinder()
})
document.addEventListener('change',e=>{
 if(e.target.id==='findEvent'){setFinder(e.target.value);render()}
})
let editGrid=null
function editHours(id){
 const p=person(+id),can=leader()||p.id===myId(),mine=myId()===p.id
 const g=editGrid={p,can,rows:structuredClone(p.hours||[]),index:-1,attachment:'keep',file:p.fileName||''}
 const offline=can&&!mine&&!p.linked
 const fields=`<div class="editTime">
 <div class="blockFields">
 <label>Повтор<select id="hRepeat"><option value="weekly">Еженедельно</option><option value="once">Разово</option></select></label>
 <label id="hDayLabel">День<select id="hDay">${options([...dayNames.map((d,i)=>[i,d]),['work','Пн — Пт']],0)}</select></label>
 <label id="hDateLabel" hidden>Дата<input type="date" id="hDate" value="${week}"></label>
 <label>Начало<input type="time" id="hFrom" value="08:00"></label><label>Конец<input type="time" id="hTo" value="08:45"></label>
 <label>Занятость<select id="hKind">${options(Object.entries(kinds),'lesson')}</select></label>
 ${button('putBlock','Добавить','soft')}</div>
 ${offline?'<label class="acceptRisk"><input type="checkbox" id="verbal" '+(p.hoursConfirmed?'checked':'')+'> Сотрудник подтвердил эти часы лично или в переписке</label>':''}
 <div id="blockErrors" role="alert"></div><div id="blockOps" class="row" hidden>${button('dropBlock','Удалить интервал','red')}${button('clearBlock','Отменить правку','quiet')}</div></div>`
 sheet('График · '+p.name,`<div class="head"><small>${esc(p.role)} · ${esc(p.schedule)}</small>${pill(p.hoursConfirmed?'Подтверждён':'Ждёт подтверждения',p.hoursConfirmed?'green':'amber')}</div>
 <p class="note">Пустое время не считается свободным. ${mine?'Отметьте «Доступен» только там, где готовы взять дополнительную работу.':offline?'Отметьте доступное время со слов сотрудника.':can?'После правок доступность подтверждает сам сотрудник.':'Зелёные интервалы учитываются после подтверждения сотрудником.'} Тип занятости видит команда.</p>
 ${can?fields:''}<div id="weekGrid"></div>${can?`<details id="importHours"><summary>Прикрепить расписание · PDF, Excel или фото</summary>
 <p class="note">Один файл до 8 МБ. Его видите вы и ${mine?'руководитель':'сотрудник'}. Обработка на этом компьютере. В демо роли переключаются, используйте только примеры.</p>
 <div id="attached" class="row"></div>
 <input type="file" accept=".png,.jpg,.jpeg,.pdf,.xlsx" id="hFile" aria-label="Файл расписания">
 <div id="scanStatus" role="status"></div>
 <label>Проверьте строки перед импортом<textarea id="scanText" rows="4" placeholder="Пн 08:00–08:45 Урок&#10;Вт 11:00–12:00 Совещание"></textarea></label>
 <small>Одна строка — день недели, начало, конец и вид занятости. Импорт добавляет только занятость. Свободное время указывается вручную.</small>
 <div class="row">${button('scanPreview','Проверить строки','soft')}${button('sampleRows','Пример','quiet')}</div><div id="scanPreview"></div>
 </details>`:''}`,can?async()=>{
  if(g.reading)throw Error('Дождитесь чтения файла.')
  if(g.index!==-1||g.dirty)throw Error('Сначала добавьте интервал или отмените правку.')
  if(g.preview?.length)throw Error('Добавьте выбранные строки или отмените импорт.')
  await team('hours',p.id,{hours:g.rows,attachment:g.attachment,...offline?{confirmedOffline:$('#verbal').checked}:{}})
 }:null,mine?'Подтвердить график':'Сохранить график',true)
 dlg.classList.add('hoursDialog')
 paintWeek()
 if(can)attachmentLine()
}
dlg.addEventListener('close',()=>{if(!$('#weekGrid')||!dlg.open){dlg.classList.remove('hoursDialog');editGrid=null}})
function paintWeek(){
 const g=editGrid
 const line=(b,i)=>button('pickBlock',`<b>${hm(b.start)}</b><small>до ${hm(b.end)}</small><span>${kinds[b.kind]}</span>`,'hourChip h-'+b.kind+(g.index===i?' editing':''),i)
 const rows=g.rows.map((b,i)=>({b,i})).sort((x,y)=>x.b.start-y.b.start)
 const dates=rows.filter(x=>x.b.date).sort((x,y)=>x.b.date.localeCompare(y.b.date))
 $('#weekGrid').innerHTML=`<div class="head"><h3>Обычная неделя</h3><small>${g.can?'Нажмите интервал для изменения':''}</small></div>
 <div class="hourWeek">${dayNames.map((d,k)=>`<div><b>${d}</b>${rows.filter(x=>!x.b.date&&x.b.day===k).map(x=>line(x.b,x.i)).join('')||'<small>—</small>'}</div>`).join('')}</div>
 ${dates.length?`<h3>Разовая занятость</h3><div class="row">${dates.map(x=>`<div>${labelDate(x.b.date)}${line(x.b,x.i)}</div>`).join('')}</div>`:''}
 ${g.can&&g.file?`<div class="fileRow">${esc(g.file)} ${g.attachment==='keep'?button('getSchedule','Скачать','quiet',g.p.id):pill('После сохранения')}</div>`:''}`
}
function setRepeat(){
 const once=$('#hRepeat').value==='once'
 $('#hDayLabel').hidden=once;$('#hDateLabel').hidden=!once
 $('#hKind option[value=free]').disabled=once
 if(once&&$('#hKind').value==='free')$('#hKind').value='busy'
}
function clearBlock(){
 const g=editGrid
 g.index=-1;g.dirty=false
 $('#blockOps').hidden=true;$('#blockErrors').textContent=''
 $('[data-a=putBlock]').textContent='Добавить'
 $('#err').textContent=''
 paintWeek()
}
function insertBlocks(rows,adds){
 const next=[...rows]
 for(const b of adds){
  if(next.some(y=>y.day===b.day&&y.date===b.date&&overlaps(y,b)))throw Error((b.date||dayNames[b.day])+' · '+spanTime(b.start,b.end)+' пересекается с другим интервалом.')
  next.push(b)
 }
 if(next.length>300)throw Error('До 300 интервалов на человека.')
 return next
}
function putBlock(){
 const g=editGrid,once=$('#hRepeat').value==='once',date=$('#hDate').value
 const start=clockMin($('#hFrom').value),end=clockMin($('#hTo').value)||($('#hTo').value==='00:00'?1440:NaN),kind=$('#hKind').value,d=$('#hDay').value
 try{
  if(!(start<end)||once&&!date)throw Error('Укажите день и время окончания после начала.')
  const days=once?[dayNo(date)]:d==='work'?[0,1,2,3,4]:[+d]
  g.rows=insertBlocks(g.rows.filter((b,i)=>i!==g.index),days.map(day=>({day,start,end,kind,...once?{date}:{}})))
  clearBlock()
 }catch(e){$('#blockErrors').textContent=e.message}
}
function pickBlock(i){
 const g=editGrid
 if(!g?.can)return
 const b=g.rows[+i]
 if(!b)return
 g.index=+i;g.dirty=false
 $('#hRepeat').value=b.date?'once':'weekly'
 $('#hDay').value=b.day
 if(b.date)$('#hDate').value=b.date
 $('#hFrom').value=hm(b.start);$('#hTo').value=hm(b.end%1440);$('#hKind').value=b.kind
 setRepeat()
 $('#blockOps').hidden=false;$('[data-a=dropBlock]').hidden=false
 $('[data-a=putBlock]').textContent='Изменить'
 $('#blockErrors').textContent=''
 paintWeek();dlg.scrollTop=0
}
function attachmentLine(){
 const g=editGrid
 $('#attached').innerHTML=g.file?`<b>${esc(g.file)}</b>${button('dropFile','Открепить','quiet')}`:''
}
async function getSchedule(id){
 const file=await api('staffFile',{id:+id}),link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))],{type:'application/octet-stream'}))
 link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
document.addEventListener('input',e=>{
 if(e.target.closest('.blockFields')){
  editGrid.dirty=true;$('#blockOps').hidden=false
  $('[data-a=dropBlock]').hidden=editGrid.index<0
  if(e.target.id==='hRepeat')setRepeat()
 }
 if(e.target.id==='scanText')clearPreview()
})
Object.assign(teamActions,{editHours,putBlock,pickBlock,clearBlock,getSchedule,
 dropBlock:()=>{if(editGrid.index>=0)editGrid.rows.splice(editGrid.index,1);clearBlock()},
 dropFile:()=>{editGrid.attachment=null;editGrid.file='';$('#hFile').value='';$('#scanText').value='';$('#scanStatus').textContent='';clearPreview();attachmentLine();paintWeek()},
})
// Vendor code and language data are served only from the loopback application.
const libraryLoads={}
function localLib(name){
 return libraryLoads[name]??=new Promise((resolve,reject)=>{
  const s=document.createElement('script')
  s.src='/vendor/'+name;s.onload=resolve;s.onerror=()=>reject(Error('Не удалось загрузить модуль чтения.'))
  document.head.append(s)
 })
}
async function readPhoto(image){
 await localLib('tesseract.min.js')
 const root=location.origin+'/vendor/'
 const worker=await Tesseract.createWorker('rus',1,{workerPath:root+'worker.min.js',corePath:root+'tesseract-core-lstm.wasm.js',langPath:root.slice(0,-1),workerBlobURL:false,cacheMethod:'none'})
 try{
  await worker.setParameters({tessedit_pageseg_mode:'6'})
  return (await worker.recognize(image)).data.text
 }finally{await worker.terminate()}
}
async function readTimetable(file,ext){
 if(ext==='xlsx'){
  await localLib('excel.min.js')
  const rows=await readXlsxFile(file,{trim:true})
  const cell=v=>v instanceof Date?hm(v.getUTCHours()*60+v.getUTCMinutes()):typeof v==='number'&&v>=0&&v<1?hm(Math.round(v*1440)):String(v??'').trim()
  const matrix=rows.slice(0,400).map(r=>r.slice(0,50).map(cell))
  const header=matrix.findIndex(r=>r.filter(x=>parseDay(x)!==-1).length>=2)
  if(header===-1)return matrix.map(r=>r.join(' ')).join('\n')
  const days=matrix[header].map(parseDay)
  return matrix.slice(header+1).flatMap(r=>{
   const times=r.filter((x,i)=>days[i]===-1).join(' ')
   return r.flatMap((x,i)=>days[i]>=0&&x&&x!=='-'?[dayNames[days[i]]+' '+times+' '+x]:[])
  }).join('\n')
 }
 if(ext==='pdf'){
  const pdf=await import('/vendor/pdf.min.mjs')
  pdf.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.mjs'
  const doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useWasm:false}).promise
  try{
   const pages=[]
   for(let i=1;i<=Math.min(5,doc.numPages);i++){
    const pg=await doc.getPage(i), items=(await pg.getTextContent()).items
    let text=items.map(k=>k.str+(k.hasEOL?'\n':' ')).join('')
    if(!text.trim()){
     const view=pg.getViewport({scale:1}),viewport=pg.getViewport({scale:Math.min(3,2200/Math.max(view.width,view.height))})
     const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height
     await pg.render({canvasContext:c.getContext('2d'),viewport}).promise
     text=await readPhoto(c)
    }
    pages.push(text)
   }
   return pages.join('\n')
  }finally{await doc.destroy()}
 }
 return readPhoto(file)
}
function parseDay(s){
 const key=s.toLowerCase().replace(/[^а-яё]/g,'')
 return [['пн','понедельник','пон'],['вт','вторник'],['ср','среда'],['чт','четверг'],['пт','пятница'],['сб','суббота'],['вс','воскресенье']].findIndex(group=>group.includes(key))
}
function parseHours(s){
 const day=parseDay(s.trim().split(/\s|\d/)[0]),times=[...s.matchAll(/(?:^|\D)([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?!\d)/g)].map(x=>Number(x[1])*60+Number(x[2]))
 if(day===-1||times.length!==2||times[0]>=times[1]||/свобод|доступ|окно/i.test(s))return null
 const kind=/совещ|педсов|встреч/iu.test(s)?'meeting':/перерыв|обед/iu.test(s)?'break':/дежур/iu.test(s)?'duty':/отпуск|отсутств/iu.test(s)?'away':/занят/iu.test(s)?'busy':'lesson'
 return {day,start:times[0],end:times[1],kind}
}
function clearPreview(){editGrid.preview=[];$('#scanPreview').innerHTML='';$('#err').textContent=''}
function scanPreview(){
 const g=editGrid,lines=$('#scanText').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 const found=lines.map(parseHours).filter(Boolean)
 g.preview=found
 $('#scanPreview').innerHTML=`<p>Распознано интервалов · ${found.length}. Пропущено строк · ${lines.length-found.length}.</p>${found.map((b,i)=>`<label class="acceptRisk"><input type="checkbox" data-import-block="${i}" checked> ${dayNames[b.day]} · ${spanTime(b.start,b.end)} · ${kinds[b.kind]}</label>`).join('')}
 ${found.length?button('addImported','Добавить выбранные','soft')+button('clearPreview','Только прикрепить','quiet'):''}<p id="importError" role="alert"></p>`
}
document.addEventListener('change',async e=>{
 if(e.target.id!=='hFile'||!e.target.files.length)return
 const g=editGrid,file=e.target.files[0],ext=file.name.split('.').pop().toLowerCase()
 const status=$('#scanStatus')
 clearPreview()
 if(file.size>8*1024*1024||!['jpg','jpeg','png','xlsx','pdf'].includes(ext)){status.textContent='Выберите PDF, XLSX, PNG или JPG до 8 МБ.';e.target.value='';return}
 g.reading=true;e.target.disabled=true
 status.textContent='Читаем файл на этом компьютере…'
 $('#scanText').value=''
 try{
  const encoded=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=fail;r.readAsDataURL(file)})
  if(editGrid!==g)return
  g.attachment={name:file.name,data:encoded};g.file=file.name
  attachmentLine();paintWeek()
  const result=await readTimetable(file,ext)
  if(editGrid!==g||!g.file)return
  $('#scanText').value=result.slice(0,40000)
  status.textContent='Проверьте время и дни.'+(ext==='pdf'?' Обработаны первые пять страниц.':ext==='xlsx'?' Обработан первый лист.':'')
  scanPreview()
 }catch(err){status.textContent='Автоматическое чтение не удалось. Можно сохранить файл и внести интервалы вручную.';console.warn('Ошибка чтения',err.message)}
 finally{g.reading=false;e.target.disabled=false}
})
Object.assign(teamActions,{scanPreview,clearPreview,
 sampleRows:()=>{$('#scanText').value='Пн 08:00–08:45 Урок\nВт 11:00–12:00 Совещание';scanPreview()},
 addImported:()=>{
  const g=editGrid,blocks=[...form.querySelectorAll('[data-import-block]:checked')].map(x=>g.preview[+x.dataset.importBlock])
  try{
   if(!blocks.length)throw Error('Выберите строки.')
   g.rows=insertBlocks(g.rows,blocks);paintWeek();clearPreview()
   $('#scanStatus').textContent='Добавлено интервалов · '+blocks.length+'. Сохраните график.'
   $('#err').textContent=''
  }catch(e){$('#importError').textContent=e.message}
 }
})
function eventAttendance(e){
 const group=eventGroup(e)
 return `<div id="eventMembers">
 ${e.agenda?'<small>Лимит программы · '+eventLength(e)+' мин</small>':field('duration','Продолжительность, мин',eventLength(e),'number','required min="1" max="1440"')}
 <b>Кто должен присутствовать</b>
 <div class="roster">${D.staff.map(p=>`<label><input type="checkbox" data-member="${p.id}" ${group.includes(p.id)?'checked':''} ${D.tasks.some(t=>t.event===e.id&&t.onsite&&t.who===p.id&&!t.done)?'disabled':''}>${esc(p.name)}</label>`).join('')}</div>
 <div id="eventInfo" data-key="${esc(e.id)}"></div></div>`
}
function readAttendance(e){
 const attendees=[...form.querySelectorAll('[data-member]:checked')].filter(el=>!el.disabled||e.attendees?.includes(+el.dataset.member)).map(el=>+el.dataset.member)
 return {attendees,duration:e.agenda?eventLength(e):+form.elements.duration.value}
}
function attendanceWarnings(e){
 return eventGroup(e).map(person).map(p=>({p,...presence(p,e.date,clockMin(e.time),eventLength(e),e.id)})).filter(x=>x.level!=='free').map(r=>r.p.name+' · '+r.text)
}
function warnAttendance(e){
 const warnings=attendanceWarnings(e)
 if(warnings.length&&!confirm(warnings.join('\n')+'\nСохранить для обсуждения с коллегами?'))throw Error('Измените время или состав.')
}
function showAttendance(){
 const el=$('#eventInfo')
 if(!el)return
 const e=eventBy(el.dataset.key)||{},date=form.elements.date.value,time=form.elements.time.value
 if(!date||!time)return
 const obj={...e,...readAttendance(e),date,time}
 const issues=attendanceWarnings(obj)
 el.innerHTML=issues.length?issues.map(i=>summary(i,'amber')).join(''):eventGroup(obj).length?summary('Время подходит всем.'):'' 
}
function showTaskTime(id){
 const el=$('#taskWindow')
 if(!el)return
 if(id)el.dataset.key=id
 const v=Object.fromEntries(new FormData(form))
 el.innerHTML=v.date&&+v.min&&+v.who?scheduleLabel(taskTime(person(+v.who),{...v,id:el.dataset.key,min:+v.min,onsite:v.onsite==='yes'})):''
}
form.addEventListener('input',()=>{showTaskTime();showAttendance()})
