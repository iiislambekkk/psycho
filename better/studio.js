const stages={todo:'К выполнению',doing:'В работе',help:'Нужна помощь',done:'Готово'}
const levels={self:'Решаю сам',consult:'Обсуждаю',approve:'Согласую'}
const stage=t=>t.done?'done':stages[t.stage]&&t.stage!=='done'?t.stage:'todo'
const tones={todo:'neutral',doing:'blue',help:'amber',done:'green'}
let group='stage',undoState=null,saving=false,dragId='',busy=false,checked=false
const panel=$('#copilot'),feed=$('#turns'),ask=$('#request')
function commandBar(){
 return '<div class="command"><div class="head"><h2>'+icon('ai')+'  Что поручим команде?</h2>'+button('advisor','История диалога ↗','quiet')+'</div><div class="prompt"><textarea id="quick" rows="1" aria-label="Команда для ИИ" placeholder="Например, создай олимпиаду на пятницу и распредели подготовку"></textarea>'+button('quick',busy?'В работе…':'Выполнить ↑','primary')+'</div><div class="tags">'+['Снять перегрузку','Организовать выезд','Уточнить полномочия'].map((s,i)=>button('idea',s,'',i)).join('')+'</div><div class="sub" style="margin-top:8px">Команда меняет план сразу. В Codex передаются запрос, план и профили без поля имени. Не вводите личные сведения.</div></div>'
}
function board(){
 let data=weekly().filter(t=>!filter||t.event===filter)
 let groups=group==='stage'?Object.entries(stages):[...D.staff.map(p=>[String(p.id),p.name]),['0','Без исполнителя']]
 return '<div class="head tools"><div class="tabs">'+button('by','По статусам',group==='stage'?'on':'','stage')+button('by','По людям',group==='who'?'on':'','who')+'</div><select id="boardFilter" aria-label="Мероприятие">'+options([['','Все мероприятия недели'],...D.events.filter(e=>weekly().some(t=>t.event===e.id)).map(e=>[e.id,e.name])],filter)+'</select></div><p class="note">Перетащите карточку или выберите новое значение под ней. На вкладке «По людям» видна занятость за всю неделю.</p><div class="lanes">'+groups.map(([key,title])=>{
 let ts=data.filter(t=>(group==='stage'?stage(t):String(t.who||0))===key),p=group==='who'&&person(+key)
 return '<div class="lane" data-lane="'+key+'"><div class="head"><b>'+esc(title)+'</b>'+pill(ts.length)+'</div>'+(p?pill(load(p)+' / '+p.capacity+' мин',color(load(p),p.capacity))+bar(load(p),p.capacity):'')+ts.map(t=>{
 let a=person(t.who)
 return '<div class="ticket" draggable="true" data-ticket="'+esc(t.id)+'"><div class="head">'+pill(t.skill||'Задача',tones[stage(t)])+'<small>'+t.min+' мин</small></div><h3>'+esc(t.name)+'</h3><small>'+nice(t.date)+' · '+esc(eventBy(t.event)?.name)+'</small><p>'+esc(t.block||t.rule||'Уточните право решения')+'</p><div class="row">'+pill(levels[t.autonomy]||'Уточнить роль','purple')+(t.paired?pill('Сверено','green'):'')+(t.estimate?pill('Оценка','amber'):'')+'</div><footer class="head">'+(a?who(a):pill('Не назначено','amber'))+button('task','Открыть','quiet',t.id)+'</footer><select aria-label="Переместить поручение" data-move="'+esc(t.id)+'">'+options(groups,key)+'</select><div class="head" style="margin-top:9px">'+button('pair','Сверить роли','quiet',t.id)+button('coach','✧ ИИ','quiet',t.id)+'</div></div>'
 }).join('')+(!ts.length?'<div class="drop">Перенесите сюда задачу</div>':'')+'</div>'}).join('')+'</div>'
}
function journal(){
 return '<section><div class="head"><h2>Изменения плана</h2>'+(undoState?button('undo','↶ Отменить последнее'):'')+'</div><p class="note">Здесь видны последние 80 операций с мероприятиями и поручениями. Отмена доступна для последней операции в этой вкладке.</p>'+(D.log||[]).map(x=>'<div class="history"><small>'+esc(x.at)+'</small><b>'+esc(x.title)+'</b><p>'+esc(x.note)+'</p></div>').join('')+(!(D.log||[]).length?empty('Изменений пока нет'):'')+'</section>'
}
function mind(){
 return '<div class="steps"><section>'+pill('Роли','purple')+'<h3>Сверка ожиданий</h3><p>Сформулируйте решение независимо. Если ответы расходятся, уточните поручение до начала работы.</p></section><section>'+pill('Автономия','blue')+'<h3>Граница решения</h3><p>Педагог решает сам, обсуждает вариант или получает согласование. В карточке запишите конкретное исключение.</p></section><section>'+pill('Поддержка','green')+'<h3>Просьба о помощи</h3><p>Первый вопрос при затруднении — какой ресурс нужен? Обсудите причину отдельно, без публичной оценки коллеги.</p></section></div>'
}
function invalidate(t,old){
 if(old&&['who','rule','autonomy','name','min','date','event'].some(k=>old[k]!==t[k]))t.paired=false
 if(old&&old.min!==t.min&&!t.estimate)t.estimate=false
 if(t.done||stage(t)!=='help')t.block=''
 return t
}
async function commit(events,tasks,title,note='',undo=false){
 if(saving)throw Error('Дождитесь сохранения плана.')
 saving=true
 let base=D,previous={events:base.events,tasks:base.tasks,week},log=[{title,note,at:new Date().toLocaleString('ru')},...(base.log||[])].slice(0,80)
 try{
 if(!demo){let r=await api('planner',{events,tasks,log,v:base.v});base.v=r.v}
 Object.assign(base,{events,tasks,log})
 if(demo)remember()
 undoState=undo?null:previous
 }finally{saving=false}
}
async function undoLast(){
 let prev=undoState;if(!prev)return toast('Нет доступной отмены')
 await commit(prev.events,prev.tasks,'Отмена',D.log[0].title,true)
 week=prev.week;filter='';render();toast('Предыдущий план восстановлен')
}
async function move(id,target,kind){
 let t=taskBy(id);if(!t)return
 let x={...t}
 if(kind==='stage'){
 if(stage(t)===target)return
 if(target==='help'){
 modal('Запросить поддержку','<div class="focus">'+esc(t.name)+'</div><p class="note">Запишите препятствие и нужную помощь без личных оценок. Запись будет видна в общем плане.</p>'+field('name','Какая поддержка нужна?',t.block||'','text','required maxlength=450'),v=>persist('tasks',{...t,stage:'help',done:false,block:v.name}));return
 }
 x.stage=target;x.done=target==='done'
 }else if(kind==='who'){
 x.who=+target;if(x.who===t.who)return
 }else{x.date=target;if(x.date===t.date)return}
 let p=person(x.who),n=p?load(p,mon(x.date),id)+x.min:0
 if(kind!=='stage'&&p&&n>p.capacity){render();return toast('Превышение на '+(n-p.capacity)+' мин. Сначала освободите время.')}
 if(kind==='who'&&p&&!confirm(p.name+' · '+n+' из '+p.capacity+' мин. Передать после согласования с коллегой?')){render();return}
 await persist('tasks',x);render();toast('План обновлён. Доступна отмена.')
}
document.addEventListener('dragstart',e=>{
 let x=e.target.closest('[data-ticket]');if(!x)return;toast('Перенос: '+taskBy(x.dataset.ticket).name)
 dragId=x.dataset.ticket;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';x.classList.add('dragging')
})
const clean=()=>document.querySelectorAll('.highlight,.dragging').forEach(x=>x.classList.remove('highlight','dragging'))
document.addEventListener('dragover',e=>{
 let z=e.target.closest('[data-lane],[data-day]');if(!dragId||!z)return;e.preventDefault()
 document.querySelectorAll('.highlight').forEach(x=>x.classList.remove('highlight'));z.classList.add('highlight')
 let lanes=z.closest('.lanes');if(lanes){let r=lanes.getBoundingClientRect();if(e.clientX>r.right-48)lanes.scrollLeft+=15;if(e.clientX<r.left+48)lanes.scrollLeft-=15}
})
document.addEventListener('drop',e=>{
 let z=e.target.closest('[data-lane],[data-day]');if(!dragId||!z)return;e.preventDefault();let id=dragId;clean();dragId=''
 move(id,z.dataset.day||z.dataset.lane,z.dataset.day?'date':group).catch(fail)
})
document.addEventListener('dragend',()=>{dragId='';clean()})
function pair(id){
 let t=taskBy(id),question='Условия изменились за десять минут до начала. Что можно решить самостоятельно и к кому обратиться за пределами полномочий?'
 form.innerHTML='<div class="head"><h2>Сверка ожиданий</h2>'+button('close','✕','quiet')+'</div><div class="focus">'+esc(t.name)+'</div><div class="pair"><label>Спорная ситуация<textarea id="case">'+question+'</textarea></label><label>Ответ руководителя<textarea id="first"></textarea></label>'+button('hideFirst','Скрыть и передать коллеге →','primary')+'</div><p class="note">Исходные ответы не записываются в базу. Сохраняется только совместно выбранное правило.</p>'
 saveFn=null;dlg.showModal()
}
function second(){
 let q=$('#case').value.trim(),a=$('#first').value.trim()
 if(!q||!a)return $('#first').focus()
 let div=$('.pair');div.innerHTML='<p>'+esc(q)+'</p><label>Ответ педагога<textarea id="second"></textarea></label><button type="button" class="primary">Сопоставить ответы</button>'
 div.querySelector('button').onclick=()=>{
 let b=$('#second').value.trim();if(!b)return
 let t=taskBy(pairId)
 modal('Что нужно уточнить?','<p class="note">'+esc(q)+'</p><div class="focus"><b>Руководитель</b><p>'+esc(a)+'</p><b>Педагог</b><p>'+esc(b)+'</p></div>'+field('name','Согласованное правило',t.rule,'text','required maxlength=600')+select('autonomy','Степень самостоятельности',Object.entries(levels),t.autonomy||'consult'),v=>persist('tasks',{...t,paired:true,rule:v.name,autonomy:v.autonomy},false,true))
 }
}
let pairId=''

