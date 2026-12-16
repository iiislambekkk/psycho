"""In-memory integration tests. Run python -m unittest discover -s tests in better."""
import sqlite3
import unittest

import teams


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        teams.init(self.db)
        self.owner = self.register('Owner')

    def register(self, name, invite=''):
        with self.db:
            _, token = teams.handle(self.db, '', '/register', dict(name=name, email=name+'@example.org',
                password='local-test', team='School', invite=invite), '')
        return teams.digest(token)

    def call(self, sid, path='/planner', body=None):
        with self.db:
            me = teams.auth(self.db, sid)
            result, _ = teams.handle(self.db, sid, path, body, me['view'] if me else '')
            return result

    def post(self, sid, path='/team', **kwargs):
        return self.call(sid, path, dict(v=self.call(sid)['v'], **kwargs))

    def invite(self, name):
        data = self.post(self.owner, '/saveStaff', name=name, role='Teacher', capacity=90)
        code = self.post(self.owner, op='invite', id=data['staff'][-1]['id'])['invite']
        return self.register(name, code), code

    def assign(self):
        self.post(self.owner, '/planner', events=[dict(id='e', name='Fair', date='2027-01-05')],
                  title='Assign', tasks=[dict(id='t', name='Plan', date='2027-01-03', event='e',
                  who=2, min=25, rule='Send', question='Who decides?', agreement='approved')])

    def test_sessions_invite_roles_and_version(self):
        teacher, code = self.invite('Teacher')
        with self.assertRaises(teams.Problem):
            self.register('Intruder', code)
        with self.assertRaises(teams.Problem):
            self.call('signed-out')
        with self.assertRaises(teams.Problem):
            self.post(teacher, '/planner', events=[], tasks=[], title='Override')
        other = self.register('Other')
        self.assign()
        self.assertEqual(self.call(other)['tasks'], [])
        self.assertEqual(self.call(teacher)['tasks'][0]['agreement'], 'pending')
        with self.assertRaises(teams.Problem):
            self.call(self.owner, '/planner', dict(v=0, title='Old', tasks=[], events=[]))
        with self.assertRaises(teams.Problem):
            self.post(self.owner, id='t', op='accept')

    def test_independent_answers_negotiation_and_review(self):
        teacher, _ = self.invite('Teacher')
        colleague, _ = self.invite('Colleague')
        self.assign()
        def act(sid, op, **values):
            return self.post(sid, op=op, id='t', **values)['tasks'][0]
        act(teacher, 'counter', min=40, date='2027-01-04', text='private note')
        self.assertNotIn('proposal', self.call(colleague)['tasks'][0])
        self.assertEqual(act(self.owner, 'agree')['min'], 40)
        act(teacher, 'accept')
        act(teacher, 'answer', choice='approve', text='Wait')
        self.assertNotIn('Wait', str(self.call(self.owner)['tasks']))
        self.assertIn('both', act(self.owner, 'answer', choice='self', text='Send'))
        self.assertNotIn('both', self.call(colleague)['tasks'][0])
        with self.assertRaises(teams.Problem):
            act(self.owner, 'resolve', choice='self', text='Send')
        act(self.owner, 'resolve', choice='self', text='Send only before 12')
        self.assertTrue(act(teacher, 'accept')['paired'])
        act(teacher, 'help', text='Private', kind='resource')
        act(self.owner, 'support', text='Private help')
        self.assertNotIn('Private', str(self.call(colleague)))
        act(teacher, 'submit', text='Draft')
        act(self.owner, 'revise', text='Fix')
        act(teacher, 'submit', text='Final')
        self.assertTrue(act(self.owner, 'approve')['done'])

    def test_poll_threshold_and_single_vote(self):
        teacher, _ = self.invite('Teacher')
        other, _ = self.invite('Other')
        for people in ([teacher, other], [self.owner, teacher, other]):
            pid=self.post(self.owner,op='poll',name='Feedback')['polls'][0]['id']
            for sid in people:
                result=self.post(sid,id=pid,op='vote',values=[5,4,3,2])['polls'][0]
                self.assertNotIn('sums',result)
                self.assertNotIn('scores',result)
            with self.assertRaises(teams.Problem):
                self.post(teacher,id=pid,op='vote',values=[5,4,3,2])
            poll=self.post(self.owner,id=pid,op='closePoll')['polls'][0]
            self.assertEqual(poll.get('scores'),[5,4,3,2] if len(people)==3 else None)

    def test_decision_authority_and_receipt(self):
        teacher,_=self.invite('Teacher')
        d=self.post(self.owner,op='decide',name='Switch?',driver=1,approver=2,consult=0,
                    inform=1,date='2027-01-01',options='a or b')['decisions'][0]
        action=dict(id=d['id'],op='decision',text='a',reason='Time')
        with self.assertRaises(teams.Problem):
            self.post(self.owner,**action)
        self.post(teacher,**action)
        self.assertTrue(self.post(self.owner,op='receipt',id=d['id'])['decisions'][0]['read'])

    def test_undo_preserves_previous_agreement(self):
        teacher,_=self.invite('Teacher')
        self.assign()
        plan=self.post(teacher,id='t',op='accept')
        plan['tasks'][0]['min']=80
        self.post(self.owner,'/planner',events=plan['events'],tasks=plan['tasks'],title='Update')
        task=self.post(self.owner,'/undo')['tasks'][0]
        self.assertEqual((task['agreement'],task['min']),('accepted',25))

    def test_ballot_hidden_until_reveal_and_closed_afterwards(self):
        driver,_=self.invite('Driver')
        peer,_=self.invite('Peer')
        d=self.post(self.owner,op='decide',name='Which?',driver=2,approver=1,consult=0,
                    inform=3,date='2027-01-01',options='a or b')['decisions'][0]
        def act(sid,op,**kw):
            return self.post(sid,op=op,id=d['id'],**kw)['decisions'][0]['ballot']
        for sid,choices in [(peer,['a','b']),(driver,['A','a']),(driver,['a'])]:
            with self.assertRaises(teams.Problem):
                act(sid,'startBallot',choices=choices)
        act(driver,'startBallot',choices=['a','b'])
        other_form=dict(op='castBallot',choice=0,id=d['id'],v=self.call(peer)['v'])
        self.assertTrue(act(driver,'castBallot',choice=1)['voted'])
        with self.assertRaises(teams.Problem):
            act(driver,'castBallot',choice=0)
        self.assertNotIn('totals',self.call(peer,'/team',other_form)['decisions'][0]['ballot'])
        with self.assertRaises(teams.Problem):
            act(self.owner,'revealBallot')
        self.assertNotIn('totals',act(self.owner,'castBallot',choice=1))
        with self.assertRaises(teams.Problem):
            act(peer,'revealBallot')
        self.assertEqual(act(driver,'revealBallot')['totals'],[1,2])
        self.assertEqual(self.call(peer)['decisions'][0]['ballot']['totals'],[1,2])
        with self.assertRaises(teams.Problem):
            act(self.owner,'startBallot',choices=['c','d'])

    def test_agenda_authority_and_versioned_receipt(self):
        coordinator,_=self.invite('Coordinator')
        liaison,_=self.invite('Liaison')
        self.assign()
        def act(sid,op,**kw):
            return self.post(sid,op='agenda'+op,id='e',**kw)['events'][0]['agenda']
        settings=dict(coordinator=2,liaison=3,limit=20,gap=2,
                      slots=[dict(name='a',min=8),dict(name='b',min=8)])
        with self.assertRaises(teams.Problem):
            act(coordinator,'Setup',**settings)
        slots=act(self.owner,'Setup',**settings)['slots'][::-1]
        with self.assertRaises(teams.Problem):
            act(liaison,'Publish',slots=slots)
        self.assertEqual(act(coordinator,'Publish',slots=slots)['version'],2)
        self.assertTrue(act(liaison,'Receipt')['read'])
        slots[0]['min']=11
        pending=act(coordinator,'Publish',slots=slots,reason='Demo')
        self.assertEqual(pending['pending']['minutes'],21)
        self.assertEqual(pending['slots'][0]['min'],8)
        self.assertEqual(pending['limit'],20)
        with self.assertRaises(teams.Problem):
            act(coordinator,'Approve')
        approved=act(self.owner,'Approve')
        self.assertFalse(approved['read'])
        self.assertEqual((approved['limit'],approved['version']),(21,3))
        plan=self.call(self.owner)
        plan['events'][0]['agenda']['limit']=500
        result=self.post(self.owner,'/planner',events=plan['events'],tasks=plan['tasks'],title='Edit')
        self.assertEqual(result['events'][0]['agenda']['limit'],21)

    def test_schedule_confirmation_overlap_and_private_files(self):
        teacher,_=self.invite('Teacher')
        peer,_=self.invite('Peer')
        blocks=[dict(day=1,start=600,end=690,kind='free')]
        change=dict(op='hours',id=2,hours=blocks)
        with self.assertRaises(teams.Problem):
            self.post(peer,**change)
        attachment=dict(name='schedule.pdf',data='JVBERi0xLjQ=')
        p=self.post(self.owner,attachment=attachment,**change)['staff'][1]
        self.assertFalse(p['hoursConfirmed'])
        self.assertEqual(self.call(teacher,'/staffFile',dict(id=2)),attachment)
        self.assertNotIn('fileName',self.call(peer)['staff'][1])
        with self.assertRaises(teams.Problem):
            self.call(peer,'/staffFile',dict(id=2))
        self.assertTrue(self.post(teacher,**change)['staff'][1]['hoursConfirmed'])
        blocks.append(dict(day=1,start=620,end=680,kind='lesson'))
        with self.assertRaises(teams.Problem):
            self.post(teacher,**change)
        blocks[-1]['date']='2027-01-05'
        saved=self.post(teacher,attachment=None,**change)['staff'][1]
        self.assertEqual(saved['hours'],blocks)
        self.assertNotIn('fileName',saved)
        with self.assertRaises(teams.Problem):
            self.call(self.owner,'/staffFile',dict(id=2))

    def test_presence_and_guest_ids(self):
        teacher,_=self.invite('Teacher')
        self.assign()
        plan=self.call(self.owner)
        plan['tasks'][0]['onsite']=True
        plan['events'][0].update(attendees=[2,2],duration=45,time='11:00')
        change=dict(title='Event',tasks=plan['tasks'],events=plan['events'])
        self.post(self.owner,'/planner',**change)
        now=self.call(teacher)
        self.assertTrue(now['tasks'][0]['onsite'])
        self.assertEqual(now['events'][0]['attendees'],[2])
        self.assertEqual(now['events'][0]['duration'],45)
        plan['events'][0]['attendees']=[7]
        with self.assertRaises(teams.Problem):
            self.post(self.owner,'/planner',**change)
