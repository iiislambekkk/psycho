"""Local accounts, workspaces and server-authorized delegation transitions."""
import datetime as dt
import base64
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from http.cookies import SimpleCookie

DAY = 86400
COOKIE = 'balance_team_v1'
EMPTY = {'events': [], 'tasks': [], 'staff': [], 'log': [], 'decisions': [], 'polls': []}


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def require(ok, msg='Недостаточно прав для этого действия.', status=403):
    if not ok:
        raise Problem(msg, status)


import chats, delegation
import telegram_bot as tg

def init(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS workspaces(
        id TEXT PRIMARY KEY, title TEXT NOT NULL, rev INTEGER DEFAULT 0, data TEXT NOT NULL,
        expires INTEGER);
    CREATE TABLE IF NOT EXISTS members(
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt BLOB, digest BLOB,
        team TEXT NOT NULL, person INTEGER NOT NULL, UNIQUE(team,person));
    CREATE TABLE IF NOT EXISTS staff_files(
        team TEXT, person INTEGER, name TEXT, content BLOB, PRIMARY KEY(team,person));
    CREATE TABLE IF NOT EXISTS sessions(
        hash TEXT PRIMARY KEY, member TEXT, expires INTEGER, demo TEXT, actor INTEGER);
    CREATE TABLE IF NOT EXISTS invites(
        hash TEXT PRIMARY KEY, team TEXT, person INTEGER, expires INTEGER, UNIQUE(team,person));
    CREATE TABLE IF NOT EXISTS responses(
        team TEXT, poll TEXT, person INTEGER, PRIMARY KEY(team,poll,person));
    CREATE TABLE IF NOT EXISTS ballot_participants(
        team TEXT, decision TEXT, person INTEGER, PRIMARY KEY(team,decision,person));
    CREATE TABLE IF NOT EXISTS plan_undo(
        team TEXT PRIMARY KEY, revision INTEGER, data TEXT);
    CREATE TABLE IF NOT EXISTS failures(id TEXT PRIMARY KEY, n INTEGER, until INTEGER);
    """)
    tg.init(c)
    chats.init(c)
    delegation.init(c)


def uid():
    return secrets.token_hex(16)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'))


def password(s, salt):
    return hashlib.scrypt(s.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64*1024**2)


def string(data, key, size=300, optional=False):
    v = data.get(key, '')
    require(isinstance(v, str) and len(v.strip()) <= size and (optional or v.strip()),
            'Заполните поля и проверьте длину текста.', 400)
    return v.strip()


def number(n, low=1, high=10080):
    require(type(n) is int and low <= n <= high, 'Проверьте числовое значение.', 400)
    return n


def date(s):
    try:
        if dt.date.fromisoformat(s).isoformat() == s:
            return s
    except (ValueError, TypeError):
        pass
    raise Problem('Проверьте дату.')


def find(items, ident):
    item = next((x for x in items if x['id'] == ident), None)
    require(item, 'Запись не найдена. Обновите страницу.', 404)
    return item


def audit(data, title, note=''):
    data['log'] = [dict(at=dt.datetime.now().strftime('%d.%m.%Y %H:%M'),
                        title=title, note=note), *data['log'][:99]]


def session_id(header):
    jar = SimpleCookie()
    jar.load(header or '')
    return digest(jar[COOKIE].value if COOKIE in jar else '')


def auth(c, sid):
    row = c.execute("""SELECT s.member,s.demo,s.actor,m.team,m.person,m.email
      FROM sessions s LEFT JOIN members m ON s.member=m.id
      WHERE s.hash=? AND s.expires>?""", (sid, time.time())).fetchone()
    if not row:
        return None
    member, demo, actor, team, person, email = row
    if not demo and not member:
        return None
    return dict(user=member, team=demo or team, person=actor if demo else person,
                owner=actor == 4 if demo else person == 1, demo=bool(demo),
                email='' if demo else email, view=f'{demo or team}.{actor if demo else person}')


def cleanup(c):
    now = time.time()
    for table in ('sessions', 'invites'):
        c.execute('DELETE FROM '+table+' WHERE expires<?', (now,))
    c.execute('DELETE FROM failures WHERE until<?', (now,))
    c.execute('DELETE FROM staff_files WHERE team IN (SELECT id FROM workspaces WHERE expires<?)', (now,))
    c.execute('DELETE FROM ballot_participants WHERE team IN (SELECT id FROM workspaces WHERE expires<?)', (now,))
    c.execute('DELETE FROM responses WHERE team IN (SELECT id FROM workspaces WHERE expires<?)', (now,))
    c.execute('DELETE FROM plan_undo WHERE team IN (SELECT id FROM workspaces WHERE expires<?)', (now,))
    c.execute('DELETE FROM workspaces WHERE expires<?', (now,))


def open_session(c, sid, path, j):
    cleanup(c)
    me = auth(c, sid)
    if path == '/signout':
        c.execute('DELETE FROM sessions WHERE hash=?', (sid,))
        return ''
    if path == '/demo':
        if me and me['demo']:
            for table in ('responses','plan_undo','ballot_participants','staff_files'):
                c.execute('DELETE FROM '+table+' WHERE team=?',(me['team'],))
            c.execute('DELETE FROM workspaces WHERE id=?',(me['team'],))
        sample = j.get('sample')
        require(isinstance(sample, dict) and len(sample.get('staff', [])) == 4, 'Нет примера.', 400)
        data = {**EMPTY, 'staff': [profile(p, i+1) for i, p in enumerate(sample['staff'])]}
        validate_plan(data, sample, True, set())
        for p in data['staff']:
            p.update(hours=demo_hours(p['id']),hoursConfirmed=True,schedule='По пятницам — выставка проектов')
        data['events'][0]['attendees']=[1,2,3,4]
        for t in data['tasks']:
            if t['id']=='t0':
                t.update(agreement='pending',stage='todo')
            elif t['id']=='t5':
                t.update(agreement='accepted',stage='doing')
        data['events'][0]['agenda']=dict(coordinator=1,liaison=3,limit=60,gap=2,version=1,
            author=data['staff'][3]['name'],read=True,slots=[dict(id=i,name=name,min=8) for i,name in enumerate(
                ['Робототехника','Умная школа','Эко-карта','Мобильный музей','Город будущего','Медиастудия'])])
        data['decisions'] = [dict(id=uid(), name='Можно ли заменить живой показ записью?',
          driver=1, approver=4, consult=2, inform=3, date=data['events'][0]['date'],
          event='expo', options='Включить запись после двух минут сбоя или перенести выступление.',
          ballot=dict(choices=['После двух минут сбоя включить запись', 'Перенести показ в конец программы',
                               'Предложить выступить без проектора'], totals=[0,0,0], count=0, revealed=False),
          comments=[], outcome='', reason='')]
        data['polls'] = [new_poll('Как распределили работу на выставке?')]
        demo = uid()
        c.execute('INSERT INTO workspaces(id,title,data,expires) VALUES(?,?,?,?)',
                  (demo,'Выставка ИТ-проектов',encode(data),time.time()+DAY))
        member = me['user'] if me else None
    elif path in ('/register', '/signin'):
        email = string(j, 'email', 254).casefold()
        require(re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email), 'Проверьте почту.', 400)
        pwd = j.get('password')
        require(isinstance(pwd,str) and 8 <= len(pwd) <= 256, 'Пароль от 8 до 256 символов.', 400)
        demo = None
        if path == '/signin':
            key = digest(email)
            failed = c.execute('SELECT n FROM failures WHERE id=?', (key,)).fetchone()
            require(not failed or failed[0] < 8, 'Слишком много попыток. Повторите через минуту.', 429)
            row = c.execute('SELECT id,salt,digest FROM members WHERE email=?', (email,)).fetchone()
            calculated = password(pwd, row[1] if row else secrets.token_bytes(16))
            if not row or not hmac.compare_digest(calculated, row[2]):
                c.execute('INSERT INTO failures VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1',
                          (key,time.time()+60))
                c.commit()
                raise Problem('Почта или пароль не подходят.',401)
            c.execute('DELETE FROM failures WHERE id=?',(key,))
            member = row[0]
        else:
            name = string(j,'name',80)
            invite = string(j,'invite',80,True)
            member, salt = uid(), secrets.token_bytes(16)
            if invite:
                row = c.execute('SELECT team,person FROM invites WHERE hash=? AND expires>?',
                                (digest(invite),time.time())).fetchone()
                require(row,'Код истёк или уже использован. Попросите новое приглашение.',400)
                team, person = row
                data = json.loads(c.execute('SELECT data FROM workspaces WHERE id=?',(team,)).fetchone()[0])
                find(data['staff'],person)['name'] = name
                for t in data['tasks']:
                    if t['who']==person and not t['done']:
                        t.update(agreement='pending',stage='todo',paired=False)
                audit(data,'В команду вошёл участник',name)
                c.execute('UPDATE workspaces SET data=?,rev=rev+1 WHERE id=?',(encode(data),team))
                c.execute('DELETE FROM invites WHERE hash=?',(digest(invite),))
            else:
                team, person = uid(), 1
                data = {**EMPTY,'staff':[dict(id=1,name=name,role='Руководитель',skills='координация',
                                          capacity=120,schedule='Уточнить график')]}
                c.execute('INSERT INTO workspaces(id,title,data) VALUES(?,?,?)',
                          (team,string(j,'team',90),encode(data)))
            try:
                c.execute('INSERT INTO members VALUES(?,?,?,?,?,?)',
                          (member,email,salt,password(pwd,salt),team,person))
            except sqlite3.IntegrityError:
                raise Problem('Эта почта уже зарегистрирована. Войдите в аккаунт.',409)
    else:
        raise Problem('Неизвестное действие.')
    token = secrets.token_urlsafe(32)
    c.execute('DELETE FROM sessions WHERE hash=?',(sid,))
    c.execute('INSERT INTO sessions VALUES(?,?,?,?,?)',
              (digest(token),member,time.time()+(DAY if demo else 7*DAY),demo,4 if demo else None))
    return token


def profile(p, ident):
    return dict(id=ident,name=string(p,'name',80),role=string(p,'role',100),
                skills=string(p,'skills',500,True),schedule=string(p,'schedule',500,True),
                capacity=number(p.get('capacity'),0))



def demo_hours(person):
    blocks=[]
    for day in range(5):
        def add(kind,start,end):
            blocks.append(dict(day=day,kind=kind,start=start,end=end))
        add('lesson' if person in (2,3) else 'busy',480+30*((person+day)%3),615)
        add('break',615,635)
        if person==2:
            add('lesson',645,720)
        elif person==3:
            add('meeting',660,735)
        else:
            add('free',640,735)
        add('break',735,780)
        if person==2:
            add('duty',780,810)
        add('free',810 if person==2 else 780,1020-(person%3)*15)
    return blocks


def save_hours(c,me,data,j):
    p=find(data['staff'],number(j.get('id'),1,10**9))
    mine=me['person']==p['id']
    require(me['owner'] or mine)
    blocks=j.get('hours')
    require(isinstance(blocks,list) and len(blocks)<=300,'В графике может быть до 300 интервалов.',400)
    cleaned=[]
    for b in blocks:
        kind=string(b,'kind',16)
        require(kind in ('lesson','meeting','busy','duty','break','away','free'),'Проверьте тип интервала.',400)
        start=number(b.get('start'),0,1439)
        end=number(b.get('end'),start+1,1440)
        day=number(b.get('day'),0,6)
        when=b.get('date')
        x=dict(day=day,kind=kind,start=start,end=end)
        if when:
            x['date']=date(when)
            require(dt.date.fromisoformat(when).weekday()==day and kind!='free','Разовая запись должна обозначать занятость.',400)
        require(not any(y['day']==day and y.get('date')==x.get('date') and
                    y['start']<end and start<y['end'] for y in cleaned),
                'Интервалы накладываются друг на друга. Проверьте время.',400)
        cleaned.append(x)
    verbal=me['owner'] and j.get('confirmedOffline') is True and not c.execute(
        'SELECT 1 FROM members WHERE team=? AND person=?',(me['team'],p['id'])).fetchone()
    if cleaned!=p.get('hours',[]) or mine or verbal or 'confirmedOffline' in j:
        p.update(hours=cleaned,hoursConfirmed=mine or verbal)
    attachment=j.get('attachment','keep')
    if attachment!='keep':
        if attachment is None:
            c.execute('DELETE FROM staff_files WHERE team=? AND person=?',(me['team'],p['id']))
        else:
            name=string(attachment,'name',180)
            raw=base64.b64decode(attachment.get('data',''),validate=True)
            magic={'xlsx':b'PK\x03\x04','pdf':b'%PDF-','png':b'\x89PNG\r\n\x1a\n','jpg':b'\xff\xd8\xff','jpeg':b'\xff\xd8\xff'}
            ext=name.rsplit('.',1)[-1].lower()
            require(ext in magic and raw.startswith(magic[ext]) and 0<len(raw)<=8*1024*1024
                    and not re.search(r'[\x00-\x1f<>:"/\\|?*]',name),'Прикрепите PDF, XLSX, JPG или PNG до 8 МБ.',400)
            c.execute('INSERT OR REPLACE INTO staff_files VALUES(?,?,?,?)',(me['team'],p['id'],name,raw))
    audit(data,'График подтверждён' if mine else 'Обновлён график',p['name'])


def public(c, me, row):
    title, rev, raw = row
    data = json.loads(raw)
    linked = {x[0] for x in c.execute('SELECT person FROM members WHERE team=?',(me['team'],))}
    files=dict(c.execute('SELECT person,name FROM staff_files WHERE team=?',(me['team'],)))
    for p in data['staff']:
        p.pop('phone',None)
        if (me['owner'] or me['person']==p['id']) and p['id'] in files:
            p['fileName']=files[p['id']]
        p['linked'] = (me['demo'] and p['id']<=4) or p['id'] in linked
    if me['owner']:
        delegation.decorate(c,me["team"],data)
        tg.decorate(c,me['team'],data)
    for t in data['tasks']:
        t.pop('tgKey',None)
        if not me['owner'] and t['who'] != me['person']:
            for k in ('proposal','message','result','feedback','answers','support','helpReply'):
                t.pop(k,None)
        answers=t.pop('answers',{})
        if answers:
            mine='owner' if me['owner'] else 'teacher'
            t['answered']=mine in answers
            if len(answers)==2:
                t['both']=answers
    participated={x[0] for x in c.execute(
        'SELECT decision FROM ballot_participants WHERE team=? AND person=?',(me['team'],me['person']))}
    for d in data['decisions']:
        ballot=d.get('ballot')
        if ballot:
            ballot['voted']=d['id'] in participated
            if not ballot['revealed'] or ballot['count']<3:
                ballot.pop('totals',None)
    for poll in data['polls']:
        sums = poll.pop('sums')
        poll['voted'] = bool(c.execute('SELECT 1 FROM responses WHERE team=? AND poll=? AND person=?',
                              (me['team'],poll['id'],me['person'])).fetchone())
        if poll['closed'] and poll['count']>=3:
            poll['scores']=[round(x/poll['count'],1) for x in sums]
    return dict(data, v=rev, me=me, title=title)


def validate_plan(data, j, demo, linked):
    """Only the manager can edit the plan. Never trust workflow fields from bulk updates."""
    events,tasks = j.get('events'),j.get('tasks')
    require(isinstance(events,list) and isinstance(tasks,list),'Нет данных плана.',400)
    people={p['id'] for p in data['staff']}
    for items in (events,tasks):
        ids=[string(x,'id',100) for x in items]
        require(len(set(ids))==len(ids) and all(re.fullmatch(r'[\w-]+',s) for s in ids),'Проверьте идентификаторы.',400)
    agendas={e['id']:e for e in data['events'] if 'agenda' in e}
    data['events']=[dict(id=e['id'],name=string(e,'name'),date=date(e.get('date')),
                     **{k:string(e,k,300,True) for k in ('time','type','place','reserved')}) for e in events]
    for event,raw in zip(data['events'],events):
        group=raw.get('attendees',[])
        require(isinstance(group,list) and all(type(i) is int and i in people for i in group),'Проверьте участников события.',400)
        event.update(duration=number(raw.get('duration',60),1,1440),attendees=list(dict.fromkeys(group)))
        if event['id'] in agendas:
            previous=agendas[event['id']]
            agenda=event['agenda']=previous['agenda']
            if any(event[k]!=previous[k] for k in ('date','time','place')):
                require(not agenda.get('pending'),'Перед переносом рассмотрите запрос на продление.',409)
                agenda.update(version=agenda['version']+1,read=False,
                              author=find(data['staff'],4 if demo else 1)['name'])
    before={t['id']:t for t in data['tasks']}
    updated=[]
    for item in tasks:
        old=before.get(item['id'],{})
        who=number(item.get('who',0),0,10**9)
        require(not who or who in people,'Исполнитель не найден.',400)
        find(events,item.get('event'))
        t=dict(id=item['id'],name=string(item,'name'),event=item['event'],who=who,
               date=date(item.get('date')),min=number(item.get('min')),estimate=bool(item.get('estimate')),
               **{k:string(item,k,800,True) for k in ('skill','rule','block','outcome','resource','checkpoint','fallback','question')})
        t['onsite']=item.get('onsite') is True
        for key,valid in [('stage',['todo','doing','help','done']),('autonomy',['self','consult','approve'])]:
            t[key]=item.get(key) or valid[0]
            require(t[key] in valid,'Неизвестный статус или тип полномочий.',400)
        changed=any(old.get(k,'')!=t[k] for k in ('name','min','who','date','event','rule','autonomy','skill','outcome','resource','checkpoint','fallback','question'))
        changed=changed or old.get('onsite',False)!=t['onsite']
        if not changed:
            t={**old,**t}
        else:
            t['paired']=False
            t['comments']=old.get('comments',[])
            t['agreement']='pending' if who in linked and who!=(4 if demo else 1) else 'direct'
            if t['agreement']=='pending':
                t.update(stage='todo',block='')
        if not changed and t.get('agreement') in ('pending','changes','declined','review','approved') and t['stage']!=old['stage']:
            raise Problem('Сначала завершите согласование в карте поручения.')
        if t.get('agreement')=='accepted' and t['stage']=='done':
            raise Problem('Исполнитель должен передать результат на проверку.')
        if t.get('agreement')=='direct':
            t['paired']=bool(item.get('paired'))
        t['done']=t['stage']=='done'
        updated.append(t)
    data['tasks']=updated


def new_poll(name):
    return dict(id=uid(),name=name,count=0,sums=[0]*4,closed=False,action='')
def task_action(data, me, j, actor):
    t = find(data['tasks'], j.get('id'))
    owner, mine = me['owner'], t['who']==me['person']
    op, state = j.get('op'), t.get('agreement','direct')
    require(owner or mine or op=='comment')
    msg=string(j,'text',800,True)
    if op=='comment':
        require(msg,'Напишите комментарий.',400)
        t['comments']=[*t.get('comments',[]),dict(name=actor,text=msg,at=dt.datetime.now().strftime('%d.%m %H:%M'))][-40:]
        return 'Комментарий'
    if op=='answer':
        require(t.get('question') and state=='accepted' and not t.get('paired'))
        roles=('self','consult','approve')
        require(j.get('choice') in roles and msg,'Укажите полномочие и первый шаг.',400)
        side='owner' if owner else 'teacher'
        answers=t.setdefault('answers',{})
        require(side not in answers,'Ваш ответ уже записан.',409)
        answers[side]=dict(choice=j['choice'],text=msg)
        return 'Сверка полномочий'
    if op=='resolve':
        require(owner and len(t.get('answers',{}))==2 and msg and j.get('choice') in ('self','consult','approve'))
        if len({x['choice'] for x in t['answers'].values()})>1 and msg==t['rule']:
            raise Problem('Ответы разошлись. Дополните правило конкретным условием.')
        t.update(rule=msg,autonomy=j['choice'],paired=False,agreement='pending',stage='todo')
        t.pop('answers')
        t['checkRound']=t.get('checkRound',0)+1
        t['confirmRule']=True
        return 'Правило передано на подтверждение'
    if op in ('accept','decline','counter'):
        require(mine and not owner and state=='pending')
        t['message']=msg
        if op=='accept':
            t.update(agreement='accepted',paired=t.pop('confirmRule',False),stage='doing')
            return 'Поручение принято'
        if op=='decline':
            t['agreement']='declined'
            return 'Поручение возвращено'
        t.update(agreement='changes',proposal=dict(min=number(j.get('min')),date=date(j.get('date'))))
        return 'Предложены условия'
    if op in ('resend','agree'):
        require(owner and state in ('declined','changes'))
        if op=='agree':
            require(state=='changes')
            t.update(t['proposal'])
        t.pop('proposal',None)
        t.update(agreement='pending',message=msg)
        return 'Условия отправлены повторно'
    if op=='help':
        require(mine and state in ('direct','accepted') and not t['done'] and msg)
        t.pop('helpReply',None)
        t.update(stage='help',block='Нужна поддержка',support=msg,kind='Ресурс' if j.get('kind')=='resource' else 'Разрешение')
        return 'Запрошена помощь'
    if op=='support':
        require(owner and t['stage']=='help' and msg)
        t.update(stage='doing',block='',helpReply=msg)
        return 'Руководитель ответил'
    if op=='submit':
        require(mine and state in ('accepted','direct') and not t['done'] and msg and t['stage']!='help')
        t.pop('feedback',None)
        t.update(result=msg,agreement='review',stage='doing')
        return 'Результат передан на проверку'
    if op in ('approve','revise','reject'):
        require(owner and state=='review' and (msg or op=='approve'))
        t.update(feedback=msg,done=op=='approve',stage={'approve':'done','revise':'doing','reject':'todo'}[op],
                 agreement={'approve':'approved','revise':'accepted','reject':'declined'}[op])
        return {'approve':'Результат принят','revise':'Запрошена доработка','reject':'Результат отклонён'}[op]
    raise Problem('Недоступное действие.')


def agenda_minutes(slots,gap):
    return sum(s['min'] for s in slots)+gap*(len(slots)-1)


def agenda_action(data,me,j,linked):
    event=find(data['events'],j.get('id'))
    a=event.get('agenda')
    person,owner,op=me['person'],me['owner'],j['op']
    author=find(data['staff'],person)['name']
    if op=='agendaSetup':
        require(owner)
        require(not a or not a.get('pending'),'Сначала рассмотрите запрос на продление.',409)
        coordinator=number(j.get('coordinator'),1,10**9)
        liaison=number(j.get('liaison'),0,10**9)
        require(coordinator in linked and (not liaison or liaison in linked),
                'Выберите участников с доступом к сайту.',400)
        limit=number(j.get('limit'),1,1440)
        gap=number(j.get('gap'),0,60)
        slots=j.get('slots')
        require(isinstance(slots,list) and 1<=len(slots)<=30,'В программе от 1 до 30 выступлений.',400)
        slots=[dict(id=i,name=string(s,'name',80),min=number(s.get('min'),1,180))
               for i,s in enumerate(slots)]
        require(agenda_minutes(slots,gap)<=limit,'Программа с перерывами не помещается в указанный лимит.',400)
        event['agenda']=dict(coordinator=coordinator,liaison=liaison,limit=limit,gap=gap,
                             slots=slots,version=(a or {}).get('version',0)+1,author=author,read=False)
        return 'Программа опубликована'
    require(a,'Программа не найдена.',404)
    if op=='agendaReceipt':
        require(person==a['liaison'] and not a['read'])
        a['read']=True
        return 'Связной подтвердил оповещение участников'
    if op=='agendaPublish':
        require(owner or person==a['coordinator'])
        require(not a.get('pending'),'Сначала рассмотрите продление.',409)
        proposed=j.get('slots')
        names={s['id']:s['name'] for s in a['slots']}
        require(isinstance(proposed,list) and len(proposed)==len(names),'Состав программы изменился.',400)
        ids=[number(s.get('id'),0,29) for s in proposed]
        require(set(ids)==set(names),'Проверьте список выступлений.',400)
        slots=[dict(id=s['id'],name=names[s['id']],min=number(s.get('min'),1,180)) for s in proposed]
        require(slots!=a['slots'],'Программа не изменилась.',400)
        minutes=agenda_minutes(slots,a['gap'])
        require(minutes<=1440,'Программа должна уложиться в сутки.',400)
        if minutes>a['limit']:
            a['pending']=dict(slots=slots,minutes=minutes,author=author,reason=string(j,'reason',800))
            return 'Запрошено продление на %d мин' % (minutes-a['limit'])
        title='Координатор обновил программу' if not owner else 'Обновлена программа'
    else:
        require(owner and a.get('pending'))
        pending=a.pop('pending')
        if op=='agendaReject':
            a['reply']=string(j,'reason',800)
            return 'Продление отклонено'
        require(op=='agendaApprove')
        slots=pending['slots']
        a['limit']=pending['minutes']
        title='Продление согласовано'
    a.pop('reply',None)
    a.update(slots=slots,read=False,version=a['version']+1,author=author)
    return title


def change(c, me, data, j, path):
    team, person, owner = me['team'], me['person'], me['owner']
    actor=find(data['staff'],person)['name']
    linked={p['id'] for p in data['staff']} if me['demo'] else {
        x[0] for x in c.execute('SELECT person FROM members WHERE team=?',(team,))}
    op=j.get('op')
    if path=='/planner':
        require(owner)
        validate_plan(data,j,me['demo'],linked)
        audit(data,string(j,'title',500),actor+' · '+string(j,'note',3000,True))
        return
    if path in ('/saveStaff','/removeStaff'):
        i=j.get('id')
        require(owner or (person==i and path=='/saveStaff'))
        p=find(data['staff'],i) if i else None
        if path=='/removeStaff':
            require(i not in linked and not any(t['who']==i for t in data['tasks']) and
                not any(i in [x[k] for k in ('driver','approver','consult','inform')] for x in data['decisions']),
                'Участник зарегистрирован или связан с поручением либо решением.',400)
            data['staff'].remove(p)
            for ev in data['events']:
                ev['attendees']=[pid for pid in ev.get('attendees',[]) if pid!=i]
            c.execute('DELETE FROM staff_files WHERE team=? AND person=?',(team,i))
            c.execute('DELETE FROM invites WHERE team=? AND person=?',(team,i))
        elif p:
            p.update(profile(j,i))
        else:
            p=profile(j,max(x['id'] for x in data['staff'])+1)
            data['staff'].append(p)
        audit(data,'Изменение команды',actor+' · '+p['name'])
        return
    require(path=='/team','Нет такого раздела.',404)
    if op=='reflect':
        require(owner)
        delegation.invite(c,team,data,j['id'])
        return
    if op=='scenario':
        require(owner)
        t=find(data['tasks'],j['id'])
        require(t.get('tgKey') and t['agreement']=='accepted' and not t.get('answers'))
        t.update(question=string(j,'question',800),paired=False)
        j['op']=op='answer'
    if op=='replyStatus':
        require(owner)
        t=find(data['tasks'],j.get('id'))
        require(t['who'] and (me['demo'] or t['who'] not in linked or t['who']==person))
        status=j.get('status')
        require(status in ('waiting','yes','no','done'),'Проверьте ответ.',400)
        t.update(replyStatus=status,done=status=='done',stage={'done':'done','yes':'doing'}.get(status,'todo'),
                 agreement='declined' if status=='no' else 'direct')
        audit(data,'Ответ по поручению',t['name']+' · '+{'yes':'Согласие','no':'Отказ','waiting':'Ждём ответа','done':'Готово'}[status])
        return
    if op=='hours':
        return save_hours(c,me,data,j)
    if op=='invite':
        i=find(data['staff'],j.get('id'))['id']
        require(owner and i not in linked and not me['demo'])
        code=secrets.token_urlsafe(16)
        c.execute('INSERT OR REPLACE INTO invites VALUES(?,?,?,?)',(digest(code),team,i,time.time()+2*DAY))
        return code
    if op in ('agendaSetup','agendaPublish','agendaApprove','agendaReject','agendaReceipt'):
        title=agenda_action(data,me,j,linked)
        actor+=' · '+find(data['events'],j['id'])['name']
    elif op=='decide':
        require(owner)
        if j.get('event'):find(data['events'],j['event'])
        roles={k:number(j.get(k),0,10**9) for k in ('driver','approver','consult','inform')}
        require(roles['driver'] and roles['approver'],'Укажите ведущего и принимающего решение.',400)
        require(roles['approver'] in linked,'Решение должен принять участник с доступом к сайту.',400)
        for i in roles.values():
            if i:find(data['staff'],i)
        d=dict(id=uid(),**roles,name=string(j,'name'),date=date(j.get('date')),event=j.get('event',''),
               options=string(j,'options',800),comments=[],outcome='',reason='')
        data['decisions'].insert(0,d)
        title='Открыт вопрос'
    elif op in ('startBallot','castBallot','revealBallot'):
        d=find(data['decisions'],j.get('id'))
        require(not d['outcome'],'Решение уже принято.',409)
        ballot=d.get('ballot')
        if op=='castBallot':
            require(ballot and not ballot['revealed'],'Сбор завершён.',409)
            index=number(j.get('choice'),0,len(ballot['choices'])-1)
            try:
                c.execute('INSERT INTO ballot_participants VALUES(?,?,?)',(team,d['id'],person))
            except sqlite3.IntegrityError:
                raise Problem('Ваше мнение уже учтено.',409)
            ballot['totals'][index]+=1
            ballot['count']+=1
            return
        require(owner or person in (d['driver'],d['approver']))
        if op=='startBallot':
            choices=j.get('choices')
            require(not ballot,'Сбор уже проводился.',409)
            require(isinstance(choices,list) and 2<=len(choices)<=4,'Добавьте от двух до четырёх вариантов.',400)
            choices=[string({'value':v},'value',160) for v in choices]
            require(len({s.casefold() for s in choices})==len(choices),'Варианты должны различаться.',400)
            d['ballot']=dict(choices=choices,totals=[0]*len(choices),count=0,revealed=False)
            title='Открыт сбор мнений'
        else:
            require(ballot and not ballot['revealed'] and ballot['count']>=3,
                    'Для публикации нужны три разных участника.',400)
            ballot['revealed']=True
            title='Результаты обсуждения открыты'
        actor+=' · '+d['name']
    elif op=='receipt':
        d=find(data['decisions'],j.get('id'))
        require(person==d['inform'] and d['outcome'])
        d['read']=True
        title='Решение получено'
    elif op in ('advise','decision'):
        d=find(data['decisions'],j.get('id'))
        require(not d['outcome'])
        if op=='advise':
            require(person in (d['driver'],d['consult'],d['approver']))
            d['comments'].append(dict(name=actor,text=string(j,'text',800)))
            title='Добавлено мнение'
        else:
            require(person==d['approver'])
            d.update(outcome=string(j,'text',800),reason=string(j,'reason',800),
                     closed=dt.date.today().isoformat())
            title='Решение принято'
    elif op=='poll':
        require(owner)
        require(not any(not p['closed'] for p in data['polls']),'Сначала закройте текущий опрос.',400)
        data['polls'].insert(0,new_poll(string(j,'name')))
        title='Открыт опрос'
    elif op in ('vote','closePoll','improve'):
        poll=find(data['polls'],j.get('id'))
        if op=='vote':
            values=j.get('values')
            require(not poll['closed'] and isinstance(values,list) and len(values)==4)
            scores=[number(v,1,5) for v in values]
            try:
                c.execute('INSERT INTO responses VALUES(?,?,?)',(team,poll['id'],person))
            except sqlite3.IntegrityError:
                raise Problem('Вы уже ответили.',409)
            poll['sums']=[a+b for a,b in zip(poll['sums'],scores)]
            poll['count']+=1
            return
        require(owner)
        if op=='closePoll':
            require(not poll['closed'])
            poll['closed']=True
            title='Опрос завершён'
        else:
            require(poll['closed'])
            poll['action']=string(j,'text',800)
            title='Договорённость по итогам опроса'
    else:
        title=task_action(data,me,j,actor)
        actor+=' · '+find(data['tasks'],j.get('id'))['name']
    audit(data,title,actor)


def handle(c, sid, path, j, view):
    if j is not None:
        c.execute('BEGIN IMMEDIATE')
    if path in ('/register','/signin','/demo','/signout') and j is not None:
        token=open_session(c,sid,path,j)
        return {'ok':True},token
    me=auth(c,sid)
    if path=='/session':
        return {'me':me},None
    require(me,'Войдите в «Баланс».',401)
    require(view==me['view'],'В этой вкладке сменился пользователь. Обновите страницу.',409)
    if path=='/staffFile' and j is not None:
        pid=number(j.get('id'),1,10**9)
        require(me['owner'] or me['person']==pid)
        file=c.execute('SELECT name,content FROM staff_files WHERE team=? AND person=?',(me['team'],pid)).fetchone()
        require(file,'Файл не найден.',404)
        return dict(name=file[0],data=base64.b64encode(file[1]).decode('ascii')),None
    if path=='/switch' and j is not None:
        require(me['demo'])
        actor=number(j.get('id'),0,4)
        if not actor:
            c.execute('DELETE FROM staff_files WHERE team=?',(me['team'],))
            c.execute('DELETE FROM ballot_participants WHERE team=?',(me['team'],))
            c.execute('DELETE FROM responses WHERE team=?',(me['team'],))
            c.execute('DELETE FROM plan_undo WHERE team=?',(me['team'],))
            c.execute('DELETE FROM workspaces WHERE id=?',(me['team'],))
            c.execute('UPDATE sessions SET demo=NULL,actor=NULL WHERE hash=?',(sid,))
        else:
            c.execute('UPDATE sessions SET actor=? WHERE hash=?',(actor,sid))
        return {'ok':True},None
    row=c.execute('SELECT title,rev,data FROM workspaces WHERE id=?',(me['team'],)).fetchone()
    require(row,'Сессия истекла. Войдите снова.',401)
    if path=='/chat' and j is not None:
        return chats.api(c,me,json.loads(row[2]),j),None
    if path=='/revision':
        return {'v':row[1],'telegram':tg.status,'unread':chats.unread(c,me['team']) if me['owner'] else 0},None
    if j is None:
        require(path=='/planner','Страница не найдена.',404)
        return public(c,me,row),None
    # Responses append to immutable options. A parallel vote doesn't invalidate
    # another person's form. The transaction rechecks participation and closure.
    response=path=='/team' and j.get('op') in ('castBallot','vote')
    rev=j.get('v')
    require(type(rev) is int and (rev==row[1] or response and 0<=rev<row[1]),
            'Команда уже изменила план. Обновите страницу и повторите действие.',409)
    data=json.loads(row[2])
    code=None
    extra={}
    if path=='/telegram':
        extra=tg.manage(c,me,data,j)
    elif path=='/undo':
        require(me['owner'])
        old=c.execute('SELECT data FROM plan_undo WHERE team=? AND revision=?',(me['team'],row[1])).fetchone()
        require(old,'План уже изменился. Отмена недоступна.',409)
        data.update(json.loads(old[0]))
        audit(data,'Отмена',data['log'][0]['title'])
    else:
        if path=='/planner' and me['owner']:
            previous=encode({k:data[k] for k in ('events','tasks')})
            c.execute('INSERT OR REPLACE INTO plan_undo VALUES(?,?,?)',(me['team'],row[1]+1,previous))
        code=change(c,me,data,j,path)
    if path!='/planner':
        c.execute('DELETE FROM plan_undo WHERE team=?',(me['team'],))
    tg.after(c,me,data,path,j)
    raw=encode(data)
    require(len(raw)<5000000,'Слишком много записей в команде.',400)
    c.execute('UPDATE workspaces SET rev=rev+1,data=? WHERE id=?',(raw,me['team']))
    result=public(c,me,(row[0],row[1]+1,raw))
    result.update(extra)
    if code:result['invite']=code
    return result,None
