import unittest
from unittest.mock import patch
import telegram_bot as tg
import teams
import test_teams


class TelegramTests(unittest.TestCase):
    setUpBase = test_teams.WorkspaceTests.setUp
    register = test_teams.WorkspaceTests.register
    call = test_teams.WorkspaceTests.call
    post = test_teams.WorkspaceTests.post
    assign = test_teams.WorkspaceTests.assign

    def setUp(self):
        self.setUpBase()
        self.seq=0
        self.post(self.owner,'/saveStaff',name='Alice',role='Teacher',capacity=90)
        self.assign()
        for name,value in [('bot','test_bot'),('call',lambda *a,**kw:dict(ok=True))]:
            mock=patch.object(tg,name,value)
            mock.start()
            self.addCleanup(mock.stop)
        self.link()
        self.send('send','e')

    def link(self):
        code=self.send('link',2)['link'].split('=')[1]
        self.update('/start '+code)
        self.update('bind:'+code,True)
        self.update('bind:'+code,True,44)
        self.assertEqual(self.db.execute('select uid from tg_people').fetchone()[0],33)

    def send(self,op,id):
        return self.post(self.owner,'/telegram',op=op,id=id)

    def update(self,line,button=False,user=33):
        self.seq+=1
        m={'chat':dict(type='private',id=user),'from':dict(id=user,first_name='Bob'),'text':line}
        u=dict(update_id=self.seq,message=m)
        if button:
            u=dict(update_id=self.seq,callback_query={'message':m,'from':m['from'],'data':line})
        tg.process(self.db,u)
        tg.process(self.db,u)

    def task(self):
        return next(tg.assignments(self.db,33,33))[2]

    def click(self,op):
        self.update(op+':'+self.task()['tgKey'],True)

    def manager(self,op):
        self.post(self.owner,op=op,id='t',text='OK')

    def test_full(self):
        while tg.deliver(self.db):
            pass
        self.assertEqual(self.task()['delivery'],'Отправлено')
        with self.assertRaises(teams.Problem):
            self.send('send','e')
        self.update('/tasks')
        old='accept:'+self.task()['tgKey']
        self.update(old,True,44)
        self.assertEqual(self.task()['agreement'],'pending')
        self.click('counter')
        self.update('45 мин')
        self.manager('agree')
        self.assertEqual(self.task()['min'],45)
        self.update(old,True)
        self.assertEqual(self.task()['agreement'],'pending')
        self.click('accept')
        self.click('delay')
        self.update('2027-01-04')
        self.manager('agree')
        self.click('accept')
        self.click('help')
        self.update('Help')
        self.manager('support')
        for op in ('revise','approve'):
            self.click('submit')
            self.update('Done')
            self.manager(op)
        self.assertTrue(self.task()['done'])

    def test_decline(self):
        self.click('decline')
        self.update('Busy')
        self.assertEqual(self.task()['message'],'Busy')
        self.send('unlink',2)
        self.link()
        self.assertFalse(list(tg.assignments(self.db,33,33)))

    def test_block(self):
        with patch.object(tg,'call',return_value={'error_code':403}):
            while tg.deliver(self.db):
                pass
        self.assertEqual(self.task()['delivery'],'Бот заблокирован')
        self.send('retry','t')
        tg.deliver(self.db)
        self.assertEqual(self.task()['delivery'],'Отправлено')

    def test_team_boundary_and_reassignment(self):
        old=self.task()['tgKey']
        other=self.register('Other')
        self.assertFalse(any(p.get('telegram') for p in self.call(other)['staff']))
        with self.assertRaises(teams.Problem):
            self.send('send','e')
        data=self.post(self.owner,'/saveStaff',name='Carol',role='Teacher',capacity=120)
        data['tasks'][0]['who']=3
        self.post(self.owner,'/planner',title='Replace',events=data['events'],tasks=data['tasks'])
        self.update('accept:'+old,True)
        task=self.call(self.owner)['tasks'][0]
        self.assertEqual(task['who'],3)
        self.assertNotEqual(task['agreement'],'accepted')
        self.assertFalse(list(tg.assignments(self.db,33,33)))

    def test_ambiguous_delivery(self):
        with patch.object(tg,'call',side_effect=TimeoutError):
            while tg.deliver(self.db):
                pass
        self.assertEqual(self.task()['delivery'],'Доставка не подтверждена')
        self.assertFalse(tg.deliver(self.db))

    def test_expired_invite(self):
        self.send('unlink',2)
        code=self.send('link',2)['link'].split('=')[1]
        with self.db:
            self.db.execute('update tg_people set expires=0')
        self.update('bind:'+code,True)
        self.assertIsNone(self.db.execute('select uid from tg_people').fetchone()[0])


    def test_conversation_and_private_counter(self):
        self.click('counter')
        self.update('В 14:00 я занят по личным причинам')
        self.assertEqual(self.task()['agreement'],'pending')
        inbox=self.call(self.owner,'/chat',dict(room='p2'))
        self.assertEqual(inbox['unread'],1)
        self.assertIn('личным',inbox['lines'][-1]['text'])
        reply=dict(room='p2',send=True,nonce='one',members=[2],text='Давайте в 15:00?',read=inbox['lines'][-1]['id'])
        self.call(self.owner,'/chat',reply)
        again=self.call(self.owner,'/chat',reply)
        self.assertEqual(again['unread'],0)
        self.assertEqual(sum(m['text']==reply['text'] for m in again['lines']),1)
        self.assertEqual(self.call(self.register('Elsewhere'),'/chat',dict(room='p2'))['lines'],[])

    def test_event_chat_audience(self):
        import chats
        data=self.post(self.owner,'/saveStaff',name='Carol',role='Teacher',capacity=90)
        self.post(self.owner,'/planner',events=data['events'],title='Two',tasks=[
            *data['tasks'],dict(id='t2',event='e',name='Sound',date='2027-01-03',who=3,min=15)])
        code=self.send('link',3)['link'].split('=')[1]
        self.update('bind:'+code,True,44)
        self.send('send','e')
        team=teams.auth(self.db,self.owner)['team']
        with self.db:
            ref=chats.ref(self.db,team,'ee')
        self.update('talk:'+ref,True,55)
        self.update('talk:'+ref,True,33)
        self.update('Команда <А> готова')
        self.update('Личное сообщение')
        result=self.call(self.owner,'/chat',dict(room='ee'))
        self.assertEqual([m['text'] for m in result['lines']],['Команда <А> готова'])
        delivered=[]
        with patch.object(tg,'call',side_effect=lambda method,**kw:delivered.append(kw) or {'ok':True}):
            while tg.deliver(self.db):
                pass
        self.assertEqual([x['chat_id'] for x in delivered if '&lt;А&gt;' in x['text']],[44])
        self.assertFalse(any('Личное сообщение' in x['text'] for x in delivered))


    def test_independent_decisions(self):
        self.click('accept')
        result=self.post(self.owner,op='scenario',id='t',question='Change order?',choice='self',text='My private step')
        self.assertNotIn('both',result['tasks'][0])
        self.assertNotIn('My private step',str(self.db.execute('SELECT body FROM tg_queue').fetchall()))
        self.click('role_approve')
        self.update('Wait for approval')
        both=self.call(self.owner)['tasks'][0]['both']
        self.assertEqual(both['owner']['choice'],'self')
        self.assertEqual(both['teacher']['choice'],'approve')
        self.post(self.owner,op='resolve',id='t',choice='self',text='Change order until opening')
        self.click('accept')
        self.assertTrue(self.task()['paired'])

    def test_survey_threshold_and_skip(self):
        import delegation,json
        team=teams.auth(self.db,self.owner)['team']
        with self.db:
            self.db.execute('insert into reflections values(?,?,?)',(team,'e',json.dumps([[0]*4 for _ in range(10)])))
            for i in range(3):
                if i:
                    self.db.execute('insert into tg_people(team,person,chat,uid) values(?,?,?,?)',(team,i+2,33+i,33+i))
                self.db.execute('insert into invitations values(?,?,?,?,?)',(team,'e',i+2,33+i,'form'+str(i)))
        for i in range(3):
            chat=i+33
            for suffix in ('','12345-1234','12345-1234'):
                self.seq+=1
                tg.process(self.db,dict(update_id=self.seq,callback_query={'from':{'id':chat},
                    'message':{'message_id':4,'chat':{'id':chat,'type':'private'}},'data':'survey:form'+str(i)+'.'+suffix}))
            stats=self.call(self.owner)['reflections']['e']
            self.assertEqual(stats['total'],i+1)
            self.assertIsNone(stats['items'][5])
            self.assertEqual(stats['items'][0],None if i<2 else [3,0,0,0])

