"""Offline tests. No live messages, no secrets or persistent bindings."""
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import messenger as m


class TelegramTests(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)/'test.db'
        self.db=sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.state=dict(telegram='test_bot',lead='Завуч',people=[dict(id='p',name='Педагог')],
                        tasks=[dict(id='t',owner='p',status='draft',style=0)])
        self.db.execute("CREATE TABLE planner(id INTEGER PRIMARY KEY, rev INTEGER,data TEXT)")
        self.db.execute("INSERT INTO planner VALUES (1,0,?)",(json.dumps(self.state),))
        self.db.commit()
        data=self.action('invite')
        self.assertTrue(data['qr'])
        self.start='/start '+data['url'].split('=')[1]
        self.bind(10)
        self.bind(20)
        self.assertEqual(self.action('contacts')['contacts']['p']['chat'],10)

    def action(self,op,**data):
        return m.action(self.path,'fake',dict(op=op,person='p',rev=0,recipient=10,**data))

    def bind(self,chat):
        with self.db:
            m.incoming(self.db,dict(message={'chat':dict(id=chat,type='private'),
                'from':dict(id=chat,first_name='Test'),'text':self.start}),self.state)

    def send(self):
        self.action('confirm')
        with patch.object(m,'api') as api:
            self.action('send',task='t',message='План')
            self.assertEqual(api.call_args.kwargs['chat_id'],10)
            buttons=api.call_args.kwargs['reply_markup']['inline_keyboard']
            self.code=buttons[0][0]['callback_data'].split(':')[0]

    def respond(self,verb,chat=10):
        q=dict(callback_query={'message':dict(chat=dict(id=chat,type='private')),
            'from':dict(id=chat),'data':self.code+':'+verb})
        with self.db:
            m.incoming(self.db,q,m.load(self.db)[1])
        return m.load(self.db)[1]['tasks'][0]

    def test_voluntary_interest(self):
        self.state.update(surveys=[dict(id="abc",event="Тур",week="2026-12-21",answers={},open=True)])
        self.state["tasks"][0].update(event="Тур",date="2026-12-23")
        msg=dict(message={"from":{"id":10},"chat":dict(id=10,type="private"),"text":"/start project_abc"})
        self.assertNotIn("reply_markup",m.incoming(self.db,msg,self.state))
        self.action('confirm')
        with self.db:
            m.commit(self.db,self.state)
        result=m.incoming(self.db,msg,self.state)
        self.code=result["reply_markup"]["inline_keyboard"][0][0]["callback_data"].split(":")[0]
        def answers():
            return m.load(self.db)[1]["surveys"][0]["answers"]
        self.respond("yes",chat=99)
        self.assertEqual(answers(),{})
        self.assertEqual(self.respond("yes")["status"],"draft")
        self.assertEqual(answers(),{"p":"yes"})
        self.respond("no")
        self.assertEqual(answers(),{"p":"no"})
        self.respond("clear")
        self.assertEqual(answers(),{})
        with self.db:
            self.state['surveys'][0]['open']=False
            m.commit(self.db,self.state)
        self.respond("yes")
        self.assertEqual(answers(),{})

    def test_internal_review_and_refusal(self):
        self.send()
        with self.db:
            old=m.load(self.db)[1]
            new=json.loads(json.dumps(old))
            new['tasks'][0].update(review='Обсудили',situation='Второй вопрос')
            m.reconcile(self.db,old,new)
            m.commit(self.db,new)
        self.assertEqual(self.respond('no')['owner'],'')
        self.assertNotIn('review',m.load(self.db)[1]['tasks'][0])

    def test_requires_approval(self):
        with patch.object(m,'api') as api,self.assertRaises(ValueError):
            self.action('send',task='t',message='План')
        api.assert_not_called()

    def test_lifecycle(self):
        self.send()
        self.assertEqual(self.respond('yes',20)['status'],'offer')
        self.assertEqual(self.respond('ready')['status'],'offer')
        self.assertEqual(self.respond('yes')['status'],'active')
        self.assertEqual(self.respond('no')['status'],'active')
        self.assertEqual(self.respond('ready')['status'],'ready')
        self.assertEqual(self.respond('help')['status'],'ready')

    def test_decline(self):
        self.send()
        t=self.respond('no')
        self.assertEqual(t['declined'],['p'])
        self.assertEqual(t['owner'],'')

    def test_help_before_acceptance(self):
        self.send()
        self.assertEqual(self.respond('help')['beforeHelp'],'offer')

    def test_outdated_keyboard(self):
        self.send()
        old=m.load(self.db)[1]
        with self.db:
            m.reconcile(self.db,old,self.state)
        self.assertEqual(self.respond('yes')['status'],'offer')

    def test_delivery_failure_keeps_draft(self):
        self.action('confirm')
        with patch.object(m,'api',side_effect=ValueError('offline')),self.assertRaises(ValueError):
            self.action('send',task='t',message='План')
        self.assertEqual(m.load(self.db)[1]['tasks'][0]['status'],'draft')


if __name__=='__main__':
    unittest.main()

