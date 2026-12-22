import {demo,minutes} from './plan.js'

// Fixed model from tables 7 and 8 of the project. Never use the live school's roster here.
export const decisions=[
 ['Поменять порядок до рассылки','Координатор',1],
 ['Перейти на запись после двух минут сбоя','Эксперт',0],
 ['Принять седьмую заявку','Завуч',0],
 ['Сменить кабинет','Завуч',1],
 ['Передать часть работы при перегрузке','Завуч',0],
 ['Выпустить исправленную программу','Координатор',0]
]
export function compareRules(broad){
  const rows=decisions.map(([what,role,explicit],i)=>({what,role,before:!!explicit||(i===1&&broad)}))
  const initial=rows.filter(r=>r.before).length
  return {rows,initial,delta:((rows.length-initial)*100/rows.length).toFixed(1).replace('.',',')}
}
const scenarios=['Исходный план','Только рассылка','Две передачи']
export function simulate(plan,delay){
  const {people,tasks}=demo({style:0},'2026-12-21')
  if(plan>=1)tasks.find(t=>t.skill==='Связь').owner=people[2].id
  if(plan===2)tasks.find(t=>t.skill==='Форматы').owner=people[1].id
  tasks.find(t=>t.skill==='Техника').minutes+=delay
  const load=people.map(p=>{
    const used=minutes(tasks,p.id)
    return {role:p.role.replace('Заместитель директора','Завуч'),used,limit:p.cap,left:p.cap-used}
  })
  return {load,total:load.reduce((n,p)=>n+p.used,0),spare:load.reduce((n,p)=>n+p.left,0)}
}

export function openStudy({popup,modal,icons,btn,id}){
  let mode=0,broad=false,plan=2,delay=0
  const pick=(labels,current,key)=>`<div class="studyChoice">${labels.map((l,i)=>`<button type="button" data-${key}="${i}" aria-pressed="${i===current}">${l}</button>`).join('')}</div>`
  function score(){
    const {initial,delta,rows}=compareRules(broad)
    return `<div class="studyHero"><small>Полнота текста поручения</small>
      <h2>${initial} из 6 <span>→</span> 6 из 6</h2><p>Карта уточняет ещё ${6-initial} решения. Разница составляет ${delta} п. п.</p></div>
      <details class="sourceTask"><summary>Прочитать исходное поручение</summary>
      <p>«К четвергу, 16:00, подготовьте программу шести выступлений. Координатор сам определяет очерёдность. Второй учитель проверяет технику, классный руководитель сообщает время командам. Перенос выставки в другой кабинет утверждает заместитель директора. Остальные вопросы решайте вместе».</p></details>
      <table class="caseTable"><thead><tr><th>Спорное решение</th><th>Поручение</th><th>Карта</th></tr></thead>
      <tbody>${rows.map(({what,role,before})=>`<tr><td>${what}</td><td class="${before?'':'gapRole'}">${before?role:'Не указано'}</td><td>${role}</td></tr>`).join('')}</tbody></table>
      <label class="assume"><input type="checkbox" id="implied" ${broad?'checked':''}>Считать проверку техники правом включить запись</label>
      <small>${broad?'Сейчас учитываем одно негласное полномочие. Сравните результат со строгой оценкой.':'Засчитываем одно решение, только если в тексте прямо названа одна роль с последним словом.'} Оцениваем два текста по одним вопросам. Поведение учителей этим способом проверить нельзя.</small>`
  }
  function bars(){
    const {load,total,spare}=simulate(plan,delay)
    const over=load.find(p=>p.left<0)
    return `<div class="studyHero"><small>Общая работа · ${total} мин из 285</small>
      <h2>${over?over.role+' за пределами лимита':'Все укладываются в лимит'}</h2>
      <p>${over?'Не хватает '+(-over.left)+' мин. У команды в сумме остаётся '+spare+' мин.':'У команды в сумме остаётся '+spare+' мин. У эксперта в запасе '+load[1].left+' мин.'}</p></div>
      <div class="barHead"><b>Роль</b><b>Работа и лимит, мин</b><b>Остаток</b></div>
      ${load.map(p=>`<div class="studyBar ${p.left<0?'shortage':''}"><strong>${p.role}</strong>
        <div class="barTrack"><i style="width:${100*p.used/120}%"></i><u style="left:${100*p.limit/120}%"></u></div>
        <span>${p.used} / ${p.limit}</span><b>${p.left<0?'−'+(-p.left):p.left} мин</b></div>`).join('')}
      <small>Вертикальная черта показывает личный лимит. Шкала у всех общая, от 0 до 120 минут.</small>`
  }
  function schedule(){
    return `<div id="studyBars" role="status">${bars()}</div>
      ${pick(scenarios,plan,'plan')}
      <p class="studyHint">${['Координатор сам проверяет форматы файлов и рассылает программу.','Классный руководитель берёт рассылку на 20 мин. Форматы проверяет координатор.','Классный руководитель берёт рассылку на 20 мин, эксперт проверяет форматы за 15 мин.'][plan]}</p>
      <label for="dragTime" class="spread">Задержка пробного запуска <b id="slideDelay">+${delay} мин</b></label>
      <input type="range" id="dragTime" min="0" max="30" step="5" value="${delay}">
      <div class="spread"><small>0 мин</small><small>15 мин</small><small>30 мин</small></div>`
  }
  function render(focus){
    popup('Исследование выставки',`<div class="study">
      ${pick(['Кто решает','Хватает ли времени'],mode,'mode')}
      ${mode?schedule():score()}
      <footer><small>Модель из отчёта · изменения не затрагивают план</small>${id?btn('rehearse','Репетиция выставки','messages-square','primary',id):btn('close','К плану')}</footer></div>`,true)
    const root=modal.querySelector('.study')
    for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=+b.dataset.mode;render('[data-mode="'+mode+'"]')}
    for(const b of root.querySelectorAll('[data-plan]'))b.onclick=()=>{plan=+b.dataset.plan;render('[data-plan="'+plan+'"]')}
    if(mode)root.querySelector('#dragTime').oninput=ev=>{
      delay=+ev.target.value
      root.querySelector('#slideDelay').textContent='+'+delay+' мин'
      root.querySelector('#studyBars').innerHTML=bars()
    }
    else root.querySelector('#implied').onchange=ev=>{broad=ev.target.checked;render('#implied')}
    if(focus)root.querySelector(focus).focus()
  }
  render()
}
