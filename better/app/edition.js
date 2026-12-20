import {exact,clock,fixed} from './timetable.js'
import {effort} from './plan.js'
// A single drawing powers the on-screen proof, downloadable poster and print view.
const artwork={}
const loadImage=theme=>{
  if(!artwork[theme]){
    const img=new Image()
    img.src=theme==='winter'?'winter.png':'campus.png'
    artwork[theme]=img
  }
  return artwork[theme].decode()
}
const W=1080, teal='#07594f',ink='#123c38',muted='#5c706b',line='#dde5db'
const accents={done:'#127b61',active:'#31669a',offer:'#955820',ready:'#72529b',draft:'#536360',help:'#b04926'}
export function prepare(s,week,opts,statuses,fmt,period){
  const unit=opts.audience.startsWith('unit:')?opts.audience.slice(5):''
  const team=!!unit||opts.audience==='team', manager=opts.audience==='lead'
  const personal=!team&&!manager
  const person=id=>s.people.find(x=>x.id===id)?.name
  const rows=week.filter(t=>(!unit||s.people.some(p=>p.id===t.owner&&p.unit===unit))&&(!opts.event||opts.event===t.event)&&(!personal||t.owner===opts.audience)
    &&(!opts.agreed||['active','done','ready','help'].includes(t.status)&&t.beforeHelp!=='offer')
    &&(!opts.open||t.status!=='done')).sort((a,b)=>a.date.localeCompare(b.date)||(fixed(a)?exact(a).start:exact(a).end)-(fixed(b)?exact(b).start:exact(b).end))
  const unique=new Set(rows.map(t=>t.event))
  const title=opts.event||(unique.size===1?rows[0].event:'План недели')
  const audience=manager?'Для руководителя':personal?person(opts.audience):unit||'Для коллектива'
  const groups=[]
  for(const t of rows){
    if(groups.at(-1)?.date!==t.date)groups.push({date:t.date,label:fmt(t.date,{weekday:'long',day:'numeric',month:'long'}),items:[]})
    groups.at(-1).items.push({title:t.title,time:fixed(t)?clock(exact(t).start):'до '+t.time,minutes:t.minutes,status:t.status,
      state:team&&t.status==='help'?'Уточняется':statuses[t.status],
      info:[fixed(t)&&'До '+t.time,unique.size>1&&t.event,(manager||team&&!s.private)&&(person(t.owner)||'Без исполнителя'),
            !team&&(t.status==='done'&&t.actual!=null?'План '+t.minutes+' мин, факт '+t.actual+' мин':t.minutes+' мин')].filter(Boolean).join('   /   '),
      detail:personal?[t.outcome,'Можно решать самостоятельно — '+t.allow,'Согласовать — '+t.ask,t.resource&&'Ресурсы — '+t.resource,t.style===1&&'Проверка — '+t.check].filter(Boolean).join('\n'):manager?t.outcome:''})
  }
  const count=rows.length,done=rows.filter(t=>t.status==='done').length
  const facts=[['Поручений',count],['Готово',done],['Осталось',count-done],
       team?['Дней с задачами',groups.length]:['Минут работы',rows.reduce((n,t)=>n+effort(t),0)]]
  const contact='Вопросы по плану · '+s.lead
  const text=[title+'   /   '+period,s.org+'   ·   '+audience,opts.note,
    ...groups.map(g=>'\n'+g.label.toUpperCase()+'\n'+g.items.map(t=>t.time+'   '+t.title+'   ·   '+t.state+
      (t.info?'\n'+t.info:'')+(t.detail?'\n'+t.detail:'')).join('\n\n')),
    '\n'+contact].filter(Boolean).join('\n')
  return {groups,period,org:s.org,title,audience,contact,facts,text,note:opts.note,count}
}

