from pathlib import Path
p=Path('better/balance.html')
s=Path('work/prestudio/balance.html').read_text(encoding='utf-8-sig')
s=s.replace('</style>','@@studio.css\n</style>').replace('<script>',"""<div id="copilot" hidden>
<header><div class="head"><h2>✧ Советник</h2><div> <button class="quiet" data-a="clearAI">Новый диалог</button><button data-a="see">✕</button></div></div>
<div class="head"><small id="acct">Проверяю подключение…</small><select id="model" aria-label="Модель" hidden></select><button id="login" data-a="login" hidden>Sign in with ChatGPT</button><button class="quiet" data-a="check">↻</button></div></header>
<div id="turns" aria-live="polite"></div><footer><small id="scope"></small><div class="prompt"><textarea rows="3" id="request" placeholder="Что изменить в плане?"></textarea><button class="primary" data-a="go" id="go" title="Выполнить">↑</button></div><small>Запрос, план и рабочие профили без поля имени передаются в Codex. Не вводите личные данные. Проверяйте назначения.</small></footer></div>
<script>""")
s=s.replace("const nav={overview:'Обзор',","icons.board='M3 4h18v16H3z M9 4v16 M15 4v16 M5 8h2 M11 8h2 M17 8h2';icons.journal='M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5'\nconst nav={overview:'Обзор',board:'Доска',journal:'Журнал',")
s=s.replace("risk:'Риски'}","risk:'Риски',journal:'Журнал'}").replace("board:'Доска',journal:'Журнал',","board:'Доска',")
s=s.replace("event:'expo',done:false","event:'expo',stage:i===0||i===5?'doing':'todo',autonomy:['self','approve','consult','self','consult','self','self','approve'][i],done:false")
s=s.replace("for(let t of ts.filter(x=>!x.done)){","""for(let t of ts.filter(x=>!x.done)){
 if(stage(t)==='help')out.push(['amber','Запрос поддержки · '+t.name,t.block||'Обсудите необходимый ресурс наедине.',t.id])""")
s=s.replace("""'<div class="day" style=""","""'<div class="day" data-day="'+day+'" style=""").replace("t.done?'neutral':'green',t.id)).join","""t.done?'neutral':'green',t.id).replace('<button','<button draggable="true" data-ticket="'+esc(t.id)+'"')).join""")
s=s.replace("button('advisor',icon('ai')+'Советник ИИ','purple')","button('advisor',icon('ai')+'ИИ · Команда','purple')+(undoState?button('undo','↶ Отменить шаг','quiet'):'')")
s=s.replace("main.innerHTML='<div","""$('#scope').textContent=(demo?'Демо':'Рабочая база')+' · неделя с '+nice(week)
 main.innerHTML='<div""")
s=s.replace("""button('staff',icon('people')+' Сотрудник')""","""button('advisor',icon('ai')+' Советник','purple')+button('staff',icon('people')+' Сотрудник')""")
s=s.replace("(page==='date'?'':","(page==='overview'?commandBar():'')+(page==='date'||page==='journal'?'':")
s=s.replace("({overview,people,date:calendar,tasks,chart:compare,risk:()=>'<section>", "({overview,board,journal,people,date:calendar,tasks,chart:compare,risk:()=>mind()+'<section style=\"margin-top:16px\">")
s=s.replace("+'<div class=\"duo\">' +field", "+'<div class=\"duo\">' +field")
s=s.replace("+field('rule','Что решает", """+'<div class="duo">'+select('autonomy','Самостоятельность',Object.entries(levels),t.autonomy||'consult')+select('stage','Статус',Object.entries(stages),stage(t))+'</div>'+field('block','Препятствие при запросе помощи',t.block,'text','maxlength=450')+field('rule','Что решает""")
s=s.replace("done:!!t.done","done:x.stage==='done',estimate:false").replace("await persist('tasks',obj);week=mon(obj.date);page='tasks';filter=obj.event","let fromBoard=page==='board';await persist('tasks',obj);week=mon(obj.date);page=fromBoard?'board':'tasks';filter=fromBoard?'':obj.event")
s=s.replace("async function changeStaff(p,del=false){","async function changeStaff(p,del=false){\n undoState=null")
s=s[:s.index('async function persist(')]+"""async function persist(key,obj,del=false,paired=false){
 let old=D[key].find(z=>z.id===obj.id)
 if(key==='tasks'&&!paired)invalidate(obj,old)
 let list=del?D[key].filter(z=>z.id!==obj.id):old?D[key].map(z=>z.id===obj.id?obj:z):[...D[key],obj]
 let note=key==='tasks'?[(old&&old.who!==obj.who?(person(old.who)?.name||'Без исполнителя')+' → ': '')+(person(obj.who)?.name||'Без исполнителя'),stages[stage(obj)],nice(obj.date),obj.min+' мин'].join(' · '):nice(obj.date)
 await commit(key==='events'?list:D.events,key==='tasks'?list:D.tasks,(paired?'Сверка ролей':del?'Удалено':old?'Изменено':'Добавлено')+' · '+obj.name,note)
}
"""+s[s.index('function finish()'):]
s=s.replace("e.preventDefault();let b=form","e.preventDefault();if(!saveFn)return;let b=form")
s=s.replace("document.onchange=e=>{","document.onchange=e=>{if(e.target.dataset.move)return move(e.target.dataset.move,e.target.value,group).catch(fail);if(e.target.id==='boardFilter'){filter=e.target.value;render();return}")
s=s.replace("if(a==='menu')","""if(saving)return
 if(a==='see')return closeAI()
 if(a==='check')return account()
 if(a==='login'){await api('login',{});toast('Завершите вход и нажмите ↻');return}
 if(a==='advisor')return openAI()
 if(a==='coach')return openAI('Разбери ситуацию по задаче «'+taskBy(id).name+'». Как обсудить границы решения и возможную перегрузку без давления? План не меняй.')
 if(a==='quick'){openAI($('#quick').value);$('#quick').value='';return runAI()}
 if(a==='go')return runAI()
 if(a==='idea')return openAI(ideas[+id])
 if(a==='clearAI'){if(!busy){resetConversation();openAI()}return}
 if(a==='undo'){if(b.expected&&b.expected!==undoState)return toast('После этой команды план уже менялся.');await undoLast();if(!panel.hidden)addTurn('Последнее изменение отменено.');return}
 if(a==='pair'){pairId=id;return pair(id)}
 if(a==='hideFirst')return second()
 if(a==='by'){group=id;render();return}
 if(['demo','reset'].includes(a)){if(busy)return toast('Дождитесь ответа ИИ');undoState=null;resetConversation()}
 if(a==='menu')""")
s=s.replace("if(a==='toggle'){let t=taskBy(id);await persist('tasks',{...t,done:!t.done})}","if(a==='toggle'){let t=taskBy(id);return move(id,t.done?'todo':'done','stage')}")
s=s[:s.index(" if(a==='advisor'){")]+""" render()
 }catch(err){fail(err)}
}
@@studio.js
api('planner').then(x=>{D=real=x;render();if(location.pathname==='/advisor')openAI()}).catch(fail)
</script></html>"""
p.write_text(s,encoding='utf8')

