"""Owner inbox and explicitly addressed Telegram conversations."""
import json, time, secrets, html


def init(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS conversations(
      ref TEXT PRIMARY KEY,team TEXT,room TEXT,UNIQUE(team,room));
    CREATE TABLE IF NOT EXISTS messages(
      id INTEGER PRIMARY KEY AUTOINCREMENT,team TEXT,room TEXT,author INTEGER,
      name TEXT,body TEXT,stamp TEXT,seen INTEGER,nonce TEXT,task TEXT,UNIQUE(team,nonce));
    CREATE INDEX IF NOT EXISTS msg_room ON messages(team,room,id);
    CREATE TABLE IF NOT EXISTS receipts(
      msg INTEGER,person INTEGER,status TEXT,PRIMARY KEY(msg,person));
    CREATE TRIGGER IF NOT EXISTS clear_chats AFTER DELETE ON workspaces BEGIN
      DELETE FROM receipts WHERE msg IN (SELECT id FROM messages WHERE team=old.id);
      DELETE FROM messages WHERE team=old.id;
      DELETE FROM conversations WHERE team=old.id;
    END;
    """)


def ref(c,team,room):
    row=c.execute('SELECT ref FROM conversations WHERE team=? AND room=?',(team,room)).fetchone()
    if row:
        return row[0]
    value=secrets.token_urlsafe(15)
    c.execute('INSERT INTO conversations VALUES(?,?,?)',(value,team,room))
    return value


def rooms(c,team,data):
    linked=dict(c.execute('SELECT person,chat FROM tg_people WHERE team=? AND uid IS NOT NULL',(team,)))
    names={p['id']:p['name'] for p in data['staff']}
    result={'p'+str(i):(name,{i:linked[i]} if i in linked else {}) for i,name in names.items()}
    for e in data['events']:
        ids={t['who'] for t in data['tasks'] if t['event']==e['id'] and t.get('tgKey')
             and t.get('agreement')!='declined'}
        result['e'+e['id']]=(e['name'],{i:linked[i] for i in sorted(ids) if i in linked})
    return result


def record(c,team,room,author,name,text,nonce=None,task=None):
    return c.execute("""INSERT INTO messages(team,room,author,name,body,stamp,seen,nonce,task)
        VALUES(?,?,?,?,?,?,?,?,?)""",(team,room,author,name,text,time.strftime('%d.%m %H:%M'),
        int(not author),nonce,task)).lastrowid


def post(c,team,data,room,author,text,nonce=None):
    import telegram_bot as tg
    title,members=rooms(c,team,data)[room]
    name=next((p['name'] for p in data['staff'] if p['id']==author),'Завуч')
    msg=record(c,team,room,author,name,text,nonce)
    shared=room.startswith('e')
    heading=('💬 '+html.escape(title)+'\n'+html.escape(name)) if shared else 'Завуч'
    for pid,chat in members.items():
        if pid==author:
            continue
        c.execute("INSERT INTO receipts VALUES(?,?,'В очереди')",(msg,pid))
        buttons=[('Ответить всем' if shared else 'Ответить завучу','talk:'+ref(c,team,room))]
        tg.queue(c,team,chat,'<b>'+heading+'</b>\n'+html.escape(text),buttons,
                 f'm:{msg}:{pid}',rich=True)


def allowed(c,team,chat,tag):
    _,msg,pid=tag.split(':')
    row=c.execute("""SELECT room,data FROM messages JOIN workspaces ON workspaces.id=messages.team
        WHERE messages.id=? AND team=?""",(msg,team)).fetchone()
    return row and rooms(c,team,json.loads(row[1])).get(row[0],('',{}))[1].get(int(pid))==chat


def receipt(c,tag,status):
    _,msg,pid=tag.split(':')
    c.execute('UPDATE receipts SET status=? WHERE msg=? AND person=?',(status,msg,pid))


def unread(c,team):
    return c.execute('SELECT count(*) FROM messages WHERE team=? AND seen=0',(team,)).fetchone()[0]


def api(c,me,data,j):
    import teams as app
    app.require(me['owner'])
    team=me['team']
    available=rooms(c,team,data)
    selected=j.get('room','')
    if j.get('send'):
        text=app.string(j,'text',2000)
        nonce=app.string(j,'nonce',80)
        members=available.get(selected,('',{}))[1]
        app.require(members and list(members)==j.get('members'),'Состав беседы изменился. Проверьте получателей.',409)
        if not c.execute('SELECT 1 FROM messages WHERE team=? AND nonce=?',(team,nonce)).fetchone():
            post(c,team,data,selected,0,text,nonce)
    if selected in available and j.get('read'):
        c.execute('UPDATE messages SET seen=1 WHERE team=? AND room=? AND id<=?',(team,selected,j['read']))
    index=[]
    for room,(title,members) in available.items():
        last=c.execute('SELECT id,body,stamp FROM messages WHERE team=? AND room=? ORDER BY id DESC LIMIT 1',
                       (team,room)).fetchone()
        if not last and not members and room!=selected:
            continue
        count=c.execute('SELECT count(*) FROM messages WHERE team=? AND room=? AND seen=0',(team,room)).fetchone()[0]
        index.append(dict(id=room,title=title,members=list(members),unread=count,
                          last=last[0] if last else 0,preview=last[1][:90] if last else '',at=last[2] if last else ''))
    lines=[]
    if selected in available:
        for i,author,name,body,stamp,task in c.execute("""SELECT id,author,name,body,stamp,task FROM messages
                WHERE team=? AND room=? AND id<? ORDER BY id DESC LIMIT 100""",(team,selected,j.get('before') or 2**62)):
            states=[x[0] for x in c.execute('SELECT status FROM receipts WHERE msg=?',(i,))]
            status=''
            if states:
                sent=states.count('Отправлено')
                status=f'Отправлено {sent} из {len(states)}' if len(states)>1 else states[0]
                if len(states)>1 and any(s not in ('Отправлено','В очереди') for s in states):
                    status+=' · есть ошибки'
            lines.append(dict(id=i,author=author,name=name,text=body,at=stamp,status=status,task=task))
    return dict(rooms=sorted(index,key=lambda r:-r['last']),lines=lines[::-1],unread=unread(c,team))


def options(c,uid,chat):
    for team,pid,raw,title in c.execute("""SELECT team,person,data,title FROM tg_people JOIN workspaces ON id=team
        WHERE uid=? AND chat=? AND (workspaces.expires IS NULL OR workspaces.expires>?)""",(uid,chat,time.time())):
        data=json.loads(raw)
        for room,(label,members) in rooms(c,team,data).items():
            if pid in members:
                yield team,data,room,pid,title,label,ref(c,team,room)


def incoming(c,uid,chat,op,code,text,say,clear):
    choices=list(options(c,uid,chat))
    if not choices:
        clear()
        return say('Откройте персональную ссылку, которую вам прислал завуч.')
    if op=='menu':
        clear()
        return say('Кому написать?',[(('Завуч · '+title if room[0]=='p' else 'Все · '+label)[:60],
                   'talk:'+r) for _,_,room,_,title,label,r in choices][:90])
    if not code:
        personal=[x for x in choices if x[2].startswith('p')]
        if len(personal)!=1:
            return say('Выберите команду в /chats и отправьте текст ещё раз.')
        code=personal[0][-1]
    match=next((x for x in choices if x[-1]==code),None)
    if not match:
        clear()
        return say('Эта беседа больше недоступна. Выберите другую в /chats.')
    team,data,room,pid,title,label,r=match
    shared=room.startswith('e')
    people=rooms(c,team,data)[room][1]
    audience=','.join(map(str,people))
    if op=='talk':
        c.execute("INSERT OR REPLACE INTO tg_dialog VALUES(?,?,?)",(uid,r,'chat:'+audience))
        names=', '.join(p['name'] for p in data['staff'] if p['id'] in people)
        prompt=(f'«{label}»\nСледующее сообщение увидят завуч и участники беседы ({names}).'
                if shared else f'{title}\nНапишите личное сообщение завучу.')
        return say(prompt+'\nОтмена — /cancel')
    if shared and op!='chat:'+audience:
        clear()
        return say('Состав беседы изменился. Проверьте участников через /chats и отправьте текст ещё раз.')
    if not 1<=len(text)<=2000:
        return say('Пришлите текст до 2000 символов или ссылку.')
    post(c,team,data,room,pid,text)
    clear()
    if shared:
        say('В беседу «'+label+'» отправлено. Следующий обычный текст получит только завуч.',
            [('Написать ещё в беседу','talk:'+r)])
    else:
        say('Передано завучу лично.')
