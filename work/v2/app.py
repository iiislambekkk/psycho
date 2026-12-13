from pathlib import Path
wd=Path('work/v2')
t=(wd/'Карта.html').read_text(encoding='utf-8-sig')
qs=[l.split('|')[2] for l in (wd/'text.txt').read_text(encoding='utf-8').split('~10.')[1].split('Открытые вопросы')[0].splitlines() if l.startswith('|') and l[1].isdigit()]
assert len(qs)==10
t=t.replace('</style>','''
body{background:#edf3ff;color:#122d50}h1,h2{font-family:Cambria,Georgia,serif}
button,button:hover{background:#164ed6}button:hover{background:#0f377e}button.alt{background:#d8e6ff;color:#153969}
section{box-shadow:0 4px 23px #214ba012}
select{padding:9px;font:inherit;border:1px solid #b8caea;border-radius:6px;background:white;color:#112951;max-width:100%}
q{color:#1251de;font-weight:bold}#quiz td{text-align:center}#quiz th:first-child{width:30%}
#mark{border-left:5px solid #2159e3;padding:10px 14px;background:#eaf1ff}
#survey label{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #dde5ed;padding:7px 0;font-weight:400}
#survey select{flex-shrink:0}
@media print{section{box-shadow:none}#quizPage,#surveyPage{break-before:page}#quiz select,#survey select{display:none}#survey label{margin:2px;padding:3px}#survey label .paper{min-width:28mm;text-align:center}#survey label .paper:empty:after{content:'___'}#surveyPage textarea{display:none}h2{margin:7pt 0}#mark{font-size:11pt}#quizPage td{padding:3px}}
</style>''')
t=t.replace('</main>',"""<section id="quizPage"><h2>Проверка понимания ролей</h2>
<p>Координатор меняет порядок выступлений в пределах часа до начала выставки, даже после рассылки. Эксперт включает готовую запись, когда резерв на запуск исчерпан. Выход за пределы часа утверждает заместитель директора.</p>
<p><b>А.</b> После рассылки команды хотят поменяться местами без изменения времени.</p>
<p><b>Б.</b> Программа не запускается. Резерв исчерпан, запись есть.</p>
<p><b>В.</b> Команда просит ещё три минуты, в запасе две.</p>
<p>Кто принимает решение? К — координатор, Э — эксперт, З — заместитель директора, ? — неясно. Сначала запишите ответы по отдельности, затем внесите их в таблицу.</p>
<button id="real" class="alt">Свои ответы</button><button id="demo">Модельный пример</button>
<p id="mode" style="font-weight:700"></p>
<table id="quiz"><thead><tr><th>Участник</th><th>А</th><th>Б</th><th>В</th></tr></thead><tbody></tbody></table>
<p id="mark" aria-live="polite"></p>
</section><section id="surveyPage"><h2>Как мы договорились о поручении</h2>
<p>Добровольная анкета по одному поручению. Не указывайте имена или узнаваемые подробности. Любой вопрос можно пропустить.</p>
<p>1 — полностью не согласен, 2 — скорее не согласен, 3 — затрудняюсь ответить, 4 — скорее согласен, 5 — полностью согласен. Прочерк — такой ситуации не было.</p>
<div id="survey"></div>
<label>В какой момент вам пришлось остановиться и уточнить полномочия?<textarea></textarea></label>
<label>Какую одну фразу в поручении вы бы изменили перед следующим мероприятием?<textarea></textarea></label>
<p id="tally"></p>
<button class="alt" id="clearSurvey">Очистить анкету</button></section><button onclick="window.print()">Печать / PDF</button></main>""")
t=t.replace("resetForm(true,true)",'''const questions=QUESTIONLIST
questions.forEach((t,i)=>{
 let l=document.createElement('label');l.textContent=(i+1)+'. '+t
 let a=document.createElement('select');['','1','2','3','4','5','—'].forEach(v=>a.add(new Option(v||'…',v)));l.append(a);$('survey').append(l)
})
function report(){
 let vals=Array.from($('survey').querySelectorAll('select'),a=>a.value)
 $('tally').textContent='Ответы 1–2: '+vals.filter(x=>x==='1'||x==='2').length+'. Ответы 3: '+vals.filter(x=>x==='3').length+'. Ответы 4–5: '+vals.filter(x=>x==='4'||x==='5').length+'. Пропуски и прочерки: '+vals.filter(x=>!x||x==='—').length+'.'
}
$('survey').onchange=report
$('clearSurvey').onclick=()=>{if(confirm('Очистить ответы анкеты?')){$('surveyPage').querySelectorAll('textarea,select').forEach(a=>a.value='');report();fit()}}
let own=Array(12).fill(''),demoSet=[...'КЭЗЗЭЗКЭККЭЗ']
for(let i=0;i<4;i++){
 let r=$('quiz').tBodies[0].insertRow();r.insertCell().textContent=i+1
 for(let j=0;j<3;j++){
 let a=document.createElement('select');a.setAttribute('aria-label','Участник '+(i+1)+', случай '+'АБВ'[j])
 for(let v of ['','К','Э','З','?'])a.add(new Option(v||'…',v))
 a.onchange=()=>{own[3*i+j]=a.value;score()};r.insertCell().append(a)
 }}
const cells=[...$('quiz').querySelectorAll('select')]
function score(){
 let v=cells.map(c=>c.value);let n=v.filter(Boolean).length
 if(n<12){$('mark').textContent='Заполнено '+n+' из 12. Результат появится после последнего ответа.';return}
 let counts=[...'КЭЗ'].map((k,i)=>v.filter((x,j)=>j%3===i&&x===k).length)
 $('mark').textContent='По карте верно '+counts.reduce((a,b)=>a+b,0)+' из 12. Все четверо ответили верно в '+counts.filter(x=>x===4).length+' из 3 случаев. Верные ответы по случаям: А — '+counts[0]+', Б — '+counts[1]+', В — '+counts[2]+' из 4. Ключ: К, Э, З.'
}
function switchMode(d){$('mode').textContent=d?'Учебный пример. Все четыре ответа смоделированы.':'Самостоятельно введённые ответы'
 cells.forEach((c,i)=>{c.disabled=d;c.value=(d?demoSet:own)[i]});score()}
$('real').onclick=()=>switchMode(false);$('demo').onclick=()=>switchMode(true)
report();switchMode(false);resetForm(true,true)'''.replace('QUESTIONLIST',str(qs)))
t=t.replace("document.querySelectorAll('textarea,input').forEach","document.querySelectorAll('textarea,input,select').forEach").replace("e.textContent=t.value||'____________'","e.textContent=t.value||(t.tagName==='SELECT'?'___':'____________')").replace("if(demo){document","if(!init){own.fill('');switchMode(false);document.querySelectorAll('#survey select').forEach(a=>a.value='');report()}if(demo){document")
t=t.replace('Для сохранения выберите печать в PDF.','Для сохранения выберите печать в PDF. Она включает все четыре страницы, в том числе скрытый ответ.').replace('Пустой бланк','Очистить все поля').replace('Пример выставки','Загрузить пример выставки')
Path('Обновлённый проект/Карта.html').write_text(t,encoding='utf8')
