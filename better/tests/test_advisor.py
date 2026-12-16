"""Run from better with python -m unittest discover -s tests. No live Codex requests."""
import base64
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import subscription as advisor


class AdvisorProfileTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name).resolve()
        self.common = root / 'common'
        self.common.mkdir()
        self.shared_file = self.common / 'auth.json'
        self.shared_file.write_text('unchanged')
        self.profile = root / 'Balance' / 'Codex'
        for mock in (
            patch.dict(os.environ, CODEX_HOME=str(self.common), OPENAI_API_KEY='dummy',
                       CODEX_ACCESS_TOKEN='dummy', CODEX_API_KEY='dummy'),
            patch.multiple(advisor, profile=self.profile, identity=None, account_key=None,
                           login_process=None),
            patch.object(advisor, 'binary', return_value='mock-codex'),
        ):
            mock.start()
            self.addCleanup(mock.stop)
        popen = patch.object(advisor.sp, 'Popen')
        self.launch = popen.start()
        self.addCleanup(popen.stop)

    def tearDown(self):
        self.assertEqual(self.shared_file.read_text(), 'unchanged')

    def test_every_cli_operation_uses_the_private_profile(self):
        self.assertFalse(advisor.info()['connected'])
        for operation in ('login', 'app-server', 'exec', 'logout'):
            advisor.start([operation], str(self.profile))
            cmd, options = self.launch.call_args
            self.assertIn('cli_auth_credentials_store="file"', cmd[0])
            env = options['env']
            self.assertEqual(env['CODEX_HOME'], str(self.profile))
            for key in ('OPENAI_API_KEY', 'CODEX_ACCESS_TOKEN', 'CODEX_API_KEY'):
                self.assertNotIn(key, env)
        self.assertEqual(os.environ['CODEX_HOME'], str(self.common))

    def test_shared_home_is_rejected_before_launch(self):
        with patch.object(advisor, 'profile', self.common):
            with self.assertRaises(advisor.SubscriptionError):
                advisor.login()
        self.launch.assert_not_called()

    def test_commands_and_logout_reject_a_stale_tab(self):
        private_file = advisor.profile_dir() / 'auth.json'
        private_file.write_text('{}')
        def status(email):
            return dict(connected=True, email=email, workspace='Test', plan='team',
                        models=[dict(id='test')])
        with patch.object(advisor, '_read', return_value=status('one@example.org')) as read:
            key = advisor.info()['accountKey']
            read.return_value = status('two@example.org')
            with self.assertRaises(advisor.AccountChanged):
                advisor.ask([], {}, 'test', key)
            with self.assertRaises(advisor.AccountChanged):
                advisor.logout(key)
            with self.assertRaises(advisor.AccountChanged):
                advisor.ask([], {}, 'test', None)
        self.launch.assert_not_called()

    def test_optional_display_name_must_match_email(self):
        claims = dict(email='one@example.org', name='Тест')
        payload = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
        data = dict(tokens=dict(id_token='test.' + payload + '.test'))
        (advisor.profile_dir() / 'auth.json').write_text(json.dumps(data))
        self.assertEqual(advisor.display_name({'email': claims['email']}), 'Тест')
        self.assertIsNone(advisor.display_name({'email': 'two@example.org'}))

    def test_separate_balance_users(self):
        with advisor.user_profile('first'):
            first = advisor.profile_dir()
            (first / 'auth.json').write_text('{}')
        with advisor.user_profile('second'):
            self.assertNotEqual(first, advisor.profile_dir())
            self.assertFalse(advisor.info()['connected'])
        self.assertFalse(advisor.info()['connected'])

    def test_default_sol_low_without_contacting_model(self):
        status = dict(connected=True, accountKey='test', models=[dict(id='gpt-6.2-sol')])
        with patch.object(advisor, 'info', return_value=status):
            self.launch.return_value.returncode = 1
            with self.assertRaises(advisor.SubscriptionError):
                advisor.ask([], {}, None, 'test')
            cmd = self.launch.call_args.args[0]
            self.assertEqual(cmd[cmd.index('-m')+1], 'gpt-6.2-sol')
            self.assertIn('model_reasoning_effort="low"', cmd)
