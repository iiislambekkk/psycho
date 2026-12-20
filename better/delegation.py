"""Independent decisions and a voluntary post-event questionnaire."""
import json
import re
import secrets

QUESTIONS = [
    'Я понимал, какого результата от меня ждут.',
    'Я знал, что могу менять самостоятельно.',
    'Я знал, к кому обратиться при споре.',
    'Я мог выбрать способ выполнения задачи.',
    'Мне хватило времени.',
    'Я мог получить помощь коллеги.',
    'Я мог без опасений сказать о перегрузке.',
    'Я мог сообщить об ошибке до того, как её заметят другие.',
    'Я понимал, почему поручение досталось мне.',
    'Я мог предложить другой вариант распределения работы.'
]
CHOICES = {'self':'Решаю сам', 'consult':'Сначала обсуждаю', 'approve':'Жду разрешения'}


def init(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS reflections(team,event,counts,PRIMARY KEY(team,event));
    CREATE TABLE IF NOT EXISTS invitations(team,event,person,chat,code UNIQUE,PRIMARY KEY(team,event,person));
    CREATE TRIGGER IF NOT EXISTS remove_reflections AFTER DELETE ON workspaces BEGIN
      DELETE FROM reflections WHERE team=old.id;
      DELETE FROM invitations WHERE team=old.id;
    END;
    CREATE TRIGGER IF NOT EXISTS detach_forms AFTER DELETE ON tg_people BEGIN
      DELETE FROM invitations WHERE team=old.team AND person=old.person;
    END;
    """)


def decorate(c,team,data):
    data['reflectionQuestions']=QUESTIONS
    data['reflections']={}
    for event,raw in c.execute('SELECT event,counts FROM reflections WHERE team=?',(team,)):
        counts=json.loads(raw)
        n=sum(counts[0])
        data['reflections'][event]=dict(total=n,items=[row if sum(row[:3])>=3 else None for row in counts])


def invite(c,team,data,event):
    import teams, telegram_bot as tg
    e=teams.find(data['events'],event)
    people={t['who'] for t in data['tasks'] if t['event']==event and t.get('tgKey') and t['agreement']=='approved'}
    contacts=[(pid,addr[0]) for pid in people if (addr:=tg.binding(c,team,pid))]
    teams.require(len(contacts)>=3,'Нужны три подключённых сотрудника с принятыми результатами.',400)
    teams.require(not c.execute('SELECT 1 FROM reflections WHERE team=? AND event=?',(team,event)).fetchone(),'Анкета уже открыта.')
    c.execute('INSERT INTO reflections VALUES(?,?,?)',(team,event,json.dumps([[0]*4 for _ in QUESTIONS])))
    for pid,chat in contacts:
        code=secrets.token_urlsafe(15)
        c.execute('INSERT INTO invitations VALUES(?,?,?,?,?)',(team,event,pid,chat,code))
        tg.queue(c,team,chat,'Спасибо за работу! Как прошло мероприятие «'+e['name']+'»?\n\n'
                 'Можно добровольно оценить одно своё поручение. Завуч увидит только сводку по вопросам с тремя и более ответами. '
                 'Ответы обрабатывает бот, в личный чат завуча они не попадут.',
                 [('Ответить на 10 вопросов','survey:'+code)],'survey:'+code)


def survey(c,uid,chat,code,text,callback,say,clear):
    row=c.execute("""SELECT i.team,i.event,r.counts FROM invitations i JOIN reflections r USING(team,event)
                     JOIN tg_people p USING(team,person,chat) WHERE i.code=? AND i.chat=? AND p.uid=?""",(code,chat,uid)).fetchone()
    if not row:
        clear()
        return say('Анкета уже заполнена или закрыта.')
    values=text
    if not re.fullmatch('[1-5-]{0,10}',values):
        return say('Откройте анкету заново.')
    if len(values)<10:
        import telegram_bot as tg
        step=len(values)
        line=f'{step+1} из 10 · '+QUESTIONS[step]+'\n\n1 — совсем не согласен, 5 — полностью согласен.'
        buttons=[dict(text=v,callback_data='survey:'+code+'.'+values+v) for v in '12345']
        keyboard=[buttons,[dict(text='Пропустить',callback_data='survey:'+code+'.'+values+'-')]]
        body=dict(chat_id=chat,message_id=callback['message']['message_id'],text=line,reply_markup=dict(inline_keyboard=keyboard))
        c.execute('INSERT INTO tg_queue(team,chat,key,body) VALUES(?,?,?,?)',(row[0],chat,'survey:'+code,json.dumps(body)))
        tg.wake.set()
        return
    team,event,raw=row
    counts=json.loads(raw)
    for line,v in zip(counts,values):
        line[3 if v=='-' else 0 if v<'3' else 1 if v=='3' else 2]+=1
    c.execute('UPDATE reflections SET counts=? WHERE team=? AND event=?',(json.dumps(counts),team,event))
    c.execute('DELETE FROM invitations WHERE code=?',(code,))
    c.execute('UPDATE workspaces SET rev=rev+1 WHERE id=?',(team,))
    body=dict(chat_id=chat,message_id=callback['message']['message_id'],text='Спасибо! Оценки добавлены в общую сводку.')
    c.execute('INSERT INTO tg_queue(team,chat,key,body) VALUES(?,?,?,?)',(team,chat,'',json.dumps(body)))


def compare(t):
    answers=t['answers']
    a,b=answers['owner'],answers['teacher']
    return ('Вы выбрали одинаковый уровень самостоятельности. Сравните первые действия.' if a['choice']==b['choice']
            else 'Вы по-разному поняли, кто принимает решение. Обсудите границу полномочий.')+(
            '\n\nЗавуч о роли исполнителя — '+CHOICES[a['choice']]+'\n'+a['text']+
            '\n\nВаш ответ — '+CHOICES[b['choice']]+'\n'+b['text'])


def ask(c,team,t,chat):
    import telegram_bot as tg
    buttons=[(name,'role_'+value+':'+t['tgKey']) for value,name in CHOICES.items()]
    tg.queue(c,team,chat,'Как бы вы поступили?\n\n'+t['question']+
             '\n\nЗавуч уже записал свой ответ. Вы увидите его после своего. Это сверка договорённости, правильной оценки здесь нет.',
             buttons,t['tgKey'])


def answer(c,uid,chat,team,data,t,op,text,callback,say,clear):
    import teams,telegram_bot as tg
    choice=op[5:]
    answers=t.get('answers',{})
    if (choice not in CHOICES or t['agreement']!='accepted' or 'owner' not in answers or 'teacher' in answers):
        return say('Эта сверка уже завершена.')
    if callback:
        c.execute('INSERT OR REPLACE INTO tg_dialog VALUES(?,?,?)',(uid,t['tgKey'],op))
        return say('Что сделаете первым шагом? Напишите своими словами. Отмена — /cancel')
    if not 1<=len(text)<=800:
        return say('Напишите первый шаг текстом до 800 символов.')
    teams.task_action(data,dict(owner=False,person=t['who']),dict(op='answer',id=t['id'],choice=choice,text=text),'Telegram')
    clear()
    tg.history(c,team,t,'Оба ответа получены')
    tg.save(c,team,data)
    say(t['name']+'\n\n'+compare(t))