let conversation=[],aiReady=false
const ideas=['Сними перегрузку на открытой неделе. Передай открытые задачи подходящим коллегам, сохрани длительность и сроки.','Организуй выезд на олимпиаду. Уточни дату и условия, затем создай мероприятие и поручения.','Найди поручения без ясных границ решения и дополни правила, не меняя назначений.']
function names(s){return String(s||'').replace(/\[#(\d+)\]/g,(_,id)=>person(+id)?.name||'Участник '+id)}
function privacy(text){
 let s=text
 for(let p of [...D.staff].sort((a,b)=>b.name.length-a.name.length)){
 s=s.replaceAll(p.name,'[#'+p.id+']')
 let f=p.name.split(' ')[0];if(f.length>2&&D.staff.filter(q=>q.name.split(' ')[0]===f).length===1)s=s.replaceAll(f,'[#'+p.id+']')
 }
 return s
}
function addTurn(s,c=''){let box=document.createElement('section');box.className=c;box.textContent=s;feed.append(box);feed.scrollTop=feed.scrollHeight;return box}
async function account(){
 try{
 let a=await api('account',{}),m=$('#model');m.replaceChildren()
 $('#login').hidden=a.connected;m.hidden=!a.connected
 $('#acct').textContent=a.connected?'ChatGPT '+(a.plan||'')+' · Codex':'Требуется вход'
 for(let item of a.models)m.add(new Option(item.label,item.id))
 m.value=[localStorage.getItem('advisor-model'),'gpt-6.2-astra',a.models[0]?.id].find(x=>a.models.some(y=>x===y.id))||''
 m.onchange=()=>localStorage.setItem('advisor-model',m.value)
 aiReady=!!m.value
 }catch(e){$('#acct').textContent=e.message;aiReady=false}
}
function openAI(value=''){
 panel.hidden=false;document.body.classList.add('panel')
 if(!checked){checked=true;account()}
 if(!feed.children.length){let x=addTurn('Могу создать событие с задачами, изменить сроки или перераспределить работу. Команды меняют план сразу. Последнее изменение можно отменить.');x.insertAdjacentHTML('beforeend','<div class="tags" style="margin-top:12px">'+button('idea','Снять перегрузку','',0)+button('idea','Спланировать выезд','',1)+'</div>')}
 if(value)ask.value=value;ask.focus()
}
function closeAI(){panel.hidden=true;document.body.classList.remove('panel')}
function resetConversation(){conversation=[];feed.replaceChildren();ask.value='';closeAI()}
function canonicalDate(s){return /^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(+dt(s))&&fmt(dt(s))===s}
function projectChanges(r){
 let events=structuredClone(D.events),tasks=structuredClone(D.tasks),refs=new Map(),changes=[],anchor=null
 if(r.events.length+r.tasks.length>65)throw Error('Слишком много изменений за раз. Разделите команду.')
 for(let [kind,items,list,keys] of [['event',r.events,events,['name','date','time','type','place']],['task',r.tasks,tasks,['name','date','event','min','who','skill','rule','stage','autonomy']]]){
 let seen=new Set()
 for(let z of items){
 if(seen.has(z.id))throw Error('Задача указана дважды. Уточните команду.');seen.add(z.id)
 let fresh=/^new\d+$/.test(z.id),old=list.find(t=>t.id===z.id)
 if(!old&&!fresh)throw Error('Запись не найдена. Повторите запрос с точным названием.')
 let x=old||{id:uid()},before={...x}
 if(!old){list.push(x);if(kind==='event')refs.set(z.id,x.id)}
 for(let k of keys)if(z[k]!=null)x[k]=typeof z[k]==='string'?names(z[k].trim()):z[k]
 if(!x.name||!canonicalDate(x.date))throw Error('Нужны название и корректная дата. Уточните команду.')
 if(kind==='event'){
 x.type||='Мероприятие';x.place||='Уточнить';x.time||=''
 if(x.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))throw Error('Уточните время начала.')
 }else{
 x.event=refs.get(x.event)||x.event;x.who??=0;x.skill||='';x.rule||=''
 if(!events.some(e=>e.id===x.event)||!Number.isInteger(x.min)||x.min<1||x.min>10080||x.who&&!person(x.who))throw Error('Не удалось сопоставить мероприятие, время или сотрудника. Уточните команду.')
 if(z.stage!=null){if(!Object.hasOwn(stages,x.stage))throw Error('Неизвестный статус.');x.done=x.stage==='done'}
 if(z.autonomy!=null&&!Object.hasOwn(levels,x.autonomy))throw Error('Неизвестный уровень самостоятельности.')
 if(!old||x.min!==before.min)x.estimate=true
 invalidate(x,before)
 }
 anchor??=x.date
 changes.push({name:x.name,note:kind==='event'?nice(x.date)+' · '+x.place:(person(x.who)?.name||'Без исполнителя')+' · '+x.min+' мин · '+nice(x.date)+' · '+stages[stage(x)]+'\n'+names(z.reason)})
 }
 }
 for(let w of new Set(tasks.map(t=>mon(t.date))))for(let p of D.staff){
 let n=sum(tasks.filter(t=>mon(t.date)===w&&t.who===p.id))
 if(n>Math.max(p.capacity,load(p,w)))throw Error('У '+p.name+' возникнет перегрузка на '+(n-p.capacity)+' мин. Изменения не применены. Уточните, какие поручения можно оставить без исполнителя.')
 }
 return {events,tasks,changes,anchor}
}
async function runAI(){
 let text=ask.value.trim();if(!text||busy)return
 busy=true;ask.disabled=true;$('#go').disabled=true
 let snapshot=JSON.stringify(D),w=week,box=addTurn(text,'mine'),waiting=addTurn('Сверяю поручения и нагрузку…','wait')
 try{
 if(!aiReady)await account()
 if(!aiReady)throw Error('Проверьте вход через ChatGPT и выберите модель.')
 let safe=privacy(text)
 const safeRecord=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='string'&&['role','skills','schedule','name','rule','place','block','skill','type'].includes(k)?privacy(v):v]))
 let context={week:w,staff:D.staff.map(({name,...p})=>safeRecord(p)),events:D.events.map(safeRecord),tasks:D.tasks.map(safeRecord),history:conversation.slice(-8)}
 let result=await api('command',{text:safe,context,model:$('#model').value})
 if(snapshot!==JSON.stringify(D)||week!==w)throw Error('За время ответа изменился план. Повторите команду для новой версии.')
 let batch=projectChanges(result)
 if(batch.changes.length){
 await commit(batch.events,batch.tasks,'ИИ · '+batch.changes.length+' изм.',batch.changes.map(x=>x.name).join(', '))
 week=mon(batch.anchor);month=batch.anchor.slice(0,7)+'-01';page=result.tasks.length?'board':'date';filter='';group='stage';render()
 }
 conversation.push({request:safe,response:result.reply,questions:result.questions})
 waiting.remove();ask.value=''
 let msg=addTurn(names(result.reply))
 if(batch.changes.length){
 msg.insertAdjacentHTML('afterbegin','<h3>✓ В плане · '+batch.changes.length+' изм.</h3>')
 for(let c of batch.changes)msg.insertAdjacentHTML('beforeend','<div class="why"><b>'+esc(c.name)+'</b><small style="display:block">'+esc(c.note)+'</small></div>')
 msg.insertAdjacentHTML('beforeend',button('see','Показать план','primary')+button('undo','↶ Отменить','quiet'))
 msg.querySelector('[data-a=undo]').expected=undoState
 }
 if(result.questions.length){
 let q=addTurn('');let fields=[]
 for(let item of result.questions.slice(0,2)){
 let label=document.createElement('label');label.textContent=names(item.label);q.append(label)
 let opts=document.createElement('div');opts.className='tags';q.append(opts)
 let field=document.createElement('input');field.placeholder='Свой ответ';field.style='width:100%;margin:8px 0;padding:8px'
 for(let option of item.options.slice(0,5)){
 let b=document.createElement('button');b.textContent=names(option);b.onclick=()=>field.value=b.textContent;opts.append(b)
 }
 q.append(field);fields.push([label.textContent,field])
 }
 let b=document.createElement('button');b.className='primary';b.textContent='Ответить';q.append(b)
 b.onclick=()=>{let lines=fields.filter(x=>x[1].value.trim()).map(([k,f])=>k+' '+f.value);if(!lines.length)return fields[0][1].focus();ask.value=lines.join('\n');runAI()}
 }
 feed.scrollTop=feed.scrollHeight
 }catch(e){waiting.remove();addTurn(e.message,'warn')}
 finally{busy=false;ask.disabled=false;$('#go').disabled=false;ask.focus()}
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!dlg.open)closeAI()
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openAI()}
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&['quick','request'].includes(e.target.id)){e.preventDefault();if(e.target.id==='quick'){openAI(e.target.value);e.target.value=''}runAI()}
})

