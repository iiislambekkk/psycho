from pathlib import Path
p=Path('better/server.py')
t=p.read_text(encoding='utf8')
t=t[:t.index('cfg=')]+'import subscription\n'+t[t.index('db=root'):]
t=t.replace('def ai(state,text,team):','def ai(state,text,team,model):')
t=t[:t.index(' payload=dict(')]+' out=subscription.ask(msgs,schema,model)\n out["model"]=model\n'+t[t.index(" if not out['answer']"):]
t=t.replace('{},text,team)','{},text,team,j.get("model"))')
t=t.replace('   with closing(connect()) as c:\n    if self.path in',"""   if self.path=='/account':return self.send(subscription.info())
   if self.path=='/login':
    subscription.login();return self.send({})
   with closing(connect()) as c:
    if self.path in""")
t=t[:t.index('  except urllib.error.HTTPError')]+"""  except subscription.SubscriptionError as e:self.send({'error':str(e)},502)
  except Exception:self.send({'error':'Не удалось выполнить запрос. Проверьте Codex CLI и соединение. Попробуйте снова.'},502)
"""+t[t.index("if __name__"):]
assert '/account' in t and 'api.openai.com' not in t
p.write_text(t,encoding='utf8')
p=Path('better/index.html')
t=p.read_text(encoding='utf8').replace('</style>',"""#connection{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:7px;font-size:14px}#connection button,#models{font:inherit;padding:7px 10px;border-radius:12px;margin:0}#models{background:#fff;border:1px solid #ccd8ee;max-width:100%}#signin{background:#172033;color:white}#account{color:#087065;font-weight:600;margin-left:auto}#connection [hidden]{display:none}@media(max-width:600px){#connection{font-size:12px}#account{margin-left:0}#connection button,#models{padding:5px}}
</style>""").replace('<footer><button id=team>＋ Команда</button>',"""<footer><div id=connection><button id=team>＋ Команда</button><span id=account role=status>Проверка ChatGPT…</span><button id=signin hidden>Sign in with ChatGPT</button><select id=models aria-label="Модель Codex" hidden></select><button id=refresh title="Проверить вход и обновить модели">↻</button></div>""")
t=t.replace("api('chat',{text,members", "api('chat',{text,model:$('#models').value,members")
t=t.replace(" busy=true;$('#error')"," if(!$('#models').value){$('#error').textContent='Войдите через ChatGPT и выберите модель.';return}\n busy=true;$('#models').disabled=true;$('#error')").replace("finally{busy=false;","finally{busy=false;$('#models').disabled=false;")
t=t.replace('</script>',"""let checking=false,poll
const models=$('#models'),acct=$('#account')
async function check(){
 if(checking||busy)return
 checking=true
 try{
 let data=await api('account',{})
 models.replaceChildren();models.hidden=!data.connected;$('#signin').hidden=data.connected
 if(data.connected){
 clearInterval(poll)
 acct.textContent='ChatGPT '+(data.plan||'').replace(/^./,c=>c.toUpperCase())+' · Codex'
 for(let m of data.models)models.add(new Option(m.label,m.id))
 let pref=localStorage.getItem('advisor-model')
 models.value=[pref,'gpt-6.2-astra',data.models.find(m=>m.default)?.id,models.value].find(id=>data.models.some(m=>m.id===id))||''
 if(!models.value)acct.textContent='Нет доступных моделей'
 }else acct.textContent=poll?'Завершите вход в браузере':'Codex'
 }catch(e){acct.textContent=e.message}
 finally{checking=false}
}
models.onchange=()=>localStorage.setItem('advisor-model',models.value)
$('#refresh').onclick=check
$('#signin').onclick=async()=>{
 try{acct.textContent='Открываю вход…';await api('login',{});clearInterval(poll);poll=setInterval(check,5000);setTimeout(()=>clearInterval(poll),180000);check()}
 catch(e){acct.textContent=e.message}
}
check()
</script>""")
p.write_text(t,encoding='utf8')
