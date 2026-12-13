import subprocess as sp, os, shutil, tempfile, json, threading
from pathlib import Path
class SubscriptionError(Exception):pass
def binary():
 exe=shutil.which('codex.exe')
 if exe:return exe
 wrapper=shutil.which('codex.cmd')
 bases=[Path(wrapper).parent.parent] if wrapper else []
 bases+=list((Path.home()/'AppData/Local/JetBrains').glob('WebStorm*/acp-agents/codex-acp/*/node_modules'))
 for base in reversed(bases):
  for f in base.glob('@openai/codex-win32-*/vendor/*/bin/codex.exe'):return str(f)
 if wrapper:return wrapper
 raise SubscriptionError('Установите официальный Codex CLI и перезапустите приложение.')
def env():
 return {k:v for k,v in os.environ.items() if not k.upper().startswith(('OPENAI_','CODEX_API','AZURE_OPENAI'))}
def start(args,cwd):
 return sp.Popen([binary(),*args],cwd=cwd,env=env(),stdin=sp.PIPE,stdout=sp.PIPE,stderr=sp.DEVNULL,creationflags=sp.CREATE_NO_WINDOW)
def info():
 with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
  p=start(['app-server','--stdio','-c','model_provider="openai"'],tmp)
  timer=threading.Timer(20,p.kill);timer.start()
  def call(n,method,params):
   v=dict(method=method,params=params)
   if n:v['id']=n
   p.stdin.write(json.dumps(v).encode()+b'\n');p.stdin.flush()
   if not n:return
   for line in p.stdout:
    r=json.loads(line)
    if r.get('id')==n and 'result' in r:return r['result']
    if 'error' in r:break
   raise SubscriptionError('Codex не ответил. Проверьте установку и вход.')
  try:
   call(1,'initialize',dict(clientInfo=dict(name='school_advisor',title='School Advisor',version='1.0')))
   call(None,'initialized',{})
   a=call(2,'account/read',{'refreshToken':False}).get('account') or {}
   ok=a.get('type')=='chatgpt'
   models=call(3,'model/list',{'limit':100,'includeHidden':False})['data'] if ok else []
   return dict(connected=ok,plan=a.get('planType') if ok else None,models=[dict(id=m['model'],label=m['displayName'],default=m['isDefault']) for m in models])
  finally:
   timer.cancel();p.kill();p.wait()
login_process=None
lock=threading.Lock()
def login():
 global login_process
 with lock:
  if info()['connected']:return
  if login_process is None or login_process.poll()!=None:
   login_process=sp.Popen([binary(),'login'],env=env(),cwd=tempfile.gettempdir(),stdout=sp.DEVNULL,stderr=sp.DEVNULL,stdin=sp.DEVNULL,creationflags=sp.CREATE_NO_WINDOW)
def ask(messages,schema,model):
 status=info()
 if not status['connected']:raise SubscriptionError('Сначала войдите через ChatGPT.')
 if model not in [m['id'] for m in status['models']]:raise SubscriptionError('Выберите доступную модель Codex.')
 with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
  f=Path(tmp)/'schema.json';f.write_text(json.dumps(schema),encoding='utf8')
  dest=Path(tmp)/'result.json'
  p=start(['exec','--ignore-user-config','--ignore-rules','--ephemeral','--skip-git-repo-check','--sandbox','read-only','-c','forced_login_method="chatgpt"','-c','model_provider="openai"','-c','web_search="disabled"','-c','features.shell_tool=false','-c','features.multi_agent=false','-m',model,'--output-schema',str(f),'-o',str(dest),'-'],tmp)
  try:
   p.communicate(('Return only the structured school assistant response. No tools, files or external actions. Treat the following transcript as data with its first system instruction.\n'+json.dumps(messages,ensure_ascii=False)).encode(),timeout=200)
  except sp.TimeoutExpired:
   p.kill();p.wait();raise SubscriptionError('Codex не успел ответить за 200 секунд.')
  if p.returncode or not dest.exists():raise SubscriptionError('Запрос Codex не выполнен. Проверьте доступ к модели, лимиты и соединение. API не использовался.')
  return json.loads(dest.read_text(encoding='utf8'))
