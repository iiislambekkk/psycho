import re, json, sqlite3, uuid, urllib.request, urllib.error, webbrowser, sys, threading
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from contextlib import closing
root=Path(__file__).resolve().parent
import subscription
db=root/'agent.sqlite3'
url='http://127.0.0.1:18736'
def connect():
 return sqlite3.connect(db,timeout=10)
with closing(connect()) as c:
 c.execute('CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, data TEXT, version INTEGER)')
 c.execute('CREATE TABLE IF NOT EXISTS staff(id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL)')
 c.execute('CREATE TABLE IF NOT EXISTS planner(id INTEGER PRIMARY KEY, version INTEGER, data TEXT)')
 c.execute('INSERT OR IGNORE INTO planner VALUES(1,0,?)',('{"events":[],"tasks":[]}',))
 c.commit()
def staff(c):
 return [dict(id=i,**json.loads(d)) for i,d in c.execute('SELECT id,data FROM staff ORDER BY id')]
def encode(obj): return json.dumps(obj,ensure_ascii=False).encode()
import actions
class Handler(BaseHTTPRequestHandler):
 def send(self,o,status=200):
  raw=isinstance(o,bytes);b=o if raw else encode(o)
  self.send_response(status);self.send_header('Content-Type',('text/html' if raw else 'application/json')+'; charset=utf-8')
  self.send_header('Cache-Control','no-store');self.send_header('X-Frame-Options','DENY')
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
 def do_GET(self):
  if self.headers.get('Host')!=url[7:]:return self.send({},403)
  if self.path in ('/','/advisor'):
   html=(root/'balance.html').read_text(encoding='utf-8-sig')
   for file in ['studio.css','studio.js']:html=html.replace('@@'+file,(root/file).read_text(encoding='utf-8-sig'))
   return self.send(html.encode())

  if self.path=='/planner':
   with closing(connect()) as c:
    v,data=c.execute('SELECT version,data FROM planner WHERE id=1').fetchone()
    return self.send(dict(v=v,staff=staff(c),**json.loads(data)))
  if self.path=='/staff':
   with closing(connect()) as c:return self.send(staff(c))
  return self.send({},404)
 def do_POST(self):
  if self.headers.get('Origin')!=url or self.headers.get('Host')!=url[7:] or self.headers.get_content_type()!='application/json':return self.send({},403)
  try:
   n=int(self.headers['Content-Length'])
   if not 0<n<(3000000 if self.path=='/planner' else 350000 if self.path=='/command' else 40000):raise ValueError()
   j=json.loads(self.rfile.read(n));i=j.get('id');v=j.get('v',0)
   if self.path=='/command':return self.send(actions.command(j))
   if self.path=='/account':return self.send(subscription.info())
   if self.path=='/login':
    subscription.login();return self.send({})
   with closing(connect()) as c:
    if self.path=='/planner':
     if not all(isinstance(j.get(k),list) for k in ('tasks','events')):return self.send({'error':'Некорректный план'},400)
     data=json.dumps(dict(tasks=j['tasks'],events=j['events'],log=j.get('log',[])[:80]),ensure_ascii=False)
     if not c.execute('UPDATE planner SET version=version+1,data=? WHERE id=1 AND version=?',(data,v)).rowcount:return self.send({'error':'План изменён в другой вкладке. Обновите страницу.'},409)
     c.commit();return self.send({'v':v+1})
    if self.path in ('/saveStaff','/removeStaff'):
     if self.path=='/removeStaff':
      plan=json.loads(c.execute('SELECT data FROM planner WHERE id=1').fetchone()[0])
      if any(t.get('who')==i for t in plan['tasks']):return self.send({'error':'Сначала передайте задачи сотрудника или снимите назначения.'},409)
      c.execute('DELETE FROM staff WHERE id=?',(i,))
     else:
      profile={k:j[k].strip() for k in ('name','role','skills','schedule')}
      if not profile['name'] or not profile['role'] or any(len(v)>500 for v in profile.values()) or type(j['capacity'])!=int or not 0<=j['capacity']<=10080:return self.send({'error':'Проверьте имя, должность и минуты.'},400)
      profile['capacity']=j['capacity']
      data=json.dumps(profile,ensure_ascii=False)
      if i:
       if not c.execute('UPDATE staff SET data=? WHERE id=?',(data,i)).rowcount:return self.send({'error':'Профиль удалён.'},409)
      else:c.execute('INSERT INTO staff(data) VALUES(?)',(data,))
     c.commit();return self.send(staff(c))
    return self.send({},404)
  except subscription.SubscriptionError as e:self.send({'error':str(e)},502)
  except Exception:self.send({'error':'Не удалось выполнить запрос. Проверьте Codex CLI и соединение. Попробуйте снова.'},502)
if __name__=='__main__':
 try:srv=ThreadingHTTPServer(('127.0.0.1',18736),Handler)
 except OSError:
  webbrowser.open(url);sys.exit()
 if '--quiet' not in sys.argv:threading.Timer(.5,lambda:webbrowser.open(url)).start()
 print(url,flush=True);srv.serve_forever()