export async function drawReport(report,theme){
  await Promise.all([document.fonts.ready,loadImage(theme),document.fonts.load('600 26px Onest','План недели')])
  const pages=[]
  const winter=theme==='winter',headerInk=winter?'#FFF8E9':undefined
  const dark=theme==='evening',paper=theme==='plain',base=dark?'#113d3b':paper?'#ffffff':winter?'#f8fbfe':'#fffdf7'
  const primary=winter?'#163549':dark?'#f9f4df':ink,secondary=dark?'#c0dbce':muted,accent=winter?'#9b4029':dark?'#ffca70':teal
  let c,ctx,y
  const font=(size,weight=450)=>ctx.font=weight+' '+size+'px Onest, Arial'
  function write(str,x,top,size=26,weight=450,color=primary,max=960){
    font(size,weight)
    ctx.fillStyle=color;ctx.textBaseline='top'
    ctx.fillText(str,x,top,max)
  }
  function rect(x,y,w,h,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
  }
  function wrap(text,width,size,weight){
    font(size,weight)
    const result=[]
    for(const para of text.split('\n')){
      let row=''
      for(let word of para.split(/\s+/)){
        if(ctx.measureText(row+' '+word).width>width&&row){result.push(row);row=''}
        if(ctx.measureText(word).width>width){
          for(const ch of word){
            if(ctx.measureText(row+ch).width>width){result.push(row);row=''}
            row+=ch
          }
        }else row+=(row?' ':'')+word
      }
      if(row)result.push(row)
    }
    return result
  }
  function start(){
    c=document.createElement('canvas')
    c.width=W;c.height=2300;ctx=c.getContext('2d')
    rect(0,0,W,c.height,0,base)
    if(!paper){
      ctx.drawImage(artwork[theme],0,0,W,360)
      const fade=ctx.createLinearGradient(0,0,760,0)
      fade.addColorStop(0,winter?'#03273355':dark?'#113d3b':'#e2f1df')
      fade.addColorStop(.55,winter?'#03273399':dark?'#113d3bf5':'#e2f1dfed')
      fade.addColorStop(1,winter?'#03273300':dark?'#113d3b00':'#e2f1df00')
      rect(0,0,W,360,0,fade)
    }
    write(report.org,52,40,25,650,winter?'#ffcf77':accent,530)
    write(report.period,52,105,28,500,headerInk||primary,560)
    const lines=wrap(report.title,550,53,680)
    if(lines.length<=2)lines.forEach((l,i)=>write(l,50,156+i*63,53,680,headerInk||primary,570))
    else {
      const compact=wrap(report.title,560,34,650)
      compact.slice(0,3).forEach((l,i)=>write(i===2&&compact.length>3?l+'…':l,50,146+i*41,34,650,headerInk||primary,570))
    }
    write(report.audience,52,295,25,500,headerInk||primary,535)
    if(winter){
      rect(0,360,W,5,0,'#e7b666')
      rect(0,365,W,128,0,'#fff6e5')
    }
    y=390
    report.facts.forEach(([label,n],i)=>{
      const x=54+i*249
      write(String(n),x,y,46,650,accent,220)
      write(label,x,y+59,22,460,secondary)
    })
    y+=108
    rect(52,y,W-104,2,0,dark?'#3b6159':line);y+=32
    if(report.note&&!pages.length){
      for(const l of wrap(report.note,950,26,500)){write(l,54,y,26,500);y+=36}
      y+=24
    }
  }
  function finish(){
    y+=18;rect(52,y,W-104,2,0,dark?'#3b6159':line)
    write(report.contact,52,y+30,22,500,secondary,735)
    write('Баланс    /    '+(pages.length+1),847,y+28,24,660,accent,185)
    const out=document.createElement('canvas')
    out.width=W;out.height=y+95;out.getContext('2d').drawImage(c,0,0)
    pages.push(out)
  }
  start()
  for(const g of report.groups){
    let heading=true
    for(const t of g.items){
      const title=wrap(t.title,595,29,610)
      const info=wrap(t.info,750,22,450)
      const details=wrap(t.detail,835,23,450)
      const h=title.length*37+info.length*31+details.length*32+44
      if(y+Math.min(h,1000)+(heading?63:0)>2000){finish();start();heading=true}
      if(heading){
        write(g.label[0].toUpperCase()+g.label.slice(1),53,y+4,27,650,accent)
        y+=62;heading=false
      }
      write(t.time,54,y,t.time.length>5?22:27,580,secondary,117)
      const tone=accents[t.status]||teal
      rect(815,y-4,212,42,20,dark?'#ffffff':tone+'16')
      write(t.state,835,y+4,21,590,tone,178)
      const lineOfText=(l,size,bold,color,h)=>{
        if(y>2010){finish();start();write('Продолжение  /  '+g.label,53,y,24,600,accent);y+=54}
        write(l,181,y,size,bold,color);y+=h
      }
      title.forEach(l=>lineOfText(l,29,610,primary,37))
      info.forEach(l=>lineOfText(l,22,450,secondary,31))
      details.forEach(l=>lineOfText(l,23,450,secondary,32))
      y+=13;rect(181,y,844,1,0,dark?'#395950':line);y+=29
    }
  }
  finish()
  return pages
}
