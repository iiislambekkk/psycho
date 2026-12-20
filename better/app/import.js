import {layout,parseSheets,matchTeachers,project,defaultBells,weekNames} from './lessons.js'

const formats={list:'Список уроков',across:'Учителя в строках',down:'Учителя в столбцах',days:'Дни в столбцах',classes:'Классы в столбцах'}
const fields={teacher:'Учитель',day:'День или дата',from:'Начало',to:'Окончание',time:'Интервал',period:'№ урока',subject:'Предмет',grade:'Класс',room:'Кабинет'}
const summary=(n,label)=>`<div><b>${n}</b><small>${label}</small></div>`

export function openImport({s,w,token,modal,popup,save,toast,e,ico,icons,period}){
  let sheets=[],filename='',parsed,groups=[],mode='add',cap=90,approved=false,query='',filter='',bells=structuredClone(defaultBells)
  let channel,extend=false,bySubject=false
  const $=sel=>modal.querySelector(sel)
  const options=(items,current)=>items.map(([k,label])=>`<option value="${e(k)}" ${String(k)===String(current)?'selected':''}>${e(label)}</option>`).join('')
  const act=(key,label,icon='',cls='',i='')=>`<button type="button" data-import="${key}" data-i="${i}" class="${cls}">${ico(icon)}${label}</button>`
  function page(title,step,content){
    popup(title,`<div class="importer"><div class="importSteps">${['Файл Excel','Столбцы и звонки','Проверка'].map((name,i)=>`<span class="${step===i?'here':''}">${i+1}. ${name}</span>`).join('')}</div>${content}</div>`,true)
    modal.classList.add('xlsx')
    $('.importer').onclick=click
    $('.importer').onchange=change
  }
  function start(){
    page('Импорт расписания',0,`<label class="dropZone">${ico('file-spreadsheet')}<strong>Перетащите расписание сюда</strong>
      <small>Общая книга Excel в формате .xlsx до 10 МБ</small><span>Выбрать файл</span><input type="file" accept=".xlsx" id="excelFile"></label>
      <div id="importStatus" role="status"></div>
      <div class="spread"><strong>Одна строка на каждый урок</strong><a href="/example.xlsx" download="Расписание.xlsx">${ico('download')}Скачать пример</a></div>
      <div class="tableScroll"><table><thead><tr>${['Учитель','День недели','Начало','Окончание','Предмет','Класс'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead>
      <tbody><tr><td>Алия Омарова</td><td>Понедельник</td><td>08:00</td><td>08:45</td><td>Математика</td><td>5 А</td></tr>
      <tr><td>Арман Ким</td><td>Понедельник</td><td>08:55</td><td>09:40</td><td>Информатика</td><td>7 Б</td></tr></tbody></table></div>
      <p>Можно загрузить и сетку с учителями в строках или столбцах. Если указаны только номера уроков, проверьте время звонков на следующем шаге.</p>
      <small class="line">${ico('shield-check')}Книга обрабатывается на этом компьютере. В базу попадут только подтверждённые изменения.</small>`)
    const box=$('.dropZone')
    box.ondragover=ev=>{ev.preventDefault();box.classList.add('drag')}
    box.ondragleave=()=>box.classList.remove('drag')
    box.ondrop=ev=>{ev.preventDefault();box.classList.remove('drag');load(ev.dataTransfer.files[0])}
  }
  async function load(file){
    if(!file)return
    const status=$('#importStatus'),key=channel=Symbol()
    try{
      if(!/\.xlsx$/i.test(file.name))throw Error('Сохраните расписание как книгу Excel (.xlsx).')
      if(file.size>10485760)throw Error('Оставьте в книге только расписание. Лимит файла 10 МБ.')
      status.textContent='Читаем книгу…'
      const res=await fetch('/excel',{method:'POST',headers:{'X-Balance':token},body:file})
      const data=await res.json()
      if(!modal.open||key!==channel||!status.isConnected)return
      if(!res.ok)throw Error(data.error||'Ошибка чтения файла.')
      filename=file.name
      sheets=data.map(sheet=>{
        const mapping=layout(sheet)
        return {...sheet,mapping,enabled:mapping.cols.teacher!=null||mapping.mode!=='list'||data.length===1}
      })
      configure()
    }catch(err){
      status.textContent=err.message
      if($('#excelFile'))$('#excelFile').value=''
    }
  }
  function mappingPanel(sheet,i){
    const m=sheet.mapping,row=sheet.rows[m.index][1]
    const cols=[['','Не выбран'],...row.map((v,j)=>[j,(j+1)+' · '+(v||'Без заголовка').slice(0,42)])]
    return `<div class="sheetItem"><div class="spread"><label><input type="checkbox" data-sheet="${i}" ${sheet.enabled?'checked':''}> ${e(sheet.name)}</label>
      <small>${formats[m.mode]} · строк с данными ${sheet.rows.length-m.index-1}</small></div>
      ${m.mode==='list'?`<details ${m.cols.teacher==null&&sheet.enabled?'open':''}><summary>Сопоставить столбцы</summary>
      <label>Строка заголовков<select data-header="${i}">${options(sheet.rows.slice(0,45).map(([n,r],j)=>[j,n+' · '+r.filter(Boolean).join(' / ').slice(0,85)]),m.index)}</select></label>
      <div class="mapGrid">${Object.entries(fields).map(([k,x])=>`<label>${x}<select data-map="${k}" data-index="${i}">${options(cols,m.cols[k]??'')}</select></label>`).join('')}</div>
      <small>Укажите начало и окончание, один интервал или номер урока. День можно указать в названии листа.</small></details>`:
      `<small>${m.mode==='classes'?'В ячейке нужны предмет и ФИО с новой строки. ':''}${act('flat','Указать столбцы вручную','','plain',i)}</small>`}</div>`
  }
  function configure(){
    page('Как устроено расписание',1,`<div class="line fileName">${ico('file-spreadsheet')}${e(filename)}</div>
      <div class="sheetList">${sheets.map(mappingPanel).join('')}</div>
      <div id="sampleImport"></div>
      <footer>${act('start','Другой файл','arrow-left','plain')}${act('preview','Проверить сотрудников','arrow-right','primary')}</footer>`)
    sample()
  }
  function sample(){
    const area=$('#sampleImport')
    try{
      parsed=parseSheets(sheets.filter(x=>x.enabled),bells)
      const {numbers,lessons,errors}=parsed
      area.innerHTML=`${numbers.length?`<h3>Звонки для всей книги</h3><small>Проверьте школьное время каждого урока.</small>
      <div class="bells">${numbers.map(n=>`<div>${n}. ${bells[n-1].map((v,j)=>`<input type="time" aria-label="${j?'Конец':'Начало'} урока ${n}" value="${v}" data-bell="${n-1}" data-part="${j}">`).join(' – ')}</div>`).join('')}</div>`:''}
      <div class="spread"><h3>Распознано уроков · ${lessons.length}</h3><small>Листов выбрано · ${sheets.filter(x=>x.enabled).length}</small></div>
      ${lessons.slice(0,3).map(x=>`<div class="importSample"><b>${e(x.teacher)}</b><span>${weekNames[x.date]??e(x.date)} · ${x.from}–${x.to}</span><small>${e(x.label)}</small></div>`).join('')}
      ${!lessons.length?'<p>Уроки не найдены. Выберите лист и укажите нужные столбцы.</p>':''}
      ${errors.length?`<details class="excelWarning" open><summary>Строки с ошибками · ${errors.length}</summary><div>${errors.slice(0,100).map(x=>'<small>'+e(x)+'</small>').join('')}</div>
      <label><input type="checkbox" id="skipErrors"> Пропустить эти записи при импорте</label></details>`:''}`
    }catch(err){parsed=null;area.textContent=err.message}
  }
  let pending
  function preview(){
    page('Проверка расписания',2,`<div id="totals" class="importTotals"></div>
    <div class="importSettings"><label>Как обновить расписание<select id="method">${options([['add','Добавить без удаления'],['refresh','Заменить уроки из Excel'],['replace','Заменить все уроки']],mode)}</select></label>
    <label>Лимит новых коллег, мин в неделю<input type="number" id="newLimit" value="${cap}" min="0" max="10080" required></label></div>
    <small id="ruleText"></small>
    ${parsed.lessons.some(x=>x.subject)?`<label class="allowShift"><input type="checkbox" id="bySubject" ${bySubject?'checked':''}> Объединить новых педагогов по основному предмету. При равном числе уроков оставить без команды.</label>`:''}
    <label class="allowShift"><input type="checkbox" id="extend" ${extend?'checked':''}> Разрешить изменение заданных рабочих часов под уроки, включая выходные</label>
    ${groups.some(g=>!g.choice&&!g.candidates.length)?act('newMissing','Создать профили без совпадений','user-plus','plain'):''}
    <div class="importFilters"><input id="findTeacher" type="search" aria-label="Поиск по ФИО" placeholder="Найти учителя" value="${e(query)}">
    <select id="statusFilter" aria-label="Отбор сотрудников">${options([['','Все сотрудники'],['issues','Нужна проверка'],['new','Новые'],['skip','Пропущенные']],filter)}</select>
    ${act('skip','Пропустить спорные','','plain')}</div>
    <div class="teacherList"></div>
    <div id="confirmation"></div>
    <footer>${act('configure','Назад','arrow-left','plain')}${act('apply','Применить расписание','check','primary')}</footer>`)
    $('#findTeacher').oninput=ev=>{query=ev.target.value;list()}
    redraw()
  }
  function redraw(){
    approved=false
    pending=project(s,groups,mode,w,cap,extend,bySubject)
    const {stats:r}=pending
    $('#totals').innerHTML=summary(r.updated,'обновим')+summary(r.created,'новых коллег')+summary(r.added,'добавим уроков')+summary(r.unresolved,'нужна проверка')
    $('#ruleText').textContent=(mode==='add'?'Повторы пропустим. Новые уроки добавим к расписанию.':(mode==='refresh'?'Уберём только ранее загруженные уроки.':'Уберём все прежние уроки, включая внесённые вручную.')+
      ' Для недельной таблицы замена охватывает всю неделю выбранных учителей. Для дат — указанные даты.')+' Сохраним совещания, перерывы и личные лимиты.'
    const warnings=[r.removed&&'Снято прежних уроков · '+r.removed,r.skipped&&'Пропущено уроков · '+r.skipped,parsed.errors.length&&'Записей с ошибками · '+parsed.errors.length,
      r.conflicts&&'Конфликты поручений ('+period(w)+') · '+r.conflicts].filter(Boolean)
    $('#confirmation').innerHTML=`<small>Повторы · ${r.duplicates}. Нажмите на имя для просмотра уроков. Новым коллегам можно добавить навыки в профиле.</small>
      ${warnings.length?`<label class="excelWarning"><input type="checkbox" id="ack"> ${e(warnings.join('. '))}. Подтверждаю изменения.</label>`:''}
      ${r.unresolved?'<em>Для спорных записей выберите сотрудника, измените режим или пропустите запись.</em>':''}`
    list()
  }
  function issue(g){
    const r=pending.results.get(g.key)
    return !g.choice||!!r?.issues.length
  }
  function list(){
    const scroll=$('.teacherList').scrollTop
    const people=s.people.map(p=>[p.id,p.name+' · '+p.role])
    $('.teacherList').innerHTML=groups.map((g,i)=>{
      const r=pending.results.get(g.key),bad=issue(g)
      if(filter==='issues'&&!bad||filter&&filter!=='issues'&&filter!==g.choice||!g.name.toLowerCase().includes(query.trim().toLowerCase()))return ''
      const picks=people.filter(([id])=>g.candidates.some(p=>p.id===id))
      const rest=people.filter(([id])=>!picks.some(([pid])=>pid===id))
      const title=!g.choice?'Уточните ФИО':g.choice==='new'?'Новый профиль':g.choice==='skip'?'Пропуск':'Есть в коллективе'
      const proposed=bySubject&&g.choice==='new'&&pending.next.people.find(p=>p.id===g.newId)?.unit
      const opts=[...(!g.choice?[['','Выберите профиль']]:[]),...picks,['new','Создать профиль'],['skip','Пропустить'],...rest]
      return `<div class="teacherImport ${bad?'bad':''}"><details><summary>${e(g.name)}<small>${title}${proposed?' · '+e(proposed):''} · уроков ${g.lessons.length}</small></summary>
        ${g.lessons.map(x=>`<small>${weekNames[x.date]??e(x.date)} ${x.from}–${x.to} · ${e(x.label)} (${e(x.ref)})</small>`).join('')}</details>
        <select aria-label="Профиль для ${e(g.name)}" data-teacher="${i}">${options(opts,g.choice)}</select>
        ${r?[...r.notes,...r.issues].map(x=>'<em>'+e(x)+'</em>').join(''):''}</div>`
    }).join('')||'<p>Нет совпадений</p>'
    $('.teacherList').scrollTop=scroll
  }
  function change(ev){
    const el=ev.target,d=el.dataset
    if(el.id==='excelFile')return load(el.files[0])
    if(d.sheet!=null){sheets[d.sheet].enabled=el.checked;sample()}
    if(d.header!=null){
      const sheet=sheets[d.header],index=+el.value
      const found=layout({...sheet,rows:[sheet.rows[index]]})
      sheet.mapping={mode:'list',index,cols:found.cols}
      configure()
    }
    if(d.map){
      const cols=sheets[d.index].mapping.cols
      if(el.value==='')delete cols[d.map]
      else cols[d.map]=+el.value
      sample()
    }
    if(d.bell!=null){bells[d.bell][d.part]=el.value;sample()}
    if(d.teacher!=null){groups[d.teacher].choice=el.value;redraw()}
    if(el.id==='bySubject'){bySubject=el.checked;redraw()}
    if(el.id==='extend'){extend=el.checked;redraw()}
    if(el.id==='method'){mode=el.value;redraw()}
    if(el.id==='statusFilter'){filter=el.value;list()}
    if(el.id==='newLimit'){cap=+el.value;redraw()}
    if(el.id==='ack')approved=el.checked
  }
  function click(ev){
    const b=ev.target.closest('button[data-import]')
    if(!b)return
    switch(b.dataset.import){
      case 'start':return start()
      case 'flat':sheets[b.dataset.i].mapping.mode='list';return configure()
      case 'configure':return configure()
      case 'preview':
        if(!parsed?.lessons.length)return toast('Проверьте столбцы и время уроков.')
        if(parsed.errors.length&&!$('#skipErrors')?.checked)return toast('Исправьте ошибки в книге или отметьте пропуск записей.')
        try{groups=matchTeachers(parsed.lessons,s.people)}catch(err){return toast(err.message)}
        query=filter='';mode='add';extend=false;bySubject=false
        return preview()
      case 'newMissing':
        for(const g of groups)if(!g.choice&&!g.candidates.length)g.choice='new'
        b.hidden=true
        return redraw()
      case 'skip':
        for(const g of groups)if(issue(g))g.choice='skip'
        return redraw()
      case 'apply':{
        if(!$('#newLimit').reportValidity())return
        const {next,stats:r}=pending
        if(r.unresolved){filter='issues';query='';$('#findTeacher').value='';$('#statusFilter').value=filter;list();return toast('Проверьте спорные записи.')}
        if(!r.added&&!r.removed)return toast('Нет новых уроков. Проверьте повторы и пропуски.')
        if($('#ack')&&!approved)return toast('Подтвердите изменения под списком учителей.')
        return save(next,'Добавлено уроков · '+r.added+'. Новых коллег · '+r.created+'.')
      }
    }
  }
  start()
}
