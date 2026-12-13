from pathlib import Path
p=Path('better/index.html')
t=p.read_text(encoding='utf-8-sig')
t=t.replace('</style>',"""dialog{border:none;border-radius:24px;padding:26px;width:min(640px,95%);color:#152947;max-height:90dvh}dialog::backdrop{background:#11294d77;backdrop-filter:blur(4px)}dialog h2{margin:0 0 16px}dialog form{display:block;box-shadow:none;border:0;padding:0}dialog input,section input{font:inherit;padding:11px;border:1px solid #ccd8ee;border-radius:11px;width:100%;margin:4px 0 12px}dialog label{display:block;font-size:14px;font-weight:600}dialog input[type=checkbox]{width:20px;height:20px;accent-color:#315cf4;margin:0;flex-shrink:0}.person{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid #e4e9f5}.person div{flex:1;min-width:0;overflow-wrap:anywhere}.person small{display:block}.avatar{background:#e0e9ff;color:#214897;font-weight:bold;padding:10px;border-radius:16px}.row{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.row button{font-size:14px}.row .picked{background:#deebff;color:#1945d4;box-shadow:inset 0 0 0 1px #315cf4}.row input{margin-top:10px}#team{margin-bottom:6px;font-size:14px;padding:5px 12px;color:#234fb4}.assist{border-left:4px solid #315cf4;padding-left:12px;margin:12px 0}.ask b{display:block;margin-bottom:9px}.ask{box-shadow:0 6px 22px #16366908}.ask h3{font-size:15px}#members{max-height:42vh;overflow:auto}.msg{max-width:100%}.user{max-width:83%}form button{border-radius:24px}#feed{scroll-padding-bottom:12px}
@media(max-width:600px){dialog{padding:14px}.avatar{display:none}.person{gap:6px}header strong{display:none}.ask{padding:13px}header{justify-content:space-between}#feed{padding:8px 4%}}
</style>""")
t=t.replace('<div id=error','<button id=team>＋ Команда</button><div id=error')
t=t.replace('<script>',"""<dialog id="people"><button id="close" style="float:right">✕</button><h2>Команда проекта</h2>
<div id="directory"><small>Отметьте участников. При следующем сообщении в OpenAI уйдут должность, навыки, график и лимит выбранных людей без поля имени. Не указывайте личные сведения в остальных полях.</small>
<div class="row" style="margin:14px 0"><button class="active" id="add">＋ Сотрудник</button><button id="all">Выбрать доступных</button><button id="none">Снять выбор</button></div>
<input id="search" placeholder="Поиск по имени, должности или навыку"><div id="members"></div>
<button id="done" class="active" style="margin-top:14px">Готово</button></div>
<form id="profile" hidden>
<label>Имя или псевдоним<input name="nickname" required maxlength="80" placeholder="Айгуль"></label>
<label>Должность<input name="role" required maxlength="100" placeholder="Учитель информатики"></label>
<label>Навыки и опыт<input name="skills" maxlength="500" placeholder="Олимпиады, проверка техники"></label>
<label>Когда доступен и какие есть ограничения<input name="schedule" maxlength="500" placeholder="В будни после 14 часов"></label>
<label>Свободное время на проект, мин<input name="capacity" type="number" min="0" max="10080" required placeholder="60"></label>
<small>0 минут исключает из подбора. Лимит задаётся в профиле и не списывается между проектами.</small>
<div class="row" style="margin-top:16px"><button>Сохранить</button><button type="button" id="cancel">Назад</button><button type="button" id="remove" style="background:#af3535">Удалить</button></div>
</form><div class="warn" id="failure"></div></dialog>
<script>""")
t=t.replace('function choose(x)',r"""
let team=[],selected=new Set(),editing=null
const dialog=$('#people'),profile=$('#profile')
function names(text){return text.replace(/\[#(\d+)\]/g,(_,id)=>team.find(x=>x.id==id)?.name||'Участник №'+id)}
function count(){ $('#team').textContent='♧  Команда · '+selected.size+' из '+team.length+'  ＋';$('#done').textContent='Готово · '+selected.size}
function directory(){
 count();let m=$('#members');m.replaceChildren()
 for(let x of team){
 if(![x.name,x.role,x.skills].join(' ').toLowerCase().includes($('#search').value.trim().toLowerCase()))continue
 let r=el('div','',m,'person'),check=el('input','',r);check.type='checkbox';check.checked=selected.has(x.id);check.disabled=!x.capacity;check.setAttribute('aria-label',x.name)
 check.onchange=()=>{if(check.checked)selected.add(x.id);else selected.delete(x.id);count()}
 el('span',x.name.slice(0,1).toUpperCase(),r,'avatar');let info=el('div','',r);el('b',x.name,info);el('small',x.role+' · '+x.capacity+' мин',info);el('small',[x.skills,x.schedule].filter(Boolean).join(' · '),info)
 btn('Изменить',()=>edit(x),r)
 }
 if(!m.children.length)el('p',team.length?'Совпадений нет':'Добавьте первого сотрудника, чтобы получать рекомендации.',m)
}
function edit(x){
 editing=x;profile.hidden=false;$('#directory').hidden=true;$('#remove').hidden=!x
 for(let k of ['nickname','role','skills','schedule','capacity'])profile.elements[k].value=x?.[k==='nickname'?'name':k]??''
 profile.elements.nickname.focus()
}
function back(){profile.hidden=true;$('#directory').hidden=false;$('#failure').textContent='';directory()}
$('#team').onclick=()=>{if(busy)return;$('#search').value='';back();dialog.showModal()}
$('#add').onclick=()=>edit(null);$('#search').oninput=directory;$('#cancel').onclick=back
$('#all').onclick=()=>{selected=new Set(team.filter(x=>x.capacity).map(x=>x.id));directory()}
$('#none').onclick=()=>{selected.clear();directory()}
$('#close').onclick=$('#done').onclick=()=>dialog.close()
dialog.onclose=()=>{count();if(cur)draw()}
profile.onsubmit=async e=>{
 e.preventDefault();let x=Object.fromEntries(new FormData(profile))
 try{team=await api('saveStaff',{...x,id:editing?.id,name:x.nickname,capacity:Number(x.capacity)})
 let id=editing?.id??team.at(-1).id;if(Number(x.capacity))selected.add(id);else selected.delete(id)
 $('#search').value='';back()}catch(e){$('#failure').textContent=e.message}
}
$('#remove').onclick=async()=>{
 if(!confirm('Удалить профиль из общей базы? История диалогов сохранится.'))return
 try{team=await api('removeStaff',{id:editing.id});selected.delete(editing.id);back()}catch(e){$('#failure').textContent=e.message}
}
function questions(){
 if(!cur.questions?.length)return
 let s=el('section','',area,'ask');el('h3','Уточним детали',s)
 let entries=cur.questions.slice(0,2).map(q=>{
 el('b',names(q.label),s);let r=el('div','',s,'row'),field=document.createElement('input');field.placeholder='Свой ответ или пропустите';field.maxLength=500
 for(let o of q.options.slice(0,4)){
 let b=btn(names(o),()=>{field.value=o;field.oninput()},r)}
 field.oninput=()=>{for(let b of r.querySelectorAll('button'))b.classList.toggle('picked',b.textContent===names(field.value))}
 r.append(field);return [q.label,field]})
 btn('Отправить ответы',()=>{if(busy)return;let lines=entries.filter(([k,f])=>f.value.trim()).map(([k,f])=>k+' '+f.value)
 if(!lines.length){entries[0][1].focus();return}
 input.value=[input.value,...lines].filter(Boolean).join('\n');$('form').requestSubmit()},s).className='active'
}
function suggestions(){
 if(!cur.members?.length)return
 let panel=el('section','');el('h3','Кому делегировать',panel)
 el('small','Предложения по последнему запросу. После изменения команды запросите обновление. Проверьте согласие и график.',panel)
 for(let id of new Set(cur.tasks.map(x=>x.person))){
 let jobs=cur.tasks.filter(x=>x.person===id),worker=team.find(x=>x.id===id),r=el('div','',panel,'assist')
 let total=jobs.reduce((a,x)=>a+(x.minutes||0),0)
 el('b',worker?worker.name+' · '+worker.role:id?'Профиль удалён':'Требуется решение',r)
 if(worker)el('i',total+' из '+worker.capacity+' мин'+(jobs.some(x=>x.minutes==null)?' · есть задачи без оценки':''),r,total>worker.capacity?'warn':'')
 for(let j of jobs){el('div',names(j.action),r);el('small',names(j.reason),r)}
 }
}
function choose(x)""")
t=t.replace('cur=x;view=false','cur=x;selected=new Set((x?.members||[]).filter(id=>team.some(w=>w.id===id&&w.capacity)));count();view=false')
t=t.replace("el('div',m.content,n)","el('div',names(m.content),n)").replace(" if(cur.pending.length)"," suggestions();questions();if(!cur.questions?.length&&cur.pending.length)").replace(" let task=cur.tasks"," suggestions();let task=cur.tasks")
t=t.replace("el('div',t,s);return s","el('div',names(t),s);return s").replace('writeText(cur.message)','writeText(names(cur.message))')
t=t.replace("let box=el('div', '',area", "let box=el('div', '',area").replace("btn('Открыть план →'", "if(selected.size)btn('Обновить подбор',()=>{if(!busy){input.value=[input.value,'Пересмотри распределение задач по выбранной команде и объясни выбор.'].filter(Boolean).join(' ');$('form').requestSubmit()}},box);btn('Открыть план →'")
t=t.replace("$('#feed').scrollTop=view||!cur?0:$('#feed').scrollHeight","$('#feed').scrollTop=view||!cur?0:$('.msg:last-of-type')?.offsetTop||Math.max(0,Array.from(document.querySelectorAll('.msg')).at(-1).offsetTop-100)")
t=t.replace('text,id:cur?.id','text,members:[...selected],id:cur?.id').replace("api('events').then(d=>{rows=d;choose(null)})","Promise.all([api('events'),api('staff')]).then(([d,w])=>{rows=d;team=w;choose(null)})")
p.write_text(t,encoding='utf8')

