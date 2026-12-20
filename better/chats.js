// Inbox uses an independent cursor so typing never blocks incoming messages.
icons.chats='M4 4h16v12H9l-5 4z M8 8h8 M8 12h5'
nav.chats='Чаты'
let roomId='',chatSeq=0,chatRead=0,chatBefore=0,chatSending=false,chatCount=0
const chatDrafts=new Map()
function unreadChats(n){
 chatCount=n
 const el=$('#chatCount')
 if(el)el.textContent=n?' '+n:''
}
function chatsPage(){
 return `<section class="chatShell"><div class="chatSide"><input id="chatSearch" type="search" placeholder="Найти беседу" aria-label="Поиск бесед"><div id="chatRooms"></div></div>
 <div class="thread"><div id="chatHead"></div><div id="chatLog" role="log" aria-live="polite"></div>
 <div id="chatCompose" hidden><textarea id="chatText" rows="2" maxlength="2000" aria-label="Сообщение"></textarea>${button('chatSend','Отправить','primary')}</div></div></section>`
}
function openChat(id){
 roomId=id;chatRead=0;chatBefore=0;page='chats';dlg.close();render()
}
Object.assign(teamActions,{
 openChat,
 chatOlder:()=>{chatBefore=+$('#chatLog').dataset.first;refreshChat()},
 chatLatest:()=>{chatBefore=0;refreshChat()},
 chatSend:async()=>{
  const input=$('#chatText'),text=input.value.trim(),room=roomId
  if(!text||chatSending)return
  chatSending=true
  const members=JSON.parse(input.dataset.members)
  const draft=chatDrafts.get(room)||{text:input.value,nonce:uid()}
  chatDrafts.set(room,draft)
  input.disabled=true
  try{
   await api('chat',{room,send:true,text,nonce:draft.nonce,members})
   if(chatDrafts.get(room)===draft)chatDrafts.delete(room)
   if(room===roomId&&$('#chatText')){$('#chatText').value='';chatBefore=0}
  }finally{
   chatSending=false;input.disabled=false;input.focus();refreshChat()
  }
 }
})
function filterChats(){
 const query=$('#chatSearch')?.value.toLowerCase()||''
 for(const row of document.querySelectorAll('#chatRooms button'))row.hidden=!row.textContent.toLowerCase().includes(query)
}
document.addEventListener('input',e=>{
 if(e.target.id==='chatText')chatDrafts.set(roomId,{text:e.target.value,nonce:uid()})
 if(e.target.id==='chatSearch')filterChats()
})
document.addEventListener('keydown',e=>{
 if(e.target.id==='chatText'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
  e.preventDefault();teamActions.chatSend().catch(fail)
 }
})
async function refreshChat(){
 if(page!=='chats'||!$('#chatRooms')||document.hidden)return
 const seq=++chatSeq
 try{
  const data=await api('chat',{room:roomId,read:chatRead,before:chatBefore})
  if(seq!==chatSeq||page!=='chats')return
  unreadChats(data.unread)
  const room=data.rooms.find(r=>r.id===roomId)
  if(!room&&data.rooms.length)return openChat(data.rooms[0].id)
  const side=$('#chatRooms')
  const list=data.rooms.map(r=>button('openChat',`<span class="chatMark">${r.id[0]==='e'?'#':esc(r.title.slice(0,1))}</span><span class="chatInfo"><b>${esc(r.title)}</b><small>${esc(r.preview|| (r.id[0]==='e'?'Беседа мероприятия':'Личная переписка'))}</small></span>${r.unread?'<em>'+r.unread+'</em>':''}`,r.id===roomId?'chosen':'quiet',r.id)).join('')
  if(side.dataset.list!==list){side.innerHTML=list;side.dataset.list=list;filterChats()}
  if(!room){
   $('#chatHead').innerHTML='<b>Подключите сотрудников в Telegram</b><p>Здесь появятся личные чаты и беседы мероприятий.</p>'+button('nav','Открыть команду','soft','people')
   if(!shared&&canAI()&&data.lines.some(m=>m.author))$('#chatHead').insertAdjacentHTML('beforeend',button('coachReply','Помочь с ответом','quiet'))
  $('#chatCompose').hidden=true;$('#chatLog').innerHTML='';return
  }
  const shared=room.id[0]==='e',input=$('#chatText'),log=$('#chatLog')
  const audience=room.members.map(nameOf).join(', ')
  $('#chatHead').innerHTML='<b>'+esc(room.title)+'</b><small>'+esc(!audience?'Нет подключённых получателей':shared?'Увидят все · '+audience:'Лично · '+(person(+room.id.slice(1))?.telegram||audience))+'</small>'
  if(!shared&&canAI()&&data.lines.some(m=>m.author))$('#chatHead').insertAdjacentHTML('beforeend',button('coachReply','Помочь с ответом','quiet'))
  $('#chatCompose').hidden=!audience||!!chatBefore
  input.placeholder=shared?'Сообщение всем участникам…':'Личное сообщение…'
  input.dataset.members=JSON.stringify(room.members)
  if(input.dataset.room!==roomId){input.value=chatDrafts.get(roomId)?.text||'';input.dataset.room=roomId}
  const stick=log.scrollHeight-log.scrollTop-log.clientHeight<60||!log.dataset.state
  const state=JSON.stringify(data.lines)+chatBefore
  if(log.dataset.state!==state){
   log.dataset.state=state
   log.dataset.first=data.lines[0]?.id||0
   log.innerHTML=(data.lines.length===100?button('chatOlder','Ранее','quiet'):'')+data.lines.map(m=>`<div class="chatBubble ${m.author?'':'sent'}">
    ${m.author&&shared?'<b>'+esc(m.name)+'</b>':''}<div>${esc(m.text)}</div>
    ${m.task&&taskBy(m.task)?button('card','К поручению →','quiet',m.task):''}
    <small>${esc(m.status?m.status+' · ':'')}${esc(m.at)}</small></div>`).join('')+
    (chatBefore?button('chatLatest','К последним сообщениям','soft'):data.lines.length?'':empty(shared?'Начните обсуждение. Сообщение придёт каждому участнику в Telegram.':'Напишите сотруднику. Ответ из Telegram появится здесь.'))
   if(stick||chatBefore)log.scrollTop=log.scrollHeight
  }
  if(!chatBefore&&log.scrollHeight-log.scrollTop-log.clientHeight<60)chatRead=data.lines.at(-1)?.id||0
 }catch(e){if(seq===chatSeq)fail(e)}
}
