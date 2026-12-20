"""Loopback-only application server for Balance."""
import json, sqlite3, sys, threading, urllib.request, webbrowser
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import telegram_bot, actions, subscription, teams

root=Path(__file__).resolve().parent
db=root/'balance.sqlite3'
url='http://127.0.0.1:8738'
version={'app':'balance','auth':'teams-v7'}


def connect():
    return sqlite3.connect(db,timeout=12)


def initialize():
    with closing(connect()) as c:
        teams.init(c)
        c.commit()


class Handler(BaseHTTPRequestHandler):
    def send(self, obj, status=200, token=None):
        page=isinstance(obj,bytes)
        body=obj if page else json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',('text/html' if page else 'application/json')+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        if token is not None:
            self.send_header('Set-Cookie',f'{teams.COOKIE}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={604800 if token else 0}')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host')!=url[7:]:return self.send({},403)
        if self.path in {'/vendor/'+f for f in ('tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js',
                         'rus.traineddata.gz','pdf.min.mjs','pdf.worker.min.mjs','excel.min.js')}:
            content=(root/self.path[1:]).read_bytes()
            self.send_response(200)
            self.send_header('Content-Type','application/octet-stream' if self.path.endswith('.gz') else 'text/javascript')
            self.send_header('Content-Length',str(len(content)))
            self.send_header('X-Content-Type-Options','nosniff')
            self.end_headers()
            return self.wfile.write(content)
        if self.path=='/favicon.ico':
            self.send_response(204)
            self.end_headers()
            return
        if self.path=='/advisor/version':return self.send(version)
        if self.path in ('/','/advisor'):
            html=(root/'balance.html').read_text(encoding='utf-8-sig')
            for file in ['studio.css','team.css','studio.js','team.js','hours.js','hours.css','chats.js','delegation.js','theme.css']:
                tag='/*@@'+file+'*/' if file.startswith(('team.','meeting.','hours.','theme.')) else '@@'+file
                html=html.replace(tag,(root/file).read_text(encoding='utf-8-sig'))
            return self.send(html.encode())
        if self.path not in ('/session','/planner','/revision'):return self.send({},404)
        self.route(None)

    def do_POST(self):
        if self.headers.get('Origin')!=url or self.headers.get('Host')!=url[7:] or self.headers.get_content_type()!='application/json':
            return self.send({},403)
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=(12000000 if self.path=="/team" else 3000000):return self.send({'error':'Слишком большой запрос.'},413)
            payload=json.loads(self.rfile.read(n))
            if not isinstance(payload,dict):raise ValueError()
        except (ValueError,TypeError):
            return self.send({'error':'Неверный формат данных.'},400)
        self.route(payload)

    def route(self, j):
        try:
            sid=teams.session_id(self.headers.get('Cookie'))
            view=self.headers.get('X-Balance-View')
            with closing(connect()) as c:
                if self.path.startswith('/advisor/'):
                    me=teams.auth(c,sid)
                    teams.require(me and me['view']==view and me['user'],'Войдите в свой аккаунт «Баланса» для работы с ИИ.')
                    with subscription.user_profile(me['user']):
                        return self.send(self.advisor(j))
                with c:
                    result,token=teams.handle(c,sid,self.path,j,view)
            return self.send(result,token=token)
        except teams.Problem as e:return self.send({'error':str(e)},e.status)
        except subscription.AccountChanged as e:return self.send({'error':str(e)},409)
        except subscription.SubscriptionError as e:return self.send({'error':str(e)},502)
        except (ValueError,TypeError,KeyError,AttributeError):
            return self.send({'error':'Проверьте данные формы.'},400)
        except (sqlite3.Error,OSError):
            return self.send({'error':'Операция недоступна. Проверьте доступ к папке и повторите попытку.'},503)

    def advisor(self,j):
        if self.path=='/advisor/command':return actions.command(j)
        if self.path=='/advisor/account':return subscription.info()
        if self.path=='/advisor/limits':return subscription.limits(j.get('accountKey'))
        if self.path=='/advisor/logout':return subscription.logout(j.get('accountKey'))
        if self.path=='/advisor/login':
            subscription.login()
            return {}
        raise teams.Problem('Нет такого действия.',404)


class BalanceServer(ThreadingHTTPServer):
    allow_reuse_address=False


def running_balance(address):
    try:
        with urllib.request.urlopen(address+'/advisor/version',timeout=1) as response:
            return json.loads(response.read(256))==version
    except (OSError,ValueError):return False


if __name__=='__main__':
    initialize()
    quiet='--quiet' in sys.argv
    for port in (8738,8739):
        url=f'http://127.0.0.1:{port}'
        try:srv=BalanceServer(('127.0.0.1',port),Handler)
        except OSError:
            if not running_balance(url):continue
            if not quiet:webbrowser.open(url)
            sys.exit()
        telegram_bot.start(connect)
        if not quiet:threading.Timer(.5,lambda:webbrowser.open(url)).start()
        print(url,flush=True);srv.serve_forever()
        break
    else:sys.exit('Не удалось запустить «Баланс». Закройте старые окна сервера и повторите запуск.')
