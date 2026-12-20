"""Private Telegram chats. Database transactions never wait for the network."""
import json, os, secrets, sys, time, threading, urllib.request, urllib.error
from contextlib import closing
from pathlib import Path
import teams as app
import delegation
import chats, html, datetime, re

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root/'vendor'))
import qrcode

status = 'Не настроен'
bot = ''
token = ''
wake = threading.Event()


def init(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS tg_people(team, person, uid, chat, name, username,
        secret UNIQUE, expires, PRIMARY KEY(team,person), UNIQUE(team,uid));
    CREATE TABLE IF NOT EXISTS tg_dialog(uid PRIMARY KEY, key, action);
    CREATE TABLE IF NOT EXISTS tg_queue(id INTEGER PRIMARY KEY, team, chat, key, body, state DEFAULT 'new', due DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tg_cursor(bot PRIMARY KEY, offset);
    CREATE TABLE IF NOT EXISTS tg_history(team, task, line);
    CREATE INDEX IF NOT EXISTS tg_index ON tg_history(team,task);
    CREATE TRIGGER IF NOT EXISTS tg_cleanup AFTER DELETE ON workspaces BEGIN
        DELETE FROM tg_people WHERE team=old.id;
        DELETE FROM tg_queue WHERE team=old.id;
        DELETE FROM tg_history WHERE team=old.id;
    END;
    """)


def key():
    return secrets.token_urlsafe(14)


def history(c, team, t, line):
    c.execute('INSERT INTO tg_history VALUES(?,?,?)',
              (team,t['id'],time.strftime('%d.%m %H:%M · ')+line))


def decorate(c, team, data):
    data['telegram'] = status
    for pid,name,user in c.execute('SELECT person,name,username FROM tg_people WHERE team=? AND uid IS NOT NULL',(team,)):
        for p in data['staff']:
            if p['id']==pid:
                p['telegram']=name+(' @'+user if user else '')
    logs={}
    for task,line in c.execute('SELECT task,line FROM tg_history WHERE team=? ORDER BY rowid DESC',(team,)):
        logs.setdefault(task,[]).append(line)
    for t in data['tasks']:
        t['tgHistory']=logs.get(t['id'],[])[:60]


def queue(c, team, chat, text, buttons=(), ref='',rich=False):
    body={'chat_id':chat,'text':text,'link_preview_options':{'is_disabled':True}}
    if rich:
        body['parse_mode']='HTML'
    if buttons:
        rows=[[dict(text=a,callback_data=b)] for a,b in buttons]
        if buttons[0][1].startswith(('accept:','submit:')):
            rows[:2]=[rows[0]+rows[1]]
        if len(rows)>=2 and buttons[-2][0]=='Лично завучу':
            rows[-2:]=[rows[-2]+rows[-1]]
        body['reply_markup']={'inline_keyboard':rows}
    c.execute('INSERT INTO tg_queue(team,chat,key,body) VALUES(?,?,?,?)',(team,chat,ref,json.dumps(body)))
    wake.set()


def offer(c, team, data, t, chat, note='', rotate=True):
    if rotate:
        t.update(tgKey=key(),delivery='В очереди')
    ref=t['tgKey']
    e=app.find(data['events'],t['event'])
    def day(value):
        d=datetime.date.fromisoformat(value)
        return f"{d.day} "+'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split()[d.month-1]
    esc=html.escape
    where=' · '.join(x for x in (day(e['date']),e.get('time',''),e.get('place','')) if x and x!='Уточнить')
    parts=[f"<b>{esc(t['name'])}</b>",esc(e['name'])+' · '+esc(where),
           f"\n<b>До {day(t['date'])}</b>  ·  около {t['min']} мин"]
    outcome=t.get('outcome','').strip()
    if outcome and outcome.casefold()!=t['name'].strip().casefold():
        parts.append('\n<b>Результат</b>  '+esc(outcome))
    rule=t.get('rule') or {'self':'Решение за вами.','consult':'Обсудите решение с завучем.',
                           'approve':'Согласуйте решение с завучем.'}[t['autonomy']]
    if t['autonomy'] in ('consult','approve') and t.get('rule'):
        parts.append('\n'+('Решение согласуйте с завучем.' if t['autonomy']=='approve' else 'Обсудите решение с завучем.'))
    parts.append('\n'+esc(rule))
    if e.get('reserved'):
        parts.append('<b>За завучем</b>  '+esc(e['reserved']))
    if t.get('checkpoint'):
        parts.append('\n<b>Сверим ход работы</b>  '+esc(t['checkpoint']))
    if t.get('fallback'):
        parts.append('<b>Если нет ответа</b>  '+esc(t['fallback']))
    if t.get('resource'):
        parts.append('<b>В помощь</b>  '+esc(t['resource']))
    if t['agreement']=='pending':
        parts.append('\nСможете взять это на себя?')
    text='\n'.join(parts)
    if note and rotate and t['agreement'] in ('approved','declined','accepted'):
        text='<b>'+esc(t['name'])+'</b>\n\n'+esc(note)
    elif note:
        text='<b>'+esc(note)+'</b>\n\n'+text
    actions={'pending':[('Принять','accept'),('Отказаться','decline'),('Предложить другие условия','counter')],
             'accepted':[('Выполнено','submit'),('Нужна помощь','help'),('Запросить перенос срока','delay')]}
    buttons=[] if t['stage']=='help' else actions.get(t['agreement'],[])
    buttons=[(label,op+':'+ref) for label,op in buttons]
    buttons.append(('Лично завучу','talk:'+chats.ref(c,team,'p'+str(t['who']))))
    if t.get('answers',{}).keys()=={'owner'} and t['agreement']=='accepted':
        buttons.extend((name,'role_'+value+':'+ref) for value,name in delegation.CHOICES.items())
        text+='\n\n<b>Как поступите?</b> '+esc(t['question'])
    if t['agreement']!='declined':
        buttons.append(('Общий чат','talk:'+chats.ref(c,team,'e'+t['event'])))
    if len(html.unescape(text))>4000:
        head,tail=text.rsplit('\n',1)
        while len(html.unescape(head))>3400:
            head,line=head.rsplit('\n',1)
            tail=line+'\n'+tail
        queue(c,team,chat,head,ref=ref,rich=True)
        text=tail
    if len(html.unescape(text))>4000 and note:
        queue(c,team,chat,'<b>'+esc(note)+'</b>',ref=ref,rich=True)
        text='\n'.join(parts)
    queue(c,team,chat,text,buttons,ref,rich=True)
    if rotate:
        chats.record(c,team,'p'+str(t['who']),0,'Завуч',t['name']+'\n'+(note or 'До '+day(t['date'])+' · '+str(t['min'])+' мин'),task=t['id'])


def binding(c,team,pid):
    return c.execute('SELECT chat FROM tg_people WHERE team=? AND person=? AND uid IS NOT NULL',(team,pid)).fetchone()


def manage(c, me, data, j):
    app.require(me['owner'])
    team,op=me['team'],j['op']
    if op in ('link','unlink'):
        pid=app.number(j['id'],1,10**9)
        app.find(data['staff'],pid)
        if op=='unlink':
            c.execute('DELETE FROM tg_people WHERE team=? AND person=?',(team,pid))
            for t in data['tasks']:
                if t['who']==pid and t.pop('tgKey',None):
                    t.pop('delivery',None)
                    if not t['done'] and t['agreement'] not in ('pending','declined'):
                        t['tgResume']=True
                    history(c,team,t,'Telegram отключён')
            return {}
        app.require(bot,'Дождитесь подключения Telegram.',409)
        app.require(not binding(c,team,pid))
        code=key()
        c.execute('INSERT OR REPLACE INTO tg_people(team,person,secret,expires) VALUES(?,?,?,?)',
                  (team,pid,app.digest(code),time.time()+900))
        url=f'https://t.me/{bot}?start={code}'
        qr=qrcode.QRCode(box_size=5)
        qr.add_data(url)
        return dict(link=url,qr=qr.get_matrix())
    app.require(op in ('send','retry'))
    count=0
    for t in data['tasks']:
        if op=='retry':
            if t['id']!=j['id'] or t.get('delivery') not in ('Ошибка','Доставка не подтверждена','Бот заблокирован'):
                continue
            # Retry the original text including any manager feedback.
            row=c.execute("SELECT id FROM tg_queue WHERE team=? AND key=? AND state='failed'",(team,t.get('tgKey'))).fetchall()
            if row:
                c.executemany("UPDATE tg_queue SET state='new' WHERE id=?",row)
                t['delivery']='В очереди'
                count+=1
            continue
        if t['event']==j['id'] and t.get('tgResume') and not t['done']:
            addr=binding(c,team,t['who'])
            if addr:
                t.pop('tgResume')
                offer(c,team,data,t,addr[0],'Связь восстановлена')
                count+=1
            continue
        if (t['event']!=j['id'] or t.get('tgKey') or t['done'] or t['who']==me['person']
                or t.get('agreement','direct') not in ('direct','pending') or t.get('replyStatus')=='yes'):
            continue
        addr=binding(c,team,t['who'])
        if addr:
            t.update(agreement='pending',stage='todo')
            offer(c,team,data,t,addr[0])
            history(c,team,t,'Назначено · '+app.find(data['staff'],t['who'])['name'])
            count+=1
    app.require(count,'Нет новых поручений для подключённых сотрудников.',409)
    wake.set()
    return {}


def after(c,me,data,path,j):
    team=me['team']
    if path=='/planner':
        previous=json.loads(c.execute('SELECT data FROM workspaces WHERE id=?',(team,)).fetchone()[0])
        current_tasks={t['id']:t for t in data['tasks']}
        for old in previous['tasks']:
            new=current_tasks.get(old['id'])
            if old.get('tgKey') and (not new or not new.get('tgKey')):
                history(c,team,old,'Прежнее назначение отменено')
                c.execute("DELETE FROM tg_queue WHERE team=? AND key=?",(team,old['tgKey']))
    if path=='/team' and j.get('op')=='replyStatus':
        app.require(not app.find(data['tasks'],j['id']).get('tgKey'),'Ответ уже отслеживается в Telegram.',409)
    if path=='/removeStaff':
        room='p'+str(j['id'])
        archived='archived-'+key()
        c.execute('UPDATE messages SET room=?,seen=1 WHERE team=? AND room=?',(archived,team,room))
        c.execute('DELETE FROM conversations WHERE team=? AND room=?',(team,room))
        c.execute('DELETE FROM tg_people WHERE team=? AND person=?',(team,j['id']))
    if path=='/undo':
        previous=json.loads(c.execute('SELECT data FROM workspaces WHERE id=?',(team,)).fetchone()[0])
        active={t.get('tgKey') for t in previous['tasks']}
        for t in data['tasks']:
            if t.get('tgKey') and t['tgKey'] not in active:
                t.pop('tgKey')
                t.pop('delivery',None)
                t['tgResume']=True
    if path!='/team' or not me['owner']:
        return
    if j.get('op')=='answer':
        t=app.find(data['tasks'],j['id'])
        addr=binding(c,team,t['who'])
        if t.get('tgKey') and addr:
            delegation.ask(c,team,t,addr[0])
        return
    labels=dict(agree='Условия согласованы. Подтвердите поручение',resend='Повторное предложение',
                support='Ответ завуча',approve='Результат принят',revise='Нужна доработка',
                reject='Результат отклонён',resolve='Уточнены полномочия',comment='Комментарий завуча')
    if j.get('op') in labels:
        t=app.find(data['tasks'],j['id'])
        addr=binding(c,team,t['who'])
        if t.get('tgKey') and addr:
            note=(labels[j['op']]+' · '+j.get('text','')).strip(' ·')
            history(c,team,t,note)
            offer(c,team,data,t,addr[0],note)


def save(c,team,data):
    c.execute('UPDATE workspaces SET data=?,rev=rev+1 WHERE id=?',(app.encode(data),team))


def assignments(c,uid,chat):
    for team,pid,raw,title in c.execute("""SELECT team,person,data,title FROM tg_people JOIN workspaces
        ON team=id WHERE uid=? AND chat=? AND (workspaces.expires IS NULL OR workspaces.expires>?)""",(uid,chat,time.time())):
        data=json.loads(raw)
        for t in data['tasks']:
            if t['who']==pid and t.get('tgKey'):
                yield team,data,t,title


def incoming(c,u):
    cb=u.get('callback_query',{})
    m=cb.get('message') or u.get('message',{})
    chat=m.get('chat',{}).get('id')
    uid=(cb or m).get('from',{}).get('id')
    if not uid or uid!=chat or m['chat']['type']!='private':
        return
    text=m.get('text','').strip() if not cb else ''
    op,_,ref=cb.get('data','').partition(':')
    def say(line,buttons=()):
        queue(c,'',chat,line,buttons)
    def clear():
        c.execute('DELETE FROM tg_dialog WHERE uid=?',(uid,))
    if text.startswith('/start ') or op=='bind':
        code=app.digest(text[7:].strip()) if text else app.digest(ref)
        row=c.execute("""SELECT team,person,data,title FROM tg_people JOIN workspaces ON id=team
            WHERE secret=? AND tg_people.expires>?""",(code,time.time())).fetchone()
        if not row:
            return say('Ссылка устарела. Запросите новую у завуча.')
        team,pid,raw,title=row
        p=app.find(json.loads(raw)['staff'],pid)
        if text:
            # Telegram callback payloads are limited to 64 bytes.
            return say(title+' · Вы '+p['name']+'?', [('Да, это я','bind:'+text[7:].strip())])
        if c.execute('SELECT 1 FROM tg_people WHERE team=? AND uid=?',(team,uid)).fetchone():
            return say('Сначала отвяжите прежнюю карточку в этой команде.')
        user=cb['from']
        name=' '.join(user.get(k,'') for k in ('first_name','last_name')).strip()
        c.execute('UPDATE tg_people SET uid=?,chat=?,name=?,username=?,secret=NULL WHERE secret=?',
                  (uid,chat,name,user.get('username',''),code))
        c.execute('UPDATE workspaces SET rev=rev+1 WHERE id=?',(team,))
        clear()
        return say('Подключено · '+p['name']+'. Пишите сюда, чтобы связаться с завучем лично.\n/chats — беседы\n/tasks — поручения')
    if text=='/chats' or op=='talk':
        return chats.incoming(c,uid,chat,op or 'menu',ref,text,say,clear)
    if text=='/tasks':
        clear()
        count=0
        for team,data,t,title in assignments(c,uid,chat):
            if not t['done'] and t['agreement']!='declined':
                state={'review':'На проверке','changes':'Условия на рассмотрении','accepted':'В работе','pending':'Ожидает ответа'}
                offer(c,team,data,t,chat,title+' · '+('Запрошена помощь' if t['stage']=='help' else state.get(t['agreement'],'')),False)
                count+=1
        if not count:
            say('Актуальных поручений нет.')
        return
    if text=='/cancel':
        clear()
        return say('Ввод отменён. /tasks')
    if not cb:
        dialog=c.execute('SELECT key,action FROM tg_dialog WHERE uid=?',(uid,)).fetchone()
        if not dialog:
            return chats.incoming(c,uid,chat,'chat','',text,say,clear)
        ref,op=dialog
        if op.startswith('chat:'):
            return chats.incoming(c,uid,chat,op,ref,text,say,clear)
    if op=='survey' and cb:
        ref,_,text=ref.partition('.')
        return delegation.survey(c,uid,chat,ref,text,cb,say,clear)
    match=next((x for x in assignments(c,uid,chat) if x[2]['tgKey']==ref),None)
    if not match:
        if not cb:
            clear()
        return say('Поручение изменилось. Откройте /tasks, чтобы увидеть актуальные условия.')
    team,data,t,title=match
    if op.startswith('role_'):
        return delegation.answer(c,uid,chat,team,data,t,op,text,cb,say,clear)
    if cb:
        allowed={'pending':('accept','decline','counter'),'accepted':('delay','help','submit')}
        if t['stage']=='help' or op not in allowed.get(t['agreement'],()):
            return say('Действие устарело. /tasks')
    if cb and op in ('counter','delay','help','submit'):
        prompts=dict(counter='Что хотите изменить? Например, «45 мин» или «до 25.12». Обычный текст получит завуч лично.',
                     delay='Напишите новую дату, например 25.12, и причину.',help='Какая помощь нужна?',
                     submit='Опишите результат или пришлите ссылку.')
        c.execute('INSERT OR REPLACE INTO tg_dialog VALUES(?,?,?)',(uid,ref,op))
        return say(t['name']+'\n'+prompts[op]+' Отмена — /cancel')
    if not cb and not 1<=len(text)<=800:
        return say('Пришлите текст от 1 до 800 символов.')
    j=dict(id=t['id'],op=op,text=text,kind='resource')
    if op=='reason' and not cb and t['agreement']=='declined':
        t['message']=text
        label='Причина отказа'
    else:
        app.require(op in ('accept','decline','counter','delay','help','submit'))
        if op in ('counter','delay'):
            date=re.search(r'\b\d{4}-\d\d-\d\d\b',text)
            short=re.search(r'\b(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\b',text)
            if short and not date:
                new=datetime.date(int(short[3] or t['date'][:4]),int(short[2]),int(short[1]))
                date=[new.isoformat()]
            mins=re.search(r'(\d{1,5})\s*мин',text)
            if op=='counter' and not date and not mins:
                clear()
                history(c,team,t,'Личное сообщение · '+text)
                chats.record(c,team,'p'+str(t['who']),t['who'],app.find(data['staff'],t['who'])['name'],
                             t['name']+'\n'+text,task=t['id'])
                return say('Передал сообщение завучу лично. Срок и оценка времени остались прежними.')
            if op=='delay':
                if not date or date[0]<=t['date']:
                    return say('Нужна дата позже '+t['date']+' в формате ГГГГ-ММ-ДД.')
                app.require(t['agreement']=='accepted')
                t['agreement']='pending'
            j.update(op='counter',date=date[0] if date else t['date'],min=int(mins[1]) if mins else t['min'])
        label=app.task_action(data,dict(owner=False,person=t['who']),j,'Telegram')
    clear()
    chats.record(c,team,'p'+str(t['who']),t['who'],app.find(data['staff'],t['who'])['name'],
                 t['name']+' · '+label+('\n'+text if text else ''),task=t['id'])
    history(c,team,t,label+(' · '+text if text else ''))
    app.audit(data,label,t['name'])
    t.update(tgKey=key(),delivery='Отправлено')
    if op=='decline':
        c.execute('INSERT OR REPLACE INTO tg_dialog VALUES(?,?,?)',(uid,t['tgKey'],'reason'))
        say('Отказ записан. Можете написать причину или пропустить — /cancel')
    elif op=='accept':
        queue(c,team,chat,'Спасибо! В работе — «'+t['name']+'».',
              [('Выполнено','submit:'+t['tgKey']),('Нужна помощь','help:'+t['tgKey']),
               ('Перенести срок','delay:'+t['tgKey']),('Общий чат','talk:'+chats.ref(c,team,'e'+t['event']))],t['tgKey'])
    else:
        say(label+' · '+t['name'])
    save(c,team,data)


def configure():
    global token, status
    token=os.getenv('TELEGRAM_BOT_TOKEN','')
    try:
        for line in (root/'.env').read_text(encoding='utf-8-sig').splitlines():
            k,_,v=line.partition('=')
            if k.strip()=='TELEGRAM_BOT_TOKEN':
                token=v.split('#')[0].strip().strip("'\"")
    except (OSError,UnicodeError):
        pass
    if token:
        status='Подключение…'
    return bool(token)


def call(method, **params):
    request=urllib.request.Request('https://api.telegram.org/bot'+token+'/'+method,
        json.dumps(params).encode(),{'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(request,timeout=16) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return json.load(e)


def process(c,u):
    with c:
        c.execute('BEGIN IMMEDIATE')
        offset=c.execute('SELECT offset FROM tg_cursor WHERE bot=?',(bot,)).fetchone()
        if offset and u['update_id']<offset[0]:
            return
        c.execute('SAVEPOINT response')
        try:
            incoming(c,u)
        except (app.Problem,ValueError,KeyError,TypeError):
            c.execute('ROLLBACK TO response')
            msg=u.get('message',{})
            if msg.get('chat',{}).get('type')=='private':
                queue(c,'',msg['chat']['id'],'Проверьте дату и минуты или откройте /tasks.')
        c.execute('INSERT OR REPLACE INTO tg_cursor VALUES(?,?)',(bot,u['update_id']+1))


def poll(connect):
    global status,bot
    with closing(connect()) as c:
        while True:
            try:
                if not bot:
                    info=call('getMe')
                    if not info['ok']:
                        status='Проверьте токен'
                        time.sleep(15)
                        continue
                    bot=info['result']['username']
                    status='Подключён'
                    threading.Thread(target=sender,args=(connect,),daemon=True).start()
                row=c.execute('SELECT offset FROM tg_cursor WHERE bot=?',(bot,)).fetchone()
                result=call('getUpdates',offset=row[0] if row else 0,timeout=6,
                            allowed_updates=['message','callback_query'])
                if not result['ok']:
                    status='Конфликт подключений' if result.get('error_code')==409 else 'Ошибка подключения'
                    time.sleep(6)
                    continue
                status='Подключён'
                for u in result['result']:
                    process(c,u)
                    if 'callback_query' in u:
                        call('answerCallbackQuery',callback_query_id=u['callback_query']['id'])
            except Exception:
                status='Нет связи'
                time.sleep(4)


def current(c,team,chat,ref):
    row=c.execute('SELECT data FROM workspaces WHERE id=?',(team,)).fetchone()
    if row:
        data=json.loads(row[0])
        for t in data['tasks']:
            if t.get('tgKey')==ref and binding(c,team,t['who'])==(chat,):
                return data,t


def deliver(c):
    with c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute("""SELECT id,team,chat,key,body,state FROM tg_queue
            WHERE state IN ('new','sending') AND due<=? ORDER BY id LIMIT 1""",(time.time(),)).fetchone()
        if not row:
            return False
        i,team,chat,ref,body,state=row
        if ref.startswith('survey:'):
            if not c.execute('SELECT 1 FROM invitations WHERE team=? AND chat=? AND code=?',(team,chat,ref[7:])).fetchone():
                c.execute('DELETE FROM tg_queue WHERE id=?',(i,))
                return True
            ref=''
        is_chat=ref.startswith('m:')
        if is_chat and not chats.allowed(c,team,chat,ref):
            chats.receipt(c,ref,'Получатель отключён')
            c.execute('DELETE FROM tg_queue WHERE id=?',(i,))
            return True
        if ref and not is_chat and not current(c,team,chat,ref):
            c.execute('DELETE FROM tg_queue WHERE id=?',(i,))
            return True
        c.execute("UPDATE tg_queue SET state='sending' WHERE id=?",(i,))
    result={}
    if state=='new':
        try:
            payload=json.loads(body)
            result=call('editMessageText' if 'message_id' in payload else 'sendMessage',**payload)
        except Exception:
            pass
    with c:
        c.execute('BEGIN IMMEDIATE')
        if result.get('error_code')==429:
            due=time.time()+result.get('parameters',{}).get('retry_after',5)
            c.execute("UPDATE tg_queue SET state='new',due=? WHERE id=?",(due,i))
            c.execute("UPDATE tg_queue SET due=max(due,?) WHERE chat=? AND state='new'",(due,chat))
            return True
        ok=result.get('ok')
        if is_chat:
            chats.receipt(c,ref,'Отправлено' if ok else ('Бот заблокирован' if result.get('error_code')==403 else 'Доставка не подтверждена'))
        if ok or not ref or is_chat:
            c.execute('DELETE FROM tg_queue WHERE id=?',(i,))
        else:
            c.execute("UPDATE tg_queue SET state='failed' WHERE id=?",(i,))
        match=ref and not is_chat and current(c,team,chat,ref)
        if match:
            data,t=match
            label='Отправлено' if ok else ('Бот заблокирован' if result.get('error_code')==403 else
                                        'Ошибка' if result else 'Доставка не подтверждена')
            t['delivery']=label
            history(c,team,t,label)
            save(c,team,data)
    return True


def sender(connect):
    with closing(connect()) as c:
        while True:
            try:
                if status=='Подключён' and deliver(c):
                    time.sleep(.08)
                    continue
                wake.wait(.5)
                wake.clear()
            except Exception:
                time.sleep(2)


def start(connect):
    if configure():
        threading.Thread(target=poll,args=(connect,),daemon=True).start()
